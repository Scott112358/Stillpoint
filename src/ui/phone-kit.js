// Small shared pieces for the phone's screens (ui/phone.js and its apps): escaping, avatar colours, a pixel-art face
// painted from the townsperson's own look (skin, hair style and colour, hat, glasses, beard, coat), how someone
// feels about you as a word and a bar, and "when" wording for times on the game clock.
export const DAY = 86400;
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AV = ['#e9c98f', '#8fa58a', '#cfe3ff', '#d99a62', '#c8b7d6', '#a3c29a', '#e59aa8', '#9fb6cf'];
export const avCol = (id) => AV[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
export const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).filter((c) => /[A-Za-z]/.test(c)).slice(0, 2).join('').toUpperCase() || '·';
export const clockOf = (at) => { const m = Math.round((((at % DAY) + DAY) % DAY) / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// a 12 x 12 pixel portrait (head and shoulders) from npc.look; initials in their colour when there's no look
const HAIRLESS = new Set([null, undefined, '', 'bald']);
export function face(n, size = 38) {
  const L = n?.look; const box = (inner, bg) => `<span class="ph-av ph-face" style="width:${size}px;height:${size}px;background:${bg}">${inner}</span>`;
  if (!L) return box(esc(initials(n?.name)), avCol(n?.id || n?.name));
  const G = Array.from({ length: 12 }, () => Array(12).fill(null)), put = (x, y, c) => { if (x >= 0 && x < 12 && y >= 0 && y < 12 && c) G[y][x] = c; };
  const rect = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, c); };
  const skin = L.skin || '#d9a98a', hc = L.hairColor || '#3a2a1e', coat = L.coat?.color || L.top || '#5a6470', hair = L.hair;
  rect(1, 10, 10, 11, coat); rect(2, 9, 9, 9, coat); rect(5, 8, 6, 9, skin);                   // shoulders, neck
  if (L.coat && L.top) { put(5, 10, L.top); put(6, 10, L.top); put(5, 11, L.top); put(6, 11, L.top); }
  if (L.scarf) rect(3, 9, 8, 9, L.scarf);
  rect(3, 3, 8, 8, skin); put(3, 8, null); put(8, 8, null); put(3, 3, null); put(8, 3, null); // head
  if (!HAIRLESS.has(hair)) {
    if (hair === 'balding') { put(3, 4, hc); put(8, 4, hc); put(3, 5, hc); put(8, 5, hc); }
    else {
      rect(4, 2, 7, 2, hc); rect(3, 3, 8, 3, hc); put(3, 4, hc); put(8, 4, hc);
      if (['quiff', 'spiky'].includes(hair)) { rect(5, 1, 7, 1, hc); if (hair === 'spiky') { put(4, 1, hc); put(6, 1, null); } }
      if (hair === 'side') { rect(4, 4, 5, 4, hc); }
      if (['long', 'wavy'].includes(hair)) { rect(2, 3, 2, 9, hc); rect(9, 3, 9, 9, hc); rect(3, 4, 3, 7, hc); rect(8, 4, 8, 7, hc); }
      if (hair === 'bob') { rect(2, 3, 2, 7, hc); rect(9, 3, 9, 7, hc); rect(3, 4, 3, 6, hc); rect(8, 4, 8, 6, hc); }
      if (['pony', 'bun'].includes(hair)) { rect(5, 1, 6, 1, hc); if (hair === 'pony') { put(9, 4, hc); put(9, 5, hc); put(9, 6, hc); } }
      if (['curly', 'afro'].includes(hair)) { rect(3, 1, 8, 1, hc); rect(2, 2, 9, 2, hc); rect(2, 3, 2, 6, hc); rect(9, 3, 9, 6, hc); if (hair === 'afro') { rect(1, 2, 1, 6, hc); rect(10, 2, 10, 6, hc); rect(3, 0, 8, 0, hc); } }
    }
  }
  if (L.hat) { const c = L.hatColor || '#3d3a36'; rect(3, 1, 8, 2, c); rect(2, 3, 9, 3, c); put(3, 1, null); put(8, 1, null); if (L.hat === 'bobble') rect(5, 0, 6, 0, '#f3ede2'); if (L.hat === 'custodian') rect(4, 0, 7, 0, c); }
  if (L.beard === 'beard') { rect(3, 7, 8, 7, hc); rect(4, 8, 7, 8, hc); put(5, 7, '#7a4038'); put(6, 7, '#7a4038'); }
  else { if (L.beard === 'tache') rect(4, 6, 7, 6, hc); put(5, 7, 'rgba(90,40,30,.55)'); put(6, 7, 'rgba(90,40,30,.55)'); }
  const eye = '#231a16'; put(4, 5, eye); put(7, 5, eye);
  if (L.glasses) { put(3, 5, L.glasses); put(5, 5, L.glasses); put(6, 5, L.glasses); put(8, 5, L.glasses); }
  let px = ''; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (G[y][x]) px += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${G[y][x]}"/>`;
  return box(`<svg viewBox="0 0 12 12" shape-rendering="crispEdges">${px}</svg>`, `linear-gradient(170deg,${avCol(n.id)},${avCol(n.id)}99)`);
}

// how someone feels about you, -100..100 → a word, a bar fill (0..1) and a colour
export function relWord(rel = 0) {
  const w = rel <= -40 ? 'Can\'t stand you' : rel <= -15 ? 'Wary of you' : rel < 5 ? 'Neutral' : rel < 20 ? 'Friendly' : rel < 40 ? 'Likes you' : rel < 65 ? 'Fond of you' : 'Close';
  const c = rel <= -15 ? '#d4785c' : rel < 5 ? '#b9b1a4' : rel < 40 ? '#a9c29f' : '#e9c98f';
  return { word: w, pct: Math.max(0.03, Math.min(1, (rel + 100) / 200)), col: c };
}

// "14:05", "yesterday 14:05", "Tue 14:05" for a world-seconds time
export function whenText(ctx, t) {
  if (!Number.isFinite(t)) return '';
  const now = ctx.time.worldSeconds, d = Math.floor(t / DAY), today = Math.floor(now / DAY);
  if (d === today) return `today ${clockOf(t)}`;
  if (d === today - 1) return `yesterday ${clockOf(t)}`;
  if (d === today + 1) return `tomorrow ${clockOf(t)}`;
  return `day ${d + 1} ${clockOf(t)}`;
}
