// Atlas pages for painter canvases. Shelf-packs every sprite canvas into pages up to 2048², splits art wider/taller
// than a page into strips, crops glow masks to their lit bounding box (packed on the same page), and uploads
// new rects once per frame straight from the painter's pixels (perf: pages are GPU textures only; there is no
// 16 MB staging canvas per page any more, whose deferred drawImage + getImageData cost up to ~120 ms a frame). Pages belong to an owner: null = permanent (people, vehicles, trees, props),
// or a string (a streamed building chunk) whose pages can be evicted and reused as a whole.
// Asset = { key, owner, w, h, ax, ay, frames: [{ parts: [{ page, x, y, w, h, ax, ay, gx, gy, gox, goy, gw, gh }] }], anims }.
import * as THREE from 'three';
import { spriteSurface } from './fx/surfaces.js';

export const PAGE = 2048;
const GUT = 1;

class Page {
  constructor(index, width, height) {
    this.index = index; this.owner = null; this.free = false;
    this.shelves = []; this.top = 0; this.used = 0; this.rects = []; // rects: pending uploads [x, y, w, h, pixels, rowLength, skipX, skipY]
    // GPU side: immutable RGBA8 storage allocated EMPTY (dataReady = false: three only calls texStorage2D), then
    // only the rects packed into it are uploaded (texSubImage2D). A new page used to upload its whole 16 MB canvas
    // in one frame (100-350 ms on integrated GPUs). Nothing samples outside its own rects, so the rest never matters.
    const t = new THREE.DataTexture(null, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.source.dataReady = false;
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false; t.unpackAlignment = 4;
    t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    this.tex = t; this.dirty = true;
  }
  // Keep texture identity (also held by shadow materials). After dispose, Three
  // allocates fresh immutable storage at the new dimensions on the next upload.
  reset(owner, width, height) {
    this.owner = owner; this.free = false; this.dirty = true;
    this.tex.image.width = width; this.tex.image.height = height;
    this.shelves.length = this.top = this.used = this.rects.length = 0;
  }
  get bytes() { return this.free ? 0 : this.tex.image.width * this.tex.image.height * 4; }
  alloc(w, h) {
    const W = w + GUT * 2, H = h + GUT * 2;
    if (W > this.tex.image.width || H > this.tex.image.height) return null;
    let best = null;
    for (const s of this.shelves) if (s.h >= H && s.x + W <= this.tex.image.width && (!best || s.h < best.h)) best = s;
    const take = (s) => { const x = s.x; s.x += W; this.used += W * H; return { x: x + GUT, y: s.y + GUT, shelf: s }; };
    if (best && best.h <= H * 1.6 + 8) return take(best);
    if (this.top + H > this.tex.image.height) return best ? take(best) : null;
    const s = { y: this.top, h: H, x: 0 }; this.shelves.push(s); this.top += H;
    return take(s);
  }
}

// bounding box of opaque pixels of a canvas region (null if empty)
// (perf: one 32-bit read per pixel, rows scanned in from top and bottom and only the span between them for
//  the columns; alpha is the top byte of a little-endian RGBA word. Same box as the old per-byte scan.)
const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
// full RGBA of a canvas once per asset (painter canvases are CPU-backed: a copy, not a GPU readback)
function pixelsOf(cv) {
  if (cv.__cv) return { d: new Uint8ClampedArray(cv.d), W: cv.w, H: cv.h };
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data; return { d, W: cv.width, H: cv.height };
}
// the region (x, y, w, h) of a pixel buffer as an upload source: the buffer itself with row length + skips when
// the region lies inside it, else a zero-padded copy (drawImage used to clip the same way onto a cleared page)
function region(P, x, y, w, h) {
  if (x >= 0 && y >= 0 && x + w <= P.W && y + h <= P.H) return [P.d, P.W, x, y];
  const out = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) { const sy = y + j; if (sy < 0 || sy >= P.H) continue; const x0 = Math.max(0, x), x1 = Math.min(P.W, x + w); if (x1 > x0) out.set(P.d.subarray((sy * P.W + x0) * 4, (sy * P.W + x1) * 4), (j * w + (x0 - x)) * 4); }
  return [out, w, 0, 0];
}
function opaqueBox(P, x, y, w, h) {
  const [d, RW, sx, sy] = region(P, x, y, w, h), at = (i, j) => (sy + j) * RW + sx + i;
  if (!LE) { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[at(i, j) * 4 + 3] > 127) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; }
  const u = new Uint32Array(d.buffer, d.byteOffset, d.length >> 2), on = (k) => (u[k] >>> 24) > 127;
  const rowHas = (j) => { for (let i = at(0, j), e = i + w; i < e; i++) if (on(i)) return true; return false; };
  let y0 = 0; while (y0 < h && !rowHas(y0)) y0++;
  if (y0 === h) return null;
  let y1 = h - 1; while (y1 > y0 && !rowHas(y1)) y1--;
  let x0 = w, x1 = -1;
  for (let j = y0; j <= y1; j++) {
    const r = at(0, j);
    for (let i = 0; i < x0; i++) if (on(r + i)) { x0 = i; break; }
    for (let i = w - 1; i > x1; i--) if (on(r + i)) { x1 = i; break; }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export class Atlas {
  constructor() { this.pages = []; this.assets = new Map(); this.onPage = null; this.chunkHeights = new Map(); }
  _newPage(owner, width = PAGE, height = PAGE) {
    const f = this.pages.find((p) => p.free);
    if (f) { f.reset(owner, width, height); return f; }
    const p = new Page(this.pages.length, width, height); p.owner = owner; this.pages.push(p); this.onPage?.(p); return p;
  }
  // place a block (and optionally a glow block) on one page of this owner
  _place(w, h, gw, gh, owner) {
    const tryPage = (p) => {
      const a = p.alloc(w, h); if (!a) return null;
      if (!gw) return { page: p.index, x: a.x, y: a.y, gx: -1, gy: -1 };
      const g = p.alloc(gw, gh);
      if (g) return { page: p.index, x: a.x, y: a.y, gx: g.x, gy: g.y };
      // A glow must live beside its sprite. Roll back the first reservation
      // if the second failed, including a newly created shelf.
      a.shelf.x -= w + 2 * GUT;
      p.used -= (w + 2 * GUT) * (h + 2 * GUT);
      if (!a.shelf.x) { p.top -= a.shelf.h; p.shelves.pop(); }
      return null;
    };
    let overflow = false;
    for (const p of this.pages) if (!p.free && p.owner === owner) {
      const r = tryPage(p); if (r) return r;
      overflow = true;
    }
    // A handful of signs can spill from a full street onto another page.
    // Reserve only a shallow strip for these, or enough for the largest sprite.
    const budget = this.chunkHeights.get(owner);
    const preferred = overflow && budget ? 512 :
      overflow && owner == null && this.ctx?.compactGraphics ? 1024 : budget || PAGE;
    const minH = h + 2 * GUT + (gw && w + gw + 4 * GUT > PAGE ? gh + 2 * GUT : 0);
    const height = Math.max(preferred, Math.ceil(minH / 64) * 64);
    if (height <= PAGE) { const r = tryPage(this._newPage(owner, PAGE, height)); if (r) return r; }
    throw new Error(`pixel atlas: ${w}x${h} does not fit a page`);
  }
  _blit(page, src, sx, sy, w, h, dx, dy) { const [d, RW, x, y] = region(src, sx, sy, w, h); this.pages[page].rects.push([dx, dy, w, h, d, RW, x, y]); }
  // cv, glow: pixel buffers from pixelsOf()
  _packRegion(cv, glow, rx, ry, rw, rh, ax, ay, owner) {
    const parts = []; const lim = PAGE - GUT * 2;
    // Even a fully lit oversized sprite must fit its glow on the same page.
    const stepY = glow && rw > PAGE / 2 - 2 * GUT ? PAGE / 2 - 2 * GUT : lim;
    for (let oy = 0; oy < rh; oy += stepY) for (let ox = 0; ox < rw; ox += lim) {
      const w = Math.min(lim, rw - ox), h = Math.min(stepY, rh - oy);
      const gb = glow ? opaqueBox(glow, rx + ox, ry + oy, w, h) : null;
      const pl = this._place(w, h, gb?.w || 0, gb?.h || 0, owner);
      this._blit(pl.page, cv, rx + ox, ry + oy, w, h, pl.x, pl.y);
      if (gb) this._blit(pl.page, glow, rx + ox + gb.x, ry + oy + gb.y, gb.w, gb.h, pl.gx, pl.gy);
      parts.push({ page: pl.page, x: pl.x, y: pl.y, w, h, ax: ax - ox, ay: ay - oy, gx: pl.gx, gy: pl.gy, gox: gb?.x || 0, goy: gb?.y || 0, gw: gb?.w || 0, gh: gb?.h || 0 });
    }
    return parts;
  }
  // Register painter output under a key (cached). `src` may be the object or a function returning it.
  asset(key, src, owner = null) {
    let a = this.assets.get(key); if (a) return a;
    const pf = this.ctx?.perf?.on ? this.ctx.perf : null, t0 = pf ? performance.now() : 0; // perf: lazy paints + packing
    const o = typeof src === 'function' ? src() : src;
    if (!o || !o.canvas) throw new Error(`pixel asset ${key}: painter returned no canvas`);
    const cvs = o.canvas, gls = o.glow?.canvas || o.glow || null;
    const W = o.w ?? cvs.width ?? cvs.w, H = o.h ?? cvs.height ?? cvs.h;
    const cv = pixelsOf(cvs), glow = gls ? pixelsOf(gls) : null;
    const frames = [];
    const building = typeof key === 'string' && key.startsWith('bld:');
    if (o.frames?.length || building) {
      // All headings share a rectangular canvas. Upload only the visible
      // silhouette's bounds, retaining the original frame for shadow shear.
      const trim = building || (typeof key === 'string' && (key.startsWith('ani:') || key.startsWith('veh:')));
      const regions = o.frames?.length ? o.frames : [{ x:0, y:0, w:W, h:H }];
      for (const f of regions) {
        const ax = f.ax ?? o.ax ?? f.w / 2, ay = f.ay ?? o.ay ?? f.h;
        const box = trim && f.w < PAGE - 2 && f.h < PAGE - 2 && opaqueBox(cv, f.x, f.y, f.w, f.h);
        if (!box) frames.push({ parts: this._packRegion(cv, glow, f.x, f.y, f.w, f.h, ax, ay, owner) });
        else {
          const parts = this._packRegion(cv, glow, f.x + box.x, f.y + box.y, box.w, box.h, ax - box.x, ay - box.y, owner);
          for (const part of parts) { part.originalH = f.h; part.originalAy = ay; }
          frames.push({ parts });
        }
      }
    } else frames.push({ parts: this._packRegion(cv, glow, 0, 0, W, H, o.ax ?? W / 2, o.ay ?? H, owner) });
    const surface = spriteSurface(key, o.kind);
    if (surface) for (const frame of frames) for (const part of frame.parts) {
      part.surface = surface;
      part.eaves = o.facadeY == null ? 0 : o.ay - o.facadeY;
    }
    a = { key, owner, w: W, h: H, ax: o.ax, ay: o.ay, frames, anims: o.anims || null, meta: o.meta || (o.kind ? {kind:o.kind} : null) };
    this.assets.set(key, a);
    if (pf) { const ms = performance.now() - t0; pf.count('paints'); pf.count('paintMs', ms); if (ms > 4) pf.count('paintMs.' + key.slice(0, key.indexOf(':') + 1 || 6), ms); }
    return a;
  }
  // Fixed-size live sprites with a full glow slot. Reuse both rectangles
  // when the content changes, even if the lit bounds move between updates.
  live(key, revision, paint, owner = null) {
    let a = this.assets.get(key);
    if (a && a.revision === revision) return a;
    const { canvas, glow, w, h, ax, ay } = paint();
    if (!a) {
      const part = { ...this._place(w, h, w, h, owner), w, h, ax, ay, gox: 0, goy: 0, gw: w, gh: h };
      a = { key, owner, w, h, ax, ay, frames: [{ parts: [part] }] };
      this.assets.set(key, a);
    }
    if (w !== a.w || h !== a.h) throw new Error('Live sprite changed size: ' + key);
    const p = a.frames[0].parts[0];
    this._blit(p.page, pixelsOf(canvas), 0, 0, w, h, p.x, p.y);
    this._blit(p.page, pixelsOf(glow), 0, 0, w, h, p.gx, p.gy);
    a.revision = revision;
    return a;
  }
  has(key) { return this.assets.has(key); }
  // drop every asset and page of an owner (the caller removes its sprite handles first)
  evict(owner) {
    for (const [k, a] of this.assets) if (a.owner === owner) this.assets.delete(k);
    for (const p of this.pages) if (p.owner === owner && !p.free) { p.free = true; p.owner = undefined; p.rects.length = 0; p.tex.dispose(); }
  }
  // Upload new art: a new page gets empty GPU storage (initTexture), then only the rects packed since the last
  // flush go up (texSubImage2D), so neither a new page nor streaming a building chunk re-sends a 16 MB page.
  flush(renderer) {
    if (!renderer) return;
    for (const p of this.pages) {
      if (p.free || !p.rects.length && !p.dirty) continue;
      let pr = renderer.properties.get(p.tex);
      const pf = this.ctx?.perf?.on ? this.ctx.perf : null;
      if (p.dirty || !pr.__webglTexture || pr.__version !== p.tex.version) { p.tex.needsUpdate = true; renderer.initTexture(p.tex); p.dirty = false; pr = renderer.properties.get(p.tex); if (!pr.__webglTexture) continue; }
      const gl = renderer.getContext(), st = renderer.state;
      st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, pr.__webglTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      if (pf) { pf.count('atlasUploads', p.rects.length); for (const q of p.rects) pf.count('atlasUploadKB', q[2] * q[3] * 4 / 1024); }
      const t0 = pf ? performance.now() : 0;
      for (const [x, y, w, h, d, RW, sx, sy] of p.rects) {
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, RW); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, sx); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, sy);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
      }
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      if (pf) pf.count('uploadMs', performance.now() - t0);
      p.rects.length = 0;
    }
  }
  stats() { const live = this.pages.filter((p) => !p.free); return { pages: live.length, pagesTotal: this.pages.length, assets: this.assets.size, mb: Math.round(live.reduce((n, p) => n + p.bytes, 0) / 1048576) }; }
}

// Frame lookup for an anim/direction (with mirror fallbacks). Returns { frame, flip }.
const MIRROR = { left: 'right', right: 'left', w: 'e', e: 'w', nw: 'ne', ne: 'nw', sw: 'se', se: 'sw', n: 'n', s: 's', up: 'up', down: 'down' };
const NEAR8 = { n: ['up'], s: ['down'], e: ['right'], w: ['left'], ne: ['n', 'e', 'up', 'right'], nw: ['n', 'w', 'up', 'left'], se: ['s', 'e', 'down', 'right'], sw: ['s', 'w', 'down', 'left'], up: ['n'], down: ['s'], left: ['w'], right: ['e'] };
export function pickFrame(asset, anim, dir, t) {
  const A = asset.anims; if (!A) return { frame: 0, flip: false };
  const an = A[anim] || A.idle || A.walk || A[Object.keys(A)[0]];
  if (!an) return { frame: 0, flip: false };
  let seq = an[dir], flip = false;
  if (!seq && an[MIRROR[dir]] && MIRROR[dir] !== dir) { seq = an[MIRROR[dir]]; flip = true; }
  if (!seq) for (const d of NEAR8[dir] || []) { if (an[d]) { seq = an[d]; break; } if (an[MIRROR[d]]) { seq = an[MIRROR[d]]; flip = MIRROR[d] !== d; break; } }
  if (!seq) { seq = an.down || an.s || Object.values(an).find(Array.isArray) || [0]; flip = false; }
  if (!Array.isArray(seq) || !seq.length) return { frame: 0, flip: false };
  const fps = an.fps || 8;
  return { frame: seq[Math.floor(t * fps) % seq.length] | 0, flip };
}
