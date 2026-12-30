// Story props as plain scene nodes: position, rotation and visibility (what the story, carry and interaction
// code reads), plus the same userData hooks the events call (chalk setAlpha, fire / confetti update, the
// animals' legs and tail). Nothing here is drawn: the pixel view has no sprites for these props yet
// (see NOTES-story.md).
import * as THREE from 'three';

const node = (name) => { const g = new THREE.Object3D(); g.name = name; return g; };
const part = (g, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); g.add(o); return o; };

// ── Chalk marks: only "visible" in the stillness (setAlpha drives visible) ──
export function chalkMark(text, opts = {}) {
  const grp = node('chalk'); grp.userData.chalk = true; grp.userData.text = text; grp.userData.size = opts.size || 3.4; grp.userData.wall = !!opts.wall;
  grp.userData.setAlpha = (a) => { grp.userData.alpha = a; grp.visible = a > 0.01; };
  grp.userData.setAlpha(0);
  return grp;
}

// ── Small objects ──
export function flowerpot() { return node('flowerpot'); }
export function holdall() { return node('holdall'); }
export function ring() { return node('ring'); }
export function smallItem() { return node('item'); }
export function ball() { return node('ball'); }
export function pram() { return node('pram'); }
// Fire: update(sim) is a no-op hook (frozen when sim = 0 either way).
export function fire() { const g = node('fire'); g.userData.update = () => {}; return g; }
// Confetti: burst() / update(sim) hooks for the wedding moment.
export function confetti() { const g = node('confetti'); g.userData.burst = () => {}; g.userData.update = () => {}; return g; }

// ── Fallback vehicles / animals (only when life cannot provide them) ──
export function doubleDecker() { return node('bus'); } // front = +X
export function dog() {
  const g = node('dog');
  g.userData.legs = [[-0.08, 0.15], [0.08, 0.15], [-0.08, -0.15], [0.08, -0.15]].map(([x, z]) => part(g, x, 0.11, z));
  g.userData.tail = part(g, 0, 0.42, -0.27);
  return g;
}
export function cat() { const g = node('cat'); g.userData.tail = part(g, 0, 0.3, -0.2); return g; }
