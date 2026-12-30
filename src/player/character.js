// The player's body: the pivot skeleton the pose solver (char-anim.js) drives, its proportions (BODY) and the
// look. There is no geometry: the pixel view paints the player from player.appearance. The solver still runs
// because its walk phase times the footsteps and the bob of anything carried.
// Faces +Z at rotation.y = 0 (same convention as layout facing). Feet at y = 0.
import * as THREE from 'three';
import { DEFAULT_LOOK, sanitizeLook } from './appearance.js';
import { makeAnimator } from './char-anim.js';

// proportions in rig units (rig.scale = BODY.scale): shoulder / hip half-spacing, head scale
export const BODY = {
  male: { scale: 1.02, shX: 0.236, hipX: 0.1, tsx: 1.12, tsz: 0.84, prof: [0.19, 0.2, 0.19, 0.214, 0.222, 0.15, 0.085], pelvis: [1.08, 0.7, 0.9], arm: [0.056, 0.05], leg: [0.077, 0.064], hand: 0.048, head: 1, lip: '#9a5a4e' },
  female: { scale: 0.955, shX: 0.207, hipX: 0.104, tsx: 0.99, tsz: 0.86, prof: [0.2, 0.205, 0.162, 0.186, 0.198, 0.14, 0.085], pelvis: [1.3, 0.78, 1.0], arm: [0.047, 0.042], leg: [0.073, 0.06], hand: 0.043, head: 0.985, lip: '#b24a62' },
};
const KNOT = { y: 0.482, z: 0.15 }, EYE_Y = 0.166; // scarf knot and eye line, head-local

export function buildCharacter({ look: initial } = {}) {
  const root = new THREE.Group(); root.name = 'player';
  let rig = null, look = null, D = BODY.male;
  let body, hips, torso, head, skirt, scarfTail, legL, legR, armL, armR, eyes, iris;
  const pivot = (parent, x, y, z) => { const g = new THREE.Object3D(); g.position.set(x, y, z); parent.add(g); return g; };
  // the solver still scales and fades a contact-shadow node; nothing draws it
  const blob = new THREE.Object3D(); blob.material = { opacity: 1 }; root.add(blob);
  root.userData.isPlayer = true; root.userData.keepWarm = true;

  function build(l) {
    if (rig) root.remove(rig);
    look = l; D = BODY[l.body];
    rig = new THREE.Object3D(); rig.name = 'rig'; rig.scale.setScalar(D.scale); root.add(rig);
    body = pivot(rig, 0, 0, 0);
    hips = pivot(body, 0, 0.94, 0);
    torso = pivot(body, 0, 0.94, 0);
    skirt = pivot(hips, 0, 0, 0);
    scarfTail = pivot(torso, 0.035, KNOT.y, KNOT.z);
    head = pivot(torso, 0, 0.54, 0); head.scale.setScalar(D.head);
    eyes = pivot(head, 0, EYE_Y, 0); iris = pivot(eyes, 0, 0, 0);
    const mkLeg = (sx) => { const hip = pivot(hips, sx * D.hipX, 0, 0); return { hip, knee: pivot(hip, 0, -0.42, 0) }; };
    legL = mkLeg(-1); legR = mkLeg(1);
    const mkArm = (sx) => { const sh = pivot(torso, sx * D.shX, 0.44, 0), elbow = pivot(sh, 0, -0.30, 0); return { sh, elbow, wrist: pivot(elbow, 0, -0.30, 0) }; };
    armL = mkArm(-1); armR = mkArm(1);
    root.userData.height = 1.75 * D.scale;
  }
  build(sanitizeLook(initial || DEFAULT_LOOK));

  // ── Pose solver (char-anim.js) ──
  const anim = makeAnimator(() => ({ body, hips, torso, head, skirt, scarfTail, legL, legR, armL, armR, eyes, iris, blob, D }));
  return {
    root, animate: anim.animate, state: anim.state, blob,
    get look() { return look; },
    setLook(l) { build(sanitizeLook(l)); return look; },
    dispose() { if (rig) root.remove(rig); },
  };
}
