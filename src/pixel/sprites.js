// Sprite renderer: one instanced quad mesh per (atlas page × static|dynamic). Depth = ground-anchor z,
// alpha-tested (binary alpha) so the depth buffer sorts everything in one pass with no CPU sort.
// Static sprites get handles (set/remove); dynamic sprites are re-submitted each frame with draw().
import * as THREE from 'three';
import { Atlas, pickFrame } from './atlas.js';
import { SURFACE_IDS } from './fx/surfaces.js';
import { roomMask, ROOM_MASK } from './fx/room-mask.js';

export const Z_NEAR = -1200, Z_FAR = 1600; // metres covered by the depth range (z key)
const STRIDE = 26; // floats per instance: pos4 rect4 anchor4 tint4 glow4 glowSize2 shadow2 surface2

export const SPRITE_VERT = /* glsl */`
uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uVS; uniform vec2 uZR;
uniform float uZPush; // metres added to the depth key (0 unless a material sets it; the silhouette pass uses it)
attribute vec4 iPos;    // x, y(elev), z, bias  (metres)
attribute vec4 iRect;   // page px: x, y, w, h
attribute vec4 iAnch;   // ax, ay, flip + 2·silhouette (0 none, 1 townsfolk, 2 player), alpha
attribute vec4 iTint;   // r, g, b, glowK
attribute vec4 iGlow;   // page px of the cropped glow block (x, y; -1 = none), its offset inside the frame (ox, oy)
attribute vec2 iGlowS;  // cropped glow block size
attribute vec2 iSurface;
varying vec3 vSurface;
varying vec2 vUv; varying vec2 vLocal; varying vec4 vGlow; varying vec2 vGlowS; varying vec4 vTint; varying float vAlpha; varying float vElev; varying float vSil;
vec2 spriteTexel(vec2 c) {
  vec2 ground = floor(vec2(iPos.x * uPPM, iPos.z * uPPM - iPos.y * uPPM * uVS) + 0.5);
  float flip = mod(iAnch.z, 2.0);
  float left = flip > 0.5 ? ground.x - (iRect.z - iAnch.x) : ground.x - iAnch.x;
  return vec2(left + c.x * iRect.z, ground.y - iAnch.y + c.y * iRect.w) - uCamPx;
}
void main() {
  vec2 c = position.xy; // 0..1, y down
  vec2 t = spriteTexel(c);
  float ux = mod(iAnch.z, 2.0) > 0.5 ? 1.0 - c.x : c.x; vSil = floor(iAnch.z / 2.0 + 0.01);
  vLocal = vec2(ux, c.y) * iRect.zw; vUv = iRect.xy + vLocal;
  vGlow = iGlow; vGlowS = iGlowS; vTint = iTint; vAlpha = iAnch.w; vElev = iPos.y;
  vSurface = vec3(iSurface, iAnch.y - vLocal.y + iPos.y * uPPM * uVS);
  float zk = clamp((iPos.z + iPos.w + uZPush - uZR.x) / (uZR.y - uZR.x), 0.0, 1.0);
  gl_Position = vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.999 - 1.998 * zk, 1.0);
}`;
export const BAYER = /* glsl */`
// Same 4x4 Bayer thresholds, assembled from their two 2x2 quadrants.
// Avoid indexing a private array in every surviving sprite fragment.
float bayer4(vec2 p) {
  ivec2 q=ivec2(floor(p));
  int x=q.x^q.y;
  int b=((x&1)<<3)|((q.y&1)<<2)|(x&2)|((q.y&2)>>1);
  return (float(b)+0.5)/16.0;
}`;
const FRAG = /* glsl */`
precision highp float;
uniform sampler2D tAtlas; uniform float uGlowK,uPPM;
uniform vec2 uCamPx, uRes;
varying vec3 vSurface;
${SURFACE_IDS}
${ROOM_MASK}
varying vec2 vUv; varying vec2 vLocal; varying vec4 vGlow; varying vec2 vGlowS; varying vec4 vTint; varying float vAlpha; varying float vElev; varying float vSil;
layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;
${BAYER}
void main() {
  vec4 t = texelFetch(tAtlas, ivec2(floor(vUv)), 0);
  if (t.a < 0.5) discard;
  // Street furniture can extend above its own pavement. Clip only
  // the projecting texels where a room has actually been revealed.
  if(uCount>0&&(vSurface.x==S_street||vSurface.x==S_lamp||vSurface.x==S_canopy)){
    vec2 at=(vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)+uCamPx)/uPPM;
    if(sheltered(at))discard;
  }
  // A dithered light painted on the pavement must keep the same texels
  // as the camera moves. Offset adjacent tiles to avoid reinforcing the
  // artist's own 4x4 stippling. Keep character fades in screen space.
  if (vAlpha < 0.999) {
#ifdef GROUND_SPRITE
    float threshold=bayer4(floor(vLocal) + floor(vLocal * .25));
#else
    float threshold=bayer4(gl_FragCoord.xy);
#endif
    if(vSurface.x==S_masonry||vSurface.x==S_interior||vSurface.x==S_wall||vSurface.x==S_cloth){
      // A roof and its cutaway must never discard the same texel. Keep
      // opposite halves of a world-anchored pattern throughout the fade.
      vec2 at=floor(vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)+uCamPx);
      threshold=bayer4(at);
      if(vSurface.x==S_masonry)threshold=1.-threshold;
    }else if(vSurface.x==S_canopy){
      // A foreground crown can cover several metres. Keep its gaps
      // stationary as the camera follows the player and branches sway.
      vec2 at=floor(vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)+uCamPx);
      vec3 seed=fract(at.xyx*.1031);
      seed+=dot(seed,seed.yzx+33.33);
      threshold=fract((seed.x+seed.y)*seed.z);
    }
    if(vSurface.x==S_masonry?threshold>vAlpha:threshold>=vAlpha)discard;
  }
  oColor = vec4(t.rgb * vTint.rgb, 1.0);
  oGlow = vec4(0.0);
  if (vGlow.x >= 0.0 && vTint.a * uGlowK > 0.0) {
    vec2 q = floor(vLocal) - vGlow.zw;
    if (q.x >= 0.0 && q.y >= 0.0 && q.x < vGlowS.x && q.y < vGlowS.y) { vec4 g = texelFetch(tAtlas, ivec2(vGlow.xy + q), 0); if (g.a > 0.5) oGlow = vec4(g.rgb * vTint.a * uGlowK, 1.0); }
  }
  float surface = vSurface.x;
  if(surface == S_masonry){
    if(vSurface.z > vSurface.y && vSurface.y > 0.) surface = S_roof;
    else if(t.b > t.r + .07 && t.g > t.r + .025) surface = S_glazing;
  }
  // Live portraits reserve negative glow indices below -1. High material
  // numbers on standing sprites identify the visible part to the camera.
  oData = vGlow.x < -1.5 ? vec4(floor(vLocal.x),128.0+floor(vLocal.y),-2.0-vGlow.x,255.0)/255.0
    : vec4(clamp(vSurface.z,0.,255.)/255., surface/255., clamp(vElev * 0.1, 0.0, 1.0), 1.0);
  // Reserve alpha byte 254 for visible player pixels. Other standing sprites use 255.
  if (vSil > 1.5) oData.a = 254.0 / 255.0;
}`;

// People hidden behind buildings, trees and other static sprites: drawn again (before the dynamic pass, with an
// inverted depth test) as a flat dithered silhouette, so you can always find yourself and the townsfolk.
// Only occluders more than 1.2 m in front count (buildings, trees), not the bench or chair someone sits on.
const SIL_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tAtlas;
varying vec2 vUv; varying vec2 vLocal; varying vec4 vGlow; varying vec2 vGlowS; varying vec4 vTint; varying float vAlpha; varying float vElev; varying float vSil;
layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;
${BAYER}
void main() {
  if (vSil < 0.5) discard;
  vec4 t = texelFetch(tAtlas, ivec2(floor(vUv)), 0);
  if (t.a < 0.5) discard;
  bool player = vSil > 1.5;
  if (bayer4(gl_FragCoord.xy) >= (player ? 0.75 : 0.5)) discard;
  oColor = vec4(player ? vec3(1.0, 0.93, 0.74) : vec3(0.78, 0.85, 0.95), 1.0);
  oGlow = vec4(0.0); oData = vec4(0.0, 0.0, clamp(vElev * 0.1, 0.0, 1.0), player ? 254.0 / 255.0 : 1.0);
}`;

function quadGeo(cap) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1);
  buf.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  g.setAttribute('iRect', new THREE.InterleavedBufferAttribute(buf, 4, 4));
  g.setAttribute('iAnch', new THREE.InterleavedBufferAttribute(buf, 4, 8));
  g.setAttribute('iTint', new THREE.InterleavedBufferAttribute(buf, 4, 12));
  g.setAttribute('iGlow', new THREE.InterleavedBufferAttribute(buf, 4, 16));
  g.setAttribute('iGlowS', new THREE.InterleavedBufferAttribute(buf, 2, 20));
  g.setAttribute('iShadow', new THREE.InterleavedBufferAttribute(buf, 2, 22));
  g.setAttribute('iSurface', new THREE.InterleavedBufferAttribute(buf, 2, 24));
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return { g, buf };
}

class Batch {
  constructor(sys, page, dynamic, ground = false) {
    this.sys = sys; this.page = page; this.dynamic = dynamic; this.cap = 0; this.n = 0; this.free = []; this.dirty = false;
    this.mat = sys.materialFor(page, ground ? 'ground' : 'main');
    this._grow(dynamic ? 32 : 64);
    this.resetBounds();
  }
  resetBounds() {
    this.left = this.top = Infinity; this.right = this.bottom = -Infinity;
    this.sil = false;
  }
  inView() {
    if (!this.active) return false;
    const U = this.sys.view.U, c = U.uCamPx.value, r = U.uRes.value;
    return this.right >= c.x && this.left <= c.x + r.x && this.bottom >= c.y && this.top <= c.y + r.y;
  }
  _grow(cap) {
    const old = this.geo ? this.buf.array : null;
    const { g, buf } = quadGeo(cap);
    if (old) buf.array.set(old.subarray(0, Math.min(old.length, cap * STRIDE)));
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g; }
    else { this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; }
    this.geo = g; this.buf = buf; this.cap = cap; this.dirty = true;
  }
  slot() {
    if (this.free.length === this.n) this.resetBounds();
    if (this.free.length) return this.free.pop();
    if (this.n >= this.cap) this._grow(this.cap * 2);
    return this.n++;
  }
  write(i, part, x, y, z, o) {
    const a = this.buf.array, k = i * STRIDE, tint = o.tint ?? 0xffffff;
    // Conservative screen-space bounds. Accumulate until a batch empties,
    // so removing or moving a sprite can only leave extra space. Shadow
    // passes have different projections and must ignore these bounds.
    const U = this.sys.view.U, ppm = U.uPPM.value;
    const left = x * ppm - (o.flip ? part.w - part.ax : part.ax), top = (z - y * U.uVScale.value) * ppm - part.ay;
    this.left = Math.min(this.left, left - 2); this.right = Math.max(this.right, left + part.w + 2);
    this.top = Math.min(this.top, top - 2); this.bottom = Math.max(this.bottom, top + part.h + 2);
    if (o.sil) this.sil = true;
    a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = o.bias || 0;
    a[k + 4] = part.x; a[k + 5] = part.y; a[k + 6] = part.w; a[k + 7] = part.h;
    a[k + 8] = part.ax; a[k + 9] = part.ay; a[k + 10] = (o.flip ? 1 : 0) + 2 * (o.sil || 0); a[k + 11] = o.alpha ?? 1;
    a[k + 12] = ((tint >> 16) & 255) / 255; a[k + 13] = ((tint >> 8) & 255) / 255; a[k + 14] = (tint & 255) / 255; a[k + 15] = o.glow ?? 1;
    a[k + 16] = part.gx; a[k + 17] = part.gy; a[k + 18] = part.gox || 0; a[k + 19] = part.goy || 0; a[k + 20] = part.gw || 0; a[k + 21] = part.gh || 0;
    a[k + 22] = part.originalH ?? part.h; a[k + 23] = part.originalAy ?? part.ay; this.dirty = true;
    a[k + 24] = o.surface ?? part.surface ?? 0; a[k + 25] = part.eaves || 0;
  }
  hide(i) { this.buf.array[i * STRIDE + 11] = 0; this.buf.array[i * STRIDE + 6] = 0; this.dirty = true; }
  sync() {
    this.active = this.n > this.free.length && !this.sys.atlas.pages[this.page].free;
    this.mesh.visible = this.inView();
    this.geo.instanceCount = this.active ? this.n : 0;
    if (this.dirty) { this.buf.needsUpdate = true; this.buf.clearUpdateRanges?.(); this.buf.addUpdateRange?.(0, this.n * STRIDE); this.dirty = false; }
  }
}

export class SpriteSystem {
  constructor(view) {
    this.view = view; this.atlas = new Atlas(); this.atlas.ctx = view.ctx; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.groundScene = new THREE.Scene(); this.groundScene.matrixWorldAutoUpdate = false; // flat art drawn with the ground (decks, platforms, floors)
    this.mats = []; this.gmats = []; this.smats = []; this.stat = []; this.dyn = []; this.gnd = []; this.handles = new Set();
    this.silhouettes = true;
    this.rooms = roomMask();
    this.vertexShader = SPRITE_VERT;
    this.atlas.onPage = (p) => { this.stat[p.index] = null; this.dyn[p.index] = null; this.gnd[p.index] = null; };
  }
  materialFor(page, kind = 'main') {
    const C = kind === 'ground' ? this.gmats : kind === 'sil' ? this.smats : this.mats;
    if (C[page]) return C[page];
    const U = this.view.U;
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SPRITE_VERT, fragmentShader: kind === 'sil' ? SIL_FRAG : FRAG,
      defines: kind === 'ground' ? {GROUND_SPRITE:1} : {},
      uniforms: { ...this.rooms, tAtlas: { value: this.atlas.pages[page].tex }, uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVS: U.uVScale, uZR: U.uZR, uGlowK: U.uGlowK, uZPush: { value: kind === 'sil' ? 1.2 : 0 } },
      depthTest: kind !== 'ground', depthWrite: kind === 'main', transparent: false,
    });
    if (kind === 'sil') m.depthFunc = THREE.GreaterDepth;
    C[page] = m; return m;
  }
  _batch(page, dynamic, ground = false) {
    const L = ground ? this.gnd : dynamic ? this.dyn : this.stat;
    if (!L[page]) { L[page] = new Batch(this, page, dynamic, ground); (ground ? this.groundScene : this.scene).add(L[page].mesh); }
    return L[page];
  }
  // statics, then silhouettes of people behind them, then the dynamic sprites
  render(r, cam) {
    for (const b of this.dyn) if (b) b.mesh.visible = false;
    r.render(this.scene, cam);
    for (const b of this.stat) if (b) b.mesh.visible = false;
    if (this.silhouettes) {
      let any = false;
      for (const b of this.dyn) if (b?.sil && b.inView()) {
        b.mesh.visible = true; b.mesh.material = this.materialFor(b.page, 'sil'); any = true;
      }
      if (any) r.render(this.scene, cam);
    }
    for (const b of this.dyn) if (b) { b.mesh.material = b.mat; b.mesh.visible = b.inView(); }
    r.render(this.scene, cam);
    for (const b of this.stat) if (b) b.mesh.visible = b.inView();
  }
  asset(key, src, owner = null) { return this.atlas.asset(key, src, owner); }
  evict(owner) { this.atlas.evict(owner); }
  has(key) { return this.atlas.has(key); }
  frameFor(asset, anim, dir, t) { return pickFrame(asset, anim, dir, t); }
  // persistent sprite → handle
  add(asset, o = {}) {
    const h = { asset, o: { ...o }, slots: [], alive: true };
    const place = () => {
      const fr = asset.frames[Math.min(asset.frames.length - 1, h.o.frame | 0)];
      // reuse slots when the part count matches
      if (h.slots.length !== fr.parts.length || h.slots.some((s, i) => s.page !== fr.parts[i].page)) { for (const s of h.slots) { s.b.hide(s.i); s.b.free.push(s.i); } h.slots = fr.parts.map((p) => { const b = this._batch(p.page, false, !!h.o.ground); return { b, i: b.slot(), page: p.page }; }); }
      fr.parts.forEach((p, i) => h.slots[i].b.write(h.slots[i].i, p, h.o.x || 0, h.o.y || 0, h.o.z || 0, h.o));
    };
    h.set = (p) => { if (!h.alive) return h; Object.assign(h.o, p); place(); return h; };
    h.remove = () => { if (!h.alive) return; h.alive = false; for (const s of h.slots) { s.b.hide(s.i); s.b.free.push(s.i); } h.slots = []; this.handles.delete(h); };
    place(); this.handles.add(h);
    return h;
  }
  // immediate-mode sprite for this frame
  draw(asset, frame, x, y, z, o = {}) {
    const fr = asset.frames[Math.min(asset.frames.length - 1, frame | 0)];
    for (const p of fr.parts) { const b = this._batch(p.page, true); const i = b.n >= b.cap ? (b._grow(b.cap * 2), b.n++) : b.n++; b.write(i, p, x, y, z, o); }
  }
  beginFrame() { for (const b of this.dyn) if (b) { b.n = 0; b.resetBounds(); } }
  sync() {
    this.atlas.flush(this.view.r);
    for (const b of this.stat) if (b) b.sync();
    for (const b of this.dyn) if (b) b.sync();
    for (const b of this.gnd) if (b) b.sync();
  }
  // Re-render every sprite batch with other materials (shadow casters etc.). `matFor(pageTexture, pageIndex)`
  // returns a material built on SPRITE_VERT's attributes (iPos, iRect, iAnch, iTint, iGlow, iGlowS); cache it yourself.
  renderWith(renderer, camera, matFor, { dynamic = true, statics = true, ground = false, visible } = {}) {
    const lists = ground ? [this.gnd, this.stat, this.dyn] : [this.stat, this.dyn];
    for (const L of lists) for (const b of L) if (b) {
      b.mesh.visible = b.active && (b.dynamic ? dynamic : statics) && (!visible || visible(b));
      if (b.mesh.visible) b.mesh.material = matFor(this.atlas.pages[b.page].tex, b.page);
    }
    try {
      if (ground) renderer.render(this.groundScene, camera);
      renderer.render(this.scene, camera);
    } finally {
      for (const L of lists) for (const b of L) if (b) {
        b.mesh.material = b.mat; b.mesh.visible = b.inView();
      }
    }
  }
  counts() { let s = 0, d = 0; for (const b of this.stat) if (b) s += b.n - b.free.length; for (const b of this.dyn) if (b) d += b.n; return { static: s, dynamic: d }; } // (perf: no allocation)
  stats() { const c = (L) => L.reduce((s, b) => s + (b ? b.n - b.free.length : 0), 0); return { static: c(this.stat), dynamic: c(this.dyn), ...this.atlas.stats() }; }
}
