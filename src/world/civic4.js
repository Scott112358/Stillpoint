// Round 4 civic buildings: Merrowby Academy (a Victorian red-brick board school with a bell-cote and a
// railed playground) and, in civic4b.js, St Brendan's Church. Hooked from buildPlaces() in places.js.
// Builds what the simulation needs (colliders, furniture, surfaces, interior spots); the pixel view paints it.
// Interior `spots` carry tags for the LIVES agent:
//   school: desk (70), teacher, playground, bench   church: pew (30), vicar, organ
import { SURF } from './materials.js';
import { chimney, addCollider } from './buildings.js';
import { placeFrame, counter } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';
import { railing, pier, pupilDesk } from './civic-kit.js';
import { buildChurch } from './civic4b.js';

export function buildCivic(W) {
  const L = W.L, rng = W.rng.fork(88);
  for (const id of ['school', 'church']) {
    const p = L.PLACES.find((q) => q.id === id); if (!p) continue;
    try {
      const start = W.colliders.length;
      (id === 'school' ? buildSchool : buildChurch)(W, p, rng);
      // These two sites include a yard. Their actual masonry and gates
      // are needed by the cutaway as well as the walking simulation.
      W.interiors[id].structure = W.colliders.slice(start).filter(c => !c.walkable && c.furn == null);
    } catch (e) { console.error(`[world] ${id} failed`, e); }
  }
}


// Flat painted rect on the playground (decal, world space) from a local rect.
function paint(W, F, x0, z0, x1, z1, color) { const a = F.aabb(x0, z0, x1, z1); W.dm.setColor(color); W.dm.rectXZ(a.minX, a.minZ, a.maxX, a.maxZ, W.L.KERB_H + 0.014); }

function buildSchool(W, p, rng) {
  const L = W.L, K = L.KERB_H; const { F, lw, ld } = placeFrame(L, p);
  const hw = lw / 2, hd = ld / 2; // 20, 15
  const G = 5.2, t = 0.4, ZF = 0, ZB = -hd, PORCH = 2.4; // building z in [ZB, ZF], porch to PORCH
  const key = `${p.block[0]},${p.block[1]}`;
  const surf = (x0, z0, x1, z1, s, c, y = K + 0.005) => { const a = F.aabb(x0, z0, x1, z1); (W.surfaces[key] ||= []).push({ x0: a.minX, z0: a.minZ, x1: a.maxX, z1: a.maxZ, y, surf: s, color: c }); };
  const spots = []; const spot = (x, z, rot, kind, extra = {}) => { const q = F.p(x, 0, z); spots.push({ x: q[0], y: K, z: q[2], rotY: F.rot + rot, kind, ...extra }); };
  const point = (x,z) => {const q=F.p(x,0,z); return {x:q[0],z:q[2]};};
  const aisle = (r,x,z) => {
    // Both teacher positions use the pupil aisles. The second teacher's
    // post sits between columns and has a different offset from its desk.
    const column=r.cx+Math.round((x-r.cx)/1.94)*1.94;
    const side = Math.sign(r.cx), line = column + (column > r.cx ? -.96 : .96);
    return [point(0,3.8),point(0,-2.15),point(side*4.3,-2.15),point(line,-2.15),point(line,z)];
  };

  chimney(W, F, -11, -7.5, 8.2, 2.6); chimney(W, F, 11.5, -7.5, 8.2, 2.6);
  // ── interior ──
  const fa = F.aabb(-hw + t, ZB + t, hw - t, ZF - t); (W.surfaces[key] ||= []).push({ x0: fa.minX, z0: fa.minZ, x1: fa.maxX, z1: fa.maxZ, y: K + 0.005, surf: SURF.WOODFLOOR, color: '#9c7549' });
  const pa = F.aabb(-3.6, ZF, 3.6, PORCH); (W.surfaces[key] ||= []).push({ x0: pa.minX, z0: pa.minZ, x1: pa.maxX, z1: pa.maxZ, y: K + 0.005, surf: SURF.TILEFLOOR, color: '#b9a98a' });
  for (const x of [-4.3, 4.3]) { // partitions with a door each
    const a = F.aabb(x - 0.1, ZB + t, x + 0.1, -3.1); a.h = G; W.colliders.push(a); const b = F.aabb(x - 0.1, -1.6, x + 0.1, ZF - t); b.h = G; W.colliders.push(b);
  }
  // Two classes. A full village can send upwards of fifty pupils at a time.
  // The aisles between columns run all the way to the teacher's desk.
  const rooms = [{ cx: -12.0, name: 'A' }, { cx: 12.0, name: 'B' }];
  for (const r of rooms) {
    for (let c = -3; c <= 3; c++) for (let k = 0; k < 5; k++) {
      const x = r.cx + c * 1.94, z = -11.4 + k * 2; pupilDesk(W, F, x, z);
      spot(x, z + 0.72, Math.PI, 'seat', { seatH: 0.45, tag: 'desk', room: r.name, route:aisle(r,x,z+.72) });
    }
    counter(W, F, r.cx - 1.6, ZB + 0.9, r.cx + 1.6, ZB + 1.7, 0.78, '#6b4a2e', '#8a6a4a', { kind: 'desk', px: { deco: 'books' } });
    for (const x of [r.cx,r.cx-3.2]) spot(x, ZB + 2.1, 0, 'stand', { tag:'teacher', room:r.name, route:aisle(r,x,ZB+2.1) });
    plant(W, F, r.cx + (r.cx < 0 ? -6.4 : 6.4), ZF - 1.0, 1.2);
    // a bookcase on the outside wall, a stock cupboard in the back corner, the reading box under the window
    const o = r.cx < 0 ? -1 : 1, wx = o * (hw - t); const xa = Math.min(wx, wx - o * 0.5), xb = Math.max(wx, wx - o * 0.5);
    furnish(W, F, 'books', xa, -10.0, xb, -5.0, { h: 1.8, px: { col: '#6b4a2e' } });
    furnish(W, F, 'cabinet', Math.min(wx, wx - o * 1.2), ZB + t, Math.max(wx, wx - o * 1.2), ZB + t + 0.6, { h: 1.8, px: { col: '#8a6a4a' } });
    furnish(W, F, 'books', Math.min(wx, wx - o * 0.5), -3.6, Math.max(wx, wx - o * 0.5), -2.2, { h: 0.9, px: { col: '#c2593b' } });
  }
  // assembly hall: dais, piano, benches along the partitions
  furnish(W, F, 'dais', -4.2, ZB + t, 4.2, ZB + 2.4, { px: { col: '#7a5a3a' } });
  furnish(W, F, 'piano', -3.6, ZB + 3.4, -1.6, ZB + 4.2, { h: 1.25 });
  for (const [x, rot, side] of [[-4.0, Math.PI / 2, -1], [4.0, -Math.PI / 2, 1]]) for (let k = 0; k < 3; k++) {
    const z = ZF - 3.2 - k * 3.0 - 3.0;
    furnish(W, F, 'bench', x - 0.22, z - 0.9, x + 0.22, z + 0.9, { rot, h: 0.46, px: { col: '#6b4a2e' } }); spot(x, z, rot, 'seat', { seatH: 0.45, tag: 'bench' }); void side;
  }
  furnish(W, F, 'counter', 0.4, -4.65, 3.4, -3.8, { px: { col:'#315549', top:'#d9c295', deco:['monitor','papers'] } });
  spot(0, ZB + 3.2, 0, 'stand', { tag: 'teacher', room: 'hall' });
  spot(1.65, -5.55, 0, 'stand', { tag: 'headteacher', room: 'hall' });
  spot(0, ZF - 1.5, Math.PI, 'stand', { tag: 'greeter' });
  // ── colliders (walls) + camera-only door blocker ──
  addCollider(W, F, -hw, ZB, hw, ZB + t, G); addCollider(W, F, -hw, ZB, -hw + t, ZF, G); addCollider(W, F, hw - t, ZB, hw, ZF, G);
  addCollider(W, F, -hw, ZF - t, -1.25, ZF, G); addCollider(W, F, 1.25, ZF - t, hw, ZF, G);
  addCollider(W, F, -3.6, ZF, -3.3, PORCH, G); addCollider(W, F, 3.3, ZF, 3.6, PORCH, G); addCollider(W, F, -3.6, PORCH - 0.3, -1.25, PORCH, G); addCollider(W, F, 1.25, PORCH - 0.3, 3.6, PORCH, G);
  W.colliders.push({ ...F.aabb(-1.25, PORCH - 0.3, 1.25, PORCH), h: 3.0, walkable: true });

  // ── forecourt playground: tarmac, painted games, railings with a gate, benches, a climbing frame ──
  const P0 = PORCH + 0.2, P1 = hd - 0.6;
  surf(-hw + 0.3, P0, hw - 0.3, P1, SURF.ASPHALT, '#4b4e53'); surf(-1.5, PORCH, 1.5, hd - 0.3, SURF.PAVING, '#b3aa98', K + 0.007);
  paint(W, F, -18.5, 9.5, -14.5, 9.6, '#eceae4'); paint(W, F, -18.5, 13.4, -14.5, 13.5, '#eceae4'); paint(W, F, -18.5, 9.5, -18.4, 13.5, '#eceae4'); paint(W, F, -14.6, 9.5, -14.5, 13.5, '#eceae4'); paint(W, F, -16.55, 9.5, -16.45, 13.5, '#eceae4'); paint(W, F, -18.5, 11.5, -14.5, 11.6, '#eceae4'); // four-square
  for (let k = 0; k < 6; k++) { paint(W, F, 13 + (k % 2) * 0.9, 4.0 + k * 0.9, 13.9 + (k % 2) * 0.9, 4.06 + k * 0.9, '#e6c34a'); paint(W, F, 13, 4.0 + k * 0.9, 13.06, 4.9 + k * 0.9, '#e6c34a'); } // hopscotch
  paint(W, F, 6.5, 5.5, 6.6, 12.5, '#eceae4'); paint(W, F, 6.5, 5.5, 12.5, 5.6, '#eceae4'); paint(W, F, 6.5, 12.4, 12.5, 12.5, '#eceae4'); paint(W, F, 12.4, 5.5, 12.5, 12.5, '#eceae4');
  const gate = [-1.6, 1.6];
  railing(W, F, 'x', hd - 0.3, -hw + 0.2, hw - 0.2, 1.6, [gate]); railing(W, F, 'z', -hw + 0.2, P0, hd - 0.3, 1.6); railing(W, F, 'z', hw - 0.2, P0, hd - 0.3, 1.6);
  pier(W, F, -1.9, hd - 0.3, 2.1); pier(W, F, 1.9, hd - 0.3, 2.1);
  for (const [x, z] of [[-16, 6.2], [-5.5, 11.5]]) { // benches
    const q = F.p(x, 0, z); W.benchSeats.push({ x: q[0], z: q[2], y: K, rotY: F.rot, seatH: 0.45, width: 1.8 }); addCollider(W, F, x - 0.9, z - 0.25, x + 0.9, z + 0.25, 0.5);
  }
  addCollider(W, F, -9.2, 10.9, -6.8, 13.1, 2.2); // climbing frame
  plant(W, F, -3.0, PORCH + 0.6, 1.6, '#c2593b', 0); plant(W, F, 3.0, PORCH + 0.6, 1.6, '#2a7f86', 0);
  // Little groups face one another around the painted games. Leave room
  // for the climbing frame, the path through the gate and yard duty.
  const games = [[-17,11.4],[-13,10],[-10,6],[-6,5.2],[-3.7,9],[-13.7,4.8],
    [-10.7,12.8],[-3.2,12.9],[-17.8,8.2],[-7.6,8.6],[3.5,5],[7.1,7.2],
    [11,6.8],[14.3,5.3],[17.6,5.8],[4.2,11.1],[8.7,11.9],[13.3,10.8],[17.2,11.9],[16.1,8.7]];
  for (const [group,[cx,cz]] of games.entries()) for (let i=0;i<4+group%2;i++) {
    const t = i * Math.PI * 2 / (4+group%2) + group * 1.47, r = .84 + .16 * ((i+group)%3);
    const x = cx + r*Math.sin(t), z = cz + r*Math.cos(t);
    spot(x,z,t+Math.PI,'stand',{tag:'playground',outdoor:true,group,play:point(cx,cz)});
  }
  for (const [x,z] of [[-2,6.7],[2,9.1],[-11.9,7.5],[17,4.1]]) {
    spot(x,z,Math.sign(x)*-1.57,'stand',{tag:'supervise',outdoor:true});
  }
  W.interiors.school = { spots, bounds: F.aabb(-hw, ZB, hw, PORCH), floorY: K, center: { x: p.x, z: p.z }, door: { x: p.entrance.x, z: p.entrance.z } };
  W.interiors.school.footprint = [F.aabb(-hw,ZB,hw,ZF), F.aabb(-3.6,ZF,3.6,PORCH)];
  void rng;
}
