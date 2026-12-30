// The mystery: chalk that only exists in the stillness, leading to Elias Venn, the Watchmaker,
// who only moves while the world is stopped. Also hosts the finale conversation.
import { ELIAS, ELIAS_VISITS, ELIAS_FINALE, ELIAS_WAXWORK } from './data/dialogue.js';
import { STILLNESS } from './data/narration.js';
import { Actor } from './actors.js';
import { chalkMark } from './props.js';
import { call, frontage, playerPos, playerFwd, YEAR } from './util.js';

const MARKS = [
  { id: 'feet', text: 'YOU TOO?', clock: true, read: ['YOU TOO?', 'Chalk. Fresh. Somebody wrote this while the world was stopped.', 'Underneath, a little clock face. Seven thirty-eight.'] },
  { id: 'pub', place: 'pub', along: -4, text: 'WHO DO YOU THINK NAMED IT?', read: ['WHO DO YOU THINK NAMED IT?', 'The Stopped Clock. Somebody thinks they are funny.'] },
  { id: 'park', park: true, text: 'I NAMED THE DUCKS. ALL OF THEM.', read: ['I NAMED THE DUCKS. ALL OF THEM.', 'The nearest duck is mid-quack. It looks like a Gerald.'] },
  { id: 'bank', place: 'bank', along: 5, text: "THEY NEVER NOTICE. DO THEY?", read: ["THEY NEVER NOTICE. DO THEY?", 'No. They never do.'] },
  { id: 'library', place: 'library', along: 4, text: "I READ THEM ALL. IT DIDN'T HELP.", read: ["I READ THEM ALL. IT DIDN'T HELP.", 'The handwriting is getting shakier. Or older.'] },
  { id: 'tower', place: 'townhall', along: 4, text: 'UP HERE.', read: ['UP HERE.', "The arrow points at the clockmaker's waxwork in the doorway.", 'Its eyes are looking at you.'] },
];
const GATES = [() => true, (s) => s.quests.isDone('nell_cafe'), (s) => s.quests.isDone('nell_pub'), (s) => s.quests.isDone('nell_pier')];

export class Mystery {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.marks = []; this.extraMarks = []; this.alpha = 0; this.armed = false; this.wax = 0;
    const spot = this.eliasSpot();
    this.elias = new Actor(story, ELIAS, { livesInPause: true, x: spot.x, z: spot.z, rotY: spot.rot });
    story.actors.push(this.elias);
    this.ctx.interact.register({
      id: 'story_elias', kind: 'story', radius: 2.8, height: 1.8, priority: 5,
      getPosition: (out) => out.copy(this.elias.position), actions: (c) => this.eliasActions(c),
    });
  }
  get flags() { return this.story.flags; }
  eliasSpot() {
    const t = this.ctx.world?.landmarks?.clocktower;
    const dr = Array.isArray(t?.door) ? { x: t.door[0], z: t.door[2] } : t?.door;
    if (dr && Number.isFinite(dr.x) && Number.isFinite(t.x)) {
      // the Watchmaker's door at the foot of the tower; he stands on the step, facing out
      const dx = dr.x - t.x, dz = dr.z - t.z, d = Math.hypot(dx, dz) || 1;
      return { x: dr.x + (dx / d) * 0.7, z: dr.z + (dz / d) * 0.7, rot: Math.atan2(dx, dz) };
    }
    const f = frontage(this.ctx, 'townhall', 0, 0.9); return { x: f.x, z: f.z, rot: f.facing ?? -Math.PI / 2 };
  }

  // Called after the prologue: pre-place the fixed marks (still invisible outside the pause).
  arm() {
    if (this.armed) return; this.armed = true;
    const L = this.ctx.layout;
    for (let i = 1; i < MARKS.length; i++) {
      const d = MARKS[i]; let p;
      if (d.park) { const c = L.OUTDOOR_PLACES.find((o) => o.id === 'park').center; p = { x: c.x + 6, z: c.z + 10 }; }
      else p = frontage(this.ctx, d.place, d.along, 2.2);
      this.addMark(i, p);
    }
    if (this.flags.chalkFeet) this.addMark(0, this.flags.chalkFeet);
    this.aim();
  }
  addMark(i, p) {
    const d = MARKS[i]; const mesh = chalkMark(d.text, { clock: d.clock, arrow: i < MARKS.length - 1 });
    mesh.position.set(p.x, this.story.groundY(p.x, p.z) + 0.025, p.z);
    this.ctx.scene.add(mesh);
    const m = { i, def: d, mesh, x: p.x, z: p.z };
    m.unreg = this.ctx.interact.register({
      id: `story_chalk_${d.id}`, kind: 'story', radius: 2.6, height: 0.3, priority: 4,
      getPosition: (out) => out.set(m.x, mesh.position.y, m.z),
      actions: (c) => (c.time.paused && !this.story.ending ? [{ key: 'E', label: 'Read the chalk', run: () => this.read(m) }] : []),
    });
    this.marks[i] = m;
  }
  // Point each arrow at the next mark.
  aim() {
    for (const m of this.marks) {
      if (!m) continue;
      const tgt = m.i < MARKS.length - 1 ? this.marks.find((k) => k && k.i > m.i) : this.eliasSpot();
      if (tgt) m.mesh.rotation.y = Math.atan2(-(tgt.z - m.z), tgt.x - m.x);
    }
  }
  nextUnread() { const r = this.flags.chalkRead || {}; return this.marks.find((m) => m && !r[m.def.id]) || null; }
  read(m) {
    const s = this.story; const r = this.flags.chalkRead || (this.flags.chalkRead = {});
    s.narrator.say(m.def.read, { priority: 2 });
    if (!r[m.def.id]) {
      r[m.def.id] = 1;
      if (s.quests.state('chalk') === 'hidden') s.quests.start('chalk');
      const n = Object.keys(r).length; s.quests.step('chalk', Math.min(n, 5));
      if (m.def.id === 'tower') this.toWatchmaker();
    }
    const next = this.nextUnread(); s.quests.setMarker('chalk', next ? { x: next.x, z: next.z } : this.eliasSpot());
  }
  toWatchmaker() {
    const s = this.story;
    if (s.quests.state('watchmaker') === 'hidden') s.quests.start('watchmaker', { marker: this.eliasSpot() });
  }
  // first mark appears at your feet on your second voluntary pause
  onPause() {
    if (this.ctx.time.restoring || !this.armed || this.flags.chalkFeet || this.story.prologueRunning || (this.flags.playerPauses || 0) < 2) return;
    const p = playerPos(this.ctx), f = playerFwd(this.ctx);
    const at = { x: p.x + f.x * 3.2, z: p.z + f.z * 3.2 };
    this.flags.chalkFeet = at; this.addMark(0, at); this.aim();
    this.story.narrator.say(['There is something written on the pavement.', 'It was not there a second ago.'], { priority: 2 });
    this.story.quests.start('chalk', { marker: at });
  }

  eliasActions(c) {
    const s = this.story; if (s.ending || s.inScene || s.carry.held) return [];
    if (!c.time.paused) return [{ key: 'E', label: 'Look at the waxwork', run: () => s.narrator.say(ELIAS_WAXWORK[this.wax++ % ELIAS_WAXWORK.length], { priority: 2 }) }];
    const acts = [];
    if (s.quests.isActive('finale')) {
      acts.push({ key: 'E', label: 'Talk to Elias', run: () => this.openFinale() });
      if (this.flags.finaleTalked) acts.push({ key: 'G', label: 'Choose', run: () => this.choose() });
      return acts;
    }
    acts.push({ key: 'E', label: (this.flags.eliasVisits || 0) ? 'Talk to Elias' : 'Say hello', run: () => this.visit() });
    if ((this.flags.eliasVisits || 0) >= 2) acts.push({ key: 'G', label: 'Sit with him a while', run: () => this.sit() });
    return acts;
  }
  visit() {
    const s = this.story; const v = this.flags.eliasVisits || 0;
    if (s.quests.state('chalk') !== 'done') { if (s.quests.state('chalk') === 'hidden') s.quests.start('chalk', { silent: true }); s.quests.complete('chalk'); this.toWatchmaker(); }
    const script = ELIAS_VISITS[v];
    if (!script) { this.elias.say(v >= ELIAS_VISITS.length ? 'Go on. Live a little. Then come and tell me about it.' : '...', 5); return; }
    if (!GATES[v](s)) { this.elias.say(["Not yet. Go and have your coffee first.", 'Go on your date. Come back and tell me what it sounded like.', 'Watch a sunset with her. Then come and see me.'][v - 1] || 'Not yet.', 5); return; }
    s.scenes.open({
      id: `elias_${v + 1}`, actor: this.elias, persona: ELIAS.persona, script, title: 'Elias Venn', portraitColor: ELIAS.portraitColor,
      minExchanges: Math.min(3, script.beats.length),
      extraNotes: () => `You have met the player ${v} times before. Their drift: ${this.ctx.time.driftYears.toFixed(1)} years lived in the stillness. Story act: ${s.act}.`,
      onDone: () => {
        this.flags.eliasVisits = v + 1;
        s.quests.step('watchmaker', Math.min(v + 1, 3));
        if (v + 1 >= ELIAS_VISITS.length) s.quests.complete('watchmaker');
      },
    });
  }
  async sit() {
    const s = this.story;
    const choice = await call(this.ctx.ui, 'showChoice', { title: 'Sit with Elias', options: [
      { label: STILLNESS.elias.decade.label, value: 'decade' }, { label: STILLNESS.elias.century.label, value: 'century' }, { label: 'Not now', value: null }] });
    if (!choice || !this.ctx.time.paused) return;
    await s.stillness.spend(choice === 'century' ? 100 * YEAR : 10 * YEAR, STILLNESS.elias[choice].lines);
  }
  openFinale() {
    const s = this.story;
    s.quests.step('finale', 1);
    s.scenes.open({
      id: 'finale', actor: this.elias, persona: ELIAS.persona, script: ELIAS_FINALE, title: 'Elias Venn', portraitColor: ELIAS.portraitColor, minExchanges: 1,
      extraNotes: () => `The player's drift: ${this.ctx.time.driftYears.toFixed(0)} years. ${s.quests.isDone('voice') ? 'They have lost the sound of Nell’s voice, as you lost Margaret’s.' : 'They still remember Nell’s voice.'}`,
      onDone: () => { this.flags.finaleTalked = 1; },
      onClose: (sc) => { if (sc.done) setTimeout(() => this.choose(), 400); },
    });
  }
  async choose() {
    const s = this.story; if (s.ending || this.choosing) return;
    this.choosing = true; s.quests.step('finale', 2);
    const v = await call(this.ctx.ui, 'showChoice', { title: 'Elias holds out the watch.', options: [
      { label: 'Stay. Here, where nothing can touch you.', value: 'stillpoint' },
      { label: 'Break the watch. Give it back.', value: 'present' },
      { label: 'Keep it. Live in the now.', value: 'balance' }] });
    this.choosing = false;
    if (v) s.endings.play(v);
  }

  update(dt) {
    const s = this.story; const paused = this.ctx.time.paused;
    const target = paused && !s.ending ? 1 : 0;
    this.alpha += (target - this.alpha) * Math.min(1, dt * (target ? 2.2 : 6));
    const a = this.alpha < 0.01 ? 0 : this.alpha;
    for (const m of this.marks) m?.mesh.userData.setAlpha(a);
    for (const m of this.extraMarks) m.userData.setAlpha?.(a);
    // Elias turns toward you when you are in the stillness with him
    const e = this.elias; e.lookAt = paused && e.distToPlayer() < 30 ? playerPos(this.ctx) : null;
    if (s.quests.isActive('chalk')) { const n = this.nextUnread(); if (!n && s.quests.state('watchmaker') !== 'hidden') s.quests.complete('chalk'); }
  }
  serialize() { return {}; }
}
