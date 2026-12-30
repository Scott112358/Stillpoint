import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV, nearestNavNode, findPath } from '../src/core/layout.js';
import { NavFix, segmentHit } from '../src/npc/navfix.js';
import { crowdKey, separate } from '../src/npc/walker.js';
import { Solid } from '../src/life/solid.js';
import { Birds } from '../src/life/birds.js';

// Reference search using the original insertion-ordered Set and Map costs.
// Compare the actual waypoints and crossing edges, not just total length.
function referencePath(fx, fz, tx, tz) {
  const s = nearestNavNode(fx, fz), g = nearestNavNode(tx, tz);
  if (s < 0 || g < 0) return [];
  const N = NAV.nodes, open = new Set([s]), came = new Map(), cost = new Map([[s, 0]]);
  const h = i => Math.hypot(N[i].x - N[g].x, N[i].z - N[g].z);
  const score = new Map([[s, h(s)]]);
  while (open.size) {
    let cur = -1, best = Infinity;
    for (const id of open) if (score.get(id) < best) { best = score.get(id); cur = id; }
    if (cur === g) break;
    open.delete(cur);
    for (const index of N[cur].adj) {
      const edge = NAV.edges[index], nb = edge.a === cur ? edge.b : edge.a;
      const next = cost.get(cur) + edge.len + (edge.crossing ? 6 : 0);
      if (next < (cost.get(nb) ?? Infinity)) {
        came.set(nb, { from: cur, edge }); cost.set(nb, next);
        score.set(nb, next + h(nb)); open.add(nb);
      }
    }
  }
  if (!came.has(g) && s !== g) return [{ x: tx, z: tz }];
  const path = [{ x: tx, z: tz }];
  for (let i = g; i !== s; i = came.get(i).from) {
    path.push({ x: N[i].x, z: N[i].z, edge: came.get(i).edge });
  }
  path.push({ x: N[s].x, z: N[s].z });
  return path.reverse();
}

test('pavement routes retain the original waypoint order and crossing decisions', () => {
  const nodes = NAV.nodes;
  for (let i = 0; i < 200; i++) {
    const a = nodes[i * 1087 % nodes.length], b = nodes[i * 107 % nodes.length];
    const args = [a.x, a.z, b.x + i % 8 / 8, b.z + i % 5 / 5];
    assert.deepEqual(findPath(...args), referencePath(...args), 'route ' + i);
  }
  assert.deepEqual(findPath(NaN, 0, 0, 0), []);
});

test('equal scores follow edge insertion order, including after an unreachable search', () => {
  const n = NAV.nodes.length, e = NAV.edges.length;
  try {
    const start = NAV.add(4000, 4000), end = NAV.add(4002, 4000);
    const north = NAV.add(4001, 3999), south = NAV.add(4001, 4001);
    const args = [4000, 4000, 4002, 4000];
    assert.deepEqual(findPath(...args), [{ x: 4002, z: 4000 }]);
    NAV.link(start, south); NAV.link(start, north);
    NAV.link(north, end); NAV.link(south, end);
    assert.deepEqual(findPath(...args), referencePath(...args));
    assert.equal(findPath(...args)[1].z, 4001);
  } finally {
    NAV.nodes.length = n; NAV.edges.length = e;
  }
});

test('detour buffers clear across changing obstacles and grid sizes', () => {
  const box = { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  const wall = { minX: -1, maxX: 1, minZ: -90, maxZ: 90 };
  const cols = [box], world = { nearColliders: () => cols }, fix = new NavFix({ world });
  const expected = [{ x: -2.75, z: .25 }, { x: -1.25, z: 1.75 },
    { x: 1.75, z: 1.75 }, { x: 3.25, z: .25 }];
  const path = fix.detour(-3, 0, 3, 0);
  cols.push(wall);
  assert.equal(fix.detour(-3, 0, 3, 0, 50), null);
  assert.equal(segmentHit(world, 0, -10, 0, 10), wall);
  wall.walkable = true;
  assert.equal(segmentHit(world, 0, -10, 0, 10), box);
  assert.equal(segmentHit(world, -3, 1, 3, 1, 0), null);
  assert.deepEqual(fix.freeSpot(0, 0), { x: 1.75, z: -.25 });
  assert.deepEqual(fix.detour(-3, 0, 3, 0), expected);
  assert.deepEqual(path, expected);
});

test('adjacent crowd cells work at the origin and exclude hidden walkers', () => {
  const keys = new Set();
  for (const x of [-1, 0, 1, 32768]) for (const z of [-65536, -1, 0, 1, 65536]) keys.add(crowdKey(x,z));
  assert.equal(keys.size, 20);
  const a = { position: { x: -.25, z: 0 } }, b = { position: { x: .25, z: 0 }, anchored: true };
  const hidden = { position: { x: -.5, z: 0 }, hidden: true };
  separate([a, b, hidden], null, 1);
  assert.equal(a.position.x, -.25 - (1.24 - .5) / 1.24);
  assert.equal(b.position.x, .25);
  assert.equal(hidden.position.x, -.5);
});

test('traffic forgets vacated cells and keeps query order and live positions', () => {
  const car = { active: true, path: {}, x: 0, z: 0, speed: 8, yaw: 0, wid: 2, half: 2 };
  const parked = { ...car, speed: 0 }, driven = { ...parked, dynamic: true };
  const solid = new Solid({ vehicles: [car], parked: [parked, driven] });
  solid.update(0, true);
  const seen = [];
  solid.each(0, 0, 10, v => seen.push(v));
  assert.deepEqual(seen, [parked, car, driven]);
  const cells = solid.dyn.size;
  for (let i = 1; i <= 80; i++) {
    car.x = driven.x = i * 8;
    solid.update(.125);
    assert.equal(solid.dyn.size, cells);
    assert.equal(solid.overlaps(car.x, 0, .3), car);
    assert.equal(solid.overlaps(car.x, 0, .3, car), driven);
  }
  assert.equal(solid.overlaps(0, 0, .3), parked);
  assert.equal(solid.overlaps(8, 0, .3), null);
});

test('bird threat sampling tracks player and residents independently through roster changes', () => {
  const resident = { position: { x: 0, z: 0 } };
  const ctx = { player: { position: { x: 0, z: 0 } }, npcs: { list: [resident] } };
  class TestBirds extends Birds { sceneInit() { this.pigeonC = { x: 0, z: 0 }; } }
  const birds = new TestBirds({ ...ctx, rng: { fork() {} }, camera: {} }, null, {});
  birds._threats(.16);
  ctx.player.position.x = 2; resident.position.z = 1;
  birds._threats(.16);
  const [player, person] = birds.threatList;
  assert.ok(player.speed > person.speed && person.speed > 0);
  ctx.npcs.list = [{ position: { x: 1, z: 0 } }];
  birds._threats(.16);
  assert.equal(birds.threatList[0], player);
  assert.equal(birds.threatList[1].speed, 0);
});
