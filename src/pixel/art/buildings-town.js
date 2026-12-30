// buildings-town.js — every building in Merrowby as paintBuilding specs (pure, deterministic).
//
// townSpecs(L, opts?) -> [spec]   L = the core/layout.js module namespace (PLACES, RESIDENCES, NX, NZ, blockType,
//   buildRect, ...). Returns specs with world centre x, z (metres), w (x extent), d (z extent), h, facing and a
//   `kind` tag: 'place' (named layout place), 'extra' (newsagent / chippy, world-only enterables), 'terrace'
//   (a residential row; doors = RESIDENCES entrances), 'shop' | 'seashop' | 'hotel' | 'office' | 'industrial'
//   (block fill). The block fill follows src/world/blocks.js rules (row depths, unit widths, which sides get
//   built, reserved place footprints) but with its own seeded widths, so unit boundaries do not match the 3D
//   colliders one-for-one. For an exact match the world would need to export its block list (see report).
//   opts: { seed = 11 }
import { rng, hashStr } from './palette.js';

export const SHOP_NAMES = ['The Codfather', "Hendry's Butchers", 'Marlow Books', 'Bloom Florist', 'Merrowby Pharmacy', 'Spin Cycle Launderette', 'Gull Lane Hardware', 'Seaside Barbers',
  'Harbour News', 'Pennywise Vintage', 'Tidewater Tea Rooms', 'Clarke Opticians', 'Saltash & Co', 'Post Office', 'Pickering Greengrocer', 'Lighthouse Deli', 'Wavelength Records', 'Snip Hair Studio',
  'Pebble Toys', 'Golden Dragon', 'Spice of Merrowby', 'Turf Bookmakers', 'Antiques & Curios', 'Cobbler & Keys', 'Purl Wool Shop', 'Two Wheels Cycles', 'Paws Pet Supplies', 'Nook Bistro',
  'Mermaid Fish Bar', 'Beachcomber Gifts', 'Coastline Surf', 'Seaglass Interiors', 'Kiln Pottery', 'The Little Gallery', 'Brass Monkey Cafe', 'Merrowby Building Society', 'Thimble Tailors', 'Vinyl Revival'];
const SEA_SHOPS = ['Rock & Candy', 'Penny Arcade', 'Mr Whippy Ices', 'Bucket & Spade', 'Seashell Gifts', 'Harbour Fish & Chips', 'Golden Mile Amusements', 'Donut Hut', 'Kiss Me Quick', 'Sandcastle Cafe'];
const HOTEL_NAMES = ['Sea View Hotel', 'The Grand', 'Bella Vista B&B', 'Marine Hotel', 'The Albany', 'Sandringham Guest House', 'Esplanade Hotel', 'Belvedere', 'Ocean Crest', 'The Royal Merrow', 'Gull Rest B&B', 'Harbour Lights Hotel'];

const SURN = ['Pritchard', 'Hollis', 'Tanner', 'Abbott', 'Penrose', 'Quill', 'Mabey', 'Treloar', 'Ashby', 'Kemp', 'Rowe', 'Bligh', 'Carver', 'Dunn', 'Fenwick', 'Gale'];
const TRADE = ['Tea Rooms', 'Bakery', 'Butchers', 'Chemist', 'Gifts', 'Antiques', 'Books', 'Toys', 'Deli', 'Ironmongers', 'Florist', 'Barbers', 'Grocer', 'Wines', 'Sweets', 'Outfitters', 'Fishmonger', 'Ices', 'Cafe', 'Shoes'];
const genName = (R) => (R() < 0.5 ? `${SURN[Math.floor(R() * SURN.length)]}'s ${TRADE[Math.floor(R() * TRADE.length)]}` : `${SURN[Math.floor(R() * SURN.length)]} ${TRADE[Math.floor(R() * TRADE.length)]}`);

export const EXTRA_PLACES = (L) => L.EXTRA_PLACES.slice(0, 2);
export const SHOP_PLACES = (L) => L.EXTRA_PLACES.slice(2);

const sideOf = (p) => (p.side || 'S').toLowerCase();
function placeSpec(p, kind) { return { id: p.id, type: p.type, name: p.name, x: p.x, z: p.z, w: p.w, d: p.d, h: p.h || 9, facing: sideOf(p), entrance: p.entrance, seed: hashStr(p.id), kind }; }

export function townSpecs(L, opts = {}) {
  const R = rng(opts.seed ?? 11); const out = []; let tn = 0; // tone alternates along a row so neighbours differ in value
  const extra = EXTRA_PLACES(L);
  for (const p of L.PLACES) out.push(placeSpec(p, 'place'));
  for (const p of extra) out.push(placeSpec(p, 'extra'));
  const shops = SHOP_PLACES(L); for (const p of shops) out.push(placeSpec(p, 'extra'));
  const nPlaced = out.length;
  const reserved = [...L.PLACES, ...extra, ...shops].map((p) => ({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 }));
  const hosp = L.PLACES.find((p) => p.id === 'hospital'); if (hosp) reserved.push({ x0: hosp.x - hosp.w / 2, x1: hosp.x + hosp.w / 2, z0: hosp.z - hosp.d / 2 - 26, z1: hosp.z + hosp.d / 2 });
  const names = shuffle(R, [...SHOP_NAMES]), sea = shuffle(R, [...SEA_SHOPS]), hotels = shuffle(R, [...HOTEL_NAMES]);
  // a side's free intervals along its run (world coords), at depth D from the building line
  const free = (b, side, D, inset = 0) => {
    const along = side === 'n' || side === 's'; const a0 = (along ? b.x0 : b.z0) + inset, a1 = (along ? b.x1 : b.z1) - inset;
    const band = side === 's' ? [b.z1 - D, b.z1] : side === 'n' ? [b.z0, b.z0 + D] : side === 'w' ? [b.x0, b.x0 + D] : [b.x1 - D, b.x1];
    let iv = [[a0, a1]];
    for (const r of reserved) {
      const c0 = along ? r.z0 : r.x0, c1 = along ? r.z1 : r.x1; if (c1 < band[0] + 0.2 || c0 > band[1] - 0.2) continue;
      const p0 = (along ? r.x0 : r.z0) - 0.4, p1 = (along ? r.x1 : r.z1) + 0.4; const nx = [];
      for (const [p, q] of iv) { if (p1 <= p || p0 >= q) { nx.push([p, q]); continue; } if (p0 > p) nx.push([p, p0]); if (p1 < q) nx.push([p1, q]); }
      iv = nx;
    }
    return iv.filter(([p, q]) => q - p > 2.5);
  };
  const unit = (b, side, a, c, D, extraSpec, setback = 0) => {
    const along = side === 'n' || side === 's'; const m = (a + c) / 2, len = c - a;
    const cz = side === 's' ? b.z1 - setback - D / 2 : side === 'n' ? b.z0 + setback + D / 2 : m; const cx = side === 'w' ? b.x0 + setback + D / 2 : side === 'e' ? b.x1 - setback - D / 2 : m;
    out.push({ x: cx, z: cz, w: along ? len : D, d: along ? D : len, facing: side, seed: (R() * 1e9) >>> 0, tone: (tn++ + (R() < 0.2 ? 1 : 0)) & 1, ...extraSpec, id: extraSpec.id || `${extraSpec.type}_${Math.round(cx)}_${Math.round(cz)}` });
  };
  const split = (a, b, wMin, wMax) => { const len = b - a; const n = Math.max(1, Math.round(len / ((wMin + wMax) / 2))); const ws = Array.from({ length: n }, () => wMin + R() * (wMax - wMin)); const s = ws.reduce((p, q) => p + q, 0); let x = a; return ws.map((w) => { const xa = x; x += (w * len) / s; return [xa, x]; }); };
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) {
    const t = L.blockType(i, j), b = L.buildRect(i, j);
    if (t === 'residential') {
      for (const side of ['n', 's']) for (const [p, q] of free(b, side, 12)) {
        const doors = L.RESIDENCES.filter((r) => r.block[0] === i && r.block[1] === j && r.side.toLowerCase() === side && r.entrance.x > p && r.entrance.x < q).map((r) => r.entrance.x - p);
        unit(b, side, p, q, 10, { type: 'terrace', kind: 'terrace', h: 9, doors }, 1.6);
      }
    } else if (['highstreet', 'pubrow', 'commercial', 'waterfront', 'pier', 'marina'].includes(t)) {
      const D = t === 'commercial' ? 16 : 13;
      for (const side of ['n', 's', 'w', 'e']) {
        if ((t === 'pier' || t === 'marina') && side !== 'n') continue;
        const inset = side === 'w' || side === 'e' ? D : 0;
        for (const [p, q] of free(b, side, D, inset)) {
          if (t === 'pier') { for (const [a, c] of split(p, q, 6, 9)) unit(b, side, a, c, 11, { type: 'seashop', kind: 'seashop', name: sea.pop() || names.pop() || genName(R), h: 5.5 }); continue; }
          if (t === 'waterfront' && side === 's') { for (const [a, c] of split(p, q, 8, 12)) unit(b, side, a, c, 14, { type: 'hotel', kind: 'hotel', name: R() < 0.6 ? hotels.pop() : null, h: 13 }); continue; }
          if (t === 'commercial') { for (const [a, c] of split(p, q, 10, 18)) { if (R() < 0.5) unit(b, side, a, c, D, { type: 'office', kind: 'office', h: 4.2 + 3.4 * (3 + Math.floor(R() * 3)) }); else unit(b, side, a, c, D, { type: 'shop', kind: 'shop', name: names.pop() || genName(R), h: 10.8 }); } continue; }
          const seaSide = t === 'waterfront' && side === 'n' && R() < 0.4;
          for (const [a, c] of split(p, q, 6, 9.5)) unit(b, side, a, c, D, { type: seaSide ? 'seashop' : 'shop', kind: seaSide ? 'seashop' : 'shop', name: (seaSide ? sea.pop() : null) || names.pop() || genName(R), h: 7.5 + Math.floor(R() * 2) * 3 });
        }
      }
    } else if (['downtown', 'library', 'police', 'hospital', 'station'].includes(t)) {
      const D = t === 'downtown' ? 22 : 16;
      for (const side of ['n', 's', 'w', 'e']) {
        if (t === 'station' && side !== 'n') continue; if (t === 'hospital' && side === 'n') continue;
        const inset = side === 'w' || side === 'e' ? D : 0;
        for (const [p, q] of free(b, side, D, inset)) for (const [a, c] of split(p, q, t === 'downtown' ? 16 : 12, t === 'downtown' ? 28 : 20)) {
          const fl = t === 'downtown' ? 5 + Math.floor(R() * 8) : 3 + Math.floor(R() * 3);
          unit(b, side, a, c, D, { type: 'office', kind: 'office', h: 4.2 + (fl - 1) * 3.4 + 1, style: t === 'hospital' ? { wall: 'render' } : undefined });
        }
      }
    } else if (t === 'industrial') {
      for (const [x0, z0, x1, z1] of [[b.x0 + 30, b.z0 + 2, b.x1 - 2, b.z0 + 26], [b.x0 + 30, b.z0 + 30, b.x1 - 2, b.z0 + 50], [b.x0 + 2, b.z1 - 16, b.x0 + 40, b.z1 - 2]]) {
        if (reserved.some((r) => r.x1 > x0 && r.x0 < x1 && r.z1 > z0 && r.z0 < z1)) continue;
        out.push({ id: `shed_${Math.round(x0)}_${Math.round(z0)}`, type: 'industrial', kind: 'industrial', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: 8, facing: 's', seed: (R() * 1e9) >>> 0 });
      }
    }
  }
  // the shops round's places replace the generic units they cover (40 % or more of a unit)
  const cover = (u) => shops.some((p) => { const ox = Math.min(u.x + u.w / 2, p.x + p.w / 2) - Math.max(u.x - u.w / 2, p.x - p.w / 2), oz = Math.min(u.z + u.d / 2, p.z + p.d / 2) - Math.max(u.z - u.d / 2, p.z - p.d / 2); return ox > 0 && oz > 0 && ox * oz >= 0.4 * u.w * u.d; });
  return out.filter((u, i) => i < nPlaced || !cover(u));
}
function shuffle(R, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
