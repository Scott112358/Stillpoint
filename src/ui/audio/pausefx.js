// The PAUSE sound design: inhale, a low-pass sweep to a muffled hum with a soft high shimmer,
// a heartbeat as drift climbs, then PLAY as an exhale and a rush back.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createPauseFx(E, ctx, ui) {
  const F = { mix: 0, target: 0 };
  let built = false; const N = {}; let beatT = 0;

  function build() {
    const ac = E.ac;
    N.hum = ac.createGain(); N.hum.gain.value = 0; N.hum.connect(E.busInner);
    [[55, 0.5], [82.4, 0.22], [110, 0.2], [164.8, 0.07]].forEach(([f, g], i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4;
      const og = ac.createGain(); og.gain.value = g; o.connect(og); og.connect(N.hum); o.start();
      const l = ac.createOscillator(); l.frequency.value = 0.08 + i * 0.03; const lg = ac.createGain(); lg.gain.value = g * 0.4; l.connect(lg); lg.connect(og.gain); l.start();
    });
    N.shim = ac.createGain(); N.shim.gain.value = 0; N.shim.connect(E.busInner);
    const rv = ac.createGain(); rv.gain.value = 0.8; N.shim.connect(rv); rv.connect(E.reverbIn);
    [2093, 2637, 3136, 3951, 4699].forEach((f, i) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (i - 2) * 0.0007);
      const og = ac.createGain(); og.gain.value = 0.2 / (1 + i * 0.3); o.connect(og); og.connect(N.shim); o.start();
      const l = ac.createOscillator(); l.frequency.value = 0.15 + i * 0.07; const lg = ac.createGain(); lg.gain.value = og.gain.value * 0.9; l.connect(lg); lg.connect(og.gain); l.start();
    });
    built = true;
  }

  // transition one-shots
  F.inhale = () => {
    const t = E.now();
    E.noise({ kind: 'pink', t, dur: 0.5, gain: 0.2, attack: 0.38, filter: { type: 'bandpass', freq: 380, freq2: 2600, q: 0.9 }, dest: E.busInner, rev: 0.5 });
    E.tone({ type: 'sine', freq: 110, freq2: 330, t, dur: 0.5, gain: 0.06, attack: 0.4, dest: E.busInner, rev: 0.6 });
    // the ring of light: a soft glassy ping as everything stops
    E.tone({ freq: 1568, t: t + 0.5, dur: 2.4, gain: 0.045, dest: E.busInner, rev: 1.4 });
    E.tone({ freq: 2349, t: t + 0.52, dur: 1.8, gain: 0.02, dest: E.busInner, rev: 1.4 });
  };
  F.exhale = () => {
    const t = E.now();
    E.noise({ kind: 'pink', t, dur: 0.7, gain: 0.22, attack: 0.05, filter: { type: 'bandpass', freq: 2400, freq2: 260, q: 0.8 }, dest: E.busInner, rev: 0.3 });
    E.noise({ kind: 'white', t: t + 0.05, dur: 0.9, gain: 0.07, attack: 0.04, filter: { type: 'lowpass', freq: 5000, freq2: 500, q: 0.5 }, dest: E.busInner });
    E.tone({ type: 'sine', freq: 300, freq2: 90, t, dur: 0.6, gain: 0.07, attack: 0.03, dest: E.busInner });
    // the world rushes back: ambience swells past its level then settles
    const g = E.worldGain.gain, ac = E.ac; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(1.35, t + 0.25); g.linearRampToValueAtTime(1, t + 1.6);
  };
  F.heartbeat = (t, vol) => {
    E.tone({ freq: 62, freq2: 40, t, dur: 0.16, gain: 0.5 * vol, attack: 0.012, dest: E.busInner });
    E.tone({ freq: 54, freq2: 36, t: t + 0.17, dur: 0.15, gain: 0.34 * vol, attack: 0.012, dest: E.busInner });
  };
  F.setTarget = (v) => { F.target = v; };

  F.update = (dt, paused) => {
    // ease the mix: pausing is a slow sinking, playing is a quick release
    const rate = F.target > F.mix ? 3.2 : 6.5; F.mix += (F.target - F.mix) * (1 - Math.exp(-rate * dt)); if (Math.abs(F.target - F.mix) < 0.001) F.mix = F.target;
    if (!E.ready) return; if (!built) build();
    const ac = E.ac, t = ac.currentTime, m = F.mix, dl = ui.driftLevel || 0;
    E.pauseLP.frequency.setTargetAtTime(20000 * Math.pow(380 / 20000, m), t, 0.06);
    E.pauseLP.Q.setTargetAtTime(0.6 + m * 1.2, t, 0.1);
    E.sfxLP.frequency.setTargetAtTime(20000 * Math.pow(5500 / 20000, m), t, 0.08);
    E.busAmb.gain.setTargetAtTime((1 - 0.55 * m) * ctx.settings.get('volAmbience'), t, 0.15);
    N.hum.gain.setTargetAtTime(m * (0.06 + 0.05 * dl), t, 0.4);
    N.shim.gain.setTargetAtTime(m * 0.028, t, 0.9);
    // heartbeat when drift is high: loud in the stillness, a faint tell when the world is running
    const bpm = 52 + 44 * dl, vol = paused ? clamp((dl - 0.28) / 0.5, 0, 1) : clamp((dl - 0.72) / 0.4, 0, 1) * 0.35;
    if (vol > 0.02 && ac.state === 'running') { if (t >= beatT) { F.heartbeat(Math.max(t, beatT), vol); beatT = Math.max(t, beatT) + 60 / bpm; } } else beatT = t;
  };
  return F;
}
