import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { makePlan } from '../src/npc/schedule.js';
import { fitPublic } from '../src/world/fit-public.js';
import { finishFurniture } from '../src/world/furniture.js';
import { annexes } from '../src/world/annexes.js';
import { annexType, patientBed } from '../src/core/public-rooms.js';
import { specFromPlace } from '../src/pixel/art/buildings.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { Pix } from '../src/pixel/art/buildings-kit.js';

// Keep the real pixel buffer for headless inspection, skipping only DOM transfer.
Pix.prototype.toCanvas = function () { return this; };
const W = { L, interiors: {}, surfaces: {}, reserved: [], colliders: [], furniture: [], ctx: {} };
const tags = { hospital: ['medical', 'nursing'], firestation: ['crew'], office: ['office'], police: ['police'], station: ['rail'] };
for (const id of Object.keys(tags)) fitPublic(W, L.place(id));
finishFurniture(W);
for (const [id, roles] of Object.entries(tags)) test(id + ' has matched painted fittings, clear role spots and a door', () => {
  const p = L.place(id), room = W.interiors[id];
  const painted = paintInterior(specFromPlace(p), room);
  if (id === 'police') {
    const bars = painted.furniture.filter(a => a.kind === 'grille');
    assert.equal(bars.length, 3);
    for (const cell of room.cells) {
      assert.ok(bars.some(b => Math.abs(b.x + p.x - p.w / 2 - cell.x) < 0.01 &&
        b.z + p.z - p.d / 2 > cell.z && b.w >= 60 && b.canvas.any()));
    }
  }
  assert.deepEqual(painted.unmatched, []);
  assert.equal(painted.furniture.length, room.furniture.length);
  assert.ok(painted.furniture.every(f => f.canvas.any()));
  for (const role of roles) assert.ok(room.spots.some(s => s.tag === role));
  for (const f of room.furniture) {
    assert.ok(f.minX >= p.x - p.w / 2 && f.maxX <= p.x + p.w / 2 && f.minZ >= p.z - p.d / 2 && f.maxZ <= p.z + p.d / 2, f.kind);
    for (const g of room.furniture) if (g !== f) {
      assert.ok(f.minX >= g.maxX || f.maxX <= g.minX || f.minZ >= g.maxZ || f.maxZ <= g.minZ, f.kind + ' overlaps ' + g.kind);
    }
  }
  for (const spot of [...room.spots.filter(s => s.kind === 'counter'), p.entrance]) {
    for (const f of W.colliders) assert.ok(spot.x < f.minX - 0.25 || spot.x > f.maxX + 0.25 || spot.z < f.minZ - 0.25 || spot.z > f.maxZ + 0.25, JSON.stringify({ spot, f }));
  }
});
const ctx = { layout: L, world: W, npcs: { list: [] }, life: { train: { state: 'away' } } };
const panels = annexes(ctx);
for (const [id, minX, w] of [['ward', 110, 16], ['physio', 144, 16], ['parcels', -79, 17.5], ['mess', -62, 17.3], ['signals', -44, 12.8], ['stores', -31, 20.3]]) {
  test(id + ' has usable fittings and a readout', () => {
    const clinic = minX > 0;
    const type = annexType({ minX, kind: 'civic', blockType: clinic ? 'infirmary' : 'station' });
    assert.equal(type, id);
    const d = clinic ? 26 : 16;
    const painted = paintInterior({ id: 'annex-' + id, type, w, d, facing: 's' });
    assert.ok(painted.furniture.length > 5);
    for (const f of painted.furniture) assert.ok(f.canvas.any() && f.z <= d && f.z >= f.dz && f.x > 0 && f.x < w, f.kind);
    assert.ok(panels[type].action());
  });
}
test('overflow beds follow real admissions and live notices reflect changes', () => {
  assert.equal(patientBed(ctx, 0), null);
  ctx.npcs.list = Array.from({ length: 33 }, (_, id) => ({ id, life: { hospital: true } }));
  const beds = ctx.npcs.list.map(n => patientBed(ctx, n.id));
  assert.equal(beds.filter(b => b?.place === 'hospital').length, 20);
  assert.equal(beds.filter(b => b?.place === 'ward').length, 12);
  assert.equal(beds[32], null);
  assert.equal(new Set(beds.slice(0, 32).map(b => [b.x, b.z].join())).size, 32);
  assert.match(panels.ward.action(), /1 beyond capacity/);
  ctx.life.train.state = 'dwell';
  assert.match(panels.signals.action(), /at the platform/);
});
for (const jobKey of ['police', 'policeLate', 'policeNight']) test(jobKey + ' starts with a briefing and then goes out', () => {
  const resident = { jobKey, age: 40, traits: [], persona: {}, needs: {}, friends: [], home: L.RESIDENCES[0].id };
  const plan = makePlan(makeRng(101), resident, { weekdayIdx: 0, rain: 0 });
  const i = plan.findIndex(b => b.act === 'briefing' && b.place === 'police');
  assert.ok(i >= 0);
  assert.equal(plan[i].patrol, undefined);
  assert.equal(plan[i + 1].patrol, true);
  assert.equal(plan[i].e, plan[i + 1].s);
});
