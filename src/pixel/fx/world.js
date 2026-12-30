// The world pass (low-res, 1 texel = 1 art pixel): replaces the engine's default grade. In order:
// sea (from the sea cache) + swash → sun/moon shadows, cloud shadows, contact AO → time-of-day key light →
// lamp pools, headlights, window glow (stepped + Bayer-dithered) → wet sheen + reflections → rain rings →
// emissive → fog → saturation / contrast / drift → rain in the air (beads when paused) → golden-hour lift
// + vignette.
// Software renderers pay for every branch, so each feature is compiled in only when it is active: the pass
// is built per variant (FX_SEA, FX_SUN, FX_CLOUD, FX_LIGHT, FX_GLOW, FX_WET, FX_RAIN, FX_FOG, FX_GOLD,
// FX_DRIFT) and exactly one variant is enabled each frame.
import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { WEATHER } from './weather.js';
import { MATERIALS } from './materials.js';
import { REFLECT } from './reflection.js';
import { ROOM_MASK } from './room-mask.js';

const FRAG = /* glsl */`
uniform sampler2D tShadow, tStaticShadow, tLight, tBloom, tSea;
uniform vec2 uShadowOffset;
uniform vec4 uSeaO;   // sea cache origin (world px) and size
uniform vec3 uKey, uShade, uSky, uFogCol, uGlint;
uniform vec4 uGP;     // saturation, contrast, shadowK, cloudK
uniform vec4 uGP2;    // golden, drift, sea z, night
uniform vec4 uSunScr; // screen dir to the sun (x, y), glitter path x (texel), glitter strength
uniform vec2 uCloudOff;
uniform vec4 uMisc;   // flash, dawn dew, clear sun, canopy mask present
${ROOM_MASK}
${COMMON}
${WEATHER}
${MATERIALS}
#if FX_Q > 0 && (defined(FX_SEA) || defined(FX_WET))
${REFLECT}
#endif
const vec3 W4c = vec3(0.424, 0.722, 0.69), W6c = vec3(0.94, 0.98, 0.96);
vec4 pass(vec2 uv) {
  vec2 fcd = floor(gl_FragCoord.xy + uPassOrigin);
  vec2 tex = vec2(fcd.x, uRes.y - 1.0 - fcd.y);
  vec2 wpx = uCamPx + tex; vec2 wm = (wpx + 0.5) / uPPM;
  bool inside = sheltered(wm);
  float by = bay(wpx);
  vec3 alb = texture(tInput, uv).rgb;
  vec4 dat = texture(tData, uv);
  bool gnd = dat.a < 0.5;
  float mat = floor(dat.g * 255.0 + 0.5);
  // The final blit adds portrait detail at up to four times this resolution.
  // Keep the actual incident light on faces, without amplifying coarse bands.
  bool portrait = dat.a >= 0.995 && (dat.a < 0.999 || (mat >= 128.0 && mat < 170.0));
  bool water = gnd && dat.r > 0.01;
  float glint = 0.0;
#ifdef FX_SEA
  if (gnd && (water || (mat > 8.5 && mat < 11.5))) {
    vec2 sq = wpx - uSeaO.xy; vec4 sc = texture(tSea, vec2((sq.x + 0.5) / uSeaO.z, 1.0 - (sq.y + 0.5) / uSeaO.w));
    if (water) { alb = sc.rgb; glint = sc.a < 0.55 ? sc.a * 2.0 : 0.0; }
    else if (sc.a > 0.001) alb = sc.a > 0.95 ? W6c : sc.a > 0.3 ? mix(alb, W4c, 0.55) : alb * (1.0 - sc.a);
  }
#endif
  vec3 col, lamp = vec3(0.0), bl = vec3(0.0);
  // the sea mostly keeps its own hue, and keeps a little moonlit navy at night
  vec3 keyL = water ? mix(uKey, vec3(lum(uKey)) * vec3(0.94, 1.0, 1.08), 0.65) + vec3(0.1, 0.16, 0.3) * uGP2.w : uKey;
  // ── sun: shadows on flat ground, drifting cloud shadows, contact AO under anything standing ──
  float ao = 0.0;
  if (gnd) { float py = 1.0 / uRes.y; ao = texture(tData, uv + vec2(0.0, py)).a;
#if FX_Q > 0
    ao = max(ao, texture(tData, uv + vec2(0.0, 2.0 * py)).a * 0.5);
#endif
  }
  float sh=0., cq=0.;
#ifdef FX_SUN
  sh = gnd ? max(texelFetch(tShadow, ivec2(fcd), 0).r,
                       texelFetch(tStaticShadow, ivec2(fcd + uShadowOffset), 0).r) : 0.0;
#ifdef FX_CLOUD
#if FX_Q > 0
  cq = qd(smoothstep(0.5, 0.6, vn(wm * 0.02 + uCloudOff) * 0.65 + vn(wm * 0.05 + uCloudOff * 1.6 + 3.1) * 0.35), 2.0, by);
#else
  cq = qd(smoothstep(0.52, 0.64, vn(wm * 0.024 + uCloudOff)), 2.0, by);
#endif
#endif
  col = alb * mix(uShade, keyL, 1.0 - max(sh * uGP.z, cq * uGP.w));
#else
  col = alb * keyL;
#endif
  col *= 1.0 - ao * 0.3;
  if(inside) col*=1.-uMisc.z*.26;
  // night / overcast desaturation applies to the ambient light only, so lamp light stays rich
  col = mix(vec3(lum(col)), col, uGP.x);
  // ── night light: sodium pools, headlights, window glow ──
#ifdef FX_LIGHT
  vec4 Lt = texture(tLight, uv);
  // Retain the stepped pools outdoors with a softer transition on
  // pale paving. Portraits and rooms keep the incident light directly.
  lamp = Lt.rgb*(inside?1.78:2.);
  if(!inside&&!portrait)lamp=mix(lamp,qlight(lamp,9.,by),.48);
  // Keep the sunlight stripe readable on a dark rug without clipping
  // a face, pale upholstery or a page of a book to yellow-white.
  if(inside)lamp*=1.-uMisc.z*(portrait?.58:.48*smoothstep(.39,.78,lum(col)));
  col += alb * lamp * 1.35 + lamp * 0.07;
#endif
#ifdef FX_GLOW
  bl = texture(tBloom, uv).rgb;
  if(!portrait && !inside) bl = mix(bl,qlight(bl,10.,by),.55);
  col += alb * bl * 1.1 + bl * 0.28;
#endif
  // ── wet streets: darker, sky-tinted; lamp reflections smeared below each lamp (and on the sea) ──
  vec3 mask=vec3(0.);
#if FX_Q > 0
  if(!inside&&uMisc.w>.5)mask=texture(tCanopy,uv).rgb;
#endif
  float film=0.,pool=0.;
#ifdef FX_WET
  if (!inside && !water && mat>=4. && mat<=8.) {
    film=localWet(uv,wpx,mat,sh,mask.g,pool);
    col*=1.-.27*film;
    col+=(uSky*.082+lamp*.09+bl*.36)*film;
  }
#endif
#if FX_Q > 0
  if(!portrait&&!water){
    float direct=uMisc.z*(1.-max(sh*.9,cq*.75));
    float waterFilm=inside ? 0. : (mat>=4.&&mat<=8.) ? film : uWet*.65;
    col+=surfaceLight(alb,uv,wpx,mat,waterFilm,direct,lamp,by);
  }
#if defined(FX_SEA) || defined(FX_WET)
  if(!inside&&(water||film>.01)){
    float k=water ? 1.-.72*smoothstep(.64,.96,alb.r) : film*.085+pool*.86;
    col=reflected(col,uv,wpx,k,water,dat.r,by);
  }
#endif
#else
  if(pool>0.)col=mix(col,uSky,pool*.24);
#endif
#if defined(FX_LIGHT) && (defined(FX_SEA) || defined(FX_WET))
  {
    float wetK = water ? 1.0 : film*.52+pool*.48;
    float wob = floor(sin(wpx.y * 0.8 + uSimTime * 2.4) * 1.6 + 0.5);
    float ra = texture(tLight, uv + vec2(wob / uRes.x, 0.0)).a * wetK;
    if (water) ra *= step(0.3, h12(vec2(floor(wpx.y), floor((wpx.x + uSimTime * 3.0) / 3.0))));
    col += vec3(1.0, 0.66, 0.3) * qd(min(ra, 1.0), 3.0, by) * (water ? 0.8 : 1.15);
  }
#endif
  float rain = min(uWeather.x, 1.0);
#ifdef FX_RAIN
  if (!inside && (gnd || film>.01)) { vec2 rp = ripple(wpx, rain*(1.-mask.g)); vec3 wl = max(uKey, vec3(0.42, 0.48, 0.62)) * vec3(0.88, 0.93, 1.0) + lamp * 0.6;
    rp*=water ? 1. : .22+film*.32+pool*.46;
    col = mix(col, col * 0.6 + wl * 0.55, rp.x * 0.85); col = mix(col, wl * 1.15 + 0.08, rp.y * 0.9); }
#endif
  if (glint > 0.0) col = mix(col, uGlint, glint); // sun / moon glints: lit after the grade so they sparkle at night too
#ifdef FX_GLOW
  vec4 glo = texelFetch(tGlow, ivec2(fcd), 0); if (glo.a > 0.5) col = max(col, glo.rgb);
#endif
  // ── fog banks (dithered, thicker out at sea) ──
#ifdef FX_FOG
#if FX_Q > 0
  float fn = vn(wm * 0.028 + uCloudOff * 0.7) * 0.7 + vn(wm * 0.09 - uCloudOff) * 0.3;
#else
  float fn = vn(wm * 0.032 + uCloudOff * 0.7);
#endif
  float fa = uWeather.y * (0.12 + smoothstep(0.38, 0.72, fn) * 0.62 + (water ? 0.22 : 0.0));
  if (!inside) col = mix(col, uFogCol + lamp * 0.3 + bl * 0.25, qd(clamp(fa, 0.0, 0.85), 6.0, by));
#endif
  // Light from the sky still reaches an unlit room. Actual fixtures and
  // activities contribute to the light map, including in X-ray view.
  if (inside) col = max(col, alb * vec3(0.39,0.44,0.58));
  else if(portrait||mat==S_walker)col=max(col,alb*vec3(.57,.61,.73)*uGP2.w);
#if FX_Q>0
  else if(!portrait) col=shafts(col,mask,wpx,mat,by,cq*.55,gnd);
#endif
  // ── grade ──
  float drift = uGP2.y * (1.0 - uPause);
  if(drift!=0.0){
  float l = lum(col);
  col = mix(vec3(l), col, 1.0 + drift * 0.4);
  }
  col = (col - 0.5) * (uGP.y + drift * 0.18) + 0.5;
  // ── rain in the air: slanted streaks; beads that hang and glint when time stops ──
#ifdef FX_RAIN
  float rr = inside ? 0.0 : rainAt(wpx, rain*(1.-mask.g*.57));
  if (rr > 1.5) col = mix(col, vec3(0.96, 0.99, 1.0), 0.75 + 0.25 * sin(uTime * 2.6 + wpx.x * 0.7 + wpx.y));
  else if (rr > 0.0) col = mix(col, (max(uKey, vec3(0.45, 0.5, 0.64)) * 0.6 + 0.36) * vec3(0.86, 0.92, 1.0) + lamp * 0.6, rr * mix(0.62, 0.88, uPause));
  col += uMisc.x * 0.22; // lightning
#endif
  // ── golden-hour warm lift from the sun's side, gentle vignette ──
  vec2 nd = tex / uRes - 0.5;
#ifdef FX_GOLD
  { float s = clamp(dot(nd, uSunScr.xy) * 0.9 + 0.45, 0.0, 1.0); col += vec3(1.0, 0.6, 0.28) * qd(s * s, 8.0, by) * 0.12 * uGP2.x; }
#endif
#if FX_Q > 0
  col *= 1.0 - qd(smoothstep(0.22, 0.78, length(nd * vec2(1.0, 1.15))), 8.0, by) * (0.1 + 0.08 * uGP2.x + 0.12 * uGP2.w);
#endif
#ifdef FX_DRIFT
  col += (h12(wpx + floor(uTime * 12.0) * 17.0) - 0.5) * 0.06 * drift;
#endif
  // Curved reflections on the inside wall, strongest beyond the last row of plants.
  float sideRim = 275.0; // keep the eastern tram and platforms inside the glass too
  float glass = max(abs(wm.x) + wm.y * wm.y * 0.00031 - sideRim, -wm.y + wm.x * wm.x * 0.00022 - 207.0);
  if (glass > -21.0) {
    float rim = smoothstep(-21.0, 2.0, glass);
    float light = smoothstep(0.94, 0.99, cos(glass * 0.93)) + 0.75 * smoothstep(0.1, 0.85, cos(glass * 0.44));
    col = mix(col, vec3(0.075, 0.21, 0.21), rim * 0.68);
    col += vec3(0.47, 0.81, 0.8) * rim * light * (0.36 - 0.16 * uNight);
  }
  return vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export const FLAGS = ['SEA', 'SUN', 'CLOUD', 'LIGHT', 'GLOW', 'WET', 'RAIN', 'FOG', 'GOLD', 'DRIFT'];

export function makeWorldPass(px, Q, { shadowUniforms, lightTex, bloomTex, seaTex, seaO, shared = {} }) {
  const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: new THREE.Vector4() });
  const u = {
    ...shadowUniforms, tLight: { value: lightTex }, tBloom: { value: bloomTex }, tSea: { value: seaTex }, uSeaO: seaO,
    uKey: v3(), uShade: v3(), uSky: v3(), uFogCol: v3(), uGlint: v3(), uGP: v4(), uGP2: v4(), uSunScr: v4(), uCloudOff: { value: new THREE.Vector2() }, uMisc: v4(), ...shared,
  };
  u.uDetail = {value: Q};
  const variants = new Map(); let cur = null, lastKey = null, lastMask = -1;
  const limit = Q === 0 ? 16 : 32;
  const variant = key => Q+':'+key;
  const make = (key) => {
    let p = variants.get(variant(key)); if (p) return p;
    const defs = key ? key.split('|').map((f) => `#define FX_${f} 1`).join('\n') : '';
    p = px.addPass({ name: 'fx-world', order: 10, direct: true, sameOutput: true, uniforms: u, fragment: `#define FX_Q ${Q}\n${defs}\n${FRAG}` }); p.enabled = false;
    variants.set(variant(key), p);
    if (variants.size > limit) {
      for (const [oldKey, old] of variants) {
        if (old === cur || old === warming) continue;
        variants.delete(oldKey); old.remove(); break;
      }
    }
    return p;
  };
  // perf: a variant compiled on first use stalled that frame for its compile + link (~50-150 ms on Intel/D3D11), e.g.
  // when the lamps came on at dusk or rain began. Warm likely neighbours one
  // at a time. Drop stale predictions on a weather change or camera move.
  const warmQ = []; let warming = null, timer = null, quad = null;
  const keyOf = (mask) => FLAGS.filter((f,i) => mask & (1 << i)).join('|');
  const bit = f => 1 << FLAGS.indexOf(f);
  const sunlight = bit('SUN'), cloud = bit('CLOUD');
  const candidates = ['SEA', 'GOLD', 'SUN', 'CLOUD', 'WET', 'RAIN', 'FOG', 'LIGHT', 'GLOW'].map(bit);
  function schedule(delay) {
    if (timer || warming || !warmQ.length) return;
    timer = setTimeout(warmNext, delay);
  }
  function warmNext() {
    timer = null;
    const r = px.view?.r; if (warming || !r?.compileAsync || !r.extensions?.has?.('KHR_parallel_shader_compile')) return; // (without it compileAsync blocks: no gain)
    let key; do key = warmQ.shift(); while (key !== undefined && variants.has(variant(key)));
    if (key === undefined) return;
    const p = make(key); quad = quad || new THREE.PlaneGeometry(2, 2);
    const sc = new THREE.Scene(), m = new THREE.Mesh(quad, p.mat); m.frustumCulled = false; sc.add(m);
    const prev = r.getRenderTarget(); warming = p;
    let pr; // (compiled as it is rendered: into a low-res target, so the program key matches)
    try { r.setRenderTarget(px.view.ping[0]); pr = r.compileAsync(sc, px.view.ortho); } catch (e) { pr = Promise.resolve(); } finally { r.setRenderTarget(prev); }
    pr.catch(() => {}).finally(() => { warming = null; schedule(50); });
  }
  return {
    u,
    get pass() { return cur; },
    get count() { return variants.size; },
    // enable exactly the variant for this set of flags (compiling it on first use, unless it was warmed)
    use(flags, on = true, level = Q, adaptive = false) {
      // Medium through Ultra share the same inputs. Vary the tap count
      // by uniform in Auto so a promotion never relinks a live shader.
      u.uDetail.value = level;
      const family = adaptive && level > 0 ? 3 : level;
      if(family!==Q){
        warmQ.length=0; lastMask=-1; Q=family;
      }
      let mask = 0;
      for (let i = 0; i < FLAGS.length; i++) if (flags[FLAGS[i]]) mask |= 1 << i;
      if (!(mask & sunlight)) mask &= ~cloud; // cloud shading is nested under FX_SUN
      if (mask === lastMask) { cur.enabled = on; return lastKey; }
      const key = keyOf(mask);
      const p = make(key);
      if (cur) cur.enabled = false;
      variants.delete(variant(key)); variants.set(variant(key), p); // most recently used
      cur = p; p.enabled = on; lastMask = mask; lastKey = key;
      warmQ.length = 0;
      if (px.view?.r?.extensions?.has?.('KHR_parallel_shader_compile')) {
        for (const f of candidates) {
          let next = mask ^ f;
          if (!(next & sunlight)) next &= ~cloud;
          if (next !== mask) warmQ.push(keyOf(next));
        }
        schedule(500);
      }
      return key;
    },
  };
}
