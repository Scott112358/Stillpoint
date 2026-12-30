import { villageName } from '../../core/village-name.js';
// interiors.js — Smallville-style cutaway interiors for enterable places and homes.
//
// paintInterior(spec, interiorData?, opts?) -> {
//   floor:  { canvas, w, h }            the footprint's floor (w·PPM × d·PPM). Draw with its top-left at the
//                                       footprint's north-west corner: ((x − w/2)·PPM, (z − d/2)·PPM). Ground layer.
//   walls:  { canvas, w, h, oy, glow }  back layer: the north wall's inner face (oy px tall, with windows,
//                                       pictures, menu boards) + wall rims seen from above + room partitions.
//                                       Draw at ((x − w/2)·PPM, (z − d/2)·PPM − oy), before furniture/entities.
//   front:  { canvas, w, h, ay }        the cut south wall (low rim with the door gap / shop windows). Draw at
//                                       ((x − w/2)·PPM, (z + d/2)·PPM − ay); sort it at z + d/2 (in front).
//   furniture: [{ canvas, glow, w, h, ax, ay, x, z, kind }]   x, z = metres from the footprint's NW corner of
//                                       the piece's south-edge centre; draw at ((x0 + x)·PPM − ax, (z0 + z)·PPM − ay)
//                                       and sort by z0 + z like any entity.
//   door: { x, z }                      entrance gap (metres from the NW corner)
// }
//   spec: same as paintBuilding (id, type, w, d, facing, entrance, x, z, seed). opts: { floor: 0|1 } picks the
//   storey for two-storey homes (Flat 3: 0 = living room / hall / kitchen, 1 = bedroom / landing / bathroom).
//   interiorData: world.interiors[id] ({ spots: [{x, z, rotY, kind, seatH, tag}] }). When given together with
//   spec.x/z, every seat spot gets a chair/stool exactly where NPCs sit (facing rotY); otherwise the painted
//   layout uses the same local positions src/world/places*.js builds, so counters, tills and tables line up.
// Layouts live in interiors-layouts.js (shops, pub, café, civic) and interiors-home.js (homes).
import { PPM } from './palette.js';
import { K, Pix, ramp } from './buildings-kit.js';
import { floorFill, rug, furn, wallDecor } from './interiors-kit.js';
import { LAYOUTS } from './interiors-layouts.js';
import { HOME_LAYOUTS, paintStairs } from './interiors-home.js';
import { furnitureItems } from './interiors-furn.js';
import { outbuilding } from './outbuildings.js';
import { fitWestRoom } from './west-rooms.js';
import { furnishWorkplace } from './workplaces.js';
import { roomDetails } from './room-details.js';
import { hospitalSigns } from './hospital-signs.js';
import { civicGrounds } from './civic-grounds.js';
import { outsideRooms } from '../room-shapes.js';

const WALL_H = Math.round(2.4 * K); const RIM = 4;
const CACHE = new Map();

export function paintInterior(spec, data = null, opts = {}) {
  // the world's furniture records (src/world/furniture.js) when this place has them: they decide what is drawn
  const recs = data && Array.isArray(data.furniture) && data.furniture.length && spec.x != null && !(opts.floor || 0)
    ? (data.footprint ? data.furniture.filter(f=>!outsideRooms(data,f)) : data.furniture) : null;
  const key = JSON.stringify([villageName(), spec.id, spec.type, spec.w, spec.d, spec.facing, spec.phase ?? 0,
    opts.floor || 0, !!(data && data.spots && spec.x != null), recs ? recs.length : -1, data?.doorW]);
  if (CACHE.has(key)) return CACHE.get(key);
  const w = spec.w, d = spec.d, f = String(spec.facing || 's')[0].toLowerCase(); const ns = f === 's' || f === 'n';
  const Wpx = Math.round(w * PPM), Dpx = Math.round(d * PPM);
  const lw = ns ? w : d, ld = ns ? d : w;
  // local frame (front = +lz, as in src/world/places.js) -> footprint metres from the NW corner
  const T = (lx, lz) => (f === 's' ? [w / 2 + lx, d / 2 + lz] : f === 'n' ? [w / 2 - lx, d / 2 - lz] : f === 'e' ? [w / 2 + lz, d / 2 - lx] : [w / 2 - lz, d / 2 + lx]);
  const TR = (a, b, c, e) => { const p = T(a, b), q = T(c, e); return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
  const TD = (dx, dz) => (f === 's' ? [dx, dz] : f === 'n' ? [-dx, -dz] : f === 'e' ? [dz, -dx] : [-dz, dx]);
  const dirOf = (dx, dz) => (Math.abs(dz) >= Math.abs(dx) ? (dz > 0 ? 'down' : 'up') : dx > 0 ? 'right' : 'left');
  const FL = new Pix(Wpx, Dpx), WP = new Pix(Wpx, Dpx + WALL_H), WG = new Pix(Wpx, Dpx + WALL_H), FR = new Pix(Wpx, 14);
  const items = []; const wallItems = []; const parts = []; const hints = [], windows=[], fittings=[];
  const useSpots = !recs && !!(data && data.spots && spec.x != null);
  const hasSpotAt = (lx, lz) => { const [fx, fz] = T(lx, lz), x = spec.x - w / 2 + fx, z = spec.z - d / 2 + fz; return data.spots.some((s) => s.kind === 'seat' && Math.abs(s.x - x) < 0.45 && Math.abs(s.z - z) < 0.45); };
  const I = {
    lw, ld, hw: lw / 2, hd: ld / 2, facing: f, spec, useSpots, T, TR,
    floor(kind, col, rect) { const [x0, z0, x1, z1] = rect ? TR(...rect) : [0, 0, w, d]; floorFill(FL, Math.round(x0 * PPM), Math.round(z0 * PPM), Math.round((x1 - x0) * PPM), Math.round((z1 - z0) * PPM), kind, col); },
    rug(lx0, lz0, lx1, lz1, col, edge) { const [x0, z0, x1, z1] = TR(lx0, lz0, lx1, lz1); rug(FL, x0 * PPM, z0 * PPM, (x1 - x0) * PPM, (z1 - z0) * PPM, col, edge); },
    // furniture from a local rect (x0, z0, x1, z1); o.face: local direction a seat faces (radians, 0 = front)
    box(kind, lx0, lz0, lx1, lz1, o = {}) {
      const [x0, z0, x1, z1] = TR(lx0, lz0, lx1, lz1); const oo = { ...o };
      if (o.rot != null) { const [dx, dz] = TD(Math.sin(o.rot), Math.cos(o.rot)); oo.dir = dirOf(dx, dz); }
      if (recs) { hints.push({ kind, r: [x0, z0, x1, z1], o: oo }); return; } // layout furniture only styles the records
      const s = furn(kind, x1 - x0, z1 - z0, { ...oo, room:spec.id, setting:items.length });
      items.push({ canvas: s.P.toCanvas(), glow: s.G ? s.G.toCanvas() : null, w: s.w, h: s.h, ax: s.ax, ay: s.ay, x: (x0 + x1) / 2, z: z1, dz: z1 - z0, kind });
    },
    at(kind, lx, lz, wM, dM, o = {}) { this.box(kind, lx - wM / 2, lz - dM / 2, lx + wM / 2, lz + dM / 2, o); },
    seat(lx, lz, rot, o = {}) { if (useSpots && !recs && hasSpotAt(lx, lz)) return; /* the spot loop below draws that one */ this.at(o.stool ? 'stool' : 'chair', lx, lz, 0.5, 0.5, { ...o, rot }); },
    wall(kind, lx, wM, o = {}) { wallItems.push({ kind, lx, wM, o }); },
    part(lx0, lz0, lx1, lz1, gaps = [], o = {}) { parts.push({ r: TR(lx0, lz0, lx1, lz1), gaps: gaps.map((g) => TR(...g)), frame: !!o.frame }); },
    style: { inner: '#efe3cc', rim: '#d9d2c4', line: '#4a4038', dado: null },
  };
  const lay = HOME_LAYOUTS[spec.id] || LAYOUTS[spec.id] || HOME_LAYOUTS[spec.type] || LAYOUTS[spec.type] || LAYOUTS.shop;
  const info = spec.west ? fitWestRoom(I,items) : spec.development ? furnishWorkplace(I,items) : spec.use ? outbuilding(I) : lay(I, opts) || {};
  const doorW = data?.doorW ?? info.doorW ?? 1.8;
  let unmatched = null;
  if (recs) { const r = furnitureItems(recs, hints, spec.x - w / 2, spec.z - d / 2, w, d, spec.id); items.push(...r.items); unmatched = r.unmatched; }
  // seats exactly on the NPC spots
  if (useSpots) {
    const x0w = spec.x - w / 2, z0w = spec.z - d / 2;
    for (const s of data.spots) {
      if (s.kind !== 'seat' || s.outdoor || /sofa|bed|pew|stool_no/.test(s.tag || '')) continue;
      if ((opts.floor || 0) === 1 && (s.y ?? 0) < 1) continue; if ((opts.floor || 0) === 0 && (s.y ?? 0) > 1) continue;
      const fx = s.x - x0w, fz = s.z - z0w; if (fx < 0 || fz < 0 || fx > w || fz > d) continue;
      const sp = furn((s.seatH ?? 0.45) > 0.6 ? 'stool' : 'chair', 0.5, 0.5, { col: info.chair || '#4a3426', dir: dirOf(Math.sin(s.rotY || 0), Math.cos(s.rotY || 0)) });
      items.push({ canvas: sp.P.toCanvas(), glow: null, w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, x: fx, z: fz + 0.25, kind: 'chair' });
    }
  }
  // ── walls: north inner face, rims, partitions ──
  const st = I.style; const In = ramp(st.inner), Rm = ramp(st.rim);
  if (data?.structure && spec.x != null) {
    // Use the same physical wall segments as movement, including all
    // door gaps. The rooms occupy only a part of the school/church plot.
    parts.length = 0;
    for (const c of data.structure) {
      if (c.h < 5) continue;
      parts.push({ r:[c.minX-spec.x+w/2,c.minZ-spec.z+d/2,c.maxX-spec.x+w/2,c.maxZ-spec.z+d/2], gaps:[] });
    }
  }
  if (info.backWall === false) { WP.rect(0, WALL_H - 6, Wpx, 4, '#8c6040'); for (let x = 2; x < Wpx; x += 8) WP.rect(x, WALL_H - 14, 3, 14, '#a07850'); WP.hline(0, WALL_H - 10, Wpx, '#6b4530'); } else {
  WP.rect(0, 0, Wpx, WALL_H, In[2]); WP.rect(0, WALL_H - 3, Wpx, 3, '#6b4530'); WP.hline(0, WALL_H - 3, Wpx, '#8c6040');
  if (st.dado) { WP.rect(0, WALL_H - 12, Wpx, 9, st.dado); WP.hline(0, WALL_H - 12, Wpx, ramp(st.dado)[3]); }
  for (let x = 0; x < Wpx; x += 2) if ((x * 7) % 13 === 0) WP.set(x, 6 + (x % 5), In[1]);
  WP.rect(0, 0, Wpx, RIM, Rm[2]); WP.hline(0, 0, Wpx, st.line); WP.hline(0, RIM, Wpx, st.line); }
  for (const it of wallItems) {
    const [x0, , x1] = TR(it.lx - it.wM / 2, -ld / 2, it.lx + it.wM / 2, -ld / 2); const px = Math.round(x0 * PPM), pw = Math.max(6, Math.round((x1 - x0) * PPM));
    if (f !== 's' && !(it.o.any)) continue; // décor only reads on a north wall; for other facings the back wall is not the north one
    if(it.kind==='window')windows.push({x:(px+pw*.5)/PPM,z:0,w:(pw-4)/PPM});
    else fittings.push({x:(px+pw*.5)/PPM,w:pw/PPM});
    const ph = Math.min(WALL_H - 9, it.o.h ? Math.round(it.o.h * K) : 14); wallDecor(WP, WG, it.kind, px, WALL_H - 5 - ph - (it.o.lift || 2), pw, ph, it.o);
  }
  if (f === 'n') { // the shopfront is the north wall: big windows + door gap
    for(let left=6;left<Wpx-10;left+=28){
      const span=Math.min(26,Wpx-6-left);
      windows.push({x:(left+span/2)/PPM,z:0,w:span/PPM});
    }
    for (let x = 6; x < Wpx - 6; x += 1) {
      WP.vline(x, RIM + 3, WALL_H - RIM - 7, (x % 28) < 2 ? Rm[1] : (x - 8) % 37 < 3 ? '#d6eef2' : '#8fbccb');
      WG.vline(x, RIM + 3, WALL_H - RIM - 7, '#ffd58a');
    }
  }
  const side = (x) => { WP.rect(x, WALL_H, RIM, Dpx, Rm[2]); WP.vline(x, WALL_H, Dpx, st.line); WP.vline(x + RIM - 1, WALL_H, Dpx, st.line); };
  side(0); side(Wpx - RIM); WP.rect(0, 0, RIM, WALL_H, Rm[1]); WP.rect(Wpx - RIM, 0, RIM, WALL_H, Rm[1]);
  const openings=[];
  for (const p of parts) {
    const [x0, z0, x1, z1] = p.r;
    const pw=Math.max(RIM,Math.round((x1-x0)*PPM)), ph=Math.max(RIM,Math.round((z1-z0)*PPM));
    const px=Math.round(((x0+x1)*PPM-pw)/2), py=WALL_H+Math.round(((z0+z1)*PPM-ph)/2);
    WP.rect(px, py, pw, ph, Rm[2]); WP.hline(px, py, pw, st.line); WP.hline(px, py + ph - 1, pw, st.line); WP.vline(px, py, ph, st.line); WP.vline(px + pw - 1, py, ph, st.line);
    if (pw > ph) { WP.rect(px, py + ph, pw, 5, In[1]); WP.hline(px, py + ph + 4, pw, '#6b4530'); } // a horizontal partition shows its south face
    for (const gap of p.gaps) openings.push({gap,px,py,pw,ph,frame:p.frame});
  }
  // Clear the full painted rim and its south face, including any overhang
  // from adjoining walls. A narrow physical partition is thinner than RIM.
  for (const {gap,px,py,pw,ph,frame} of openings) {
    const [left,top,right,bottom]=gap.map(m=>Math.round(m*PPM));
    if (pw>ph) {
      WP.rect(left,py,right-left,ph+5,0);
      if (!frame) continue;
      for (const x of [left-3,right]) {
        WP.rect(x,py,3,ph+5,'#6b4530');
        WP.rect(x+1,py+1,1,ph+3,'#ffe1a4');
      }
      FL.hline(left,py-WALL_H+ph-1,right-left,'#c68a4d');
    } else {
      WP.rect(px-1,WALL_H+top,pw+2,bottom-top,0);
      if (!frame) continue;
      for (const z of [top-3,bottom]) {
        WP.rect(px-1,WALL_H+z,pw+2,3,'#6b4530');
        WP.hline(px,WALL_H+z+1,pw,'#ffe1a4');
      }
      FL.vline(px+1,top,bottom-top,'#c68a4d');
    }
  }
  for (const r of info.solid || []) { const [x0, z0, x1, z1] = TR(...r); const px = Math.round(x0 * PPM), py = WALL_H + Math.round(z0 * PPM); const S = ramp('#4f5a6e'); WP.frect(px, py, Math.round((x1 - x0) * PPM), Math.round((z1 - z0) * PPM), (x, y) => ((y - py) % 4 === 3 ? S[1] : (x + ((y - py) >> 2) * 3) % 7 === 0 ? S[1] : S[2])); }
  // ── the cut south wall: low rim, door gap, shop windows ──
  let door = info.door || null;
  if (!door) { const e = spec.entrance && spec.x != null ? [spec.entrance.x - (spec.x - w / 2), spec.entrance.z - (spec.z - d / 2)] : T(0, ld / 2); door = { x: Math.min(w, Math.max(0, e[0])), z: Math.min(d, Math.max(0, e[1])) }; }
  roomDetails(spec, opts.floor || 0, FL, WP, WG, door, f, WALL_H, wallItems, info.backWall !== false, items);
  if (info.stairs) paintStairs(FL,I,opts.floor===1);
  hospitalSigns(spec.type,FL,WP,WG,WALL_H);
  FR.rect(0, 14 - 9, Wpx, 9, Rm[1]); FR.rect(0, 14 - 9 - RIM, Wpx, RIM, Rm[2]); FR.hline(0, 14 - 9 - RIM, Wpx, st.line); FR.hline(0, 13, Wpx, st.line);
  if (f === 's' && info.shop !== false) for (let x = RIM + 6; x < Wpx - RIM - 6; x++) if ((x % 30) > 2) { FR.vline(x, 14 - 9 - RIM + 1, 2, '#d6eef2'); FR.vline(x, 14 - 9 - RIM + 3, 1, '#8fbccb'); }
  const gx=Math.round((door.x-doorW/2)*PPM), gw=Math.round(doorW*PPM);
  if (door.z > d - 0.6 && !info.closedFront) {
    FR.rect(gx,0,gw,14,0);
    for (const x of [gx-2,gx+gw]) FR.rect(x,1,2,13,'#74452d');
  } else if (door.z<.6 && f==='n') {
    WP.rect(gx,0,gw,WALL_H,0); WG.rect(gx,0,gw,WALL_H,0);
    for (const x of [gx-2,gx+gw]) WP.rect(x,0,2,WALL_H,'#74452d');
  } else if (door.x < 0.6 || door.x > w - 0.6) {
    const gz = WALL_H + Math.round((door.z - doorW / 2) * PPM), x = door.x < 0.6 ? 0 : Wpx - RIM;
    WP.rect(x,gz,RIM,gw,0);
    for(const z of [gz-2,gz+gw]) WP.rect(x,z,RIM,2,'#74452d');
  }
  for (const g of info.gaps || []) { // more door gaps in the outer walls (local rects): the town hall's back door
    const [x0, z0, x1, z1] = TR(...g);
    if (z1 > d - 0.6) FR.rect(Math.round(x0 * PPM), 0, Math.round((x1 - x0) * PPM), 14, 0);
    else if (z0 < 0.6) {
      const x = Math.round(x0 * PPM), width = Math.round((x1 - x0) * PPM);
      WP.rect(x, 0, width, WALL_H, 0); WG.rect(x, 0, width, WALL_H, 0);
      for (const a of [x - RIM, x + width]) WP.rect(a, 0, RIM, WALL_H, Rm[1]);
    } else if (x0 < 0.6 || x1 > w - 0.6) WP.rect(x0 < 0.6 ? 0 : Wpx - RIM, WALL_H + Math.round(z0 * PPM), RIM, Math.round((z1 - z0) * PPM), 0);
  }
  FR.rect(0, 0, RIM, 14, Rm[2]); FR.rect(Wpx - RIM, 0, RIM, 14, Rm[2]);
  if (data?.structure && spec.x != null) civicGrounds(spec, data, WP, WG, FR, WALL_H);
  const res = {
    lightPlan:{windows,parts,fittings},
    floor: { canvas: FL.toCanvas(), w: Wpx, h: Dpx },
    // info.open: an arcade with no walls to cut, only its columns (no place uses it since the town hall got walls)
    walls: info.open ? { canvas: new Pix(Wpx, Dpx + WALL_H).toCanvas(), glow: null, w: Wpx, h: Dpx + WALL_H, oy: WALL_H } : { canvas: WP.toCanvas(), glow: WG.any() ? WG.toCanvas() : null, w: Wpx, h: Dpx + WALL_H, oy: WALL_H },
    front: { canvas: info.open ? new Pix(Wpx, 14).toCanvas() : FR.toCanvas(), w: Wpx, h: 14, ay: 14 },
    furniture: items.sort((a, b) => a.z - b.z), door, unmatched,
  };
  // The atlas owns the packed sprites. Retain only recent source canvases.
  if (CACHE.size >= 4) CACHE.delete(CACHE.keys().next().value);
  CACHE.set(key, res); return res;
}
