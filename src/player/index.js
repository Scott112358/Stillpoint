// STILLPOINT — player module: character state, controls, camera rig (cinematics), interaction, needs, carrying.
import { strideLength } from '../core/gait.js';
import * as THREE from 'three';
import { beginRun, endRun } from '../core/travel-clock.js';
import { createSettings } from './settings.js';
import { buildCharacter } from './character.js';
import { installAppearance } from './appearance.js';
import { CameraRig } from './camera.js';
import { createInput, TOUCH_CSS } from './input.js';
import { createInventory, createNeeds } from './needs.js';
import { scanBenches } from './benches.js';
import { collectSeats, seatTaker, standSpot, seatedActions, loadedSeat, canReachSeat } from './seats.js'; // every seat (furniture registry), NPC occupancy, stand-up point
import { createDriving } from './driving.js';
import { createFocusRing } from './focusring.js';
import { addDeskTalk } from './desk-talk.js';
import { separate, beside } from './clearance.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function init(ctx) {
  const { scene, layout: L, bus, time } = ctx;
  ctx.settings = ctx.settings || createSettings();
  const style = document.createElement('style'); style.id = 'sp-player-css'; style.textContent = TOUCH_CSS; document.head.appendChild(style);

  const rigChar = buildCharacter();
  const root = rigChar.root; scene.add(root);
  const start = L.PROLOGUE.playerStart;
  const P = root.position;
  P.set(start.x, ctx.world?.groundHeight?.(start.x, start.z) ?? L.KERB_H, start.z);

  const locks = new Set();
  const forward = new THREE.Vector3(0, 0, -1);
  const promptAnchor = new THREE.Vector3();
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();

  const player = {
    object3D: root, position: P, forward, rotY: start.facing ?? 0, state: 'idle',
    vx: 0, vz: 0, vy: 0, grounded: true, moving: false, speed: 0,
    carrying: null, sitting: null, moveInput: { lateral: 0 },
    acts: [], promptTarget: null, resting: false,
    settings: ctx.settings,
  };
  root.rotation.y = player.rotY;
  forward.set(Math.sin(player.rotY), 0, Math.cos(player.rotY));

  const rig = new CameraRig(ctx, player);
  rig.yaw = rig.yawS = player.rotY + Math.PI;
  const input = createInput(ctx, player);
  player.releaseInput=()=>{
    const held=input.axes();
    input.clear();
    // Plant the walker's feet as the camera detaches. Do not cancel a
    // jump, fall, knock-down, or a car already coasting along the road.
    if((held.x||held.y)&&player.grounded&&!player.driving&&!player.riding&&!ctx.pursuits?.cycling
       &&(player.state==='walk'||player.state==='run')&&held.x*player.vx-held.y*player.vz>0)
      player.vx=player.vz=0;
  };
  const needs = createNeeds(ctx, player);
  player.stats = needs.stats;
  player.inventory = createInventory(ctx, player);
  for (const id of ['keys', 'phone', 'sandwich']) player.inventory.add(id);

  const ground = (x, z, y = P.y) => ctx.world?.groundHeight?.(x, z, y) ?? (L.isOnRoad(x, z) ? 0 : L.KERB_H); // y: feet height, for the multi-storey home (HOME)

  // ── control locks ────────────────────────────────────────────────────────
  player.lockControls = (t = 'api') => { locks.add(t); };
  player.unlockControls = (t = 'api') => { locks.delete(t); };
  player.setControlEnabled = (b) => (b ? locks.delete('api') : locks.add('api'));
  Object.defineProperty(player, 'controlsEnabled', { get: () => locks.size === 0 && !ctx.ui?.modalOpen && !ctx.voyage?.active && player.state !== 'down' && !player.resting });
  Object.defineProperty(player, 'cameraMode', { get: () => (rig.mode === 'title' ? 'cinematic' : rig.mode), set: (v) => { rig.mode = v; } });
  Object.defineProperty(player, 'camera', { get: () => rig });

  // ── pause ────────────────────────────────────────────────────────────────
  player.togglePause = () => {
    if (player.state === 'down' || player.resting || ctx.story?.pauseDenied?.()) return; // not mid-rest, mid-stillness, mid-ending, or while the prologue holds her in the road
    time.toggle('player');
  };

  // ── teleport / facing ───────────────────────────────────────────────────
  player.teleport = (x, z, rotY) => {
    // Clear the old seat without stepping back to it or changing the destination floor.
    player.sitting = null;
    P.set(x, ground(x, z), z); player.vx = player.vz = player.vy = 0; player.grounded = true;
    if (rotY != null) { player.rotY = rotY; rig.snapBehind(rotY); }
    root.rotation.y = player.rotY; rig.focusInit = false;
    // A rescue, lift or cutscene can move a player between prompt scans.
    promptTimer = 0; player.promptTarget = null; player.acts = [];
    ctx.world?.syncPlayerRoom?.();
    bus.emit('player:teleport', { x, z });
  };
  player.lookAt = (target) => {
    const p = target?.position || target; if (!p) return;
    const dx = p.x - P.x, dz = p.z - P.z; if (Math.hypot(dx, dz) < 0.01) return;
    player._lookGoal = Math.atan2(dx, dz); rig.yaw = Math.atan2(-dx, -dz);
  };
  player.cinematic = (shots, opts) => rig.cinematic(shots, opts);
  player.skipCinematic = () => rig.skipCinematic();
  player.titleMode = (on) => { if (on) locks.add('title'); else locks.delete('title'); rig.titleMode(on); };
  player.shake = (amount = 0.3, secs = 0.4) => rig.addShake(amount, secs);

  // ── money, food, rest ────────────────────────────────────────────────────
  player.addMoney = (n) => { needs.stats.money = Math.max(0, +(needs.stats.money + n).toFixed(2)); bus.emit('player:money', { delta: n, money: needs.stats.money }); };
  player.spend = (n) => { if (needs.stats.money < n) return false; player.addMoney(-n); return true; };
  player.eat = (id) => {
    const it = player.inventory.get(id); if (!it) return false;
    const s = needs.stats;
    s.hunger = clamp(s.hunger + (it.food || 0), 0, 100); s.energy = clamp(s.energy + (it.energy || 0), 0, 100); s.mood = clamp(s.mood + (it.mood || 0), 0, 100);
    player.inventory.remove(id, 1);
    ctx.audio?.play('eat'); ctx.ui?.toast?.(`You eat the ${it.name.toLowerCase()}.`, { kind: 'good', icon: it.icon, secs: 2.8 });
    bus.emit('player:eat', { item: it });
    return true;
  };
  player.rest = async (hours = 1, opts = {}) => {
    if (player.resting || player.riding || player.driving || player.state === 'down' || ctx.observer?.active || !(hours > 0 && Number.isFinite(hours))) return false;
    ctx.ui?.stopWait?.('busy');
    player.resting = true; needs.setResting(true); player.lockControls('rest');
    if (player.sitting) player.stand(true);
    const paused = time.paused, sleep = !!opts.sleep;
    let run, completed=false;
    ctx.ui?.pushModal?.('rest', true);
    player.sleeping = sleep;
    try {
      if (ctx.ui?.fade && !opts.noFade) await ctx.ui.fade(true, 0.9); // noFade: activities/ shows the night instead
      if (paused) {
        time.holdBy('rest', true);
        try { time.liveWhilePaused(hours * 3600); await wait(1400); }
        finally { time.holdBy('rest', false); }
      } else {
        run=beginRun(ctx,'rest',time.worldSeconds+hours*3600,clamp(hours*.7,1.4,6));
        if(!run){ hours=0;return false; }
        run.wakeable=!opts.forced;
        while(time.travelRun===run && !run.interrupted && time.worldSeconds<run.target-1e-6 && !time.paused)await wait(60);
        if(time.worldSeconds<run.target-1e-6)hours=Math.max(0,(time.worldSeconds-run.start)/3600);
        endRun(ctx,run);
      }
      completed = paused || time.worldSeconds >= run.target-1e-6;
      const s = needs.stats;
      s.energy = clamp(s.energy + hours * (sleep ? 13 : 7), 0, 100); s.hunger = clamp(s.hunger - hours * (sleep ? 3.2 : 1.6), 0, 100);
      s.mood = clamp(s.mood + hours * (sleep ? 3 : 2), 0, 100);
      if (!completed) ctx.ui?.toast?.(sleep ? 'You wake early.' : 'You get up early.', { kind: 'info' });
      else if (opts.message !== false) ctx.ui?.toast?.(sleep ? (paused ? 'You sleep inside the stopped world. It does not feel like sleeping. It feels like hiding.' : 'You wake rested, a little blurred at the edges.') : 'You rest a while.', { kind: paused && sleep ? 'warn' : 'good', secs: 4.5 });
    } finally {
      endRun(ctx,run);
      if (ctx.ui?.fade && !opts.noFade) await ctx.ui.fade(false, 1.0);
      needs.setResting(false); player.resting = false; player.sleeping = false; player.unlockControls('rest');
      ctx.ui?.popModal?.('rest');
      if (hours>0) bus.emit('player:rested', { hours, sleep, paused, completed });
    }
    return completed;
  };
  player.liveJump = (sec, o) => needs.jump(sec, !!o?.sleep); // lived time in one jump (story/stillness.js)
  player.collapse = async () => {
    ctx.ui?.toast?.('Your legs make the decision for you.', { kind: 'warn', secs: 3.5 });
    await player.rest(3, { sleep: true, message: false, forced:true });
    ctx.ui?.toast?.('You come to on the pavement, hours older and slightly embarrassed.', { kind: 'info', secs: 4 });
  };

  // ── sitting ──────────────────────────────────────────────────────────────
  let benches = []; let benchesScanned = false; let benchUnreg = [];
  function registerBenches(list) {
    for (const u of benchUnreg) u(); benchUnreg = [];
    list = collectSeats(ctx, list); player.seats = list; // benches + every chair, stool, sofa, pew... (seats.js)
    list.forEach((b, i) => {
      const out = b.kind === 'parkbench' || b.kind === 'bench' && !ctx.furniture, stop = b.kind === 'busstop'; // a bus-stop seat must out-rank the stop's own timetable (priority 1), but only up close
      benchUnreg.push(ctx.interact.register({
        id: `player_bench_${i}`, kind: 'seat', radius: out ? 1.9 : stop ? 1.0 : b.kind === 'armchair' ? 1.35 : 1.15, height: 1.0,
        get priority() { const k = b.kind === 'armchair' ? 1.2 : 0.8; return stop || (!out && Math.abs(P.x - b.x) < k && Math.abs(P.z - b.z) < k) ? 2 : -1; }, // right beside a seat it beats the room's own items (home ones are priority 2, a bus stop's timetable 1)
        getPosition: (o) => o.set(b.x, b.y ?? ground(b.x, b.z), b.z),
        actions: () => (player.sitting || player.carrying || !canReachSeat(ctx,b) || seatTaker(ctx, b) ? [] : [{ key: 'E', label: 'Sit', run: () => player.sit(b) }]),
      }));
    });
  }
  player.sit = (b) => {
    if (player.sitting || player.state === 'down' || player.carrying || seatTaker(ctx, b)) return;
    player.sitting = b; player.vx = player.vz = 0;
    // seat position: slightly behind bench centre along its facing, so we sit on the seat
    const fx = Math.sin(b.rotY), fz = Math.cos(b.rotY);
    player._sitFrom = P.clone();
    P.set(b.x - fx * 0.02, ground(b.x, b.z) + 0.02 + Math.max(0, (b.seatH ?? 0.45) - 0.45), b.z - fz * 0.02); // a bar stool sits higher
    player.rotY = b.rotY; ctx.audio?.play('sit');
  };
  player.stand = (instant) => {
    const b = player.sitting; if (!b) return;
    player.sitting = null;
    const s = b.home && b.stand && beside(ctx,b,b.stand) || standSpot(ctx, b);
    const fx = Math.sin(b.rotY), fz = Math.cos(b.rotY), sx = s ? s.x : b.x + fx * 0.9, sz = s ? s.z : b.z + fz * 0.9;
    P.set(sx, ground(sx, sz), sz);
    if (!instant) ctx.audio?.play('stand');
  };

  // ── carrying ────────────────────────────────────────────────────────────
  player.carry = (h) => {
    if (!h || !h.object3D || typeof h.setPosition !== 'function') return false;
    if (player.carrying) player.drop();
    if (player.sitting) player.stand(true);
    player.carrying = h; ctx.audio?.play('pickup'); bus.emit('player:carry', { handle: h });
    return true;
  };
  player.drop = () => {
    const h = player.carrying; if (!h) return null;
    const d = h.dropDist ?? 1.1;
    let x = P.x + forward.x * d, z = P.z + forward.z * d;
    if (ctx.world?.collide) { const r = ctx.world.collide(x, z, h.radius ?? 0.4); x = r.x; z = r.z; }
    const y = ground(x, z);
    try { h.setPosition(x, y, z); h.onDrop?.({ x, y, z }); h.release?.(); } catch (e) { console.warn('drop failed', e); }
    player.carrying = null; ctx.audio?.play('drop'); bus.emit('player:drop', { handle: h, x, y, z });
    return h;
  };

  // ── interaction prompt ──────────────────────────────────────────────────
  let promptSig = ''; let promptTimer = 0; let anchorMode = 0; // 0 none, 1 follow the target, 2 follow the player
  const focusRing = createFocusRing(ctx); player.focusRing = focusRing.state; // drawn by pixel/actors.js
  // The anchor tracks its subject every frame; choosing what to offer is the slow (0.08s) part.
  // (A snapshot taken every 0.08s made the prompt saw-tooth against a moving car or a walking player.)
  function syncAnchor() {
    if (anchorMode === 1 && player.promptTarget) { player.promptTarget.getPosition(promptAnchor); promptAnchor.y += player.promptTarget.height ?? 1.6; }
    else if (anchorMode === 2) promptAnchor.set(P.x, P.y + 1.4, P.z);
  }
  function refreshPrompt(dt) {
    syncAnchor(); focusRing.update(dt);
    promptTimer -= dt; if (promptTimer > 0) return; promptTimer = 0.08;
    let acts = [], target = null; anchorMode = 0;
    const can = player.controlsEnabled && rig.mode === 'follow' && !rig.fixed;
    if (can) {
      if (player.sitting) { acts = seatedActions(ctx); anchorMode = 2; }
      else {
        const near = ctx.interact.nearest(ctx, P, forward);
        if (near) {
          acts = near.actions.slice(); target = near.item; anchorMode = 1;
          addDeskTalk(ctx,target,acts);
          near.item.getPosition(promptAnchor); promptAnchor.y += near.item.height ?? 1.6;
        }
        if (player.carrying) {
          acts = acts.filter((a) => a.key !== 'F');
          acts.push({ key: 'F', label: player.carrying.dropLabel || 'Put down', run: () => { player.drop(); } });
          if (!target) anchorMode = 2;
        }
      }
    }
    player.acts = acts; player.promptTarget = target; syncAnchor();
    focusRing.set(player.driving || player.riding || player.sitting ? null : target); // gold ring under what you would act on
    const dock = !!(player.driving || player.riding || (player.sitting && acts.length > 1)); // in a vehicle the prompt is docked, not chasing the car
    const animal=acts.find(a=>a.animal)?.animal;
    const sig = acts.map((a) => a.key + a.label).join('|') + (target?.id || '') + (animal?.id||'') + (dock ? '#d' : '');
    if (sig !== promptSig) {
      promptSig = sig;
      ctx.ui?.prompt?.(acts.length ? acts.map((a) => ({ key: a.key, label: a.label })) : null, acts.length ? promptAnchor : null, { dock,animal });
      input.setTouchActions(acts);
    }
  }
  player.pressAction = (key) => {
    if (!player.controlsEnabled || rig.mode !== 'follow') return false;
    const previous = player.promptTarget, shown=player.acts.find(a=>a.key===key);
    // Re-check moving people, queued orders and expiring offers on the
    // action frame. Never use a stale prompt to act on a different target.
    promptTimer = 0; refreshPrompt(0);
    if (previous && previous !== player.promptTarget) return false;
    const a = player.acts.find((x) => x.key === key); if (!a) return false;
    if(a.deskSpeaker!==shown?.deskSpeaker)return false;
    if(shown?.animal&&(shown.animal!==a.animal||shown.wait!==a.wait))return false;
    ctx.animalCare?.acting?.(a);
    ctx.audio?.play('click');
    try {
      const r = a.run(ctx);
      const handle = (v) => { if (v && v.object3D && typeof v.setPosition === 'function') player.carry(v); };
      if (r && typeof r.then === 'function') r.then(handle).catch((e) => console.warn('action failed', e)); else handle(r);
    } catch (e) { console.warn('action failed', a.label, e); }
    promptTimer = 0; return true;
  };

  // ── home: rest actions at the door and the bed ───────────────────────────
  const home = L.place('home');
  if (home && !ctx.world?.homeSpots) { // superseded by the walk-in home's own bed/sofa actions (world/homelife.js)
    const homeActions = () => {
      if (player.resting) return [];
      const p = time.paused;
      return [
        { key: 'E', label: p ? 'Rest an hour (in your own time)' : 'Rest for an hour', run: () => { player.rest(1, { sleep: false }); } },
        { key: 'F', label: p ? 'Sleep inside the stillness' : (time.hour > 5 && time.hour < 20 ? 'Sleep until evening' : 'Sleep until morning'), run: () => { player.rest(p ? 8 : (time.hour >= 20 ? (30 - time.hour) % 24 || 8 : time.hour < 6 ? 7 - time.hour : 8), { sleep: true }); } },
      ];
    };
    ctx.interact.register({ id: 'player_home_door', kind: 'door', radius: 3.2, height: 2.4, priority: 0, getPosition: (o) => { const d = ctx.world?.doorOf?.('home') || home.entrance; return o.set(d.x, ground(d.x, d.z), d.z); }, actions: homeActions });
  }
  let bedReg = false;
  function tryRegisterBed() {
    const spot = ctx.world?.interiors?.home?.spots?.find((s) => s.kind === 'bed'); if (!spot || bedReg) return;
    bedReg = true;
    ctx.interact.register({ id: 'player_home_bed', kind: 'seat', radius: 2.2, height: 1.2, priority: 1, getPosition: (o) => o.set(spot.x, spot.y ?? 0, spot.z), actions: () => (player.resting ? [] : [{ key: 'E', label: 'Go to bed', run: () => { player.rest(time.paused ? 8 : 8, { sleep: true }); } }]) });
  }

  // ── knocked down by traffic ──────────────────────────────────────────────
  let hitCooldown = 0, vehicleTimer = 0;
  async function knockDown(v) {
    player.state = 'down'; hitCooldown = 9; player.lockControls('down');
    let dx = P.x - (v.object3D?.position?.x ?? P.x - 1), dz = P.z - (v.object3D?.position?.z ?? P.z);
    const L2 = Math.hypot(dx, dz) || 1; player.vx = (dx / L2) * 6; player.vz = (dz / L2) * 6; player.vy = 3.2; player.grounded = false;
    rig.addShake(0.8, 0.6); ctx.audio?.play('thud'); ctx.audio?.play('horn');
    needs.stats.mood = clamp(needs.stats.mood - 10, 0, 100); needs.stats.energy = clamp(needs.stats.energy - 6, 0, 100);
    bus.emit('player:hit', { vehicle: v });
    await wait(1100);
    ctx.ui?.toast?.('A horn, a lot of sky, and then the pavement. You are fine. Mostly.', { kind: 'warn', secs: 4.5 });
    if (ctx.ui?.fade) await ctx.ui.fade(true, 0.7);
    // wake on the nearest pavement
    let best = null, bd = 1e9;
    for (const n of L.NAV.nodes) { if (n.tag && n.tag.startsWith('place')) continue; const d = (n.x - P.x) ** 2 + (n.z - P.z) ** 2; if (d < bd && !L.isOnRoad(n.x, n.z)) { bd = d; best = n; } }
    player.vx = player.vz = player.vy = 0;
    if (best) P.set(best.x, ground(best.x, best.z), best.z);
    player.state = 'idle'; rig.focusInit = false;
    await wait(500);
    if (ctx.ui?.fade) await ctx.ui.fade(false, 0.9);
    player.unlockControls('down');
  }

  // ── footsteps ───────────────────────────────────────────────────────────
  const parkR = L.blockRect(...L.place('park').block);
  const pier = L.OUTDOOR_PLACES.find((p) => p.id === 'pier');
  function surfaceAt(x, z) {
    if (pier && z > L.SEA_Z && Math.abs(x - pier.center.x) < 10) return 'wood';
    if (x > parkR.x0 + 5 && x < parkR.x1 - 5 && z > parkR.z0 + 5 && z < parkR.z1 - 5) return 'grass';
    if (L.isOnRoad(x, z) && ground(x, z) < 0.05) return 'road';
    return 'stone';
  }
  let lastStepIdx = 0; player.gaitCycles = 0;

  // ── main update ──────────────────────────────────────────────────────────
  const fixed = rig.fixed;
  let sitHold = 0;
  player.update = (dt) => {
    // modal UI: drop held keys, release the pointer
    if (ctx.ui?.modalOpen || ctx.voyage?.active) input.clear();
    if (!benchesScanned && ctx.stats.frame > 20) {
      benchesScanned = true;
      benches = scanBenches(ctx);
      registerBenches(benches);
    }
    if (!bedReg && !ctx.world?.homeSpots && (ctx.stats.frame % 60) === 5) tryRegisterBed();
    if (drive.update(dt)) { ctx.world?.syncPlayerRoom?.(); rig.update(dt); refreshPrompt(dt); input.endFrame(); return; } // driving / riding (driving.js)

    const enabled = player.controlsEnabled;
    const ax = enabled ? input.axes() : { x: 0, y: 0, sprint: false };
    const cycling = ctx.pursuits?.cycling && !player.carrying && !player.sitting && !ctx.world?.playerIndoors;
    const jumpReq = enabled && !cycling ? input.consumeJump() : (input.consumeJump(), false);
    const down = player.state === 'down';

    // stand up on movement
    if (player.sitting) {
      sitHold += dt;
      if ((Math.abs(ax.x) > 0.3 || Math.abs(ax.y) > 0.3 || jumpReq) && sitHold > 0.4) { player.stand(); sitHold = 0; }
    } else sitHold = 0;

    // movement intent relative to camera
    const yaw = 0; // movement is screen-relative: W = north, D = east
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let mx = fx * ax.y + rx * ax.x, mz = fz * ax.y + rz * ax.x;
    const mLen = Math.hypot(mx, mz);
    const hasInput = mLen > 0.08 && !player.sitting;
    player.moveInput.lateral = hasInput && Math.abs(ax.y) > 0.2 ? ax.x : (hasInput ? ax.x : 0);
    if (hasInput) { mx /= Math.max(1, mLen); mz /= Math.max(1, mLen); }

    const wantSpeed = (cycling ? ax.sprint ? 11.2 : 8.2 : ax.sprint && !player.carrying ? 7.4 : 4.1) * (player.carrying ? 0.82 : 1) * needs.speedMul;
    const tx = hasInput ? mx * wantSpeed : 0, tz = hasInput ? mz * wantSpeed : 0;
    if (!down) {
      // ease in, stop crisply, and brake before reversing (a quick pivot instead of an instant about-turn)
      const vl = Math.hypot(player.vx, player.vz);
      let rate = hasInput ? (vl < wantSpeed * 0.5 ? 9 : 6.5) : 15;
      if (hasInput && vl > 1.5 && (player.vx * tx + player.vz * tz) / (vl * wantSpeed) < -0.3) rate = 16;
      const acc = player.grounded ? rate : 3.2;
      const a = 1 - Math.exp(-acc * dt);
      player.vx += (tx - player.vx) * a; player.vz += (tz - player.vz) * a;
    } else {
      const a = 1 - Math.exp(-3 * dt); player.vx -= player.vx * a; player.vz -= player.vz * a;
    }

    const fromX=P.x, fromZ=P.z;
    if (!player.sitting && !player.resting && !player.anchored) { // anchored: an activity holds you on its spot (activities/runner.js)
      let nx = P.x + player.vx * dt, nz = P.z + player.vz * dt;
      if (ctx.world?.collide) { const r = ctx.world.collide(nx, nz, 0.4, undefined, P.y); nx = r.x; nz = r.z; }
      { const b = ctx.life?.blockers?.(nx, nz, 0.4); if (b) { nx = b.x; nz = b.z; if (ctx.world?.collide) { const r = ctx.world.collide(nx, nz, 0.4, undefined, P.y); nx = r.x; nz = r.z; } } } // solid vehicles
      ({x:nx,z:nz}=separate(ctx,{x:nx,z:nz},P));
      // sea: stay on the promenade unless on the pier
      // (the pier: world.pier's neck and head rectangles, so the head with the pavilion is reachable; old rule as fallback)
      const wp = ctx.world?.pier, onP = (x, z) => (wp?.head ? (x > wp.x0 + 0.2 && x < wp.x1 - 0.2 && z < wp.z1 - 0.5) || (x > wp.head.x0 + 0.4 && x < wp.head.x1 - 0.4 && z > wp.head.z0 && z < wp.head.z1 - 0.5) : pier && Math.abs(x - pier.center.x) < 8 && z < L.SEA_Z + 84);
      const edge = L.SEA_Z - 0.4;
      if (nz > edge && !onP(nx, nz)) { if (onP(nx, P.z) && P.z > edge) nz = P.z; else if (onP(P.x, nz)) nx = P.x; else if (P.z <= edge + 0.01) nz = Math.min(nz, edge); else { nx = P.x; nz = Math.min(nz, P.z); } }
      const gh2 = ground(nx, nz); if (gh2 < -0.6 && ground(P.x, P.z) > -0.6) { nx = P.x; nz = P.z; }
      const B = L.BOUNDS; nx = clamp(nx, B.x0, B.x1); nz = clamp(nz, B.z0, B.z1);
      const step=ctx.animals?.collide({x:nx,z:nz},.4,P);
      P.x = step?.x??nx; P.z = step?.z??nz;
    }

    // vertical
    if (!player.sitting && !player.resting && !player.anchored) {
      const gh = ground(P.x, P.z);
      if (jumpReq && player.grounded && !player.carrying && !down) { player.vy = 5.4; player.grounded = false; ctx.audio?.play('jump'); }
      if (player.grounded) {
        const dy = gh - P.y;
        if (dy < -0.4) player.grounded = false; else P.y += Math.abs(dy) < 0.003 ? dy : dy * (1 - Math.exp(-(dy > 0 ? 24 : 15) * dt)); // up a kerb briskly, down a touch softer
      }
      if (!player.grounded) {
        player.vy -= 15 * dt; P.y += player.vy * dt;
        if (P.y <= gh && player.vy <= 0) { const hard = player.vy < -4; P.y = gh; player.vy = 0; player.grounded = true; if (!down) ctx.audio?.play('land', { hard }); }
      }
    }

    ctx.world?.syncPlayerRoom?.();
    // facing
    let turn = 0;
    if (player.sitting) { /* locked to bench */ }
    else if (down) { /* keep */ }
    else {
      let goal = null;
      if (hasInput) { goal = Math.atan2(mx, mz); player._lookGoal = null; }
      else if (player.convoTarget) goal = Math.atan2(player.convoTarget.x - P.x, player.convoTarget.z - P.z);
      else if (player._lookGoal != null) goal = player._lookGoal;
      if (goal != null) {
        const d = angDiff(goal, player.rotY), maxW = (ax.sprint ? 7.5 : 10.5) * dt; // capped turn rate: no snapping round
        const step = clamp(d * (1 - Math.exp(-(hasInput ? 13 : 6) * dt)), -maxW, maxW);
        player.rotY += step; turn = clamp(step / Math.max(dt, 1e-3) / 8, -1, 1);
      }
    }
    root.position.set(P.x, P.y, P.z);
    root.rotation.y = player.rotY;
    forward.set(Math.sin(player.rotY), 0, Math.cos(player.rotY));

    const travel = Math.hypot(P.x-fromX, P.z-fromZ);
    const speed = Math.min(Math.hypot(player.vx, player.vz), travel/Math.max(dt,.001));
    player.speed = speed; player.moving = speed > 0.4;

    // dialogue camera
    const dn = ctx.ui?.dialogueOpen ? ctx.ui.dialogueNpc : null;
    player.convoTarget = dn?.position ? dn.position : null;

    // head looks toward the thing you could interact with, or the NPC you speak to
    let headYaw = null;
    const hp = player.convoTarget || (player.promptTarget ? promptAnchor : null);
    if (hp && !player.sitting) headYaw = angDiff(Math.atan2(hp.x - P.x, hp.z - P.z), player.rotY);

    // state
    let st = 'idle';
    if (down) st = 'down'; else if (player.resting) st = 'rest'; else if (player.sitting) st = 'sit';
    else if (!player.grounded) st = 'jump'; else if (player.carrying) st = 'carry';
    else if (speed > 5.6) st = 'run'; else if (speed > 0.4) st = 'walk';
    player.state = st;

    rigChar.animate(dt, { speed: player.sitting ? 0 : speed, grounded: player.grounded, sit: !!player.sitting, carry: !!player.carrying, down, turn, headYaw, headPitch: 0, lift: P.y - ground(P.x, P.z) });
    // footfalls
    if (player.grounded && speed > .4 && !player.sitting && !cycling && !down) {
      player.gaitCycles += travel / strideLength(player.appearance?.H, st==='run');
      const idx = Math.floor(player.gaitCycles * 2);
      if (idx !== lastStepIdx) { lastStepIdx = idx; ctx.audio?.play('step', { surface: surfaceAt(P.x, P.z), run: speed > 5.6 }); }
    }

    // carried object
    if (player.carrying) {
      const h = player.carrying;
      try {
        const d = h.carryDist ?? 0.95;
        h.setPosition(P.x + forward.x * d, P.y + (h.carryHeight ?? 0.7) + Math.sin(rigChar.state.phase * 2) * 0.015 * (speed > 0.4 ? 1 : 0), P.z + forward.z * d);
        h.setRotation?.(player.rotY);
      } catch (e) { console.warn('carry update failed', e); player.carrying = null; }
    }

    // needs on LIVED time (real dt × timeScale when paused, worldDt when running)
    needs.tick(time.hold ? 0 : time.paused ? dt * time.timeScale : time.worldDt, !!player.sitting);

    // vehicles
    hitCooldown -= dt; vehicleTimer -= dt;
    if (!time.paused && !down && !player.resting && hitCooldown <= 0 && vehicleTimer <= 0 && ctx.life?.vehicleAt && !ctx.ui?.modalOpen) {
      vehicleTimer = 0.1;
      try {
        const v = ctx.life.vehicleAt(P.x, P.z, 1.0);
        if (v && v.kind !== 'plane' && v.kind !== 'train' && (v.speed == null || Math.abs(v.speed) > 1.5) && P.y < 1.2) knockDown(v);
      } catch {}
    }

    // pause glow

    rig.update(dt);
    refreshPrompt(dt);
    input.endFrame();
  };

  // ── save / load ──────────────────────────────────────────────────────────
  player.serialize = () => {
    // Keep the clear standing position for legacy loads and unavailable seats.
    const b = player.sitting;
    const p = b ? (b.home ? player._sitFrom : standSpot(ctx, b)) : P;
    const seat = b && { kind: b.kind, place: b.place, x: b.x, y: b.y, z: b.z };
    return { x: p.x, y: P.y, z: p.z, rotY: player.rotY, seat, stats: needs.serialize(), inventory: player.inventory.serialize() };
  };
  player.load = (s) => {
    if (!s) return; if (s.stats) needs.load(s.stats); if (s.inventory) player.inventory.load(s.inventory);
    if (s.y != null) P.y = s.y + 0.2; // so teleport finds the right floor (upstairs at home)
    player.teleport(s.x, s.z, s.rotY);
  };

  bus.on('game:loaded', ({ data }) => {
    const seat = loadedSeat(ctx, data?.player?.seat);
    if (seat) player.sit(seat);
  });

  const drive = createDriving(ctx, player, { rig, input, needs, root, ground }); // cars + bus (driving.js)

  // ── debug hooks ──────────────────────────────────────────────────────────
  ctx.debug.teleport = (x, z) => player.teleport(x, z);
  ctx.debug.playerState = () => ({ state: player.state, x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), speed: +player.speed.toFixed(2), cam: rig.camera.position.toArray().map((n) => +n.toFixed(2)), grounded: player.grounded });

  installAppearance(player, rigChar, ctx); // setAppearance / appearance + save hooks (appearance.js)
  player.dispose = () => { rig.dispose(); input.dispose(); };
  return player;
}
