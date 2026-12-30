// Contact sheet for the fire painters (src/pixel/art/fire.js). node test/preview.cjs test/preview/fire.js fire 1500 1000
import { paintFlame, FLAME_KINDS, paintWindowFire, paintPuffs, paintEmbers, paintDrops, paintScorch, paintHaze, paintChar } from '../../src/pixel/art/fire.js';
const t0 = performance.now();
const root = document.body; root.style.background = '#8a8f86';
const row = (label, bg) => { const d = document.createElement('div'); d.style.cssText = `display:flex;align-items:flex-end;gap:10px;margin:6px;flex-wrap:wrap;padding:4px;background:${bg || 'transparent'}`; const l = document.createElement('div'); l.textContent = label; l.style.cssText = 'width:100%;color:#fff;font:11px monospace'; d.appendChild(l); root.appendChild(d); return d; };
const show = (parent, sp, frame = 0, scale = 3, mode = 'day', tint = null) => {
  const f = sp.frames[frame]; const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const g = c.getContext('2d');
  g.drawImage(sp.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
  if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, f.w, f.h); g.globalCompositeOperation = 'destination-in'; g.drawImage(sp.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.globalCompositeOperation = 'source-over'; }
  if (mode === 'night') { g.globalCompositeOperation = 'multiply'; g.fillStyle = '#3a3f5a'; g.fillRect(0, 0, f.w, f.h); g.globalCompositeOperation = 'destination-in'; g.drawImage(sp.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.globalCompositeOperation = 'lighten'; if (sp.glow) g.drawImage(sp.glow, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.globalCompositeOperation = 'source-over'; }
  c.style.width = f.w * scale + 'px'; c.style.imageRendering = 'pixelated'; parent.appendChild(c);
};
for (const k of Object.keys(FLAME_KINDS)) { const r = row(`flame ${k} v0 (8 frames) + v1 frame 0..3 night`); const a = paintFlame(k, 0), b = paintFlame(k, 1); for (let f = 0; f < 8; f++) show(r, a, f, 3); for (let f = 0; f < 4; f++) show(r, b, f, 3, 'night'); }
let r = row('window fire 10x14, 6x10, 20x16, 40x24 (day / night)', '#d9cfbd');
for (const [w, h] of [[10, 14], [6, 10], [20, 16], [40, 24]]) { const a = paintWindowFire(w, h); for (let f = 0; f < 4; f++) show(r, a, f, 3); show(r, a, 0, 3, 'night'); }
r = row('puffs raw / dark smoke tint / steam', '#9fb3a0');
const P = paintPuffs(); for (let f = 0; f < P.frames.length; f++) show(r, P, f, 3);
r = row('', '#9fb3a0'); for (let f = 0; f < P.frames.length; f++) show(r, P, f, 3, 'day', '#5c554f');
r = row('embers, drops, scorch, char, haze', '#c2bdb3');
const E = paintEmbers(); for (let f = 0; f < 4; f++) show(r, E, f, 6, 'night');
const D = paintDrops(); for (let f = 0; f < 3; f++) show(r, D, f, 6);
for (const w of [8, 12, 20]) show(r, paintScorch(w), 0, 3);
const C = paintChar(30, 16); show(r, C, 0, 3); show(r, C, 1, 3, 'night');
for (let l = 0; l < 4; l++) show(r, paintHaze(60, l), 0, 3);
const t = document.createElement('div'); t.textContent = 'paint ms ' + Math.round(performance.now() - t0); t.style.color = '#fff'; root.appendChild(t);
window.__done = true;
