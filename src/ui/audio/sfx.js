// One-shot sound effects, all synthesised.
export function createSfx(E, ctx) {
  const r = (a, b) => a + Math.random() * (b - a);
  const last = {};
  const throttle = (k, ms) => { const n = performance.now(); if (last[k] && n - last[k] < ms) return false; last[k] = n; return true; };
  const S = {
    focus: () => { if (throttle('focus', 120)) { E.tone({ freq: 1568, dur: 0.06, gain: 0.018, dest: E.busUi }); E.tone({ freq: 2093, t: E.now() + 0.035, dur: 0.08, gain: 0.012, dest: E.busUi, rev: 0.2 }); } },
    click: () => { E.noise({ dur: 0.02, gain: 0.05, filter: { type: 'highpass', freq: 3000 } }); E.tone({ freq: 760, freq2: 520, dur: 0.06, gain: 0.05 }); },
    open: () => E.tone({ freq: 380, freq2: 640, dur: 0.16, gain: 0.05, rev: 0.4 }),
    close: () => E.tone({ freq: 560, freq2: 330, dur: 0.14, gain: 0.045, rev: 0.3 }),
    toast: () => { E.tone({ freq: 880, dur: 0.45, gain: 0.05, rev: 0.6 }); E.tone({ freq: 1318, t: E.now() + 0.09, dur: 0.5, gain: 0.04, rev: 0.6 }); },
    quest: () => [523, 659, 784, 1046].forEach((f, i) => E.tone({ type: 'triangle', freq: f, t: E.now() + i * 0.11, dur: 0.9, gain: 0.05, rev: 0.8, lp: 4000 })),
    warn: () => { E.tone({ type: 'triangle', freq: 233, dur: 0.18, gain: 0.07, lp: 1200 }); E.tone({ type: 'triangle', freq: 196, t: E.now() + 0.16, dur: 0.3, gain: 0.07, lp: 1200 }); },
    deny: () => { E.tone({ type: 'sawtooth', freq: 190, freq2: 120, dur: 0.28, gain: 0.07, lp: 600 }); E.noise({ dur: 0.1, gain: 0.04, filter: { type: 'lowpass', freq: 400 } }); },
    type: () => { if (throttle('type', 45)) E.noise({ dur: 0.012, gain: 0.018, filter: { type: 'bandpass', freq: r(2400, 3600), q: 2 } }); },
    send: () => E.tone({ type: 'triangle', freq: 660, freq2: 880, dur: 0.12, gain: 0.05, rev: 0.4 }),
    pickup: () => { E.tone({ freq: 520, freq2: 780, dur: 0.1, gain: 0.07, rev: 0.4 }); E.tone({ freq: 1040, t: E.now() + 0.07, dur: 0.18, gain: 0.04, rev: 0.5 }); },
    drop: () => { E.tone({ freq: 420, freq2: 250, dur: 0.14, gain: 0.07 }); E.noise({ dur: 0.07, gain: 0.05, filter: { type: 'lowpass', freq: 700 } }); },
    eat: () => { for (let i = 0; i < 3; i++) E.noise({ t: E.now() + i * 0.13, dur: 0.07, gain: 0.07, filter: { type: 'bandpass', freq: r(1200, 2200), q: 1.2 } }); },
    jump: () => E.noise({ dur: 0.16, gain: 0.04, filter: { type: 'bandpass', freq: 600, freq2: 1300, q: 0.8 } }),
    land: (o = {}) => { E.tone({ freq: o.hard ? 80 : 110, freq2: 55, dur: 0.14, gain: o.hard ? 0.2 : 0.09 }); E.noise({ dur: 0.08, gain: o.hard ? 0.14 : 0.06, filter: { type: 'lowpass', freq: 900 } }); },
    thud: () => { E.tone({ freq: 70, freq2: 38, dur: 0.45, gain: 0.35 }); E.noise({ dur: 0.25, gain: 0.25, filter: { type: 'lowpass', freq: 500, freq2: 120 } }); },
    horn: () => { const t = E.now() + 0.05; E.tone({ type: 'sawtooth', freq: 415, t, dur: 0.55, gain: 0.07, lp: 1400, attack: 0.02 }); E.tone({ type: 'sawtooth', freq: 523, t, dur: 0.55, gain: 0.06, lp: 1400, attack: 0.02 }); },
    sit: () => E.noise({ dur: 0.18, gain: 0.05, filter: { type: 'lowpass', freq: 1100 } }),
    stand: () => E.noise({ dur: 0.18, gain: 0.04, filter: { type: 'bandpass', freq: 900, q: 0.7 } }),
    chime: () => [784, 988, 1175].forEach((f, i) => E.tone({ freq: f, t: E.now() + i * 0.14, dur: 1.2, gain: 0.05, rev: 1, lp: 5000 })),
    step: (o = {}) => {
      if (!throttle('step', 90)) return; const run = o.run, v = (run ? 1.25 : 1) * r(0.8, 1.1), f = r(0.88, 1.15);
      switch (o.surface) {
        case 'grass': E.noise({ dur: 0.1, gain: 0.05 * v, filter: { type: 'lowpass', freq: 900 * f }, dest: E.busSfx }); break;
        case 'wood': E.tone({ freq: 190 * f, freq2: 120, dur: 0.09, gain: 0.07 * v, dest: E.busSfx }); E.noise({ dur: 0.05, gain: 0.05 * v, filter: { type: 'bandpass', freq: 700 * f, q: 1.5 }, dest: E.busSfx }); break;
        case 'road': E.noise({ dur: 0.05, gain: 0.05 * v, filter: { type: 'highpass', freq: 1400 * f }, dest: E.busSfx }); E.tone({ freq: 90 * f, dur: 0.05, gain: 0.025 * v, dest: E.busSfx }); break;
        default: E.noise({ dur: 0.045, gain: 0.07 * v, filter: { type: 'bandpass', freq: 1900 * f, q: 1.2 }, dest: E.busSfx }); E.tone({ freq: 140 * f, freq2: 90, dur: 0.06, gain: 0.04 * v, dest: E.busSfx });
      }
    },
  };
  // story / shop sounds (integration): short procedural one-shots
  const B = () => E.busSfx;
  const add = {
    coin: () => { E.tone({ freq: 1760, dur: 0.07, gain: 0.05, dest: B() }); setTimeout(() => E.tone({ freq: 2349, dur: 0.12, gain: 0.045, dest: B() }), 70); },
    tink: () => E.tone({ freq: 2600, freq2: 2400, dur: 0.12, gain: 0.04, dest: B() }),
    plop: () => E.tone({ freq: 520, freq2: 140, dur: 0.16, gain: 0.07, dest: B() }),
    creak: () => E.tone({ freq: 140, freq2: 95, dur: 0.6, gain: 0.04, dest: B() }),
    smash: () => { E.noise({ dur: 0.35, gain: 0.12, filter: { type: 'highpass', freq: 2200 }, dest: B() }); E.tone({ freq: 90, freq2: 50, dur: 0.18, gain: 0.08, dest: B() }); },
    skid: () => E.noise({ dur: 0.7, gain: 0.07, filter: { type: 'bandpass', freq: 1800, q: 4 }, dest: B() }),
    whoosh: () => E.noise({ dur: 0.5, gain: 0.06, filter: { type: 'lowpass', freq: 900 }, dest: B() }),
    fire: () => { for (let i = 0; i < 6; i++) setTimeout(() => E.noise({ dur: 0.05, gain: 0.04, filter: { type: 'bandpass', freq: 1200 + Math.random() * 2000, q: 2 }, dest: B() }), i * 70 + Math.random() * 40); },
    alarm: () => { for (let i = 0; i < 4; i++) setTimeout(() => E.tone({ freq: i % 2 ? 880 : 1175, dur: 0.22, gain: 0.05, dest: B() }), i * 240); },
    bells: () => [784, 659, 523, 392].forEach((f, i) => setTimeout(() => E.tone({ freq: f, dur: 0.9, gain: 0.04, dest: B() }), i * 320)),
  };
  add.shatter = add.smash; add.busk = () => S.chime?.({}); add.laugh = () => S.toast?.({});
  for (const [k, f] of Object.entries(add)) if (!S[k]) S[k] = f;
  return S;
}
