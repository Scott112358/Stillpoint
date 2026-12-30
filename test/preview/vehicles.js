import { paintVehicle, vehicleFrame } from '../../src/pixel/art/vehicles.js';
const SC = 2;
function draw(sheet, fi, scale, bg = '#5a5d66', night = false) {
  const c = document.createElement('canvas'); c.width = sheet.fw; c.height = sheet.fh; c.style.width = sheet.fw * scale + 'px'; c.style.height = sheet.fh * scale + 'px';
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); const f = sheet.frames[fi];
  g.drawImage(sheet.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
  if (night) { g.globalCompositeOperation = 'lighter'; g.drawImage(sheet.glow, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
  return c;
}
const t0 = performance.now(); const wrap = document.createElement('div'); wrap.style.cssText = 'padding:6px'; document.body.appendChild(wrap);
const rows = [
  ['hatch', { color: 0x2f5d46 }], ['hatch', { color: 0xa8423a }], ['hatch', { color: 0xd6a53a }], ['estate', { color: 0x1f3552 }], ['van', { color: 0xf4f4f1 }], ['van', { color: 0xc8322b }],
  ['taxi', {}], ['police', {}], ['ambulance', {}], ['fire', {}],
];
const dirs = [0, 2, 4, 6, 8, 10, 12, 14];
for (const [k, o] of rows) {
  const s = paintVehicle(k, o); const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:2px;margin-bottom:2px;align-items:flex-end';
  for (const d of dirs) row.appendChild(draw(s, d, k === 'fire' ? 1 : 2));
  if (s.phases > 1) row.appendChild(draw(s, s.dirs + 8, k === 'fire' ? 1 : 2));
  row.appendChild(draw(s, 0, k === 'fire' ? 1 : 2, '#14181f', true));
  wrap.appendChild(row);
}
const bus = paintVehicle('bus'); const r2 = document.createElement('div'); r2.style.cssText = 'display:flex;gap:2px;align-items:flex-end'; for (const d of [0, 4, 8, 12, 2, 6]) r2.appendChild(draw(bus, d, 1)); r2.appendChild(draw(bus, 4, 1, '#14181f', true)); wrap.appendChild(r2);
const info = document.createElement('div'); info.textContent = 'ms ' + (performance.now() - t0).toFixed(0) + ' bus fw ' + bus.fw + 'x' + bus.fh; document.body.prepend(info);
window.__done = true;
