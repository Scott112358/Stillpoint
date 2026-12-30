import test from 'node:test';
import assert from 'node:assert/strict';
import { makePresentation, frameLimit, compactGraphics, softwareFrames } from '../src/core/presentation.js';
import { PixelView } from '../src/pixel/view.js';
import * as L from '../src/core/layout.js';
import { indoorActivity } from '../src/lives/indoors.js';

test('software rendering polls a single fence without blocking the CPU', () => {
  let status = 1, releases = 0, lost = false;
  const gl = {
    TIMEOUT_EXPIRED:1, SYNC_GPU_COMMANDS_COMPLETE:2,
    isContextLost: () => lost, fenceSync: () => 10, flush() {},
    clientWaitSync(f, flags, ns) {
      assert.deepEqual([f,flags,ns],[10,0,0]);
      return status;
    },
    deleteSync() { releases++; },
  };
  const queue = softwareFrames(gl);
  assert.equal(queue.busy(),false);
  queue.submitted();
  assert.equal(queue.busy(),true);
  assert.equal(queue.busy(),true);
  status=3;
  assert.equal(queue.busy(),false);
  assert.equal(releases,1);
  queue.submitted();
  lost = true;
  assert.equal(queue.busy(),true);
  lost = false;
  assert.equal(queue.busy(),false);
});

test('compact caches respect low quality and coarse hardware hints', () => {
  assert.ok(compactGraphics('low', {}));
  assert.ok(compactGraphics('high', { deviceMemory:4 }));
  assert.ok(!compactGraphics('high', { deviceMemory:8 }));
  assert.ok(!compactGraphics('med', {}));
});

test('the frame limit affects presentation only, at common and fractional display rates', () => {
  for (const rate of [60, 75, 120, 144, 165]) for (const cap of [0, 30, 60]) {
    const canvas = makePresentation();
    canvas.setLimit(cap);
    let draws = 0;
    for (let i = 0; i < rate * 10; i++) if (canvas.due(i * 1000 / rate, false)) draws++;
    assert.equal(draws, (cap || rate) * 10);
  }
  const canvas = makePresentation();
  canvas.setLimit(30);
  assert.ok(canvas.due(0, false));
  assert.ok(!canvas.due(16, false));
  assert.ok(canvas.due(20, false, true)); // resize
  assert.ok(canvas.due(10000, false));
  assert.ok(!canvas.due(10001, false)); // no burst after a slow frame
});

test('menu redraws are sparse, opening and leaving a menu paint immediately', () => {
  const canvas = makePresentation();
  canvas.setLimit(30);
  assert.ok(canvas.due(0, false));
  let draws = 0;
  for (let i = 0; i < 120; i++) if (canvas.due(1 + i * 1000 / 60, true)) draws++;
  assert.equal(draws, 16);
  assert.ok(canvas.due(1999, false));
  assert.ok(!canvas.due(2001, false));
  canvas.setLimit('0');
  assert.ok(canvas.due(2002, false));
});

test('frame limit survives reload and handles unavailable browser storage', () => {
  let value;
  const prefs = { getItem: () => value, setItem: (k, v) => { value = v; } };
  makePresentation(prefs).setLimit('30');
  assert.equal(makePresentation(prefs).limit, 30);
  assert.equal(frameLimit('garbage'), 0);
  const blocked = () => { throw new Error('no storage'); };
  const canvas = makePresentation({ getItem: blocked, setItem: blocked });
  canvas.setLimit('60');
  assert.equal(canvas.limit, 60);
});

test('guard pixel crop skips one draw only at 1× and resets when zooming or adding effects', () => {
  let w = 701, h = 509;
  const renderer = { getDrawingBufferSize: v => v.set(w,h), setRenderTarget() {}, setClearColor() {}, clear() {} };
  const view = new PixelView({ renderer });
  const draws = [];
  view._quad = (m,t) => draws.push(t);
  const render = () => { draws.length = 0; view.render(() => {}); };
  const p = view.addPass({ direct:true, fragment:'vec4 pass(vec2 uv){return vec4(1.);}' });
  const offset = p.mat.uniforms.uPassOrigin.value;
  view.setZoom(1);
  for (const x of [1,2]) for (const y of [1,2]) {
    view.U.uOffset.value.set(x,y);
    render();
    assert.deepEqual(draws, [null]);
    assert.deepEqual(offset.toArray(), [x,2-y]);
  }
  view.setZoom(2); render();
  assert.deepEqual(offset.toArray(), [0,0]);
  assert.equal(draws.length, 2);
  view.setZoom(1);
  view.addPass({ screen:true, fragment:'vec4 pass(vec2 uv){return vec4(1.);}' });
  render();
  assert.equal(draws.length, 3);
  assert.equal(draws[2], null);
  const targets = view.screenPing;
  view.setZoom(2); w = 702; h = 510; view.resize(); render();
  assert.equal(view.screenPing, targets);
  for (const rt of targets) assert.deepEqual([rt.width, rt.height], [702,510]);
});

test('place index preserves original identity and first match', () => {
  const all = [...L.ALL_PLACES,...L.RESIDENCES,...L.FLATS];
  for (const p of all) assert.equal(L.place(p.id),all.find(t=>t.id===p.id));
  assert.equal(L.place('missing-building'),null);
});

test('per-address groups agree with full checks for dinner, guests and shared facilities', () => {
  const home = L.RESIDENCES[0].id;
  const person = (id, at) => ({ id, first:id, home, at, inside:true, life:{acts:[]}, plan:[{s:0,e:24,kind:'home',place:home}] });
  const [a,b,c,d] = [person('A',home),person('B',home),person('C','away'),person('D',home)];
  const ctx = {npcs:{list:[c,a,b,d]}, time:{worldSeconds:3600}, layout:L, justice:{isHeld:id=>id==='D'}};
  for (const item of [{act:'having dinner',eat:'dinner'},{act:'in the shower'}, {act:'preparing dinner',cook:true}]) {
    for (const n of ctx.npcs.list) n.life.acts=[{s:0,e:24,...item}];
    for (const n of [a,b]) {
      assert.deepEqual(indoorActivity(ctx,n,false,[a,b,d]),indoorActivity(ctx,n));
      assert.deepEqual(indoorActivity(ctx,n,true,[]),indoorActivity(ctx,n,true));
    }
  }
  a.plan[0].act='hosting'; a.plan[0].guests=['B','C','D'];
  assert.deepEqual(indoorActivity(ctx,a,false,[a,b,d]),indoorActivity(ctx,a));
});
