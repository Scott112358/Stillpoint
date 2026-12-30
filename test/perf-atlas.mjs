import assert from 'node:assert/strict';
import { Atlas, PAGE } from '../src/pixel/atlas.js';
import { SpriteSystem } from '../src/pixel/sprites.js';
import { makePaintPool } from '../src/pixel/paintpool.js';
import { characterFrames } from '../src/pixel/characters.js';
import { paintVehicleHeading } from '../src/pixel/art/vehicles.js';

const raw = (w, h) => ({ __cv: 1, w, h, d: new ArrayBuffer(4 * w * h) });
const frame = (w, h) => ({ canvas: raw(w, h), ax: 0, ay: 0 });

// Overflow is small by default but a large next sprite and its glow can fit.
{
  const A = new Atlas();
  A.chunkHeights.set('street', PAGE);
  A._place(PAGE - 2, PAGE - 2, 0, 0, 'street');
  A._place(100, 24, 0, 0, 'street');
  assert.equal(A.stats().mb, 20);
  const p = A._place(1500, 700, 1000, 690, 'street');
  assert.ok(p.gy + 690 <= A.pages[p.page].tex.image.height);
  A.evict('street');
  assert.equal(A.stats().mb, 0);
  A.ctx = { compactGraphics:true };
  A._place(PAGE - 2, PAGE - 2, 0, 0, null);
  A._place(50, 50, 0, 0, null);
  assert.equal(A.stats().mb, 24);
}

// One page per owner, no memory pinned by an evicted upload. Reuse an
// existing texture object at a different size without invalidating materials.
{
  const A = new Atlas();
  A.chunkHeights.set('sparse', 512);
  A.asset('home', frame(5, 6), 'sparse');
  const page = A.pages[0], tex = page.tex;
  let released = 0;
  tex.addEventListener('dispose', () => released++);
  assert.equal(A.stats().mb, 4);
  A.evict('sparse');
  assert.equal(A.stats().mb, 0);
  assert.equal(page.rects.length, 0);
  assert.equal(released, 1);
  assert.equal(A.has('home'), false);
  A.asset('village', frame(12, 4));
  assert.equal(page.tex, tex);
  assert.equal(tex.image.height, PAGE);
  assert.equal(A.stats().mb, 16);
  assert.equal(A.stats().pagesTotal, 1);
}

// Simultaneous clocks of the same size share both slots. Other radii and
// evictions do not disturb them, and a time change uploads both images.
{
  const A = new Atlas();
  let paints = 0;
  const clock = (r, minute) => A.live('clock:' + r, minute, () => {
    paints++;
    return { ...frame(r, r), w: r, h: r, glow: raw(r, r) };
  });
  const hall = clock(57, 0), station = clock(27, 0);
  assert.equal(clock(57, 0), hall);
  assert.equal(paints, 2);
  assert.notEqual(hall, station);
  const p = A.pages[0], used = p.used;
  A.asset('facade', frame(10, 10), 'chunk');
  A.evict('chunk');
  for (let m = 1; m < 720; m++) {
    p.rects.length = 0;
    assert.equal(clock(57, m), hall);
    assert.equal(clock(27, m), station);
    assert.equal(p.rects.length, 4);
  }
  assert.equal(A.assets.size, 2);
  assert.equal(p.used, used);
}

// A failed glow reservation must leave neither a partial shelf nor a hole.
{
  const A = new Atlas();
  A._place(1498, 2046, 0, 0, null);
  const p = A.pages[0], used = p.used;
  const dst = A._place(400, 2000, 400, 200, null);
  assert.equal(dst.page, 1);
  assert.equal(p.used, used);
  assert.equal(A._place(546, 2046, 0, 0, null).page, 0);
  const sweep = A.asset('long', frame(2054, 2));
  assert.deepEqual(sweep.frames[0].parts.map(p => [p.w, p.ax]), [[2046, 0], [8, -2046]]);
}

// A worker result can be consumed directly before its callback runs.
// A synchronous fallback must cancel redundant work without breaking the
// fire scanner, whose non-blocking take() merely polls.
{
  let worker;
  globalThis.__SP_PAINT_WORKER__ = 'stub';
  globalThis.OffscreenCanvas = class {};
  globalThis.Worker = class {
    constructor() { worker = this; }
    postMessage(m) { this.job = m; }
    finish(out, bytes) { this.onmessage({ data: { out, bytes, id: this.job.id } }); }
  };
  const pool = makePaintPool({ qp: (_, d) => d, quality: 'low' });
  let calls = 0;
  const pixels = frame(6, 5);
  pool.request('a', 'animal', {}, 0, () => calls++);
  pool.pump();
  worker.finish(pixels, 1 << 20);
  assert.equal(pool.readyMB, 1);
  const A = new Atlas();
  A.asset('a', pool.take('a', true));
  assert.equal(A.pages[0].rects[0][4].buffer, pixels.canvas.d);
  assert.equal(pool.readyMB, 0);
  pool.pump();
  assert.equal(calls, 0);
  pool.request('b', 'building', {}, 0);
  pool.pump();
  assert.equal(pool.take('b', true), null);
  worker.finish(pixels, 2 << 20);
  assert.equal(pool.has('b'), false);
  pool.request('fire', 'fire', {}, 0);
  pool.pump();
  assert.equal(pool.take('fire'), null);
  assert.equal(pool.has('fire'), true);
  worker.finish(pixels, 7 << 20);
  pool.request('c', 'animal', {}, 8, () => calls++);
  pool.pump();
  worker.finish(pixels, 7 << 20);
  assert.equal(pool.readyMB, 7);
  assert.equal(pool.has('c'), false);
  pool.forget(() => true);
  assert.equal(pool.readyMB, 0);
  pool.request('d', 'vehicleHeading', {}, 1, () => calls++);
  pool.pump();
  worker.finish(pixels, 1 << 20);
  pool.pump();
  assert.equal(calls, 1);
  assert.equal(pool.readyMB, 0);
}

const view = {
  U: { uPPM: { value: 16 }, uVScale: { value: .75 }, uCamPx: { value: { x: 0, y: 0 } }, uRes: { value: { x: 640, y: 360 } } },
  zoom: 1, blitMat: { uniforms: { tPeople: { value: null } } }
};

// An offscreen batch can still cast shadows. Empty batches never render,
// even after their page index is recycled for another owner.
{
  const S = new SpriteSystem(view);
  const tree = S.asset('trees', frame(10, 10), 'forest');
  const h = S.add(tree, { x: 100, z: 10 });
  S.sync();
  assert.equal(S.stat[0].mesh.visible, false);
  const seen = [];
  const r = { render(scene) { seen.push(scene.children.filter(m => m.visible).length); } };
  S.renderWith(r, null, () => ({}));
  assert.equal(S.stat[0].mesh.visible, false);
  h.set({ x: 10 });
  S.sync();
  assert.equal(S.stat[0].mesh.visible, true);
  h.remove();
  S.evict('forest');
  const car = S.asset('car', frame(10, 10));
  S.draw(car, 0, 1, 0, 1);
  S.sync();
  S.render(r, null);
  assert.deepEqual(seen, [1, 0, 1]);
  S.beginFrame();
  S.draw(car, 0, 1, 0, 1, { sil: 1 });
  S.sync();
  S.render(r, null);
  assert.deepEqual(seen.slice(-3), [0, 1, 1]);
}

// Supply storage for a real software vehicle painter, no browser required.
let fineReads = 0;
globalThis.Path2D = class { ellipse() {} };
globalThis.document = { createElement() {
  const canvas = {};
  const ctx = new Proxy({
    canvas,
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(im) { this.im = im; },
    getImageData(x, y, w, h) { if (w === 128 && h === 168) fineReads++; return this.im || this.createImageData(w, h); },
    im: null,
  }, { get: (o, k) => k in o ? o[k] : () => {} });
  canvas.getContext = () => ctx;
  return canvas;
} };
{
  const A = new Atlas();
  let orig = 0, trimmed = 0;
  for (const dir of [0, 2, 4]) {
    const out = paintVehicleHeading('hatch', {}, dir);
    const part = A.asset('veh:' + dir, out).frames[0].parts[0];
    const dx = out.ax - part.ax, dy = out.ay - part.ay;
    assert.equal(part.originalH, out.fh);
    assert.equal(part.originalAy, out.ay);
    const body = out.canvas.getContext().im.data, glow = out.glow.getContext().im.data;
    for (let y = 0; y < out.fh; y++) for (let x = 0; x < out.fw; x++) {
      const i = (x + y * out.fw) * 4 + 3;
      if (body[i] < 128) continue;
      assert.ok(x >= dx && x < dx + part.w && y >= dy && y < dy + part.h);
      if (glow[i] >= 128) {
        assert.ok(x >= dx + part.gox && x < dx + part.gox + part.gw);
        assert.ok(y >= dy + part.goy && y < dy + part.goy + part.gh);
      }
    }
    orig += out.fw * out.fh;
    trimmed += part.w * part.h;
  }
  assert.ok(trimmed < orig);
  console.log('Vehicle body texels', { orig, trimmed });
}

{
  const S = new SpriteSystem(view), frames = characterFrames(S, { quality: 'low' });
  const player = { appearance: { skin: '#e4b48f', hairColor: '#3a2a1f', topColor: '#b3322a' } };
  const draw = () => { frames.begin(); return frames.draw(player, 'idle', 0, 0, true); };
  const a = draw();
  assert.equal(fineReads, 0);
  assert.equal(view.blitMat.uniforms.tPeople.value, null);
  view.zoom = 2;
  assert.equal(draw(), a);
  assert.equal(fineReads, 1);
  assert.equal(view.blitMat.uniforms.tPeople.value.image.height, 1344);
  draw();
  assert.equal(fineReads, 1);
}
// A classroom of seated people should not upload the same painting for
// every beat of the clock. Check exact re-use and visible pose changes.
{
  const S=new SpriteSystem(view),frames=characterFrames(S,{quality:'low'});
  const n={id:'pupil',look:{skin:'#f1c391',hair:'crop',hairColor:'#381f18',topColor:'#ac231f'}};
  const paint=(t,mode='sit',yaw=Math.PI,rain=null)=>{
    frames.begin();
    frames.draw(n,mode,yaw,t,false,rain,1,1);
  };
  const before=fineReads;
  paint(0);paint(.7);paint(1.3);paint(1.95);
  assert.equal(fineReads,before+1);
  const changes=fn=>{const at=fineReads;fn();assert.equal(fineReads,at+1);};
  changes(()=>paint(0,'idle'));
  changes(()=>paint(.7,'idle'));
  changes(()=>paint(.7,'sit',0));
  n.mood='happy';
  changes(()=>paint(.7,'sit',0));
  changes(()=>paint(.7,'sit',0,'#287fff'));
  n.look={...n.look,hair:'long'};
  changes(()=>paint(0));
  changes(()=>paint(.7));
  n.look.hairColor='#eedda1';n.lookV=1;
  changes(()=>paint(.7));
}
// A slot change can bring the whole village into view after the 128-tile
// portrait sheet was allocated. No two visible residents may share a tile.
{
  const S = new SpriteSystem(view), ctx = { quality:'low', npcs:{ list:[] } };
  const frames=characterFrames(S,ctx), look={skin:'#e4b48f',hairColor:'#3a2a1f',topColor:'#b3322a'};
  const player={appearance:look};
  view.zoom=2;
  frames.begin(); frames.draw(player,'idle',0,0,true);
  ctx.npcs.list=Array.from({length:150},(_,i)=>({id:'villager_'+i,look}));
  frames.begin();
  const crowd=[frames.draw(player,'idle',0,0,true),...ctx.npcs.list.map(n=>frames.draw(n,'idle',0,0))];
  const tiles=new Set(crowd.map(a=>-2-a.frames[0].parts[0].gx));
  assert.equal(tiles.size,151);
  const sheet=S.atlas.pages.find(p=>p.owner==='character-details');
  assert.equal(sheet.tex.image.height,1680);
  assert.equal(sheet.rects.length,151);
  for (const [x,y,w,h] of sheet.rects) {
    assert.ok(x+w<=sheet.tex.image.width && y+h<=sheet.tex.image.height);
  }
}
console.log('Atlas, culling, portraits and paint queue checks passed');
