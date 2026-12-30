// STILLPOINT — bootstrap and main loop.
// Owns: renderer, scene, camera, ctx, system order, error isolation, test hooks.
// Each feature module exports `async init(ctx)` returning `{ update(dt, ctx), ...api }`.
import { villageName } from './core/village-name.js';
import { createChronicle } from './core/chronicle.js';
import * as THREE from 'three';
import { bus } from './core/events.js';
import * as layout from './core/layout.js';
import { makeRng } from './core/rng.js';
import { TimeSystem, initialTime } from './core/time.js';
import { tickClock } from './core/travel-clock.js';
import { advanceSystem } from './core/observe-time.js';
import { BrainService } from './core/brain.js';
import { InteractRegistry } from './core/interact.js';
import { initShops } from './core/shops.js';
import { installMarketHall } from './ui/market-hall.js';
import { installKeepsakes } from './ui/keepsakes.js';

import * as World from './world/index.js';
import * as Life from './life/index.js';
import * as Npc from './npc/index.js';
import * as Player from './player/index.js';
import * as UI from './ui/index.js';
import * as Story from './story/index.js';
import * as Econ from './econ/index.js';
import * as Minds from './minds/index.js';
import * as Lives from './lives/index.js';
import * as Phones from './phones/index.js';
import * as Library from './library/index.js';
import * as Activities from './activities/index.js'; // everyday things to do (after pixel: it draws into the pixel view)
import * as Generations from './generations/index.js';
import * as Wellbeing from './wellbeing/index.js';
import * as Justice from './justice/index.js';
import * as Pursuits from './pursuits/index.js';
import * as Trade from './npc/trade.js';
import * as Town from './town/index.js'; // the group chat, town projects, elections and policy (after activities: noticeboards)
import * as Pixel from './pixel/index.js'; // the 2.5D pixel-art view: owns ctx.renderFrame
import { setPlayerDescriber } from './core/describe.js';
import { makePresentation, compactGraphics } from './core/presentation.js';
import { makePerf } from './core/perf.js';
import { makeGraphics, graphicsPass } from './core/graphics.js';

const params = new URLSearchParams(location.search);
const qp = (k, d) => (params.has(k) ? params.get(k) : d);

function setLoading(text, frac) {
  const el = document.getElementById('loading-text'); if (el) el.textContent = text;
  const bar = document.getElementById('loading-bar'); if (bar && frac != null) bar.style.width = `${Math.round(frac * 100)}%`;
}

async function boot() {
  const container = document.getElementById('game');
  // Depth belongs to the offscreen village target. The canvas gets one opaque, pixel-aligned quad.
  const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance', stencil: false });
  let storage;
  try { storage = window.localStorage; } catch {}
  const graphics = makeGraphics(renderer.getContext(), navigator, storage, qp('q', null));
  const quality = graphics.quality;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'ultra' ? 2 : quality === 'high' ? 1.5 : 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 4000);
  camera.position.set(0, 30, 60);

  const time = new TimeSystem(initialTime(qp('time', '07:38'),qp('timescale', 20)));

  const ctx = {
    THREE, params, qp, bus, layout, graphics,
    get quality() { return graphics.quality; },
    get villageName() { return villageName(); },
    presentation: makePresentation(storage),
    compactGraphics: compactGraphics(quality, navigator),
    pixel: null,          // the pixel view's API (pixel/index.js)
    rng: makeRng(qp('seed', 1987)),
    time,
    brain: new BrainService({ mode: qp('brain', 'auto') }),
    interact: new InteractRegistry(),
    renderer, scene, camera,
    systems: [],          // [{name, sys}]
    renderFrame: null,    // set by the pixel view: (dt) => draws the frame
    onResize: [],         // fns(w,h)
    stats: { fps: 0, frame: 0, ms: 0 },
    debug: {},            // test hooks (teleport, drive, pixel cam, etc.)
    ready: false,
    // filled by modules:
    world: null, life: null, npcs: null, player: null, ui: null, story: null, audio: null,
    econ: null, minds: null, lives: null, phones: null, library: null, // round 4
    activities: null,
    town: null,
  };
  ctx.chronicle = createChronicle(ctx);
  window.__game = ctx;
  const perf = ctx.perf = makePerf(ctx); // ?perf=1 overlay, F9 toggles (core/perf.js, ARCHITECTURE.md "Performance")

  const errOnce = new Set();
  function report(name, e) {
    const k = `${name}:${e.message}`;
    if (!errOnce.has(k)) { errOnce.add(k); console.error(`[${name}]`, e); }
  }
  function safe(name, fn) { try { return fn(); } catch (e) { report(name, e); } }
  function update(name, sys, dt) {
    // Keep pedestrians and moving traffic on the same short step, so each
    // can see the other's movement at crossings even at the highest rate.
    const pair = ctx.time.simDt > 0.1 && ctx.life?.update && ctx.npcs?.update && !ctx.life.failed && !ctx.npcs.failed;
    if (pair && name === 'npcs') return;
    try { advanceSystem(ctx, name, sys, dt, pair && name === 'life' ? ctx.npcs : null); }
    catch (e) { report(name, e); }
  }
  function draw(dt) { try { ctx.renderFrame?.(dt); } catch (e) { report('render', e); } }

  setLoading('Waking the town…', 0.05);
  const brainReady = ctx.brain.init().catch((e) => console.warn('brain init failed', e));

  const mods = [
    ['world', World, 'Raising the village…'],
    ['life', Life, 'Starting the traffic and the gulls…'],
    ['npcs', Npc, 'Waking the townsfolk…'],
    ['player', Player, 'Finding you…'],
    ['ui', UI, 'Polishing the glass…'],
    ['story', Story, 'Remembering…'],
    ['econ', Econ, 'Stocking the shelves…'],
    ['minds', Minds, 'Remembering who knows whom…'],
    ['lives', Lives, 'Setting the alarms…'],
    ['phones', Phones, 'Charging the phones…'],
    ['library', Library, 'Dusting the shelves…'],
    ['pixelSys', Pixel, 'Painting the town…'], // last but one, so it can read everything (sets ctx.pixel)
    ['activities', Activities, 'Putting the kettle on…'], // after pixelSys: its sprite draws follow the pixel view's beginFrame
    ['trade', Trade, 'Packing bags…'],
    ['town', Town, 'Pinning up the notices…'], // after activities: posters on its noticeboards
    ['wellbeing', Wellbeing, 'Opening St Agnes…'],
    ['justice', Justice, 'Starting the patrol…'],
    ['pursuits', Pursuits, 'Checking the rota…'],
    ['generations', Generations, 'Opening the family register…'],
  ];
  for (let i = 0; i < mods.length; i++) {
    const [name, mod, msg] = mods[i];
    setLoading(msg, 0.1 + 0.85 * (i / mods.length));
    await new Promise((r) => setTimeout(r, 0));
    try {
      const sys = await mod.init(ctx);
      ctx[name] = sys; ctx.systems.push({ name, sys });
    } catch (e) {
      console.error(`[init ${name}] failed`, e);
      ctx[name] = { update() {}, failed: true }; ctx.systems.push({ name, sys: ctx[name] });
    }
  }
  safe('shops', () => initShops(ctx));
  safe('keepsakes', () => installKeepsakes(ctx));
  safe('market hall', () => installMarketHall(ctx));
  // The new census and restored roster are in place by these final listeners.
  for(const event of ['game:start','game:loaded'])ctx.bus.on(event,()=>ctx.town?.possessions?.ensure());
  setPlayerDescriber(() => ctx.player?.appearanceText); // NPCs describe what you're actually wearing
  await brainReady;
  setLoading('Ready', 1);

  window.addEventListener('resize', () => {
    graphics.interrupt(performance.now());
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const fn of ctx.onResize) safe('resize', () => fn(w, h));
  });

  // Global pause toggle is owned by the player module (key binding), but tests can use this.
  ctx.debug.setPaused = (p) => time.setPaused(p, 'debug');
  ctx.debug.setTime = (h) => { const d = Math.floor(time.worldSeconds / 86400); time.worldSeconds = d * 86400 + h * 3600; };
  if (qp('pause', '0') === '1') time.setPaused(true, 'debug');
  // A new game starts at the prologue's 07:38 with clean clocks, however long the title screen ran.
  bus.on('game:start', (p) => { if (!p?.continued) { time.worldSeconds = time.startWorld; time.extraLived = 0; time.pauseCount = 0; } });

  let last = performance.now(); let fpsAcc = 0, fpsN = 0, lastDraws = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const beforeDraw = ctx.stats.renders;
    const begin = graphics.mode === 'auto' ? performance.now() : 0;
    ctx.frameTime = now;
    const rawDt = Math.max(0, (now - last) / 1000); const dt = Math.min(0.05, rawDt); last = now;
    tickClock(ctx,dt);
    if (!perf.on) {
      for (const { name, sys } of ctx.systems) if (sys.update) update(name, sys, dt);
      draw(dt);
    } else { // timed path (core/perf.js): same order and work, each system's update and the render measured
      perf.beginFrame(now, rawDt * 1000);
      let t = performance.now();
      for (const { name, sys } of ctx.systems) if (sys.update) { update(name, sys, dt); t = perf.lap(name, t); }
      const before = ctx.stats.renders;
      perf.gpuBegin(); draw(dt); perf.gpuEnd();
      const painted = before !== ctx.stats.renders;
      perf.set('presented', painted ? 1 : 0);
      perf.set('drawCalls', painted ? ctx.stats.drawCalls : 0);
      perf.endFrame(performance.now() - t); perf.draw(now);
    }
    if (graphics.mode === 'auto') graphicsPass(ctx, now, beforeDraw, performance.now() - begin);
    ctx.stats.frame++; fpsAcc += rawDt; fpsN++;
    if (fpsAcc > 1) {
      const draws = ctx.stats.renders ?? 0;
      ctx.stats.drawHz = Math.round((draws - lastDraws) / fpsAcc); lastDraws = draws;
      ctx.stats.fps = Math.round(fpsN / fpsAcc); ctx.stats.ms = +(1000 * fpsAcc / fpsN).toFixed(1); fpsAcc = 0; fpsN = 0;
    }
    if (!ctx.ready && ctx.stats.frame > 3) { ctx.ready = true; document.getElementById('loading')?.classList.add('done'); bus.emit('game:ready', {}); }
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => { console.error('boot failed', e); setLoading(`Something went wrong: ${e.message}`, 1); });
