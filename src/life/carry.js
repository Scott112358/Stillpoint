// Carry handles in the shape the player module expects: { object3D, setPosition, setRotation, carryDist, carryHeight, dropLabel, onDrop, release }.
import * as THREE from 'three';
export function makeCarryHandle(a, label, finish) {
  const proxy = new THREE.Object3D(); proxy.name = `carried_${a.id}`;
  return {
    kind: 'animal', id: a.id, name: label, animal: a, object3D: proxy, label, dropLabel: `Put ${label} down`,
    carryDist: 0.55, carryHeight: 0.95, radius: 0.3, dropDist: 0.9,
    setPosition(x, y, z) { a.x = x; a.y = y; a.z = z; proxy.position.set(x, y, z); },
    setRotation(r) { a.yaw = r + 0.25; proxy.rotation.y = r; },
    onDrop() {}, release() { finish(a); },
  };
}
