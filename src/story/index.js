// STILLPOINT — story module: narrative, quests, world events, endings.
//   prologue.js   the bus, the girl, the first pause (tutorial)
//   arc.js        acts I–IV, Nell's relationship quests, "Her Voice", finale gating
//   mystery.js    chalk in the stillness → Elias Venn, the Watchmaker; the finale talk
//   stillness.js  ways to spend lived time inside a pause (drift sources)
//   endings.js    Stillpoint / Present / Balance + credits
//   events/*      side quests and random world events (scheduler + kit)
//   narrator.js   subtitle queue + drift/behaviour narration director
//   data/*        all text: narration, quests, dialogue, events
import { Actor } from './actors.js';
import { Arc } from './arc.js';
import { Carry } from './carry.js';
import { installDebug } from './debug.js';
import { Endings } from './endings.js';
import { Events } from './events/scheduler.js';
import { Mystery } from './mystery.js';
import { Narrator, Director } from './narrator.js';
import { Prologue } from './prologue.js';
import { QuestBook } from './quests.js';
import { SceneRunner } from './scenes.js';
import { Stillness } from './stillness.js';
import { NELL } from './data/dialogue.js';
import { MAIN, MYSTERY, SIDE } from './data/quests.js';
import { call, clamp, door, groundY, playerPos, distXZ } from './util.js';

class Story {
  constructor(ctx) {
    this.ctx = ctx; this.bus = ctx.bus; this.qp = ctx.qp;
    this.scripted = this.qp('storyquests', '0') === '1';
    this.flags = {}; this.act = 0; this.ending = null; this.inScene = false; this.prologueRunning = false;
    this.actors = []; this._log = []; this.distance = 0; this.begun = false; this.loaded = false; this._mt = 0;
    this.uiReal = !!ctx.ui && !ctx.ui.failed && 'dialogueOpen' in ctx.ui;
  }
  init() {
    const ctx = this.ctx;
    this.narrator = new Narrator(this); this.director = new Director(this);
    this.quests = new QuestBook(this);
    for (const q of [...MAIN, ...MYSTERY]) this.quests.define(q);
    for (const [id, q] of Object.entries(SIDE)) this.quests.define({ id: `ev_${id}`, kind: ['busker', 'wedding', 'football', 'comeback'].includes(id) ? 'moment' : 'side', ...q });
    this.carry = new Carry(this); this.scenes = new SceneRunner(this);
    const ns = ctx.layout.PROLOGUE.nellStart;
    this.nell = new Actor(this, { ...NELL, storyNotes: this.scripted ? NELL.storyNotes : undefined, x: ns.x, z: ns.z }, { x: ns.x, z: ns.z, rotY: 0 });
    this.actors.push(this.nell);
    this.mystery = this.scripted ? new Mystery(this) : null; this.arc = new Arc(this); this.stillness = new Stillness(this);
    this.events = new Events(this); this.endings = new Endings(this); this.prologue = new Prologue(this);
    // Pausing is a gift the prologue gives you; until then it is locked.
    if (this.qp('skipprologue', '0') !== '1') ctx.time.canPause = false;
    if (this.scripted) this.bus.on('time:pause', () => this.mystery.onPause());
    this.bus.on('game:start', (e) => { const cont = e?.continued || e?.mode === 'continue'; if (cont) setTimeout(() => this.begin(), 1500); else this.begin(); });
    this.bus.on('game:loaded',()=>this.events.resume());
    this.bus.on('game:ready', () => { if (this.qp('notitle', '0') === '1' || !this.uiReal) setTimeout(() => this.begin(), 300); });
    // Keep a little memory of what the player does with others' dialogue (habit act)
    this.bus.on('npc:dialogueEnd', (e) => { if (e?.npc?.id === 'nell') this.flags.talkedNell = (this.flags.talkedNell || 0) + 1; });
    installDebug(this);
    this.log('init', `story ready (npc ${this.nell.isReal ? 'real' : 'fallback'}, ui ${this.uiReal ? 'real' : 'stub'})`);
  }
  begin() {
    if (this.begun || this.loaded) return; this.begun = true;
    if (this.qp('skipprologue', '0') === '1') this.prologue.skip(); else this.prologue.start();
  }

  // ── helpers used across files ──
  log(kind, text) { this._log.push({ kind, text, t: +this.ctx.time.worldSeconds.toFixed(0) }); if (this._log.length > 400) this._log.splice(0, 100); if (this.qp('storylog', '0') === '1') console.log(`[story:${kind}] ${text}`); }
  pp() { return playerPos(this.ctx); }
  groundY(x, z) { return groundY(this.ctx, x, z); }
  door(id) { return door(this.ctx, id); }
  pierMid() { const w = this.ctx.world?.pier; if (w && Number.isFinite(w.x0)) return { x: (w.x0 + w.x1) / 2, z: w.z0 + 70 }; const c = this.ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'pier').center; return { x: c.x, z: c.z }; }
  // the pier head, west side of the pavilion: the sunset end
  pierEnd() { const h = this.ctx.world?.pier?.head; if (h && Number.isFinite(h.x0)) return { x: h.x0 + 4, z: (h.z0 + h.z1) / 2 }; const c = this.ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'pier').center; return { x: c.x, z: c.z + 30 }; }
  nearPlace(id, r) { return distXZ(this.pp(), this.door(id)) < r; }
  dangerNear() { return this.events.live().some((e) => e.def.kind === 'bad' && distXZ(this.pp(), e.at) < 45); }

  update(dt) {
    if (this.ctx.time.hold) return; // menus hold the story too
    this.narrator.update(dt);
    this.director.update(dt);
    this.prologue.update(dt);
    this.arc.update(dt);
    this.mystery?.update(dt);
    this.events.update(dt);
    this.carry.update(dt);
    for (const a of this.actors) a.update(dt);
    this.quests.update(dt);
    // distance: how far away you are from the present (0..1). Drift pushes it up; unpaused connection pulls it down.
    const dy = this.ctx.time.driftYears;
    this.flags.connection = Math.max(0, (this.flags.connection || 0) - dt * 0.00002);
    this.distance = clamp(Math.log10(1 + dy * 4) / 3.1 - (this.flags.connection || 0), 0, 1);
    if (this.overlayTick && (this._mt -= dt) <= 0) { this._mt = 0.2; this.overlayTick(0.2); }
  }

  // Everything a load must not inherit from the session before it: a held carry, a half-played voice scene,
  // a pending choice or stillness, the cached Nell goal and any cinematic that still holds the controls.
  resetTransient() {
    const ctx = this.ctx;
    if (this.carry.held) this.carry.drop();
    this.arc.voiceScene = null; this.arc.goalKey = '';
    if (this.mystery) this.mystery.choosing = false;
    this.stillness.busy = false;
    this.nell.carried = false; this.nell.lookAt = null;
    call(ctx.player, 'skipCinematic'); call(ctx.ui, 'letterbox', false);
  }

  // True while the pause key must do nothing: a stillness or ending is playing, or the prologue is holding the stillness.
  pauseDenied() { return this.stillness.busy || !!this.endings.playing || this.prologue.refusesPlay(); }

  serialize() {
    // Nell has a story schedule and is outside the ordinary household roster.
    const n=this.nell?.handle;
    const nell=n&&this.flags.prologueDone&&!this.ending?{
      x:n.position.x,z:n.position.z,yaw:n.yaw,needs:{...n.needs},mood:n.mood
    }:undefined;
    return { v: 1, nell, act: this.act, ending: this.ending, flags: JSON.parse(JSON.stringify(this.flags)), quests: this.quests.serialize(), events: this.events.serialize() };
  }
  load(s) {
    if (!s || !s.flags) return false;
    const ctx = this.ctx;
    this.loaded = true; this.begun = true;
    if (this.prologueRunning) { this.prologueRunning = false; if (ctx.time.paused) ctx.time.setPaused(false, 'story'); }
    this.resetTransient();
    this.events.cancelAll(true); this.scenes.close(); this.narrator.clear();
    this.flags = s.flags; this.act = s.act || 1;
    this.events.load(s.events,s.quests); this.quests.load(s.quests);
    if (this.flags.prologueDone) { this.prologue.go('done'); this.mystery?.arm(); }
    ctx.time.canPause = !this.flags.powerGone && !!this.flags.prologueDone;
    this.ending = s.ending || null; // a save without an ending must clear one from the session before it
    const n=this.nell?.handle, d=s.nell;
    if(n&&d&&this.flags.prologueDone&&!this.ending&&Number.isFinite(d.x)&&Number.isFinite(d.z)){
      this.nell.stop();
      this.nell.setPos(d.x,d.z);
      if(Number.isFinite(d.yaw))this.nell.setRot(d.yaw);
      if(d.needs&&n.needs)Object.assign(n.needs,d.needs);
      if(d.mood)n.mood=d.mood;
    }
    if (!this.ending) this.endings.reset();
    else if (this.ending === 'stillpoint' && !ctx.time.paused) ctx.time.setPaused(true, 'story');
    if (!this.flags.prologueDone) { this.loaded = false; this.begun = false; this.begin(); }
    this.log('load', `act ${this.act}`);
    return true;
  }
}

export async function init(ctx) {
  const story = new Story(ctx);
  story.init();
  // Public API (ARCHITECTURE.md): quests list, start/complete, flags, act, endings, serialize/load.
  return {
    update: (dt) => story.update(dt),
    get quests() { return story.quests.visible(); },
    get flags() { return story.flags; },
    get act() { return story.act; },
    get distance() { return story.distance; },
    get ending() { return story.ending; },
    get rescueHint() { return story.prologue.hint; },
    get carrying() { return story.carry.held; },
    get inScene() { return story.inScene; }, get prologueRunning() { return story.prologueRunning; }, // the ui stays out of the way of both
    endings: story.scripted ? ['stillpoint', 'present', 'balance'] : [],
    start(id) { return story.events.defs.has(id) ? !!story.events.trigger(id) : !!story.quests.start(id); },
    complete(id) { if (story.scripted || id === 'prologue') story.quests.complete(id); },
    playEnding(kind) { return story.endings.play(kind); },
    narrate(lines, opts) { return story.narrator.say(lines, opts); },
    serialize() { return story.serialize(); },
    load(s) { return story.load(s); },
    pauseDenied() { return story.pauseDenied(); },
    begin() { story.begin(); },
    _story: story,
  };
}


