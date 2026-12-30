// The sea, rendered into its own world-anchored low-res cache (only over the sea, ponds and basins, and on
// low quality only ~6 times a sim-second) and sampled by the world pass. Replaces every flat water pixel (tData.r > 0) using the shore
// distance field: stepped depth bands (teal shallows → deep blue), shore-parallel swells rolling in and
// breaking white, a surf line that runs up and draws back, little chop marks, twinkling glint clusters
// (concentrated in a sun/moon glitter path), foam lapping and sloshing against anything standing in the
// water (the sea wall, boats, the pier), sky tint by time of day. Everything runs on uSimTime, so in the
// pause it is a still, glassy sculpture with a frost sheen.
import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { makeWakes } from './wakes.js';

export const SEA = /* glsl */`
const vec3 W0 = vec3(0.086, 0.22, 0.31), W1 = vec3(0.122, 0.322, 0.408), W2 = vec3(0.173, 0.443, 0.502),
  W3 = vec3(0.247, 0.561, 0.58), W4 = vec3(0.424, 0.722, 0.69), W5 = vec3(0.749, 0.902, 0.863), W6 = vec3(0.94, 0.98, 0.96);
vec3 wramp(float i) { return i < 0.5 ? W0 : i < 1.5 ? W1 : i < 2.5 ? W2 : i < 3.5 ? W3 : i < 4.5 ? W4 : i < 5.5 ? W5 : W6; }
float surgeAt(vec2 wm, float t) { return 0.5 + 0.5 * sin(t * 0.85 + wm.x * 0.045 + vn(vec2(wm.x * 0.04, t * 0.07)) * 3.5); }

// S: signed shore distance (m, + in water); far: distance out to sea (m); beach: distance to the nearest
// beach cell (m); calm: ponds, fountains, the marina
vec3 seaColour(vec2 wpx, vec2 wm, vec2 tex, float S, float far, float beach, float calm, float by, vec2 uv, out float glintOut) {
  float t = uSimTime;
  float D = max(S, 0.0); float Dd = D < 14.0 ? D : max(D, far);
  float Dw = Dd + (vn(wm * 0.07 + vec2(t * 0.01, 0.0)) - 0.5) * (calm > 0.5 ? 1.0 : 5.0);
  float f = calm > 0.5 ? 3.2 - Dw * 0.45 : 3.5 - log2(1.0 + max(Dw, 0.0) / 4.0) * 1.25;
  float idx = clamp(floor(f + (by - 0.5) * 0.5), calm > 0.5 ? 1.0 : 0.0, 3.0);
  float lift = 0.0;  // ramp steps added by highlights
  float white = 0.0; // 1 → foam white
  // ── swells: shore-parallel crests rolling in, broken into dashes, breaking white in the shallows ──
  if (calm < 0.5 && D > 0.8 && D < 26.0) {
    float ph = D * 0.3 + t * 0.5; float fr = fract(ph), n = floor(ph);
    if (fr > 0.945) {
      float dash = vn(vec2(wm.x * 0.7 + n * 7.3, n * 3.1)) * 0.7 + vn(vec2(wm.x * 2.1, n)) * 0.3;
      if (fr > 0.975 && dash > 0.46 + D * 0.025) { lift += 1.0; if (D < 4.5) white = 1.0; }
      else if (fr <= 0.975 && D < 4.0 && dash > 0.5) lift += 1.0;
    }
  }
  // ── chop: small arched crest marks (light top, shaded belly) drifting slowly ──
  if (D > (calm > 0.5 ? 0.6 : 2.5)) {
    vec2 q = wpx + vec2(t * 2.6, -t * 0.8); vec2 cs = calm > 0.5 ? vec2(18.0, 9.0) : vec2(21.0, 9.0);
    vec2 cell = floor(q / cs); vec2 fq = floor(q - cell * cs); float h = h12(cell);
    float on = step(0.1, sin(t * 0.9 + h * 40.0));
    if (h < (calm > 0.5 ? 0.25 : 0.6) && on > 0.5) {
      float w = 3.0 + floor(h12(cell + 4.2) * 4.0); vec2 o = floor(vec2(h12(cell + 1.3) * (cs.x - w - 1.0), h12(cell + 2.7) * (cs.y - 2.0)));
      vec2 l = fq - o;
      if ((l.y == 0.0 && l.x >= 1.0 && l.x <= w - 2.0) || (l.y == 1.0 && (l.x == 0.0 || l.x == w - 1.0))) lift += 2.0;
      else if (l.y == 1.0 && l.x >= 1.0 && l.x <= w - 2.0) lift -= 1.0;
    }
  }
  // ── glints: twinkling pixel clusters, dense in the glitter path ──
  float glint = 0.0;
  {
    float path = exp(-pow((tex.x - uSunScr.z) / (uRes.x * 0.11), 2.0)) * uSunScr.w;
    vec2 q = wpx + vec2(t * 1.2, 0.0); vec2 cell = floor(q / 7.0); float h = h12(cell + 11.0);
    float dens = (D < 12.0 ? 0.06 : 0.03) + path * 0.5 + (calm > 0.5 ? 0.02 : 0.0);
    if (h < dens) {
      vec2 p = cell * 7.0 + 1.0 + floor(vec2(h12(cell + 5.1), h12(cell + 8.3)) * 5.0); vec2 d = floor(q) - p;
      float b = pow(0.5 + 0.5 * sin(t * (2.0 + h * 9.0) + h * 61.0), 10.0);
      float md = abs(d.x) + abs(d.y);
      if (md < 0.5 && b > 0.1) glint = 1.0; else if (md < 1.5 && b > 0.55) glint = 0.65; else if (md < 2.5 && (d.x == 0.0 || d.y == 0.0) && b > 0.9) glint = 0.4;
    }
    // the path itself: short horizontal shimmer dashes
    if (path > 0.05 && calm < 0.5) { float r = h12(vec2(floor(wpx.y), floor((wpx.x + t * 6.0) / 5.0))); if (r > 1.0 - path * 0.07) glint = max(glint, 0.35 + 0.4 * h12(vec2(r, floor(t * 3.0)))); }
  }
  // ── surf: the leading edge runs up and draws back; fizzing foam behind it ──
  if (calm < 0.5 && D < 2.11) { // maximum reach 1.4 m + 0.7 m fringe
    float sg = surgeAt(wm, t);
    float bk = 1.0 - smoothstep(D + 1.0, D + 4.0, beach); // beach surf runs wide; a sea wall just slaps
    float edge = mix(0.12 + sg * 0.42, 0.3 + sg * 1.1, bk);
    if (D < edge) { white = 1.0; float fz = h12(floor(wpx / vec2(2.0, 1.0)) + floor(t * 5.0) * 3.7); if (abs(D - edge) > 0.1 && fz > 1.0 - D / edge * 0.75) { white = 0.0; lift = max(lift, 2.0); } }
    else if (D < edge + 0.7 && by > 0.45) lift = max(lift, 1.0);
  } else if (D < 0.18) lift = max(lift, 1.0);
  // ── foam lapping (sloshing up and down) against anything standing in the water ──
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    vec2 px1 = vec2(1.0) / uRes;
    float du = texture(tData, uv + vec2(0.0, px1.y)).a > 0.5 ? 1.0 : texture(tData, uv + vec2(0.0, 2.0 * px1.y)).a > 0.5 ? 2.0 : 99.0;
#if FX_Q > 0
    if (du > 50.0 && texture(tData, uv + vec2(0.0, 3.0 * px1.y)).a > 0.5) du = 3.0;
    if (du > 50.0 && max(max(texture(tData, uv + vec2(px1.x, 0.0)).a, texture(tData, uv - vec2(px1.x, 0.0)).a), texture(tData, uv - vec2(0.0, px1.y)).a) > 0.5) du = 1.0;
#endif
    if (du <= 3.0) {
      float k = 1.0 + floor(surgeAt(wm, t) * 2.99);
      if (du <= k) { if (h12(wpx + floor(t * 4.0) * 1.7) < 0.7) white = 1.0; else lift = max(lift, 2.0); }
      else if (du <= k + 1.0) lift = max(lift, 1.0);
    }
  }
  vec3 c = white > 0.5 ? W6 : wramp(clamp(idx + lift, 0.0, 5.0));
  // sky in the water (dawn pink, golden, violet dusk, night navy): mostly on the crests and foam
  c = mix(c, c * (0.55 + uSky * 0.6), 0.25);
  if (lift > 0.5 || white > 0.5) c = mix(c, uSky * 1.05 + 0.08, 0.28);
  glintOut = glint;
  // ── the pause: glassy, frosted, still ──
  if (uPause > 0.001) {
    // glassy: a faint icy lift, a few long specular glints across the surface, crests turned to white glass
    float band = step(fract((wpx.x * 0.5 + wpx.y) / 131.0), 0.01) * step(0.62, vn(wpx * 0.025));
    c = mix(c, c * 0.82 + vec3(0.17, 0.22, 0.27), uPause * 0.4);
    c += vec3(0.12, 0.15, 0.18) * band * uPause;
    if (lift > 0.5 || white > 0.5) c = mix(c, vec3(0.9, 0.96, 1.0), uPause * 0.6);
  }
  return c;
}

// the swash, as a code for the world pass: 0 nothing, (0, .3] darken wet sand by that much,
// .75 a thin sheet of water over the sand, 1 the white leading edge / fizz
float swashCode(vec2 wpx, vec2 wm, float S) {
  float t = uSimTime; float sg = surgeAt(wm, t); float L = -S;
  // The cycle changes the existing swash on the wet strip. It cannot
  // extend the high-water mark, displace a boat or move a collision edge.
  float reach = sg * (1.18+.32*uTide) - .3;
  if (L < reach) return abs(L - reach) < 0.09 || h12(floor(wpx / vec2(2.0, 1.0)) + floor(t * 5.0)) > 0.88 ? 1.0 : 0.75;
  return L < reach + 0.9 ? 0.14 : 0.0;
}
`;

const SEA_VERT = /* glsl */`uniform vec4 uSeaO; uniform float uPPM;
void main() { vec2 t = position.xz * uPPM - uSeaO.xy; gl_Position = vec4(t.x / uSeaO.z * 2.0 - 1.0, 1.0 - t.y / uSeaO.w * 2.0, 0.0, 1.0); }`;
const SEA_FRAG = (Q, decl) => /* glsl */`precision highp float; precision highp int;
#define FX_Q ${Q}
${decl}
uniform sampler2D tSdf, tData; uniform vec4 uSdfBox, uSeaO; uniform vec3 uSky, uGlint, uFogCol; uniform vec4 uSunScr; uniform float uHaze, uSeaZ, uTide;
${COMMON}
${SEA}
layout(location = 0) out highp vec4 oC;
void main() {
  vec2 fcd = floor(gl_FragCoord.xy); vec2 q = vec2(fcd.x, uSeaO.w - 1.0 - fcd.y);
  vec2 wpx = uSeaO.xy + q; vec2 wm = (wpx + 0.5) / uPPM; float by = bay(wpx);
  vec2 st = wpx - uCamPx; vec2 uv = vec2((st.x + 0.5) / uRes.x, 1.0 - (st.y + 0.5) / uRes.y);
  vec4 sd = texture(tSdf, (wm - uSdfBox.xy) / uSdfBox.zw); float S = (sd.r * 255.0 - 128.0) / 8.0, far = sd.g * 127.5, beach = sd.b * 31.875;
  float calm = wm.y < uSeaZ - 1.0 ? 1.0 : 0.0;
  float gl; vec3 c = seaColour(wpx, wm, st, S, far, beach, calm, by, uv, gl);
  c = mix(c, mix(uFogCol, uSky, 0.4), qd(smoothstep(45.0, 125.0, far) * uHaze, 6.0, by)); // haze far out to sea
  // alpha: on land the swash code; on water the glint strength × 0.5 (lit after the grade by the world pass)
  oC = vec4(c, S < 0.0 ? (calm < 0.5 ? swashCode(wpx, wm, S) : 0.0) : gl * 0.5);
}`;

// The cache: a world-anchored low-res target (the view plus a margin) drawn with quads over the sea and every
// pond/basin in view. Re-rendered when sim time has stepped (every frame on high, 15 Hz med, 8 Hz low), when
// the view leaves the margin, or while the pause eases in or out. Frozen time → no re-render at all.
export function makeSea(ctx, px, Q, { sdf, shared }) {
  const U = px.uniforms, view = px.view, r = ctx.renderer, M = 24;
  const SEA_Z = ctx.layout?.SEA_Z ?? 262;
  const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.NoColorSpace });
  const uSeaO = { value: new THREE.Vector4(0, 0, 4, 4) }, uHaze = { value: 0.2 }, uSeaZ = { value: SEA_Z };
  const wakes=makeWakes(ctx,px,uSeaO);
  const decl = 'uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uSimTime; uniform float uPause;';
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: SEA_VERT, fragmentShader: SEA_FRAG(Q, decl), depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uSeaO, uHaze, uSeaZ, tSdf: { value: sdf.tex }, uSdfBox: { value: sdf.box }, tData: { value: null }, uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uSimTime: U.uSimTime, uPause: U.uPause, ...shared },
  });
  const MAXQ = 32, pos = new Float32Array(MAXQ * 4 * 3), idx = [];
  for (let i = 0; i < MAXQ; i++) { const v = i * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const g = new THREE.BufferGeometry(); const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pa); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  const scene = new THREE.Scene(); scene.add(mesh); scene.matrixWorldAutoUpdate = false;
  // water bodies away from the sea front (ponds, fountains, marina basins) as bounding boxes
  const W = ctx.world?.W;
  const pools = (W?.water || []).map((w) => w.kind === 'rect' ? { x0: w.x0, x1: w.x1, z0: w.z0, z1: w.z1 } : { x0: w.x - (w.rx || w.r), x1: w.x + (w.rx || w.r), z0: w.z - (w.rz || w.r), z1: w.z + (w.rz || w.r) });
  let nq = 0, lastSim = -1e9, lastCam = { x: 1e9, y: 1e9 }, lastPause = -1, lastW = 0, lastH = 0, lastReal = 0, dirty = true;
  let layoutX, layoutY, layoutW, layoutH;
  let level = Q;

  // which water is in (or near) view → quads; returns whether there is any
  function layout() {
    const P = px.PPM, cx = U.uCamPx.value.x, cy = U.uCamPx.value.y;
    if (layoutX === cx && layoutY === cy && layoutW === view.RW && layoutH === view.RH) return nq > 0;
    layoutX = cx; layoutY = cy; layoutW = view.RW; layoutH = view.RH;
    const v = { x0: (cx - M) / P, x1: (cx + view.RW + M) / P, z0: (cy - M) / P, z1: (cy + view.RH + M) / P + 4 };
    nq = 0;
    const add = (a) => { const x0 = Math.max(a.x0, v.x0), x1 = Math.min(a.x1, v.x1), z0 = Math.max(a.z0, v.z0), z1 = Math.min(a.z1, v.z1); if (x0 >= x1 || z0 >= z1 || nq >= MAXQ) return; pos.set([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], nq * 12); nq++; };
    add({ x0: -1e5, x1: 1e5, z0: SEA_Z - 3, z1: 1e5 });
    for (const p of pools) add({ x0: p.x0 - 1, x1: p.x1 + 1, z0: p.z0 - 1, z1: p.z1 + 1 });
    if (nq) {
      g.setDrawRange(0, nq * 6); pa.clearUpdateRanges(); pa.addUpdateRange(0, nq * 12); pa.needsUpdate = true;
    }
    return nq > 0;
  }
  return {
    rt, uSeaO, uHaze,
    visible: false,
    // call every frame (in update): decides whether the sea must be redrawn this frame
    update() {
      const q = ctx.graphics?.level ?? Q;
      if (q !== level) {
        if ((q===0) !== (level===0)) {
          mat.fragmentShader = SEA_FRAG(q,decl);
          mat.needsUpdate=true;
        }
        level=q;dirty=true;
      }
      this.visible = layout();
    },
    render(dataTex) {
      if (!this.visible) return;
      const cx = U.uCamPx.value.x, cy = U.uCamPx.value.y, W2 = view.RW + 2 * M, H2 = view.RH + 2 * M, now = performance.now();
      const moved = Math.abs(cx - M - lastCam.x) > M - 2 || Math.abs(cy - M - lastCam.y) > M - 2;
      const interval = level >= 2 ? 0 : level === 1 ? 1 / 15 : 1 / 6;
      const stepped = U.uSimTime.value !== lastSim && (U.uSimTime.value - lastSim >= interval || U.uSimTime.value < lastSim);
      const pz = Math.abs(U.uPause.value - lastPause) > 0.01;
      if (!(dirty || moved || stepped || pz || W2 !== lastW || H2 !== lastH || now - lastReal > 1000)) return;
      if (rt.width !== W2 || rt.height !== H2) rt.setSize(W2, H2);
      uSeaO.value.set(cx - M, cy - M, W2, H2); lastCam = { x: cx - M, y: cy - M }; lastW = W2; lastH = H2;
      lastSim = U.uSimTime.value; lastPause = U.uPause.value; lastReal = now; dirty = false;
      mat.uniforms.tData.value = dataTex;
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, false, false);
      r.render(scene, px.view.ortho);
      if(level>0)wakes();
    },
    invalidate() { dirty = true; },
  };
}
