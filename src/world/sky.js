// Sun and moon: the sun rises in the east (+X), stands south (+Z, over the sea) at noon and sets in the
// west; the moon is opposite, never below 0.12 rad. S.elev is the sun's elevation in degrees, S.night
// 0..1 (full night once the sun is 12° down). The pixel view lights and shades from these (fx/).
import * as THREE from 'three';

export function makeSky() {
  const S = { elev: 0, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), night: 0 };
  function update(hour) {
    const a = ((hour - 6) / 12) * Math.PI;
    const elevRad = Math.sin(a) * THREE.MathUtils.degToRad(56);
    S.sunDir.set(Math.cos(a) * Math.cos(elevRad), Math.sin(elevRad), Math.sin(a) * Math.cos(elevRad)).normalize();
    S.elev = THREE.MathUtils.radToDeg(elevRad);
    const am = a + Math.PI; const mElev = Math.max(0.12, -elevRad * 0.85);
    S.moonDir.set(Math.cos(am) * Math.cos(mElev), Math.sin(mElev), Math.sin(am) * Math.cos(mElev)).normalize();
    S.night = THREE.MathUtils.clamp((-S.elev - 2) / 10, 0, 1);
  }
  return { S, update };
}
