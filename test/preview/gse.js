import { paintGSE } from '../../src/pixel/art/aircraft-gse.js';
const w = document.createElement('div'); w.style.cssText = 'display:flex;gap:8px;padding:8px;background:#d8c9a3;align-items:flex-end'; document.body.appendChild(w);
for (const k of ['stairs', 'tug', 'cart', 'cone']) { const s = paintGSE(k); const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.style.width = s.w * 5 + 'px'; c.getContext('2d').drawImage(s.canvas, 0, 0); w.appendChild(c); }
window.__done = true;
