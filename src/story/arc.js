import {deferredPub} from '../phones/meeting-hazards.js';
// The long arc: acts (Gift → Habit → Distance → Stillpoint), Nell's relationship quests,
// the "Her Voice" turn, and finale gating. Content lives in data/*.
import { NELL, NELL_SCENES } from './data/dialogue.js';
import { ACTS } from './data/narration.js';
import { call, clamp, frontage, inWindow, notify, playerPos, DAY, HOUR } from './util.js';
import { chalkMark } from './props.js';
import { finishingVisit } from '../npc/visit.js';

const NELL_READ = {
  1: ['She is halfway through a yawn.', 'In her head: a picture book about a gull who is afraid of heights.'],
  2: ['She is about to tell you something. She has been working up to it all day.', 'In her head: they really listen. Nobody really listens.'],
  3: ['She is mid-sentence. You have forgotten the start of it.', 'In her head: where do you go?'],
  4: ['She is laughing. You stand inside the laugh and cannot hear it.'],
};

export class Arc {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.t = 0; this.goalKey = ''; this.readIdx = 0; this.voiceT = 0;
    const s = story;
    s.ctx.interact.register({
      id: 'story_nell', kind: 'story', npc: s.nell.handle, radius: 2.6, height: 1.7, priority: 4,
      getPosition: (out) => out.copy(s.nell.position),
      actions: (c) => this.nellActions(c),
    });
  }
  get flags() { return this.story.flags; }
  get Q() { return this.story.quests; }

  setAct(n, { silent = false } = {}) {
    const s = this.story; if (n <= s.act) return;
    s.act = n; this.flags.act = n;
    s.bus.emit('story:act', { act: n });
    s.log('act', `Act ${n}`);
    if (silent) return;
    const a = ACTS[n];
    if (typeof this.ctx.ui?.titleCard === 'function') call(this.ctx.ui, 'titleCard', a.title, '', 3.5); else notify(this.ctx, 'act', a.title);
    s.narrator.say(a.lines, { priority: 2 });
  }

  afterPrologue({ silent = false } = {}) {
    this.setAct(1, { silent: silent || !this.story.scripted });
    if (!this.story.scripted) return;
    this.Q.start('nell_cafe', { silent, marker: frontage(this.ctx, 'cafe', 2.5, 1.4) });
    this.story.mystery.arm();
  }

  // Every place Nell can stand (hand-placed: test/storysweep.cjs checks each is walkable and reachable).
  spots() {
    const ctx = this.ctx, L = ctx.layout, pe = this.story.pierEnd(), park = L.OUTDOOR_PLACES.find((p) => p.id === 'park').center;
    return {
      prom: { x: -20, z: (L.PROMENADE.z0 + L.PROMENADE.z1) / 2 + 6 }, // on the promenade, north of the sea wall (SEA_Z)
      home: { ...this.story.door('nell_home'), hidden: true },
      pier: { x: pe.x + 1.5, z: pe.z - 5 }, pub: frontage(ctx, 'pub', 3, 1.6), cafe: frontage(ctx, 'cafe', 2.5, 1.4),
      park: { x: park.x + 8, z: park.z + 12 },
    };
  }
  // Where Nell should be right now.
  nellSpot() {
    const h = this.ctx.time.hour, Q = this.Q, S = this.spots(), at = (k) => ({ ...S[k], key: k });
    if (Q.isActive('voice') || Q.isActive('nell_far')) return inWindow(h, 8, 22) ? at('prom') : at('home');
    if (Q.isActive('nell_pier') && inWindow(h, 17, 21.5)) return at('pier');
    if (inWindow(h,18,23.5)) {
      if(deferredPub(this.ctx)||this.ctx.life?.dispatch?.fx?.closed?.('pub'))return at('home');
      if(Q.isActive('nell_pub'))return at('pub');
    }
    if (inWindow(h, 7, 17)) return at('cafe');
    if (inWindow(h, 17, 19)) return at('park');
    if (inWindow(h, 19, 23)) return at('pub');
    return at('home');
  }
  placeNell() {
    const s = this.story, nell = s.nell;
    if (s.prologueRunning || s.inScene || s.ending || s.carry.held?.actor === nell || this.voiceScene) return;
    const actor=nell.handle;
    if (actor?.talkingToPlayer||actor?.override?.type==='follow'||actor?.override?.plan||actor?.override?.hazard||actor?._hzHold) return;
    if (actor&&(finishingVisit(this.ctx,actor)||this.ctx.commitments?.busy?.(actor))) return;
    if (this.ctx.time.paused) return;
    const spot = this.nellSpot(); const p = nell.position; const pp = playerPos(this.ctx);
    const far = (q) => Math.hypot(q.x - pp.x, q.z - pp.z) > 45;
    if (spot.key !== this.goalKey) {
      this.goalKey = spot.key;
      if (nell.isReal) { nell.walkTo(spot.x, spot.z); return; }
    }
    if (Math.hypot(p.x - spot.x, p.z - spot.z) > 2.5) {
      if (!nell.isReal && far(p) && far(spot)) { nell.stop(); nell.setPos(spot.x, spot.z); }
      else if (!nell.moving) nell.walkTo(spot.x, spot.z);
    }
    if (!nell.isReal) nell.setVisible(!(spot.hidden && Math.hypot(p.x - spot.x, p.z - spot.z) < 3));
    if (!nell.moving) nell.lookAt = pp;
  }

  // Which scene would talking to Nell start now?
  pendingScene() {
    const Q = this.Q, h = this.ctx.time.hour, k = this.goalKey;
    const actor=this.story.nell.handle;
    if(Q.isActive('nell_pub')&&deferredPub(this.ctx))return null;
    if(actor?.inside&&actor.settled&&actor.at===this.ctx.world?.playerIndoors){
      if(actor.at==='cafe'&&Q.isActive('nell_cafe')&&inWindow(h,7,17))return 'cafe';
      if(actor.at==='pub'&&Q.isActive('nell_pub')&&inWindow(h,18,23.5))return 'pub';
    }
    const sp = this.nellSpot(); if (sp.key !== k || Math.hypot(sp.x - this.story.nell.position.x, sp.z - this.story.nell.position.z) > 6) return null;
    if (Q.isActive('nell_cafe') && k === 'cafe') return 'cafe';
    if (Q.isActive('nell_pub') && k === 'pub' && inWindow(h, 18, 23.5)) return 'pub';
    if (Q.isActive('nell_pier') && k === 'pier') return 'pier';
    if (Q.isActive('nell_far') && k === 'prom') return 'far';
    return null;
  }
  nellActions(c) {
    const s = this.story;
    if (s.prologueRunning && !c.time.paused && !s.carry.held) return [{ key: 'E', label: 'Talk to Nell', run: () => s.narrator.say('She is still catching her breath. Give her a second.', { priority: 2 }) }];
    if (s.prologueRunning || s.ending || s.inScene || s.carry.held) return [];
    if (c.time.paused) {
      return [
        { key: 'E', label: 'Read the moment', run: () => { const L = NELL_READ[s.act] || NELL_READ[1]; s.narrator.say(L[this.readIdx++ % L.length], { priority: 2 }); } },
        { key: 'G', label: 'Stay in this moment (a week)', run: () => this.stareAtNell() },
      ];
    }
    const sc = s.scripted === false ? null : this.pendingScene();
    if (sc) return [{ key: 'E', talk: true, label: 'Talk to Nell', run: () => this.openNell(sc) }];
    if (!s.nell.isReal) return [{ key: 'E', label: 'Talk to Nell', run: () => this.openNell('chat') }];
    return []; // the npc module's own Talk takes over
  }
  stareAtNell() {
    const s = this.story;
    this.ctx.time.liveWhilePaused(7 * DAY); call(this.ctx.player, 'liveJump', 7 * DAY);
    this.flags.staredAtNell = (this.flags.staredAtNell || 0) + 1;
    s.narrator.say(this.flags.staredAtNell === 1 ? ['You look at her for a week.', 'She is mid-blink the whole time.'] : ['Another week. You know every freckle now.', 'You still cannot remember what her voice sounds like when she says your name.'].slice(0, this.flags.staredAtNell > 3 ? 2 : 1), { priority: 2 });
  }

  nellContext() {
    const s = this.story, f = this.flags;
    const stage = s.quests.isDone('nell_pier') ? 'serious relationship' : s.quests.isDone('nell_pub') ? 'dating' : s.quests.isDone('nell_cafe') ? 'getting to know each other' : 'near-stranger';
    const lines = [`Relationship stage with the player: ${stage}.`];
    if (s.act >= 2) lines.push('They are the best listener you have ever met; they always think before they answer.');
    if (s.act >= 3) lines.push('Lately they seem far away. They flinch at loud noise and forget things you told them. It frightens you a little.');
    const mem = s.nell.handle?.memory; if (Array.isArray(mem) && mem.length) lines.push(`Things you remember: ${mem.slice(-5).map((m) => (typeof m === 'string' ? m : m.text)).join(' | ')}`);
    if (f.datePauses > 3) lines.push('You have noticed they sometimes go very still before answering, as if listening to something far away.');
    return lines.join('\n');
  }

  openNell(key) {
    const s = this.story; const script = NELL_SCENES[key];
    const qid = key === 'chat' ? null : `nell_${key}`;
    if (qid) this.Q.step(qid, 1);
    s.scenes.open({
      id: `nell_${key}`, actor: s.nell, persona: NELL.persona, secret: NELL.secret, script, title: 'Nell', portraitColor: NELL.portraitColor,
      minExchanges: key === 'chat' ? 1 : script.beats.length,
      degrade: () => (s.act >= 3 ? clamp(s.distance * 0.5, 0, 0.45) : 0),
      extraNotes: () => this.nellContext(),
      onExchange: (sc, { considered }) => {
        if (considered) {
          this.flags.datePauses = (this.flags.datePauses || 0) + 1;
          if (this.flags.datePauses === 1 || this.flags.datePauses % 4 === 0) call(this.ctx.npcs, 'remember', 'nell', 'They went quiet before answering, then said exactly the right thing. So thoughtful.');
        } else this.flags.connection = clamp((this.flags.connection || 0) + 0.03, 0, 0.5);
        if (key === 'pier' && sc.exchanges === 2) {
          if (considered) { this.ctx.time.liveWhilePaused(90 * DAY); s.narrator.say(['You think about it for three months.', 'For her, you answered in a second.'], { priority: 2 }); }
          else s.narrator.say(['You answer straight away.', 'It surprises you both.'], { priority: 2 });
        }
      },
      onDone: () => {
        if (!qid) return;
        this.Q.complete(qid);
        this.flags[qid] = 1; this.flags[`${qid}At`] = this.ctx.time.worldSeconds;
        if (script.remember) call(this.ctx.npcs, 'remember', 'nell', script.remember);
        this.afterNellScene(key);
      },
    });
  }
  afterNellScene(key) {
    const s = this.story;
    if (key === 'cafe') { s.flags.nextNell = 'pub'; }
    if (key === 'far') s.narrator.say(['She walks home. You walk beside her.', 'Every footstep is a slammed door.'], { priority: 1 });
  }

  // Called a few times a second.
  update(dt) {
    const s = this.story; if (!s.flags.prologueDone || s.ending) return;
    this.placeNell();
    if (s.scripted === false) return;
    this.t -= dt;
    if (this.voiceScene) this.voiceTick(dt);
    if (this.t > 0) return; this.t = 0.5;
    const Q = this.Q, f = this.flags, t = this.ctx.time, dy = t.driftYears;
    // quest step: "find her" → "talk to her"
    for (const id of ['nell_cafe', 'nell_pub', 'nell_pier', 'nell_far']) if (Q.isActive(id)) {
      const where=id.slice(5),ready=this.pendingScene()===where;
      if(id==='nell_pub'&&deferredPub(this.ctx)){Q.setMarker(id,null);continue;}
      Q.setMarker(id,ready?s.nell.position:this.spots()[where==='far'?'prom':where]);
      if(ready&&s.nell.distToPlayer()<10)Q.step(id,1);
    }
    // unlocks
    if (Q.isDone('nell_cafe') && Q.state('nell_pub') === 'hidden') { Q.start('nell_pub'); call(this.ctx.ui, 'toast', 'Nell: "The Stopped Clock. Evenings. Don’t make me drink the red alone."', { kind: 'message', secs: 6 }); }
    if (Q.isDone('nell_pub') && Q.state('nell_pier') === 'hidden' && s.act >= 2 && t.worldSeconds - (f.nell_pubAt || 0) > 4 * HOUR) { Q.start('nell_pier'); call(this.ctx.ui, 'toast', 'Nell: "Pier? Sunset? I’ll bring chips. You bring your face."', { kind: 'message', secs: 6 }); }
    if (s.act >= 3 && Q.isDone('nell_pier') && Q.state('nell_far') === 'hidden') Q.start('nell_far');
    // acts
    if (s.act < 2 && Q.isDone('nell_cafe') && (Q.isDone('nell_pub') || (f.playerPauses || 0) >= 25 || t.driftSeconds >= 30 * DAY)) this.setAct(2);
    if (s.act === 2 && ((Q.isDone('nell_pier') && dy >= 1) || dy >= 25)) this.setAct(3);
    // her voice: deep in the distance, long enough in the stillness
    if (s.act >= 3 && Q.state('voice') === 'hidden' && dy >= 100 && (f.eliasVisits || 0) >= 3 && !s.inScene && !s.stillness.busy) {
      Q.start('voice', { silent: true });
      s.narrator.say(t.paused ? ['One day, you realise you can\u2019t remember her voice.', 'So you press play.'] : ['One day, you realise you can\u2019t remember her voice.'], { priority: 4, ttl: 12000 });
    }
    if (Q.isActive('voice')) { Q.setMarker('voice', s.nell.position); if (!t.paused) Q.step('voice', 1); if (!t.paused && s.nell.distToPlayer() < 9 && !this.voiceScene && !s.inScene) this.startVoice(); }
    // finale
    if (Q.state('finale') === 'hidden' && (f.eliasVisits || 0) >= 3 && Q.isDone('nell_pier') && (s.act < 3 || Q.isDone('voice'))) {
      Q.start('finale', { marker: s.mystery.eliasSpot() }); this.setAct(4);
    }
  }

  // "She's laughing at something you said a thousand years ago."
  startVoice() {
    const s = this.story; const v = this.voiceScene = { t: 0, beat: 0 };
    s.nell.stop(); s.nell.face(playerPos(this.ctx).x, playerPos(this.ctx).z);
    call(this.ctx.audio, 'play', 'laugh', { voiceSeed: 'nell' });
    s.nell.say('Ha! Hahaha \u2014 oh, stop it \u2014', 4);
    const yrs = Math.max(100, Math.round(this.ctx.time.driftYears / 50) * 50);
    const words = { 100: 'a hundred', 150: 'a hundred and fifty', 200: 'two hundred', 250: 'two hundred and fifty', 300: 'three hundred', 500: 'five hundred' };
    s.narrator.say([`She's laughing at something you said ${yrs >= 1000 ? 'a thousand' : words[yrs] || yrs.toLocaleString('en-GB')} years ago.`, "And you don't recognise the sound.", 'Too loud.', 'Too fast.'], { priority: 4 })
      .then(() => { if (this.voiceScene === v) this.voicePause(v); });
  }
  voicePause(v) {
    const s = this.story; v.beat = 1; v.t = 0;
    this.ctx.time.setPaused(true, 'story');
    s.narrator.say('Pause.', { priority: 4 });
    // Elias has been here, in the stillness, at your feet.
    const p = playerPos(this.ctx); const m = chalkMark('IT HAPPENED TO ME TOO. COME UP. \u2014 E', { size: 3.6 });
    m.position.set(p.x + 1.6, s.groundY(p.x + 1.6, p.z + 1.6) + 0.03, p.z + 1.6); this.ctx.scene.add(m); s.mystery.extraMarks.push(m);
  }
  voiceTick(dt) {
    const v = this.voiceScene; v.t += dt;
    if (v.beat === 0 && v.t > 40) this.voicePause(v); // safety: narration never finished
    if (v.beat === 1 && v.t > 3) {
      this.voiceScene = null;
      this.Q.complete('voice'); this.flags.voiceLost = 1;
      call(this.ctx.npcs, 'remember', 'nell', 'I laughed at something they said and they looked at me like I was a stranger. Then they were just... gone, behind their eyes.');
    }
  }
  serialize() { return { goalKey: this.goalKey }; }
}

