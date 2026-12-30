// Sounds for phones and dispatch, synthesised on ctx.audio's WebAudio engine (no files):
// sirens (a wail for police/ambulance, the British hi-lo two-tone for the fire engine), loudest siren wins,
// panned by bearing and faded by distance, silent while time is still; a message ping, and the UK ringing
// tone for a call that is waiting to connect.
// Siren range (metres from the player): full presence inside REF (12 m), then amplitude falls as (REF/d)^1.3 (about -16 dB at 40 m, -31 dB at 100 m)
// and a smoothstep fade takes it to true silence between FADE0 (100 m) and RANGE (160 m). The siren is on the outdoor bus (busOut), so being
// indoors adds the shared low-pass + cut (engine.setIndoor): it sounds like it is passing outside the windows.
const REF = 12, FADE0 = 100, RANGE = 160, PEAK = 0.11;
export function sirenAmp(d) {
  if (d >= RANGE) return 0; const a = d <= REF ? 1 : Math.pow(REF / d, 1.3);
  const u = d <= FADE0 ? 0 : (d - FADE0) / (RANGE - FADE0); return a * (1 - u * u * (3 - 2 * u));
}
export function createPhoneAudio(ctx) {
  let S = null, phase = 0, ringing = 0, ringT = 0; const _v = new ctx.THREE.Vector3();
  const E = () => { const e = ctx.audio?.engine; return e && e.ready && e.ac?.state === 'running' ? e : null; };
  function build(e) {
    const ac = e.ac, o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o1.type = 'square'; o2.type = 'triangle'; o1.frequency.value = 700; o2.frequency.value = 700; lp.type = 'lowpass'; lp.frequency.value = 2400; g.gain.value = 0;
    const mix = ac.createGain(); mix.gain.value = 0.35; o1.connect(mix); o2.connect(g); mix.connect(g); g.connect(lp);
    if (pan) { lp.connect(pan); pan.connect(e.busOut); } else lp.connect(e.busOut);
    o1.start(); o2.start(); return { o1, o2, g, lp, pan };
  }
  return {
    update(dt) {
      // The positional mixer follows each dispatched unit. Older UI builds
      // without a mixer can still use the original phone siren.
      if(ctx.audio?.ambience?.inspect)return;
      const e = E(); if (!e) return;
      const T = ctx.life?.traffic, sir = T?.sirens || [], cam = ctx.camera.position, still = ctx.time.paused || ctx.time.hold;
      const pp = ctx.player?.position || cam; let best = null, bd = RANGE; // distance from the player (the camera can sit far back in the pixel view)
      if (!still) for (const v of sir) { if (!v.path) continue; const d = Math.hypot(v.x - pp.x, v.z - pp.z); if (d < bd) { bd = d; best = v; } }
      if (!best && !S) return; if (!S) S = build(e);
      const t = e.ac.currentTime;
      if (!best) { S.g.gain.setTargetAtTime(0, t, 0.08); S.tgt = { gain: 0, lp: 900, d: null }; return; }
      phase += dt;
      const fire = best.model === 'fire';
      const f = fire ? (Math.floor(phase / 0.75) & 1 ? 455 : 660) : 750 + 520 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2 / 4.2));
      S.o1.frequency.setTargetAtTime(f, t, fire ? 0.01 : 0.05); S.o2.frequency.setTargetAtTime(f * 1.005, t, fire ? 0.01 : 0.05);
      const k = Math.max(0, 1 - bd / RANGE), gT = PEAK * sirenAmp(bd), lpT = 900 + 2600 * k * k; S.tgt = { gain: gT, lp: lpT, d: bd };
      S.g.gain.setTargetAtTime(gT, t, 0.1); S.lp.frequency.setTargetAtTime(lpT, t, 0.2);
      if (S.pan) { const fw = ctx.camera.getWorldDirection(_v); { const dx = best.x - cam.x, dz = best.z - cam.z, l = Math.hypot(dx, dz) || 1, rx = -fw.z, rz = fw.x; S.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, (dx * rx + dz * rz) / l)), t, 0.1); } }
    },
    sirenAmp, get sirenTarget() { return S?.tgt || null; }, // test hooks
    ping() { const e = E(); if (!e) return; e.tone({ freq: 1318, dur: 0.18, gain: 0.05, dest: e.busUi }); e.tone({ freq: 1760, t: e.now() + 0.11, dur: 0.3, gain: 0.045, dest: e.busUi, rev: 0.3 }); },
    // UK ringing tone while a call waits to connect (real time: it rings on even in the stillness)
    ring(on) { ringing = on ? 1 : 0; ringT = 0; },
    tickRing(dt) {
      if (!ringing) return; const e = E(); if (!e) return; ringT -= dt; if (ringT > 0) return; ringT = 3.0;
      for (const d of [0, 0.6]) for (const f of [400, 450]) e.tone({ freq: f, t: e.now() + d, dur: 0.4, gain: 0.03, dest: e.busUi, attack: 0.01 });
    },
    beep(n = 1) { const e = E(); if (!e) return; for (let i = 0; i < n; i++) e.tone({ freq: 1400, t: e.now() + i * 0.12, dur: 0.07, gain: 0.03, dest: e.busUi }); },
  };
}
