// Run with node --test test/village.mjs. No network, server, saves or renderer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { populate, MUST } from '../src/npc/population.js';
import { buildGraph } from '../src/life/graph.js';
import { SPEC } from '../src/life/vehspec.js';
import { bakeGroundMap, M } from '../src/pixel/groundmap.js';
import { makeU } from '../src/town/util.js';
import { Gatherings } from '../src/town/gatherings.js';
import { Attend } from '../src/town/attend.js';

test('default households fit and every priority shift has a resident', () => {
  const people = populate(makeRng(1987).fork(1001), 80, L);
  assert.equal(people.length, 80);
  for (const n of people) assert.ok(L.place(n.home));
  const jobs = people.map(n => n.jobKey);
  for (const key of MUST().slice(0, 48)) {
    const i = jobs.indexOf(key);
    assert.ok(i >= 0, key); jobs.splice(i, 1);
  }
  const plots = [...L.PLACES, ...L.RESIDENCES, ...L.EXTRA_PLACES];
  for (const [i, a] of plots.entries()) for (const b of plots.slice(i + 1)) {
    assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2, a.id + ' overlaps ' + b.id);
  }
});

test('both sides of every bend connect, stops lie on the circuit and vehicles avoid footpaths', () => {
  const G = buildGraph(L);
  for (const d of G.dist.values()) assert.equal(d.size, G.nodes.size);
  for (const ln of G.lanes) {
    assert.ok(ln.nexts.length);
    for (const turn of ln.nexts) {
      const p = ln.sample(ln.len, {}), q = turn.sample(0, {});
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.01);
    }
    for (let s = 0; s < ln.len; s += 2) {
      const p = ln.sample(s, {}); assert.ok(L.isOnRoad(p.x, p.z), ln.id);
      assert.ok(Math.abs(ln.project(p.x, p.z).s - s) < 0.001);
    }
  }
  for (const st of L.BUS_STOPS) {
    const lane = G.lanes.find(l => l.road === st.road && l.project(st.x, st.z).d < 5);
    assert.ok(lane && !L.isOnRoad(st.x, st.z), st.id);
    assert.equal(lane.dx || -lane.dz, lane.axis === 'x' ? (st.z > 0 ? 1 : -1) : (st.x > 0 ? 1 : -1));
  }
  for (const r of L.FOOTPATHS) {
    assert.ok(!G.lanes.some(l => l.road === r.id));
    assert.ok(Math.max(...r.line) - Math.min(...r.line) >= 8);
    for (let s = r.start + 8; s < r.end - 8; s++) {
      const p = L.point(r, s); assert.equal(L.isOnRoad(p.x, p.z), false, r.id);
    }
  }
});

test('kerbs follow the traffic geometry regardless of road paint order', () => {
  const map = bakeGroundMap({ layout: L });
  const reversed = bakeGroundMap({ layout: { ...L, ROADS: [...L.ROADS].reverse() } });
  assert.equal(Buffer.compare(map.road, reversed.road), 0);
  assert.equal(Buffer.compare(map.mat, reversed.mat), 0);
  for (let k = 0; k < map.road.length; k++) {
    const x = map.x0 + k % map.GW + 0.5, z = map.z0 + Math.floor(k / map.GW) + 0.5;
    assert.equal(map.road[k] >= 128, L.isOnRoad(x, z), 'kerb at ' + x + ', ' + z);
  }
});

test('lanes and turns have uninterrupted tarmac and front doors still have paths', () => {
  const map = bakeGroundMap({ layout: L }), G = buildGraph(L);
  const surface = (x, z) => map.mat[(Math.floor(z) - map.z0) * map.GW + Math.floor(x) - map.x0];
  for (const track of [...G.lanes, ...G.turns]) {
    for (let s = 0; s <= track.len; s += 0.125) {
      const p = track.sample(s, {});
      for (const side of [-1, 0, 1]) {
        const x = p.x + side * p.hz, z = p.z - side * p.hx;
        assert.equal(surface(x, z), M.road, track.id + ' at ' + s);
      }
    }
  }
  for (const { id, entrance } of [...L.PLACES, ...L.RESIDENCES, ...L.FLATS, ...L.EXTRA_PLACES]) {
    assert.ok([M.pave, M.cobble, M.plaza, M.dirt].includes(surface(entrance.x, entrance.z)), id);
  }
});

test('parking spaces on bends leave room for a van inside the kerb', () => {
  const { parking } = buildGraph(L);
  assert.ok(parking.length >= 18);
  for (const { x, z, yaw, lane } of parking) {
    const hx = Math.sin(yaw), hz = Math.cos(yaw);
    for (const d of [-SPEC.van.len / 2, 0, SPEC.van.len / 2]) {
      for (const w of [-SPEC.van.wid / 2, SPEC.van.wid / 2]) {
        assert.ok(L.isOnRoad(x + d * hx + w * hz, z + d * hz - w * hx), lane);
      }
    }
  }
});

test('all walking nodes form one component and crossings lead over real roads', () => {
  const { nodes, edges } = L.NAV, seen = new Set([0]);
  for (const i of seen) for (const k of nodes[i].adj) {
    const e = edges[k]; seen.add(e.a); seen.add(e.b);
    if (e.crossing) {
      const a = nodes[e.a], b = nodes[e.b];
      assert.ok(L.isOnRoad((a.x + b.x) / 2, (a.z + b.z) / 2));
    }
  }
  assert.equal(seen.size, nodes.length);
});

function village() {
  const list = ['A', 'B', 'C', 'D', 'E'].map(id => ({ id, name: id, age: 33, role: 'townsfolk',
    plan: [], rel: new Map(), needs: { social: 0.2 }, life: { hobbies: ['fishing'] }, position: { ...L.placePos('pier') } }));
  const recorded = [], time = { day: 1, hour: 9, worldSeconds: 32400 };
  const ctx = { layout: L, time, npcs: { list, get: id => list.find(n => n.id === id) }, diary: { add: e => recorded.push(e) } };
  const T = { U: makeU(ctx), R: () => 0.1 };
  T.attend = new Attend(T);
  const g = new Gatherings(T);
  return { g, ctx, list, recorded, at(h) { time.hour = h; time.worldSeconds = h * 3600; g.tick(); } };
}

test('word of mouth needs a conversation, respects prior commitments and records only arrivals', () => {
  const { g, ctx, list: [a, b, c, d, e], recorded, at } = village();
  assert.ok(g.offer(a, b)); assert.equal(g.plan, null); // interrupted before speech
  g.meet(a, b); g.meet(b, c);
  assert.equal(g.plan.guests.length, 2); assert.equal(g.fact(c.id), '');
  at(9.5); g.meet(b, c); g.meet(a, c);
  ctx.phones = { plans: { openFor: id => id === d.id ? [{}] : [] } };
  g.meet(c, d); // forwarding takes time
  at(10); g.meet(c, d); g.meet(d, e);
  assert.deepEqual(g.plan.guests.map(x => [x.id, x.from, x.answer]), [
    ['A', null, 'yes'], ['B', 'A', 'yes'], ['C', 'B', 'yes'], ['D', 'C', 'busy']]);
  assert.equal(g.fact(e.id), '');
  const state = structuredClone(g.serialize()); g.load(); g.load(state);
  b.plan.push({ kind: 'work', s: 11, e: 15 }); // picked up a shift after saying yes
  at(11.5); assert.equal(b.plan.length, 1); assert.equal(b.plan[0].kind, 'work');
  assert.equal(a.plan[0].place, 'pier'); assert.equal(d.plan.length, 0);
  const travelling = structuredClone(g.serialize());
  a.plan = []; c.plan = []; g.load(travelling); at(11.6);
  assert.equal(a.plan[0].place, 'pier'); assert.equal(c.plan[0].act, 'town:outing');
  a.at = 'pier'; at(12); assert.equal(g.plan.pairs.length, 0);
  c.at = 'pier'; at(12.1); at(12.2); assert.equal(g.U.aff('A', 'C'), 3);
  at(14); at(15); assert.equal(recorded.length, 1);
  assert.deepEqual(g.last.guests.filter(x => x.arrived).map(x => x.id), ['A', 'C']);
  assert.equal(g.offer(a, b), undefined);
});

test('a text does not spread before it is read and stale callbacks cannot cross saves', async () => {
  const { g, ctx, list: [a, b, c], at } = village();
  let deliver;
  ctx.phones = { contacts: () => [c], text: () => new Promise(r => { deliver = r; }) };
  g.U.bond('A', 'C', 45); g.meet(a, b); at(9.5);
  assert.equal(g.fact(c.id), ''); deliver({read:true}); await Promise.resolve();
  assert.equal(g.plan.guests.at(-1).via, 'text');
  g.load();
  let choose;
  ctx.life = { jev: { available: true } };
  ctx.npcs.choose = () => new Promise(r => { choose = r; });
  g.meet(a, b); g.load(); choose({ key:'pub', src:'jev' }); await Promise.resolve();
  assert.equal(g.plan, null);
});
