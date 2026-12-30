// Block fill: Victorian terraces with bays and coloured doors, high-street shop
// rows with awnings and signs, pastel seafront hotels, downtown offices, sheds.
import { terracePlots } from '../core/terrace.js';
import { nearWalk } from '../core/green.js';
import { stationYard } from './station-yard.js';
import { SURF } from './materials.js';
import { Frame, hash2 } from './mesher.js';
import { PAL, chimney, shopfront, addCollider } from './buildings.js';
import { GROUND_COL } from './ground.js';

export const SHOP_NAMES = ['The Codfather', "Hendry's Butchers", 'Marlow Books', 'Bloom Florist', 'Merrowby Pharmacy', 'Spin Cycle Launderette', 'Gull Lane Hardware', 'Seaside Barbers',
  'Harbour News', 'Gulls Nest Books', 'Tidewater Tea Rooms', 'Clarke Opticians', 'Saltash & Co', 'Post Office', 'Pickering Greengrocer', 'Lighthouse Deli', 'Wavelength Records', 'Snip Hair Studio',
  'Pebble Toys', 'Golden Dragon', 'Spice of Merrowby', 'Turf Bookmakers', 'Antiques & Curios', 'Cobbler & Keys', 'Purl Wool Shop', 'Two Wheels Cycles', 'Paws Pet Supplies', 'Nook Bistro',
  'Mermaid Fish Bar', 'Beachcomber Gifts', 'Coastline Surf', 'Anchor Hardware', 'Kiln Pottery', 'The Little Gallery', 'Brass Monkey Café', 'Merrowby Building Society', 'Thimble Tailors', 'Vinyl Revival'];
const SEA_SHOPS = ['Rock & Candy', 'Penny Arcade', 'Mr Whippy Ices', 'Bucket & Spade', 'Seashell Gifts', 'Harbour Fish & Chips', 'Golden Mile Amusements', 'Donut Hut', 'Kiss Me Quick', 'Sandcastle Café'];
const HOTEL_NAMES = ['Sea View Hotel', 'The Grand', 'Bella Vista B&B', 'Marine Hotel', 'The Albany', 'Sandringham Guest House', 'Esplanade Hotel', 'Belvedere', 'Ocean Crest', 'The Royal Merrow', 'Gull Rest B&B', 'Harbour Lights Hotel'];

export function sideFrame(L, b, side) {
  const K = L.KERB_H;
  if (side === 'S') return { F: new Frame((b.x0 + b.x1) / 2, b.z1, 0, K), half: (b.x1 - b.x0) / 2 };
  if (side === 'N') return { F: new Frame((b.x0 + b.x1) / 2, b.z0, Math.PI, K), half: (b.x1 - b.x0) / 2 };
  if (side === 'W') return { F: new Frame(b.x0, (b.z0 + b.z1) / 2, -Math.PI / 2, K), half: (b.z1 - b.z0) / 2 };
  return { F: new Frame(b.x1, (b.z0 + b.z1) / 2, Math.PI / 2, K), half: (b.z1 - b.z0) / 2 };
}

// Free sub-intervals of [a,b] along a row (local x) at depth D after removing reserved world rects.
function freeIntervals(F, a, b, D, reserved, pad = 0.4) {
  let iv = [[a, b]];
  for (const r of reserved) {
    const loc = [F.toLocal(r.minX, r.minZ), F.toLocal(r.maxX, r.minZ), F.toLocal(r.maxX, r.maxZ), F.toLocal(r.minX, r.maxZ)];
    const lx0 = Math.min(...loc.map((p) => p[0])) - pad, lx1 = Math.max(...loc.map((p) => p[0])) + pad;
    const lz0 = Math.min(...loc.map((p) => p[1])), lz1 = Math.max(...loc.map((p) => p[1]));
    if (lz1 < -D + 0.2 || lz0 > -0.2) continue; // doesn't reach into this row strip
    const out = [];
    for (const [p, q] of iv) { if (lx1 <= p || lx0 >= q) { out.push([p, q]); continue; } if (lx0 > p) out.push([p, lx0]); if (lx1 < q) out.push([lx1, q]); }
    iv = out;
  }
  return iv.filter(([p, q]) => q - p > 2.5);
}
function split(rng, a, b, wMin, wMax) {
  const len = b - a; const n = Math.max(1, Math.round(len / ((wMin + wMax) / 2)));
  const ws = Array.from({ length: n }, () => rng.range(wMin, wMax)); const s = ws.reduce((p, q) => p + q, 0);
  let x = a; return ws.map((w) => { const xa = x; x += (w * len) / s; return [xa, x]; });
}

// ── Victorian terrace house ────────────────────────────────────────────────
function house(W, F, xa, xb, doorX, o) {
  const { setback = 1.6, D = 10, eaves = 6.3, rise = 2.5, isL, isR } = o;
  const zf = -setback, zb = -setback - D;
  chimney(W, F, xa, zf - D / 2, eaves + rise - 0.9, 1.7);
  if (isR) chimney(W, F, xb, zf - D / 2, eaves + rise - 0.9, 1.7);
  // rear outrigger
  if (o.seed > 0.25 && xb - xa > 4.4) {
    const ox0 = o.seed > 0.6 ? xa + 0.15 : xb - 2.9, ox1 = ox0 + 2.75;
    addCollider(W, F, ox0, zb - 4.2, ox1, zb, 4.6);
  }
  if(o.plot)frontGarden(W,F,o.plot,setback,o);
  // (main body collider is added per row in terraceRow so neighbours don't fight)
  // maybe a back-garden tree (round 4: pulled in clear of a reserved building lot: school, church...)
  const hit = (x0, z0, x1, z1) => { const q = F.aabb(x0, z0, x1, z1); return W.reserved.some((r) => q.maxX > r.minX && q.minX < r.maxX && q.maxZ > r.minZ && q.minZ < r.maxZ); };
  if (hash2(Math.round(F.x * 3 + xb), Math.round(F.z + xb)) > 0.55) { let tzb = zb - 9 - o.seed * 4; while (tzb < zb - 2 && hit((xa + xb) / 2 - 0.5, tzb - 0.5, (xa + xb) / 2 + 1.5, tzb + 0.5)) tzb += 1; const p = F.p((xa + xb) / 2 + 0.5, 0, tzb); W.trees.push({ x: p[0], z: p[2], y: W.L.KERB_H, s: 0.6 + o.seed * 0.5, kind: o.seed > 0.5 ? 0 : 1 }); }
}

function frontGarden(W,F,{left:xa,right:xb,door:doorX},setback,o){
  // Reserve the side gate for trades and, later, the new household.
  const [x,,z]=F.p(doorX,0,0);
  const split=W.L.HOME_ALTERATIONS?.find(s=>s.kind==='split' &&
    Math.abs(W.L.place(s.parent).entrance.x-x)<.01 && Math.abs(s.address.entrance.z-z)<1.3);
  if(split){
    const {x,z}=split.address.entrance;
    for(const plot of terracePlots(xa,xb,[doorX,F.toLocal(x,z)[0]]))gardenPath(W,F,plot,setback,o);
  }else gardenPath(W,F,{left:xa,right:xb,door:doorX},setback,o);
}

function gardenPath(W,F,{left:xa,right:xb,door:doorX},setback,o){
  const zf=-setback;
  // front garden wall with gate gap, hedges, tiled path
  const g0 = doorX - 0.6, g1 = doorX + 0.6;
  if (g0 - xa > 0.2) addCollider(W, F, xa, -0.35, g0, -0.05, 0.75);
  if (xb - g1 > 0.2) addCollider(W, F, g1, -0.35, xb, -0.05, 0.75);
  if (o.hedge) { W.hedges.push(F.aabb(xa + 0.1, -0.8, g0 - 0.1, -0.3)); if (xb - g1 > 0.4) W.hedges.push(F.aabb(g1 + 0.1, -0.8, xb - 0.1, -0.3)); }
  const tile = o.seed > 0.5 ? '#9c5b45' : '#cfc6b6'; W.dm.setColor(tile);
  const pq = [F.p(g0 + 0.05, 0.02, -0.05), F.p(g1 - 0.05, 0.02, -0.05), F.p(g1 - 0.05, 0.02, zf), F.p(g0 + 0.05, 0.02, zf)];
  W.dm.quadFacing(pq[0], pq[1], pq[2], pq[3], [0, 1, 0]);
}

export function terraceRow(W, F, a, b, anchors, rng, opts = {}) {
  const brick = rng.pick(PAL.brick), roof = rng.pick(PAL.roof.slice(0, 4)), gardenWall = rng.chance(0.5) ? brick : '#cfc6b6';
  const houses = [];
  const sorted = [...anchors].sort((p, q) => p - q);
  const W0 = 5.6; let x = a; const segs = [];
  for (const d of sorted) { const ha = Math.max(x, d - 0.9), hb = Math.min(b, ha + W0); if (ha - x > 0.01) segs.push([x, ha, null]); segs.push([ha, hb, d]); x = hb; }
  if (b - x > 0.01) segs.push([x, b, null]);
  for (const [p, q, d] of segs) {
    if (d != null) { houses.push([p, q, d]); continue; }
    const n = Math.max(1, Math.round((q - p) / W0));
    if ((q - p) / n < 3.4) { if (houses.length) houses[houses.length - 1][1] = q; continue; }
    for (let k = 0; k < n; k++) { const ha = p + (k * (q - p)) / n, hb = p + ((k + 1) * (q - p)) / n; houses.push([ha, hb, ha + 0.9]); }
  }
  // Retain the original rear wings, trees and seeded random draws. Only real
  // entrances get a gap in the garden wall and a tiled path to the street.
  const plots=houses.length?terracePlots(houses[0][0],houses.at(-1)[1],sorted):[];
  houses.forEach(([xa, xb, dx], i) => {
    const seed = rng();
    house(W, F, xa, xb, Math.min(Math.max(dx, xa + 0.75), xb - 0.75), {
      plot:sorted.length?plots.find(p=>p.door===dx):i===0?plots[0]:null,
      seed, brick, roof, gardenWall, painted: rng.chance(opts.painted ?? 0.28), stucco: rng.pick(PAL.stucco), door: rng.pick(PAL.door), hedge: rng.chance(0.35),
      isL: i === 0, isR: i === houses.length - 1, eaves: opts.eaves ?? 6.3,
    });
  });
  if (houses.length) addCollider(W, F, houses[0][0], -11.6, houses[houses.length - 1][1], -1.6, 9);
}

// ── Shop unit (2–3 storeys over a shopfront) ───────────────────────────────
function shopUnit(W, F, xa, xb, D, rng, o = {}) {
  const n = o.floors ?? rng.int(1, 2); const g = 3.9; const eaves = g + n * 3.0 + 0.5;
  rng(); rng(); const seed = rng(); rng(); // (painted?, wall colour, seed, facade variant: the town's random sequence stays the same)
  const name = o.sign ?? (o.names ? o.names.pop() : null);
  const sf = shopfront(W, F, xa + 0.02, xb - 0.02, 0, { color: rng.pick(PAL.shop), seed, sign: name, awning: rng.chance(o.awning ?? 0.45) ? rng.pick(PAL.awning) : null });
  // a pavement A-board (hash-based, not rng: keeps the town generation sequence unchanged)
  if (W.aBoards && name && hash2(Math.round(xb * 11), Math.round(F.z * 3 + F.x)) < 0.3) {
    const x=[sf.x+sf.w*.3,sf.x-sf.w*.3,xa+.9,xb-.9].find(t=>{
      if(t<xa+.8||t>xb-.8)return false;
      const [u,,v]=F.p(t,0,1.25);
      return !W.L.FRONTAGES.some(p=>{
        const points=[p.start,...(p.via||[]),p.end];
        return nearWalk([points],u,v,1.85);
      });
    });
    if(x!=null)W.aBoards.push({F,x,name,seed});
  }
  if (rng.chance(0.55) || o.flat) chimney(W, F, xb - 0.8, -D + 1.2, eaves - 0.1, 1.4);
  else { rng(); const ridge = eaves + Math.min(3.2, D * 0.28); chimney(W, F, xa + 0.6, -D / 2, ridge - 0.9, 1.6); } // rng(): the roof colour
  addCollider(W, F, xa, -D, xb, 0, eaves + 2);
}

// ── Seafront hotel (pastel stucco, stacked bays, cornice) ──────────────────
function hotelUnit(W, F, xa, xb, D, rng, o = {}) {
  const n = rng.int(3, 4); const eaves = n * 3.1 + 0.9; rng(); rng(); rng(); // (colour, seed, door colour: keep the random sequence)
  chimney(W, F, xa + 0.7, -D * 0.4, eaves - 0.1, 1.5);
  addCollider(W, F, xa, -D, xb, 0, eaves);
}

// ── Office / commercial block ──────────────────────────────────────────────
function officeUnit(W, F, xa, xb, D, rng, o = {}) {
  const floors = o.floors ?? rng.int(4, 9); const fh = 3.4; const H = 4.2 + (floors - 1) * fh + 1.0;
  if (!o.styled) rng(); rng(); rng(); // (facade style, colour and seed: keep the town's random sequence)
  addCollider(W, F, xa, -D, xb, 0, H);
  return H;
}

// Boundary wall along a side (gardens behind)
function boundaryWall(W, F, a, b, h = 1.9) {
  addCollider(W, F, a, -0.5, b, -0.1, h);
}

export function buildBlocks(W) {
  const L = W.L, rng = W.rng.fork(11);
  const names = rng.shuffle([...SHOP_NAMES]); const sea = rng.shuffle([...SEA_SHOPS]); const hotels = rng.shuffle([...HOTEL_NAMES]);
  const reserved = [...W.reserved];
  for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) {
    const t = L.blockType(i, j), b = L.buildRect(i, j), key = `${i},${j}`;
    const res = reserved;
    const sides = (D) => ['N', 'S', 'W', 'E'].map((s) => { const sf = sideFrame(L, b, s); const lim = s === 'N' || s === 'S' ? sf.half : sf.half - D; return { s, ...sf, iv: freeIntervals(sf.F, -lim, lim, D, res) }; });
    if (t === 'residential') {
      W.blockSurf[key] = { surf: SURF.GRASS, color: GROUND_COL.lawn };
      for (const s of ['N', 'S']) {
        const { F, half } = sideFrame(L, b, s);
        const anchors = L.RESIDENCES.filter((r) => r.block[0] === i && r.block[1] === j && r.side === s).map((r) => F.toLocal(r.entrance.x, r.entrance.z)[0]);
        for (const [p, q] of freeIntervals(F, -half, half, 12, res)) terraceRow(W, F, p, q, anchors.filter((x) => x > p && x < q), rng);
      }
      for (const s of ['W', 'E']) { const { F, half } = sideFrame(L, b, s); for (const [p, q] of freeIntervals(F, -half + 12, half - 12, 2, res)) boundaryWall(W, F, p, q, 1.9); }
    } else if (t === 'highstreet' || t === 'pubrow' || t === 'commercial' || t === 'waterfront' || t === 'pier' || t === 'marina') {
      const D = t === 'commercial' ? 16 : 13;
      W.blockSurf[key] = t === 'waterfront' ? { surf: SURF.GRASS, color: GROUND_COL.lawn } : t === 'pier' ? { surf: SURF.LAWN, color: GROUND_COL.lawn } : { surf: SURF.CONCRETE, color: GROUND_COL.concrete };
      for (const sd of sides(D)) {
        if ((t === 'pier' || t === 'marina') && sd.s !== 'N') continue;
        if (t === 'pier' && sd.s === 'N') { for (const [p, q] of sd.iv) for (const [a, c] of split(rng, p, q, 6, 9)) shopUnit(W, sd.F, a, c, 11, rng, { names: sea, awning: 0.7, painted: 0.8, floors: 1 }); continue; }
        for (const [p, q] of sd.iv) {
          if (t === 'waterfront' && sd.s === 'S') { for (const [a, c] of split(rng, p, q, 8, 12)) hotelUnit(W, sd.F, a, c, 14, rng, { name: rng.chance(0.6) ? hotels.pop() : null }); continue; }
          if (t === 'commercial') { for (const [a, c] of split(rng, p, q, 10, 18)) { if (rng.chance(0.5)) { const floors = rng.int(3, 5); rng(); officeUnit(W, sd.F, a, c, D, rng, { floors, styled: true }); } else shopUnit(W, sd.F, a, c, D, rng, { names, floors: 2 }); } continue; }
          const pool = t === 'waterfront' && sd.s === 'N' ? (rng.chance(0.4) ? sea : names) : names;
          for (const [a, c] of split(rng, p, q, 6, 9.5)) shopUnit(W, sd.F, a, c, D, rng, { names: pool.length ? pool : names, painted: t === 'waterfront' ? 0.75 : 0.4 });
        }
      }
    } else if (t === 'downtown' || t === 'library' || t === 'police' || t === 'hospital' || t === 'station') {
      const D = t === 'downtown' ? 22 : 16;
      W.blockSurf[key] = t === 'library' ? { surf: SURF.LAWN, color: GROUND_COL.lawn } : { surf: SURF.ASPHALT, color: GROUND_COL.asphalt };
      for (const sd of sides(D)) {
        if (t === 'station' && sd.s !== 'N') continue;
        if (t === 'hospital' && sd.s === 'N') continue;
        for (const [p, q] of sd.iv) for (const [a, c] of split(rng, p, q, t === 'downtown' ? 16 : 12, t === 'downtown' ? 28 : 20)) {
          const fl = t === 'downtown' ? rng.int(5, 12) : rng.int(3, 5);
          if (t !== 'downtown' && t !== 'hospital') rng(); // (facade style)
          if (t === 'station') { rng(); rng(); } // keep the old office colours in the random sequence
          else officeUnit(W, sd.F, a, c, D, rng, { floors: fl, styled: t !== 'downtown' });
        }
      }
      if (t === 'station') stationYard(W, [i, j], b);
    } else if (t === 'industrial') {
      W.blockSurf[key] = { surf: SURF.CONCRETE, color: GROUND_COL.concrete };
      industrial(W, i, j, b, rng, reserved);
    }
  }
}

function industrial(W, i, j, b, rng, reserved) {
  const L = W.L;
  // sawtooth sheds and a big warehouse, a yard of containers
  const sheds = [[b.x0 + 30, b.z0 + 2, b.x1 - 2, b.z0 + 26], [b.x0 + 30, b.z0 + 30, b.x1 - 2, b.z0 + 50], [b.x0 + 2, b.z1 - 16, b.x0 + 40, b.z1 - 2]];
  for (const [x0, z0, x1, z1] of sheds) {
    const F = new Frame((x0 + x1) / 2, (z0 + z1) / 2, 0, L.KERB_H); const hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
    if (reserved.some((r) => r.maxX > x0 && r.minX < x1 && r.maxZ > z0 && r.minZ < z1)) continue;
    rng(); const h = rng.range(7, 9); rng(); // (colour, wall seed)
    const n = Math.max(2, Math.round((x1 - x0) / 7)); for (let k = 0; k < n; k++) rng(); // (sawtooth roof glazing seeds)
    addCollider(W, F, -hw, -hd, hw, hd, h + 2.4);
  }
  // container stacks
  for (let k = 0; k < 6; k++) {
    const x = b.x0 + 46 + (k % 3) * 7, z = b.z1 - 20 + Math.floor(k / 3) * 3.2; const F = new Frame(x, z, 0, L.KERB_H);
    const st = rng.int(1, 2); for (let s = 0; s < st; s++) rng(); // (container colours)
    addCollider(W, F, -3, -1.2, 3, 1.2, st * 2.6);
  }
  // tall brick chimney (old mill)
  const F = new Frame(b.x0 + 12, b.z0 + 12, 0, L.KERB_H);
  addCollider(W, F, -1.6, -1.6, 1.6, 1.6, 31);
}
