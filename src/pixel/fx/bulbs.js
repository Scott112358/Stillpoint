// Festoon bulbs (W.bulbs: promenade, pier and High Street strings) after dark:
//  · a soft coloured pool on the ground under each bulb, added to the night light map (stepped by the world pass)
//  · a 2×2 px emissive dot per bulb drawn into the scene (colour + glow → bloom halo), flickering gently on sim
//    time, with a 4-point glint on some bulbs. The engine's festoon string sprites carry the wires.
import * as THREE from 'three';
import { PROJ } from './glsl.js';

const COLS = ['#ffd27a', '#ff8a6a', '#8adfff', '#b6ff8a', '#ffe8b0'].map((c) => new THREE.Color(c));
const elev = (y) => (y > 0.3 ? y : Math.max(0, y - 0.15) * 2);

const DOT_VERT = /* glsl */`${PROJ}
uniform vec2 uZR; in vec2 aO; in vec4 aC; out vec3 vC; out float vS; out vec2 vO;
void main() {
  vec2 t = floor(texelOf(position)) + aO; float zk = clamp((position.z - uZR.x) / (uZR.y - uZR.x), 0.0, 1.0);
  vC = aC.rgb; vS = aC.a; vO = aO;
  gl_Position = vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.999 - 1.998 * zk, 1.0);
}`;
const DOT_FRAG = /* glsl */`precision highp float;
uniform float uGlowK, uSimTime, uTime; in vec3 vC; in float vS; in vec2 vO;
layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;
void main() {
  vec2 o = floor(vO); // the dot is 2×2 at (0..2); the glint arms are the 1-px cross around it (-1 / 2)
  bool core = o.x >= 0.0 && o.x <= 1.0 && o.y >= 0.0 && o.y <= 1.0;
  float tw = 0.5 + 0.5 * sin(uTime * (1.2 + vS * 2.0) + vS * 50.0); // glints catch the eye on real time
  bool arm = !core && (o.x == 0.0 || o.y == 0.0) && vS > 0.6 && tw > 0.55 && uGlowK > 0.3;
  if (!core && !arm) discard;
  float fl = 0.82 + 0.18 * sin(uSimTime * (2.0 + vS * 3.0) + vS * 40.0);
  vec3 c = core ? vC : mix(vC, vec3(1.0), 0.5);
  oColor = vec4(c * (0.55 + 0.45 * uGlowK), 1.0);
  oGlow = uGlowK > 0.01 ? vec4(c * uGlowK * fl * (core ? 1.0 : 0.7), 1.0) : vec4(0.0);
  oData = vec4(0.0, 0.0, 0.5, 1.0);
}`;
const POOL_VERT = /* glsl */`${PROJ}
in vec4 iB; in vec3 iC; out vec2 vQ; out vec3 vC;
void main() { vQ = position.xy; vC = iC; gl_Position = clipOf(floor(texelOf(vec3(iB.x, 0.0, iB.z))) + 0.5 + position.xy * vec2(iB.w, iB.w * 0.82) * uPPM); }`;
const POOL_FRAG = /* glsl */`precision highp float;
uniform float uK; in vec2 vQ; in vec3 vC; layout(location = 0) out highp vec4 oC;
void main() { float d = length(vQ); if (d >= 1.0) discard; oC = vec4(vC * pow(1.0 - d, 1.8) * uK * 0.3, 0.0); }`;

export function makeBulbs(ctx, px, lights) {
  const W = ctx.world?.W, U = px.uniforms;
  const B = (W?.bulbs || []).map((b) => (Array.isArray(b) ? b : [b.x, b.y, b.z])).filter((b) => Number.isFinite(b[0]) && Number.isFinite(b[2]));
  if (!B.length) return null;
  const base = { uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVScale: U.uVScale };
  // dots: a 4×4 quad per bulb (offsets -1..3 px) so the glint arms fit; the fragment keeps the 2×2 core + arms
  const n = B.length, pos = new Float32Array(n * 12), off = new Float32Array(n * 8), col = new Float32Array(n * 16), idx = [];
  B.forEach((b, i) => {
    const c = COLS[i % COLS.length], s = ((i * 0.6180339) % 1);
    for (let k = 0; k < 4; k++) { pos.set([b[0], elev(b[1]), b[2]], (i * 4 + k) * 3); col.set([c.r, c.g, c.b, s], (i * 4 + k) * 4); }
    off.set([-1, -1, 3, -1, 3, 3, -1, 3], i * 8);
    const v = i * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aO', new THREE.BufferAttribute(off, 2)); g.setAttribute('aC', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
  const dots = new THREE.Mesh(g, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...base, uZR: U.uZR, uGlowK: U.uGlowK, uSimTime: U.uSimTime, uTime: U.uTime },
  }));
  dots.frustumCulled = false; dots.matrixAutoUpdate = false;
  const scene = new THREE.Scene(); scene.add(dots); scene.matrixWorldAutoUpdate = false;

  // pools in the light map
  const pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
  const ib = new Float32Array(n * 4), ic = new Float32Array(n * 3);
  B.forEach((b,i)=>{
    const c=COLS[i%COLS.length];
    // A high string of closely spaced bulbs should catch the wood
    // beneath the pier arch without bleaching the entire deck.
    const reach=Math.min(1,8/Math.max(8,(b[1]||3)**2));
    ib.set([b[0],0,b[2],2.2],i*4);
    ic.set([(0.55+c.r*.45)*reach,(.42+c.g*.4)*reach,(.25+c.b*.35)*reach],i*3);
  });
  pg.setAttribute('iB', new THREE.InstancedBufferAttribute(ib, 4)); pg.setAttribute('iC', new THREE.InstancedBufferAttribute(ic, 3));
  pg.instanceCount = n; pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const pools = new THREE.Mesh(pg, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, uniforms: { ...base, uK: lights.uK },
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
  }));
  pools.frustumCulled = false; pools.matrixAutoUpdate = false;
  lights.add(pools);
  // Bulbs are stored in string order. Group short runs once so inland views
  // can skip both draws. Include the raised dot as well as the ground pool.
  const bounds = [];
  const ppm = U.uPPM.value, vs = U.uVScale.value;
  for (let i = 0; i < n; i++) {
    if (i % 16 === 0) bounds.push({ x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
    const b = bounds[bounds.length - 1];
    const x = ib[i * 4] * ppm, z = ib[i * 4 + 2] * ppm;
    const y = z - pos[i * 12 + 1] * ppm * vs, radius = ib[i * 4 + 3] * ppm + 2;
    b.x0 = Math.min(b.x0, x - radius); b.x1 = Math.max(b.x1, x + radius);
    b.y0 = Math.min(b.y0, y - 4, z - radius); b.y1 = Math.max(b.y1, y + 4, z + radius);
  }
  return {
    count: n,
    // drawn into the scene MRT (call while the scene target is bound)
    draw(r) {
      const { x, y } = U.uCamPx.value, res = U.uRes.value;
      pools.visible = false;
      for (const b of bounds) {
        if (x > b.x1 || x + res.x < b.x0 || y > b.y1 || y + res.y < b.y0) continue;
        pools.visible = lights.uK.value > 0;
        r.render(scene, px.view.ortho);
        break;
      }
    },
  };
}
