// STUB — replaced by the world agent. Data only: building footprints as colliders, flat ground, no weather.
export async function init(ctx) {
  const L = ctx.layout; const colliders = [];
  for (const p of [...L.PLACES, ...L.RESIDENCES]) {
    colliders.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2, h: p.h });
  }
  return {
    colliders, interiors: {}, weather: 'clear', pauseFx: 0, lampsOn: false,
    groundHeight: () => 0, doorOf: (id) => L.placePos(id), setWeather() {},
    collide(x, z, r) { for (const c of colliders) { if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) { const dl = x - (c.minX - r), dr = c.maxX + r - x, dt = z - (c.minZ - r), db = c.maxZ + r - z; const m = Math.min(dl, dr, dt, db); if (m === dl) x = c.minX - r; else if (m === dr) x = c.maxX + r; else if (m === dt) z = c.minZ - r; else z = c.maxZ + r; } } return { x, z }; },
    update() {},
  };
}
