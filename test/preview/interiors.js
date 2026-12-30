// Interiors preview. node test/preview.cjs test/preview/interiors.js interiors 1600 1200
import { paintInterior } from '../../src/pixel/art/interiors.js';
import { specFromPlace } from '../../src/pixel/art/buildings.js';
import { PLACES } from '../../src/core/layout.js';

const SC = window.ZOOM || 2; const IDS = window.IDS || [['cafe', 0], ['pub', 0], ['home', 0], ['home', 1]];
document.body.style.background = '#3f7a45';
const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px;padding:6px'; document.body.appendChild(wrap);
const extra = { chippy: { id: 'chippy', type: 'chippy', w: 12, d: 9, facing: 's' }, newsagent: { id: 'newsagent', type: 'newsagent', w: 12, d: 13, facing: 's' }, res: { id: 'res', type: 'residence', w: 15, d: 13, facing: 's' } };
const t0 = performance.now(); const outs = [];
for (const [id, fl] of IDS) {
  const s = extra[id] || specFromPlace(PLACES.find((p) => p.id === id));
  try { outs.push([id, fl, paintInterior(s, null, { floor: fl })]); } catch (e) { console.error(id + ': ' + e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
}
const ms = performance.now() - t0; const info = document.createElement('div'); info.textContent = `interiors in ${ms.toFixed(0)} ms`; info.style.color = '#fff'; document.body.prepend(info);
for (const [id, fl, r] of outs) {
  const oy = r.walls.oy; const c = document.createElement('canvas'); c.width = r.floor.w * SC; c.height = (r.floor.h + oy + 10) * SC; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.scale(SC, SC); g.fillStyle = '#5b9a4c'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(r.floor.canvas, 0, oy); g.drawImage(r.walls.canvas, 0, 0);
  for (const f of r.furniture) g.drawImage(f.canvas, Math.round(f.x * 16 - f.ax), Math.round(oy + f.z * 16 - f.ay));
  g.drawImage(r.front.canvas, 0, oy + r.floor.h - r.front.ay);
  g.fillStyle = '#fff'; g.font = '8px monospace'; g.fillText(`${id} ${fl}`, 2, r.floor.h + oy + 8);
  wrap.appendChild(c);
}
window.__done = true;
