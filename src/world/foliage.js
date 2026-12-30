// Trees: each W.trees entry gets a trunk collider (or a planter's), and street trees a pit in the
// pavement (a ground decal the pixel ground bakes). The pixel view paints the trees (statics.js).
export function buildTrees(W) {
  for (const t of W.trees) {
    const y = t.y ?? 0;
    if (t.planter) W.colliders.push({ minX: t.x - 0.9, maxX: t.x + 0.9, minZ: t.z - 0.9, maxZ: t.z + 0.9, h: 0.6 });
    else W.colliders.push({ minX: t.x - 0.25, maxX: t.x + 0.25, minZ: t.z - 0.25, maxZ: t.z + 0.25, h: 4 });
    if (t.pit) { W.dm.setColor('#4a3a2c'); W.dm.rectXZ(t.x - 0.7, t.z - 0.7, t.x + 0.7, t.z + 0.7, y + 0.01); }
  }
}
