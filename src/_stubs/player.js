// STUB — replaced by the player agent.
import * as THREE from 'three';
export async function init(ctx) {
  const { scene, camera, layout } = ctx;
  const obj = new THREE.Object3D(); // a plain node: the pixel view draws the player
  const s = layout.PROLOGUE.playerStart; obj.position.set(s.x, 0.9, s.z); scene.add(obj);
  const keys = new Set(); addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyQ') ctx.time.toggle(); }); addEventListener('keyup', (e) => keys.delete(e.code));
  let yaw = 0, pitch = 0.35; const fixed = ctx.qp('cam', null)?.split(',').map(Number);
  ctx.debug.orbit = (dx, dy) => { yaw -= dx * 0.005; pitch = Math.max(-0.2, Math.min(1.2, pitch + dy * 0.005)); };
  ctx.debug.teleport = (x, z) => obj.position.set(x, 0.9, z);
  const forward = new THREE.Vector3(0, 0, -1);
  return { object3D: obj, position: obj.position, forward, inventory: { list: () => [], has: () => false, add() {}, remove() {} }, stats: {},
    teleport: (x, z) => obj.position.set(x, 0.9, z), setControlEnabled() {},
    update(dt) {
      forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      const v = new THREE.Vector3(); if (keys.has('KeyW')) v.add(forward); if (keys.has('KeyS')) v.sub(forward);
      if (v.lengthSq()) obj.position.addScaledVector(v.normalize(), dt * 5);
      if (fixed) { camera.position.set(fixed[0], fixed[1], fixed[2]); camera.lookAt(fixed[3], fixed[4], fixed[5]); return; }
      camera.position.set(obj.position.x + Math.sin(yaw) * Math.cos(pitch) * 9, obj.position.y + Math.sin(pitch) * 9, obj.position.z + Math.cos(yaw) * Math.cos(pitch) * 9);
      camera.lookAt(obj.position.x, obj.position.y + 1, obj.position.z);
    } };
}
