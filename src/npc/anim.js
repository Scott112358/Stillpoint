// Procedural animation: walk/run cycles (weight shift, counter-rotating shoulders, follow-through),
// starts and stops (accel/decel lean), idle variety (watch, stretch, pockets, look about, scratch),
// sitting, talking (beats, open palms, points, shrugs), phone, wave, cup/pint, umbrella, cane, blinking,
// mood faces, eyes that lead the head, and secondary motion for coat hems and scarf ends.
// Writes npc.pose (angles) for the rig. Only ever advanced by simulation time: when the world stops,
// poses stop dead (the caller never calls animate with simDt === 0).
import { idleAct, talkAct, moodFace } from './anim-acts.js';

export function newPose() {
  return {
    bob: 0, lean: 0, sway: 0, twist: 0, hipRoll: 0, breath: 0,
    headYaw: 0, headPitch: 0, headTilt: 0, blink: 0, mouth: 0, sitY: null,
    eyeYaw: 0, eyePitch: 0, smile: 0.3, lids: 1, brow: 0, mood: null, hemX: 0, hemZ: 0, tailX: 0, tailZ: 0,
    aL: { sw: 0, ab: 0.1, el: 0.2, wr: 0 }, aR: { sw: 0, ab: 0.1, el: 0.2, wr: 0 },
    lL: { sw: 0, kn: 0.05, ft: 0, splay: 0.03 }, lR: { sw: 0, kn: 0.05, ft: 0, splay: 0.03 },
  };
}
export function newAnimState(seed) {
  return { phase: seed * 6.28, t: seed * 100, blinkT: 1 + seed * 3, blinkLeft: 0, vs: 0, vPrev: 0, acc: 0, headYaw: 0, headPitch: 0, glanceT: 0, glanceYaw: 0, gestureT: 0, seed,
    hemX: 0, hemV: 0, hemZ: 0, hemZV: 0, tailX: 0, tailV: 0, tailZ: 0, tailZV: 0, idleNext: 3 + seed * 8, act: null, actT: 0, talkG: 0, talkT: 0, sacc: 0, saccT: 0, smile: 0.3 };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
// critically-damped-ish spring toward target (secondary motion)
function spring(A, kx, kv, target, dt, stiff = 60, damp = 9) { const dd = Math.min(dt, 0.05); A[kv] += ((target - A[kx]) * stiff - A[kv] * damp) * dd; A[kx] += A[kv] * dd; }

// Stand-in-place pose with legs together (used when someone is put down after being carried).
export function settlePose(p) {
  p.sitY = null; p.bob = 0; p.lean = 0; p.twist = 0; p.sway = 0; p.hipRoll = 0; p.hemX = p.hemZ = p.tailX = p.tailZ = 0;
  for (const l of [p.lL, p.lR]) { l.sw = 0; l.kn = 0.05; l.ft = -0.05; l.splay = 0.04; }
  for (const a of [p.aL, p.aR]) { a.sw = 0.05; a.ab = 0.12; a.el = 0.25; a.wr = 0; }
}

// npc fields read: speed (m/s actual), animMode, gesture, speaking, listening, lookAt {x,z,y?}|null, yaw, rig.d, look, mood
export function animate(npc, dt) {
  const A = npc.anim, p = npc.pose, d = npc.rig.d, L = npc.look;
  A.t += dt;
  const t = A.t;
  // smoothed speed + acceleration (for starts/stops)
  A.vs += (npc.speed - A.vs) * Math.min(1, dt * 6);
  const v = A.vs;
  const acc = (npc.speed - A.vPrev) / Math.max(dt, 1e-3); A.vPrev = npc.speed;
  A.acc += (clamp(acc, -6, 6) - A.acc) * Math.min(1, dt * 4);
  const mode = npc.animMode; // 'walk' | 'idle' | 'sit' | 'sitGround' | 'lie'
  const old = L.old, kid = L.kid;
  // ── blink ─────────────────────────────────────────
  if (A.blinkLeft > 0) { A.blinkLeft -= dt; p.blink = A.blinkLeft > 0 ? 1 : 0; }
  else { A.blinkT -= dt; p.blink = 0; if (A.blinkT <= 0) { A.blinkLeft = 0.13; A.blinkT = 1.8 + ((Math.sin(t * 12.9898 + A.seed * 78.2) * 43758.5) % 1 + 1) % 1 * 4 + (Math.random() < 0.15 ? -1.5 : 0); } }
  if (npc.sleepy) p.blink = Math.max(p.blink, 0.55);
  p.breath = 0.012 * Math.sin(t * (v > 2 ? 4.5 : 1.7));
  p.mouth = npc.speaking ? Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 3.1)) : Math.max(0, p.mouth - dt * 4);
  p.sitY = null; p.hipRoll = 0; p.twist = 0; p.aL.wr = p.aR.wr = 0; p.brow = 0;
  let hemT = 0, hemZT = 0, tailT = 0, tailZT = 0, ph = A.phase;
  const g = npc.gesture; // 'phone' | 'phoneEar' | 'wave' | 'cup' | 'umbrella' | 'cane' | 'book' | 'pint' | 'arms' | 'hunch' | null
  const moving = v > 0.15 && mode === 'walk';
  if (mode === 'sit' || mode === 'sitGround') {
    const ground = mode === 'sitGround';
    p.sitY = ground ? d.legR * 0.9 : (npc.seatY ?? 0.45) + d.legR * 0.7;
    p.bob = 0; p.sway = 0.004 * Math.sin(t * 0.7 + A.seed);
    p.lean = ground ? -0.18 : 0.1 + 0.025 * Math.sin(t * 0.5) + (old ? 0.06 : 0);
    for (const [l, s] of [[p.lL, 1], [p.lR, -1]]) { l.sw = ground ? 1.42 : 1.5; l.kn = ground ? 0.25 + 0.05 * s : 1.42 + 0.06 * s; l.ft = ground ? -0.2 : l.sw - l.kn - 0.05; l.splay = ground ? 0.08 : 0.07; }
    for (const [a, s] of [[p.aL, 1], [p.aR, -1]]) { if (ground) { a.sw = -0.55; a.ab = 0.25; a.el = 0.05; } else { a.sw = 0.62 + 0.03 * s; a.ab = 0.1; a.el = 0.75; a.wr = -0.25; } }
    hemT = 0;
  } else if (v > 0.15 && mode !== 'idle') {
    // ── locomotion ────────────────────────────────
    const run = v > 2.2;
    const stride = d.H * (run ? 1.25 : 0.82) * (old ? 0.82 : 1) * (kid ? 1.1 : 1);
    A.phase += (v / stride) * Math.PI * 2 * dt;
    ph = A.phase;
    const amp = run ? 0.85 : clamp(0.26 + v * 0.13, 0.22, 0.5) * (old ? 0.75 : 1);
    const sL = amp * Math.sin(ph), sR = -sL;
    const kA = run ? 1.55 : 0.75;
    const knL = 0.08 + kA * Math.pow(Math.max(0, Math.cos(ph)), 1.5) + (run ? 0.25 : 0);
    const knR = 0.08 + kA * Math.pow(Math.max(0, -Math.cos(ph)), 1.5) + (run ? 0.25 : 0);
    p.lL.sw = sL; p.lL.kn = knL; p.lL.ft = (sL - knL) * 0.85 + (Math.cos(ph) > 0 ? 0.12 : 0); p.lL.splay = 0.02;
    p.lR.sw = sR; p.lR.kn = knR; p.lR.ft = (sR - knR) * 0.85 + (Math.cos(ph) < 0 ? 0.12 : 0); p.lR.splay = 0.02;
    // the longer leg carries the body: hips ride on it (natural bob, feet stay on the ground)
    const ext = (l) => d.thighLen * Math.cos(l.sw) + d.shinLen * Math.cos(l.kn - l.sw) + d.ankleH;
    p.bob = Math.max(ext(p.lL), ext(p.lR)) - d.legLen + (run ? 0.04 * Math.abs(Math.sin(ph)) : 0);
    p.lean = run ? 0.22 : 0.035 + v * 0.015;
    p.twist = (run ? 0.13 : 0.075) * Math.sin(ph);
    // weight shift over the stance leg
    p.sway = (0.016 + (L.build.w - 1) * 0.02) * Math.sin(ph) * (npc.tipsy ? 6 : 1);
    p.hipRoll = 0.05 * Math.sin(ph) * (L.sex === 'f' ? 1.4 : 1);
    const armK = run ? 1.3 : old ? 0.5 : 0.95;
    p.aL.sw = sR * armK; p.aR.sw = sL * armK;
    // elbows bend more on the forward swing and trail a little (follow-through); wrists flop behind
    p.aL.el = run ? 1.45 : 0.22 + 0.3 * Math.max(0, p.aL.sw) + 0.08 * Math.max(0, Math.sin(ph + 2.4));
    p.aR.el = run ? 1.45 : 0.22 + 0.3 * Math.max(0, p.aR.sw) + 0.08 * Math.max(0, Math.sin(ph - 0.7));
    p.aL.wr = 0.18 * Math.sin(ph + 2.0) * armK; p.aR.wr = -0.18 * Math.sin(ph + 2.0) * armK;
    p.aL.ab = p.aR.ab = 0.09 + (L.build.w - 1) * 0.3;
    if (npc.tipsy) { p.headTilt = 0.08 * Math.sin(t * 1.3); }
    hemT = -(0.06 + v * 0.05) - (run ? 0.16 : 0) + 0.035 * Math.sin(ph * 2) * Math.min(1, v);
    hemZT = 0.05 * Math.sin(ph - 0.6); tailT = 0.12 + v * 0.06 + 0.05 * Math.sin(ph * 2 + 1); tailZT = -p.twist * 1.2;
  } else {
    // ── idle: breathing, weight shift, little fidgets ─────
    const shift = Math.sin(t * 0.31 + A.seed);
    p.bob = -0.004 + 0.003 * Math.sin(t * 1.7);
    p.sway = 0.012 * shift;
    p.hipRoll = 0.03 * shift;
    p.lean = 0.01;
    p.lL.sw = 0.02; p.lL.kn = 0.04 + Math.max(0, shift) * 0.14; p.lL.ft = p.lL.sw - p.lL.kn; p.lL.splay = 0.05;
    p.lR.sw = -0.02; p.lR.kn = 0.04 + Math.max(0, -shift) * 0.14; p.lR.ft = p.lR.sw - p.lR.kn; p.lR.splay = 0.05;
    p.aL.sw = 0.03 * Math.sin(t * 0.8); p.aR.sw = 0.03 * Math.sin(t * 0.8 + 1);
    p.aL.ab = p.aR.ab = 0.1 + (L.build.w - 1) * 0.3; p.aL.el = p.aR.el = 0.2;
    if (npc.waitingCross) { p.aL.el = p.aR.el = 0.3; }
    tailZT = p.hipRoll * 0.5;
  }
  // starts and stops: lean into acceleration, rock back when braking
  if (mode !== 'sit' && mode !== 'sitGround') { p.lean += clamp(A.acc * 0.045, -0.12, 0.16); hemT -= clamp(A.acc * 0.05, -0.25, 0.25); tailT += clamp(A.acc * 0.04, -0.1, 0.2); }
  // secondary motion (springs, advanced by sim time only)
  spring(A, 'hemX', 'hemV', hemT, dt); spring(A, 'hemZ', 'hemZV', hemZT, dt, 45, 7);
  spring(A, 'tailX', 'tailV', tailT, dt, 30, 4); spring(A, 'tailZ', 'tailZV', tailZT, dt, 25, 4);
  p.hemX = clamp(A.hemX, -0.45, 0.2); p.hemZ = clamp(A.hemZ, -0.15, 0.15); p.tailX = clamp(A.tailX, -0.1, 0.45); p.tailZ = clamp(A.tailZ, -0.35, 0.35);
  // ── idle variety (only when standing about with free hands) ──
  const free = !moving && mode !== 'sit' && mode !== 'sitGround' && !npc.speaking && !npc.chatWith && !g && !npc.carryingBag;
  idleAct(npc, A, p, dt, free);
  // ── gestures layered on top ───────────────────────────
  if (g === 'phone') { p.aR.sw = 0.5; p.aR.el = 1.6; p.aR.ab = 0.05; p.aL.sw = 0.4; p.aL.el = 1.5; p.aL.ab = 0.05; p.headPitchAdd = 0.4; }
  else if (g === 'phoneEar') { p.aR.sw = 0.3; p.aR.ab = 0.55; p.aR.el = 2.55; p.headPitchAdd = 0.05; p.headTilt = -0.12; }
  else if (g === 'wave') { p.aR.ab = 2.5; p.aR.sw = 0.25; p.aR.el = 0.35 + 0.4 * Math.sin(t * 9); p.aR.wr = 0.3 * Math.sin(t * 9 + 1); p.brow = 0.04; }
  else if (g === 'cup' || g === 'pint') { p.aR.sw = moving ? 0.25 : 0.3; p.aR.el = 1.35 + (npc.speaking ? 0 : 0.15 * Math.max(0, Math.sin(t * 0.4 + A.seed) - 0.8) * 6); p.aR.ab = 0.12; }
  else if (g === 'umbrella') { p.aR.sw = 0.55; p.aR.el = 1.45; p.aR.ab = 0.15; }
  else if (g === 'book') { p.aL.sw = 0.5; p.aL.el = 1.45; p.aR.sw = 0.45; p.aR.el = 1.45; p.headPitchAdd = 0.45; }
  else if (g === 'cane') { p.aR.sw = 0.22 + (moving ? 0.12 * Math.sin(A.phase) : 0); p.aR.el = 0.25; p.aR.ab = 0.2; }
  else if (g === 'arms') { p.aL.sw = 0.6; p.aL.ab = -0.5; p.aL.el = 1.7; p.aR.sw = 0.6; p.aR.ab = -0.5; p.aR.el = 1.7; } // arms folded
  else if (g === 'hunch') { p.lean += 0.12; p.aL.ab = p.aR.ab = 0.02; p.aL.el = p.aR.el = 1.1; p.aL.sw *= 0.3; p.aR.sw *= 0.3; p.headPitchAdd = 0.2; }
  if (npc.carryingBag && g !== 'book') { p.aL.el = 0.08; p.aL.sw *= 0.3; p.aL.ab = 0.16; }
  // talking hands (beats, open palms, a point, a shrug)
  if (npc.speaking && !moving && g !== 'phoneEar' && g !== 'wave') talkAct(npc, A, p, dt, g);
  // ── head: look-at, glances, nods; the eyes lead ─────────
  let wantYaw = 0, wantPitch = (p.headPitchAdd || 0);
  p.headPitchAdd = 0;
  if (npc.lookAt) {
    const dx = npc.lookAt.x - npc.position.x, dz = npc.lookAt.z - npc.position.z;
    const rel = wrap(Math.atan2(dx, dz) - npc.yaw);
    if (Math.abs(rel) < 1.9) { wantYaw = clamp(rel, -1.1, 1.1); if (Math.abs(rel) > 1.1) p.twist += clamp(rel - wantYaw, -0.4, 0.4) * 0.6; }
    if (npc.lookAt.y != null) wantPitch += clamp(-(npc.lookAt.y - (d.H * 0.93)) / Math.max(1, Math.hypot(dx, dz)), -0.4, 0.5);
  } else {
    A.glanceT -= dt;
    if (A.glanceT <= 0) { A.glanceT = 1.5 + Math.random() * 4; A.glanceYaw = Math.random() < 0.55 ? 0 : (Math.random() - 0.5) * (v > 0.2 ? 0.9 : 1.6); }
    wantYaw = A.glanceYaw;
  }
  if (p.actYaw) { wantYaw += p.actYaw; p.actYaw = 0; }
  if (p.actPitch) { wantPitch += p.actPitch; p.actPitch = 0; }
  if (npc.listening) wantPitch += 0.06 * Math.max(0, Math.sin(t * 2.4 + A.seed)); // nodding along
  if (npc.speaking) wantPitch += 0.04 * Math.sin(t * 3.3);
  if (old && moving) wantPitch -= 0.1;
  const k = Math.min(1, dt * 4);
  A.headYaw += (wantYaw - A.headYaw) * k; A.headPitch += (wantPitch - A.headPitch) * k;
  p.headYaw = A.headYaw; p.headPitch = A.headPitch;
  // eyes get there first; tiny saccades while idle
  A.saccT -= dt; if (A.saccT <= 0) { A.saccT = 0.6 + Math.random() * 1.8; A.sacc = (Math.random() - 0.5) * 0.06; }
  p.eyeYaw = clamp((wantYaw - A.headYaw) * 0.8 + A.sacc, -0.085, 0.085);
  p.eyePitch = clamp((wantPitch - A.headPitch) * 0.5, -0.05, 0.06);
  if (!npc.tipsy && g !== 'phoneEar' && !p.actTilt) p.headTilt = npc.listening ? 0.07 * Math.sin(A.seed * 5) : 0;
  if (p.actTilt) { p.headTilt = p.actTilt; p.actTilt = 0; }
  moodFace(npc, A, p, dt);
}
