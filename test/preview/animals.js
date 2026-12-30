import { paintAnimal } from '../../src/pixel/art/animals.js';
const w = document.createElement("div"); w.style.cssText = "padding:4px;background:#5b9a4c;display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end"; document.body.appendChild(w);
const t0 = performance.now();
function strip(s, anim, dirs, sc) { const row = document.createElement("div"); row.style.cssText = "display:flex;gap:1px;align-items:flex-end;background:#4a8a4a;padding:2px";
  for (const d of dirs) for (const fi of s.anims[anim][d]) { const c = document.createElement('canvas'); c.width = s.fw; c.height = s.fh; c.style.width = s.fw * sc + 'px'; const g = c.getContext('2d'); const f = s.frames[fi]; g.drawImage(s.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); row.appendChild(c); } w.appendChild(row); }
const defs = [['dog', { color: 0xd8a85c, size: 1 }, ['idle', 'walk', 'run', 'sit', 'lie']], ['dog', { color: 0x24262b, size: 1.1, variant: 1 }, ['idle', 'walk', 'sit']], ['dog', { color: 0xb5b8be, size: 0.62, variant: 2 }, ['idle', 'walk']], ['dog', { color: 0x8a6a45, size: 0.8, variant: 3 }, ['idle', 'run']],
  ['cat', { color: 0xd9843a, variant: 'tabby' }, ['idle', 'walk', 'sit', 'lie']], ['cat', { color: 0x8b8f96, size: 1.15 }, ['idle', 'walk', 'sit', 'lie']], ['cat', { color: 0x2b2c31 }, ['idle', 'run']], ['cat', { color: 0xece7df, variant: 'tux' }, ['sit']],
  ['gull', {}, ['idle', 'walk', 'peck', 'look', 'fly', 'perch']], ['pigeon', {}, ['idle', 'walk', 'peck', 'fly']], ['duck', {}, ['idle', 'swim', 'dabble', 'fly']], ['duck', { hen: true }, ['idle', 'swim', 'fly']]];
for (const [k, o, an] of defs) { const s = paintAnimal(k, o); for (const a of an) strip(s, a, a === 'fly' || a === 'walk' || a === 'run' ? [4] : [0, 4, 8, 12], 4); }
const i = document.createElement('div'); i.textContent = 'ms ' + (performance.now() - t0).toFixed(0); document.body.prepend(i);
window.__done = true;
