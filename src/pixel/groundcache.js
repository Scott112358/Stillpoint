// Ground cache (perf): the flat ground is a pure function of the world pixel (material map + tile atlas) and of the
// water animation frame (int(uSimTime * 4)). Evaluating the autotile shader (10+ texel fetches) over the whole
// low-res target every frame cost ~4.3 ms of GPU at 1280x900 zoom 1 on Intel UHD. Instead it is drawn into a
// world-anchored cache (the view plus a margin) and each frame only copied into the scene MRT (one texelFetch).
// The cache is redrawn when the view leaves the margin, the low-res size changes, the tile atlas changes, or the
// water frame steps while any water (or water-edge) cell is inside it. Output is identical to the direct shader.
// The road-marking decals (static, the whole town in one mesh: ~3 ms of vertex work a frame) are baked in too:
// they wrote colour + data (0,0,0,0) straight after the ground, which is exactly what a cache texel with a = 0 copies.
// Cache texel: rgb = ground colour, a = material id / 255 (water mask derived from it, as the direct shader did).
import * as THREE from 'three';

export function makeGroundCache(r, view, all, GROUND_FN, map, M) {
  const U = view.U, MARGIN = 96; // texels each side (6 m): a walk redraws every ~1-2 s, a 25 m/s drive ~4x a second
  const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.NoColorSpace });
  const uCacheO = { value: new THREE.Vector2() }, uCacheN = { value: new THREE.Vector2(4, 4) };
  const fillMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...all, uCacheO, uCacheN }, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; precision highp int; uniform vec2 uCacheO; uniform vec2 uCacheN; ${GROUND_FN}
layout(location = 0) out highp vec4 oC;
void main() {
  ivec2 t = ivec2(int(gl_FragCoord.x), int(uCacheN.y) - 1 - int(gl_FragCoord.y));
  oC = groundAt(ivec2(uCacheO) + t);
}`,
  });
  const copyMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { tCache: { value: rt.texture }, uCacheO, uCacheN, uCamPx: U.uCamPx, uRes: U.uRes }, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `precision highp float; precision highp int; uniform sampler2D tCache; uniform vec2 uCacheO; uniform vec2 uCacheN; uniform vec2 uCamPx; uniform vec2 uRes;
layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;
void main() {
  ivec2 t = ivec2(int(gl_FragCoord.x), int(uRes.y) - 1 - int(gl_FragCoord.y));
  ivec2 q = ivec2(uCamPx) + t - ivec2(uCacheO);
  vec4 c = texelFetch(tCache, ivec2(q.x, int(uCacheN.y) - 1 - q.y), 0);
  int m = int(c.a * 255.0 + 0.5);
  oColor = vec4(c.rgb, 1.0); oGlow = vec4(0.0); oData = vec4(m == ${M.water_deep} ? 1.0 : m == ${M.water_shallow} ? 0.5 : 0.0, float(m) / 255.0, 0.0, 0.0);
}`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fillMat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad); scene.matrixWorldAutoUpdate = false;
  let decalMesh = null;
  // any water (or a cell next to water: its edge tile shows the water frame) inside a world-px rect?
  // Expand the query by one cell instead of dilating a second full map at boot.
  const anyWater = (x0, y0, w, h) => {
    const { GW, GH, mat } = map;
    const i0 = Math.max(0, Math.floor(x0 / 16) - map.x0 - 1);
    const i1 = Math.min(GW - 1, Math.floor((x0 + w) / 16) - map.x0 + 1);
    const j0 = Math.max(0, Math.floor(y0 / 16) - map.z0 - 1);
    const j1 = Math.min(GH - 1, Math.floor((y0 + h) / 16) - map.z0 + 1);
    for (let j = j0; j <= j1; j++) for (let k = j * GW + i0, end = j * GW + i1; k <= end; k++) {
      if (mat[k] === M.water_deep || mat[k] === M.water_shallow) return true;
    }
    return false;
  };
  let ox = 1e9, oy = 1e9, hasWater = false, frame = -1, dirty = true, redraws = 0;
  return {
    invalidate() { dirty = true; },
    // bake the marking decals into the cache: same projection, origin = the cache's, one output (a = 0: no material)
    setDecals(geometry, vertexShader) {
      const m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: { uCamPx: uCacheO, uRes: uCacheN, uPPM: all.uPPM, uVS: all.uVS, uZR: all.uZR }, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        vertexShader, fragmentShader: `precision highp float; layout(location = 0) out highp vec4 oC; varying vec3 vCol; varying vec3 vW;
vec3 toS(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() { oC = vec4(toS(vCol), 0.0); }`,
      });
      if (decalMesh) scene.remove(decalMesh);
      decalMesh = new THREE.Mesh(geometry, m); decalMesh.frustumCulled = false; scene.add(decalMesh); dirty = true;
    },
    get redraws() { return redraws; },
    // make sure the cache covers the current view and is current, then copy it into the bound target
    draw(copyScene) {
      const cx = U.uCamPx.value.x, cy = U.uCamPx.value.y, RW = U.uRes.value.x, RH = U.uRes.value.y, W2 = RW + 2 * MARGIN, H2 = RH + 2 * MARGIN;
      const wf = Math.floor(U.uSimTime.value * 4);
      const out = cx < ox || cy < oy || cx + RW > ox + W2 || cy + RH > oy + H2;
      if (dirty || out || rt.width !== W2 || rt.height !== H2 || (hasWater && wf !== frame)) {
        const prev = r.getRenderTarget();
        if (rt.width !== W2 || rt.height !== H2) { rt.setSize(W2, H2); uCacheN.value.set(W2, H2); }
        ox = cx - MARGIN; oy = cy - MARGIN; uCacheO.value.set(ox, oy); hasWater = anyWater(ox, oy, W2, H2);
        frame = wf; dirty = false; redraws++;
        r.setRenderTarget(rt); r.render(scene, view.ortho); r.setRenderTarget(prev);
      }
      r.render(copyScene, view.ortho);
    },
    copyMat,
  };
}
