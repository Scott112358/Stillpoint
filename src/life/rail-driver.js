import { railPose, tramLength, tramWidth } from '../core/rail-line.js';

const half = tramLength / 2, width = tramWidth / 2;
const step = .25, pad = .18; // includes half a sample plus the corner swing on the bend

// Separating axes of both rectangles. A glancing bumper counts, even when a car
// is parked diagonally and its centre lies well outside the width of the track.
function contact(p, sin, cos, v) {
  const dx = v.x - p.x, dz = v.z - p.z;
  const along = Math.abs(dx * sin + dz * cos), across = Math.abs(dx * cos - dz * sin);
  if (v.radius) return along < half + pad + v.radius && across < width + pad + v.radius;
  const c = Math.abs(sin * v.sin + cos * v.cos), s = Math.abs(sin * v.cos - cos * v.sin);
  return along < half + pad + c * v.half + s * v.width &&
    across < width + pad + s * v.half + c * v.width &&
    Math.abs(dx * v.sin + dz * v.cos) < v.half + pad + c * half + s * width &&
    Math.abs(dx * v.cos - dz * v.sin) < v.width + pad + s * half + c * width;
}

// Query live positions, including the interval between changing from parked to
// driven and the next spatial hash rebuild. Sweep the full carriage around bends.
export function scan(t, distance) {
  const { life, player, npcs, town } = t.ctx;
  const traffic = life?.traffic, candidates = [], reach = distance + half + 9;
  const near = p => p && Math.abs(p.x - t.x) < reach && Math.abs(p.z - t.z) < reach;
  function car(v) {
    if (!near(v) || v.active === false || v.ghost) return;
    candidates.push({ actor:v, x:v.x, z:v.z, half:v.half ?? 2.4, width:(v.wid ?? 2)/2,
      sin:Math.sin(v.yaw || 0), cos:Math.cos(v.yaw || 0),
      kind:v.parked && !v.driven ? 'parked vehicle' : 'vehicle' });
  }
  for (const v of traffic?.parked || []) car(v);
  for (const v of traffic?.vehicles || []) car(v);
  function person(p) {
    if (near(p)) candidates.push({ actor:p, x:p.x, z:p.z, radius:.4, kind:'person' });
  }
  if (player?.driving) car(player.driving);
  else if (!player?.riding) person(player?.position);
  for (const n of npcs?.list || []) {
    if (!n.hidden && !n.onBus && !n.driving && !n.carried && !n.despawned) person(n.position);
  }
  for (const a of life?.pets?.all || []) {
    if (near(a) && !a.hidden && !a.carried) candidates.push({actor:a,x:a.x,z:a.z,radius:.42,kind:'animal'});
  }
  const yard = town?.rural?.yard;
  if (!candidates.length && !yard?.blocked) return null;
  const n = Math.ceil(distance/step);
  for (let i=0; i<=n; i++) {
    const d = Math.min(distance, i*step), p = railPose(t.s + d*t.dir);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    for (const v of candidates) if (contact(p,sin,cos,v)) return { d, kind:v.kind, actor:v.actor };
    if (yard?.blocked) {
      // Sample the leading end as it advances, including the outside of the curve.
      const x = p.x + t.dir * half * sin, z = p.z + t.dir * half * cos;
      if (yard.blocked(x, z, width + pad)) return { d, kind:'farm obstruction', actor:yard };
    }
  }
  return null;
}

// One request per stop. A second crossing during the same stop always warrants
// the longer check. Replace the hold so a late reply cannot shorten that check.
export function hazardName(kind) {
  return (kind === 'animal' ? 'an ' : 'a ') + kind;
}

// No model response can release the brakes, bypass the scan or move the vehicle.
export function caution(t, obstacle) {
  const J = t.ctx.life?.jev;
  const repeat = !!t.hold;
  t.blocker = obstacle.actor; // identity stays local, outside the save and Jev request
  const hold = t.hold = { kind:obstacle.kind, clear:0, choice:'watch', source:'fallback' };
  const record = choice => {
    if (t.hold !== hold) return; // old incident, departed tram or different save
    if (choice === 'watch' || choice === 'wait') {
      hold.choice = choice; hold.source = 'jev';
    } else {
      hold.source = 'fallback';
      if (!repeat) hold.choice = 'watch';
    }
    J?.count?.('tram driver', hold.source, hold.choice);
  };
  if (repeat) { hold.choice = 'wait'; return record(); }
  if (!J?.available || t.ctx.brain?.fastForward || t.ctx.brain?.loadingAway) return record();
  // The provisional profile is itself a complete, bounded local decision.
  // If the line clears before Jev answers, never wait indefinitely for a reply.
  hold.choice = 'wait'; hold.source = 'pending';
  const state = { obstacle:obstacle.kind, metres:Math.round(obstacle.d), speed_mps:Math.round(t.speed),
    next:t.next.name, passengers:t.passengers, weather:t.ctx.world?.weather };
  const questions = { response:{ type:'choice',
    instructions:'The tram stops automatically and stays stopped until the track is clear. Choose a restart profile for the next ten metres. Weigh visibility, how likely the obstruction is to return, and passenger delay.',
    criteria:{ watch:'One clear second, then up to 4 m/s for a predictable, isolated obstruction in good visibility.', wait:'Four clear seconds, then walking pace (1.8 m/s) for poor visibility or unpredictable movement.' } } };
  J.ask('tram', 'driver', state, questions, {maxCases:1})
    .then(a => record(a?.response?.choice), () => record());
}
