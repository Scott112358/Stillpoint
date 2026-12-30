// Prologue: the High Street, 7:38. Nell steps off the kerb, the bus comes, and time stops
// on its own for the first time. Teaches: look, walk, Move her, press play.
import { PROLOGUE as N } from './data/narration.js';
import { call, playerPos, distXZ, notify } from './util.js';
import { doubleDecker } from './props.js';

export class Prologue {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.L = this.ctx.layout.PROLOGUE;
    this.phase = 'idle'; this.t = 0; this.pt = 0; this.busV = null; this.fallbackBus = null;
    this.readIdx = 0; this.notYetT = 0; this.unreg = null; this.lane = this.ctx.layout.PROLOGUE.crossingPoint.z - this.ctx.layout.LANE_OFF;
    story.bus.on('time:play', (e) => this.onPlay(e));
    story.bus.on('story:carry', (e) => { if (!e.held && e.name === 'her' && this.phase === 'frozen') this.checkSafe(true); });
  }
  get nell() { return this.story.nell; }
  go(phase) { this.phase = phase; this.pt = 0; this.story.log('prologue', phase); this.story.flags.prologuePhase = phase; }

  start() {
    const { ctx, story, L } = this;
    story.prologueRunning = true; ctx.time.canPause = false;
    if (ctx.time.paused) ctx.time.setPaused(false, 'story');
    call(ctx.player, 'teleport', L.playerStart.x, L.playerStart.z, L.playerStart.facing);
    this.nell.setPos(L.nellStart.x, L.nellStart.z); this.nell.setRot(0);
    this.nell.hold(); // real npc: story override, stand still at the kerb
    // Establishing shot from the far pavement: you and Nell at the kerb, the High Street
    // running west toward where the bus will come from. The freeze cinematic replaces it.
    const ns = L.nellStart, cp = L.crossingPoint;
    call(ctx.player, 'cinematic', [
      { pos: { x: ns.x + 16, y: 6, z: cp.z + 8.6 }, look: { x: ns.x - 4, y: 1.2, z: ns.z }, dur: 0.01, hold: 2.2, cut: true },
      { pos: { x: ns.x + 7, y: 2.1, z: cp.z + 9.5 }, look: () => ({ x: ns.x - 16, y: 1.5, z: ns.z + 2 }), dur: 5, hold: 40 },
    ], { blend: true });
    story.narrator.say(N.intro, { priority: 2 });
    this.go('intro');
  }

  busFront() {
    const o = this.busV?.object3D || this.fallbackBus;
    if (!o) return -Infinity;
    return o.position.x + (this.busV?.vehicle?.half ?? 5.6);
  }
  spawnBus() {
    const { ctx, L } = this;
    const cp = L.crossingPoint;
    const opts = { from: { x: cp.x - 95, z: this.lane }, to: cp, dir: L.busFrom.dir, speed: 12, passThrough: true, ignorePedestrians: true, horn: true };
    try { this.busV = ctx.life?.scriptBus?.(opts) || null; } catch (e) { console.warn('[story] scriptBus failed', e); }
    if (!this.busV?.object3D) { // no life module: a plain node stands in for the bus (props.js), so the beats still time out
      this.busV = null;
      this.fallbackBus = doubleDecker(); this.fallbackBus.position.set(opts.from.x - 5.6, 0, this.lane); ctx.scene.add(this.fallbackBus);
    }
    this.story.log('prologue', `bus: ${this.busV ? 'life.scriptBus' : 'story fallback'}`);
  }

  update(dt) {
    if (this.phase === 'idle' || this.phase === 'done') { this._fallbackBusTick(); return; }
    const { ctx, story } = this; const nell = this.nell;
    this.t += dt; this.pt += dt; this.notYetT -= dt;
    this._fallbackBusTick();
    if (this.phase === 'intro') {
      nell.lookAt = { x: nell.position.x + 1, z: nell.position.z + 0.3 };
      if (this.pt > 1.2) { this.spawnBus(); this.go('approach'); }
    } else if (this.phase === 'approach') {
      const gap = this.L.crossingPoint.x - this.busFront();
      if (gap < 30 || this.pt > 16) {
        nell.lookAt = null;
        nell.walkTo(this.L.crossingPoint.x, this.lane - 0.6, { direct: true, speed: 1.9 });
        call(ctx.audio, 'play', 'horn', { x: this.L.crossingPoint.x, z: this.lane });
        this.go('step');
      }
    } else if (this.phase === 'step') {
      const nz = nell.position.z, gap = nell.position.x - this.busFront();
      if ((nz >= this.lane - 1.9 && gap < 7.5) || gap < 2.5 || this.pt > 10) {
        if (this.fallbackBus && gap > 9) this.fallbackBus.position.x = nell.position.x - 7 - 5.6;
        this.freeze();
      }
    } else if (this.phase === 'frozen') this.tutorial(dt);
    else if (this.phase === 'after') this.after(dt);
  }
  _fallbackBusTick() {
    const b = this.fallbackBus; if (!b) return;
    const sim = this.ctx.time.simDt;
    if (this.phase === 'approach' || this.phase === 'step' || this.phase === 'after' || this.phase === 'done') b.position.x += 12 * sim;
    if (b.position.x > this.L.crossingPoint.x + 160) { this.ctx.scene.remove(b); this.fallbackBus = null; }
  }

  freeze() {
    const { ctx, story } = this;
    ctx.bus.emit('story:crossing',{position:this.nell.position,bus:{x:this.busFront(),z:this.lane}});
    ctx.time.setPaused(true, 'story');
    this.go('frozen'); this.step = 0;
    this.freezePos = playerPos(ctx).clone ? playerPos(ctx).clone() : { ...playerPos(ctx) };
    story.quests.start('prologue', { silent: true, marker: this.nell.position });
    story.quests.track('prologue', () => (this.step >= 1 && this.step <= 2 ? { x: this.nell.position.x, z: this.nell.position.z } : null));
    story.narrator.say(N.freeze, { priority: 4, interrupt: true, replace: true }); story.narrator.say(N.look, { priority: 3 });
    const nl = this.ctx.layout.PROLOGUE.nellStart, cp = this.ctx.layout.PROLOGUE.crossingPoint;
    // a held beat on the frozen moment: from the far pavement, the bus front, her, the gap
    const np = this.nell.position, bf = this.busFront();
    const lookX = Number.isFinite(bf) ? (np.x + bf) / 2 : np.x - 3;
    call(ctx.player, 'cinematic', [
      { pos: { x: np.x + 5, y: 1.7, z: cp.z + 8 }, look: { x: lookX, y: 1.4, z: this.lane - 0.5 }, dur: 1.6, hold: 1.4 },
    ], { blend: true });
    void nl;
    // her interaction, above the npc module's own (priority 6)
    this.unreg = ctx.interact.register({
      id: 'story_prologue_nell', kind: 'story', radius: 2.8, height: 1.7, priority: 6,
      getPosition: (out) => out.copy(this.nell.position),
      actions: (c) => {
        if (this.phase !== 'frozen' || !c.time.paused || story.carry.held || this.step >= 3) return [];
        return [
          { key: 'F', label: 'Move her', run: () => this.pickUp() },
          { key: 'E', label: 'Read the moment', run: () => story.narrator.say(N.readMoment[this.readIdx++ % N.readMoment.length], { priority: 3, interrupt: true }) },
        ];
      },
    });
  }
  pickUp() {
    const story = this.story;
    story.carry.pick(this.nell.carryable('her', 'Put her down'));
    if (this.step < 2) this.setStep(2);
    if (!story.flags.carriedHint) { story.flags.carriedHint = 1; story.narrator.say(N.carrying, { priority: 3 }); }
  }
  setStep(i) {
    this.step = i; this.story.quests.step('prologue', i);
    const say = (l) => this.story.narrator.say(l, { priority: 3, replace: true });
    if (i === 1) say(N.walk);
    if (i === 2) say(N.move);
    if (i === 3) say(N.moved);
  }
  safe() {
    const p = this.nell.position; const L = this.ctx.layout;
    return !this.story.carry.held && !L.isOnRoad(p.x, p.z) && Math.abs(p.z - this.lane) > 2.4;
  }
  checkSafe(fromDrop) {
    if (this.safe()) { if (this.step < 3) this.setStep(3); return true; }
    if (fromDrop) this.story.narrator.say(N.putDownRoad, { priority: 2 });
    return false;
  }
  // The interaction picker also considers facing and occlusion. Distance alone is insufficient.
  canLift() {
    const p = this.ctx.player;
    return p?.promptTarget?.id === 'story_prologue_nell' && !!p.acts?.some(a => a.key === 'F');
  }
  get hint() {
    if (this.phase !== 'frozen' || this.step >= 3) return '';
    if (this.story.carry.held) return 'WALK TO THE PAVEMENT  ·  F TO PUT HER DOWN';
    if (this.canLift()) return 'F TO MOVE HER TO SAFETY';
    const keys = ['moveUp','moveLeft','moveDown','moveRight'].map(k => this.ctx.keys?.label?.(k)).join('') || 'WASD';
    return keys.toUpperCase() + ' OR ARROWS  ·  WALK UP TO HER';
  }
  tutorial() {
    const { ctx } = this;
    if (this.step === 0) {
      const moved = distXZ(playerPos(ctx), this.freezePos) > 2;
      if (moved || this.pt > 9) this.setStep(1);
    } else if (this.step === 1) {
      if (this.canLift() || this.story.carry.held) this.setStep(2);
    } else if (this.step === 2) {
      if (!this.story.carry.held) this.checkSafe(false);
    }
  }
  // Q while she is still in the road: refuse before time restarts at all (no play/pause flicker), and say why.
  refusesPlay() {
    if (this.phase !== 'frozen' || !this.ctx.time.paused || this.safe()) return false;
    if (this.story.carry.held) {
      if (this.notYetT <= 0) {
        this.story.narrator.say(['First, put her down on the pavement.'], { priority: 4, interrupt: true });
        this.notYetT = 5;
      }
      return true;
    }
    if (this.notYetT <= 0) { this.story.narrator.say(N.notYet, { priority: 4, interrupt: true }); this.notYetT = 5; }
    return true;
  }
  onPlay(e) {
    if (this.phase !== 'frozen' || e.reason === 'story' || e.reason === 'load') return;
    const { ctx, story } = this;
    if (story.carry.held) story.carry.drop();
    if (!this.safe()) {
      // Not yet. The stillness holds until she's out of the road.
      queueMicrotask(() => ctx.time.setPaused(true, 'story'));
      if (this.notYetT <= 0) { story.narrator.say(N.notYet, { priority: 4, interrupt: true }); this.notYetT = 5; }
      return;
    }
    this.go('after'); this.afterBeat = 0;
    this.unreg?.(); this.unreg = null;
    story.narrator.clear?.(); ctx.ui?.clearSubtitles?.();
    story.quests.complete('prologue');
    call(this.busV, 'resume');
  }
  after() {
    const { ctx, story } = this; const nell = this.nell; const b = this.afterBeat;
    const at = (t) => this.pt >= t && this.afterBeat < t + 0.001 && ((this.afterBeat = t + 0.001), true);
    if (at(0.5)) { nell.stop(); nell.face(nell.position.x - 3, this.lane); nell.say('Whoa—!', 2.5); call(ctx.audio, 'play', 'whoosh'); }
    if (at(2.2)) { nell.face(playerPos(ctx).x, playerPos(ctx).z); nell.say("...That was close. Lucky, eh?", 4); story.narrator.say(N.after, { priority: 3, replace: true }); }
    if (at(6.5)) nell.say(story.scripted === false ? "I'm Nell. Blimey, I need a sit down." : "I'm Nell. Kettle & Crumb, just behind you. Come by sometime. I owe the universe a coffee.", 6);
    if (at(12)) {
      const d = story.door('cafe');
      nell.release(); nell.walkTo(d.x, d.z);
      this.finish();
    }
    void b;
  }
  finish() {
    const { ctx, story } = this;
    ctx.time.canPause = true;
    story.flags.prologueDone = 1; story.flags.metNell = 1;
    story.quests.complete('prologue');
    story.narrator.say(N.unlock, { priority: 2 });
    if(ctx.settings?.get?.('tips')===false)call(ctx.ui, 'toast', 'Press ' + (ctx.keys?.label?.('pause') || 'Q') + ' to stop time. Whenever you like.', { kind: 'hint', secs: 8 });
    call(ctx.npcs, 'remember', 'nell', 'Nearly got hit by the 7:38 bus on the High Street. I don’t know how I got clear. Pure luck.');
    story.prologueRunning = false;
    this.go('done');
    setTimeout(() => call(this.busV, 'release'), 8000);
    story.arc.afterPrologue();
  }
  skip() {
    const { ctx, story } = this;
    ctx.time.canPause = true; story.prologueRunning = false;
    story.flags.prologueDone = 1; story.flags.metNell = 1;
    const q = story.quests.get('prologue'); if (q) { q.state = 'done'; q.steps.forEach((s) => (s.done = true)); story.quests.dirty = true; }
    this.go('done');
    story.arc.afterPrologue({ silent: true });
  }
  dispose() { this.unreg?.(); if (this.fallbackBus) this.ctx.scene.remove(this.fallbackBus); }
}
