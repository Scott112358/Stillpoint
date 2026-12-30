// Landmarks contact sheet. node test/preview.cjs test/preview/landmarks.js landmarks 1600 1200
import { paintLandmarks } from '../../src/pixel/art/landmarks-town.js';
import { paintSmoke, paintBeam } from '../../src/pixel/art/landmarks.js';
import { paintClock } from '../../src/pixel/art/landmarks-clock.js';

const SC = window.ZOOM || 1;
document.body.style.background = '#2c7180';
const t0 = performance.now(); let items = [];
try { items = paintLandmarks(); } catch (e) { console.error(e.stack.split(String.fromCharCode(10)).slice(0, 4).join(' | ')); }
const ms = performance.now() - t0;
const info = document.createElement('div'); info.textContent = `${items.length} landmark sprites in ${ms.toFixed(0)} ms`; info.style.cssText = 'color:#fff;font:12px monospace;padding:4px'; document.body.appendChild(info);
const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;padding:6px'; document.body.appendChild(wrap);
const seen = new Set(); const only = window.ONLY;
const add = (it, label) => {
  const c = document.createElement('canvas'); c.width = it.w * SC; c.height = (it.h + 10) * SC; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.fillStyle = it.layer === 'ground' ? '#3f8f94' : '#5b9a4c'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(it.canvas, 0, 0, it.w * SC, it.h * SC);
  if (window.NIGHT && it.glow) { g.fillStyle = 'rgba(10,15,40,0.7)'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter'; g.drawImage(it.glow, 0, 0, it.w * SC, it.h * SC); g.globalCompositeOperation = 'source-over'; }
  for (const a of it.anims || []) g.drawImage(a.frames[0], a.x * SC, a.y * SC, a.frames[0].width * SC, a.frames[0].height * SC);
  g.fillStyle = '#fff'; g.font = '9px monospace'; g.fillText(label, 2, c.height - 2); wrap.appendChild(c);
};
for (const it of items) { const key = it.id + it.w; if (seen.has(key) && it.id !== 'beachhut') continue; if (it.id === 'beachhut' && seen.size && [...seen].filter((k) => k.startsWith('beachhut')).length > 3) continue; if (only && !only.includes(it.id)) continue; seen.add(key); add(it, it.id); }
const sm = paintSmoke(); for (const f of sm.frames) add({ canvas: f, w: sm.w, h: sm.h }, 'sm');
const bm = paintBeam(); add({ canvas: bm.frames[1], w: bm.w, h: bm.h }, 'beam');
for (const [h, m] of [[10, 10], [3, 45]]) { const ck = paintClock(h, m, 27); add({ canvas: ck.canvas, w: ck.w, h: ck.h }, `${h}:${m}`); }
window.__done = true;
