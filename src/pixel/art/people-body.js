// people-body.js: body, clothes, props and poses for the chibi people painter.
// dims(L) -> proportions in pixels for a normalised look; drawFigure(px, L, D, view, p) paints one frame.
//   view 'down'|'up'|'left'|'right'; p = pose { cx, gy, bob, legs, arms, mode, talk, blink, sitDrop, box, umbrella }.
//   gy = the last row of the shoes (the ground contact row); cx = body centre column.
import { ramp, C } from './people-px.js';
import { drawHead } from './people-head.js';

export function dims(L) {
  const T = Math.max(14, Math.min(31, Math.round(L.H * 15.2)));
  const hh = Math.max(8, Math.min(11, Math.round(T * 0.36))), hw = T < 21 ? 9 : 11;
  const LL = Math.round((T - hh) * 0.47), TL = T - hh - LL;
  let bw = L.kid ? (T < 18 ? 5 : 7) : 7 + 2 * Math.max(0, Math.min(2, Math.round((L.build.w - 0.9) / 0.12)));
  const belly = !L.kid && L.build.d > 1.22 ? 1 : 0;
  if (belly && bw < 9) bw = 9;
  return { T, hh, hw, LL, TL, bw, belly, stoop: Math.round((L.stoop || 0) * 7), drop: Math.max(4, TL - 1) };
}

const shoeLen = (D) => (D.T < 19 ? 1 : 2);

export function drawFigure(px, L, D, view, p) {
  const { cx, gy } = p, side = view === 'left' || view === 'right', f = view === 'right' ? 1 : view === 'left' ? -1 : 0;
  const bob = p.bob || 0, sd = p.sitDrop || 0, mode = p.mode || 'stand';
  const ty = gy - D.T + 1 - bob + sd, torsoTop = ty + D.hh, hipY = torsoTop + D.TL, legTop = gy - D.LL + 1 + sd * 0;
  const half = D.bw >> 1, tr = ramp(L.top), lg = ramp(L.legs), sk = ramp(L.skin), sh = ramp(L.shoes);
  const coat = L.coat ? ramp(L.coat.color) : null, sleeveR = coat || tr;
  const lean = p.lean || 0;
  const hx = cx + (side ? f * (lean + D.stoop > 1 ? 1 : 0) : 0);
  // ── helpers ──
  const shoeFront = (x, yb, lift) => {                           // down/up view: 3 wide shoe at the foot of a leg
    const y = yb - lift, n = shoeLen(D);
    for (let j = 0; j < n; j++) for (let i = -1; i <= 1; i++) px.set(x + i, y - j, j === 0 ? sh.sh : sh.b);
    if (view === 'down') { px.set(x - 1, y - n + 1, sh.hi); if (L.shoeKind === 'trainer') for (let i = -1; i <= 1; i++) px.set(x + i, y, C('#e9e6e0')); }
    if (L.shoeKind === 'boot') { px.set(x - 1, y - n, sh.b); px.set(x, y - n, sh.b); px.set(x + 1, y - n, sh.b); }
  };
  const shoeSide = (x, yb, lift, far) => {
    const y = yb - lift, n = shoeLen(D), x0 = f > 0 ? x - 1 : x - 3;
    for (let j = 0; j < n; j++) for (let i = 0; i < 5; i++) px.set(x0 + i, y - j, far ? sh.sh2 : (j === 0 ? sh.sh : sh.b));
    if (!far) { px.set(f > 0 ? x0 + 1 : x0 + 3, y - n + 1, sh.hi); if (L.shoeKind === 'trainer') for (let i = 0; i < 5; i++) px.set(x0 + i, y, C('#e9e6e0')); }
    if (L.shoeKind === 'boot') for (let i = 1; i < 4; i++) px.set(x0 + i, y - n, far ? sh.sh2 : sh.b);
  };
  const shorts = L.legsKind === 'shorts' ? ramp(L.shortsLegs || L.legs) : null;
  const legCol = (i, n, far) => {                                // colour of leg row i of n
    if (shorts && i > n * 0.4) return far ? sk.sh2 : sk.b;
    return far ? lg.sh2 : lg.b;
  };
  const skirted = !!L.skirt, skirtLen = skirted ? Math.max(2, Math.round(L.skirt.len * D.LL * 0.9)) : 0;
  // ── legs ──
  const lg0 = p.legs || { a: 0, b: 0, ax: 0, bx: 0 };
  const seat = mode === 'sit';
  if (!seat && (view === 'down' || view === 'up')) {
    for (const [lx, lift, s] of [[cx - 2, lg0.a, 0], [cx + 2, lg0.b, 1]]) {
      const yEnd = gy - lift - shoeLen(D);
      for (let y = hipY; y <= yEnd; y++) { const c = legCol(y - hipY, yEnd - hipY, false); for (let i = -1; i <= 1; i++) px.set(lx + i, y, i === 1 && s ? (c === lg.b ? lg.sh : c) : i === -1 && !s && c === lg.b ? lg.hi : c); }
      shoeFront(lx, gy, lift);
    }
  } else if (!seat) {
    for (const [dx, lift, far] of [[lg0.bx, lg0.b, true], [lg0.ax, lg0.a, false]]) {
      const x0 = hx, x1 = hx + f * dx, yEnd = gy - lift - shoeLen(D), n = Math.max(1, yEnd - hipY);
      for (let y = hipY; y <= yEnd; y++) { const xx = Math.round(x0 + (x1 - x0) * (y - hipY) / n), c = legCol(y - hipY, n, far); for (let i = -1; i <= 1; i++) px.set(xx + i, y, far ? c : (i === -1 ? (c === lg.b ? lg.hi : c) : i === 1 ? (c === lg.b ? lg.sh : c) : c)); }
      shoeSide(x1, gy, lift, far);
    }
  } else if (view === 'down' || view === 'up') {
    if (view === 'down') for (const lx of [cx - 2, cx + 2]) {
      for (let y = hipY; y <= gy - shoeLen(D); y++) for (let i = -1; i <= 1; i++) px.set(lx + i, y, y === hipY ? lg.hi : lg.b);
      shoeFront(lx + (lx < cx ? -1 : 1), gy, 0);
    }
  } else {
    const far = [hx + f * 1, hipY + 1];
    for (let k = 0; k < 2; k++) {                                  // thigh runs forward, shin drops
      const dx = k ? 0 : 0, c = k ? lg.sh2 : lg.b;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) px.set(hx + f * (i + 1) + dx, hipY - 1 + j + k * 0, k ? c : (j === 0 ? lg.hi : j === 2 ? lg.sh : lg.b));
      void far;
    }
    const kx = hx + f * 6;
    for (let y = hipY + 2; y <= gy - shoeLen(D); y++) for (let i = -1; i <= 1; i++) px.set(kx + i, y, lg.b);
    shoeSide(kx, gy, 0, false);
  }
  // ── back items, drawn behind the torso ──
  const bagR = L.bag ? ramp(L.bagColor || '#8a5a34') : null;
  const torsoW = side ? Math.max(5, ((D.bw * 0.75) | 1)) : D.bw, th = torsoW >> 1;
  if (p.box && view === 'up') boxAt(px, cx, torsoTop - 3, D.kid ? 8 : 10, D.kid ? 6 : 7);
  if (L.bag === 'backpack' && side) { const bx = hx - f * (th + 1); for (let j = 0; j < Math.min(7, D.TL - 1); j++) for (let i = 0; i < 3; i++) px.set(bx - (f < 0 ? -i : i) + (f < 0 ? 0 : 0), torsoTop + 1 + j, i === 2 ? bagR.sh : bagR.b); }
  const armSide = (far, fwd, len, col, handCol, yoff = 0) => {      // arm in side views: line from shoulder to hand
    const sx = hx - f * 0, sy = torsoTop + 1 + yoff;
    for (let j = 0; j < len; j++) {
      const xx = Math.round(sx + f * fwd * (j / Math.max(1, len - 1))), isHand = j >= len - (L.sleeves === 'short' && !coat ? 3 : 1);
      const c = isHand ? handCol : col;
      px.set(xx, sy + j, far ? (isHand ? sk.sh : sleeveR.sh2) : c); px.set(xx - f, sy + j, far ? (isHand ? sk.sh : sleeveR.sh2) : (isHand ? c : sleeveR.sh));
    }
  };
  const armLen = Math.max(3, D.TL - 1);
  const ar = p.arms || { l: 0, r: 0 };
  if (side) armSide(true, ar.f || 0, armLen, sleeveR.b, sk.b);
  // ── torso ──
  const rowsT = D.TL;
  for (let i = 0; i < rowsT; i++) {
    let w = torsoW; if (i === 0) w -= 2; if (D.belly && i >= rowsT * 0.35 && !side) w += 2;
    const y = torsoTop + i, x0 = (side ? hx : cx) - (w >> 1), bf = side && D.belly && i >= rowsT * 0.35 ? 2 : 0;
    for (let k = 0; k < w + bf; k++) {
      const x = side ? (f > 0 ? x0 + k : x0 - bf + k) : x0 + k, last = k === w + bf - 1, first = k === 0;
      let c = tr.b; if (view === 'down' || view === 'up') { if (first) c = tr.hi; else if (last) c = tr.sh; } else { if ((f > 0 && first) || (f < 0 && last)) c = f > 0 ? tr.hi : tr.sh; else if ((f > 0 && last) || (f < 0 && first)) c = f > 0 ? tr.sh : tr.hi; }
      if (i === 0) c = tr.hi; if (i === rowsT - 1) c = tr.sh;
      px.set(x, y, c);
    }
  }
  const T0 = torsoTop;
  if (L.apron) apron(px, L, D, view, cx, hx, f, T0, th);
  if (L.vest) vest(px, L, D, view, cx, hx, f, T0, th);
  if (L.tie && view === 'down') { const t = ramp(L.tie); px.set(cx, T0, C('#f3ede2')); px.set(cx - 1, T0, C('#f3ede2')); px.set(cx + 1, T0, C('#f3ede2')); px.set(cx, T0 + 1, t.hi); px.set(cx, T0 + 2, t.b); px.set(cx, T0 + 3, t.b); px.set(cx, T0 + 4, t.sh); px.set(cx, T0 + 5, t.sh); }
  if (L.top && D.kid === undefined) { /* placeholder to keep API stable */ }
  if (coat) coatDraw(px, L, D, view, cx, hx, f, T0, torsoW, p, coat);
  if (skirted) {                                                   // flared skirt over the hips
    const sr = ramp(L.skirt.color);
    for (let j = 0; j < skirtLen; j++) for (let k = 0; k < torsoW + 2 + j; k++) {
      const w = torsoW + 2 + j, xx = (side ? hx : cx) - (w >> 1) + k + 0, c = k === 0 ? sr.hi : k === w - 1 ? sr.sh : j === skirtLen - 1 ? sr.sh : sr.b; px.set(xx, hipY - 1 + j + 0, c);
    }
  }
  // ── bag items over the torso ──
  if (bagR && L.bag === 'backpack' && view === 'up') { for (let j = 0; j < D.TL - 1; j++) for (let i = -2; i <= 2; i++) px.set(cx + i, T0 + 1 + j, i === 2 ? bagR.sh : i === -2 ? bagR.hi : bagR.b); px.set(cx, T0 + 3, bagR.ol); }
  if (bagR && L.bag === 'backpack' && view === 'down') { px.set(cx - 2, T0, bagR.b); px.set(cx + 2, T0, bagR.b); px.set(cx - 2, T0 + 1, bagR.b); px.set(cx + 2, T0 + 1, bagR.b); px.set(cx - half - 1, T0 + 2, bagR.sh); px.set(cx + half + 1, T0 + 2, bagR.sh); px.set(cx - half - 1, T0 + 3, bagR.sh); px.set(cx + half + 1, T0 + 3, bagR.sh); }
  if (bagR && (L.bag === 'shoulder' || L.bag === 'postbag')) shoulderBag(px, L, D, view, cx, hx, f, T0, th, bagR);
  // ── near arm / arms ──
  const handR = sk.b, sl = L.sleeves === 'short' && !coat, sCol = (j, n) => (sl && j >= n - 3 ? sk.b : j === n - 1 ? handR : sleeveR.b);
  const armFront = (x, dy, hi, up) => {                           // 2-wide arm hanging at x
    const n = armLen - dy, y0 = T0 + 1 - (up ? 1 : 0);
    for (let j = 0; j < n; j++) { const c = sCol(j, n); px.set(x, y0 + j, c === sleeveR.b ? (hi ? sleeveR.hi : sleeveR.b) : c); px.set(x + (hi ? 1 : -1), y0 + j, c === sleeveR.b ? (hi ? sleeveR.sh : sleeveR.sh) : c === sk.b ? sk.sh : c); }
  };
  if (p.umbrella) {
    if (!side) armFront(cx - half - 1, ar.l || 0, true, false);
  } else if (p.wave) {
    if (!side) armFront(cx - half - 1, 0, true, false);
    const dir = view === 'left' ? -1 : 1;
    for (let j = 0; j < 8; j++) {
      const step = j < 3 ? j : p.wave === 1 ? 2 : Math.round(j * 0.67);
      const x = cx + dir * (half + 1 + step);
      px.set(x, T0 + 2 - j, j < 5 ? sleeveR.b : sk.b);
      px.set(x + dir, T0 + 2 - j, j < 5 ? sleeveR.sh : sk.sh);
    }
  } else if (p.shelter) {
    // Tucked-in arms under the awning.
    for (let j = -half; j <= half; j++) {
      px.set(cx + j, T0 + 2, j === half ? sk.b : sleeveR.hi);
      px.set(cx + j, T0 + 3, j === -half ? sk.b : sleeveR.b);
      px.set(cx + j, T0 + 4, sleeveR.sh);
    }
  } else if (!p.box) {
    if (view === 'down' || view === 'up') {
      const lx = cx - half - 1, rx = cx + half + 1 + D.belly;
      armFront(lx - 0, ar.l || 0, true, false);
      if (p.talkArm) {                                              // gesture: forearm raised
        const x = rx; for (let j = 0; j < 4; j++) { px.set(x, T0 + 2 + j - 1 * p.talkArm, sleeveR.b); px.set(x + 1, T0 + 2 + j - 1 * p.talkArm, sleeveR.sh); }
        px.set(x, T0 + 1 - p.talkArm, sk.b); px.set(x + 1, T0 + 1 - p.talkArm, sk.sh);
        for (let j = 0; j < 2; j++) { px.set(x - 1, T0 + 1 + j, sleeveR.b); }
      } else armFront(rx - 1, ar.r || 0, false, false);
    } else armSide(false, ar.n || 0, armLen, sleeveR.b, sk.b);
  } else boxCarry(px, L, D, view, cx, hx, f, T0, sleeveR, sk);
  // ── scarf ──
  if (L.scarf) { const s = ramp(L.scarf), w = (side ? torsoW : D.bw) + 2; for (let k = 0; k < w; k++) { px.set((side ? hx : cx) - (w >> 1) + k, T0, k === w - 1 ? s.sh : s.b); px.set((side ? hx : cx) - (w >> 1) + k + (k > 0 && k < w - 1 ? 0 : 0), T0 + 1, k === 0 ? s.hi : k === w - 1 ? s.sh2 : s.sh); }
    if (view === 'down') { for (let j = 0; j < 4; j++) { px.set(cx - 2, T0 + 2 + j, s.b); px.set(cx - 1, T0 + 2 + j, s.sh); } } else if (view === 'up') { for (let j = 0; j < 3; j++) px.set(cx + 1, T0 + 2 + j, s.sh); } else for (let j = 0; j < 4; j++) { px.set(hx - f * (th + 1) - f * (j >> 1), T0 + 1 + j, s.b); } }
  // ── head ──
  const headCx = cx + (side ? f * (Math.min(2, D.stoop) + lean) : 0), headTy = ty + (mode === 'lie' ? 0 : Math.min(2, D.stoop > 0 ? Math.ceil(D.stoop / 2) : 0));
  drawHead(px, { cx: headCx, ty: headTy, hw: D.hw, hh: D.hh, view, L, talk: p.talk, blink: p.blink, drop: D.drop });
  // ── cane ──
  if (L.cane) {
    const w = ramp('#8c6040');
    const x = p.umbrella ? (side ? hx + f * (ar.f || 0) : cx - half - 1) : side ? hx + f * 3 : cx + half + 2 + D.belly, y0 = T0 + armLen - 1;
    for (let y = y0; y <= gy; y++) px.set(x, y, y === gy ? C('#252a36') : w.b); px.set(x - (side ? f : 1), y0, w.hi); px.set(x - (side ? f : 1) , y0 - 1 + 1, w.hi);
  }
  if (p.umbrella) umbrella(px, L, cx, headCx, headTy, T0, half, f, sleeveR, sk);
}

function boxAt(px, cx, y, w, h) {
  const b = ramp('#b98e64');
  px.box(cx - (w >> 1), y, w, h, b);
  for (let j = 0; j < h; j++) px.set(cx, y + j, b.sh); px.set(cx - 1, y + 1, C('#e9d8b0'));
}
function boxCarry(px, L, D, view, cx, hx, f, T0, sl, sk) {
  const w = D.kid ? 8 : 10, h = D.kid ? 6 : 7;
  if (view === 'up') {                                              // arms around from behind
    for (let j = 0; j < 4; j++) { px.set(cx - (D.bw >> 1) - 1, T0 + j, sl.b); px.set(cx + (D.bw >> 1) + 1, T0 + j, sl.sh); }
    px.set(cx - (D.bw >> 1) - 1, T0 - 1, sk.b); px.set(cx + (D.bw >> 1) + 1, T0 - 1, sk.sh);
  } else if (view === 'down') {
    for (const s of [-1, 1]) { for (let j = 0; j < 3; j++) px.set(cx + s * (w / 2 + 0.5 | 0), T0 + 1 + j, s < 0 ? sl.b : sl.sh); }
    boxAt(px, cx, T0, w, h);
    px.set(cx - (w >> 1) - 1, T0 + h - 2, sk.b); px.set(cx + (w >> 1) + 1, T0 + h - 2, sk.sh);
  } else {
    const bx = hx + f * (w >> 1) + f * 2;
    boxAt(px, bx, T0, w, h);
    for (let i = 0; i < (w >> 1) + 1; i++) { px.set(hx + f * i, T0 + 2, sl.b); px.set(hx + f * i, T0 + 3, sl.sh); }
    px.set(bx + f * (w >> 1) - f * 2, T0 + 4, sk.b);
  }
}
function apron(px, L, D, view, cx, hx, f, T0, th) {
  const a = ramp(L.apron), side = view === 'left' || view === 'right', n = D.TL + 2;
  if (view === 'down') {
    for (let j = 1; j < n; j++) { const w = D.bw - 2 + (j > D.TL - 2 ? 2 : 0); for (let k = 0; k < w; k++) px.set(cx - (w >> 1) + k, T0 + j, k === 0 ? a.hi : k === w - 1 ? a.sh : j === n - 1 ? a.sh : a.b); }
    px.set(cx - (D.bw >> 1) + 1, T0, a.b); px.set(cx + (D.bw >> 1) - 1, T0, a.b);
    px.set(cx - 1, T0 + 5, a.sh); px.set(cx, T0 + 5, a.sh); px.set(cx + 1, T0 + 5, a.sh);          // pocket
  } else if (view === 'up') { for (let k = -(D.bw >> 1); k <= (D.bw >> 1); k++) px.set(cx + k, T0 + D.TL - 3, a.b); px.set(cx, T0 + D.TL - 2, a.sh); px.set(cx + 1, T0 + D.TL - 2, a.sh); }
  else for (let j = 1; j < n; j++) for (let k = 0; k < 3; k++) px.set(hx + f * (th - k), T0 + j, k === 0 ? a.sh : a.b);
}
function vest(px, L, D, view, cx, hx, f, T0, th) {
  const v = ramp(L.vest.color), band = C(L.vest.band || '#c9ced4'), side = view === 'left' || view === 'right';
  const n = D.TL - 1;
  if (!side) {
    for (let j = 0; j < n; j++) for (let k = -(D.bw >> 1) + 1; k <= (D.bw >> 1) - 1; k++) {
      if (view === 'down' && Math.abs(k) < 1 && j > 0) { px.set(cx + k, T0 + j, ramp(L.top).sh); continue; }
      px.set(cx + k, T0 + j, k === -(D.bw >> 1) + 1 ? v.hi : k === (D.bw >> 1) - 1 ? v.sh : v.b);
    }
    for (let k = -(D.bw >> 1) + 1; k <= (D.bw >> 1) - 1; k++) px.set(cx + k, T0 + (D.TL >> 1), band);
  } else {
    for (let j = 0; j < n; j++) for (let k = -th + 1; k <= th - 1; k++) px.set(hx + k, T0 + j, v.b);
    for (let k = -th + 1; k <= th - 1; k++) px.set(hx + k, T0 + (D.TL >> 1), band);
  }
}
function coatDraw(px, L, D, view, cx, hx, f, T0, torsoW, p, coat) {
  const side = view === 'left' || view === 'right', drop = Math.max(2, Math.round(L.coat.len * D.LL * 0.95)), n = D.TL + drop;
  const swing = p.legs ? (p.legs.ax || 0) : 0;
  for (let j = 0; j < n; j++) {
    let w = torsoW + (j > D.TL - 2 ? 2 + Math.min(2, j - D.TL + 2 >> 1) : 0); if (j === 0) w -= 2; if (D.belly && !side && j >= D.TL * 0.35) w += 2;
    const base = side ? hx : cx, x0 = base - (w >> 1) + (side && j >= D.TL ? Math.round(swing * f * -0.2) : 0);
    for (let k = 0; k < w; k++) {
      let c = k === 0 ? coat.hi : k === w - 1 ? coat.sh : coat.b;
      if (j === 0) c = coat.hi; if (j === n - 1) c = coat.sh;
      if (view === 'down' && k === (w >> 1)) c = j % 3 === 1 ? coat.ol : coat.sh;
      if (view === 'up' && k === (w >> 1) && j >= D.TL) c = coat.sh;
      px.set(x0 + k, T0 + j, c);
    }
  }
  if (view === 'down') { px.set(cx - 2, T0, coat.hi2); px.set(cx + 2, T0, coat.hi2); px.set(cx - 1, T0 + 1, coat.hi); px.set(cx + 1, T0 + 1, coat.hi); }
}
function shoulderBag(px, L, D, view, cx, hx, f, T0, th, b) {
  const post = L.bag === 'postbag', w = post ? 5 : 4, h = post ? 6 : 4, y = T0 + D.TL - h + 1;
  if (view === 'down') {
    for (let j = 0; j < D.TL - 1; j++) px.set(cx + 1 + (j >> 1) - 2, T0 + j, b.ol);
    const x = cx - (D.bw >> 1) - w + 1; px.box(x, y, w, h, b); px.set(x + 1, y + 1, b.sh2);
  } else if (view === 'up') { for (let j = 0; j < D.TL - 1; j++) px.set(cx - 2 + (j >> 1), T0 + j, b.ol); const x = cx + (D.bw >> 1) - 1; px.box(x, y, w, h, b); }
  else { for (let j = 0; j < D.TL - 1; j++) px.set(hx - 1 + (j >> 1) * f, T0 + j, b.ol); const x = hx - f * 2 - (f > 0 ? 0 : w - 1); px.box(f > 0 ? x - w + 3 : x, y, w, h, b); }
}
function umbrella(px, L, cx, head, ty, shoulder, half, f, sleeve, skin) {
  const u = ramp(L.umbrella || '#234760'), dir = f || 1;
  const rim = Math.max(9, ty + 2), grip = head + dir * 7;
  const centre = Math.max(12, Math.min(19, head + dir));
  for (let j = 0; j <= 6; j++) {
    const w = [3, 6, 8, 9, 10, 10, 11][j];
    for (let x = -w; x <= w; x++) {
      const seam = Math.abs(x) === Math.round(w * .55) || x === 0;
      if (j === 6 && !seam && Math.abs(x) !== w) continue;
      px.set(centre + x, rim - 6 + j, j === 6 ? u.hi2 : seam ? u.sh :
        j < 2 || x < -w * .55 ? u.hi : x > w * .55 ? u.sh : u.b);
    }
  }
  const steel = C('#3d3743'), wood = C('#96603d');
  px.set(centre, rim - 7, steel);
  for (let y = rim; y <= shoulder + 3; y++) px.set(grip, y, steel);
  px.set(grip, shoulder + 4, wood); px.set(grip + dir, shoulder + 4, wood);
  px.set(grip + 2 * dir, shoulder + 3, wood);
  const x0 = cx + (f ? 0 : half);
  for (let i = 0; i < Math.abs(grip - x0); i++) {
    const y = shoulder + Math.min(3, i + 1);
    px.set(x0 + dir * i, y, sleeve.b); px.set(x0 + dir * i, y + 1, sleeve.sh);
  }
  px.set(grip - dir, shoulder + 2, skin.b); px.set(grip, shoulder + 2, skin.hi);
  px.set(grip, shoulder + 3, skin.sh);
}
