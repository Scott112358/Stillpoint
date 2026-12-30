import { undergrowth } from './art/woodland.js';
import { refreshLandmarkSigns } from './art/landmarks-town.js';
import { villageName } from '../core/village-name.js';
// Static world binding: building footprints (named places + the world's building colliders), landmark
// art (art/landmarks-town.js), trees (wind sway), lamps, benches, beacons and street props, each as a
// persistent sprite. Buildings and landmarks stream by 128 m chunk; the cutaway lives in cutaway.js.
import { hashStr } from './art/palette.js';
import { benchFacing } from '../core/bench.js';
import { makeCutaway } from './cutaway.js';
import { outsideRooms } from './room-shapes.js';
import { updateMask } from './fx/room-mask.js';
import { updateSites, updateAlterations } from './housing-sites.js';
import { makeRooms } from './rooms.js';
import { makeLazy } from './lazy.js';
import { elev } from './ground.js';
import { fitHeight } from './art/buildings-fit.js';

const TYPE_KIND = { home: 'home', cafe: 'cafe', shop: 'shop', pub: 'pub', bank: 'bank', office: 'office', civic: 'civic', police: 'police', hospital: 'hospital', station: 'station', school: 'school', church: 'church', fire: 'fire' };
const BLOCK_KIND = { residential: 'house', highstreet: 'shop', pubrow: 'shop', commercial: 'shop', waterfront: 'shop', pier: 'shop', marina: 'shop', downtown: 'office', industrial: 'industrial', station: 'civic', hospital: 'civic', library: 'civic', police: 'civic', civic: 'civic', park: 'civic' };

// Every building as a plain descriptor (also handed to building painters):
// { id, placeId, name, kind, minX, maxX, minZ, maxZ, w, d, h, block:[i,j]|null, blockType, side, enterable, residences:[ids] }
export function collectBuildings(ctx) {
  const L = ctx.layout, W = ctx.world?.W, out = [];
  const named = [...L.PLACES, ...(W?.farmShop?[W.farmShop]:[]), ...(W?.westRooms||[]), ...(W?.extraPlaces || []),...(W?.hospitalWings||[]), ...(W?.stationRooms||[])];
  const blockAt = (x, z) => { for (let j = 0; j < L.NZ; j++) for (let i = 0; i < L.NX; i++) { const b = L.blockRect(i, j); if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return [i, j]; } return null; };
  for (const p of named) {
    const b = { id: p.id, placeId: p.id, name: p.name, kind: TYPE_KIND[p.type] || 'shop', minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2, h: p.h || 9, side: p.side || 'S', enterable: !!(W?.interiors?.[p.id] || p.enterable), block: p.block || blockAt(p.x, p.z) };
    if (W?.interiors?.[p.id]?.door) b.door = { x: W.interiors[p.id].door.x, z: W.interiors[p.id].door.z }; // the walkable door (world.doorOf), not layout's entrance
    if(p===W?.farmShop||p.west)b.spec={...p,facing:'s',seed:hashStr(p.id)};
    if(W?.interiors?.[p.id]?.railway){
      b.annex=p.id;
      b.spec={...p,type:'office',facing:'s',seed:hashStr(p.id),style:{wall:'brick'}};
    }
    if(W?.interiors?.[p.id]?.internal){
      b.annex=p.id;
      b.spec={...p,type:'office',facing:'s',seed:hashStr(p.id),style:{wall:'render'}};
    }
    out.push(b);
  }
  const inNamed = (x, z) => named.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.6 && Math.abs(z - p.z) < p.d / 2 + 0.6);
  const cand = [];
  for (const c of W?.colliders || []) {
    if (c.walkable || c.water || c.edge || c.furn != null || c.country) continue; // West Lane paints its own solids
    const w = c.maxX - c.minX, d = c.maxZ - c.minZ, h = c.h ?? 0;
    if (h < 2.2 || w < 1.6 || d < 1.6 || w * d < 6 || w > 400 || d > 400) continue;
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2;
    if (cx < L.BOUNDS.x0 || cx > L.BOUNDS.x1 || cz < L.BOUNDS.z0 || cz > L.BOUNDS.z1) continue;
    if (inNamed(cx, cz)) continue;
    cand.push(c);
  }
  cand.sort((a, b) => (b.maxX - b.minX) * (b.maxZ - b.minZ) - (a.maxX - a.minX) * (a.maxZ - a.minZ));
  const kept = [];
  for (const c of cand) {
    if (kept.some((k) => c.minX >= k.minX - 0.3 && c.maxX <= k.maxX + 0.3 && c.minZ >= k.minZ - 0.3 && c.maxZ <= k.maxZ + 0.3)) continue; // inside a bigger one
    kept.push(c);
  }
  for (const c of kept) {
    const cx = (c.minX + c.maxX) / 2, cz = (c.minZ + c.maxZ) / 2, blk = blockAt(cx, cz), bt = blk ? L.blockType(blk[0], blk[1]) : null;
    let kind = BLOCK_KIND[bt] || 'civic';
    if (kind === 'shop' && c.h > 13) kind = 'office';
    if (c.maxX - c.minX < 7 && c.maxZ - c.minZ < 3.5 && c.h < 6) kind = 'industrial'; // containers, kiosks
    const res = L.RESIDENCES.filter((r) => r.entrance.x > c.minX - 0.5 && r.entrance.x < c.maxX + 0.5 && Math.abs(r.z - cz) < (c.maxZ - c.minZ) / 2 + 2).map((r) => r.id);
    out.push({ id: `b${out.length}`, placeId: null, name: null, kind, minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ, h: c.h, block: blk, blockType: bt, side: null, enterable: false, residences: res });
  }
  for (const {id,kind,address:p} of W?.housingSites || []) {
    if (kind !== 'cottage') continue;
    out.push({ id:p.id, site:id, name:p.name, kind:'house', minX:p.x-p.w/2, maxX:p.x+p.w/2,
      minZ:p.z-p.d/2, maxZ:p.z+p.d/2, h:p.h, block:null, side:'S', enterable:false, residences:[p.id] });
  }
  for (const b of out) { b.w = b.maxX - b.minX; b.d = b.maxZ - b.minZ; b.blockType = b.blockType ?? (b.block ? L.blockType(b.block[0], b.block[1]) : null); b.vh = fitHeight(b.h, b.d); } // vh: drawn height (footprint fit) for box shadows
  // The civic memorial has its own artwork. Suppress the automatic shed
  // inferred from its pedestal after assigning all stable building ids.
  const civic=L.buildRect(2,1);
  return out.filter(b=>b.placeId||b.minX!==civic.x1-18||b.minZ!==civic.z0+7||b.w!==4||b.d!==4);
}

// Landmark art replaces the collider-derived buildings it covers (terminal, hangars, kiosks, huts...).
export function landmarkFootprint(it) {
  if (!it.roofRect) return null;
  const w = it.foot?.w ?? it.roofRect.w / 16, d = it.foot?.d ?? it.roofRect.h / 16; // roofRect is foreshortened now: foot is the plan
  return { minX: it.wx - w / 2, maxX: it.wx + w / 2, minZ: it.wz - d, maxZ: it.wz, w, d };
}
export function dropCovered(buildings, landmarks) {
  const feet = landmarks.map(landmarkFootprint).filter(Boolean);
  return buildings.filter((b) => {
    if (b.placeId) return true;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    return !feet.some((f) => cx > f.minX - 1 && cx < f.maxX + 1 && cz > f.minZ - 1 && cz < f.maxZ + 1);
  });
}
function landmarkDesc(it, i) {
  const f = landmarkFootprint(it);
  if (f) { const h = Math.max(2, (it.ay - (it.elev || 0) * 12 - it.roofRect.y - it.roofRect.h) / 12); return { id: `lm${i}_${it.id}`, landmark: it, noInterior: it.id==='shelter', kind: 'landmark', ...f, h, x: it.wx, z: it.wz }; }
  const minX = it.wx - it.ax / 16, minZ = it.wz - it.ay / 16;
  return { id: `lm${i}_${it.id}`, landmark: it, kind: 'landmark', noCut: true, layer: it.layer, minX, maxX: minX + it.w / 16, minZ, maxZ: minZ + it.h / 16, w: it.w / 16, d: it.h / 16, h: 0, x: it.wx, z: it.wz };
}
// over: metres the opaque sprite reaches north of the footprint (≈0 for fitted buildings; towers, spires)
const metaOf = (o, b) => ({ ax: o.ax, ay: o.ay, w: o.w, h: o.h, facadeY: o.facadeY ?? o.ay, chimneys: o.chimneys || [], anims: o.anims || [], clocks: o.clocks?.length ? o.clocks : o.clock ? [o.clock] : [], beacon: o.beacon || null,
  curtains: o.curtains || [], doors: o.doors || [], style: o.style || null, // drawn doors + canopy colours for entrances.js
  joins: o.joins,
  glazing: o.glazing, // keep each painted aperture for daylight and street spill
  over: o.topY != null && b ? Math.max(0, (o.ay - Math.round((o.elev || 0) * 12) - o.topY) / 16 - (b.maxZ - b.minZ)) : (b?.h ?? 0) * 0.75, reach: o.reach || null });

// Buildings stream in 128 m chunks: a chunk's art is painted and packed (into its own atlas pages) when it
// nears the view and evicted (pages reused) when it is far and the page budget is exceeded.
const CH = 128, FAR = 40, LEAD = 3; // worker prefetch: the load ring (view + 40 m) swept LEAD s ahead, so whatever lands is soon streamed in
import { paintBottlePlant } from './art/botany.js';
import { season, treeSkin } from './village-life.js';

export function makeStatics(ctx, S, buildings, skin, landmarks = []) {
  const W = ctx.world?.W;
  const tm = {}, t0 = performance.now(); const recs = [], chunks = new Map(), cut = makeCutaway(ctx, S, skin);
  const descs = [...buildings, ...landmarks.map(landmarkDesc)];
  for (const b of descs) {
    const x = b.landmark ? b.x : (b.minX + b.maxX) / 2, z = b.landmark ? b.z : b.maxZ, key = `c${Math.floor(x / CH)},${Math.floor((b.minZ + b.maxZ) / 2 / CH)}`;
    let c = chunks.get(key); if (!c) { c = { key, recs: [], resident: false, used: 0, minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 }; chunks.set(key, c); }
    const r = { b, x, z, alpha: 1, mode: 'full', h: null, rim: null, meta: null, chunk: c, seed: hashStr(b.id + ':' + b.kind) };
    c.recs.push(r); recs.push(r);
    // the chunk's screen footprint in ground metres (roofs project north by h·VSCALE)
    c.minX = Math.min(c.minX, b.minX); c.maxX = Math.max(c.maxX, b.maxX); c.minZ = Math.min(c.minZ, b.minZ - b.h * 0.75 - 1); c.maxZ = Math.max(c.maxZ, b.maxZ + 1);
  }
  // Stream by estimated footprint. Sparse chunks get shallow pages, dense
  // streets still batch together. The allocator expands for exceptional art.
  const limits = S.atlas.chunkHeights;
  for (const c of chunks.values()) {
    const area = c.recs.reduce((sum, { b }) => sum + b.w * b.d, 0);
    // Main-thread painting fills the view a few façades at a time. Let
    // that page grow as we travel, instead of committing a whole district.
    limits.set(c.key, area < 900 ? 256 : !skin.pool || area < 2400 ? 1024 : area < 4400 ? 1280 : 2048);
  }
  const streamBytes = (ctx.compactGraphics || ctx.quality === 'low' ? 48 : ctx.quality === 'med' ? 80 : 128) * 1048576;
  ctx.rooms = makeRooms(ctx, recs);
  let loads = 0, evicts = 0;
  function loadRec(r, c) {
    r.loaded = true; c.nLoaded = (c.nLoaded || 0) + 1;
    try {
      const key='bld:'+r.b.id+(r.b.split?':split':'');
      r.split=!!r.b.split;
      const a = S.asset(key, () => { const o = skin.building(r.b); r.meta = metaOf(o, r.b); return o; }, c.key);
      if(r.b.split!=null){
        r.variants??=new Map();
        if(r.variants.has(key))r.meta=r.variants.get(key);
        else r.variants.set(key,r.meta);
      }
      const L = r.b.layer;
      r.h = S.add(a, { x: r.x, z: r.z, y: 0, bias: L === 'over' ? 0.05 : 0.002, alpha: r.alpha, ground: L === 'ground' });
    } catch (e) { console.warn('[pixel] building', r.b.id, e); }
  }
  const done = (c) => { c.resident = true; loads++; };
  // perf: a chunk near the view streams in one building at a time as its worker paint (paintpool.js) lands,
  // within a small per-frame budget, instead of painting a whole 128 m chunk (up to ~450 ms) in one frame
  function loadSome(c, t0, budgetMs) {
    let n = 0;
    for (const r of c.recs) {
      if (r.loaded) continue;
      if (!skin.prefetchBuilding(r.b, 0)) continue; // not painted yet: queued (urgent); later frames take it
      loadRec(r, c); n++; ctx.perf?.count('bldAsync');
      if (performance.now() - t0 > budgetMs) break;
    }
    if (c.nLoaded === c.recs.length) done(c);
    if (n) skin.afterChunk?.();
    return n;
  }
  // perf: a chunk entering the view with a worker: paint now only the buildings that are on screen (what you
  // see is identical: nothing visible is ever missing), the rest of its 128 m stream in as their worker paints
  // land. Painting a whole dense chunk at once cost up to ~590 ms (66 buildings) when the worker was behind.
  function loadVisible(c, vis, t0, inline=false) {
    let n = 0, a = 0;
    for (const r of c.recs) {
      if (r.loaded) continue; const b = r.b;
      const on = b.maxX > vis.x0 && b.minX < vis.x1 && b.maxZ + 1 > vis.z0 && b.minZ - b.h * 0.75 - 1 < vis.z1;
      if (on) { loadRec(r, c); n++; }
      else if (performance.now() - t0 < 2.5 && (inline
        ? b.maxX>vis.x0-8 && b.minX<vis.x1+8 && b.maxZ>vis.z0-8 && b.minZ-b.h*.75<vis.z1+8
        : skin.prefetchBuilding(r.b, 0))) { loadRec(r, c); a++; ctx.perf?.count('bldAsync'); }
    }
    if (c.nLoaded === c.recs.length) done(c);
    if (n || a) skin.afterChunk?.(); if (n) ctx.perf?.count('bldSync', n);
  }
  function evict(c) { for (const r of c.recs) { r.alterationArt?.remove(); r.alterationArt=null; r.siteArt?.remove(); r.siteArt=null; r.h?.remove(); r.h = null; r.loaded = false; cut.drop(r); } c.nLoaded = 0; S.evict(c.key); c.resident = false; evicts++; }
  // A new name can arrive after prewarming, or when loading a different
  // village. Drop both queued paint and atlas pages before the next stream.
  let paintedName=villageName();
  function refreshSigns(){
    if(paintedName===villageName())return;
    skin.pool?.forget(key=>key.startsWith('bld:')||key.startsWith('plane:'));
    skin.afterChunk?.();
    S.evict('planes');
    refreshLandmarkSigns(ctx.world||{},landmarks);
    for(const c of chunks.values())if(c.resident||c.nLoaded)evict(c);
    paintedName=villageName();
  }
  ctx.bus?.on('game:start',refreshSigns);
  ctx.bus?.on('game:loaded',refreshSigns);
  const wanted = new Set();
  let frame = 0; const vel = { x: 0, z: 0, px: 0, pz: 0, t: 0 };
  function stream(view) {
    frame++;
    const hw = view.W / (2 * view.zoom * 16), hh = view.H / (2 * view.zoom * 16), cx = view.cam.x, cz = view.cam.z;
    const vis = { x0: cx - hw - 2, x1: cx + hw + 2, z0: cz - hh - 2, z1: cz + hh + 2 };
    const pre = { x0: vis.x0 - 40, x1: vis.x1 + 40, z0: vis.z0 - 40, z1: vis.z1 + 40 };
    const over = (c, R) => c.maxX > R.x0 && c.minX < R.x1 && c.maxZ > R.z0 && c.minZ < R.z1;
    const t0 = performance.now(), pool = skin.pool;
    // worker prefetch (perf): buildings within FAR m of where the view will be in LEAD s (camera velocity) are
    // painted in the background, nearest first, so they stream in before they are on screen
    const now = performance.now(), dts = Math.min(0.5, (now - (vel.t || now)) / 1000); vel.t = now;
    if (dts > 0) { const k = Math.min(1, dts * 3); vel.x += ((cx - vel.px) / dts - vel.x) * k; vel.z += ((cz - vel.pz) / dts - vel.z) * k; }
    vel.px = cx; vel.pz = cz;
    if (pool && frame % 12 === 0) {
      wanted.clear();
      const lx = Math.max(-120, Math.min(120, vel.x * LEAD)), lz = Math.max(-120, Math.min(120, vel.z * LEAD));
      const ahead = { x0: Math.min(vis.x0, vis.x0 + lx), x1: Math.max(vis.x1, vis.x1 + lx), z0: Math.min(vis.z0, vis.z0 + lz), z1: Math.max(vis.z1, vis.z1 + lz) }; // the view swept to where it is heading
      for (const c of chunks.values()) {
        if (c.resident) continue;
        const d = Math.max(0, c.minX - ahead.x1, ahead.x0 - c.maxX, c.minZ - ahead.z1, ahead.z0 - c.maxZ);
        if (d > FAR) continue;
        for (const r of c.recs) if (!r.loaded) {
          const b = r.b, e = Math.max(0, b.minX - ahead.x1, ahead.x0 - b.maxX, b.minZ - ahead.z1, ahead.z0 - b.maxZ);
          if (e <= FAR || over(c, pre)) wanted.add(`bld:${b.id}`);
          if (e <= FAR) skin.prefetchBuilding(b, e);
        }
      }
      pool.forget((key) => key.startsWith('bld:') && !wanted.has(key));
    }
    for (const c of chunks.values()) {
      if (over(c, pre)) c.used = frame;
      if (c.resident) continue;
      // Never budget the visible set, including on a jump or zoom out.
      if (over(c, vis)) loadVisible(c, vis, t0, !pool);
      else if (over(c, pre) && performance.now() - t0 < 2.5) {
        if(pool) loadSome(c,t0,2.5);
        else loadVisible(c,vis,t0,true);
      }
    }
    const live = () => S.atlas.pages.reduce((n, p) => n + (limits.has(p.owner) ? p.bytes : 0), 0);
    if (live() > streamBytes) {
      const old = [...chunks.values()].filter((c) => (c.resident || c.nLoaded) && c.used < frame).sort((a, b) => a.used - b.used);
      for (const c of old) { if (live() <= streamBytes) break; evict(c); }
    }
  }
  // trees (sway frames ping-pong 1,2,1,0 with the wind; still in the pause)
  const trees = [], lazy = makeLazy(), gardens = [];
  for (const p of W?.gardens || []) lazy.put(p.x, p.z, () => {
    // Tiny local herbs leave the verge and its sight lines open.
    if(p.bank){
      const art=S.asset('grove:herbs'+p.seed,()=>undergrowth(p.seed));
      S.add(art,{x:p.x,z:p.z,y:0});
      return;
    }
    const a = S.asset('garden:' + p.kind + ':' + p.seed, () => paintBottlePlant(p.kind, p.seed));
    // Keep the giant houseplants, but reveal the shelter and kerb behind
    // their leaves when walking up to the stop or riding into it.
    const stop=p.kind==='canopy' && ctx.layout.BUS_STOPS?.find(s=>
      Math.abs(s.x-p.x)<14 && p.z>s.z && p.z-s.z<24);
    gardens.push({p, stop, h:S.add(a, { x: p.x, z: p.z, y: 0 }), alpha:1});
  });
  for (const t of W?.trees || []) lazy.put(t.x, t.z, () => {
    const s = Math.round((t.s || 1) * 4) / 4, kind = t.kind ?? 0, seed = (Math.round(t.x * 7 + t.z * 13) & 3) + 1;
    const tree = { x: t.x, z: t.z, s, seed, kind, planter: !!t.planter, ph: (seed * 0.37 + t.x * 0.013) % 1, f: 1 };
    if (t.planter) { const pb = S.asset('planter_box', () => skin.prop('planter_box')); S.add(pb, { x: t.x, z: t.z, y: 0 }); }
    if (treeSkin(S, skin, tree, season(ctx.time?.day))) trees.push(tree);
  });
  const SWAY = [1, 2, 1, 0];
  let swayT = 0;
  function sway(view, open, simStep) {
    const wind = ctx.world?.weatherState?.wind ?? 0.3;
    swayT += simStep * (0.6 + wind * 2.2);
    const hw = view.W / (2 * view.zoom * 16) + 6, hh = view.H / (2 * view.zoom * 16) + 6, cx = view.cam.x, cz = view.cam.z;
    const quarter = season(ctx.time?.day);
    let budget = 4;
    for (const t of trees) {
      if (Math.abs(t.x - cx) > hw || t.z < cz - hh || t.z > cz + hh + 20) continue;
      if (!t.evergreen && t.quarter !== quarter && budget-- > 0) treeSkin(S, skin, t, quarter);
      const {ax,ay,w,h}=t.h.asset;
      const shade = open.some(b=>t.x+(w-ax)/16>b.minX && t.x-ax/16<b.maxX && t.z+(h-ay)/16>b.minZ && t.z-ay/16<b.maxZ);
      if (!!t.shade!==shade) { t.shade=shade; t.h.set({alpha:shade?0:1}); }
      const f = wind < 0.12 ? 1 : SWAY[Math.floor(swayT + t.ph * 4) & 3];
      if (f !== t.f) { t.f = f; t.h.set({ frame: f }); }
    }
  }
  tm.recs = Math.round(performance.now() - t0);
  // lamps, benches, beacons, bollards
  const props = [];
  // (all placed lazily, per 64 m cell, as the view nears them)
  for (const l of W?.lamps || []) if ((l.r ?? 8) >= 6) lazy.put(l.x, l.z, () => {
    const {style='heritage',rot=0} = l;
    const a = S.asset(`lamp:${style}:${rot}`, () => skin.prop('lamp', { style, rot, h: Math.round(l.h || 5) }));
    props.push(S.add(a, { x: l.baseX ?? l.x, z: l.baseZ ?? l.z, y: elev(l.y ?? 0) }));
  });
  for (const b of W?.benchSeats || []) lazy.put(b.x, b.z, () => {
    if (b.shelter) return; // The bus shelter includes its own seat.
    const rot = benchFacing(b);
    const a = S.asset(`bench:${rot.toFixed(2)}`, () => skin.prop('bench', { rot, radial:b.radial }));
    // Keep the backrest behind both occupants, including the far seat in side view.
    props.push(S.add(a, { x: b.x, z: b.z, y: elev(b.y ?? 0), bias: Math.abs(Math.sin(rot)) > .5 ? -.72 : -.12 }));
  });
  const beacons = [];
  for (const b of W?.beacons || []) lazy.put(b.x, b.z, () => { const a = S.asset('belisha', () => skin.prop('belisha')); beacons.push(S.add(a, { x: b.x, z: b.z, y: 0 })); });
  for (const b of W?.bollards || []) lazy.put(b.x, b.z, () => { const a = S.asset('bollard', () => skin.prop('bollard')); props.push(S.add(a, { x: b.x, z: b.z, y: 0 })); });
  // outdoor furniture records (world/furniture.js): picnic sets outside the pub and chippy, café tables and chairs.
  // Indoor records are drawn by the interiors (cutaway.js); records with px.prop by their street prop.
  for (const f of ctx.furniture?.list || []) {
    if ((f.place && !outsideRooms(W?.interiors?.[f.place],f)) || f.px?.prop) continue;
    lazy.put(f.x, f.z, () => { const it = skin.furniture?.(f); if (!it) return; const a = S.asset(`furn:${f.id}`, () => it); props.push(S.add(a, { x: f.minX + it.x, z: f.minZ + it.z, y: 0, bias: /chair|stool|bench/.test(f.kind) ? -Math.max(0.45, (it.dz || 0) + 0.05) : 0 })); });
  }
  tm.lamps = Math.round(performance.now() - t0);
  // small solid props, recognised by their collider footprint (post boxes, phone boxes, bins)
  for (const c of W?.colliders || []) {
    if (c.country) continue;
    const w = c.maxX - c.minX, d = c.maxZ - c.minZ, x = (c.minX + c.maxX) / 2;
    const kind = Math.abs(w - 0.64) < 0.02 && Math.abs(c.h - 1.7) < 0.05 ? 'post_box' : Math.abs(w - 1.1) < 0.02 && Math.abs(c.h - 2.8) < 0.05 ? 'phone_box' : Math.abs(w - 0.6) < 0.02 && Math.abs(c.h - 1) < 0.05 && Math.abs(d - 0.6) < 0.02 ? 'bin' : null;
    if (!kind) continue;
    lazy.put(x, c.maxZ, () => { const a = S.asset(kind, () => skin.prop(kind)); props.push(S.add(a, { x, z: (c.minZ + c.maxZ) / 2, y: 0 })); });
  }

  tm.props = Math.round(performance.now() - t0);
  let blinkT = 0, blink = 0;
  function update(dt, view, simStep=ctx.time?.simDt??dt) {
    const pf = ctx.perf?.on ? ctx.perf : null; let t = pf ? performance.now() : 0; // perf: st.* sub-steps
    if (view) { lazy.update(view); if (pf) t = pf.lap('st.lazy', t); stream(view); if (pf) t = pf.lap('st.stream', t); }
    blinkT += simStep; // Belisha beacons blink ~1 Hz (and hold still in the pause)
    if (blinkT > 0.55) { blink ^= Math.floor(blinkT/.55)&1; blinkT%=.55; for (const h of beacons) h.set({ frame: blink }); }
    updateSites(ctx.rooms.sites, S, cut);
    updateAlterations(ctx.rooms.alterations,S,r=>{
      cut.drop(r);
      r.h.remove();
      r.chunk.nLoaded--;
      loadRec(r,r.chunk);
    });
    cut.update(dt, recs, view); if (pf) pf.lap('st.cut', t);
    // X-ray and adjoining wards can expose several rooms at once.
    const open=cut.openRooms;
    if(view&&S.rooms)updateMask(S.rooms,open,view);
    if(view)sway(view,open,simStep);
    const target=ctx.observer?.target?.position||ctx.player?.position;
    for (const g of gardens) {
      const {x,z}=g.p, {ax,ay}=g.h.asset;
      const covered = open.some(b=>x+ax/16>b.minX && x-ax/16<b.maxX && z>b.minZ && z-ay/16<b.maxZ);
      const nearStop=g.stop && target && target.z<z-3 && (target.x-g.stop.x)**2+(target.z-g.stop.z)**2<16*16;
      const alpha = covered || nearStop ? Math.max(0,g.alpha-dt*7) : Math.min(1,g.alpha+dt*7);
      if (alpha !== g.alpha) { g.h.set({alpha}); g.alpha=alpha; }
    }
  }
  return {
    recs, chunks, props, beacons, trees, update, cut, initTimes: tm,
    get nTrees() { return W?.trees?.length || 0; },
    get xray() { return cut.xray; }, set xray(v) { cut.xray = v; },
    stats: () => ({ chunks: chunks.size, resident: [...chunks.values()].filter((c) => c.resident).length, loads, evicts, ...cut.stats() }),
    at(x, z) { return recs.find((r) => x > r.b.minX && x < r.b.maxX && z > r.b.minZ && z < r.b.maxZ)?.b || null; },
  };
}
