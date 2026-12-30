// Atmosphere layer for the pixel view: sea, time-of-day light, shadows, night light map, weather and the
// pause moment. installFx(ctx, pixelApi) is called once by pixel/index.js after the view exists; it
// returns { update(dt) }, called every frame after the pixel update. See NOTES-pixel.md "Atmosphere (fx/)".
import * as THREE from 'three';
import { bakeShore } from './shore.js';
import { makeShadows } from './shadows.js';
import { makeLights } from './lights.js';
import { makeSea } from './sea.js';
import { makeWorldPass } from './world.js';
import { makePausePass } from './pause.js';
import { gradeFor } from './grade.js';
import { makeBulbs } from './bulbs.js';
import { makeFireLight } from './firelight.js';
import { makeReflection } from './reflection.js';
import { makeCanopy } from './canopy.js';
import { makeFootfalls } from './footfalls.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function installFx(ctx, px) {
  const t0 = performance.now();
  const tier = () => ctx.graphics?.level ?? ({low:0,med:1,high:2,ultra:3}[ctx.quality] ?? 2);
  let Q = tier();
  const U = px.uniforms, view = px.view, r = ctx.renderer;
  const sdf = bakeShore(px.ground.map, ctx.layout?.SEA_Z ?? 262);
  const shared = { uSky: { value: new THREE.Vector3() }, uGlint: { value: new THREE.Vector3() }, uSunScr: { value: new THREE.Vector4() }, uFogCol: { value: new THREE.Vector3() } };
  const shadows = makeShadows(ctx, px);
  shared.uKey = {value:new THREE.Vector3()};
  shared.uTide = {value:0};
  const mirror = makeReflection(ctx,px,shared);
  const canopy = makeCanopy(ctx,px);
  const tracks = makeFootfalls(ctx,px);
  shared.tMirror = {value:mirror.rt.texture};
  shared.tCanopy = {value:canopy.rt.texture};
  const mask=px.sprites.rooms;
  Object.assign(shared,mask);
  const lights = makeLights(ctx, px, mask);
  const sea = makeSea(ctx, px, Q, { sdf, shared });
  const world = makeWorldPass(px, Q, { shadowUniforms: shadows.uniforms, lightTex: lights.rt.texture, bloomTex: lights.bloom.texture, seaTex: sea.rt.texture, seaO: sea.uSeaO, shared });
  const pause = makePausePass(px);
  let bulbs = null; try { bulbs = makeBulbs(ctx, px, lights); } catch (e) { console.warn('[fx] bulbs', e); }
  let fireLight = null; try { fireLight = makeFireLight(ctx, px, lights); } catch (e) { console.warn('[fx] firelight', e); } // pools round burning buildings (pixel/fire.js)
  if (px.defaultGrade) { px.defaultGrade.remove(); px.defaultGrade = null; }

  // shadows, light map, glow bloom and the sea cache render after the scene, into their own low-res targets
  let on = true; const flags = { shadows: true, lights: true, sea: true };
  px.layer('afterSprites', (rr) => {
    if (!on) return;
    const prev = rr.getRenderTarget();
    try {
      if (bulbs) bulbs.draw(rr); // into the scene MRT (still bound): emissive dots → glow buffer
      shadows.resize(view.RW, view.RH); lights.resize(view.RW, view.RH);
      const gs = ctx.perf?.gpuStages ? ctx.perf.gstage : null; // ?perf=gpu: per-stage GPU ms
      if (gs) gs('fx.shadows'); if (flags.shadows) shadows.render(px.sprites);
      if (gs) gs('fx.lights'); if (flags.lights) lights.render(view.rt.textures[1]);
      if (gs) gs('fx.sea'); if (flags.sea) sea.render(view.rt.textures[2]);
      if (gs) gs('fx.scattering');
      canopy.render();
      mirror.render(Q,F.SEA,F.WET);
    } finally { rr.setRenderTarget(prev); }
  });

  // the DOM pause frame's full-screen frost canvas halves the frame rate under software compositing; the
  // pixel view draws its own frost, so hide it (and the blurred inset shadows) in pixel mode only
  const css = document.createElement('style');
  css.textContent = '.sp-pause canvas{display:none!important}.sp-pf-vig{box-shadow:none!important}.sp-pf-line{box-shadow:none!important}';
  document.head.appendChild(css);
  try { pause.warm(r); } catch (e) { console.warn('[fx] warm', e); }

  // ── pause moment state (real time) ──
  let ringAge = ctx.time?.paused ? 99 : -1, restoreAge = -1, lastNow = performance.now();
  ctx.bus.on('time:pause', () => { ringAge = 0; restoreAge = -1; });
  ctx.bus.on('time:play', () => { if (ringAge >= 0) restoreAge = 0; ringAge = -1; });
  const SEA_Z = ctx.layout?.SEA_Z ?? 262;
  let cloudX = 0, cloudZ = 0, key = '';
  const sun = new THREE.Vector2(), shadowDir = new THREE.Vector2(), F = {};

  function update(dt,simDt=ctx.time?.simDt??dt) {
    Q = tier();
    const T = ctx.time, W = ctx.world, wu = world.u;
    const now = performance.now(), rdt = Math.min(0.25, (now - lastNow) / 1000); lastNow = now;
    const ws = W?.weatherState || {}, hour = T?.hour ?? 12, elev = U.uSunElev.value;
    const g = gradeFor(hour, elev, ws);
    wu.uKey.value.fromArray(g.key); wu.uShade.value.fromArray(g.shade); shared.uSky.value.fromArray(g.sky); shared.uFogCol.value.fromArray(g.fog);

    // sun / moon in the view: the real sun's north-south is mirrored so the key light always comes from
    // the upper half of the screen (as the art is painted): morning upper-right, golden hour upper-left
    const sd = U.uSunDir.value, sunUp = elev > -1.5;
    sun.set(sunUp ? sd.x : -sd.x, sunUp ? -sd.z : sd.z); if (sun.lengthSq() < 1e-6) sun.set(0, -1); sun.normalize();
    shadowDir.copy(sun).negate();
    const lightElev = sunUp ? elev : Math.max(8, -elev * 0.85);
    const len = clamp(1 / Math.tan(THREE.MathUtils.degToRad(Math.max(lightElev, 1))), 0.45, 2.4);
    const oc = clamp(ws.overcast || 0);
    const moonK = sunUp || Q === 0 ? 0 : g.night * clamp(1 - oc * 1.6) * 0.3; // faint moon shadows (not on low)
    const shadowK = sunUp ? g.shadowK : moonK;
    shadows.set(shadowDir, len, shadowK > 0.01);
    const RW = view.RW;
    const sunPath = sunUp ? clamp(1 - elev / 26) * clamp((elev + 2) / 3) * (1 - oc) : 0;
    const moonPath = g.night * clamp(1 - oc * 1.4) * 0.75;
    shared.uSunScr.value.set(sun.x, sun.y, RW * (0.5 + sun.x * 0.36), Math.max(sunPath, moonPath));
    if (moonPath > sunPath) shared.uGlint.value.set(0.72, 0.8, 0.96);
    else shared.uGlint.value.set(1.0, 0.98 - g.golden * 0.14, 0.9 - g.golden * 0.4);
    shared.uGlint.value.multiplyScalar((Math.max(sunPath, moonPath) > 0.05 ? 1 : 1 - 0.7 * g.night) * (1 - 0.55 * oc)); // no sparkle under cloud
    const drift = 1 - Math.exp(-(T?.driftYears || 0) / 4);
    wu.uGP.value.set(g.sat, g.con, shadowK, g.cloudK);
    wu.uGP2.value.set(g.golden, drift, SEA_Z, g.night);
    const wind = ws.wind ?? 0.25;
    cloudX += simDt * (0.012 + wind * 0.05); cloudZ += simDt * (0.004 + wind * 0.015);
    wu.uCloudOff.value.set(cloudX, cloudZ);
    const dawn = hour<12 ? clamp(1-Math.abs(elev-7)/21)*(1-oc) : 0;
    const sunK = clamp((elev+1)/7)*(1-oc)*(1-.6*clamp(ws.fog||0));
    canopy.update(Q,shadowDir,len,sunK,U.uWet.value);
    tracks.update(Q);
    wu.uMisc.value.set(ws.flash || 0, dawn, sunK, canopy.active ? 1 : 0);
    shared.uTide.value = Math.sin((T.worldSeconds ?? 0)*(Math.PI*2/(12.42*3600)));
    sea.uHaze.value = 0.3 * (1 - g.night * 0.5) * (1 - oc * 0.4);
    sea.update();
    lights.update(view, U.uLamps.value, Math.max(U.uLamps.value, clamp((ws.fog || 0) * 1.2 - 0.3)), (sea.visible && flags.sea) || U.uWet.value > 0.02, sunK);

    // which features are live → world pass variant
    F.SEA = sea.visible && flags.sea; F.SUN = shadowK > 0.01; F.CLOUD = g.cloudK > 0.01; F.LIGHT = lights.lit; F.GLOW = lights.glowOn;
    F.WET = U.uWet.value > 0.02; F.RAIN = (ws.rain || 0) > 0.02; F.FOG = (ws.fog || 0) > (Q === 0 && (ws.rain || 0) > 0.02 ? 0.4 : 0.02); F.GOLD = g.golden > 0.02; F.DRIFT = drift > 0.02;
    key = world.use(F, on, Q, ctx.graphics?.mode === 'auto');

    // ── the pause: ring out, drain, frost; restore front + rush on play ──
    const RH = view.RH, pp = U.uPlayerPx.value, pc = pause.u.uRingC.value.set(clamp(pp.x, 8, RW - 8), clamp(pp.y - 11, 8, RH - 8));
    const maxD = Math.max(Math.hypot(pc.x, pc.y), Math.hypot(RW - pc.x, pc.y), Math.hypot(pc.x, RH - pc.y), Math.hypot(RW - pc.x, RH - pc.y)) + 10;
    let R = 0, RA = 0, R2 = -1, rush = 0, front = -1, amount = U.uPause.value, frost = 0, pk = '';
    if (ringAge >= 0) {
      ringAge += rdt; const k = Math.min(1, ringAge / 1.1);
      R = (1 - Math.pow(1 - k, 1.8)) * maxD; RA = k < 1 ? Math.pow(1 - k, 1.1) : 0;
      front = k >= 1 ? 1e5 : R; frost = clamp((ringAge - 0.1) / 1.5); frost = frost * frost * (3 - 2 * frost);
      pk = RA > 0 ? 'RING|FROST' : 'FROST';
      if (!T?.paused && U.uPause.value < 0.01) ringAge = -1;
    } else if (restoreAge >= 0) {
      restoreAge += rdt; const k = Math.min(1, restoreAge / 0.45);
      R2 = (1 - Math.pow(1 - k, 2)) * maxD; front = 1e5; amount = 1; frost = U.uPause.value;
      rush = restoreAge < 0.6 ? Math.sin(Math.PI * restoreAge / 0.6) : 0; pk = 'FROST|RESTORE';
      if (restoreAge > 0.6) restoreAge = -1;
    } else if (U.uPause.value > 0.002) { front = 1e5; frost = U.uPause.value; pk = 'FROST'; }
    pause.u.uRing.value.set(R, RA, R2, rush); pause.u.uDrainF.value.set(front, amount, 13, frost);
    pause.use(pk, on && pk !== '');
  }

  ctx.debug.fx = {
    lighting: () => ({...lights.stats,shadow:shadowDir.toArray()}),
    world, pause, shadows, lights, sea, sdf, flags,
    detail: () => ({level:Q, trees:canopy.count, mirror:[mirror.rt.width, mirror.rt.height], tide:shared.uTide.value,...tracks.stats}),
    state: () => ({ key, variants: world.count, ringAge, restoreAge, pause: U.uPause.value, lamps: U.uLamps.value, glowK: U.uGlowK.value, wet: U.uWet.value, elev: U.uSunElev.value, shadowK: world.u.uGP.value.z, passes: px.view.passes.filter((p) => p.enabled).map((p) => p.name) }),
    // ms per run of the enabled pass with this name at the current low-res size (headless perf work)
    bench(name = 'fx-world', n = 10) {
      const p = px.view.passes.find((q) => q.name === name && q.enabled); if (!p) return 'no pass';
      const u = p.mat.uniforms, rt0 = view.rt; u.tInput.value = rt0.textures[0]; u.tColor.value = rt0.textures[0]; u.tGlow.value = rt0.textures[1]; u.tData.value = rt0.textures[2];
      const gl = r.getContext(), px1 = new Uint8Array(4), dst = view.ping[0];
      view._quad(p.mat, dst); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
      const a = performance.now(); for (let i = 0; i < n; i++) view._quad(p.mat, dst); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
      r.setRenderTarget(null); return +((performance.now() - a) / n).toFixed(2);
    },
    toggle(v = !on) { on = !!v; world.use(F, on, Q, ctx.graphics?.mode === 'auto'); if (!on) pause.use('', false); return on; },
  };
  console.log(`[fx] atmosphere ready in ${Math.round(performance.now() - t0)} ms (shore field ${sdf.ms} ms, q${Q})`);
  return { update, fireLight, canopy };
}
