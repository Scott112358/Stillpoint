// Procedural frost: crystalline branches growing inward from the edges. Used for the pause frame and the frosted dialogue.
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function drawFrost(canvas, w, h, { seed = 7, scale = 1, count = 1 } = {}) {
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'); g.clearRect(0, 0, w, h);
  const r = mulberry(seed);
  const unit = Math.min(w, h) * scale;

  // soft white haze hugging the edges
  const edge = Math.min(w, h) * 0.2;
  for (const [x0, y0, x1, y1] of [[0, 0, 0, edge], [0, h, 0, h - edge], [0, 0, edge, 0], [w, 0, w - edge, 0]]) {
    const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(225,238,255,.10)'); gr.addColorStop(1, 'rgba(225,238,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }

  g.lineCap = 'butt'; g.lineJoin = 'miter';
  function branch(x, y, a, len, depth, width) {
    if (len < 3.5 || depth > 5) return;
    const steps = Math.max(2, Math.round(len / 7));
    let px = x, py = y, ang = a;
    for (let i = 0; i < steps; i++) {
      ang += (r() - 0.5) * 0.14;
      const sl = len / steps; const nx = px + Math.cos(ang) * sl, ny = py + Math.sin(ang) * sl;
      g.strokeStyle = `rgba(${205 + (r() * 30) | 0},${228 + (r() * 20) | 0},255,${Math.max(0.07, 0.42 - depth * 0.075)})`;
      g.lineWidth = Math.max(0.45, width * (1 - i / steps * 0.55));
      g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (i > 0 && r() < 0.5) {
        const side = r() < 0.5 ? -1 : 1; const spread = 0.95 + r() * 0.25;
        branch(nx, ny, ang + side * spread, len * (0.26 + r() * 0.2), depth + 1, width * 0.62);
        if (r() < 0.55) branch(nx, ny, ang - side * spread, len * (0.22 + r() * 0.18), depth + 1, width * 0.62);
      }
      px = nx; py = ny;
    }
  }
  const per = Math.round(13 * count);
  const L0 = unit * 0.07;
  for (let i = 0; i < per; i++) {
    const t = r();
    branch(t * w, -2, Math.PI / 2 + (r() - 0.5) * 0.7, L0 * (0.45 + r() * 0.8), 0, 1.7);
    branch(t * w, h + 2, -Math.PI / 2 + (r() - 0.5) * 0.7, L0 * (0.45 + r() * 0.8), 0, 1.7);
  }
  for (let i = 0; i < per * 0.65; i++) {
    const t = r();
    branch(-2, t * h, (r() - 0.5) * 0.7, L0 * (0.45 + r() * 0.8), 0, 1.7);
    branch(w + 2, t * h, Math.PI + (r() - 0.5) * 0.7, L0 * (0.45 + r() * 0.8), 0, 1.7);
  }
  // bigger crystals in the corners
  for (const [cx, cy, a] of [[0, 0, Math.PI / 4], [w, 0, (3 * Math.PI) / 4], [0, h, -Math.PI / 4], [w, h, (-3 * Math.PI) / 4]]) {
    for (let k = 0; k < 5; k++) branch(cx, cy, a + (r() - 0.5) * 1.2, L0 * (1.1 + r() * 0.9), 0, 1.7);
  }
  // Confine everything to a thin edge band (~7% of the short side), strongest in the corners.
  const band = Math.min(w, h) * 0.075;
  const m = document.createElement('canvas'); m.width = w; m.height = h; const mg = m.getContext('2d');
  mg.globalCompositeOperation = 'lighter';
  for (const [x0, y0, x1, y1] of [[0, 0, 0, band], [0, h, 0, h - band], [0, 0, band, 0], [w, 0, w - band, 0]]) {
    const gr = mg.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  return canvas;
}

export function frostDataURL(w = 640, h = 260) {
  const c = document.createElement('canvas'); drawFrost(c, w, h, { seed: 11, scale: 1.1, count: 0.8 });
  return c.toDataURL('image/png');
}
