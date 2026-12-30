// Hand-drawn charts for The Merrowby Ledger: canvas, ink on newsprint, no library. One series per chart (one
// axis, never two), hatched bars like an engraving, hairline recessive grid, text in ink tokens, the newest value
// direct-labelled. Every chart takes `tip` ({show(x, y, html), hide()}) for its hover crosshair/tooltip.
//   line(cv, pts, o)   pts [{x: label, v}]; o {fmt, base (a reference line, e.g. 100), band: [[i0,i1]...] (gold
//                      highlights, e.g. advert days), color, area, live (last point is live: hollow dot)}
//   bars(cv, pts, o)   pts [{x, v, hi?, neg?}]; o {fmt, color, band}
//   spark(cv, vals, o) a 1-line sparkline, last point dotted; o {color, band}
//   hbars(cv, rows, o) rows [{label, v}] horizontal bars, o {fmt, ramp: [colours light->dark] | color}
export const INK = '#14181f', MUTED = 'rgba(20,24,31,.56)', HAIR = 'rgba(20,24,31,.13)', RUST = '#b4492d', SAGE = '#4f6b45', SEA = '#2a6470', GOLD = 'rgba(233,201,143,.55)';
const FONT = (px, w = 500) => `${w} ${px}px 'JetBrains Mono', ui-monospace, monospace`;

function setup(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(40, Math.round(r.width)), h = Math.max(24, Math.round(r.height));
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.lineCap = 'round';
  return { g, w, h };
}
function nice(max) { if (max <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(max))), m = max / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e; }
function hatch(g, x, y, w, h, color, gap = 3) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = color; g.lineWidth = 1;
  g.beginPath(); for (let k = -h; k < w + h; k += gap) { g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); } g.stroke(); g.restore();
}
function hover(cv, n, toX, tip, html) {
  if (!tip) return;
  cv.onmousemove = (e) => {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left; let best = 0, bd = 1e9;
    for (let i = 0; i < n; i++) { const d = Math.abs(toX(i) - mx); if (d < bd) { bd = d; best = i; } }
    cv._hi = best; cv._redraw?.(); tip.show(e.clientX, e.clientY, html(best));
  };
  cv.onmouseleave = () => { cv._hi = null; cv._redraw?.(); tip.hide(); };
}
function bandsDraw(g, band, toX, step, top, bottom) { if (!band) return; g.fillStyle = GOLD; for (const [a, b] of band) g.fillRect(toX(a) - step / 2, top, toX(b) - toX(a) + step, bottom - top); }

export function line(cv, pts, o = {}) {
  const draw = () => {
    const { g, w, h } = setup(cv), fmt = o.fmt || ((v) => v.toFixed(0)), col = o.color || INK;
    if (!pts.length) { g.fillStyle = MUTED; g.font = FONT(10); g.fillText('No history yet: the first page prints at midnight.', 6, h / 2); return; }
    const L = 36, R = 44, T = 10, B = 18, vs = pts.map((p) => p.v);
    let lo = Math.min(...vs, o.base ?? Infinity), hi = Math.max(...vs, o.base ?? -Infinity); const pad = (hi - lo) * 0.18 || Math.max(1, Math.abs(hi) * 0.02); lo -= pad; hi += pad;
    if (o.zero) lo = 0;
    const step = pts.length > 1 ? (w - L - R) / (pts.length - 1) : 0, toX = (i) => L + i * step, toY = (v) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
    bandsDraw(g, o.band, toX, Math.max(step, 6), T, h - B);
    g.strokeStyle = HAIR; g.lineWidth = 1; g.font = FONT(9.5); g.fillStyle = MUTED; g.textAlign = 'right';
    for (let k = 0; k <= 3; k++) { const v = lo + (hi - lo) * (k / 3), y = Math.round(toY(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R + 6, y); g.stroke(); g.fillText(fmt(v), L - 5, y + 3); }
    if (o.base != null) { const y = Math.round(toY(o.base)) + 0.5; g.strokeStyle = 'rgba(20,24,31,.42)'; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R + 6, y); g.stroke(); g.textAlign = 'left'; g.fillStyle = MUTED; g.fillText(o.baseLabel || String(o.base), w - R + 8, y + 3); }
    g.textAlign = 'center'; g.fillStyle = MUTED; const every = Math.max(1, Math.ceil(pts.length / 7));
    for (let i = 0; i < pts.length; i += every) g.fillText(String(pts[i].x), toX(i), h - 5);
    if (o.area) { g.beginPath(); g.moveTo(toX(0), toY(lo)); pts.forEach((p, i) => g.lineTo(toX(i), toY(p.v))); g.lineTo(toX(pts.length - 1), toY(lo)); g.closePath(); g.save(); g.clip(); hatch(g, L, T, w - L - R, h - T - B, 'rgba(20,24,31,.14)', 4); g.restore(); }
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(toX(i), toY(p.v)) : g.moveTo(toX(i), toY(p.v)))); g.stroke();
    const li = pts.length - 1, lx = toX(li), ly = toY(pts[li].v);
    g.fillStyle = '#f3ede2'; g.beginPath(); g.arc(lx, ly, 4.5, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(lx, ly, 3.2, 0, 7); g.stroke(); if (!pts[li].live) { g.fillStyle = col; g.fill(); }
    g.textAlign = 'left'; g.fillStyle = INK; g.font = FONT(10.5, 700); g.fillText(fmt(pts[li].v), lx + 8, Math.max(T + 8, Math.min(h - B - 2, ly + 4)));
    if (cv._hi != null && pts[cv._hi]) { const x = toX(cv._hi); g.strokeStyle = 'rgba(20,24,31,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, h - B); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x, toY(pts[cv._hi].v), 3.5, 0, 7); g.fill(); }
    hover(cv, pts.length, toX, o.tip, (i) => o.tipHtml ? o.tipHtml(pts[i], i) : `<b>${pts[i].x}</b> ${fmt(pts[i].v)}`);
  };
  cv._redraw = draw; draw();
}
export function bars(cv, pts, o = {}) {
  const draw = () => {
    const { g, w, h } = setup(cv), fmt = o.fmt || ((v) => v.toFixed(0)), col = o.color || INK;
    if (!pts.length) { g.fillStyle = MUTED; g.font = FONT(10); g.fillText('No history yet: the first page prints at midnight.', 6, h / 2); return; }
    const L = 40, R = 10, T = 14, B = 18, vs = pts.map((p) => p.v), hasNeg = vs.some((v) => v < 0);
    const top = nice(Math.max(1, ...vs.map(Math.abs))), lo = hasNeg ? -nice(Math.max(1, ...vs.filter((v) => v < 0).map(Math.abs))) : 0;
    const n = pts.length, slot = (w - L - R) / n, bw = Math.max(2, Math.min(26, slot - 2)), toX = (i) => L + slot * (i + 0.5), toY = (v) => T + (1 - (v - lo) / (top - lo)) * (h - T - B);
    bandsDraw(g, o.band, toX, slot, T, h - B);
    g.strokeStyle = HAIR; g.lineWidth = 1; g.font = FONT(9.5); g.fillStyle = MUTED; g.textAlign = 'right';
    for (let k = 0; k <= 2; k++) { const v = lo + (top - lo) * (k / 2), y = Math.round(toY(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(w - R, y); g.stroke(); g.fillText(fmt(v), L - 5, y + 3); }
    const y0 = toY(0);
    pts.forEach((p, i) => {
      const x = Math.round(toX(i) - bw / 2), y = Math.min(y0, toY(p.v)), hh = Math.max(1, Math.abs(toY(p.v) - y0)), c = p.v < 0 ? RUST : col;
      const last = i === n - 1 || p.hi || cv._hi === i;
      if (last) { g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, hh, p.v < 0 ? [0, 0, 3, 3] : [3, 3, 0, 0]) : g.rect(x, y, bw, hh); g.fill(); }
      else { hatch(g, x, y, bw, hh, c, 2.6); g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); g.moveTo(x, p.v < 0 ? y + hh : y); g.lineTo(x + bw, p.v < 0 ? y + hh : y); g.stroke(); }
    });
    g.strokeStyle = 'rgba(20,24,31,.55)'; g.beginPath(); g.moveTo(L, Math.round(y0) + 0.5); g.lineTo(w - R, Math.round(y0) + 0.5); g.stroke();
    g.textAlign = 'center'; g.fillStyle = MUTED; const every = Math.max(1, Math.ceil(n / 8));
    for (let i = 0; i < n; i += every) g.fillText(String(pts[i].x), toX(i), h - 5);
    const lp = pts[n - 1]; g.fillStyle = INK; g.font = FONT(10.5, 700); g.textAlign = toX(n - 1) > w - 60 ? 'right' : 'center';
    g.fillText(fmt(lp.v), Math.min(w - R, toX(n - 1) + (g.textAlign === 'right' ? bw / 2 : 0)), Math.max(10, toY(Math.max(0, lp.v)) - 4));
    hover(cv, n, toX, o.tip, (i) => o.tipHtml ? o.tipHtml(pts[i], i) : `<b>${pts[i].x}</b> ${fmt(pts[i].v)}`);
  };
  cv._redraw = draw; draw();
}
export function spark(cv, vals, o = {}) {
  const { g, w, h } = setup(cv), col = o.color || INK; if (vals.length < 2) { g.strokeStyle = HAIR; g.beginPath(); g.moveTo(2, h / 2); g.lineTo(w - 2, h / 2); g.stroke(); return; }
  const lo = Math.min(...vals), hi = Math.max(...vals), toX = (i) => 3 + i * (w - 10) / (vals.length - 1), toY = (v) => 3 + (1 - (v - lo) / ((hi - lo) || 1)) * (h - 6);
  if (o.band) { g.fillStyle = GOLD; const st = (w - 10) / (vals.length - 1); for (const [a, b] of o.band) g.fillRect(toX(a) - st / 2, 0, toX(b) - toX(a) + st, h); }
  g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); vals.forEach((v, i) => (i ? g.lineTo(toX(i), toY(v)) : g.moveTo(toX(i), toY(v)))); g.stroke();
  const li = vals.length - 1; g.fillStyle = col; g.beginPath(); g.arc(toX(li), toY(vals[li]), 2.6, 0, 7); g.fill();
}
export function hbars(cv, rows, o = {}) {
  const { g, w, h } = setup(cv), fmt = o.fmt || ((v) => String(v)), n = rows.length; if (!n) return;
  const L = o.labelW ?? 92, R = 40, rowH = (h - 4) / n, bh = Math.min(16, rowH - 6), max = Math.max(1, ...rows.map((r) => r.v));
  g.font = FONT(10); rows.forEach((r, i) => {
    const y = 2 + i * rowH + (rowH - bh) / 2, bw = Math.max(2, (w - L - R) * r.v / max), c = o.ramp ? o.ramp[i % o.ramp.length] : o.color || INK;
    g.fillStyle = MUTED; g.textAlign = 'right'; g.fillText(r.label, L - 8, y + bh / 2 + 3.5);
    g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(L, y, bw, bh, [0, 3, 3, 0]) : g.rect(L, y, bw, bh); g.fill();
    g.fillStyle = INK; g.textAlign = 'left'; g.font = FONT(10.5, 700); g.fillText(fmt(r.v), L + bw + 6, y + bh / 2 + 3.5); g.font = FONT(10);
  });
}
