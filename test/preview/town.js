// Whole-town paint (timing) + a 1× street scene composed at world positions.
// node test/preview.cjs test/preview/town.js town 1600 1200   (window.SCENE = [x0, z0] in metres, window.NIGHT)
import * as L from '../../src/core/layout.js';
import { townSpecs } from '../../src/pixel/art/buildings-town.js';
import { paintBuilding, clearBuildingCache } from '../../src/pixel/art/buildings.js';
import { paintLandmarks } from '../../src/pixel/art/landmarks-town.js';

const PPM = 16; const [SX, SZ] = window.SCENE || [-100, 92]; const VW = 1600, VH = 1200;
clearBuildingCache();
const t0 = performance.now(); const specs = townSpecs(L); const t1 = performance.now();
const sprites = []; let err = 0;
for (const s of specs) { try { const b = paintBuilding(s); sprites.push({ ...b, wx: s.x, wz: s.z + s.d / 2, layer: 'sorted', id: s.id }); } catch (e) { if (err++ < 3) console.error(s.id + ' ' + e.stack.split(String.fromCharCode(10)).slice(0, 3).join(' | ')); } }
const t2 = performance.now(); let lm = []; try { lm = paintLandmarks(); } catch (e) { console.error(e.stack); } const t3 = performance.now();
const info = document.createElement('div'); info.style.cssText = 'position:absolute;left:4px;top:4px;color:#fff;font:12px monospace;background:#0008;padding:2px 4px;z-index:2';
info.textContent = `${specs.length} buildings painted in ${(t2 - t1).toFixed(0)} ms (+specs ${(t1 - t0).toFixed(0)} ms), ${lm.length} landmark sprites in ${(t3 - t2).toFixed(0)} ms`;
document.body.appendChild(info);
const c = document.createElement('canvas'); c.width = VW; c.height = VH; document.body.appendChild(c); const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
const ox = SX * PPM, oz = SZ * PPM; const X = (x) => Math.round(x * PPM - ox), Z = (z) => Math.round(z * PPM - oz);
// ground: grass blocks, pavements, roads, promenade, sea
g.fillStyle = '#5b9a4c'; g.fillRect(0, 0, VW, VH);
for (const z of L.ZS) { g.fillStyle = '#c2bdb3'; g.fillRect(0, Z(z - 11), VW, 22 * PPM); }
for (const x of L.XS) { g.fillStyle = '#c2bdb3'; g.fillRect(X(x - 11), 0, 22 * PPM, VH); }
for (const z of L.ZS) { g.fillStyle = '#4a4e59'; g.fillRect(0, Z(z - 6), VW, 12 * PPM); g.fillStyle = '#d9d4c8'; for (let x = -2000; x < 2000; x += 6) g.fillRect(X(x), Z(z) - 1, 3 * PPM, 2); }
for (const x of L.XS) { g.fillStyle = '#4a4e59'; g.fillRect(X(x - 6), 0, 12 * PPM, VH); }
g.fillStyle = '#d9d4c8'; g.fillRect(0, Z(L.PROMENADE.z0), VW, (L.SEA_Z - L.PROMENADE.z0) * PPM);
g.fillStyle = '#e8d29a'; g.fillRect(0, Z(L.SEA_Z), VW, 4 * PPM); g.fillStyle = '#2c7180'; g.fillRect(0, Z(L.SEA_Z + 4), VW, VH);
const all = [...sprites, ...lm]; const vis = (s) => { const x = X(s.wx) - s.ax, y = Z(s.wz) - s.ay; return x < VW && y < VH && x + s.w > 0 && y + s.h > 0; };
const draw = (s, night) => { const x = X(s.wx) - s.ax, y = Z(s.wz) - s.ay; g.drawImage(s.canvas, x, y); for (const a of s.anims || []) g.drawImage(a.frames[0], x + a.x, y + a.y); };
for (const s of all.filter((s) => s.layer === 'ground' && vis(s))) draw(s);
const sorted = all.filter((s) => s.layer === 'sorted' && vis(s)).sort((a, b) => a.wz - b.wz); for (const s of sorted) draw(s);
for (const s of all.filter((s) => s.layer === 'over' && vis(s))) draw(s);
if (window.NIGHT) { g.fillStyle = 'rgba(12,16,44,0.72)'; g.fillRect(0, 0, VW, VH); g.globalCompositeOperation = 'lighter'; for (const s of all) if (s.glow && vis(s)) g.drawImage(s.glow, X(s.wx) - s.ax, Z(s.wz) - s.ay); g.globalCompositeOperation = 'source-over'; }
window.__done = true;
