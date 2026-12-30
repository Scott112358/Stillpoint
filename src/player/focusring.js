// The gold ring on the ground under whatever E/F/G would act on (person, animal, car, door, bench...), so you can
// see what you are about to interact with. This is its state ({visible, opacity, scale, x, y, z}, published as
// player.focusRing); pixel/actors.js draws it. It follows the target every frame, breathes gently and fades
// between targets, with a quiet tick when the target changes.
import * as THREE from 'three';

export function createFocusRing(ctx) {
  const v = new THREE.Vector3(); let target = null, a = 0, t = 0, r = 0.6;
  const st = { visible: false, opacity: 0, scale: r, x: 0, y: 0, z: 0 };
  const R = { state: st };
  R.set = (it) => {
    if (it === target) return;
    if (it && ctx.time && !ctx.ui?.modalOpen) ctx.audio?.play?.('focus');
    target = it; a = Math.min(a, 0.35); // quick dip so a new target reads as new
    if (it) r = Math.max(0.45, Math.min(1.7, (it.kind === 'vehicle' || it.kind === 'car' ? 2.3 : it.kind === 'npc' ? 0.55 : it.kind === 'animal' ? 0.5 : (it.radius ?? 1.5) * 0.3)));
  };
  R.update = (dt) => {
    t += dt;
    const want = target ? 1 : 0; a += (want - a) * (1 - Math.exp(-(want ? 9 : 14) * dt));
    if (a < 0.02 && !target) { st.visible = false; return; }
    if (target) {
      try { target.getPosition(v); } catch { return; }
      const gy = ctx.world?.groundHeight ? ctx.world.groundHeight(v.x, v.z) : 0;
      st.x = v.x; st.y = Math.max(gy, Math.min(v.y, gy + 2.5)) + 0.04; st.z = v.z;
    }
    const breathe = 1 + Math.sin(t * 3.2) * 0.05;
    st.scale = r * breathe * (0.85 + 0.15 * a);
    st.opacity = 0.62 * a * (0.85 + 0.15 * Math.sin(t * 3.2 + 1));
    st.visible = true;
  };
  return R;
}
