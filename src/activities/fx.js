// Activity particles and props for the pixel view: steam, spray, sizzle, splashes, stones, bread, notes, coins,
// gulls... Each particle runs on one of three clocks:
//   clock 'sim'   world time (ctx.time.simDt): water, steam, smoke, birds. Freezes mid-air in the pause.
//   clock 'real'  the player's time (dt): Zzz, music notes, sparkles. Keeps moving in the pause.
//   clock 'reach' real time while within `reach` metres of where it was released, then sim time: a thing you
//                 throw inside the pause travels as far as your arm carries it, then hangs there.
import { paintActProp } from '../pixel/art/props-acts.js';

const elev = (y) => (y > 0.3 ? y : Math.max(0, y - 0.15) * 2); // same rule as pixel/ground.js
export function makeFx(ctx) {
  const parts = [];
  const statics = []; // { kind, opt, x, y, z, frame|fn, bias, alpha, glow, when() }
  const S = () => ctx.pixel?.sprites || null;
  const asset = (kind, opt = {}) => { const s = S(); if (!s) return null; const k = `act:${kind}:${JSON.stringify(opt)}`; return s.asset(k, () => paintActProp(kind, opt)); };
  const fx = {
    parts, statics, asset, elev, lift: (x, y, z) => ctx.pixel?.floorLift?.(x, y, z) || 0,
    // p = { kind, opt, x, y, z, vx, vy, vz, g (gravity, m/s²), drag, life, clock, reach, frame, fps, bias, alpha, fade, floor, onLand(p), tick(p, d) }
    emit(p) {
      const q = { opt: {}, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, life: 2, age: 0, clock: 'sim', frame: 0, bias: 0.01, alpha: 1, ...p };
      q.x0 = q.x; q.z0 = q.z; parts.push(q); if (parts.length > 900) parts.splice(0, parts.length - 900); return q;
    },
    // persistent pixel props (piano, boards...): drawn every frame while when() is true
    prop(o) { const d = { opt: {}, frame: 0, bias: 0, alpha: 1, glow: 1, when: () => true }; for (const k in d) if (!(k in o)) o[k] = d[k]; statics.push(o); return o; }, // o is kept as is (getters stay live)
    clear(tag) { for (let i = parts.length - 1; i >= 0; i--) if (!tag || parts[i].tag === tag) parts.splice(i, 1); },
    count(tag) { let n = 0; for (const p of parts) if (p.tag === tag) n++; return n; },
    update(dt) {
      const sd = ctx.time.simDt || 0;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        let d = p.clock === 'real' ? dt : p.clock === 'reach' ? (Math.hypot(p.x - p.x0, p.z - p.z0) < (p.reach ?? 2.4) ? dt : sd) : sd;
        if (ctx.time.hold) d = 0;
        if (d <= 0) continue;
        p.age += d; p.life -= d;
        if (p.tick) { try { p.tick(p, d); } catch { p.life = 0; } }
        p.vy -= p.g * d; if (p.drag) { const k = Math.exp(-p.drag * d); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.x += p.vx * d; p.y += p.vy * d; p.z += p.vz * d;
        if (p.floor != null && p.y <= p.floor && p.vy < 0) { p.y = p.floor; if (p.onLand) { try { p.onLand(p); } catch {} } else p.life = 0; }
        if (p.life <= 0) parts.splice(i, 1);
      }
    },
    draw(dt) {
      const s = S(); if (!s) return;
      const real = ctx.pixel?.uniforms?.uTime?.value ?? 0, sim = ctx.pixel?.uniforms?.uSimTime?.value ?? 0;
      for (const o of statics) {
        if (!o.when()) continue;
        const a = asset(o.kind, o.opt); if (!a) continue;
        const fr = typeof o.frame === 'function' ? o.frame(real, sim) : o.frame;
        s.draw(a, fr | 0, o.x, elev((o.y ?? 0) - fx.lift(o.x, o.y ?? 0, o.z)), o.z, { bias: o.bias, alpha: o.alpha, glow: o.glow });
      }
      for (const p of parts) {
        const a = asset(p.kind, p.opt); if (!a) continue;
        const fr = p.fps ? Math.floor((p.clock === 'real' ? p.age : p.age) * p.fps) % (a.frames.length || 1) : (typeof p.frame === 'function' ? p.frame(p) : p.frame);
        const al = p.fade ? Math.max(0.15, Math.min(1, p.life / p.fade)) * p.alpha : p.alpha;
        s.draw(a, fr | 0, p.x, elev(Math.max(0, p.y - fx.lift(p.x, p.y, p.z))), p.z, { bias: p.bias, alpha: al, glow: p.glow ?? 1, tint: p.tint ?? 0xffffff });
        // things hanging in the stillness glint now and then (on real time), so you can find them
        if (p.glint && ctx.time.paused && Math.sin(real * 3 + p.x0 * 7) > 0.55) { const g = asset('sparkle'); if (g) s.draw(g, 0, p.x, elev(Math.max(0, p.y - fx.lift(p.x, p.y, p.z))) + 0.08, p.z, { bias: p.bias + 0.01 }); }
      }
    },
  };
  return fx;
}
