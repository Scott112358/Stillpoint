// Web Audio context, buses, reverb and helpers for the game's UI and effects.
export function createEngine(settings) {
  const E = { ac: null, ready: false };
  const bufs = {};

  function makeNoise(kind, secs) {
    const ac = E.ac, n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w;
        else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
      // crossfade the loop seam
      const f = Math.min(2000, n >> 3); for (let i = 0; i < f; i++) { const t = i / f; d[n - f + i] = d[n - f + i] * (1 - t) + d[i] * t; }
    }
    return b;
  }
  function makeIR(secs = 2.8, decay = 2.6) {
    const ac = E.ac, n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (t < 0.01 ? t / 0.01 : 1); } }
    return b;
  }

  E.ensure = () => {
    if (E.ac) return E.ac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const ac = (E.ac = new AC({ latencyHint: 'interactive' }));
    const g = (v = 1) => { const n = ac.createGain(); n.gain.value = v; return n; };
    E.master = g(1); E.comp = ac.createDynamicsCompressor(); E.comp.threshold.value = -14; E.comp.ratio.value = 3; E.comp.attack.value = 0.01; E.comp.release.value = 0.25;
    E.analyser = ac.createAnalyser(); E.analyser.fftSize = 512;
    E.master.connect(E.comp); E.comp.connect(E.analyser); E.comp.connect(ac.destination);
    // world path (ambience + music) goes through the pause low-pass; player/UI sounds do not.
    E.pauseLP = ac.createBiquadFilter(); E.pauseLP.type = 'lowpass'; E.pauseLP.frequency.value = 20000; E.pauseLP.Q.value = 0.6;
    E.worldGain = g(1); E.worldGain.connect(E.pauseLP); E.pauseLP.connect(E.master);
    E.busAmb = g(1); E.busMusic = g(1); E.busMusic.connect(E.worldGain);
    E.airDistance = g(1); E.busAmb.connect(E.airDistance); E.airDistance.connect(E.worldGain);
    // outdoor bus (traffic, sea, gulls, rain, sirens): feeds busAmb through the "through the walls" stage, a low-pass + a few dB cut that
    // eases in when the player is indoors (setIndoor). Interior sounds (pub murmur, instruments, UI, music) stay on busAmb/busUi, unmuffled.
    E.outLP = ac.createBiquadFilter(); E.outLP.type = 'lowpass'; E.outLP.frequency.value = 20000; E.outLP.Q.value = 0.5; E.outCut = g(1);
    E.busOut = g(1); E.busOut.connect(E.outLP); E.outLP.connect(E.outCut); E.outCut.connect(E.busAmb); E.indoor = false; E.indoorTarget = { cut: 1, lp: 20000 };
    E.sfxLP = ac.createBiquadFilter(); E.sfxLP.type = 'lowpass'; E.sfxLP.frequency.value = 20000;
    E.perspective = g(1); E.perspective.connect(E.master);
    E.busSfx = g(1); E.busSfx.connect(E.sfxLP); E.sfxLP.connect(E.perspective);
    E.busUi = g(1); E.busUi.connect(E.master);
    E.busInner = g(1); E.busInner.connect(E.master); // heartbeat/hum: inside your head, unfiltered
    // reverb (shared)
    E.reverb = ac.createConvolver(); E.reverb.buffer = makeIR(); E.reverbIn = g(1); E.reverbOut = g(0.7);
    E.reverbIn.connect(E.reverb); E.reverb.connect(E.reverbOut); E.reverbOut.connect(E.worldGain);
    E.reverbSfx = ac.createConvolver(); E.reverbSfx.buffer = makeIR(1.4, 3); E.sfxRev = g(0.5); E.reverbSfx.connect(E.sfxRev); E.sfxRev.connect(E.busUi);
    E.sfxRevIn = g(1); E.sfxRevIn.connect(E.reverbSfx);
    for (const k of ['white', 'pink', 'brown']) bufs[k] = makeNoise(k, k === 'white' ? 2 : 5);
    E.applyVolumes();
    E.ready = true;
    return ac;
  };
  E.applyVolumes = () => {
    if (!E.ac) return; const s = settings.values, t = E.ac.currentTime;
    E.master.gain.setTargetAtTime(0.9 * s.volMaster, t, 0.05);
    E.busMusic.gain.setTargetAtTime(0.55 * s.volMusic, t, 0.1);
    E.busAmb.gain.setTargetAtTime(1.0 * s.volAmbience, t, 0.1);
    E.busSfx.gain.setTargetAtTime(1.0 * s.volSfx, t, 0.05); E.busUi.gain.setTargetAtTime(1.0 * s.volSfx, t, 0.05);
    E.busInner.gain.setTargetAtTime(1.0 * s.volSfx, t, 0.05);
  };
  settings.onChange(() => E.applyVolumes());
  // Indoors the outdoor bus is low-passed (~800 Hz) and cut ~5 dB; time constant 0.12 s = ~0.4 s to settle.
  E.INDOOR_LP = 800; E.INDOOR_CUT = 0.56;
  E.setIndoor = (on) => {
    on = !!on; if (!E.ac || !E.outLP || on === E.indoor) return; E.indoor = on; const t = E.ac.currentTime;
    E.indoorTarget = { cut: on ? E.INDOOR_CUT : 1, lp: on ? E.INDOOR_LP : 20000 };
    E.outLP.frequency.setTargetAtTime(E.indoorTarget.lp, t, 0.12); E.outCut.gain.setTargetAtTime(E.indoorTarget.cut, t, 0.12);
  };
  E.unlock = () => { const ac = E.ensure(); if (ac && ac.state !== 'running') ac.resume().catch(() => {}); return !!ac; };
  E.now = () => (E.ac ? E.ac.currentTime : 0);

  const rnd = (a, b) => a + Math.random() * (b - a);
  E.rnd = rnd;
  E.loopNoise = (kind, dest, gain = 1) => {
    const ac = E.ac; const s = ac.createBufferSource(); s.buffer = bufs[kind]; s.loop = true;
    s.loopStart = 0; s.loopEnd = s.buffer.duration; const g = ac.createGain(); g.gain.value = gain; s.connect(g); g.connect(dest);
    s.start(0, Math.random() * s.buffer.duration); return { src: s, out: g };
  };
  // Single oscillator note with an ADSR-ish envelope.
  E.tone = ({ type = 'sine', freq = 440, freq2 = null, t = null, dur = 0.3, gain = 0.2, attack = 0.005, dest, pan = 0, lp = 0, rev = 0, detune = 0, curve = 'exp' }) => {
    const ac = E.ac; if (!ac) return null; t = t ?? ac.currentTime;
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (freq2) o.frequency[curve === 'lin' ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime'](freq2, t + dur);
    if (detune) o.detune.value = detune;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = o; o.connect(g); out = g;
    if (lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; out.connect(f); out = f; }
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; out.connect(p); out = p; }
    out.connect(dest || E.busUi);
    if (rev) { const s = ac.createGain(); s.gain.value = rev * (E.indoor && dest === E.busOut ? 0.25 : 1); out.connect(s); s.connect(dest === E.busMusic || dest === E.busAmb || dest === E.busOut ? E.reverbIn : E.sfxRevIn); }
    o.start(t); o.stop(t + dur + 0.05); return o;
  };
  E.noise = ({ kind = 'white', t = null, dur = 0.1, gain = 0.2, attack = 0.003, filter = null, filter2 = null, dest, pan = 0, rev = 0 }) => {
    const ac = E.ac; if (!ac) return null; t = t ?? ac.currentTime;
    const s = ac.createBufferSource(); s.buffer = bufs[kind]; const off = Math.random() * (s.buffer.duration - dur - 0.1);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = s; s.connect(g); out = g;
    if (filter) {
      const f = ac.createBiquadFilter(); f.type = filter.type; f.frequency.setValueAtTime(filter.freq, t); f.Q.value = filter.q ?? 1;
      if (filter.freq2) f.frequency.exponentialRampToValueAtTime(filter.freq2, t + dur);
      // filter before the gain so the sweep shapes the noise
      s.disconnect(); s.connect(f); f.connect(g);
    }
    if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; out.connect(p); out = p; }
    out.connect(dest || E.busUi);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; out.connect(r); r.connect(E.sfxRevIn); }
    s.start(t, Math.max(0, off)); s.stop(t + dur + 0.05); return s;
  };
  E.level = () => { if (!E.analyser) return 0; const a = new Uint8Array(E.analyser.fftSize); E.analyser.getByteTimeDomainData(a); let s = 0; for (const v of a) { const x = (v - 128) / 128; s += x * x; } return Math.sqrt(s / a.length); };
  return E;
}
