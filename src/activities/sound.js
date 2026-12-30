// Procedural sounds for activities on ctx.audio.engine (no files). Everything is null-safe: before the first
// gesture, or without the ui module, every call is a no-op. World sounds (shower, kettle, bell) are silenced by
// the callers while time is stopped; the player's own sounds (piano, ukulele, coins) are not.
export function makeSound(ctx) {
  const E = () => { const e = ctx.audio?.engine; return e && e.ready && e.ac?.state === 'running' ? e : null; };
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const loops = new Set();
  const S = {
    midi,
    // looping filtered noise: { set(gain), stop() }
    loop(kind = 'pink', { gain = 0.05, type = 'bandpass', freq = 1800, q = 0.7 } = {}) {
      const e = E(); if (!e) return { set() {}, stop() {}, dead: true };
      const ac = e.ac, f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0; f.connect(g); g.connect(e.busSfx);
      const n = e.loopNoise(kind, f, 1);
      const h = { g, f, n, set(v, t = 0.15) { try { g.gain.setTargetAtTime(v, ac.currentTime, t); } catch {} }, stop() { try { g.gain.setTargetAtTime(0, ac.currentTime, 0.12); setTimeout(() => { try { n.src.stop(); g.disconnect(); } catch {} }, 600); } catch {} loops.delete(h); } };
      h.set(gain); loops.add(h); return h;
    },
    stopAll() { for (const h of [...loops]) h.stop(); },
    tone(o) { const e = E(); if (e) e.tone({ dest: e.busSfx, ...o }); },
    noise(o) { const e = E(); if (e) e.noise({ dest: e.busSfx, ...o }); },
    click() { S.noise({ kind: 'white', dur: 0.03, gain: 0.12, filter: { type: 'highpass', freq: 2500 } }); },
    plip(k = 1) { S.tone({ type: 'sine', freq: 900 + 500 * k, freq2: 300, dur: 0.12, gain: 0.05 }); S.noise({ dur: 0.06, gain: 0.04 * k, filter: { type: 'bandpass', freq: 2400, q: 2 } }); },
    plop() { S.tone({ type: 'sine', freq: 520, freq2: 140, dur: 0.18, gain: 0.08 }); S.noise({ dur: 0.12, gain: 0.05, filter: { type: 'lowpass', freq: 900 } }); },
    splash(k = 1) { S.noise({ kind: 'pink', dur: 0.4 + 0.3 * k, gain: 0.08 * k, filter: { type: 'bandpass', freq: 1400, freq2: 500, q: 0.8 }, rev: 0.2 }); },
    coin() { const e = E(); if (!e) return; for (const [f, t] of [[2637, 0], [3136, 0.06]]) e.tone({ type: 'triangle', freq: f, t: e.now() + t, dur: 0.22, gain: 0.04, dest: e.busSfx }); },
    whoosh() { S.noise({ kind: 'pink', dur: 0.25, gain: 0.06, filter: { type: 'bandpass', freq: 600, freq2: 2400, q: 1 } }); },
    thunk() { S.tone({ type: 'square', freq: 180, freq2: 90, dur: 0.06, gain: 0.05, lp: 1200 }); S.noise({ dur: 0.04, gain: 0.06, filter: { type: 'lowpass', freq: 1800 } }); },
    pips(n = 3) { const e = E(); if (!e) return; for (let i = 0; i < n; i++) e.tone({ type: 'sine', freq: 1000, t: e.now() + i, dur: i === n - 1 ? 0.5 : 0.1, gain: 0.05, dest: e.busSfx, attack: 0.002 }); },
    dial(d = 1) { const e = E(); if (!e) return; for (let i = 0; i < d; i++) e.noise({ kind: 'white', t: e.now() + 0.25 + i * 0.09, dur: 0.02, gain: 0.08, filter: { type: 'bandpass', freq: 1800, q: 3 }, dest: e.busSfx }); },
    ringback(times = 2) { const e = E(); if (!e) return; for (let r = 0; r < times; r++) for (const d of [0, 0.6]) for (const f of [400, 450]) e.tone({ freq: f, t: e.now() + r * 3 + d, dur: 0.4, gain: 0.025, dest: e.busSfx, attack: 0.01 }); },
    bellRing() { const e = E(); if (!e) return; for (let r = 0; r < 2; r++) for (let k = 0; k < 14; k++) e.tone({ type: 'square', freq: 1150 + (k & 1) * 90, t: e.now() + r * 0.6 + k * 0.028, dur: 0.03, gain: 0.03, dest: e.busSfx, lp: 3000 }); },
    // church bell: inharmonic partials, long tail, into the world bus (so the pause muffles what's left of it)
    bell(big = 1) {
      const e = E(); if (!e) return; const f0 = 196 * (big ? 1 : 1.5);
      for (const [r, g, d] of [[0.5, 0.06, 6], [1, 0.11, 5], [1.19, 0.05, 3.5], [1.5, 0.04, 3], [2, 0.05, 2.6], [2.52, 0.03, 2], [3.01, 0.02, 1.4]]) e.tone({ type: 'sine', freq: f0 * r, dur: d, gain: g, dest: e.busAmb, rev: 0.6, attack: 0.004 });
      e.noise({ kind: 'white', dur: 0.05, gain: 0.06, filter: { type: 'bandpass', freq: 3000, q: 1 }, dest: e.busAmb });
    },
    piano(n, vel = 1, wrong = false) {
      const e = E(); if (!e) return; const f = midi(n) * (wrong ? 1.0595 : 1);
      e.tone({ type: 'triangle', freq: f, dur: 1.4, gain: 0.07 * vel, dest: e.busSfx, rev: 0.25, attack: 0.004 });
      e.tone({ type: 'sine', freq: f * 2, dur: 0.6, gain: 0.025 * vel, dest: e.busSfx, attack: 0.003 });
      if (wrong) e.tone({ type: 'triangle', freq: f * 1.06, dur: 0.9, gain: 0.04 * vel, dest: e.busSfx });
    },
    uke(n, vel = 1) { const e = E(); if (!e) return; const f = midi(n); for (const [m, g] of [[1, 0.06], [1.5, 0.025], [2, 0.02]]) e.tone({ type: 'triangle', freq: f * m, dur: 0.5, gain: g * vel, dest: e.busSfx, lp: 2600, attack: 0.002 }); },
    kettle(k) { /* k 0..1 rumble, see the loop the caller holds */ void k; },
    sizzle() { return S.loop('white', { gain: 0.03, type: 'highpass', freq: 3500, q: 0.4 }); },
    shower() { return S.loop('pink', { gain: 0.07, type: 'bandpass', freq: 2200, q: 0.5 }); },
    flush() { S.noise({ kind: 'pink', dur: 2.2, gain: 0.09, filter: { type: 'bandpass', freq: 700, freq2: 2600, q: 0.6 } }); S.tone({ type: 'sine', freq: 160, freq2: 90, dur: 1.4, gain: 0.03 }); },
    squawk() { S.tone({ type: 'sawtooth', freq: 1250, freq2: 700, dur: 0.22, gain: 0.03, lp: 2400 }); setTimeout(() => S.tone({ type: 'sawtooth', freq: 1150, freq2: 640, dur: 0.18, gain: 0.025, lp: 2400 }), 240); },
    whirr(dur = 1.2) { S.tone({ type: 'sawtooth', freq: 70, freq2: 95, dur, gain: 0.02, lp: 600, curve: 'lin' }); },
    pour() { S.noise({ kind: 'pink', dur: 1.2, gain: 0.05, filter: { type: 'bandpass', freq: 900, freq2: 1600, q: 1.5 } }); },
    sip() { S.noise({ kind: 'pink', dur: 0.35, gain: 0.03, filter: { type: 'bandpass', freq: 1200, freq2: 2400, q: 2 } }); },
    rustle() { S.noise({ kind: 'white', dur: 0.3, gain: 0.04, filter: { type: 'bandpass', freq: 4000, q: 0.8 } }); },
  };
  return S;
}
