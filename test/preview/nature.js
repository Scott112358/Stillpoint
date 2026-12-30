// Contact sheet for nature sprites. node test/preview.cjs test/preview/nature.js nature 1500 1000
import { treeFor, paintTree, NATURE } from '../../src/pixel/art/nature.js';
const t0 = performance.now();
const root = document.body; root.style.background = '#8a8f86';
const row = (label) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;align-items:flex-end;gap:10px;margin:8px;flex-wrap:wrap'; const l = document.createElement('div'); l.textContent = label; l.style.cssText = 'width:100%;color:#fff;font:11px monospace'; d.appendChild(l); root.appendChild(d); return d; };
const show = (parent, sp, frame = 1, scale = 2) => { const f = sp.frames ? sp.frames[frame] : { x: 0, y: 0, w: sp.w, h: sp.h }; const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; c.getContext('2d').drawImage(sp.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); c.style.width = f.w * scale + 'px'; parent.appendChild(c); };
let r = row('trees: oak/sycamore/lime/blossom s m l, pine, palm (frame 1) 1x');
for (const k of ['oak', 'sycamore', 'lime', 'blossom', 'pine', 'palm']) for (const s of ['s', 'm', 'l']) show(r, paintTree(k, s, 0, 2), 1, 1);
r = row('autumn 0.5 / 1.0');
for (const k of ['oak', 'sycamore', 'lime', 'blossom']) { show(r, paintTree(k, 'm', 0.5, 3), 1, 1); show(r, paintTree(k, 'm', 1, 4), 1, 1); }
r = row('sway frames oak m at 2x');
for (let f = 0; f < 3; f++) show(r, paintTree('oak', 'm', 0, 2), f, 2);
r = row('bushes 2x');
for (const n of Object.keys(NATURE).filter((n) => /^(bush|topiary)/.test(n) && /_m$/.test(n))) show(r, NATURE[n](), 1, 2);
r = row('hedges: all 16 masks (2x) both styles');
for (const nm of ['hedges', 'hedges_flowering']) { const sp = NATURE[nm](); for (let m = 0; m < 16; m++) show(r, sp, m, 2); }
r = row('hedge run (3x3 ring) 2x'); { const sp = NATURE.hedges(); const c = document.createElement('canvas'); c.width = 16 * 8; c.height = 28 + 16 * 4; const g = c.getContext('2d'); g.fillStyle = '#5b9a4c'; g.fillRect(0, 0, c.width, c.height); const put = (x, y, m) => { const f = sp.frames[m]; g.drawImage(sp.canvas, f.x, f.y, 16, 28, x * 16, y * 16, 16, 28); }; put(0, 0, 2 | 4); for (let x = 1; x < 6; x++) put(x, 0, 2 | 8); put(6, 0, 4 | 8); put(0, 1, 1 | 4); put(6, 1, 1 | 4); put(0, 2, 1 | 2); for (let x = 1; x < 6; x++) put(x, 2, 2 | 8); put(6, 2, 1 | 8); c.style.width = c.width * 2 + 'px'; r.appendChild(c); }
r = row('small stuff 2x');
for (const n of ['tall_grass', 'reeds', 'rock_s', 'rock_m', 'rock_l', 'rock_mossy_m', 'rock_mossy_l', 'rockpool_0', 'seaweed', 'driftwood_0', 'driftwood_1', 'flowerbed_round_48_0', 'flowerbed_round_48_1', 'flowerbed_round_32_2', 'flowerbed_round_64_3']) show(r, NATURE[n](), 1, 2);
const t = document.createElement('div'); t.textContent = 'paint ms ' + Math.round(performance.now() - t0); t.style.color = '#fff'; root.appendChild(t);
window.__done = true;
