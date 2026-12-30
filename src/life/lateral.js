// Lateral offsets for road vehicles. `v.lat` is metres to the RIGHT of the lane centre line (towards the
// centre of the road, UK left-hand traffic). A lateral move is an analytic smoothstep profile over distance
// travelled (so a car that stops does not crab sideways), with a time-based fallback for aborts at a crawl.
import { clamp } from './util.js';

export const LANE_OFF = 3;          // lane centre from the road centre line
export const LANE_GAP = 6;          // distance between the two lane centres of a road
export const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// Vans fit the parking strip; a bus or fire appliance needs more room
// to pass them. Ease towards the road centre between junctions. Fade the
// allowance out on turns and manoeuvres so the booked kerb still lines up.
export function runningOffset(v,path,s,lat=0) {
  if (!(v.wid>1.85) || path.kind!=='lane') return lat;
  const blend = sm(Math.min(s,path.len-s)/11)*sm(1-Math.abs(lat));
  return lat + Math.min(.42,v.wid*.5-.86)*blend;
}
export function invSm(y) { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (sm(m) < y) a = m; else b = m; } return (a + b) / 2; }

export function latAt(v, s) { const m = v.lm; if (!m) return v.lat || 0; return m.a + (m.b - m.a) * sm((s - m.sA) / (m.sB - m.sA)); } // profile value (front-axle track)
// Start a move from the current offset to `b`, completing between path distances sA..sB.
export function moveLat(v, sA, sB, b) {
  v.latGoal = null;
  if (!v.lm && Math.abs((v.lat || 0) - b) < 0.02) { v.lat = b; return; }
  v.lm = { sA, sB: Math.max(sB, sA + 0.5), a: v.lat || 0, b };
}
// Time-based return (used when aborting at a crawl): `rate` m/s plus a share of the speed.
export function latGoal(v, b) { v.lm = null; v.latGoal = b; }
export function latStep(v, dt) {
  const m = v.lm;
  if (m) {
    // the body follows its axles: front and rear axle each sit on the profile, so the rear tracks inside
    // the curve (as a real car does) instead of swinging out round the centre
    const L = m.sB - m.sA, hb = (v.wb || 2.6) / 2;
    const f = m.a + (m.b - m.a) * sm((v.s + hb - m.sA) / L), r = m.a + (m.b - m.a) * sm((v.s - hb - m.sA) / L);
    if (v.s - hb >= m.sB) { v.lat = m.b; v.lm = null; v.latSlope = 0; }
    else { v.lat = (f + r) / 2; v.latSlope = (f - r) / (2 * hb); }
    return;
  }
  if (v.latGoal != null) {
    const d = v.latGoal - (v.lat || 0), r = (0.3 * v.speed + 0.55) * dt;
    if (Math.abs(d) <= r) { v.lat = v.latGoal; v.latGoal = null; v.latSlope = 0; }
    else { v.lat = (v.lat || 0) + Math.sign(d) * r; v.latSlope = clamp(Math.sign(d) * r / Math.max(v.speed * dt, 1e-4), -0.3, 0.3); }
    return;
  }
  v.latSlope = 0;
}
// When a vehicle moves onto the next path, keep an unfinished move continuous.
export function latRebase(v, ds) { if (v.lm) { v.lm.sA -= ds; v.lm.sB -= ds; } }
// Two vehicles in the same lane list that do not overlap sideways (one is passing the other).
export function latClear(v, u) { return Math.abs((v.lat || 0) - (u.lat || 0)) > ((v.wid || 1.8) + (u.wid || 1.8)) / 2 + 0.25; }

// Footprint of an oriented box {x,z,yaw,half,wid} in a lane's frame: s range and lat range.
const _f = { sR: 0, sF: 0, latL: 0, latR: 0 };
export function footprint(path, o, out = _f) {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw), hl = o.half ?? 0.3, hw = (o.wid ?? 0.6) / 2;
  out.sR = 1e9; out.sF = -1e9; out.latL = 1e9; out.latR = -1e9;
  for (let i = 0; i < 4; i++) {
    const a = i & 1 ? hl : -hl, b = i & 2 ? hw : -hw;
    const px = o.x + s * a + c * b, pz = o.z + c * a - s * b;
    const { s: ss, lat: ll } = path.local(px, pz);
    if (ss < out.sR) out.sR = ss; if (ss > out.sF) out.sF = ss; if (ll < out.latL) out.latL = ll; if (ll > out.latR) out.latR = ll;
  }
  return out;
}
// Point on a lane at distance s and lateral offset lat.
export function lanePoint(path, s, lat, out) {
  path.sample(s, out); out.x -= out.hz * lat; out.z += out.hx * lat; return out;
}
