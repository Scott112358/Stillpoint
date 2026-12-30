// Shore distance field, baked once on the CPU from the ground material map (1 texel = 1 m).
//   R = signed distance to the water's edge, (S·8 + 128)/255 → ±16 m at 1/8 m (water +, land −)
//   G = distance out to sea, d·2/255 → 0..127 m (deep-water bands, sea haze)
//   B = distance to the nearest beach cell (sand, wet sand, shingle), d·8/255 → 0..32 m (surf vs sea wall)
// Sampled with linear filtering so foam lines, depth bands and the swash run smoothly between cells.
import * as THREE from 'three';

const WATER_SHALLOW = 15, WATER_DEEP = 16, BEACH = new Set([9, 10, 11]);

function chamfer(d, GW, GH) {
  const D1 = 1, D2 = Math.SQRT2;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i; let v = d[k]; if (v === 0) continue;
    if (i > 0) v = Math.min(v, d[k - 1] + D1);
    if (j > 0) { v = Math.min(v, d[k - GW] + D1); if (i > 0) v = Math.min(v, d[k - GW - 1] + D2); if (i < GW - 1) v = Math.min(v, d[k - GW + 1] + D2); }
    d[k] = v;
  }
  for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) {
    const k = j * GW + i; let v = d[k]; if (v === 0) continue;
    if (i < GW - 1) v = Math.min(v, d[k + 1] + D1);
    if (j < GH - 1) { v = Math.min(v, d[k + GW] + D1); if (i < GW - 1) v = Math.min(v, d[k + GW + 1] + D2); if (i > 0) v = Math.min(v, d[k + GW - 1] + D2); }
    d[k] = v;
  }
}

export function bakeShore(map, seaZ = 262) {
  const t0 = performance.now();
  const { GW, GH, mat } = map, N = GW * GH, BIG = 1e6;
  const dW = new Float32Array(N), dL = new Float32Array(N), dB = new Float32Array(N);
  for (let k = 0; k < N; k++) { const z = map.z0 + Math.floor(k / GW); const w = mat[k] === WATER_SHALLOW || mat[k] === WATER_DEEP || (mat[k] === 13 && z > seaZ + 1); /* the pier deck stands over open water */ dW[k] = w ? BIG : 0; dL[k] = w ? 0 : BIG; dB[k] = BEACH.has(mat[k]) ? 0 : BIG; }
  chamfer(dW, GW, GH); chamfer(dL, GW, GH); chamfer(dB, GW, GH);
  const data = new Uint8Array(N * 4);
  for (let k = 0; k < N; k++) {
    const s = dW[k] > 0 ? dW[k] - 0.5 : -(dL[k] - 0.5);
    data[k * 4] = Math.max(0, Math.min(255, Math.round(128 + s * 8)));
    data[k * 4 + 1] = Math.max(0, Math.min(255, Math.round(Math.max(0, s) * 2)));
    data[k * 4 + 2] = Math.min(255, Math.round(dB[k] * 8)); data[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, GW, GH, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  return { tex, box: new THREE.Vector4(map.x0, map.z0, GW, GH), ms: Math.round(performance.now() - t0) };
}
