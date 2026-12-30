// Airliner preview. Globals (set by a cfg module imported first): LIVS, SC, SHOW (frame indices), MODE day|night.
import { paintAirliner } from '../../src/pixel/art/aircraft.js';
const LIVS = window.LIVS ?? [0], SC = window.SC ?? 3, SHOW = window.SHOW ?? [12, 0, 2, 4], MODE = window.MODE ?? 'day';
for (const LIV of LIVS) {
  const t0 = performance.now(), s = paintAirliner(LIV), ms = performance.now() - t0;
  let area = 0; for (const f of s.frames) area += f.w * f.h;
  const info = document.createElement('div'); info.textContent = `${s.livery}: paint ${ms.toFixed(0)} ms  frames ${s.frames.length}  area ${(area / 1e6).toFixed(2)} Mpx (${(area * 4 / 1048576).toFixed(1)} MB)  avg/frame ${(area / s.frames.length / 1e3).toFixed(0)} kpx`; document.body.appendChild(info);
  const w = document.createElement('div'); w.style.cssText = 'display:flex;gap:6px;padding:4px;flex-wrap:wrap;align-items:flex-start'; document.body.appendChild(w);
  for (const d of SHOW) {
    const f = s.frames[d], c = document.createElement('canvas'); c.width = f.w + 8; c.height = f.h + 8; c.style.width = (f.w + 8) * SC + 'px';
    const g = c.getContext('2d'); g.fillStyle = '#d8c9a3'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(s.canvas, f.x, f.y, f.w, f.h, 4, 4, f.w, f.h);
    if (MODE === 'night') {
      const id = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < id.data.length; i += 4) { id.data[i] *= 0.3; id.data[i + 1] *= 0.34; id.data[i + 2] *= 0.52; } g.putImageData(id, 0, 0);
      g.globalCompositeOperation = 'lighter'; g.drawImage(s.glow, f.x, f.y, f.w, f.h, 4, 4, f.w, f.h); g.globalCompositeOperation = 'source-over';
      for (const l of s.lights[d]) if (l.vis) { g.fillStyle = { red: '#f33', green: '#3f6', strobe: '#fff', tail: '#fff', beacon: '#f22', taxi: '#ffe', land: '#ffe' }[l.k]; g.fillRect(4 + f.ax + l.dx - 1, 4 + f.ay + l.dy - 1, 3, 3); }
    }
    w.appendChild(c);
  }
}
window.__done = true;
