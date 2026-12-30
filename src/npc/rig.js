// Rig: one NPC's body proportions (d, in metres; d.H is the standing height) and the props in its hands.
// The pose maths (anim.js) and the pixel view's sprite scale read d; the pixel view draws the person itself.
// The NPC faces +Z locally; its left is +X. Limbs hang along -Y from their joint.
export class Rig {
  constructor(look) {
    this.look = look; this.propR = null; this.propL = null;
    const L = look, H = L.H;
    // proportions — chunky and charming rather than realistic
    const kidK = L.kid ? 1.22 : L.teen ? 1.07 : 1;
    this.d = {
      H, headR: H * 0.09 * kidK,
      legLen: H * (L.kid ? 0.41 : 0.455),
      shW: H * 0.118 * L.build.w, hipW: H * 0.058 * L.build.w,
      depth: H * 0.078 * L.build.d, armR: H * 0.036 * Math.sqrt(L.build.w), legR: H * 0.05 * Math.sqrt(L.build.w),
      uLen: H * 0.16, fLen: H * 0.145, handR: H * 0.03 * (L.kid ? 1.15 : 1),
      ankleH: H * 0.045, neck: H * 0.022, eyeK: L.kid ? 1.14 : L.old ? 0.94 : 1,
    };
    const d = this.d;
    d.thighLen = (d.legLen - d.ankleH) * 0.52; d.shinLen = (d.legLen - d.ankleH) * 0.48;
    d.torsoLen = H - d.legLen - d.headR * 1.95 - d.neck;
  }
  // hand 'L' | 'R', key: 'phone' | 'cup' | 'pint' | 'book' | 'shopbag' | 'cane' | 'umbrella' | null
  setProp(hand, key) { if (hand === 'L') this.propL = key || null; else this.propR = key || null; }
}
