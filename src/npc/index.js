import { villageText } from '../core/village-name.js';
// NPC module — the townsfolk of Merrowby: bodies, routines, social lives and AI minds.
// Entry: init(ctx) → ctx.npcs. See NOTES-npc.md for the API and integration notes.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { newPose, newAnimState, animate, settlePose } from './anim.js';
import { Bubbles } from './bubbles.js';
import { Walker, separate } from './walker.js';
import { updateService, clearService, saveService, loadService } from './service.js';
import { restoreReceipts } from './receipts.js';
import { enjoyGift } from './handover.js';
import { following, followArrived, saveFollow, loadFollow } from './follow.js';
import { Routine } from './routine.js';
import { saveJourney, restoreJourneys } from './journey-state.js';
import { morningWalks, watchShopping } from './everyday.js';
import { Social } from './social.js';
import { Mind } from './mind.js';
import { NpcDecide } from './decide.js';
import { Actions } from './actions.js';
import { populate, foundVillage, villageSize, VILLAGE_SIZES } from './population.js';
import { BusRides } from './bus.js';
import { makePlan } from './schedule.js';
import { deskCover } from './desk-cover.js';
import { makePersona, distinctChildName } from './persona.js';
import { makeLook } from './look.js';
import { JOBS } from './jobs.js';
import { tickNeeds, chooseGesture, moodFrom } from './needs.js';
import { runStuckDiag, routeAudit } from './stuckdiag.js';
import { DecisionLog } from './declog.js';
import { Obstacles } from './obstacle.js';
import { Choices } from './choices.js';
import { Hazards } from './hazard.js';
import { Reactions } from './reactions.js';
import { install as installDescribe } from '../core/describe.js';

export async function init(ctx) {
  const sys = new NpcSystem(ctx);
  await sys.build();
  return sys.api;
}

export class NpcSystem {
  constructor(ctx) {
    this.ctx = ctx; this.list = []; this.byId = new Map(); this.frame = 0; this.thinkIdx = 0; this.thinkDt = 0.6;
    this._rng = ctx.rng.fork(4242); this.rnd = () => this._rng();
    this.timers = []; // sim-clock callbacks
    const q = ctx.quality;
    this.lod = q === 'low' ? { near: 22, mid: 55, far: 105 } : q === 'med' ? { near: 30, mid: 75, far: 140 } : { near: 38, mid: 90, far: 175 };
    this.frustum = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
    this.lastWorld = ctx.time.worldSeconds; this.lastDay = ctx.time.day;
    this.config = { aiAmbient: ctx.qp('npcambient', '1') !== '0', aiPlans: ctx.qp('npcplans', '1') !== '0' };
  }
  async build() {
    const ctx = this.ctx;
    installDescribe(ctx); // NPC lines and prompts read the player's real clothes (lazily, ctx.player comes later)
    const exact = ctx.qp('npcs', null); // legacy diagnostic override counts ordinary NPCs only
    const story = ctx.qp('storynpc', '1') !== '0';
    let stored;
    try { stored = localStorage.getItem('stillpoint.population'); } catch {}
    ctx.villageSize = ctx.nextVillageSize = villageSize(ctx.qp('population', stored));
    this.bubbles = new Bubbles(ctx);
    this.walker = new Walker(ctx);
    this.routine = new Routine(this);
    this.social = new Social(this);
    this.mind = new Mind(this);
    this.decide = new NpcDecide(this); // cheap Jev choices: next free-time activity, stop-and-chat
    this.decisions = new DecisionLog(this); this.obstacle = new Obstacles(this); // decision log; blocked walks (obstacle.js)
    this.choices = new Choices(this); this.hazard = new Hazards(this); this.reactions = new Reactions(this); // decisions (choices.js); fires: evacuate, muster, closed (hazard.js)
    this.actions = new Actions(this);
    this.busRides = new BusRides(this);
    // townsfolk
    const rng = ctx.rng.fork(1001);
    const specs = exact != null && Number.isInteger(+exact) && +exact >= 0
      ? populate(rng, Math.min(+exact, VILLAGE_SIZES.at(-1) - Number(story)), ctx.layout, +exact > 80)
      : foundVillage(rng, ctx.layout, ctx.villageSize, story);
    for (const s of specs) this.create(s);
    this.social.seed(this.list, ctx.rng.fork(1002));
    this.planAll();
    for (const n of this.list) this.routine.resync(n, true);
    // dogs on leads (life module, if present)
    ctx.life?.reserveDogs?.(this.list.filter(n => n.dogOwner).length);
    try { for (const n of this.list) if (n.dogOwner) ctx.life?.attachDogTo?.(n); } catch (e) { console.warn('[npc] attachDogTo failed', e); }
    this._wire();
    this.api = this._api();
    ctx.debug.npc = this._debug();
  }
  // ── creating people ─────────────────────────────────────
  create(spec) {
    const ctx = this.ctx;
    const id = spec.id || `npc_${this.list.length}`;
    const rng = ctx.rng.fork(hash(id) % 100000 + 17);
    const age = spec.age ?? 35, sex = spec.sex || (rng() < 0.5 ? 'f' : 'm');
    const jobKey = spec.jobKey || null; const job = JOBS[jobKey];
    const persona = spec.persona ? { ...makePersona(rng, { age, sex, job: spec.job || job?.label || 'local', first: spec.first, surname: spec.surname }), ...spec.persona } : makePersona(rng, { age, sex, job: spec.job || job?.label || 'local', first: spec.first || spec.name?.split(' ')[0], surname: spec.surname || spec.name?.split(' ').slice(1).join(' ') || undefined });
    if (spec.name) { persona.name = spec.name; persona.first = spec.name.split(' ')[0]; }
    if (age<18 && spec.role==='townsfolk' && !spec.persona && !spec.name && !spec.first) distinctChildName(persona,sex,this.list);
    if (spec.traits) persona.traits = spec.traits;
    const look = makeLook(rng, { age, sex, outfit: spec.outfit || job?.outfit, jobKey }, spec.appearance || {});
    const obj = new THREE.Group(); obj.name = `npc:${persona.name}`; ctx.scene.add(obj);
    const npc = {
      id, name: persona.name, first: persona.first, age, sex, jobKey, role: spec.role || 'townsfolk',
      // The roster is built before the title. Keep the authored job in the persona
      // so changing slots can resolve the same job against another village.
      get job() { return villageText(persona.job); },
      set job(label) { persona.job = label; },
      home: spec.home || null, work: spec.work || job?.place || null, workPlace: job?.place && job.place[0] !== '@' ? job.place : null,
      traits: persona.traits, persona, look, mood: 'content', relationshipWithPlayer: spec.relationshipWithPlayer ?? 0, memory: [],
      needs: { energy: 0.6 + rng() * 0.4, hunger: rng() * 0.5, social: 0.3 + rng() * 0.5, money: 0.3 + rng() * 0.6, stress: rng() * 0.5 },
      rel: new Map(), friends: [], object3D: obj, position: obj.position, yaw: rng() * Math.PI * 2, state: 'idle',
      nav: { path: null, i: 0, dest: null }, speed: 0, walkSpeed: (age > 70 ? 0.8 : age > 60 ? 1.05 : age < 13 ? 1.25 : 1.2) + rng() * 0.3, runSpeed: age > 65 ? 1.6 : 3.1 + rng() * 0.6,
      laneOff: (rng() - 0.5) * 2.6, anim: newAnimState(rng()), pose: newPose(), animMode: 'idle', gesture: null,
      hidden: false, inside: false, plan: null, override: null, freezePose: false, dogOwner: spec.dogOwner ?? (!look.kid && rng() < 0.07), habit: look.habit,
      pocket: spec.pocket || null, transcript: [], metPlayer: 0, chatCool: rng() * 30, greetCool: rng() * 20, remarkCool: 5 + rng() * 20,
      schedule: spec.schedule || null, dayOff: false, rngSeed: rng() * 1e9,
      kin: spec.kin || null, rotaOff: spec.rotaOff ?? (hash(id) % 7), surname: persona.surname || spec.surname || null,
    };
    npc.rig = new Rig(look);
    const sp = spec.pos || spec.position || (Number.isFinite(spec.x) ? { x: spec.x, z: spec.z } : null);
    if (sp && Number.isFinite(sp.x)) { npc.position.set(sp.x, 0, sp.z); }
    else if (npc.home) { const d = this.routine.doorOf(npc.home); if (d) npc.position.set(d.x, 0, d.z); }
    // handle methods (contract)
    npc.say = (text, secs) => this.say(npc, text, secs);
    npc.goTo = (a, b, c) => this.goTo(npc, a, b, c);
    npc.setOverride = (task) => this.setOverride(npc, task);
    npc.remember = (text, opts) => this.social.remember(npc, text, opts);
    npc.carryHandle = () => this.actions.carryHandle(npc);
    npc.indoorPlace = () => ctx.rooms?.indoorAt?.(npc.position);
    npc.face = (x, z) => { npc.yaw = Math.atan2(x - npc.position.x, z - npc.position.z); };
    npc.setGesture = (g) => { npc.storyGesture = g || null; };
    npc.setAppearance = (patch) => this.restyle(npc, patch);
    npc.teleport = (x, z, yaw) => { this.interruptConversation(npc); this.walker.stop(npc); npc.position.set(x, npc.position.y, z); this.snapY(npc); if (Number.isFinite(yaw)) npc.yaw = yaw; npc._dirty = true; };
    npc.setPose = (name) => this.setPose(npc, name);
    npc.setProp = (key) => { npc.storyProp = key || null; this.actionsPropRefresh?.(npc); };
    npc.readMoment = () => this.mind.readMoment(npc);
    npc.talk = () => this.mind.talk(npc);
    this.list.push(npc); this.byId.set(id, npc);
    this.actions.register(npc);
    return npc;
  }
  // Put someone's feet on whatever is under them now (teleports, time jumps, coming back on screen).
  snapY(npc) {
    if (npc.floorY != null && (npc.spot || npc.bench)) { npc.position.y = npc.floorY; return; }
    const W = this.ctx.world; let y = 0;
    try { y = W?.groundHeight ? W.groundHeight(npc.position.x, npc.position.z) : (this.ctx.layout.isOnRoad(npc.position.x, npc.position.z) ? 0 : this.ctx.layout.KERB_H); } catch {}
    npc.position.y = Number.isFinite(y) ? y : 0; npc._dirty = true;
  }
  setPose(npc, name) {
    npc.storyGesture = null;
    if (name === 'sit') { npc.animMode = 'sit'; npc.seatY = npc.seatY ?? 0.45; }
    else if (name === 'sitGround' || name === 'lie' || name === 'kneel') npc.animMode = 'sitGround';
    else if (!name || name === 'idle' || name === 'stand') npc.animMode = 'idle';
    else if (name === 'walk' || name === 'run') npc.animMode = 'walk';
    else npc.storyGesture = name; // wave | phone | phoneEar | arms | cup | book | pint | umbrella | hunch
    npc._dirty = true;
  }
  restyle(npc, patch) {
    npc.look = Object.assign({}, npc.look, patch); npc.rig = new Rig(npc.look);
  }
  planFor(npc) {
    const t = this.ctx.time; const weekdayIdx = (t.day - 1) % 7;
    const rain = ['rain', 'storm'].includes(this.ctx.world?.weather);
    if (npc.schedule) { npc.plan = typeof npc.schedule === 'function' ? npc.schedule(t) : npc.schedule; return; }
    if (npc.role === 'story') { npc.plan = null; return; }
    const r = this.ctx.rng.fork((hash(npc.id) % 50000) * 13 + t.day * 7919);
    const off = r() < 0.06; npc.dayOff = npc.life ? !!npc.life.today?.off : off; // LIVES decides sick days, caring and holidays
    const preferences = this.ctx.town?.society?.culture?.preferences(npc.id);
    npc.plan = makePlan(r, npc, { weekdayIdx, rain, day: t.day, preferences, trading:this.ctx.econ?.tradingHours?.(npc.workPlace) });
    if (npc.life) this.ctx.lives?.planned?.(npc);
    this.hazard?.patch(npc); // a place shut by a fire stays out of today's plan
  }
  planAll() { for (const n of this.list) this.planFor(n); deskCover(this.list, this.ctx.time.day); morningWalks(this); }

  // ── speech ──────────────────────────────────────────────
  say(npc, text, secs = 3.5, opts = {}) {
    if (!text) return;
    this.bubbles.show(npc, text, { secs, kind: opts.kind || 'speech', who: opts.who });
    npc.speakingT = secs * 0.85; npc.speaking = true; npc.lastSaid = text;
    this.ctx.bus.emit('npc:said', { npc, text });
  }
  later(simSecs, fn) { this.timers.push({ t: simSecs, fn }); }

  // ── story controls ──────────────────────────────────────
  interruptConversation(npc) {
    npc._closeConversation?.('interrupted');
  }
  resumeConversationRoute(npc, interrupted) {
    if (npc._deferredOverride) {
      npc._deferredOverride = false;
      if (interrupted) {
        npc.override?._resolve?.(false);
        npc.override = null;
        return;
      }
      if (npc.override) return this.routine.startOverride(npc, npc.override);
      this.walker.stop(npc);
      npc.goalBlock = npc.goal = null;
    }
    if (interrupted) return;
    // The timetable may have changed during the chat. Keep a still-valid path,
    // including any in-flight goTo promise, and recheck the current block.
    this.routine.think(npc);
    if ((npc.nav.pending || npc.nav.path && !npc.nav.arrived) && !npc.settled) npc.animMode = 'walk';
  }
  setOverride(npc, task) {
    npc = typeof npc === 'string' ? this.byId.get(npc) : npc; if (!npc) return;
    if (task?.hazard || task?.carried || task?.type === 'hide' || npc.life?.collapsed) this.interruptConversation(npc);
    if (task?.type === 'follow' && (npc.override?.hazard || npc.carried || npc._hzHold || npc.life?.dead || npc.life?.collapsed || npc.onBus || npc.driving)) return;
    if (following(npc)) {
      if (!npc.talkingToPlayer) this.walker.stop(npc);
      // Cancel a reservation made on the way to a table. Keep the actor's
      // current indoor position so their next route still uses the door.
      if (!task && !npc.settled && npc.inside && npc.spot) {
        this.routine.releaseSpot(npc);
        npc.spot = { place:npc.at, kind:'stand', x:npc.position.x, z:npc.position.z };
      }
    }
    const prev = npc.override; npc.override = null;
    if (prev?.carried && !task?.carried) { npc.carried = false; settlePose(npc.pose); npc.animMode = 'idle'; npc._dirty = true; }
    if (prev?._resolve) { const r = prev._resolve; prev._resolve = null; r(false); }
    npc.storyGesture = null;
    if (npc.talkingToPlayer) {
      npc.override = task ? { ...task } : null;
      npc._deferredOverride = true;
      return;
    }
    if (!task) { npc.goalBlock = null; npc.goal = null; if (npc.hidden && !npc.inside) npc.hidden = false; this.routine.think(npc); return; }
    npc.override = { ...task };
    this.routine.startOverride(npc, npc.override);
  }
  goTo(npc, a, b, c) {
    npc = typeof npc === 'string' ? this.byId.get(npc) : npc; if (!npc) return Promise.resolve(false);
    let task;
    if (typeof a === 'string') task = { type: 'goTo', place: a, ...(b || {}) };
    else if (typeof a === 'object' && a) task = { type: 'goTo', x: a.x, z: a.z, ...(b || {}) };
    else task = { type: 'goTo', x: a, z: b, ...(c || {}) };
    return new Promise((res) => { this.setOverride(npc, task); npc.override._resolve = res; });
  }

  // ── info helpers (lines, prompts) ───────────────────────
  placeName(id) { if (!id) return 'somewhere'; if (id === '@site') return 'the roadworks on Kiln Road'; if (id === '@school') return 'school'; if (id === '@rounds') return 'the streets'; if (id === '@highstreet') return 'the High Street'; if (id === '@bus') return 'the city'; const p = this.ctx.layout.place(id); return villageText(p?.name) || id; }
  nearestPlaceTo(x, z) {
    let best = null, bd = Infinity;
    for (const p of this.ctx.layout.ALL_PLACES) { const q = p.entrance || p.center; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = p; } }
    return { place: best, dist: bd };
  }
  infoFor(npc) {
    const t = this.ctx.time;
    const placeId = npc.at || (npc.goal?.place) || null;
    const np = this.nearestPlaceTo(npc.position.x, npc.position.z);
    return { hour: t.hour, weekday: t.weekday, weather: this.ctx.world?.weather || 'clear', place: npc.at || (np.dist < 25 ? np.place.id : null), placeName: npc.at ? this.placeName(npc.at) : (np.dist < 40 ? `near ${villageText(np.place.name)}` : 'in the street'), goalPlace: placeId, activity: npc.goalBlock?.kind || 'idle', playerSeen: this.social.playerSeenCount > 3 };
  }
  distToPlayer(npc) { const p = this.ctx.player?.position; return p ? Math.hypot(p.x - npc.position.x, p.z - npc.position.z) : 1e9; }

  // ── events ──────────────────────────────────────────────
  _wire() {
    watchShopping(this);
    const { bus } = this.ctx;
    bus.on('time:day', () => { try { this.ctx.lives?.beforePlans?.(); } catch (e) { console.warn('[npc] lives.beforePlans', e); } this.planAll(); /* goalBlock is kept: think() re-points it to the new plan's block of the same place and kind, so nobody leaves their spot at midnight */ });
    bus.on('time:play', (e) => this.actions.onPlay(e));
    bus.on('*', (evt, p) => {
      if (typeof evt !== 'string' || !p || typeof p !== 'object') return;
      if (!(evt.startsWith('story:') || evt.startsWith('life:') || evt.startsWith('world:'))) return;
      const desc = p.memory || p.desc || p.text || null; const pos = p.position || (Number.isFinite(p.x) ? p : null);
      if (desc && pos) this.social.witness(String(desc), pos.x, pos.z, p.radius || 30, { about: p.about || (/red coat|stranger/i.test(desc) ? 'player' : null) });
      if (p.npcId && p.remember) this.social.remember(this.byId.get(p.npcId), p.remember, { about: 'player', rel: p.rel || 0 });
    });
  }

  // ── frame ───────────────────────────────────────────────
  update(dt, ctx) {
    const t0 = performance.now();
    this._update(dt, ctx);
    const ms = performance.now() - t0; this.perf = { ms: (this.perf?.ms ?? ms) * 0.95 + ms * 0.05, max: Math.max((this.perf?.max ?? 0) * 0.999, ms) };
  }
  _update(dt, ctx) {
    const t = ctx.time, simDt = t.simDt; this.frame++;
    // time jumped (sleep / story skip)? put everyone where they should be
    const jump = t.worldSeconds - this.lastWorld; this.lastWorld = t.worldSeconds;
    if (Math.abs(jump) > 1800) { if (t.day !== this.lastDay) this.planAll(); this.resyncAll(); }
    this.lastDay = t.day;
    const cam = ctx.camera; const cp = cam.position;
    const pp = ctx.player?.position || null;
    const pf = ctx.perf?.on ? ctx.perf : null; let tp = pf ? performance.now() : 0; // perf: npc.* sub-steps (core/perf.js)
    this.walker.processQueue(t.timeScale > 100 ? 16 : 5); if (pf) tp = pf.lap('npc.paths', tp);
    this.choices.pump();
    if (simDt > 0) {
      updateService(this);
      for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= simDt; if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.warn('[npc] timer', e); } } }
      // staggered thinking: each npc ~every thinkDt seconds
      const n = this.list.length; const per = Math.max(1, Math.ceil(n * dt / this.thinkDt));
      for (let k = 0; k < per && n; k++) {
        const npc = this.list[this.thinkIdx++ % n];
        tickNeeds(npc);
        enjoyGift(ctx,npc);
        if (!npc.carried && !npc.talkingToPlayer) { try { this.routine.think(npc); } catch (e) { console.warn('[npc] think', npc.id, e); } }
        chooseGesture(this, npc);
        const m = moodFrom(npc, this); if (m !== npc.mood) { npc.mood = m; ctx.bus.emit('npc:mood', { npc, mood: m }); }
      }
      for (const npc of this.list) npc._needAcc = (npc._needAcc || 0) + t.worldDt;
      if (pf) tp = pf.lap('npc.think', tp);
      // movement
      const nearSq = (this.lod.far + 20) ** 2;
      for (const npc of this.list) {
        if (npc.carried || npc.hidden && !npc.nav.path) continue;
        if (npc.speakingT > 0) { npc.speakingT -= simDt; if (npc.speakingT <= 0) npc.speaking = false; }
        if (npc.gestureTemp) { npc.gestureTemp.t -= simDt; if (npc.gestureTemp.t <= 0) npc.gestureTemp = null; }
        if (npc.nav.path && !npc.nav.arrived && !npc.chatWith) {
          const dx = npc.position.x - cp.x, dz = npc.position.z - cp.z;
          // Drop fine steering at distance but keep normal speeds and signals.
          const far = dx * dx + dz * dz > nearSq && (!npc.override || npc.override.post) && !this.diagAllNear;
          npc.animMode = npc.animMode === 'sit' || npc.animMode === 'sitGround' ? 'walk' : npc.animMode;
          if (this.walker.step(npc, simDt, far)) this._arrived(npc);
        } else if (!npc.chatWith) npc.speed = 0;
      }
      if (pf) tp = pf.lap('npc.walk', tp);
      // social & awareness (a few times a second)
      this._socAcc = (this._socAcc || 0) + simDt;
      if (this._socAcc > 0.35) {
        const active = this.list.filter((n) => !n.hidden && !n.inside && n.distCam < this.lod.mid);
        this.social.scan(active, this._socAcc);
        if (pp) this.social.noticePlayer(active.filter((n) => n.distCam < 25), pp, this._socAcc);
        this.mind.tick(this._socAcc);
        this._socAcc = 0;
      }
      this.social.updateChats(simDt);
      const near = this.list.filter((n) => !n.hidden && !n.inside && n.distCam < this.lod.mid); for (const n of near) n.anchored = n.settled || !!n.chatWith || !!n.talkingToPlayer || (n.override && n.override.type !== 'goTo' && n.override.type !== 'follow');
      separate(near, pp, simDt);
      this.hazard.tick(simDt);
    }
    if (pf) tp = pf.lap('npc.social', tp);
    this.actions.update(dt);
    if (t.subFrame) return this.bubbles.update(0,simDt,false); // draw only once after an accelerated frame
    // render: LOD, culling, pose, matrices
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm);
    const W = ctx.world;
    for (const npc of this.list) {
      const dx = npc.position.x - cp.x, dz = npc.position.z - cp.z; const dc = Math.sqrt(dx * dx + dz * dz); npc.distCam = dc;
      const o3 = npc.object3D;
      if (npc._rotW !== undefined && Math.abs(o3.rotation.y - npc._rotW) > 1e-6) { npc.yaw = o3.rotation.y; npc._dirty = true; }
      if (npc._visW !== undefined && o3.visible !== npc._visW) npc.extHidden = !o3.visible;
      let level = 0;
      if (!npc.hidden && !npc.extHidden && dc < this.lod.far) {
        this.sphere.center.set(npc.position.x, 0.9, npc.position.z);
        if (this.frustum.intersectsSphere(this.sphere)) level = dc < this.lod.mid ? 2 : 1;
      }
      npc.lodFar = level < 2; npc.lodLevel = level;
      if (level && !npc._lastVis) this.snapY(npc); // was off screen / hidden: its y may be stale (moved, teleported, resynced)
      npc._lastVis = level > 0;
      o3.visible = npc._visW = !(npc.hidden || npc.extHidden);
      if (!level) { if (o3.rotation.y !== npc.yaw) o3.rotation.y = npc.yaw; npc._rotW = npc.yaw; continue; } // (perf: the Euler setter recomputes the quaternion, so only on change)
      // ground height & collisions for visible walkers
      if (simDt > 0 && !npc.carried) {
        if (npc.speed > 0 && dc < this.lod.mid && W?.collide && !npc.spot && !npc.inside && !npc.bench && !npc.exitVia && !npc.nav.path?.[npc.nav.i]?.aisle && npc.goal?.kind !== 'spot') { try { const c = W.collide(npc.position.x, npc.position.z, 0.28); if (c) { npc.position.x = c.x; npc.position.z = c.z; } } catch {} }
        if (npc.floorY != null && (npc.spot || npc.bench)) npc.position.y = npc.floorY;
        else { let y = 0; try { y = W?.groundHeight ? W.groundHeight(npc.position.x, npc.position.z) : (ctx.layout.isOnRoad(npc.position.x, npc.position.z) ? 0 : ctx.layout.KERB_H); } catch {} npc.position.y += ((Number.isFinite(y) ? y : 0) - npc.position.y) * Math.min(1, simDt * 12); }
      }
      // animation LOD (only while the world runs; frozen poses are held exactly)
      const every = dc < this.lod.near ? 1 : dc < this.lod.mid ? 3 : 8;
      const doPose = simDt > 0 && !npc.freezePose && (this.frame + (npc.anim.seed * 100 | 0)) % every === 0;
      if (doPose) { npc.gesture = npc.storyGesture || npc.gestureTemp?.g || npc.baseGesture || null; animate(npc, simDt * every); }
      npc._dirty = false;
      if (o3.rotation.y !== npc.yaw) o3.rotation.y = npc.yaw; npc._rotW = npc.yaw;
    }
    if (pf) tp = pf.lap('npc.lodpose', tp);
    this.bubbles.update(t.frameRealDt??dt, simDt); if (pf) pf.lap('npc.bubbles', tp);
  }
  _arrived(npc) {
    if(npc.tableRun&&!npc.override)return;
    if (following(npc)) return followArrived(this.routine,npc);
    if (npc.nav.gaveUp && this.obstacle.handle(npc)) return; // a barrier: go round / make do / wait (obstacle.js)
    if (npc.override?.type === 'goTo') return this.routine.overrideArrived(npc);
    if (npc.override?.type === 'follow') { npc.animMode = 'idle'; return; }
    const g = npc.goal;
    if (g?.kind === 'spot' || g?.kind === 'front' || g?.kind === 'bench') { this.routine.settleAtSpot(npc); return; }
    if (g?.kind === 'bus') return this.busRides.arrive(npc);
    this.routine.arrive(npc);
  }
  resyncAll(people = this.list) { for (const n of people) { if (n.talkingToPlayer) continue; if (!n.override && !n.carried) this.routine.resync(n, false); this.snapY(n); n._dirty = true; } }

  _api() {
    const sys = this;
    const api = {
      update: (dt, ctx) => sys.update(dt, ctx),
      list: sys.list,
      fireClosed: id => sys.hazard.closed(id),
      get: (id) => sys.byId.get(id) || null,
      byName: (name) => { const s = String(name).toLowerCase(); return sys.list.find((n) => n.name.toLowerCase() === s) || sys.list.find((n) => n.first.toLowerCase() === s) || null; },
      nearest: (x, z, r = 3, filter) => {
        let best = null, bd = r;
        for (const n of sys.list) {
          if (n.hidden) continue;
          const dx = n.position.x - x, dz = n.position.z - z;
          if (Math.abs(dx) >= bd || Math.abs(dz) >= bd || (filter && !filter(n))) continue;
          const d = Math.hypot(dx, dz);
          if (d < bd) { bd = d; best = n; }
        }
        return best;
      },
      spawn: (spec = {}) => {
        const npc = sys.create({ role: 'story', ...spec, id: spec.id || `story_${sys.list.length}` });
        // An arrival may be turned away immediately by an unstaffed workplace.
        // Register their life before the routine asks services to change their mood.
        if(spec.role==='townsfolk')sys.ctx.lives?.refreshRoster?.();
        if (spec.schedule || spec.role === 'townsfolk') { sys.planFor(npc); sys.routine.resync(npc, false); }
        else { npc.animMode = 'idle'; npc.override = { type: 'idle' }; }
        return npc;
      },
      despawn: (id) => {
        const n = typeof id === 'string' ? sys.byId.get(id) : id;
        const index = sys.list.indexOf(n);
        if (index < 0) return;
        sys.interruptConversation(n);
        n.despawned = true;
        sys.social.endChat(n);
        sys.walker.stop(n);
        sys.routine.leave(n);
        sys.busRides.riders.delete(n);
        sys.ctx.scene.remove(n.object3D); n._unreg?.();
        sys.list.splice(index, 1); sys.byId.delete(n.id); sys.bubbles.clear(n);
      },
      talk: (npc) => sys.mind.talk(typeof npc === 'string' ? sys.byId.get(npc) : npc),
      answerDoor: (npc,line) => sys.routine.answerDoor(npc,line),
      remember: (id, text, opts) => sys.social.remember(typeof id === 'string' ? sys.byId.get(id) : id, text, opts),
      setOverride: (id, task) => sys.setOverride(id, task),
      goTo: (id, a, b, c) => sys.goTo(id, a, b, c),
      say: (id, text, secs) => { const n = typeof id === 'string' ? sys.byId.get(id) : id; if (n) sys.say(n, text, secs); },
      readMoment: (npc) => sys.mind.readMoment(typeof npc === 'string' ? sys.byId.get(npc) : npc),
      carryHandle: (id) => sys.actions.carryHandle(typeof id === 'string' ? sys.byId.get(id) : id),
      setPocket: (id, items) => { const n = typeof id === 'string' ? sys.byId.get(id) : id; if (n) n.pocket = items; },
      addPocketItem: (id, item) => { const n = typeof id === 'string' ? sys.byId.get(id) : id; if (n) { sys.actions.ensurePocket(n); n.pocket.unshift(item); } },
      witness: (desc, x, z, r, opts) => sys.social.witness(desc, x, z, r, opts),
      workCab(n,cab) {
        if (!cab) {
          if (!n.driving?.cab) return;
          n.driving=null;
          if (n.override || n.onBus || n.carried || n.life?.dead) return;
          n.hidden=false; n.goal=n.goalBlock=null; n.settled=false;
          sys.snapY(n); n._dirty=true;
          return;
        }
        if (n.driving?.cab===cab) return;
        sys.interruptConversation(n);
        sys.social.endChat(n); sys.routine.leave(n); sys.walker.stop(n);
        n.driving={cab}; n.hidden=true; n.speed=0; n.settled=false;
        n.goal=n.goalBlock=null;
      },
      resync: opts => opts?.load ? restoreJourneys(sys) : sys.resyncAll(),
      resumeGathering: ids => {
        // The restored timetable is already for the loaded day.
        sys.lastWorld = sys.ctx.time.worldSeconds; sys.lastDay = sys.ctx.time.day;
        sys.resyncAll(ids.map(id => sys.byId.get(id)).filter(Boolean));
      },
      planAll: () => sys.planAll(), toCounter: (id, place) => sys.routine.toCounter(typeof id === 'string' ? sys.byId.get(id) : id, place), replan: (id) => { const n = typeof id === 'string' ? sys.byId.get(id) : id; if (n) sys.planFor(n); },
      config: sys.config,
      choose: (id, kind, q) => { const n = typeof id === 'string' ? sys.byId.get(id) : id; return n ? sys.choices.ask(n, kind, q) : Promise.resolve(null); }, // the decision layer (choices.js), for LIVES
      recordDecision: (id, kind, choice, src, why, opts) => sys.decisions.record(typeof id === 'string' ? sys.byId.get(id) : id, kind, choice, src, why, opts),
      relation: (a, b) => sys.social.label(typeof a === 'string' ? sys.byId.get(a) : a, typeof b === 'string' ? sys.byId.get(b) : b),
      placeName: (id) => sys.placeName(id),
      serialize: () => sys.list.filter(n=>n.role!=='story'||n.memory.length||n.conversation||n._arr||n.phoneExchange||n.receipts||following(n)).map(n=>({
        id:n.id,mood:n.mood,walk:saveJourney(sys,n),decision:n.lastDecision,rel:n.relationshipWithPlayer,mem:n.memory.slice(-12),met:n.metPlayer,p:n.persona.backstory,
        conversation:n.conversation&&structuredClone(n.conversation),follow:saveFollow(n),
        receipts:n.receipts&&structuredClone(n.receipts),service:saveService(sys.ctx,n),
        arrangement:n._arr&&structuredClone(n._arr),phoneExchange:n.phoneExchange&&structuredClone(n.phoneExchange)
      })),
      load: data=>{
        // Abandon an old conversation before the restored people and memories
        // come into view. Ending it normally would award a bond and pass news.
        sys.social.discardChats?.();
        if(sys.decisions){sys.decisions.list.length=0;sys.decisions.counts={};}
        sys.loadedWalks=new Map((data||[]).filter(d=>d.walk).map(d=>[d.id,d.walk]));
        clearService(sys);
        sys.reactions.resetRain();
        for(const n of sys.list){
          delete n.conversation;
          delete n.receipts;
          delete n.lastDecision;
          delete n._trip;
          delete n._arr;
          delete n.phoneExchange;
          if(following(n))sys.setOverride(n,null);
        }
        for(const d of data||[]){
          const n=sys.byId.get(d.id);
          if(!n)continue;
          n.relationshipWithPlayer=d.rel??n.relationshipWithPlayer;
          n.memory=d.mem||n.memory;n.metPlayer=d.met||0;
          if(d.p)n.persona.backstory=d.p;
          n.mood=d.mood||'content';
          if(d.decision?.id===n.id){n.lastDecision=d.decision;sys.decisions?.list.push(d.decision);}
          if(d.conversation)n.conversation=structuredClone(d.conversation);
          if(d.receipts)n.receipts=restoreReceipts(d.receipts);
          if(d.service)loadService(sys.ctx,n,d);
          if(d.arrangement)n._arr=structuredClone(d.arrangement);
          if(d.phoneExchange)n.phoneExchange=structuredClone(d.phoneExchange);
          loadFollow(sys,n,d.follow);
        }
      },
    };
    return api;
  }
  _debug() {
    const sys = this;
    return {
      sys,
      summary: () => {
        const by = {}; const st = { hidden: 0, walking: 0, settled: 0, chatting: 0, waitingCross: 0, inside: 0 };
        for (const n of sys.list) {
          const k = n.onBus ? 'onBus' : n.queueStop ? `queue:${n.queueStop.id}` : n.inside ? `in:${n.at}` : n.goal?.place ? `→${n.goal.place}${n.settled ? '' : '*'}` : n.goal?.kind || 'none';
          by[k] = (by[k] || 0) + 1;
          if (n.hidden) st.hidden++; if (n.inside) st.inside++; if (n.speed > 0.1) st.walking++; if (n.settled) st.settled++; if (n.chatWith) st.chatting++; if (n.waitingCross) st.waitingCross++;
        }
        return { time: sys.ctx.time.clockString(), day: sys.ctx.time.weekday, n: sys.list.length, st, by };
      },
      who: (i) => { const n = sys.list[i] || sys.byId.get(i); if (!n) return null; return { id: n.id, name: n.name, age: n.age, job: n.job, mood: n.mood, traits: n.traits, at: n.at, goal: n.goal?.place, kind: n.goalBlock?.kind, hidden: n.hidden, pos: [n.position.x.toFixed(1), n.position.z.toFixed(1)], plan: n.plan?.map((b) => `${b.s.toFixed(1)}-${b.e.toFixed(1)} ${b.kind}@${b.place}`) }; },
      setTime: (h) => { sys.ctx.debug.setTime?.(h); sys.lastWorld = sys.ctx.time.worldSeconds; sys.resyncAll(); },
      near: (x, z, r = 30) => sys.list.filter((n) => !n.hidden && Math.hypot(n.position.x - x, n.position.z - z) < r).map((n) => `${n.name} (${n.age}) ${n.goalBlock?.kind || n.override?.type || ''} ${n.animMode}${n.chatWith ? ' chatting' : ''}${n.waitingCross ? ' kerb' : ''}`),
      pubCount: () => sys.list.filter((n) => n.at === 'pub' || n.goal?.place === 'pub' && Math.hypot(n.position.x - sys.ctx.layout.place('pub').entrance.x, n.position.z - sys.ctx.layout.place('pub').entrance.z) < 12).length,
      perf: () => ({ ...sys.perf, visible: sys.list.filter((n) => n.lodLevel > 0).length, full: sys.list.filter((n) => n.lodLevel === 2).length, calls: sys.ctx.stats?.drawCalls ?? 0 }),
      brain: () => ({ ...sys.ctx.brain.stats, provider: sys.ctx.brain.provider, mind: sys.mind.stats }),
      decide: () => ({ ...sys.decide.stats, recent: sys.decide.log?.slice(-10) || [] }),
      decisions: (n, f) => ({ ...sys.decisions.recent(n, f), choices: { ...sys.choices.stats, queued: sys.choices.queue.length }, reactions: { ...sys.reactions.stats }, jev: sys.ctx.life?.jev?.summary?.() }), obstacles: () => ({ ...sys.obstacle.stats }), fire: () => ({ ...sys.hazard.stats, active: sys.hazard.debug() }),
      // scene: what this person's prompt says is going on (npc/scene.js); say: one dialogue line to them, AI or offline
      scene: (id) => { const n = sys.byId.get(id) || sys.list[id]; return n ? sys.mind.worldState(n) : null; }, say: async (id, text) => { const n = sys.byId.get(id) || sys.list[id]; return n ? sys.mind.reply(n, text) : null; },
      hourly: () => sys.mind.hourly(), stuck: (opts) => runStuckDiag(sys, opts), routes: (opts) => routeAudit(sys, opts), // stuck/routes: stuckdiag.js
      kinds: () => {
        const out = {};
        for (const n of sys.list) { const k = n.override ? `override:${n.override.type}` : n.goalBlock?.kind || 'none'; const o = out[k] || (out[k] = { in: 0, walk: 0, out: 0, wait: 0 }); if (n.inside) o.in++; else if (n.waitingCross) o.wait++; else if (n.speed > 0.1 || (n.nav.path && !n.nav.arrived)) o.walk++; else o.out++; }
        return { t: sys.ctx.time.clockString(), d: sys.ctx.time.weekday, ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, `${v.in}in/${v.walk}walk/${v.out}out${v.wait ? `/${v.wait}kerb` : ''}`])) };
      },
      places: () => { const out = {}; for (const n of sys.list) { const k = n.inside ? n.at : n.at || (n.goal?.place ? `~${n.goal.place}` : '-'); if (/^res_/.test(k)) { out.homes = (out.homes || 0) + 1; continue; } out[k] = (out[k] || 0) + 1; } return out; },
      hotspot: (r = 20) => { const g = new Map(); for (const n of sys.list) { if (n.hidden || n.inside) continue; const k = `${Math.round(n.position.x / r)},${Math.round(n.position.z / r)}`; g.set(k, (g.get(k) || 0) + 1); } let best = null, bc = 0; for (const [k, c] of g) if (c > bc) { bc = c; best = k; } if (!best) return null; const [x, z] = best.split(',').map((v) => +v * r); return { x, z, count: bc }; },
      // stand a row of people at (x,z) facing +Z for close-up inspection
      lineup: (n = 8, x = 0, z = 0, gap = 1.1, start = 0, anim, yaw = 0) => {
        const out = [];
        for (const m of sys._lined || []) { sys.setOverride(m, null); }
        sys._lined = [];
        for (let i = 0; i < n; i++) { const npc = sys.list[(start + i) % sys.list.length]; npc.inside = false; npc.hidden = false; sys.setOverride(npc, { type: 'idle', at: { x: x + (i - (n - 1) / 2) * gap, z }, face: yaw }); npc.yaw = yaw; if (anim) npc.storyGesture = anim; sys._lined.push(npc); out.push(`${npc.name} ${npc.age} ${npc.jobKey}`); }
        return out;
      },
      // a crowd walking back and forth along a line
      parade: (n = 12, x0 = 0, z0 = 0, x1 = 20, z1 = 0, start = 0) => {
        for (let i = 0; i < n; i++) { const npc = sys.list[(start + i) % sys.list.length]; npc.inside = false; npc.hidden = false; const t = i / n; npc.position.set(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t + (i % 3 - 1) * 1.2); sys.setOverride(npc, { type: 'goTo', x: i % 2 ? x1 : x0, z: (i % 2 ? z1 : z0) + (i % 3 - 1) * 1.2, direct: true, run: i % 7 === 3 }); }
        return n;
      },
    };
  }
}

export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
