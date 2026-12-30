// Idle variety, talk gestures and mood faces for the townsfolk (used by anim.js; sim time only).
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

// kind: [duration s, weight]; kids and the elderly get a gentler set
const ACTS = { watch: [2.4, 2], stretch: [3.2, 1], pockets: [9, 3], look: [3.5, 3], scratch: [2.0, 1], shift: [4.5, 2], hips: [6, 1] };
const KID_ACTS = ['look', 'shift', 'scratch', 'look'];
const OLD_ACTS = ['look', 'pockets', 'shift', 'watch'];
function pickAct(npc) {
  const L = npc.look;
  if (L.kid) return KID_ACTS[Math.floor(Math.random() * KID_ACTS.length)];
  if (L.old) return OLD_ACTS[Math.floor(Math.random() * OLD_ACTS.length)];
  let tot = 0; for (const k in ACTS) tot += ACTS[k][1];
  let r = Math.random() * tot; for (const k in ACTS) { r -= ACTS[k][1]; if (r <= 0) return k; }
  return 'look';
}

export function idleAct(npc, A, p, dt, free) {
  if (!free) { if (A.act) { A.act = null; } A.idleNext = Math.max(A.idleNext, 2 + Math.random() * 3); return; }
  if (!A.act) {
    A.idleNext -= dt;
    if (A.idleNext <= 0) { A.act = pickAct(npc); A.actT = 0; A.actDur = ACTS[A.act][0] * (0.8 + Math.random() * 0.5); A.actSide = Math.random() < 0.5 ? 1 : -1; }
    else return;
  }
  A.actT += dt;
  const u = A.actT / A.actDur;
  if (u >= 1) { A.act = null; A.idleNext = 4 + Math.random() * 10; return; }
  const w = ease(clamp(Math.min(u / 0.2, (1 - u) / 0.2), 0, 1));
  const aL = p.aL, aR = p.aR, s = A.actSide;
  switch (A.act) {
    case 'watch': // raise the left wrist, look down at it
      aL.sw = lerp(aL.sw, 0.95, w); aL.ab = lerp(aL.ab, -0.25, w); aL.el = lerp(aL.el, 1.95, w); aL.wr = lerp(aL.wr, -0.5, w);
      p.actYaw = 0.3 * w; p.actPitch = 0.42 * w; break;
    case 'stretch': { // arms up, lean back a touch, a yawn
      const k = w * (0.85 + 0.15 * Math.sin(A.actT * 3));
      aL.ab = lerp(aL.ab, 2.7, k); aR.ab = lerp(aR.ab, 2.7, k); aL.el = lerp(aL.el, 0.35, k); aR.el = lerp(aR.el, 0.35, k); aL.sw = lerp(aL.sw, 0.3, k); aR.sw = lerp(aR.sw, 0.3, k);
      p.lean -= 0.1 * k; p.actPitch = -0.25 * k; p.mouth = Math.max(p.mouth, 0.7 * k * Math.max(0, Math.sin(Math.PI * u))); p.blink = Math.max(p.blink, 0.6 * k); break;
    }
    case 'pockets': // hands in coat pockets, shoulders a little up
      aL.sw = lerp(aL.sw, -0.12, w); aR.sw = lerp(aR.sw, -0.12, w); aL.ab = lerp(aL.ab, 0.2, w); aR.ab = lerp(aR.ab, 0.2, w); aL.el = lerp(aL.el, 0.62, w); aR.el = lerp(aR.el, 0.62, w); aL.wr = aR.wr = 0.3 * w;
      p.actYaw = 0.35 * Math.sin(A.actT * 0.6) * w; break;
    case 'look': // look round, as if for someone
      p.actYaw = 0.85 * Math.sin(A.actT * 1.1) * w * s; p.actPitch = -0.05 * w; p.twist += 0.12 * Math.sin(A.actT * 1.1) * w * s; p.brow = 0.03 * w; break;
    case 'scratch': // hand to the back of the head
      aR.sw = lerp(aR.sw, 0.55, w); aR.ab = lerp(aR.ab, 1.05, w); aR.el = lerp(aR.el, 2.35 + 0.1 * Math.sin(A.actT * 14), w); p.actTilt = 0.12 * w; p.actPitch = 0.08 * w; break;
    case 'shift': { // big weight shift onto one leg
      const k = w * s; p.sway += 0.028 * k; p.hipRoll += 0.08 * k; p.twist += 0.05 * k;
      const l = s > 0 ? p.lR : p.lL; l.kn += 0.22 * w; l.ft = l.sw - l.kn; l.splay += 0.06 * w; break;
    }
    case 'hips': // hands on hips
      aL.ab = lerp(aL.ab, 0.75, w); aR.ab = lerp(aR.ab, 0.75, w); aL.sw = lerp(aL.sw, -0.35, w); aR.sw = lerp(aR.sw, -0.35, w); aL.el = lerp(aL.el, 1.6, w); aR.el = lerp(aR.el, 1.6, w);
      p.actYaw = 0.25 * Math.sin(A.actT * 0.7) * w; break;
    default: break;
  }
}

// While speaking: a gesture every couple of seconds, blended so hands never snap.
const TALK = ['beat', 'open', 'beat', 'point', 'shrug', 'open', 'rest'];
export function talkAct(npc, A, p, dt, g) {
  A.gestureT += dt; A.talkT -= dt;
  if (A.talkT <= 0) { A.talkPrev = A.talkG; A.talkG = Math.floor(Math.random() * TALK.length); A.talkT = 1.4 + Math.random() * 1.8; A.talkBlend = 0; }
  A.talkBlend = Math.min(1, (A.talkBlend ?? 1) + dt * 3);
  const busyR = g === 'cup' || g === 'pint' || g === 'umbrella' || g === 'phone' || g === 'book';
  const k = 0.5 + 0.5 * Math.sin(A.gestureT * 2.1 + A.seed);
  const apply = (kind, w) => {
    if (w <= 0) return;
    const aL = p.aL, aR = p.aR;
    if (kind === 'beat') { if (!busyR) { aR.sw = lerp(aR.sw, 0.3 + 0.2 * k, w); aR.el = lerp(aR.el, 1.0 + 0.5 * Math.abs(Math.sin(A.gestureT * 4.2)), w); aR.wr = -0.3 * w; } aL.sw = lerp(aL.sw, 0.15, w); aL.el = lerp(aL.el, 0.6, w); }
    else if (kind === 'open') { if (!busyR) { aR.sw = lerp(aR.sw, 0.42, w); aR.ab = lerp(aR.ab, 0.42, w); aR.el = lerp(aR.el, 1.15, w); aR.wr = -0.45 * w; } aL.sw = lerp(aL.sw, 0.42, w); aL.ab = lerp(aL.ab, 0.42, w); aL.el = lerp(aL.el, 1.15, w); aL.wr = -0.45 * w; p.brow = 0.04 * w; }
    else if (kind === 'point') { if (!busyR) { aR.sw = lerp(aR.sw, 1.0, w); aR.ab = lerp(aR.ab, 0.12, w); aR.el = lerp(aR.el, 0.3, w); } p.actYaw = (p.actYaw || 0) - 0.15 * w; }
    else if (kind === 'shrug') { aL.ab = lerp(aL.ab, 0.5, w); aR.ab = busyR ? aR.ab : lerp(aR.ab, 0.5, w); aL.el = lerp(aL.el, 1.3, w); if (!busyR) aR.el = lerp(aR.el, 1.3, w); aL.wr = aR.wr = -0.5 * w; p.actTilt = 0.1 * w; p.brow = 0.06 * w; p.bob += 0.006 * w; }
    else { aL.sw = lerp(aL.sw, 0.12, w); aL.el = lerp(aL.el, 0.5, w); }
  };
  const b = A.talkBlend;
  apply(TALK[A.talkPrev ?? 0], 1 - b); apply(TALK[A.talkG], b);
}

// Mood → resting mouth curve and lids (brow shape is swapped by the rig from p.mood)
const SMILE = { cheerful: 0.75, merry: 0.85, content: 0.4, wistful: 0.12, lonely: -0.25, tired: -0.1, hungry: -0.15, anxious: -0.3, stressed: -0.45, irritable: -0.6, unwell: -0.35, low: -0.3, 'fed up': -0.4 };
export function moodFace(npc, A, p, dt) {
  const m = npc.mood || 'content';
  p.mood = m;
  const want = (SMILE[m] ?? 0.3) + (npc.listening ? 0.15 : 0) + (npc.lookAt && npc.chatWith ? 0.1 : 0);
  A.smile += (want - A.smile) * Math.min(1, dt * 2);
  p.smile = A.smile;
  p.lids = m === 'tired' || npc.sleepy ? 0.62 : m === 'irritable' ? 0.82 : 1;
  if (npc.listening) p.brow += 0.03 * Math.max(0, Math.sin(A.t * 1.3 + A.seed));
}
