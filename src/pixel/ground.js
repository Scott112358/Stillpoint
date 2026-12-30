// Ground rendering: one full-target quad draws the tilemap (material map + tile atlas + 47-blob autotile
// edges); the world's raised ground (pier deck, platforms, bandstand) is re-drawn from its own geometry with
// the same tile shader at its height; road markings and rail sleepers are drawn from the world's marking
// geometry as pixel-exact decals. All three write colour / glow / data into the scene MRT.
import { branchTrack } from './rail.js';
import * as THREE from 'three';
import { crispZigzags } from './markings.js';
import { MATS, M, bakeGroundMap } from './groundmap.js';
import { GUTTER } from './lanes.js';
import { buildPlaceholder, MASK_INDEX } from './tilesheet.js';
import { Z_NEAR, Z_FAR } from './sprites.js';
import { makeGroundCache } from './groundcache.js';

const NM = MATS.length;
// elevation used for drawing: kerbs (0.15) read as ground; real steps up (pier, platforms) keep their height
export const ELEV_GLSL = 'float elev(float y) { return y > 0.3 ? y : max(0.0, y - 0.15) * 2.0; }';
export const elev = (y) => (y > 0.3 ? y : Math.max(0, y - 0.15) * 2);

export const GROUND_FN = /* glsl */`
uniform sampler2D tMap; uniform sampler2D tTiles; uniform sampler2D tLut; uniform sampler2D tMaskIdx;
uniform vec2 uMapO; uniform vec2 uMapN; uniform float uPrio[${NM}]; uniform float uTileCols; uniform float uNV; uniform float uSimTime; uniform float uPavement;
int matAt(ivec2 c) { c = clamp(c, ivec2(0), ivec2(uMapN) - 1); return int(texelFetch(tMap, c, 0).r * 255.0 + 0.5); }
vec4 tileTex(int tile, ivec2 local) { int cols = int(uTileCols); return texelFetch(tTiles, ivec2(tile % cols, tile / cols) * 16 + local, 0); }
int lutAt(int m, int k, int v) { vec4 t = texelFetch(tLut, ivec2(k * int(uNV) + v, m), 0); return int(t.r * 255.0 + 0.5) + int(t.g * 255.0 + 0.5) * 256; }
float hash2(ivec2 p) { return fract(sin(float(p.x) * 12.9898 + float(p.y) * 78.233) * 43758.5453); }
vec4 terrainTile(ivec2 wpx, ivec2 cell, ivec2 local, ivec2 c, int m);
// Return the material in alpha, as used by the cache. Both paths write all four channels.
vec4 groundAt(ivec2 wpx) {
  ivec2 cell = ivec2(floor(vec2(wpx) / 16.0)); ivec2 local = wpx - cell * 16;
  ivec2 c = cell - ivec2(uMapO);
  vec4 cellData = texelFetch(tMap, clamp(c, ivec2(0), ivec2(uMapN)-1), 0);
  int m = int(cellData.r * 255.0 + 0.5);
  bool painted = false;
  vec4 result = vec4(0.0);
  // Only filter the distance to the kerb. Material IDs and the hand-drawn
  // atlas remain pixel sharp. Bypass square tile rims along curved edges.
  if (cellData.b > 0.0 && ((m >= ${M.grass} && m <= ${M.road}) || m == ${M.dirt})) {
    vec2 uv = ((vec2(wpx) + 0.5) / 16.0 - uMapO) / uMapN;
    float d = (textureLod(tMap, uv, 0.0).b * 255.0 - 127.5) / 16.0;
    int base = int(cellData.a * 255.0 + 0.5);
    bool rural = base >= 128;
    base = base & 127;
    float width = rural ? 3.65 : uPavement;
    bool turf = base == ${M.grass} || base == ${M.lawn};
    bool path = cellData.g > 0.0 && (turf || base == ${M.dirt});
    if (d > -1.0 || (path && d > -width) || (turf && !path && d > -width - 1.25)) {
      int surface = d >= ${GUTTER} ? ${M.road} : d >= 0.0 ? ${M.cobble} :
        ((turf || path) && d > -width ? ${M.pave} : base);
      int variant = int(hash2(cell) * uNV) % int(uNV);
      vec4 colour = tileTex(lutAt(surface, 0, variant), local);
      if (d >= 0.0 && d < 0.125) colour.rgb *= 0.68;
      if (d < 0.0 && d >= -0.125) colour.rgb = mix(colour.rgb, vec3(0.91,0.86,0.75), 0.56);
      if (d < -0.125 && d >= -0.1875) colour.rgb *= 0.74;
      if (rural && d < -2.6 && (turf || path)) {
        // Loose aggregate breaks the edge where old paths meet the flags.
        float crumb = hash2(wpx / 2) * .54;
        float fringe = smoothstep(2.98,3.64,-d+crumb)*smoothstep(-4.6,-3.7,d+crumb);
        vec3 grit = tileTex(lutAt(${M.dirt}, 0, variant),local).rgb;
        colour.rgb = mix(colour.rgb,grit*vec3(1.29,1.24,1.14),fringe*.86);
      } else if (turf && !path && abs(d + width) < 0.07) colour.rgb *= 0.80;
      result = vec4(colour.rgb, float(surface) / 255.0);
      painted = true;
    } else if (path) m = base;
  }
  if (!painted) result = terrainTile(wpx, cell, local, c, m);
  return result;
}
vec4 terrainTile(ivec2 wpx, ivec2 cell, ivec2 local, ivec2 c, int m) {
  if (m == ${M.dirt} || m == ${M.lawn} || m == ${M.grass}) {
    float v0 = texelFetch(tMap, c, 0).g;
    if (v0 > 0.0) {
      ivec2 a = ivec2(local.x < 8 ? -1 : 1, 0), b = ivec2(0, local.y < 8 ? -1 : 1);
      vec2 f = abs(vec2(local) - 7.5) / 16.0;
      float v = mix(mix(v0, texelFetch(tMap,c+a,0).g,f.x), mix(texelFetch(tMap,c+b,0).g,texelFetch(tMap,c+a+b,0).g,f.x),f.y);
      float fleck = 0.08 * hash2(wpx) + 0.08 * hash2(wpx / 4);
      // Grade the shoulder at pixel scale, bypassing the square autotile
      // mask that would otherwise cut the continuous edge back to cells.
      int variant = int(hash2(cell) * uNV) % int(uNV);
      int grass = m == ${M.grass} ? ${M.grass} : ${M.lawn};
      float mixDirt = smoothstep(.49,.69,v+fleck);
      m = mixDirt > .5 ? ${M.dirt} : grass;
      vec3 rgb = tileTex(lutAt(m,0,variant),local).rgb;
      if(mixDirt > 0.0 && mixDirt < 1.0) {
        int other = m == grass ? ${M.dirt} : grass;
        rgb = mix(rgb,tileTex(lutAt(other,0,variant),local).rgb,min(mixDirt,1.-mixDirt));
      }
      // Mill Pond Park has fine, pale aggregate inside its railings.
      // Reuse the cached grain and shoulder field instead of flat decals.
      if (cell.x >= -79 && cell.x < -11 && cell.y >= -34 && cell.y < 34) {
        rgb = mix(rgb,vec3(.76,.655,.47)+.52*(rgb-vec3(.55,.40,.27)),mixDirt);
      }
      return vec4(rgb,float(m)/255.0);
    }
  }
  float p = uPrio[m];
  ivec2 D[8] = ivec2[8](ivec2(0,-1), ivec2(1,0), ivec2(0,1), ivec2(-1,0), ivec2(1,-1), ivec2(1,1), ivec2(-1,1), ivec2(-1,-1));
  int mask = 0; int mu = m; float bp = p;
  for (int i = 0; i < 8; i++) {
    int nb = matAt(c + D[i]);
    float priority = uPrio[nb];
    if (priority < p) mask |= (1 << i);
    if (priority < bp) { bp = priority; mu = nb; }
  }
  int k = int(texelFetch(tMaskIdx, ivec2(mask, 0), 0).r * 255.0 + 0.5);
  int v = int(hash2(cell) * uNV) % int(uNV);
  int wv = (int(uSimTime * 4.0) + int(hash2(cell + 7) * 8.0)) % 8; // water variants are animation frames (frozen while paused), phase per cell
  if (m == ${M.water_deep} || m == ${M.water_shallow}) v = wv;
  else if (m >= ${M.floor_wood}) v = int(hash2(cell / 24) * uNV) % int(uNV); // one floor variant per room-sized patch, not a patchwork
  vec4 col = tileTex(lutAt(m, k, v), local);
  if (col.a < 0.5) {
    // the "under" layer: base tile of the lowest-priority masked neighbour (terrain recipe)
    if (mu == ${M.water_deep} || mu == ${M.water_shallow}) v = wv;
    col = tileTex(lutAt(mu, 0, v), local); m = mu;
  }
  return vec4(col.rgb, float(m) / 255.0);
}
float waterOf(int m) { return m == ${M.water_deep} ? 1.0 : m == ${M.water_shallow} ? 0.5 : 0.0; }
`;
const OUTS = 'layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;';

export function makeGround(ctx, view, buildings, tiles) {
  const U = view.U;
  const map = bakeGroundMap(ctx, buildings);
  const data = new Uint8Array(map.GW * map.GH * 4);
  for (let k = 0; k < map.mat.length; k++) {
    data[k * 4] = map.mat[k]; data[k * 4 + 1] = map.verge[k];
    data[k * 4 + 2] = map.road[k]; data[k * 4 + 3] = map.vergeMat[k];
  }
  const mapTex = new THREE.DataTexture(data, map.GW, map.GH, THREE.RGBAFormat, THREE.UnsignedByteType);
  mapTex.magFilter = mapTex.minFilter = THREE.LinearFilter; mapTex.generateMipmaps = false; mapTex.needsUpdate = true;
  const maskTex = new THREE.DataTexture(Uint8Array.from(MASK_INDEX, (v) => v), 256, 1, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.magFilter = maskTex.minFilter = THREE.NearestFilter; maskTex.needsUpdate = true;
  const GU = {
    tMap: { value: mapTex }, tTiles: { value: null }, tLut: { value: null }, tMaskIdx: { value: maskTex },
    uMapO: { value: new THREE.Vector2(map.x0, map.z0) }, uMapN: { value: new THREE.Vector2(map.GW, map.GH) },
    uPavement: { value: ctx.layout.SIDEWALK_W },
    uPrio: { value: new Array(NM).fill(5) }, uTileCols: { value: 32 }, uNV: { value: 16 },
  };
  function setAtlas(at) {
    const t = new THREE.CanvasTexture(at.canvas); t.flipY = false; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace;
    const lw = 47 * at.nv, lut = new Uint8Array(lw * NM * 4);
    for (let i = 0; i < at.lut.length; i++) { lut[i * 4] = at.lut[i] & 255; lut[i * 4 + 1] = at.lut[i] >> 8; lut[i * 4 + 3] = 255; }
    const lt = new THREE.DataTexture(lut, lw, NM, THREE.RGBAFormat, THREE.UnsignedByteType); lt.magFilter = lt.minFilter = THREE.NearestFilter; lt.needsUpdate = true;
    GU.tTiles.value?.dispose?.(); GU.tLut.value?.dispose?.();
    GU.tTiles.value = t; GU.tLut.value = lt; GU.uTileCols.value = at.cols; GU.uNV.value = at.nv; GU.uPrio.value = Array.from(at.prio);
    api.atlas = at; cache?.invalidate();
  }
  const all = { ...GU, uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVS: U.uVScale, uZR: U.uZR, uSimTime: U.uSimTime };

  // ── flat ground: one quad over the whole low-res target ──
  const flatMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: all, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `precision highp float; precision highp int; uniform vec2 uCamPx; uniform vec2 uRes; ${GROUND_FN} ${OUTS}
void main() {
  ivec2 t = ivec2(int(gl_FragCoord.x), int(uRes.y) - 1 - int(gl_FragCoord.y));
  vec4 c = groundAt(ivec2(uCamPx) + t);
  oColor = vec4(c.rgb, 1.0); oGlow = vec4(0.0); oData = vec4(waterOf(int(c.a * 255.0 + 0.5)), c.a, 0.0, 0.0);
}`,
  });
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flatMat); flat.frustumCulled = false;
  // perf: the flat ground is drawn into a world-anchored cache and copied each frame (groundcache.js);
  // `flat` (the direct shader) stays for ?groundcache=0 and A/B checks
  const cache = ctx.qp('groundcache', '1') !== '0' ? makeGroundCache(ctx.renderer, view, all, GROUND_FN, map, M) : null;
  const copy = cache ? new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cache.copyMat) : null; if (copy) copy.frustumCulled = false;

  // ── world geometry pieces (raised ground, decals) from the world's meshers ──
  const W = ctx.world?.W;
  const projVert = (extra = '') => `uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uVS; uniform vec2 uZR;
${ELEV_GLSL}
attribute vec3 color; varying vec3 vCol; varying vec3 vW; varying float vSouth; attribute float south;
void main() {
  vec3 p = position; float e = elev(p.y);
  vec2 t = vec2(p.x * uPPM, p.z * uPPM - e * uPPM * uVS) - uCamPx;
  float zk = clamp((p.z + min(south,0.0) - uZR.x) / (uZR.y - uZR.x), 0.0, 1.0);
  vCol = color; vW = vec3(p.x, e, p.z); vSouth = south; ${extra}
  gl_Position = vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.999 - 1.998 * zk, 1.0);
}`;
  let raised = null, decals = null;
  try {
    const gm = W?.gm;
    if (gm?.pos?.length) {
      const P = gm.pos, Nn = gm.nor, pos = [], south = [], col = [];
      for (let v = 0; v < P.length; v += 9) {
        const ny = (Nn[v + 1] + Nn[v + 4] + Nn[v + 7]) / 3, nz = (Nn[v + 2] + Nn[v + 5] + Nn[v + 8]) / 3;
        const maxY = Math.max(P[v + 1], P[v + 4], P[v + 7]);
        const top = ny > 0.6 && maxY > 0.3, face = nz > 0.5 && maxY > 0.3 && Math.abs(ny) < 0.3;
        if (!top && !face) continue;
        // inside the bounds only
        if (P[v] < ctx.layout.BOUNDS.x0 - 50 && P[v + 3] < ctx.layout.BOUNDS.x0 - 50) continue;
        for (let k = 0; k < 9; k++) pos.push(P[v + k]);
        // Leave room in the depth buffer for side-on benches on the deck.
        // Their 0.9 m half-length and 0.72 m seat bias otherwise bury most
        // of each bench under the planks. Retain the true front edge depth.
        const pier=W.pier;
        const deck=top && pier && P[v+2]>=pier.z0 && P[v+2]<=pier.z1 &&
          P[v]>=pier.x0 && P[v]<=pier.x1 && Math.abs(maxY-pier.deckY)<.01;
        for (let k = 0; k < 3; k++) { south.push(face ? 1 : deck ? -1.8 : 0); col.push(0, 0, 0); }
      }
      if (pos.length) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('south', new THREE.Float32BufferAttribute(south, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        const mat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3, uniforms: all, depthTest: true, depthWrite: true, side: THREE.DoubleSide,
          vertexShader: projVert(),
          fragmentShader: `precision highp float; precision highp int; ${GROUND_FN} ${OUTS} varying vec3 vCol; varying vec3 vW; varying float vSouth;
void main() {
  ivec2 wp = ivec2(floor(vW.x * 16.0), floor((vSouth > 0.5 ? vW.z - 0.06 : vW.z) * 16.0));
  vec4 c = groundAt(wp);
  if (vSouth > 0.5) { float s = mod(floor(vW.x * 16.0), 6.0) < 1.0 ? 0.45 : 0.62; c.rgb *= s; if (vW.y > 0.0 && fract(vW.y * 8.0) < 0.12) c.rgb *= 1.3; }
  oColor = vec4(c.rgb, 1.0); oGlow = vec4(0.0); oData = vec4(0.0, c.a, clamp(vW.y * 0.1, 0.0, 1.0), 1.0);
}`,
        });
        raised = new THREE.Mesh(g, mat); raised.frustumCulled = false; raised.renderOrder = 1;
      }
    }
    // decals: road markings from the world's marking mesher, plus rails and sleepers
    const dm = W?.dm; const pos = [], col = [];
    if (dm?.pos?.length) { const z = crispZigzags(dm.pos, dm.col); for (const v of z.pos) pos.push(v); for (const v of z.col) col.push(v); }
    const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    const rect = (x0, z0, x1, z1, y, c) => { pos.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0); for (let k = 0; k < 6; k++) col.push(...c); };
    const rail = W?.rail;
    if (rail) {
      branchTrack(pos,col,lin,rect);
      const sl = lin('#4a3324'), sl2 = lin('#5e4330'), st = lin('#8d939b'), sh = lin('#c3cbd2');
      for (const s of W.sleepers || []) { if (s.x < ctx.layout.BOUNDS.x0 || s.x > ctx.layout.BOUNDS.x1) continue; rect(s.x - 0.13, s.z - 1.3, s.x + 0.13, s.z + 1.3, 0.25, (Math.round(s.x / 0.75) & 3) ? sl : sl2); }
      for (const z of [rail.z, rail.z2]) for (const o of [-0.72, 0.72]) { rect(Math.max(rail.x0, ctx.layout.BOUNDS.x0), z + o - 0.07, Math.min(rail.x1, ctx.layout.BOUNDS.x1), z + o + 0.02, 0.26, st); rect(Math.max(rail.x0, ctx.layout.BOUNDS.x0), z + o - 0.07, Math.min(rail.x1, ctx.layout.BOUNDS.x1), z + o - 0.03, 0.27, sh); }
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('south', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: all, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: projVert(),
        fragmentShader: `precision highp float; ${OUTS} varying vec3 vCol; varying vec3 vW;
vec3 toS(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() { oColor = vec4(toS(vCol), 1.0); oGlow = vec4(0.0); oData = vec4(0.0, 0.0, 0.0, 0.0); }`,
      });
      decals = new THREE.Mesh(g, mat); decals.frustumCulled = false;
      if (cache) { cache.setDecals(g, projVert()); decals.userData.inCache = true; } // drawn into the ground cache instead (groundcache.js)
    }
  } catch (e) { console.warn('[pixel] ground geometry', e); }

  const api = {
    map, mapTex, MATS, M, atlas: null, flat: copy || flat, direct: flat, cache, raised, decals, uniforms: GU, setAtlas,
    matAt(x, z) { const i = Math.floor(x - map.x0), j = Math.floor(z - map.z0); if (i < 0 || j < 0 || i >= map.GW || j >= map.GH) return 0; return map.mat[j * map.GW + i]; },
    matName(x, z) { return MATS[api.matAt(x, z)]; },
  };
  setAtlas(tiles || buildPlaceholder());
  // All geometry now lives in the tilemap and BufferGeometry attributes.
  // Keep debug triangle counts without retaining the meshers' JS arrays.
  if (W && ctx.qp('keepMesh', '0') !== '1') {
    if (W.gm) W.gm = { count: W.gm.count };
    if (W.dm) W.dm = { count: W.dm.count };
  }
  void Z_NEAR; void Z_FAR;
  return api;
}
