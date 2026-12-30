// Map codes for Merrowby, what3words-style: every 3 m square of the world has three short seaside words,
// written ///gull.anchor.toffee. Pure and deterministic (no state): the same square always gets the same code,
// on every load and in every save. The cell index is scrambled bijectively (two odd multiplies and two
// xor-shifts on 18 bits) so neighbouring squares don't share obvious prefixes.
//   encode(x, z)   → '///gull.anchor.toffee' (null outside the world)
//   decode(code)   → { x, z, code, cx, cz } (the centre of that square) or null
//   parse(str)     → [i, j, k] word indices, tolerant: with or without ///, dots, spaces or hyphens, any case
//   find(text)     → the first code written in free text ('meet me at ///gull.anchor.toffee'), or null
import { BOUNDS } from './layout.js';

export const CELL = 3;
export const WORDS = [
  'gull', 'anchor', 'toffee', 'kipper', 'cockle', 'whelk', 'winkle', 'scone', 'crumpet', 'bunting', 'shingle', 'pebble',
  'breaker', 'lugworm', 'limpet', 'mussel', 'oyster', 'shrimp', 'crab', 'lobster', 'puffin', 'tern', 'plover', 'curlew',
  'heron', 'gannet', 'seal', 'dolphin', 'mackerel', 'herring', 'pilchard', 'sprat', 'bream', 'mullet', 'rudder', 'tiller',
  'mast', 'keel', 'oar', 'buoy', 'jetty', 'slipway', 'beacon', 'compass', 'trawler', 'dinghy', 'cutter', 'ketch',
  'sloop', 'barnacle', 'kelp', 'wrack', 'flotsam', 'jetsam', 'humbug', 'fudge', 'teacake', 'brolly', 'flask', 'windbreak',
  'spade', 'bucket', 'kite', 'donkey',
];
const IDX = new Map(WORDS.map((w, i) => [w, i]));
const N = 262144; // 64³ = 2¹⁸ codes
const GX = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL), GZ = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL);
export const CELLS = GX * GZ; // 474 × 320 = 151,680 squares, fewer than the 262,144 codes
const A1 = 40503, A2 = 23505, B1 = 180661; // odd multipliers mod 2¹⁸ (bijective), an offset
const inv = (a) => { let x = a; for (let i = 0; i < 6; i++) { const t = (a * x) % N; x = (x * ((2 - t + N) % N)) % N; } return x; };
const I1 = inv(A1), I2 = inv(A2);
const xs = (x, k) => x ^ (x >>> k), unxs = (y, k) => { let x = y; for (let i = 0; i < 4; i++) x = y ^ (x >>> k); return x; };
const mix = (i) => { let x = (i * A1 + B1) % N; x = xs(x, 9); x = (x * A2) % N; return xs(x, 7); };
const unmix = (s) => { let x = unxs(s, 7); x = (x * I2) % N; x = unxs(x, 9); return (((x - B1) % N + N) % N * I1) % N; };

export function cellOf(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  const cx = Math.floor((x - BOUNDS.x0) / CELL), cz = Math.floor((z - BOUNDS.z0) / CELL);
  return cx < 0 || cz < 0 || cx >= GX || cz >= GZ ? null : { cx, cz };
}
export function encode(x, z) {
  const c = cellOf(x, z); if (!c) return null;
  const s = mix(c.cz * GX + c.cx);
  return `///${WORDS[s >> 12]}.${WORDS[(s >> 6) & 63]}.${WORDS[s & 63]}`;
}
export function parse(str) {
  const t = String(str || '').toLowerCase().replace(/^[\s/\\]+/, '').trim().split(/[\s.\-·_,/]+/).filter(Boolean);
  if (t.length !== 3) return null;
  const k = t.map((w) => IDX.get(w)); return k.some((v) => v == null) ? null : k;
}
export function decode(code) {
  const k = parse(code); if (!k) return null;
  const idx = unmix((k[0] << 12) | (k[1] << 6) | k[2]); if (idx >= CELLS) return null;
  const cx = idx % GX, cz = Math.floor(idx / GX);
  return { x: BOUNDS.x0 + (cx + 0.5) * CELL, z: BOUNDS.z0 + (cz + 0.5) * CELL, code: `///${k.map((i) => WORDS[i]).join('.')}`, cx, cz };
}
// a code inside a sentence: ///a.b.c (also ///a b c, // a-b-c), or a.b.c / a-b-c without slashes (all three real words)
const W = '([a-z]+)';
const RE_SLASH = new RegExp(`/{2,3}\\s*${W}[\\s.\\-·]+${W}[\\s.\\-·]+${W}`, 'gi');
const RE_DOT = new RegExp(`\\b${W}([.\\-·])${W}\\2${W}\\b`, 'gi');
export function find(text) {
  const t = String(text || '');
  for (const re of [RE_SLASH, RE_DOT]) {
    re.lastIndex = 0; let m;
    while ((m = re.exec(t))) {
      const ws = re === RE_SLASH ? [m[1], m[2], m[3]] : [m[1], m[3], m[4]];
      const d = decode(ws.join('.')); if (d) return { ...d, match: m[0], index: m.index };
    }
  }
  return null;
}
// the words of a code without the slashes, for speech ("gull dot anchor dot toffee" is how you'd read it out)
export const bare = (code) => String(code || '').replace(/^\/+/, '');
