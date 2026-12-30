// Firelight: warm, flickering pools round a burning building, added to the night light map (fx/lights.js, RGB =
// light × 0.5) so the world pass bands them like the sodium pools. The pool lights everything in its radius:
// pavement, façades, roofs, people and the smoke. pixel/fire.js hands over (x, z, radius, strength) per pool each
// frame (strength already flickers on sim time, so the light holds still in the pause). While any pool is lit the
// light map is drawn even by day (lights.setExtra), where the strength is low: a fire glows most at dusk and night.
import * as THREE from 'three';
import { PROJ } from './glsl.js';

const MAXP = 32;
const VERT = /* glsl */`${PROJ}
in vec2 aO; in vec4 aP; out vec2 vQ; out float vK;
void main() { vQ = aO; vK = aP.w; gl_Position = clipOf(floor(texelOf(vec3(aP.x, 0.0, aP.y))) + 0.5 + aO * vec2(aP.z, aP.z * 0.82) * uPPM); }`;
const FRAG = /* glsl */`precision highp float;
in vec2 vQ; in float vK; layout(location = 0) out highp vec4 oC;
void main() { float d = length(vQ); if (d >= 1.0) discard; float I = pow(1.0 - d, 1.5) * vK;
  oC = vec4(mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.72, 0.36), clamp(I * 1.4, 0.0, 1.0)) * I * 0.55, 0.0); }`;

export function makeFireLight(ctx, px, lights) {
  const U = px.uniforms;
  const pos = new Float32Array(MAXP * 4 * 3), off = new Float32Array(MAXP * 4 * 2), prm = new Float32Array(MAXP * 4 * 4), idx = [];
  for (let i = 0; i < MAXP; i++) { off.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); const v = i * 4; idx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aO', new THREE.BufferAttribute(off, 2));
  const pA = new THREE.BufferAttribute(prm, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', pA); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVScale: U.uVScale },
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
  lights.add(mesh);
  let last = 0;
  return {
    // p: Float32Array of n × (x, z, radius m, strength)
    set(p, n) {
      n = Math.min(MAXP, n | 0); let k = 0;
      for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) { const o = (i * 4 + c) * 4; prm[o] = p[i * 4]; prm[o + 1] = p[i * 4 + 1]; prm[o + 2] = p[i * 4 + 2]; prm[o + 3] = p[i * 4 + 3]; k = Math.max(k, p[i * 4 + 3]); }
      if (n || last) { pA.needsUpdate = true; pA.clearUpdateRanges?.(); pA.addUpdateRange?.(0, Math.max(1, n * 16)); }
      g.setDrawRange(0, n * 6); mesh.visible = n > 0; last = n;
      lights.setExtra?.(n > 0 ? k : 0);
    },
  };
}
