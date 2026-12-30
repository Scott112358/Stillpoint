// PIXEL — the 2.5D top-down pixel-art view of Merrowby: the only renderer (it owns ctx.renderFrame).
// Reads the state the logic owns and draws it: ground tilemap + markings, raised ground, sprites for
// buildings, trees, props, people, vehicles and animals, with a Smallville-style cutaway. Owns
// ctx.renderFrame in pixel mode and keeps ctx.camera consistent with what is on screen.
// See NOTES-pixel.md ("Engine API") for the contract other agents build on.
import * as THREE from 'three';
import { showLeaf } from './giant-leaf.js';
import { PixelView } from './view.js';
import { softwareFrames } from '../core/presentation.js';
import { SpriteSystem } from './sprites.js';
import { makeGround, elev } from './ground.js';
import { collectBuildings, makeStatics, dropCovered } from './statics.js';
import { makeStreetProps } from './streetprops.js';
import { makeScenery } from './scenery.js';
import { makeDevelopments } from './developments.js';
import { drawForestWork } from './forest-work.js';
import { operatorGate } from './art/operator-gate.js';
import { makeWoodland } from './woodland.js';
import { makeActors } from './actors.js';
import { makeControls } from './controls.js';
import { makeSkin } from './artlink.js';
import { installFx } from './fx/index.js';
import { BUBBLE_CSS, fillBubble } from './art/bubbles.js';
import { createPixelPreview } from './creatorpreview.js';
import { makePromenade } from './promenade.js';
import { PPM, VSCALE } from './art/palette.js';
import { auditOverhang } from './audit.js';
import { makeEntrances } from './entrances.js';
import { makeFire } from './fire.js';
import { StreetLife } from './street-life.js';

export async function init(ctx) {
  const t0 = performance.now(); const r = ctx.renderer;
  const view = new PixelView(ctx);
  view.setZoom(+ctx.qp('zoom', 0) || view.defaultZoom());
  const sprites = new SpriteSystem(view);
  const skin = makeSkin(ctx, sprites);
  const tl = performance.now(); const landmarks = skin.landmarks(); const lmMs = Math.round(performance.now() - tl);
  const buildings = dropCovered(collectBuildings(ctx), landmarks); // landmark art wins where it covers a collider building
  const tg = performance.now();
  const tiles = skin.tiles(); const tilesMs = Math.round(performance.now() - tg);
  const ground = makeGround(ctx, view, buildings, tiles);
  const tgDone = performance.now() - tilesMs;
  const T = { landmarks: lmMs }, lap = (k, t) => { T[k] = Math.round(performance.now() - t); };
  let tq = performance.now(); const statics = makeStatics(ctx, sprites, buildings, skin, landmarks); lap('statics', tq);
  tq = performance.now(); const street = makeStreetProps(ctx, sprites, skin); lap('street', tq);
  const scenery = makeScenery(ctx, sprites);
  const developments = makeDevelopments(ctx, sprites, statics, skin);
  const woodland = makeWoodland(ctx, sprites, skin);
  const entrances = makeEntrances(ctx, sprites, skin, statics); // door kit + proximity hint (entrances.js)
  const prom = makePromenade(ctx, sprites, street.lazy); // cosmetic seafront paving (ground layer)
  const actors = makeActors(ctx, sprites, skin);
  const fire = makeFire(ctx, sprites, statics, skin); // burning buildings: flames, smoke, hose water, soot (fire.js)
  const U = view.U;
  const groundScene = new THREE.Scene(); groundScene.add(ground.flat);
  const decalScene = new THREE.Scene(); if (ground.decals) decalScene.add(ground.decals);
  const raisedScene = new THREE.Scene(); if (ground.raised) raisedScene.add(ground.raised);
  for (const s of [groundScene, decalScene, raisedScene]) s.matrixWorldAutoUpdate = false;

  // Both plans are flat. Subtract the actual floor under the feet, including
  // the continuous stair rise, so the camera and actor never jump a storey.
  const floorLift = (x, y, z) => {
    const H=ctx.world?.home?.house;
    if (!H || y<=H.K || ctx.world.playerIndoors!=='home') return 0;
    const ground=H.ground(x,z,y);
    return ground==null ? 0 : ground-H.K;
  };
  const api = {
    PPM, VSCALE, floorLift, view, sprites, ground, statics, entrances, street, scenery, actors, fire, buildings, landmarks, skin, uniforms: U,
    get zoom() { return view.zoom; },
    setZoom(z) { view.setZoom(z); view.setCenter(view.cam.x, view.cam.z); return view.zoom; },
    get targets() { return { scene: view.rt }; },
    get xray() { return statics.xray; }, set xray(v) { statics.xray = v; },
    project: (x, y, z, out) => view.project(x, elev(y - floorLift(x, y, z)), z, out),
    // drop-in for `v.project(camera)` sites: writes NDC into v (x,y in -1..1, z = 0 when on screen)
    projectV(v) { const W = innerWidth, H = innerHeight; const o = view.project(v.x, elev(v.y - floorLift(v.x, v.y, v.z)), v.z); v.set(o.x / W * 2 - 1, 1 - o.y / H * 2, o.visible ? 0 : 2); return v; },
    worldToTexel: (x, y, z) => view.worldToTexel(x, elev(y), z),
    unproject: (sx, sy) => view.unproject(sx, sy),
    addPass: (o) => view.addPass(o),
    layer: (name, fn) => view.layer(name, fn),
    // A material for your own world-space meshes (metres, y = elevation) drawn in a layer() callback: it
    // projects exactly like the ground/sprites and writes the 3 MRT outputs. `fragment` must define
    // void shade(vec3 world, inout vec4 color, inout vec4 glow, inout vec4 data). Every ctx.pixel.uniforms entry is bound.
    makeWorldMaterial(o = {}) {
      const decl = Object.keys(U).filter((k) => !['uCamPx', 'uRes', 'uPPM', 'uZR'].includes(k)).map((k) => { const v = U[k].value; const t = typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector3 ? 'vec3' : v.isVector4 ? 'vec4' : null; return t ? `uniform ${t} ${k};` : ''; }).join('\n');
      return new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, uniforms: { ...U, ...(o.uniforms || {}) }, transparent: false, depthTest: o.depthTest ?? true, depthWrite: o.depthWrite ?? true, side: THREE.DoubleSide,
        vertexShader: `uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uVScale; uniform vec2 uZR; out vec3 vWorld;
void main() { vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; vWorld = p; vec2 t = vec2(p.x * uPPM, p.z * uPPM - p.y * uPPM * uVScale) - uCamPx;
  float zk = clamp((p.z - uZR.x) / (uZR.y - uZR.x), 0.0, 1.0); gl_Position = vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.999 - 1.998 * zk, 1.0); }`,
        fragmentShader: `precision highp float; in vec3 vWorld; ${decl.replace('uniform float uVScale;', '')}
layout(location = 0) out highp vec4 oColor; layout(location = 1) out highp vec4 oGlow; layout(location = 2) out highp vec4 oData;
${o.fragment || 'void shade(vec3 w, inout vec4 c, inout vec4 g, inout vec4 d) { c = vec4(1.0, 0.0, 1.0, 1.0); }'}
void main() { vec4 c = vec4(0.0), g = vec4(0.0), d = vec4(0.0); shade(vWorld, c, g, d); if (c.a < 0.5) discard; oColor = vec4(c.rgb, 1.0); oGlow = g; oData = d; }`,
      });
    },
    drawMesh(mesh) { const s = api._meshScene || (api._meshScene = new THREE.Scene()); s.children.length = 0; mesh.frustumCulled = false; s.add(mesh); r.render(s, view.ortho); s.remove(mesh); },
    stats: () => ({ ...sprites.stats(), pool: skin.pool ? { ...skin.pool.stat, pending: skin.pool.pending, readyMB: skin.pool.readyMB } : null, poolDebug: () => skin.pool?.debug(), ...actors.stat, stream: statics.stats(), scenery: scenery.stat, street: street.count(), buildings: statics.recs.length, trees: statics.nTrees, props: statics.props.length, zoom: view.zoom, lowRes: [view.RW, view.RH], groundMs: ground.map.ms, initMs: api.initMs, fps: ctx.stats.drawHz ?? 0, ticks: ctx.stats.fps, calls: ctx.stats.drawCalls }),
  };
  // speech/thought bubbles: npc/bubbles.js picks this skin up in pixel mode (class names unchanged)
  if (skin.useArt) api.bubbleSkin = { css: BUBBLE_CSS, fill: fillBubble };
  // character creator preview (ui/creator.js uses it instead of the 3D model in pixel mode)
  if (skin.useArt) api.creatorPreview = (host, look) => createPixelPreview(ctx, host, look);
  ctx.pixel = api;
  api.streetLife = new StreetLife(ctx);
  const controls = makeControls(ctx, view, api);
  api.controls = controls;

  // ctx.camera stays meaningful (frustum / distance checks / legacy projections) in pixel mode
  ctx.camera.updateProjectionMatrix = () => view.applyProjection();
  let repaint = true, drawDue = true, pendingTime = 0, pendingSim = 0, lastZoom = view.zoom;
  ctx.onResize.push(() => { repaint = true; view.resize(); view.setCenter(view.cam.x, view.cam.z); });

  // Software rasterisers share the CPU with the simulation. Keep only one draw in flight.
  const gl = r.getContext(); let swift = false;
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); swift = /swiftshader|llvmpipe|software/i.test(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''); } catch {}
  const software = swift ? softwareFrames(gl) : null;
  let renders = 0;
  const run = (L, info) => { for (const fn of L) { try { fn(r, info); } catch (e) { console.warn('[pixel] layer', e); } } };
  function drawScene() {
    const info = { view, camPx: U.uCamPx.value, res: U.uRes.value }, gs = ctx.perf.gpuStages ? ctx.perf.gstage : null; // ?perf=gpu
    if (gs) gs('ground');
    if (ground.cache) ground.cache.draw(groundScene); else r.render(groundScene, view.ortho); // groundcache.js
    if (!ground.decals?.userData.inCache) r.render(decalScene, view.ortho); // (baked into the ground cache when it is on)
    if (gs) gs('afterGround');
    run(view.layers.afterGround, info);
    if (gs) gs('raised');
    r.render(raisedScene, view.ortho);
    r.render(sprites.groundScene, view.ortho); // flat art: pier deck, platforms, sea wall, interior floors
    if (gs) gs('sprites');
    sprites.render(r, view.ortho);             // statics, silhouettes of hidden people, dynamics
    if (gs) gs('afterSprites');
    run(view.layers.afterSprites, info);
  }
  view.opaqueFirst = true; // drawScene starts with the flat ground: every texel of colour, glow and data written (view.render)
  ctx.renderFrame = () => {
    if(ctx.ready && ctx.drawTerrarium && (ctx.ui?.titleOpen || ctx.ui?.hasModal?.('bottle'))){
      if(software?.busy())return;
      const frame=ctx.drawTerrarium(swift);
      if(frame){ctx.stats.renders=++renders;ctx.stats.drawCalls=r.info.render.calls;software?.submitted()}
      return;
    }
    // The opaque bottle fills the window. Keep the first frame for GPU warm-up.
    if (!drawDue) return;
    const t1 = performance.now();
    const ac = r.autoClear; r.autoClear = false; r.info.reset();
    const pf = ctx.perf?.on ? ctx.perf : null; // perf: px.sync = instance + atlas uploads, px.draw = scene + passes + blit
    const street=target=>{sprites.sync();if(pf)pf.lap('px.sync', t1);view.render(drawScene,target)};
    try {
      if(ctx.voyage?.active){if(!ctx.voyage.render(swift,street))return}
      else street();
    } finally { r.autoClear = ac; r.setRenderTarget(null); }
    ctx.stats.renders = ++renders; ctx.stats.drawCalls = r.info.render.calls; ctx.stats.triangles = r.info.render.triangles;
    software?.submitted();
  };
  r.info.autoReset = false;

  // Minimal default grade so night and the pause read in phase 1. The atmosphere agent replaces it:
  // `ctx.pixel.defaultGrade.remove()` (or set `.enabled = false`) once fx/ installs its own lighting.
  api.defaultGrade = view.addPass({
    name: 'default-grade', order: 0, direct: true,
    fragment: /* glsl */`
vec4 pass(vec2 uv) {
  vec3 c = texture(tInput, uv).rgb; vec4 g = texture(tGlow, uv);
  vec3 night = c * mix(vec3(1.0), vec3(0.32, 0.36, 0.55), uNight);
  vec3 col = night + g.rgb * g.a * uNight * 0.9;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(l) * vec3(0.86, 0.93, 1.08), uPause * 0.75);
  return vec4(col, 1.0);
}`,
  });

  // fx/ (atmosphere) hooks in here. It owns lighting, sea, shadows, weather and pause FX.
  // (?fx=0 skips it: engine-only debugging with the default grade)
  if (ctx.qp('fx', '1') !== '0') try { api.fx = installFx(ctx, api); } catch (e) { console.error('[pixel] fx install failed', e); }

  function update(dt) {
    const T = ctx.time, W = ctx.world;
    U.uTime.value += dt; U.uSimTime.value += T.simDt; U.uHour.value = T.hour; U.uDaylight.value = T.daylight ?? 1;
    U.uPause.value = W?.pauseFx ?? (T.paused ? 1 : 0);
    if (W?.sunDir) U.uSunDir.value.copy(W.sunDir); if (W?.sunElevation != null) U.uSunElev.value = W.sunElevation;
    const wu = W?.uniforms; if (wu) { U.uNight.value = wu.uNight?.value ?? 0; U.uLamps.value = wu.uLamps?.value ?? 0; U.uWet.value = wu.uWet?.value ?? 0; }
    const ws = W?.weatherState; if (ws) U.uWeather.value.set(ws.rain || 0, ws.fog || 0, ws.overcast || 0, ws.wind || 0);
    U.uGlowK.value = Math.max(U.uLamps.value, U.uNight.value);
    const pf = ctx.perf?.on ? ctx.perf : null; let t = pf ? performance.now() : 0; // perf: px.* sub-steps
    const covered = ctx.ready && (ctx.ui?.titleOpen || ctx.ui?.hasModal?.('bottle'));
    ctx.voyage?.update(dt,swift);
    // Decide before building the sprite lists. A pending software frame
    // cannot consume them. The simulation, rooms and input still tick.
    drawDue = !covered && !software?.busy() && ctx.presentation.due(ctx.frameTime ?? performance.now(), T.hold, repaint || lastZoom !== view.zoom || !ctx.ready || ctx.voyage?.refreshing);
    repaint = covered; lastZoom = view.zoom;
    // Movement, interactions and camera controls always run. Only reuse room
    // poses when the clock is held and no new background is being painted.
    const reuse = !drawDue && T.hold && T.simDt === 0;
    if (!reuse) ctx.rooms.update();
    controls.update(dt);
    ctx.observer?.mark();
    controls.inspect?.();
    showLeaf(ctx.glass,sprites);
    const P = ctx.rooms.position(ctx.observer?.target) || ctx.observer?.target?.position || ctx.player?.position; if (P) { const t = view.worldToTexel(P.x, elev(P.y), P.z); U.uPlayerPx.value.set(t.x, t.y); }
    sprites.beginFrame(); if (pf) t = pf.lap('px.controls', t);
    skin.pool?.pump(2); if (pf) { t = pf.lap('px.pool', t); pf.set('poolPending', skin.pool?.pending || 0); } // worker paints in, finished sheets packed (paintpool.js)
    // Avoid queuing texture uploads indefinitely behind the opaque title.
    // Always clear the dynamic list above for submissions from later systems.
    if (covered || ctx.voyage?.detached) { pendingTime = pendingSim = 0; return; }
    if (!drawDue) { pendingTime += dt; pendingSim += T.simDt; return; }
    dt += pendingTime; pendingTime = 0;
    const simStep=T.simDt+pendingSim;pendingSim=0;
    developments.update(dt, view);
    statics.update(dt, view, simStep); if (pf) t = pf.lap('px.statics', t);
    entrances.update(dt, view); if (pf) t = pf.lap('px.entrances', t);
    street.update(dt, view, simStep); if (pf) t = pf.lap('px.street', t);
    scenery.update(dt, view, statics.recs); if (pf) t = pf.lap('px.scenery', t);
    api.streetLife.update(view);
    woodland(view);
    drawForestWork(ctx, sprites, view);
    operatorGate(ctx);
    actors.update(dt, view); if (pf) t = pf.lap('px.actors', t);
    fire.update(dt, view, simStep); if (pf) t = pf.lap('px.fire', t);
    try { api.fx?.update?.(dt,simStep); } catch (e) { console.error('[pixel] fx update', e); api.fx = null; }
    if (pf) { pf.lap('px.fx', t); const st = sprites.counts(); pf.set('spritesStatic', st.static); pf.set('spritesDyn', st.dynamic); }
  }
  api.update = update;

  ctx.debug.pixel = {
    cam(x, z, zoom) { if (zoom) api.setZoom(zoom); controls.pinTo(x, z); return { x, z, zoom: view.zoom }; },
    follow() { controls.pinTo(null); return 'following'; },
    zoom(n) { return api.setZoom(n); },
    xray(on = true) { api.xray = on; return api.xray; },
    stats: () => api.stats(),
    renders: () => renders,
    mat: (x, z) => ground.matName(x, z),
    building: (x, z) => statics.at(x, z),
    overhang: (o) => auditOverhang(api, o),
    fires: () => fire.list(), // burning buildings the view draws (fire.js)
    entrances: () => entrances.audit(), // logic door vs drawn door per enterable (entrances.js) // building/landmark sprites reaching north of their footprint (audit.js)
  };
  // prewarm: compile every material and upload the first atlas pages now, not on the first visible frame
  tq = performance.now(); try { update(0); ctx.renderFrame(); } catch (e) { console.warn('[pixel] prewarm', e); } lap('prewarm', tq);
  api.initTimes = T;
  api.initMs = Math.round(performance.now() - t0);
  console.log(`[pixel] ready in ${api.initMs} ms (ground ${Math.round(tgDone - tg)} ms, map ${ground.map.ms} ms, tiles ${tilesMs} ms ${ground.atlas?.source}, landmarks ${lmMs} ms): ${buildings.length} buildings, ${statics.nTrees} trees, ${statics.props.length} props, atlas ${JSON.stringify(sprites.atlas.stats())}`);
  return api;
}
