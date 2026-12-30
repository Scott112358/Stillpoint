// 3× zoom of selected buildings (edit IDS while iterating). node test/preview.cjs test/preview/buildings-zoom.js bzoom 1600 1200
import { paintBuilding, specFromPlace } from '../../src/pixel/art/buildings.js';
import { PLACES, RESIDENCES } from '../../src/core/layout.js';

const IDS = (window.ZOOM_IDS || ['home', 'cafe', 'bakery', 'pub', 'res']);
const SC = window.ZOOM || 3; const NIGHT = window.NIGHT || false;
document.body.style.background = '#3f7a45';
const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;padding:6px'; document.body.appendChild(wrap);
const extra = { res: specFromPlace(RESIDENCES[2]), row: { id: 'row1', type: 'terrace', w: 34, d: 12, h: 9, facing: 's', seed: 11 }, shopA: { id: 'shopA', type: 'shop', name: 'Marlow Books', w: 8, d: 13, h: 10, facing: 's', seed: 3 }, hotel: { id: 'hotel1', type: 'hotel', name: 'Sea View Hotel', w: 11, d: 14, h: 13, facing: 's', seed: 5 },
  newsagent: { id: 'newsagent', type: 'newsagent', name: 'Merrowby News', x: 0, z: 0, w: 12, d: 13, h: 8.5, facing: 's' }, chippy: { id: 'chippy', type: 'chippy', name: 'The Golden Haddock', w: 12, d: 9, h: 5.2, facing: 's' } };
for (const id of IDS) {
  const s = extra[id] || specFromPlace(PLACES.find((p) => p.id === id)); let b;
  try { b = paintBuilding(s); } catch (e) { console.error(id + ': ' + e.stack.split(String.fromCharCode(10)).slice(0, 3).join(' | ')); continue; }
  const crop = window.CROP ? Math.min(b.h, window.CROP) : b.h; const y0 = b.h - crop;
  const c = document.createElement('canvas'); c.width = b.w * SC; c.height = (crop + 10) * SC; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.fillStyle = '#5b9a4c'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#a8a49d'; g.fillRect(0, (b.ay - y0 - 2) * SC, c.width, c.height);
  g.drawImage(b.canvas, 0, y0, b.w, crop, 0, 0, b.w * SC, crop * SC);
  for (const a of b.anims) g.drawImage(a.frames[0], 0, 0, a.frames[0].width, a.frames[0].height, a.x * SC, (a.y - y0) * SC, a.frames[0].width * SC, a.frames[0].height * SC);
  if (NIGHT && b.glow) { g.fillStyle = 'rgba(10,15,40,0.7)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter'; g.drawImage(b.glow, 0, y0, b.w, crop, 0, 0, b.w * SC, crop * SC); g.globalCompositeOperation = 'source-over'; }
  wrap.appendChild(c);
}
window.__done = true;
