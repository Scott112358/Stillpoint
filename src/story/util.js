// Small helpers shared by every story file. Everything is null-safe: other modules may be stubs.
import * as THREE from 'three';

const _v = new THREE.Vector3();

// Call obj[fn](...args) if it exists; never throws.
export function call(obj, fn, ...args) {
  try { return typeof obj?.[fn] === 'function' ? obj[fn](...args) : undefined; }
  catch (e) { console.warn(`[story] ${fn} failed`, e); return undefined; }
}

export function groundY(ctx, x, z) {
  const g = call(ctx.world, 'groundHeight', x, z);
  if (Number.isFinite(g)) return g;
  return ctx.layout.isOnRoad(x, z) ? 0 : ctx.layout.KERB_H;
}

export function door(ctx, id) {
  const d = call(ctx.world, 'doorOf', id);
  if (d && Number.isFinite(d.x)) return { x: d.x, z: d.z };
  const p = ctx.layout.placePos(id);
  return p ? { x: p.x, z: p.z } : { x: 0, z: 0 };
}

export function playerPos(ctx) { return ctx.player?.position || ctx.camera.position; }
export function playerFwd(ctx) {
  const f = ctx.player?.forward;
  if (f && (f.x || f.z)) return f;
  ctx.camera.getWorldDirection(_v); _v.y = 0; if (_v.lengthSq() < 1e-6) _v.set(0, 0, -1);
  return _v.normalize();
}
export function distXZ(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
export function nearPlayer(ctx, p, r) { const q = playerPos(ctx); return Math.hypot(q.x - p.x, q.z - p.z) < r; }

export const ui = (ctx) => ctx.ui || {};
export function notify(ctx, kind, text) { if (ctx.ui?.notify) call(ctx.ui, 'notify', kind, text); else call(ctx.ui, 'toast', text, { kind }); }
export function sfx(ctx, name, opts) { call(ctx.audio, 'play', name, opts); }

// Seconds a subtitle line should stay up.
export function lineSecs(text) { return Math.max(2.4, Math.min(6.5, 1.6 + text.length * 0.055)); }

// Degrade a line the player can no longer quite hold on to (Act III).
// amount 0..1: fraction of words replaced with an ellipsis.
export function forget(text, amount, rnd = Math.random) {
  if (amount <= 0.01) return text;
  const words = text.split(' ');
  let gaps = 0;
  const out = words.map((w, i) => {
    if (i === 0 || w.length < 4 || rnd() > amount) return w;
    gaps++; return /[.,!?]$/.test(w) ? `…${w.slice(-1)}` : '…';
  });
  return gaps ? out.join(' ').replace(/(… )+…/g, '…') : text;
}

export function pick(arr, rnd = Math.random) { return arr[Math.floor(rnd() * arr.length)]; }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// A point on the pavement just outside a place, offset sideways along the frontage.
export function frontage(ctx, placeId, along = 0, out = 1.5) {
  const p = ctx.layout.place(placeId);
  const d = door(ctx, placeId);
  if (!p || !p.facing && p.facing !== 0) return { x: d.x + along, z: d.z };
  // facing: 0 → front faces +Z, PI → -Z, ±PI/2 → ±X
  const fx = Math.round(Math.sin(p.facing)), fz = Math.round(Math.cos(p.facing));
  return { x: d.x + fx * out + fz * along, z: d.z + fz * out - fx * along, facing: p.facing };
}

export const HOUR = 3600, DAY = 86400, YEAR = DAY * 365;

export function inWindow(hour, a, b) { return a <= b ? hour >= a && hour < b : hour >= a || hour < b; }
