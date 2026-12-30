// Where staff stand at work (split out of routine.js). Counter jobs take the free counter spot nearest the
// till; with none free they stand just behind the counter beside a colleague, so nobody on shift vanishes
// inside a place that has a room to stand in (only a place with no interior hides its staff). Also the bell
// on the counter: lives/staffing.js calls someone through from the back with toCounter().
const TAG_WAIT = new Set(['playground', 'vicar', 'teacher', 'headteacher']); // these wait by the door when their spot is taken
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function used(R, id) { let u = R.spotUse.get(id); if (!u) R.spotUse.set(id, u = new Set()); return u; }
function interior(R, id) { const it = R.ctx.world?.interiors?.[id]; return it?.spots?.length ? it : null; }
// the counter spots of a place, nearest the till first
function counters(it) {
  const c = it.spots.map((s, i) => i).filter((i) => it.spots[i].kind === 'counter');
  if(c.length===15&&c.every(i=>it.spots[i].tag==='stallholder'))
    return [5,0,1,2,3,12,8].map(i=>c[i]);
  if (it.till) c.sort((i, j) => d2(it.spots[i], it.till) - d2(it.spots[j], it.till));
  return c;
}
function take(npc, id, i, s) { npc.spot = { place: id, i, ...s }; return npc.spot; }
// nothing solid (a partition wall, a shelf) on the straight line between two points on the floor
export function clearLine(W, a, b) {
  if (!W?.blocked) return true; const L = d2(a, b), n = Math.ceil(L / 0.3);
  for (let k = 1; k < n; k++) { const t = k / n; if (W.blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.1)) return false; }
  return true;
}

export function counterSpot(R, npc, id, it = interior(R, id)) {
  if (!it) return null; const u = used(R, id);
  const i = counters(it).find((k) => !u.has(k)); if (i == null) return null;
  u.add(i); return take(npc, id, i, it.spots[i]);
}
// A made-up spot beside a counter spot (along the counter, same facing): inside the room, not in furniture,
// not on top of another spot. Keyed 'a<x>,<z>' in the same spotUse set, so releaseSpot frees it.
export function behindCounter(R, npc, id, it = interior(R, id)) {
  if (!it) return null; const u = used(R, id); const W = R.ctx.world; const b = it.bounds;
  const bases = counters(it).map((i) => it.spots[i]);
  for (const s of bases) {
    const yaw = s.rotY ?? s.yaw ?? 0, lx = Math.cos(yaw), lz = -Math.sin(yaw);
    for (const off of [1.1, -1.1, 2.0, -2.0]) {
      const x = s.x + lx * off, z = s.z + lz * off, key = `a${Math.round(x * 2)},${Math.round(z * 2)}`;
      if (u.has(key)) continue;
      if (b && (x < b.minX + 0.35 || x > b.maxX - 0.35 || z < b.minZ + 0.35 || z > b.maxZ - 0.35)) continue;
      let bad = false; try { bad = !!W?.blocked?.(x, z, 0.22) || !clearLine(W, s, { x, z }); } catch {}
      if (bad || it.spots.some((q) => q !== s && d2(q, { x, z }) < 0.6)) continue;
      u.add(key); return take(npc, id, key, { x, y: s.y, z, rotY: yaw, kind: 'counter', tag: 'staff', adhoc: true });
    }
  }
  return null;
}
// A worker arriving for a shift: their spot, or null when the place has no room to stand in (then hidden).
// Counter staff always get somewhere visible if the place has a counter.
export function claimWorkSpot(R, npc, id, job, tag) {
  const it = interior(R, id); if (!it) return null;
  // Staff reception before filling office desks.
  if (id === 'office') {
    const reception = counterSpot(R, npc, id, it);
    if (reception) return reception;
  }
  if ((id === 'police' && npc.goalBlock?.desk) || id === 'station' || id === 'parcels' || id === 'stores')
    return counterSpot(R, npc, id, it) || behindCounter(R, npc, id, it);
  if (id === 'signals') return R.claimSpot(npc, id, 'seat', 'rail');
  if (id === 'hospital') tag = ['doctor', 'registrar'].includes(npc.jobKey) ? 'medical' : 'nursing';
  else if (id === 'firestation') tag = 'crew';
  else if (id === 'station') tag = 'rail';
  else if (id === 'office' || id === 'police') tag = id;
  if (tag) { const s = R.claimSpot(npc, id, job?.spot || 'stand', tag); if (s || TAG_WAIT.has(tag)) return s; }
  if (job?.spot === 'counter') return counterSpot(R, npc, id, it) || behindCounter(R, npc, id, it) || R.claimSpot(npc, id, 'stand', null);
  return R.claimSpot(npc, id, job?.spot || 'stand', null); // not counter staff (students at the library, office desks): as before
}
// The bell: someone on shift and on the premises (in the back, at another spot) comes to the counter.
export function toCounter(R, npc, id) {
  if (!npc || npc.at !== id || npc.override || npc.carried) return false;
  npc.backUntil = 0;
  const it = interior(R, id); if (!it) return false;
  if (npc.spot?.kind === 'counter' && !npc.hidden) return true;
  const was = npc.spot; R.releaseSpot(npc);
  const s = counterSpot(R, npc, id, it) || behindCounter(R, npc, id, it);
  if (!s) { if (was) { used(R, id).add(was.i); npc.spot = was; } return false; }
  if (npc.hidden) { // through from the back: appear a step behind the counter, then walk up to it
    const yaw = s.rotY ?? 0; let x = s.x - Math.sin(yaw) * 1.2, z = s.z - Math.cos(yaw) * 1.2;
    let bad = false; try { bad = !!R.ctx.world?.blocked?.(x, z, 0.2) || !clearLine(R.ctx.world, s, { x, z }); } catch {} if (bad) { x = s.x; z = s.z; }
    npc.position.x = x; npc.position.z = z; npc.hidden = false; npc._dirty = true; R.sys.snapY?.(npc);
  }
  npc.inside = true; npc.settled = false; npc.floorY = null;
  npc.goal = { ...(npc.goal || {}), kind: 'spot', place: id, block: npc.goalBlock, enter: true };
  R.sys.walker.go(npc, s.x, s.z, { direct: true });
  return true;
}
// Now and then (about once every four game hours on shift) someone at the counter steps into the back for a few
// minutes: they walk a step back from the counter and go out of sight, then come back to it. Ring the bell
// (lives/staffing.js → toCounter) and they come straight through.
const BACK_EVERY = 4 * 3600, BACK_MIN = 180, BACK_MAX = 420; // game seconds
export function backRoom(R, npc) {
  // Those standing by the hose racks are on watch. They are not shop staff.
  if (npc.at === 'firestation') return;
  const t = R.ctx.time.worldSeconds;
  if (npc.backUntil) {
    if (!npc.hidden && (npc.nav.arrived || !npc.nav.path)) { npc.hidden = true; npc.settled = true; npc.speed = 0; } // through the back door
    if (t >= npc.backUntil && npc.at) { npc.backUntil = 0; toCounter(R, npc, npc.at); }
    return;
  }
  const s = npc.spot; if (s?.kind !== 'counter' || npc.hidden || npc.talkingToPlayer || npc.chatWith || npc.doorScene || !npc.at) return;
  if (R.rng() > R.sys.thinkDt * R.ctx.time.timeScale / BACK_EVERY) return;
  npc.backUntil = t + BACK_MIN + R.rng() * (BACK_MAX - BACK_MIN);
  const yaw = s.rotY ?? s.yaw ?? 0; let x = s.x - Math.sin(yaw) * 1.3, z = s.z - Math.cos(yaw) * 1.3;
  let bad = false; try { bad = !!R.ctx.world?.blocked?.(x, z, 0.2) || !clearLine(R.ctx.world, s, { x, z }); } catch {}
  R.releaseSpot(npc); npc.settled = false;
  if (bad) { npc.hidden = true; npc.settled = true; return; } // nowhere to walk to: straight through
  R.sys.walker.go(npc, x, z, { direct: true });
}
// Outdoor stalls worked from a spot rather than a building (place '@ices': the Ices kiosk on the prom, sold from
// activities/seaside.js). The seller stands beside the hatch facing the customers' spot, and stays put.
export function stallSpot(R, id, npc, block) {
  if(id==='square' && npc?.jobKey==='stallholder' && block?.kind==='work'){
    const p=R.ctx.econ?.pitch?.();
    if(p)return {x:p.x,z:p.z,yaw:0};
  }
  if (id !== '@ices') return null;
  const s = R.ctx.activities?.spots?.ices || { x: -62, z: (R.L.SEA_Z ?? 0) - 5.6 };
  // Just inside the width of the hatch and clear of the customer and
  // kiosk collider. Face the person approaching from the promenade.
  const x = s.x + 1.05, z = s.z - 0.2; return { x, z, yaw: Math.atan2(s.x - x, s.z + 0.6 - z) };
}
