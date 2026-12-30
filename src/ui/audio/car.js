// Gear changes modulate the recorded car engine in motion.js. Keep the
// existing driver-only tyre feedback and indicator relay on the effects bus.
import { revs, reversing } from './motors.js';

export function createCarVoice(E) {
  let N = null, tickT = 0, tickOn = false;
  let rate=.76;
  function build() {
    const ac = E.ac, g = (v = 0) => { const n = ac.createGain(); n.gain.value = v; return n; };
    N = {};
    // tyres: band-passed noise for squeal, low rumble for road roar
    N.sq = g(0); N.sqF = ac.createBiquadFilter(); N.sqF.type = 'bandpass'; N.sqF.frequency.value = 2300; N.sqF.Q.value = 7; E.loopNoise('white', N.sqF); N.sqF.connect(N.sq); N.sq.connect(E.busSfx);
    N.road = g(0); const rf = ac.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 380; E.loopNoise('brown', rf); rf.connect(N.road); N.road.connect(E.busSfx);
  }
  const set = (p, v, tc = 0.06) => p.setTargetAtTime(v, E.ac.currentTime, tc);
  return {
    get rate() { return rate; },
    // o: { on, speed (m/s), throttle (-1..1), slip (0..1), ind (-1|0|1), paused }
    update(dt, o, vehicle) {
      if (!E.ready || E.ac.state !== 'running') return;
      if (!N) { if (!o.on) return; build(); }
      if (!o.on || o.paused) { rate=.76; set(N.sq.gain, 0, 0.08); set(N.road.gain, 0, 0.15); tickOn = false; return; }
      const v = Math.abs(o.speed);
      const target=revs(v,reversing(vehicle||o),o.throttle);
      rate+=(target-rate)*(1-Math.exp(-12*dt));
      set(N.sq.gain, Math.max(0, Math.min(1, o.slip - 0.15)) * 0.09 * Math.min(1, v / 4), 0.05);
      set(N.sqF.frequency, 2000 + 600 * Math.min(1, o.slip));
      set(N.road.gain, Math.min(1, v / 14) * 0.07);
      // indicator relay: tick-tock at ~1.6 Hz while indicating
      if (o.ind) { tickT -= dt; if (tickT <= 0) { tickT = 0.31; tickOn = !tickOn; E.tone({ type: 'square', freq: tickOn ? 1900 : 1500, dur: 0.018, gain: 0.03, dest: E.busUi }); } }
      else tickT = 0;
    },
  };
}
