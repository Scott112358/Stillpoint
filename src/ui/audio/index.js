// Gameplay recordings and UI effects share one Web Audio context, unlocked on input.
import { createEngine } from './engine.js';
import { createSfx } from './sfx.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';
import { createPauseFx } from './pausefx.js';
import { createCarVoice } from './car.js';

export function createAudio(ctx, ui) {
  const E = createEngine(ctx.settings);
  const sfx = createSfx(E, ctx);
  const ambience = createAmbience(E, ctx);
  const music = createMusic(E, ctx, ui);
  const pfx = createPauseFx(E, ctx, ui);
  const car = createCarVoice(E); // the player's car: engine, tyres, indicator tick (driven from player/driving.js)
  let carSeen = 0;

  const audio = {
    engine: E, ambience, music, pauseFx: pfx,
    // per-frame from the driving code; silently stops if nobody calls it for a moment
    carVoice(dt, o) { carSeen = 0.2; car.update(dt, o, ctx.player?.driving); },
    get running() { return !!E.ac && E.ac.state === 'running'; },
    get pausedMix() { return pfx.mix; },
    unlock: () => E.unlock(),
    play(name, opts) { if (!E.ready || E.ac.state !== 'running') return; const f = sfx[name]; if (f) { try { f(opts || {}); } catch (e) { console.warn('sfx', name, e); } } },
    stop() { ambience.stop(); },
    get engineRate() { return car.rate; },
    setPausedMix(v) { pfx.setTarget(Math.max(0, Math.min(1, v))); },
    setScene(s) { ambience.setScene(s); music.setScene(s); },
    level: () => E.level(),
    update(dt) {
      const paused = ctx.time.paused;
      pfx.update(dt, paused); ambience.update(dt, paused); music.update(dt, paused);
      if (carSeen > 0 && ((carSeen -= dt) <= 0 || ctx.observer?.active || ctx.time.hold)) car.update(dt, { on: false });
    },
  };

  ctx.bus.on('time:pause', () => { audio.setPausedMix(1); audio.play('click'); if (E.ready && E.ac.state === 'running') pfx.inhale(); });
  ctx.bus.on('time:play', () => { audio.setPausedMix(0); if (E.ready && E.ac.state === 'running') pfx.exhale(); });
  ctx.bus.on('time:livedJump', () => audio.play('chime'));

  // start paused mix correctly if the game boots frozen
  if (ctx.time.paused) pfx.mix = pfx.target = 1;
  return audio;
}
