// Ways to spend lived time inside a pause: the engine of drift.
// Sleep at home, read the library, walk around the world from the end of the pier, sit on a bench.
import { STILLNESS as S } from './data/narration.js';
import { call, frontage, HOUR, DAY, YEAR } from './util.js';

export class Stillness {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.busy = false;
    const ctx = this.ctx, L = ctx.layout;
    const park = L.OUTDOOR_PLACES.find((p) => p.id === 'park').center;
    this.spots = [
      { id: 'home', pos: () => frontage(ctx, 'home', 0, 0.6), acts: () => [{ key: 'G', label: S.sleep.label, run: () => this.spend(10 * HOUR, S.sleep.lines, { sleep: true }) }] },
      { id: 'library', pos: () => frontage(ctx, 'library', 0, 0.6), acts: () => this.story.flags.readAll
        ? [{ key: 'G', label: 'Read it all again (eleven years)', run: () => this.spend(11 * YEAR, ['You read it all again.', 'Backwards, this time.', 'It still does not help.']) }]
        : [{ key: 'G', label: S.library.shelf.label, run: () => this.spend(30 * DAY, S.library.shelf.lines) },
           { key: 'F', label: S.library.all.label, run: () => { this.story.flags.readAll = 1; return this.spend(11 * YEAR, S.library.all.lines); } }] },
      { id: 'pier', pos: () => this.story.pierEnd(), acts: () => [{ key: 'G', label: S.walkWorld.label, run: () => this.spend(3 * YEAR, S.walkWorld.lines) }] },
      { id: 'bench', pos: () => ({ x: park.x + 8, z: park.z + 16 }), acts: () => [{ key: 'G', label: 'Sit a while…', run: () => this.bench() }] },
    ];
    for (const sp of this.spots) {
      ctx.interact.register({
        id: `story_still_${sp.id}`, kind: 'story', radius: 3.2, height: 1.2, priority: 1,
        getPosition: (out) => { const p = sp.pos(); return out.set(p.x, this.story.groundY(p.x, p.z), p.z); },
        actions: (c) => (c.time.paused && !this.busy && !this.story.ending && !this.story.prologueRunning && !this.story.carry.held ? sp.acts() : []),
      });
    }
  }
  async bench() {
    const v = await call(this.ctx.ui, 'showChoice', { title: 'Sit on the bench', options: [
      { label: S.bench.hour.label, value: 'hour' }, { label: S.bench.week.label, value: 'week' }, { label: S.bench.year.label, value: 'year' }, { label: 'Get up', value: null }] });
    if (!v) return;
    await this.spend(v === 'hour' ? HOUR : v === 'week' ? 7 * DAY : YEAR, S.bench[v].lines);
  }
  // Fade out, live `seconds` inside the pause, narrate, fade back.
  async spend(seconds, lines, { sleep = false } = {}) {
    if (this.busy || !this.ctx.time.paused) return;
    this.busy = true;
    try {
      call(this.ctx.player, 'setControlEnabled', false);
      await (call(this.ctx.ui, 'fade', true, 0.9) || Promise.resolve());
      this.ctx.time.liveWhilePaused(seconds); call(this.ctx.player, 'liveJump', seconds, { sleep });
      this.story.flags.livedInStillness = (this.story.flags.livedInStillness || 0) + seconds;
      this.story.bus.emit('story:lived', { seconds });
      await this.story.narrator.say(lines, { priority: 3 });
      await (call(this.ctx.ui, 'fade', false, 1.2) || Promise.resolve());
    } finally { call(this.ctx.player, 'setControlEnabled', true); this.busy = false; }
  }
}
