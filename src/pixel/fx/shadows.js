// Sun (and faint moon) shadows into a low-res mask (R = 1 in shadow), applied by the world pass to flat
// ground only, so casters never darken themselves.
//  · buildings: exact box shadows from the building descriptors (footprint swept along the sun offset)
//  · static casters are cached world-anchored (see refreshCache); moving sprites are drawn every frame
//  · every other sprite: its own silhouette re-rendered through sprites.renderWith with a sheared copy of the
//    sprite vertex shader (rows rise with height → slide along the shadow direction). Top-down sprites
//    (vehicles, boats) slide their silhouette instead; flying things land their shadow by their height.
import * as THREE from 'three';
import { PROJ } from './glsl.js';
import { SURFACE_IDS } from './surfaces.js';
import { boxCasters } from '../room-shapes.js';

const SHEAR_VERT = /* glsl */`
${SURFACE_IDS}
in vec2 iSurface;
uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uVScale; uniform vec2 uShear; uniform float uCap;
in vec4 iPos; in vec4 iRect; in vec4 iAnch; in vec2 iShadow; // uncropped height and vertical anchor
out vec2 vUv;
void main() {
  vec2 c = position.xy;
  // engine conventions: buildings (bias .002) and their cutaway rims (.001) get box shadows; negative bias = decals
  bool skip = abs(iPos.w - 0.002) < 0.0003 || abs(iPos.w - 0.001) < 0.0003 || iPos.w < -0.01 || iAnch.w < 0.5 || iRect.z < 0.5;
  // A dresser or the inside face of a wall cannot shade the road.
  if (skip || iSurface.x==S_interior || iSurface.x==S_cloth || iSurface.x==S_wall) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); return; }
  vec2 g = floor(vec2(iPos.x * uPPM, iPos.z * uPPM) + 0.5);
  bool flipped = mod(iAnch.z,2.) > .5;
  float left = flipped ? g.x - (iRect.z - iAnch.x) : g.x - iAnch.x;
  float ux = flipped ? 1.0 - c.x : c.x;
  vUv = iRect.xy + vec2(ux, c.y) * iRect.zw;
  float ev = max(iPos.y, 0.0) * uPPM * uVScale;
  vec2 t;
  if (iShadow.y > iShadow.x * 0.72) { // upright (people, trees, lamps): shear by row height
    float h = iAnch.y - c.y * iRect.w; float k = min(1.0, uCap / max(iShadow.y, 1.0));
    t = vec2(left + c.x * iRect.z, g.y) + (h * k + ev) * uShear;
  } else {                        // top-down / centre-anchored (vehicles, boats, bins, planters): lean the silhouette
    // from its bottom edge so the shadow stays attached at the base; only flying things (ev) detach
    t = vec2(left + c.x * iRect.z, g.y - iAnch.y + c.y * iRect.w) + ((1.0 - (iShadow.y - iAnch.y + c.y * iRect.w) / iShadow.x) * min(iShadow.x, 24.0) * 0.55 + ev) * uShear;
  }
  t -= uCamPx;
  gl_Position = vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.0, 1.0);
}`;
const SHEAR_FRAG = /* glsl */`
precision highp float; uniform sampler2D tAtlas; in vec2 vUv; layout(location = 0) out highp vec4 oC;
void main() { if (texelFetch(tAtlas, ivec2(floor(vUv)), 0).a < 0.5) discard; oC = vec4(1.0); }`;

const BOX_VERT = /* glsl */`${PROJ}
uniform vec2 uShadowM; in float aSw; in float aH;
void main() { vec2 p = position.xz + aSw * aH * uShadowM; gl_Position = clipOf(vec2(p.x, p.y) * uPPM - uCamPx); }`;
const BOX_FRAG = /* glsl */`precision highp float; layout(location = 0) out highp vec4 oC; void main() { oC = vec4(1.0); }`;

export function makeShadows(ctx, px) {
  const U = px.uniforms, r = ctx.renderer;
  // WebGL2 R8 stores exactly the single mask channel the world shader reads.
  const opt = { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.NoColorSpace };
  const rt = new THREE.WebGLRenderTarget(4, 4, opt);
  const uShear = { value: new THREE.Vector2() }, uShadowM = { value: new THREE.Vector2() }, uCap = { value: 150 };
  const base = { uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVScale: U.uVScale };

  // ── buildings: one static mesh, every footprint swept along the sun ──
  const B = boxCasters(ctx.world,px.buildings || []);
  // the pier deck (and its head) casts onto the water beside it
  const P = ctx.world?.pier;
  if (P) for (const d of [P, P.head].filter(Boolean)) B.push({ minX: d.x0, maxX: d.x1, minZ: d.z0, maxZ: d.z1, h: P.deckY || 1.6 });
  const nq = B.length * 6, pos = new Float32Array(nq * 4 * 3), sw = new Float32Array(nq * 4), hh = new Float32Array(nq * 4), idx = new Uint32Array(nq * 6);
  let q = 0;
  const quad = (pts, h) => { // pts: 4 × [x, z, sweep]
    for (let i = 0; i < 4; i++) { const v = q * 4 + i; pos[v * 3] = pts[i][0]; pos[v * 3 + 2] = pts[i][1]; sw[v] = pts[i][2]; hh[v] = h; }
    const v0 = q * 4, k = q * 6; idx.set([v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3], k); q++;
  };
  for (const b of B) {
    const c = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ]], h = b.vh ?? b.h; // vh: the drawn (footprint-fit) height
    quad(c.map((p) => [p[0], p[1], 0]), h); quad(c.map((p) => [p[0], p[1], 1]), h);
    for (let i = 0; i < 4; i++) { const a = c[i], e = c[(i + 1) % 4]; quad([[a[0], a[1], 0], [e[0], e[1], 0], [e[0], e[1], 1], [a[0], a[1], 1]], h); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSw', new THREE.BufferAttribute(sw, 1)); g.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const boxMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BOX_VERT, fragmentShader: BOX_FRAG, uniforms: { ...base, uShadowM }, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const boxMesh = new THREE.Mesh(g, boxMat); boxMesh.frustumCulled = false;
  const boxScene = new THREE.Scene(); boxScene.add(boxMesh); boxScene.matrixWorldAutoUpdate = false; boxMesh.matrixAutoUpdate = false;

  // ── every other sprite: sheared silhouettes (one material set for the live view, one for the cache) ──
  const cacheU = { uCamPx: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(4, 4) }, uPPM: U.uPPM, uVScale: U.uVScale };
  const sets = [[], []];
  const matter = (set, uni) => (tex, page) => {
    let m = sets[set][page];
    if (!m || m.uniforms.tAtlas.value !== tex) {
      m?.dispose();
      m = sets[set][page] = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SHEAR_VERT, fragmentShader: SHEAR_FRAG, uniforms: { ...uni, uShear, uCap, tAtlas: { value: tex } }, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    }
    return m;
  };
  const liveMat = matter(0, base), cacheMat = matter(1, cacheU);
  const boxCache = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BOX_VERT, fragmentShader: BOX_FRAG, uniforms: { ...cacheU, uShadowM }, depthTest: false, depthWrite: false, side: THREE.DoubleSide });

  // The static casters (buildings, trees, props, lamps) only change when the sun moves or the view drifts, so
  // they go into a world-anchored cache (view + margin), refreshed on drift, every few seconds of sun movement
  // or when chunks stream in. Sample it directly alongside the dynamic mask in the world pass.
  const M = 48, cache = new THREE.WebGLRenderTarget(4, 4, opt);
  const uniforms = { tShadow: { value: rt.texture }, tStaticShadow: { value: cache.texture }, uShadowOffset: { value: new THREE.Vector2() } };
  let cacheAt = { x: 1e9, y: 1e9 }, cacheT = 0, statN = -1; const cacheShear = new THREE.Vector2(1e9, 0);
  const sites = B.map((b,i)=>({b,i})).filter(({b})=>b.site);
  function refreshCache(sprites) {
    for(const entry of sites) {
      const {b,i}=entry, height=[.8,1,3.5,5,b.vh][b.stage ?? 0];
      if(entry.height===height)continue;
      entry.height=height;
      hh.fill(height,i*24,(i+1)*24);
      g.attributes.aH.needsUpdate=true;
      cacheAt.x=1e9;
    }
    const cx = U.uCamPx.value.x, cy = U.uCamPx.value.y, W2 = U.uRes.value.x + 2 * M, H2 = U.uRes.value.y + 2 * M, now = performance.now();
    const n = sprites.counts().static;
    const stale = Math.abs(cx - M - cacheAt.x) > M - 2 || Math.abs(cy - M - cacheAt.y) > M - 2 || cache.width !== W2 || cache.height !== H2
      || (now - cacheT > 2500 && uShear.value.distanceTo(cacheShear) > 0.004) || (n !== statN && now - cacheT > 700);
    if (stale) {
      if (cache.width !== W2 || cache.height !== H2) cache.setSize(W2, H2);
      cacheAt = { x: cx - M, y: cy - M }; cacheT = now; cacheShear.copy(uShear.value); statN = n;
      cacheU.uCamPx.value.set(cx - M, cy - M); cacheU.uRes.value.set(W2, H2);
      r.setRenderTarget(cache); r.clear(true, false, false);
      boxMesh.material = boxCache; r.render(boxScene, px.view.ortho); boxMesh.material = boxMat;
      sprites.renderWith(r, px.view.ortho, cacheMat, { statics: true, dynamic: false });
    }
    // Camera y increases downwards. Texture rows start at the bottom.
    uniforms.uShadowOffset.value.set(cx - cacheAt.x, 2 * M - (cy - cacheAt.y));
  }

  let active = false;
  return {
    rt, uniforms,
    get active() { return active; },
    // dir: unit ground direction the shadows fall in (x, z); len: metres of shadow per metre of height
    set(dir, len, on) {
      active = on; const lb = Math.min(len, 1.15); // buildings: shorter, so streets keep their light
      uShadowM.value.set(dir.x * lb, dir.y * lb); uShear.value.set(dir.x * len / px.VSCALE, dir.y * len / px.VSCALE);
    },
    resize(w, h) { if (rt.width !== w || rt.height !== h) rt.setSize(w, h); },
    render(sprites) {
      r.setClearColor(0x000000, 0);
      if (!active) return; // tShadow is read only in the FX_SUN variant (active), so nothing to clear (perf)
      refreshCache(sprites);
      r.setRenderTarget(rt); r.clear(true, false, false);
      sprites.renderWith(r, px.view.ortho, liveMat, { statics: false, dynamic: true });
    },
  };
}
