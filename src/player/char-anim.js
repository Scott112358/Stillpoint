// Pose solver for the player character (real dt: the player is never frozen).
// Walk/run with weight shift, counter-rotating hips, wrist follow-through, accel/decel lean, coat hem and
// scarf-end springs, eyes that lead the head, blinking, and idle variety (watch, stretch, pockets, look about,
// weight shift) after a few seconds standing still.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
function spring(S, kx, kv, target, dt, stiff, damp) { const d = Math.min(dt, 0.05); S[kv] += ((target - S[kx]) * stiff - S[kv] * damp) * d; S[kx] += S[kv] * d; }
const ACTS = ['watch', 'look', 'pockets', 'shift', 'stretch', 'look', 'pockets'];

export function makeAnimator(get) {
  const S = { t: 0, phase: 0, move: 0, run: 0, air: 0, sit: 0, carry: 0, down: 0, headYaw: 0, headPitch: 0, blink: 0, nextBlink: 2, sway: 0, lean: 0,
    vPrev: 0, acc: 0, hemX: 0, hemV: 0, hemZ: 0, hemZV: 0, tailX: 0, tailV: 0, tailZ: 0, tailZV: 0, still: 0, act: null, actT: 0, actDur: 0, actSide: 1, nextAct: 5, sacc: 0, saccT: 0 };
  function animate(dt, a) {
    const P = get(); const { body, hips, torso, head, skirt, scarfTail, legL, legR, armL, armR, eyes, iris, blob, D } = P;
    const k = (r) => 1 - Math.exp(-r * dt);
    S.t += dt;
    const speed = a.speed;
    S.move += (clamp(speed / 1.1, 0, 1) - S.move) * k(10);
    S.run += (clamp((speed - 4.8) / 2.2, 0, 1) - S.run) * k(8);
    S.air += ((a.grounded ? 0 : 1) - S.air) * k(14);
    S.sit += ((a.sit ? 1 : 0) - S.sit) * k(9);
    S.carry += ((a.carry ? 1 : 0) - S.carry) * k(10);
    S.down += ((a.down ? 1 : 0) - S.down) * k(a.down ? 14 : 3.5);
    if (speed > 0.15) S.phase += dt * speed * 1.7;
    S.sway += ((a.turn || 0) - S.sway) * k(6);
    const acc = (speed - S.vPrev) / Math.max(dt, 1e-3); S.vPrev = speed; S.acc += (clamp(acc, -14, 14) - S.acc) * k(5);

    const m = S.move * (1 - S.air) * (1 - S.sit) * (1 - S.down);
    const s = Math.sin(S.phase), c = Math.cos(S.phase);
    const breathe = Math.sin(S.t * 1.7), idle = 1 - m;
    const legA = (0.5 + 0.48 * S.run) * m;
    const kneeK = (0.8 + 0.8 * S.run) * m;

    // base gait
    let hL = -s * legA, hR = s * legA;
    let kL = Math.max(0, c) * kneeK + 0.04 * m, kR = Math.max(0, -c) * kneeK + 0.04 * m;
    const armA = (0.42 + 0.62 * S.run) * m;
    let sL = s * armA, sR = -s * armA;
    let eL = -(0.1 + 0.95 * S.run) * m - 0.05 - Math.max(0, -s) * 0.18 * m, eR = -(0.1 + 0.95 * S.run) * m - 0.05 - Math.max(0, s) * 0.18 * m;
    let szL = -0.07 - 0.04 * breathe * idle, szR = 0.07 + 0.04 * breathe * idle;
    let wL = 0.22 * Math.sin(S.phase - 1.1) * m, wR = -0.22 * Math.sin(S.phase - 1.1) * m;
    let bodyY = Math.abs(c) * (0.028 + 0.045 * S.run) * m;
    let lean = (0.05 + 0.2 * S.run) * m + clamp(S.acc * 0.014, -0.1, 0.13) * (1 - S.sit) * (1 - S.down);
    let twist = s * (0.1 + 0.08 * S.run) * m;
    let bodyZRot = -S.sway * 0.12;
    let bodyX = s * 0.016 * m, hipRoll = s * 0.05 * m;
    let headYawAdd = 0, headPitchAdd = 0, headTilt = 0;

    // idle variety: after standing still for a while, one small action at a time
    const free = idle > 0.95 && S.sit < 0.05 && S.carry < 0.05 && S.down < 0.05 && S.air < 0.05 && a.headYaw == null;
    S.still = free ? S.still + dt : 0;
    if (!free) { S.act = null; S.nextAct = 4 + Math.random() * 4; }
    else if (!S.act && S.still > S.nextAct) { S.act = ACTS[Math.floor(Math.random() * ACTS.length)]; S.actT = 0; S.actDur = { watch: 2.6, look: 3.6, pockets: 8, shift: 4.5, stretch: 3.4 }[S.act]; S.actSide = Math.random() < 0.5 ? 1 : -1; }
    if (S.act) {
      S.actT += dt; const u = S.actT / S.actDur;
      if (u >= 1) { S.act = null; S.nextAct = S.still + 5 + Math.random() * 8; }
      else {
        const w = ease(clamp(Math.min(u / 0.18, (1 - u) / 0.18), 0, 1));
        if (S.act === 'watch') { sR = lerp(sR, -0.62, w); szR = lerp(szR, -0.45, w); eR = lerp(eR, -1.75, w); wR = lerp(wR, 0.35, w); headYawAdd = 0.4 * w; headPitchAdd = 0.5 * w; }
        else if (S.act === 'look') { headYawAdd = 0.8 * Math.sin(S.actT * 1.15) * w * S.actSide; twist += 0.1 * Math.sin(S.actT * 1.15) * w * S.actSide; }
        else if (S.act === 'pockets') { sL = lerp(sL, 0.14, w); sR = lerp(sR, 0.14, w); szL = lerp(szL, -0.2, w); szR = lerp(szR, 0.2, w); eL = lerp(eL, -0.62, w); eR = lerp(eR, -0.62, w); headYawAdd = 0.3 * Math.sin(S.actT * 0.6) * w; }
        else if (S.act === 'shift') { bodyX += 0.022 * w * S.actSide; hipRoll += 0.07 * w * S.actSide; if (S.actSide > 0) kL += 0.22 * w; else kR += 0.22 * w; }
        else if (S.act === 'stretch') { const q = w * (0.85 + 0.15 * Math.sin(S.actT * 3)); szL = lerp(szL, -2.7, q); szR = lerp(szR, 2.7, q); eL = lerp(eL, -0.3, q); eR = lerp(eR, -0.3, q); sL = lerp(sL, -0.25, q); sR = lerp(sR, -0.25, q); lean -= 0.09 * q; headPitchAdd = -0.25 * q; }
      }
    }

    // carrying: arms out in front
    const cr = S.carry;
    sL = lerp(sL, -1.12, cr); sR = lerp(sR, -1.12, cr);
    eL = lerp(eL, -0.55, cr); eR = lerp(eR, -0.55, cr);
    szL = lerp(szL, 0.3, cr); szR = lerp(szR, -0.3, cr);
    // airborne: knees tucked, arms up
    const ar = S.air;
    hL = lerp(hL, -0.7, ar); hR = lerp(hR, 0.15, ar);
    kL = lerp(kL, 1.05, ar); kR = lerp(kR, 0.4, ar);
    sL = lerp(sL, cr ? sL : -0.9, ar); sR = lerp(sR, cr ? sR : -0.5, ar);
    szL = lerp(szL, cr ? szL : -0.55, ar); szR = lerp(szR, cr ? szR : 0.45, ar);
    lean = lerp(lean, 0.12, ar);
    // sitting (drop is in world metres, so divide by the rig scale): hands rest on the thighs
    const st = S.sit;
    hL = lerp(hL, -1.5, st); hR = lerp(hR, -1.5, st);
    kL = lerp(kL, 1.45, st); kR = lerp(kR, 1.55, st);
    sL = lerp(sL, -0.62 + breathe * 0.01, st); sR = lerp(sR, -0.6 + breathe * 0.01, st);
    eL = lerp(eL, -0.8, st); eR = lerp(eR, -0.8, st); wL = lerp(wL, 0.3, st); wR = lerp(wR, 0.3, st);
    szL = lerp(szL, -0.12, st); szR = lerp(szR, 0.12, st);
    bodyY = lerp(bodyY, -0.46 / D.scale, st);
    lean = lerp(lean, 0.1, st);
    // knocked down: lying on back
    const dn = S.down;
    hL = lerp(hL, 0.1, dn); hR = lerp(hR, -0.12, dn); kL = lerp(kL, 0.15, dn); kR = lerp(kR, 0.3, dn);
    sL = lerp(sL, 0.1, dn); sR = lerp(sR, -0.2, dn); szL = lerp(szL, -0.5, dn); szR = lerp(szR, 0.6, dn);

    legL.hip.rotation.x = hL; legR.hip.rotation.x = hR;
    legL.knee.rotation.x = kL; legR.knee.rotation.x = kR;
    legL.hip.rotation.z = lerp(0, -0.07, st); legR.hip.rotation.z = lerp(0, 0.07, st);
    armL.sh.rotation.x = sL; armR.sh.rotation.x = sR;
    armL.sh.rotation.z = szL; armR.sh.rotation.z = szR;
    armL.elbow.rotation.x = eL; armR.elbow.rotation.x = eR;
    if (armL.wrist) { armL.wrist.rotation.x = wL; armR.wrist.rotation.x = wR; }

    body.position.y = bodyY + dn * 0.17;
    body.position.x = bodyX * (1 - dn);
    body.rotation.x = -dn * (Math.PI / 2 - 0.05);
    body.rotation.z = bodyZRot;
    hips.rotation.z = hipRoll;
    torso.rotation.x = lean + breathe * 0.006 * idle;
    torso.rotation.y = twist;
    torso.rotation.z = -hipRoll * 0.6;
    hips.rotation.y = -twist * 0.6;
    torso.scale.y = 1 + breathe * 0.008 * idle;
    // coat tail / skirt: kicks back with speed, swings with the stride and lags behind starts and stops (spring)
    const hemT = -lean * 0.4 - m * 0.18 - S.run * 0.25 + Math.abs(s) * 0.04 * m - clamp(S.acc * 0.02, -0.25, 0.25) * (1 - st);
    spring(S, 'hemX', 'hemV', hemT, dt, 70, 9); spring(S, 'hemZ', 'hemZV', Math.sin(S.phase - 0.7) * 0.06 * m - hipRoll * 0.5, dt, 50, 7);
    skirt.rotation.x = st > 0.5 ? lerp(S.hemX, 0, st) : S.hemX; skirt.rotation.z = S.hemZ * (1 - st);
    skirt.scale.y = lerp(1, 0.7, st);
    skirt.position.z = lerp(0, -0.05, st);
    // scarf ends hang forward from the knot and swing (never back into the chest)
    spring(S, 'tailX', 'tailV', 0.05 * m + 0.16 * S.run + 0.04 * Math.abs(Math.sin(S.phase * 2)) * m + clamp(S.acc * 0.012, 0, 0.14) + ar * 0.25, dt, 30, 4);
    spring(S, 'tailZ', 'tailZV', -twist * 1.1 - hipRoll * 0.8 + S.sway * 0.2, dt, 25, 3.5);
    scarfTail.rotation.x = -0.03 - clamp(S.tailX, 0, 0.5) - Math.max(0, lean) * 0.7 - st * 0.08;
    scarfTail.rotation.z = clamp(S.tailZ, -0.4, 0.4);

    // head: look toward target, otherwise idle wander; the eyes get there first
    const wantYaw = (a.headYaw != null ? a.headYaw : Math.sin(S.t * 0.37) * 0.22 * idle + Math.sin(S.t * 0.91) * 0.06) + headYawAdd;
    const wantPitch = (a.headPitch || 0) + Math.sin(S.t * 0.53) * 0.04 * idle + headPitchAdd;
    S.headYaw += (clamp(wantYaw, -1, 1) - S.headYaw) * k(6);
    S.headPitch += (wantPitch - S.headPitch) * k(6);
    head.rotation.y = S.headYaw - twist * 0.8;
    head.rotation.x = S.headPitch - lean * 0.8 + dn * 0.2;
    head.rotation.z = headTilt;
    S.saccT -= dt; if (S.saccT <= 0) { S.saccT = 0.5 + Math.random() * 1.8; S.sacc = (Math.random() - 0.5) * 0.08; }
    if (iris) { iris.rotation.y = clamp((wantYaw - S.headYaw) * 0.9 + S.sacc * idle, -0.12, 0.12); iris.rotation.x = clamp((wantPitch - S.headPitch) * 0.5, -0.06, 0.08); }

    // blink (real time: the player is never frozen)
    S.nextBlink -= dt;
    if (S.nextBlink <= 0) { S.blink = 0.13; S.nextBlink = 2 + Math.random() * 3.5; }
    S.blink = Math.max(0, S.blink - dt);
    if (eyes) eyes.scale.y = S.blink > 0 ? 0.1 : (S.act === 'stretch' ? 0.55 : 1);

    // blob shadow
    const lift = a.lift || 0;
    blob.scale.setScalar(clamp(1 - lift * 0.35, 0.5, 1)); blob.material.opacity = clamp(1 - lift * 0.3, 0.4, 1);
    blob.position.y = -lift + 0.03;
    return S.phase;
  }
  return { animate, state: S };
}
