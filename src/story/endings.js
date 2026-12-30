import { villageHTML } from '../core/village-name.js';
// Endings: Stillpoint (stay paused forever), Present (break the watch), Balance (keep it, live now).
// Each: narrated epilogue → credits → "Would you press PAUSE?"
import { ENDINGS as E } from './data/narration.js';

import { call, playerPos } from './util.js';
import { TimeSystem } from '../core/time.js';

export class Endings {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.overlay = null;
    story.bus.on('time:play', (e) => { if (this.story.ending === 'stillpoint' && e.reason !== 'story' && e.reason !== 'load') queueMicrotask(() => { if (this.story.ending === 'stillpoint') this.ctx.time.setPaused(true, 'story'); }); });
    story.bus.on('time:pauseDenied', () => { if (this.story.flags.powerGone && !this._deniedT) { this._deniedT = 1; this.story.narrator.say(['Nothing happens.', 'Good.']); } });
  }

  // A load of a save that has no ending: undo what an ending of this session left behind.
  reset() {
    this.playing = false; this.overlay?.remove(); this.overlay = null;
    const m = this.story.mystery, e = m?.elias;
    if (e && !e.livesInPause) { e.livesInPause = true; e.target = null; const sp = m.eliasSpot(); e.setPos(sp.x, sp.z); e.setRot(sp.rot); e.pose('idle'); }
    if (this._wasEnded) { this._wasEnded = false; call(this.ctx.player, 'setControlEnabled', true); call(this.ctx.ui, 'letterbox', false); }
  }

  async play(kind) {
    const s = this.story, ctx = this.ctx; if (s.ending || s.scripted === false) return;
    s.ending = kind; s.flags.ending = kind; this.playing = this._wasEnded = true; s.log('ending', kind);
    s.scenes.close(); s.narrator.clear(); s.events.cancelAll?.();
    s.quests.complete('finale');
    for (const q of s.quests.list) if (q.state === 'active') { q.state = 'done'; q.marker = null; s.quests.dirty = true; }
    s.bus.emit('story:ending', { kind });
    const nellKnown = s.quests.isDone('nell_pub');
    let lines = [...E[kind].lines];
    if (kind === 'present') {
      ctx.time.canPause = true; if (ctx.time.paused) ctx.time.setPaused(false, 'story');
      ctx.time.canPause = false; s.flags.powerGone = 1;
      call(ctx.audio, 'play', 'shatter');
      lines = lines.concat(nellKnown ? E.present.nell : E.present.noNell);
      // Elias is free: he lives in normal time now and walks into the square.
      const e = s.mystery.elias; e.livesInPause = false; const sq = ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'square').center;
      e.walkTo(sq.x - 4, sq.z + 6, { direct: true, speed: 0.9 }).then(() => e.pose('sit'));
    } else if (kind === 'stillpoint') {
      if (!ctx.time.paused) ctx.time.setPaused(true, 'story');
      ctx.time.canPause = false;
    } else {
      if (ctx.time.paused) ctx.time.setPaused(false, 'story');
      lines = lines.concat((s.flags.datePauses || 0) > 3 ? E.balance.habit : E.balance.honest);
    }
    call(ctx.player, 'setControlEnabled', false); call(ctx.ui, 'letterbox', true);
    if (kind === 'stillpoint') {
      const p = playerPos(ctx);
      call(ctx.player, 'cinematic', [
        { pos: { x: p.x + 4, y: 3, z: p.z + 6 }, look: { x: p.x, y: 1.5, z: p.z }, dur: 6 },
        { pos: { x: p.x + 40, y: 60, z: p.z + 90 }, look: { x: p.x, y: 0, z: p.z }, dur: 14 },
      ], { returnControl: false });
    }
    await s.narrator.say(lines, { priority: 5, interrupt: true, replace: true });
    await this.credits(kind);
    this.playing = false;
    call(ctx.ui, 'letterbox', false); call(ctx.player, 'setControlEnabled', true);
  }

  credits(kind) {
    const s = this.story, t = this.ctx.time;
    const helped = s.quests.list.filter((q) => (q.kind === 'side' || q.kind === 'moment') && q.state === 'done').length;
    const host = document.getElementById('ui-root') || document.body;
    const o = this.overlay = document.createElement('div');
    o.className = 'story-credits';
    o.style.cssText = 'position:absolute;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 45%,rgba(29,37,48,.92),rgba(11,13,17,.97) 70%);color:#f3ede2;opacity:0;transition:opacity 2.4s ease;pointer-events:auto;text-align:center;font-family:Inter,system-ui,sans-serif';
    const row = (a, b) => `<div style="display:grid;grid-template-columns:260px 260px;gap:18px;justify-content:center;font-size:13px;letter-spacing:.06em;margin:5px 0"><span style="color:#c9bfae;text-align:right">${a}</span><span style="text-align:left;font-family:'JetBrains Mono',monospace">${b}</span></div>`;
    o.innerHTML = `
      <div class="c-roll" style="transition:opacity 1.6s ease">
        <div style="font:300 46px Fraunces,Georgia,serif;letter-spacing:.32em;margin-bottom:6px">STILLPOINT</div>
        <div style="font:italic 300 20px Fraunces,Georgia,serif;color:#e9c98f;margin-bottom:30px">${E[kind].title}</div>
        ${row('Nell Ashby', 'the girl from the bus')}${row('Elias Venn', 'the Watchmaker')}${row(villageHTML(), 'itself')}
        <div style="height:22px"></div>
        ${row('AGE', `${Math.floor(t.ageYears)} years`)}${row('LIVED', `${t.livedYears.toFixed(t.livedYears < 100 ? 2 : 0)} years`)}
        ${row('Times you stopped the world', `${t.pauseCount}`)}${row('Time spent in the stillness', TimeSystem.formatDuration(t.driftSeconds))}
        ${row('Strangers helped', `${helped}`)}${row('Answers you paused before', `${s.flags.consideredAnswers || 0}`)}
      </div>
      <div class="c-final" style="position:absolute;opacity:0;transition:opacity 2.4s ease;font:300 40px Fraunces,Georgia,serif;letter-spacing:.04em">${E.final.replace('PAUSE', '<span style="letter-spacing:.2em;color:#cfe3ff">PAUSE</span>')}</div>
      <button class="c-cont" style="position:absolute;bottom:48px;opacity:0;transition:opacity 1.5s;background:none;border:1px solid #f3ede244;color:#c9bfae;padding:9px 22px;border-radius:20px;font:500 13px Inter;letter-spacing:.12em;cursor:pointer">CONTINUE</button>`;
    host.appendChild(o);
    s.log('credits', `${kind} helped=${helped}`);
    return new Promise((res) => {
      requestAnimationFrame(() => (o.style.opacity = '1'));
      setTimeout(() => { o.querySelector('.c-roll').style.opacity = '0'; }, 9000);
      setTimeout(() => { o.querySelector('.c-final').style.opacity = '1'; s.log('sub', E.final); s.bus.emit('story:subtitle', { text: E.final }); }, 10500);
      setTimeout(() => { const b = o.querySelector('.c-cont'); b.style.opacity = '1'; b.onclick = () => { o.style.opacity = '0'; setTimeout(() => o.remove(), 2400); res(); }; }, 14000);
    });
  }
}
