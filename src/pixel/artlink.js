// Art link: adapts the painters in src/pixel/art/ (people, vehicles, animals, trees, props, buildings, tiles)
// to the engine's sprite API, with the phase-1 placeholders as a per-call fallback (and ?art=0 to force them).
// A "skin" returns { asset, frame, flip } choices so actors/statics never care whose art it is.
import { paintPerson as phPerson, paintVehicle as phVehicle, paintAnimal as phAnimal, paintTree as phTree, paintProp as phProp, paintBuilding as phBuilding, paintRim, paintRing } from './placeholder.js';
import { pickFrame } from './atlas.js';
import { paintPerson, paintPlayer } from './art/people.js';
import { paintVehicle, paintVehicleHeading, vehicleDirs } from './art/vehicles.js';
import { paintAnimal, animalDir } from './art/animals.js';
import { treeFor } from './art/nature.js';
import { PROP_PAINTERS } from './art/props.js';
import { westExterior } from './art/west-rooms.js';
import { paintBuilding, specFromPlace, clearBuildingCache } from './art/buildings.js';
import { townSpecs } from './art/buildings-town.js';
import { paintInterior } from './art/interiors.js';
import { furnitureItems } from './art/interiors-furn.js';
import { paintLandmarks } from './art/landmarks-town.js';
import { paintHedges } from './art/nature-small.js';
import { paintTiles } from './art/tiles.js';
import { fromTerrain } from './tilesheet.js';
import { hashStr } from './art/palette.js';
import { makePaintPool } from './paintpool.js';

export const DIR4 = (yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw); return Math.abs(c) >= Math.abs(s) ? (c > 0 ? 'down' : 'up') : s > 0 ? 'right' : 'left'; };
const DIRV = (yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw); return Math.abs(s) > Math.abs(c) * 0.9 ? (s > 0 ? 'e' : 'w') : c > 0 ? 's' : 'n'; };
const angleOf = (yaw) => Math.atan2(Math.sin(yaw), -Math.cos(yaw)); // painters: 0 = north, clockwise
const VH = { bus: 4.2, van: 2.5, ambulance: 2.6, fire: 3, train: 3.6, plane: 4, boat: 1.2 };
const hexOf = (n) => (typeof n === 'string' ? n : '#' + ((n ?? 0x888888) & 0xffffff).toString(16).padStart(6, '0'));
const PLAYER_LOOK = { skin: '#e4b48f', coat: '#b3322a', legs: '#2b2f3a', hairColor: '#3a2a1f', shoes: '#1d1d1f' };

// keep only the frames some anims use (people sheets have many columns we do not draw); fold fps into anims
function subset(sheet, names) {
  const keep = new Map(), frames = [], anims = {};
  for (const n of names) {
    const an = sheet.anims?.[n]; if (!an) continue;
    const out = {};
    for (const d in an) { if (!Array.isArray(an[d])) continue; out[d] = an[d].map((i) => { if (!keep.has(i)) { keep.set(i, frames.length); frames.push(sheet.frames[i]); } return keep.get(i); }); }
    out.fps = (typeof sheet.fps === 'object' ? sheet.fps?.[n] : sheet.fps) || 8;
    anims[n] = out;
  }
  return { ...sheet, frames, anims };
}

export function makeSkin(ctx, S) {
  const useArt = ctx.qp('art', '1') !== '0';
  const fails = new Map();
  const tryArt = (what, fn, fb) => {
    if (!useArt || (fails.get(what) || 0) > 40) return fb(); // a painter that keeps throwing is retired; one-off failures fall back per call
    try { const r = fn(); if (r && r.canvas) return r; } catch (e) { fails.set(what, (fails.get(what) || 0) + 1); if (fails.get(what) === 1) console.warn(`[pixel] art painter ${what} failed (placeholder used for that sprite): ${e.message}`); }
    return fb();
  };
  const warned = new Set(), warnOnce = (k, e) => { if (!warned.has(k)) { warned.add(k); console.warn(`[pixel] art ${k} failed: ${e.message}`); } };
  const isArt = (a) => !!a?.meta?.art;
  const mark = (o, art) => (o ? { ...o, meta: { ...(o.meta || {}), art } } : o);

  // perf: painters run ahead of need in a worker (paintpool.js); every sync path below takes a worker result
  // first and otherwise paints on the spot exactly as before. prefetch*() queue paints (pri = metres from the view).
  const pool = useArt ? makePaintPool(ctx) : null;
  const PERSON_ANIMS = (full) => (full ? ['idle', 'walk', 'run', 'sit', 'carry', 'talk', 'lie', 'wave', 'shelter'] : ['idle', 'walk', 'sit']);
  const aniOpts = (tint, size) => (tint != null || size ? { color: tint ?? undefined, size: size || 1 } : {});
  const aniOut = (s) => ({ ...s, anims: null, meta: { art: true, anims: s.anims, fps: s.fps } });
  const headFail = new Set(); // vehicle kinds whose heading painter failed: they use the sheet path (and its placeholder)
  const headingIndex = (yaw, dirs) => { const TAU = Math.PI * 2, an = ((angleOf(yaw) % TAU) + TAU) % TAU; return Math.round((an / TAU) * dirs) % dirs; }; // = vehicleFrame's index
  const vehOut = (s) => ({ ...s, meta: { art: true, dirs: s.dirs || 16, phases: s.phases || 1 } });
  const skin = {
    useArt, pool,
    // ── people ──
    // lite crowd sheet (idle/walk/sit) by default; `full` adds run/talk/lie/carry (painted on first need)
    person(key, look, full = false, umbrella = false) {
      return S.asset(key, () => tryArt('person', () => mark(subset(pool?.take(key, true) || paintPerson(look || {}, { lite: !full, umbrella }), PERSON_ANIMS(full)), true), () => phPerson(look || PLAYER_LOOK)));
    },
    prefetchPerson(key, look, full, pri) {
      if (!pool || S.has(key) || pool.has(key)) return;
      pool.request(key, 'person', { look: look || {}, full: !!full }, pri, (o) => { if (!S.has(key)) S.asset(key, () => mark(subset(o, PERSON_ANIMS(full)), true)); });
    },
    player(appearance, umbrella = false) {
      if (!appearance?.skin) return S.asset('player:placeholder', () => phPerson(PLAYER_LOOK)); // stub builds: no appearance
      const k = 'player:' + hashStr(JSON.stringify(appearance || {})) + (umbrella ? ':rain' : '');
      return S.asset(k, () => tryArt('player', () => mark(subset(appearance?.skin && appearance?.coatColor !== undefined ? paintPlayer(appearance, { umbrella }) : paintPerson(PLAYER_LOOK, { umbrella }), ['idle', 'walk', 'run', 'sit', 'carry', 'lie']), true), () => phPerson(PLAYER_LOOK)));
    },
    personFrame(a, mode, yaw, t) {
      if (isArt(a) && !a.anims[mode]) mode = mode === 'run' || mode === 'carry' ? 'walk' : mode === 'lie' && a.anims.sit ? 'sit' : 'idle';
      return pickFrame(a, mode, DIR4(yaw), t);
    },
    // ── vehicles (traffic model names, plus train/plane/boats) ──
    // Art vehicles are painted one heading at a time, the first time a vehicle shows that heading (perf: a whole
    // 16-heading sheet was ~80 ms; a heading is ~5 ms, and the paint worker usually has it ready). Same pixels and
    // anchors as the sheet's frame (art/vehicles-raster.js renderHeading). → { a, frame, flip } for S.draw.
    vehicleSprite(model, color, kind, len, wid, yaw, t, flash) {
      const sheet = `veh:${model}:${color ?? ''}`;
      if (useArt && model !== 'plane' && !headFail.has(sheet) && !S.has(sheet) && (fails.get('vehicle') || 0) <= 40) {
        const o = color != null ? { color } : {}, d = headingIndex(yaw, vehicleDirs(model, o)), key = `${sheet}:d${d}`;
        try {
          const a = S.asset(key, () => vehOut(pool?.take(key, true) || paintVehicleHeading(model, o, d)));
          return { a, frame: (flash ? Math.floor(t * 3) : 0) % a.meta.phases, flip: false };
        } catch (e) { headFail.add(sheet); warnOnce('vehicle heading ' + model, e); }
      }
      const a = skin.vehicle(model, color, kind, len, wid), f = skin.vehicleFrame(a, yaw, t, flash);
      return { a, frame: f.frame, flip: f.flip };
    },
    // queue headings in the paint worker: the one shown at yaw (or, with yaw null, the four road headings)
    prefetchVehicle(model, color, yaw, pri) {
      if (!pool || model === 'plane' || headFail.has(`veh:${model}:${color ?? ''}`)) return;
      const o = color != null ? { color } : {}, dirs = vehicleDirs(model, o);
      const ds = yaw == null ? [0, dirs / 4, dirs / 2, (3 * dirs) / 4].map(Math.round) : [headingIndex(yaw, dirs)];
      for (const d of ds) {
        const key = `veh:${model}:${color ?? ''}:d${d}`; if (S.has(key) || pool.has(key)) continue;
        pool.request(key, 'vehicleHeading', { model, opts: o, d }, pri, (s) => { if (!S.has(key)) S.asset(key, () => vehOut(s)); });
      }
    },
    vehicle(model, color, kind, len, wid) {
      const key = `veh:${model}:${color ?? ''}`;
      return S.asset(key, () => tryArt('vehicle', () => vehOut(pool?.take(key, true) || paintVehicle(model, color != null ? { color } : {})), () => phVehicle({ len, wid, h: VH[kind] || 1.6, color: hexOf(color), kind })));
    },
    vehicleFrame(a, yaw, t, flash) {
      if (isArt(a)) { const { dirs, phases } = a.meta, TAU = Math.PI * 2, an = ((angleOf(yaw) % TAU) + TAU) % TAU; return { frame: ((flash ? Math.floor(t * 3) : 0) % phases) * dirs + (Math.round(an / TAU * dirs) % dirs), flip: false }; }
      return pickFrame(a, 'drive', DIRV(yaw), 0);
    },
    // ── animals ──
    animal(kind, tint, size, contact = false) {
      const key = `ani:${kind}:${tint ?? ''}:${size ?? ''}`;
      if(contact&&useArt)return S.asset(key+':contact',()=>tryArt('animal',
        ()=>aniOut(paintAnimal(kind,{...aniOpts(tint,size),contact:true})),()=>phAnimal(kind,tint)));
      return S.asset(key, () => tryArt('animal', () => aniOut(pool?.take(key, true) || paintAnimal(kind, aniOpts(tint, size))), () => phAnimal(kind, tint)));
    },
    prefetchAnimal(kind, tint, size, pri) {
      const key = `ani:${kind}:${tint ?? ''}:${size ?? ''}`;
      if (!pool || S.has(key) || pool.has(key)) return;
      pool.request(key, 'animal', { kind, opts: aniOpts(tint, size) }, pri, (s) => { if (!S.has(key)) S.asset(key, () => aniOut(s)); });
    },
    animalFrame(a, mode, yaw, t) {
      if (isArt(a)) {
        const A = a.meta.anims, F = a.meta.fps || {}; const an = A[mode] || A.idle || A[Object.keys(A)[0]];
        const seq = an[animalDir(angleOf(yaw))] || an[0]; return { frame: seq[Math.floor(t * (F[mode] || 6)) % seq.length] | 0, flip: false };
      }
      return pickFrame(a, mode === 'walk' || mode === 'run' ? 'walk' : mode === 'fly' ? 'fly' : 'idle', Math.sin(yaw) >= 0 ? 'right' : 'left', t);
    },
    // ── static world ──
    tree: (kind, s, seed, autumn) => tryArt('tree', () => treeFor(kind, s, seed, autumn), () => phTree(kind, s, seed)),
    prop: (k, o) => tryArt('prop:' + k, () => PROP_PAINTERS[k](o || {}), () => phProp(PH_PROP[k] || k, o)),
    building(desc) {
      if (desc.landmark) return desc.landmark;
      if(desc.spec?.west||desc.id==='farmshop')return westExterior(desc.spec.west||'farmshop',desc.spec.phase);
      return tryArt('building', () => pool?.take(`bld:${desc.id}${desc.split?':split':''}`, true) || paintBuilding(buildingSpec(ctx, desc)), () => phBuilding({ ...desc, seed: hashStr(desc.id), door: desc.kind !== 'industrial' }));
    },
    // queue a building's art (statics.js streams it in once ready); true when it is ready to take
    prefetchBuilding(desc, pri) {
      if (!pool || pool.disabled || desc.landmark || desc.spec?.west || desc.id==='farmshop') return true;
      const key = `bld:${desc.id}${desc.split?':split':''}`; if (pool.isReady(key)) return true;
      if (!pool.has(key)) pool.request(key, 'building', { spec: buildingSpec(ctx, desc) }, pri);
      return false;
    },
    afterChunk() { try { clearBuildingCache(); } catch {} },
    // cutaway pieces: the building split at the façade line, and its interior (art/interiors.js)
    layers(desc) {
      if(desc.spec?.west||desc.id==='farmshop')return null;
      if (!useArt) return null;
      try {
        const s = desc.landmark || paintBuilding(buildingSpec(ctx, desc)); if (!s?.layers) return null;
        const L = s.layers(); const base = { w: s.w, h: s.h, ax: s.ax, ay: s.ay };
        return { roof: { ...base, canvas: L.roof }, walls: { ...base, canvas: L.walls, glow: s.glow } };
      } catch (e) { warnOnce('layers', e); return null; }
    },
    interior(desc, floor = 0) {
      if (!useArt || desc.noInterior) return null;
      try {
        const spec = buildingSpec(ctx, desc), W = ctx.world?.W;
        let data = W?.interiors?.[desc.placeId] || null; // furniture records (world/furniture.js) decide what an interior shows
        if (!data?.furniture && desc.placeId && ctx.furniture?.painted?.has(desc.placeId)) { const f = ctx.furniture.inPlace(desc.placeId); if (f.length) data = { ...(data || {}), furniture: f }; }
        const units = floor === 2 ? desc.flats : desc.units;
        if (desc.annex || desc.use) { spec.type = desc.annex || desc.use; spec.facing = 's'; spec.use = desc.use; }
        const I = units ? paintDwelling(spec, units) : paintInterior(spec, data, { floor });
        if (I?.unmatched && ctx.debug) (ctx.debug.interiorHints ||= {})[desc.placeId] = I.unmatched; // layout furniture with no world record (not drawn)
        return { ...I, x0: spec.x - spec.w / 2, z0: spec.z - spec.d / 2, d: spec.d };
      } catch (e) { warnOnce('interior', e); return null; }
    },
    // one outdoor furniture record (world/furniture.js) as a sprite: { canvas, ..., x, z } relative to its NW corner
    furniture(f) { if (!useArt) return null; try { return furnitureItems([f], [], f.minX, f.minZ, f.w + 0.01, f.d + 0.01).items[0] || null; } catch (e) { warnOnce('furniture', e); return null; } },
    hedges: (style) => tryArt('hedges', () => paintHedges(style), () => phProp('hedge')),
    landmarks() { if (!useArt) return []; try { return paintLandmarks(ctx.world || {}); } catch (e) { warnOnce('landmarks', e); return []; } },
    rim: (b) => paintRim(b),
    ring: (r) => paintRing(r),
    tiles() { if (!useArt) return null; try { return fromTerrain(paintTiles()); } catch (e) { console.warn('[pixel] terrain atlas failed, using placeholder', e); return null; } },
  };
  return skin;
}
const PH_PROP = { phone_box: 'phonebox', post_box: 'postbox', belisha: 'beacon' };

// engine building descriptor -> buildings.js spec. Footprints always come from the engine descriptor (the
// world's colliders = collision truth); the painter's own block fill (townSpecs) only lends each unit its
// family, shop name, facing and style, matched by the largest footprint overlap.
const FAM = { house: 'terrace', shop: 'shop', office: 'office', industrial: 'industrial', civic: 'office' };
import { paintDwelling } from './art/dwellings.js';
let TOWN = null;
function townMatch(ctx, b) {
  if (!TOWN) { try { TOWN = townSpecs(ctx.layout).filter((s) => s.kind !== 'place' && s.kind !== 'extra'); } catch (e) { console.warn('[pixel] townSpecs failed', e); TOWN = []; } }
  let best = null, bestA = 0;
  for (const s of TOWN) {
    const ox = Math.min(b.maxX, s.x + s.w / 2) - Math.max(b.minX, s.x - s.w / 2), oz = Math.min(b.maxZ, s.z + s.d / 2) - Math.max(b.minZ, s.z - s.d / 2);
    if (ox <= 0 || oz <= 0) continue; const a = ox * oz; if (a > bestA) { bestA = a; best = s; }
  }
  return best && bestA > 0.25 * b.w * b.d ? best : null;
}
export function buildingSpec(ctx, b) {
  if (b.spec?.development || b.spec?.west || b.spec?.id==='farmshop') return b.spec;
  const L = ctx.layout;
  if (b.placeId) {
    const p = L.place(b.placeId) || (ctx.world?.W?.extraPlaces || []).find((q) => q.id === b.placeId);
    if (p) {
      const s = specFromPlace(p);
      if (b.door) s.entrance = b.door;
      const structure = ctx.world?.W?.interiors?.[b.placeId]?.structure;
      if (structure) s.structure = structure;
      return s;
    }
  }
  if (b.spec) return b.spec; // landmark buildings carry their own
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2, m = townMatch(ctx, b);
  let facing = m?.facing || 's';
  if (!m && b.block) {
    const r = L.buildRect(b.block[0], b.block[1]);
    const d = { n: b.minZ - r.z0, s: r.z1 - b.maxZ, w: b.minX - r.x0, e: r.x1 - b.maxX };
    facing = Object.entries(d).sort((x, y) => x[1] - y[1])[0][0];
  }
  let type = m?.type || FAM[b.kind] || 'shop';
  if (!m && type === 'shop' && (b.blockType === 'waterfront' || b.blockType === 'pier' || b.blockType === 'marina')) type = facing === 's' && b.blockType === 'waterfront' ? 'hotel' : 'seashop';
  // small house colliders with no residence are rear outriggers (back extensions in the gardens): their own look
  if (b.kind === 'house') type = !(b.residences || []).length && b.w * b.d < 20 && Math.min(b.w, b.d) < 4.5 ? 'outrigger' : 'terrace';
  const spec = { id: b.id, type, w: b.w, d: b.d, h: b.h, facing, x: cx, z: cz, seed: m?.seed ?? hashStr(b.id + ':' + b.kind) };
  if (m?.name && type !== 'terrace' && type !== 'outrigger') spec.name = m.name;
  if (m?.style) spec.style = m.style;
  if (b.site) spec.style = { detached:true };
  if (m?.tone != null) spec.tone = m.tone;
  // side-facing units: their blade sign hangs off an edge-on wall and reads as a sign floating over the
  // pavement from above, so they go unsigned (the name still exists for the town; the facade stays)
  if (facing === 'e' || facing === 'w') spec.sign = '';
  if (type === 'terrace') {
    const doors = (b.residences || []).map((id) => L.place(id)).filter(Boolean).map((r) => r.entrance.x - b.minX).filter((x) => x > 0.5 && x < b.w - 0.5);
    if (doors.length) spec.doors = doors;
  }
  return spec;
}
