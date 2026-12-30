// people-head.js: heads, faces, hair, beards, glasses and hats for the chibi people painter.
// drawHead(px, o): o = { cx, ty, hw, hh, view:'down'|'up'|'left'|'right', L, talk, blink, drop }
//   cx = head centre column, ty = top row of the skull (hats/hair may rise above it), hw odd, hh rows.
//   L is the normalised look: { skin, hair, hairColor, beard, glasses, hat, hatColor, eyeColor, kid }.
//   drop = how many rows long hair may fall below the head.
// Everything is painted in head-local coordinates through rect lists so one description serves 4 views.
import { ramp, C, hash2 } from './people-px.js';

const INK = '#252a36';

// head silhouette: per-row [x0, x1] inclusive in head-local columns
function shapeRows(hw, hh) {
  const rows = [];
  for (let i = 0; i < hh; i++) {
    let w = hw;
    if (i === 0) w = hh <= 8 ? hw - 4 : hw - 6; else if (i === 1) w = hw - 2; else if (i === hh - 1) w = hw - 4; else if (i === hh - 2) w = hw - 2;
    w = Math.max(3, w); const x0 = (hw - w) >> 1; rows.push([x0, x0 + w - 1]);
  }
  return rows;
}

// ── hair: returns { back, front, out } lists of [x,y,w,h]; side views are authored facing right ──
function hairRects(style, view, W, H, drop) {
  const back = [], front = [], out = [];
  const side = view === 'left' || view === 'right', up = view === 'up';
  const m = side ? (x, w) => (view === 'left' ? W - x - w : x) : (x) => x;
  const F = (x, y, w, h) => front.push([m(x, w), y, w, h]), O = (x, y, w, h) => out.push([m(x, w), y, w, h]), B = (x, y, w, h) => back.push([m(x, w), y, w, h]);
  const sym = (L, x, y, w, h) => { L(x, y, w, h); L(W - x - w, y, w, h); };
  const FS = (x, y, w, h) => sym(F, x, y, w, h), OS = (x, y, w, h) => sym(O, x, y, w, h);
  const cover = (n) => F(0, 0, W, n);
  const crown = (t) => F(0, 0, W, t);
  const spikes = () => { let k = 0; for (let x = 1; x + 1 <= W - 2; x += 3, k++) O(x, -(1 + (k & 1)), 2, 1 + (k & 1)); };
  const curls = () => { for (let y = 1; y < H - 2; y += 2) { O(-1, y, 1, 1); O(W, y, 1, 1); } for (let x = 1; x < W - 1; x += 3) O(x, -1, 2, 1); };
  switch (style) {
    case 'short': case 'swept': case 'quiff': case 'side': case 'spiky':
      if (up) cover(H - 3);
      else if (side) { crown(3); F(0, 3, 5, H - 6); F(W - 3, 2, 3, 1); }
      else { crown(3); if (style === 'side') F(0, 3, W - 4, 1); else { F(0, 3, 3, 1); F(W - 3, 3, 3, 1); } FS(0, 4, 2, 2); }
      if (style === 'spiky') spikes();
      if (style === 'quiff' || style === 'swept') { if (side) O(W - 5, -2, 5, 2); else if (up) O((W >> 1) - 2, -1, 5, 1); else { O((W >> 1) - 3, -2, 5, 2); O((W >> 1) - 1, -3, 3, 1); } }
      break;
    case 'crop': case 'buzz': case 'pixie': {
      const t = style === 'buzz' ? 1 : 2;
      if (up) cover(H - 4); else if (side) { crown(t); F(0, t, 3, 3); } else { crown(t); FS(0, t, 1, 3); if (style === 'pixie') F(0, 2, W - 4, 2); }
      break; }
    case 'balding':
      if (up) F(0, 2, W, H - 5); else if (side) F(0, 2, 4, 4); else { FS(0, 3, 2, 4); FS(1, 2, 1, 1); }
      break;
    case 'bob':
      if (up) { cover(H); O(1, H, W - 2, 1); }
      else if (side) { crown(4); F(0, 4, 6, H - 3); O(0, H - 1, 5, 2); }
      else { F(0, 0, W, 4); FS(0, 4, 3, H - 4); OS(0, H - 1, 2, 1); }
      break;
    case 'long': case 'wavy': {
      const wv = style === 'wavy';
      if (up) { cover(H - 1); for (let i = 0; i < drop + 1; i++) { const j = wv ? ((i >> 1) & 1) : 0; O(-1 + j, H - 1 + i, W + 2 - (i > drop - 2 ? 2 : 0) - j, 1); } }
      else if (side) { crown(3); F(0, 3, 5, H - 3); for (let i = 0; i < drop; i++) B(-1 + (wv ? (i >> 1) & 1 : 0), H - 1 + i, 5, 1); B(-1, 3, 2, H - 3); }
      else { crown(3); F(0, 3, W - 4, 1); FS(0, 3, 2, H - 3); for (let i = 0; i < drop; i++) { const j = wv ? ((i >> 1) & 1) : 0; OS(-1 + j, H - 1 + i, 3 - (i > drop - 2 ? 1 : 0), 1); } }
      break; }
    case 'pony': case 'braid': {
      const braid = style === 'braid', len = braid ? drop : Math.max(4, drop - 2);
      if (up) { cover(H - 3); O((W >> 1) - 1, 1, 3, 2); for (let i = 0; i < len; i++) O((W >> 1) - 1 + (braid ? i & 1 : 0), 3 + i, braid ? 2 : 3 - (i > len - 3 ? 1 : 0), 1); }
      else if (side) { crown(3); F(0, 3, 4, H - 6); F(W - 3, 2, 3, 1); B(-2, 1, 3, 2); for (let i = 0; i < len; i++) B(-3 + (i >> 2), 3 + i, 2, 1); }
      else { crown(3); F(0, 3, 3, 1); F(W - 3, 3, 3, 1); FS(0, 4, 2, 2); O(W, 2, 2, 2); }
      break; }
    case 'bun':
      if (up) { cover(H - 3); O((W >> 1) - 2, -2, 5, 4); }
      else if (side) { crown(3); F(0, 3, 4, H - 6); F(W - 3, 2, 3, 1); O(-1, -2, 5, 4); }
      else { crown(3); F(0, 3, 3, 1); F(W - 3, 3, 3, 1); FS(0, 4, 2, 2); O((W >> 1) - 2, -3, 5, 4); }
      break;
    case 'curly':
      if (up) cover(H - 2); else if (side) { crown(4); F(0, 4, 6, 4); } else { crown(4); FS(0, 4, 2, 3); }
      curls();
      break;
    case 'afro': {
      const rx = (W >> 1) + 3, ry = (H >> 1) + 2, cxh = W >> 1, cyh = (H >> 1) - 2;
      for (let y = cyh - ry; y <= cyh + ry; y++) { const t = (y - cyh) / ry, hw2 = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t))); if (hw2 > 0) back.push([cxh - hw2, y, hw2 * 2 + 1, 1]); }
      if (up) cover(H - 2); else if (side) { crown(3); F(0, 3, 3, 3); } else { crown(3); FS(0, 3, 1, 3); }
      break; }
    default: break;
  }
  return { back, front, out };
}

// ── hats: [x,y,w,h,tone] with tone 0 base, 1 hi, 2 shade, 3 accent ──
function hatRects(hat, view, W) {
  const side = view === 'left' || view === 'right', up = view === 'up', R = [];
  const m = side ? (x, w) => (view === 'left' ? W - x - w : x) : (x) => x;
  const A = (x, y, w, h, t = 0) => R.push([m(x, w), y, w, h, t]);
  switch (hat) {
    case 'flatcap': A(0, -1, W, 4, 0); A(1, -1, W - 3, 1, 1); if (!up) { if (side) A(W - 2, 2, 5, 1, 2); else A(1, 3, W - 2, 1, 2); } break;
    case 'beanie': case 'bobble': A(0, -1, W, 5, 0); A(1, -2, W - 2, 1, 1); A(0, 3, W, 2, 2); for (let x = 1; x < W; x += 2) A(x, 3, 1, 1, 1); if (hat === 'bobble') A((W >> 1) - 1, -4, 3, 3, 1); break;
    case 'bakers': A(-1, -3, W + 2, 5, 0); A(1, -6, W - 2, 4, 0); A(2, -7, W - 4, 1, 1); A(-1, 1, W + 2, 1, 2); A(0, 2, W, 2, 0); A(0, 3, W, 1, 2); break;
    case 'custodian': A(0, -4, W, 8, 0); A(1, -5, W - 2, 1, 1); A(0, 3, W, 1, 2); if (!up) A((W >> 1) - 1, -2, 3, 3, 3); A(W >> 1, -6, 1, 2, 1); break;
    case 'peaked': A(0, -2, W, 5, 0); A(1, -2, W - 2, 1, 1); A(0, 1, W, 1, 3); if (!up) { if (side) A(W - 2, 2, 5, 1, 2); else { A(1, 3, W - 2, 2, 2); A(W >> 1, -1, 1, 1, 3); } } break;
    case 'bowler': A(1, -2, W - 2, 5, 0); A(2, -2, W - 4, 1, 1); for (let x = 1; x < W - 1; x++) A(x, 1, 1, 1, x & 1 ? 3 : 2); A(-1, 3, W + 2, 1, 2); break;
    case 'hard': A(1, -3, W - 2, 6, 0); A(3, -3, W - 6, 1, 1); A(W >> 1, -3, 1, 3, 1); A(-1, 3, W + 2, 1, 2); if (side) A(W - 1, 3, 3, 1, 2); break;
    default: break;
  }
  return R;
}

export function drawHead(px, o) {
  const { cx, ty, hw, hh, view, L } = o;
  const x0 = cx - (hw >> 1), side = view === 'left' || view === 'right', f = view === 'right' ? 1 : -1;
  const sk = ramp(L.skin), hr = ramp(L.hairColor || '#4a3324');
  const rows = shapeRows(hw, hh);
  const hair = hairRects(L.hair, view, hw, hh, o.drop || 6);
  const P = (x, y, c) => px.set(x0 + x, ty + y, c);
  const fillHair = (R, clip) => {
    for (const [rx, ry, rw, rh] of R) for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
      const x = rx + i, y = ry + j; if (clip && !(y >= 0 && y < hh && x >= rows[y][0] && x <= rows[y][1])) continue;
      let c = hash2(x + 3, y, 5) < 0.18 ? hr.sh : (y <= 1 ? hr.hi : hr.b);
      if (!clip && rw > 2 && i === rw - 1) c = hr.sh; else if (!clip && rw > 2 && i === 0 && y > 1) c = hr.hi;
      P(x, y, c);
    }
  };
  fillHair(hair.back, false);
  for (let y = 0; y < hh; y++) {                                     // skull
    const [a, b] = rows[y];
    for (let x = a; x <= b; x++) { let c = sk.b; if (x === b || y === hh - 1) c = sk.sh; else if (x === a && y < 4) c = sk.hi; P(x, y, c); }
  }
  const ey = (hh * 0.5) | 0;                                           // ears
  if (side) { const ex = (hw >> 1) - f; P(ex, ey, sk.sh); P(ex, ey + 1, sk.sh); P(ex + f, ey, sk.b); }
  else { P(-1, ey, sk.b); P(hw, ey, sk.sh); P(-1, ey + 1, sk.sh); P(hw, ey + 1, sk.sh); }
  const eyeY = Math.round(hh * 0.5) + (L.kid ? 1 : 0), blushC = ramp(mixRose(L.skin)).b, iris = ramp(L.eyeColor || '#3d2a1c');
  const spread = hw >= 11 ? 3 : 2, ink = C(INK), mouth = o.talk ? C('#7a2a30') : sk.sh2;
  const eye = (x) => { if (o.blink) { P(x, eyeY + 1, ink); return; } P(x, eyeY, ink); P(x, eyeY + 1, iris.sh2); };
  const mouthY = Math.min(eyeY + 3, hh - 2);
  if (view === 'down') {
    const mx = hw >> 1;
    eye(mx - spread); eye(mx + spread);
    P(mx - spread - 1, eyeY + 2, blushC); P(mx + spread + 1, eyeY + 2, blushC);
    P(mx, mouthY, mouth); if (o.talk) { P(mx - 1, mouthY, sk.sh); P(mx + 1, mouthY, sk.sh); }
    P(mx, eyeY + 1, sk.sh);
    if (L.glasses) glassesDown(P, mx, eyeY, spread, L.glasses);
  } else if (side) {
    const hx = (hw >> 1) + f * spread;
    eye(hx); P(hx - f * 2, eyeY + 2, blushC);
    P(hx + f, eyeY + 1, sk.b); P(hx + f * 2, eyeY + 1, sk.b);
    P(hx + f * 2, mouthY, mouth);
    if (L.glasses) { const g = C(L.glasses); P(hx, eyeY - 1, g); P(hx + f, eyeY - 1, g); P(hx + f, eyeY, g); P(hx + f, eyeY + 1, g); P(hx, eyeY + 2, g); P(hx + f, eyeY + 2, g); for (let i = 1; i < 5; i++) P(hx - f * i, eyeY - 1, g); }
  }
  if (L.beard && view !== 'up') {                                      // beard / tache
    const bc = hr, mx = hw >> 1;
    if (side) {
      const bx = (hw >> 1) + f;
      if (L.beard === 'beard') { for (let y = eyeY + 2; y < hh; y++) for (let k = -1; k <= 3; k++) { const xx = bx + f * k; if (xx >= rows[y][0] && xx <= rows[y][1]) P(xx, y, y === hh - 1 ? bc.sh : bc.b); } }
      else for (let k = 1; k <= 3; k++) P(bx + f * k, eyeY + 2, bc.b);
    } else if (L.beard === 'beard') {
      for (let y = eyeY + 2; y < hh; y++) { const [a, b] = rows[y]; for (let x = a; x <= b; x++) { if (y === eyeY + 2 && x > a + 1 && x < b - 1) continue; P(x, y, (x === b || y === hh - 1) ? bc.sh : bc.b); } }
      P(mx, mouthY, mouth);
    } else for (let x = mx - 2; x <= mx + 2; x++) P(x, eyeY + 2, x === mx + 2 ? bc.sh : bc.b);
  }
  fillHair(hair.front, true);
  fillHair(hair.out, false);
  for (let x = 0; x < hw; x++) for (let y = 1; y < Math.min(5, hh - 1); y++) {   // fringe shadow on the forehead
    const above = px.get(x0 + x, ty + y - 1), here = px.get(x0 + x, ty + y);
    if (here === sk.b && (above === hr.b || above === hr.sh || above === hr.hi)) P(x, y, sk.sh);
  }
  if (L.hat) {
    const hc = ramp(L.hatColor || '#5a4a3a'), tone = [hc.b, hc.hi, hc.sh, L.hat === 'peaked' || L.hat === 'bowler' ? C('#e8e6e0') : L.hat === 'custodian' ? C('#c9ced4') : hc.hi2];
    for (const [rx, ry, rw, rh, t] of hatRects(L.hat, view, hw)) for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) {
      let c = tone[t];
      if (t === 0) { if (i === rw - 1 && rw > 2) c = hc.sh; else if (j === rh - 1 && rh > 2) c = hc.sh; }
      P(rx + i, ry + j, c);
    }
  }
}

function glassesDown(P, mx, eyeY, spread, col) {
  const g = C(col);
  for (const s of [-1, 1]) { const ex = mx + s * spread; for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, 2], [0, 2], [1, 2]]) P(ex + dx, eyeY + dy, g); }
  P(mx, eyeY, g);
}
function mixRose(skin) {
  const n = parseInt(skin.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = 0.34;
  const rr = Math.round(r * (1 - t) + 226 * t), gg = Math.round(g * (1 - t) + 110 * t), bb = Math.round(b * (1 - t) + 124 * t);
  return '#' + ((1 << 24) | (rr << 16) | (gg << 8) | bb).toString(16).slice(1);
}
