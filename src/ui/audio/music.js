// Generative music: soft piano over a slow pad. Bright and open by day, thinner and darker by night,
// detuned and sparse as drift climbs, and reduced to a held pad with high bells while time is stopped.
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// chord roots (semitones from key) + quality intervals
const PROG = {
  day:     { key: 50, chords: [[0, [0, 4, 7, 11]], [7, [0, 4, 7, 9]], [9, [0, 3, 7, 10]], [5, [0, 4, 7, 11]]], scale: [0, 2, 4, 7, 9, 11, 14, 16, 19] },
  evening: { key: 47, chords: [[0, [0, 3, 7, 10]], [8, [0, 4, 7, 11]], [3, [0, 4, 7, 11]], [10, [0, 4, 7, 10]]], scale: [0, 2, 3, 7, 9, 10, 14, 15, 19] },
  night:   { key: 45, chords: [[0, [0, 3, 7, 10]], [8, [0, 4, 7, 11]], [3, [0, 4, 7]], [10, [0, 4, 7]]], scale: [0, 3, 5, 7, 10, 12, 15, 17] },
};

export function createMusic(E, ctx, ui) {
  const M = { enabled: true };
  let nextNote = 0, nextChord = 0, ci = 0, idx = 3, lastScene = 'day', scene = 'game', padVoices = [], bellT = 0;

  function piano(f, t, vel, drift) {
    const ac = E.ac, dest = E.busMusic; const dur = 2.6 + vel * 2.2;
    const cents = (Math.random() - 0.5) * 6 - drift * Math.random() * 38;
    const mk = (type, mul, g, d) => E.tone({ type, freq: f * mul, t, dur: d, gain: g * vel, attack: 0.006, dest, detune: cents, lp: 2800 + vel * 2500, rev: 0.55 });
    mk('triangle', 1, 0.34, dur); mk('sine', 2, 0.14, dur * 0.6); mk('sine', 3, 0.05, dur * 0.35); mk('sine', 0.5, 0.1, dur * 0.8);
    E.noise({ t, dur: 0.02, gain: 0.012 * vel, filter: { type: 'lowpass', freq: 1800 }, dest });
  }
  function pad(notes, t, dur, drift) {
    const ac = E.ac, dest = E.busMusic;
    for (const m of notes) {
      for (const dt of [-1, 1]) {
        const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = dt * (5 + drift * 32) + (Math.random() - 0.5) * 3;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650 + 350 * (1 - drift); const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(lp); lp.connect(g); g.connect(dest); const s = ac.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(E.reverbIn);
        o.start(t); o.stop(t + dur + 0.1);
      }
    }
  }
  function bell(f, t, vel) {
    E.tone({ freq: f, t, dur: 4, gain: 0.05 * vel, attack: 0.01, dest: E.busMusic, rev: 1.2 });
    E.tone({ freq: f * 2.76, t, dur: 2, gain: 0.015 * vel, attack: 0.01, dest: E.busMusic, rev: 1 });
  }

  M.update = (dt, paused) => {
    if (!E.ready || !M.enabled) return; const ac = E.ac; if (ac.state !== 'running') return;
    const now = ac.currentTime, h = ctx.time.hour, drift = ui.driftLevel || 0;
    const sc = h >= 21 || h < 5.5 ? 'night' : h >= 17 ? 'evening' : 'day';
    const P = PROG[sc];
    if (sc !== lastScene) { lastScene = sc; ci = 0; nextChord = now; }
    const speed = (sc === 'night' ? 1.9 : sc === 'evening' ? 1.4 : 1.05) * (1 + drift * 0.9) * (scene === 'title' ? 0.9 : 1);
    // chords (pad) every ~9–13 s
    if (now >= nextChord - 0.1) {
      const [root, iv] = P.chords[ci % P.chords.length]; ci++;
      const base = P.key + root - 12; const notes = iv.map((i) => base + i); if (drift > 0.5) notes.push(base + 6);
      const dur = (9 + Math.random() * 4) * (1 + drift * 0.4);
      pad(notes.slice(0, 4), Math.max(now, nextChord), dur, drift); nextChord = Math.max(now, nextChord) + dur * 0.8;
      M.chord = { root, iv };
    }
    // piano: scheduled with a short lookahead; silent while paused (the stillness takes over)
    if (!paused) {
      while (nextNote < now + 0.25) {
        if (nextNote < now - 0.5) nextNote = now;
        if (Math.random() > 0.27 + drift * 0.25) {
          idx = clamp(idx + (Math.random() < 0.5 ? -1 : 1) * (1 + (Math.random() < 0.3 ? 1 : 0)), 0, P.scale.length - 1);
          const midi = P.key + 12 + P.scale[idx] + (sc === 'night' ? -12 : 0);
          piano(mtof(midi), Math.max(nextNote, now), 0.35 + Math.random() * 0.45 - (sc === 'night' ? 0.12 : 0), drift);
        }
        nextNote += (0.75 + Math.random() * 1.1) * speed;
      }
    } else {
      nextNote = now + 0.4; bellT -= dt;
      if (bellT <= 0) { bellT = 2.2 + Math.random() * 3.5 * (1 + drift); const m = P.key + 24 + P.scale[(Math.random() * P.scale.length) | 0]; bell(mtof(m), now + 0.05, 0.6 + Math.random() * 0.4); }
    }
  };
  M.setScene = (s) => { scene = s; };
  return M;
}
