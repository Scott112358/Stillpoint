// THE PAUSE (low-res, pixel-stepped): on time:pause a ring of light pulses out from the player, bending the
// pixels it passes; behind it the world drains to a cool silver-blue ramp (Bayer-dithered), while the player's
// own sprite keeps its warmth. Frost creeps in from the screen edges with feathery branching
// ice crystals and glinting sparkles; a 1-2 texel chromatic edge, vignette, grain and still dust motes that
// catch the light. On time:play the colour floods back from the player behind a warm gold front, with a
// brief oversaturated "rush" and a small zoom kick. Only enabled while any of this is visible.
// The frost geometry (ragged front, branching ice crystals, sparkle seeds) is baked once per view size on the CPU, so
// the shader only compares it with the growth; variants (FX_RING, FX_FROST, FX_RESTORE) compile in only
// the parts that are running, as software renderers pay for every branch.
import * as THREE from 'three';
import { COMMON } from './glsl.js';

const FRAG = /* glsl */`
uniform vec4 uRing;   // ring radius (texels), ring alpha, restore radius (texels, < 0 = none), rush 0..1
uniform vec4 uDrainF; // drain front radius (texels), amount, -, frost grow 0..1
uniform vec2 uRingC;  // ring centre (texels): the player, kept on screen
uniform sampler2D tFrost;
${COMMON}
// the silver-blue ramp: 8 steps from ink navy to frost white (cooler in the darks)
vec3 silverStep(float i) { float x = i / 7.0; return mix(vec3(0.075, 0.1, 0.165), vec3(0.965, 0.984, 1.0), vec3(pow(x, 1.22), pow(x, 1.1), pow(x, 0.95))); }
vec4 pass(vec2 uv) {
  vec2 fcd = floor(gl_FragCoord.xy + uPassOrigin); vec2 tex = vec2(fcd.x, uRes.y - 1.0 - fcd.y);
  vec2 wpx = uCamPx + tex; float by = bay(wpx);
  vec2 pc = uRingC;
  vec2 dv = tex - pc; float rr = length(dv); vec2 dn = dv / max(rr, 1.0);

  float R = uRing.x, RA = uRing.y, R2 = uRing.z, rush = uRing.w;
  // sample position: ring refraction / restore push / rush zoom kick, all in whole texels
  vec2 st = tex;
#ifdef FX_RING
  float rd = rr - R;
  st -= dn * floor(max(0.0, 1.0 - abs(rd) / 8.0) * 3.0 * RA + 0.5);
#endif
#ifdef FX_RESTORE
  st = floor(pc + (st - pc) * (1.0 - rush * 0.03) + 0.5);
  st += dn * floor(max(0.0, 1.0 - abs(rr - R2) / 6.0) * 2.0 + 0.5);
#endif
  vec2 su = vec2((st.x + 0.5) / uRes.x, 1.0 - (st.y + 0.5) / uRes.y);
  // Use the same refracted sample as the colour so the mask follows the freeze wave.
  float keep = float(floor(texture(tData, su).a * 255.0 + 0.5) == 254.0);
  vec3 col = texture(tInput, su).rgb;
  vec2 nd = tex / uRes - 0.5; float edgeR = length(nd * vec2(1.0, 1.1)) * 2.0;
  // chromatic edge: red pulled outward, blue inward, by whole texels near the border
  vec2 o = sign(nd) * floor(uPause * smoothstep(0.65, 1.1, edgeR) * 1.4 + by * 0.4) / uRes * vec2(1.0, -1.0);
  if (any(notEqual(o, vec2(0.0)))) { col.r = texture(tInput, su + o).r; col.b = texture(tInput, su - o).b; }
  float l0 = lum(col);
  // ── drain behind the ring (and behind the restore front on play) to the silver ramp ──
  float jag = (by - 0.5) * 4.0;
  float drained = step(rr + jag, uDrainF.x);
#ifdef FX_RESTORE
  drained *= step(R2, rr + jag);
#endif
  float dk = drained * uDrainF.y * (1.0 - keep);
  float x = clamp(pow(l0, 0.92) * 1.04, 0.0, 1.0) * 7.0;
  vec3 sil = silverStep(clamp(floor(x + 0.5 + (by - 0.5) * 0.45), 0.0, 7.0));
  float warm = smoothstep(0.72, 0.97, l0) * clamp((col.r - col.b) * 2.5, 0.0, 1.0); // lamps and lit windows keep a little warmth
  sil = mix(sil, col * vec3(1.06, 0.97, 0.84), warm * 0.3);
  col = mix(col, sil, dk);
  // ── frost from the edges: crystalline fronts, ice lines, sparkles ──
#ifdef FX_FROST
  vec4 fr = texelFetch(tFrost, ivec2(fcd), 0);
  if (fr.r < 1.0 || fr.g > 0.0) {
    // R: fill threshold (edge distance / ragged front), G: crystal line (appears when grow passes it), B: sparkle seed
    float g = uDrainF.w;
    float inF = step(fr.r, g - 0.004);
    float dens = clamp(1.0 - fr.r / max(g, 0.01), 0.0, 1.0);
    // translucent pale fill, densest at the very edge; a sparse dither near the front keeps it feathery
    float a = (0.12 + 0.42 * dens * dens) * mix(0.55, 1.0, step(bay(tex + 1.0), dens * 1.2));
    col = mix(col, mix(col, vec3(0.86, 0.92, 0.99), a), inF);
    // thin bright ice: branching lines grown from the edges
    float line = step(0.002, fr.g) * step(fr.g, g);
    col = mix(col, vec3(0.93, 0.97, 1.0), line * 0.78);
    col = mix(col, vec3(1.0), line * step(0.97, fr.b) * (0.5 + 0.5 * sin(uTime * (2.0 + fr.b * 30.0) + fr.b * 90.0)));
  }
#endif
  // ── the ring of light: a bright pixel band with a prismatic fringe, a fainter echo, a flash at the source ──
#ifdef FX_RING
  float band = step(abs(rd), 1.5);
  col = mix(col, vec3(0.94, 0.97, 1.0), band * RA);
  col += vec3(0.32, 0.06, 0.08) * RA * step(1.5, rd) * step(rd, 2.5) + vec3(0.02, 0.12, 0.36) * RA * step(rd, -1.5) * step(-2.5, rd);
  col = mix(col, vec3(0.86, 0.93, 1.0), RA * 0.55 * step(abs(rr - R * 0.78), 1.0) * step(0.5, by));
  col += vec3(0.8, 0.9, 1.0) * RA * RA * 0.4 * (1.0 - step(9.0 + R * 0.05, rr + jag));
#endif
  // ── on play: a warm gold restore front, then the colour floods back oversaturated ──
#ifdef FX_RESTORE
  { float d2 = rr - R2; col = mix(col, vec3(1.0, 0.86, 0.55), 0.85 * step(abs(d2), 1.5)); col = mix(col, vec3(1.0, 0.8, 0.5), 0.4 * step(d2, -1.5) * step(-3.5, d2) * step(0.5, by));
    float l = lum(col); col = mix(vec3(l), col, 1.0 + rush * 0.6) * (1.0 + vec3(0.1, 0.05, -0.03) * rush); }
#endif
  // ── still dust motes catching the light ──
  { vec2 cell = floor(wpx / 19.0); float h = h12(cell + 23.0);
    vec2 p = cell * 19.0 + floor(vec2(h12(cell + 1.9), h12(cell + 6.1)) * 17.0) + 1.0;
    float on = step(h, 0.3) * step(abs(wpx.x - p.x) + abs(wpx.y - p.y), 0.5);
    col = mix(col, vec3(1.0, 0.97, 0.9), on * uPause * (0.35 + 0.5 * (0.5 + 0.5 * sin(uTime * (1.3 + h * 5.0) + h * 40.0)))); }
  // ── vignette + grain ──
  col *= 1.0 - qd(smoothstep(0.4, 1.2, edgeR), 6.0, by) * 0.22 * uPause;
  col += (h12(tex + floor(uTime * 12.0) * 13.1) - 0.5) * 0.035 * max(uPause, rush);
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

// frost field for a w×h view (art pixels): R = edge distance / ragged front (filled when < grow),
// G = feathery ice crystals drawn as 1-px branching lines from the edges (value = growth at which each pixel
// appears, so they grow inward), B = sparkle seed. Pure CPU, once per view size.
function bakeFrost(w, h) {
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const hash = (x, y) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const sm = Math.min(w, h), data = new Uint8Array(w * h * 4);
  const reachAt = (x, y) => { const cd = Math.hypot(Math.min(x, w - 1 - x), Math.min(y, h - 1 - y)); return sm * (0.03 + 0.085 * (1 - Math.min(1, cd / (sm * 0.32))) ** 2); };
  // smooth ragged front along the border (1D value noise on the perimeter coordinate)
  const vn1 = (t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i, 3) * (1 - u) + hash(i + 1, 3) * u; };
  // The front reaches at most 0.115 * sm, scaled by noise < 1.375.
  // Beyond 0.32 * sm from the corners, reachAt is constant. Skip the
  // centre and share the noise along the two pairs of parallel edges.
  const margin = Math.ceil(sm * 0.115 * 1.375);
  const noise = new Float64Array(Math.max(w, h));
  for (let i = 0; i < noise.length; i++) noise[i] = 0.55 + 0.75 * vn1(i / 9) * 0.7 + 0.3 * vn1(i / 3.1);
  const pixels = new Uint32Array(data.buffer);
  pixels.fill(0xff0000ff);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === margin && y >= margin && y < h - margin && w > margin * 2) x = w - margin;
    const k = (y * w + x) * 4, e = Math.min(x, y, w - 1 - x, h - 1 - y);
    const per = e === x || e === w - 1 - x ? y : x; // position along the nearest edge
    const outer = Math.max(Math.min(x, w - 1 - x), Math.min(y, h - 1 - y)) >= sm * 0.32;
    const front = (outer ? sm * 0.03 : reachAt(x, y)) * noise[per];
    if (e < front) data[k] = Math.round(e / front * 254);
  }
  const put = (x, y, a) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = (y * w + x) * 4 + 1, v = Math.max(1, Math.min(254, Math.round(a * 254)));
    if (!data[k]) data[k + 1] = Math.floor(hash(x * 3 + 1, y * 5 + 2) * 255);
    if (!data[k] || v < data[k]) data[k] = v;
  };
  // a crystal: a stem stepping inward pixel by pixel, feathered with short side barbs at ±60°, sometimes forking
  function crystal(x, y, ang, len, depth, t0, reach) {
    let px = x, py = y, a = ang;
    for (let i = 0; i < len; i++) {
      a += (rnd() - 0.5) * 0.12; px += Math.cos(a); py += Math.sin(a);
      const t = t0 + (i / reach) * 0.9; put(px, py, t);
      if (depth < 3 && i > 1 && i % (2 + depth) === 0) {
        for (const sd of [-1, 1]) { if (rnd() < 0.7) { const bl = Math.max(1, Math.round((len - i) * (0.18 + rnd() * 0.15))); let bx = px, by = py; const ba = a + sd * 1.05; for (let j = 0; j < bl; j++) { bx += Math.cos(ba); by += Math.sin(ba); put(bx, by, t + (j / reach) * 0.9); } } }
      }
      if (depth < 2 && i > len * 0.35 && rnd() < 0.05) crystal(px, py, a + (rnd() < 0.5 ? -0.6 : 0.6), Math.round((len - i) * 0.7), depth + 1, t, reach);
    }
  }
  const spawn = (x, y, ang) => { const reach = reachAt(x, y); const L = Math.round(reach * (0.5 + rnd() * 0.75)); if (L > 2) crystal(x, y, ang + (rnd() - 0.5) * 0.9, L, 0, 0.04 + rnd() * 0.1, reach); };
  for (let x = 2; x < w; x += 5 + Math.floor(rnd() * 7)) { spawn(x, 0, Math.PI / 2); spawn(x, h - 1, -Math.PI / 2); }
  for (let y = 2; y < h; y += 5 + Math.floor(rnd() * 7)) { spawn(0, y, 0); spawn(w - 1, y, Math.PI); }
  for (const [cx, cy, a] of [[0, 0, Math.PI / 4], [w - 1, 0, 3 * Math.PI / 4], [0, h - 1, -Math.PI / 4], [w - 1, h - 1, -3 * Math.PI / 4]]) for (let i = 0; i < 6; i++) spawn(cx, cy, a);
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}

export function makePausePass(px) {
  const u = { uRingC: { value: new THREE.Vector2() }, uRing: { value: new THREE.Vector4(0, 0, -1, 0) }, uDrainF: { value: new THREE.Vector4(-1, 0, 13, 0) }, tFrost: { value: null } };
  const variants = new Map(); let fw = 0, fh = 0;
  const get = (key) => {
    let p = variants.get(key);
    if (!p) { p = px.addPass({ name: 'fx-pause', order: 50, direct: true, uniforms: u, fragment: key.split('|').filter(Boolean).map((f) => `#define FX_${f} 1`).join('\n') + '\n' + FRAG }); variants.set(key, p); }
    return p;
  };
  return {
    u, variants,
    // key: '' (off) or a '|' list of RING, FROST, RESTORE
    use(key, on) {
      const view = px.view;
      if (on && (fw !== view.RW || fh !== view.RH)) { u.tFrost.value?.dispose(); u.tFrost.value = bakeFrost(view.RW, view.RH); fw = view.RW; fh = view.RH; }
      const p = on ? get(key) : null;
      for (const q of variants.values()) q.enabled = q === p;
    },
    // compile the common variants up front so the first pause does not hitch
    warm(r) {
      const view = px.view; if (!u.tFrost.value) { u.tFrost.value = bakeFrost(view.RW, view.RH); fw = view.RW; fh = view.RH; }
      const tiny = new THREE.WebGLRenderTarget(1, 1); const prev = r.getRenderTarget();
      for (const k of ['RING|FROST', 'FROST', 'FROST|RESTORE']) { const p = get(k); for (const n of ['tInput', 'tColor', 'tGlow', 'tData']) p.mat.uniforms[n].value = view.rt.textures[0]; view._quad(p.mat, tiny); p.enabled = false; }
      r.setRenderTarget(prev); tiny.dispose();
    },
  };
}
