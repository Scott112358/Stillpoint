// Burning buildings in the pixel view. Reads the fire STATE the logic owns and draws it; never writes it:
//   · life/dispatch.js → ctx.life.dispatch.fx.fires (life/firefx.js): { x, z, size, intensity 1→0, water {x,y,z}|null,
//     douse, out, outT, (newer) placeId, kind 'building'|'open' } — 999 fires, the fire engine's hose and dousing
//   · story props named 'fire' in ctx.scene (story/props.js fire(), placed by the Rise Bakery event): position only,
//     so the intensity comes from the event's sim time (userData.intensity / out win if a later version sets them)
// Fires on one building merge (keyed by the building record). Each fire gets flames out of the door side and
// the façade windows (orange rooms behind the glass), crowns of flame on the roof when it is fully alight, a
// thick plume drifting downwind (pale steam once the hose is on), sparks, hose water, a warm flickering light pool
// (fx/firelight.js, after dark) and, after it is out, soot over the windows, a charred roof and a thin lingering smoke.
// Everything animates on uSimTime and is a pure function of it (no particle state), so the whole fire freezes
// mid-flicker in the pause. Geometry and the façade's windows: firewin.js. Art: art/fire.js. Cost: nothing
// when no fire is near; ~100-160 dynamic sprites while one is on screen.
import * as ART from './art/fire.js';
import { windowsFor, layout } from './firewin.js';

const PPM = 16, VS = 12, AFTER = 600, LINGER = 90;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };
const mixC = (a, b, t) => { const m = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (m(16) << 16) | (m(8) << 8) | m(0); };

export function makeFire(ctx, S, statics, skin) {
  const fires = new Map(), bySrc = new WeakMap(), O = { tint: 0xffffff, alpha: 1, glow: 1, bias: -1, flip: false };
  // sheets from art/fire.js, painted in the paint worker (paintpool.js 'fire' job) when there is one: null until it
  // lands (that element just starts a few frames late); with no worker, or if the job failed, painted here
  const A = {}, asked = new Set(), pool = skin?.pool; let takes = 0;
  function asset(k, fn, args = [], pri = 0) {
    const a = A[k]; if (a) return a;
    if (pool) {
      if (takes >= 2 && pool.isReady(k)) return null; // (perf: pack at most two landed sheets a frame)
      const out = pool.take(k); if (out) { takes++; return (A[k] = S.asset(k, () => out)); }
      if (!asked.has(k)) { asked.add(k); pool.request(k, 'fire', { fn, args }, pri); return null; }
      if (pool.has(k)) { if (pri === 0) pool.request(k, 'fire', { fn, args }, 0); return null; }
    }
    return (A[k] = S.asset(k, () => ART[fn](...args)));
  }
  const flame = (kind, v) => asset(`fire:f:${kind}:${v}`, 'paintFlame', [kind, v]);
  // the common sheets, queued once in the background so the first fire never waits (or paints) for them
  const prefetch = () => { if (!pool) return; for (const k of Object.keys(ART.FLAME_KINDS)) for (const v of [0, 1]) asset(`fire:f:${k}:${v}`, 'paintFlame', [k, v], 45); for (const [k, fn] of [['fire:puffs', 'paintPuffs'], ['fire:emb', 'paintEmbers'], ['fire:drops', 'paintDrops']]) asset(k, fn, [], 45); };
  const pools = new Float32Array(32 * 4); let nPools = 0;
  let frame = 0, props = [], n = 0;
  // ?pxfire=x,z[,intensity[,hoseX,hoseZ]]: a view-only fire for art checks and perf A/B (writes no game state)
  const pq = String(ctx.qp?.('pxfire', '') || '').split(',').map(Number), synth = pq.length >= 2 && pq.every(Number.isFinite) ? { x: pq[0], z: pq[1], I: pq[2] ?? 1, water: pq.length >= 5 ? { x: pq[3], y: 2.4, z: pq[4] } : null } : null;
  const stat = { fires: 0, sprites: 0, ms: 0 };

  // draw at world pixel (X, Y) with depth key dz; z is pushed 1 m and the bias pulls it back so the sprite casts no
  // sun shadow (fx/shadows.js skips bias < -0.01) and lands on exactly the same texel and depth
  function put(a, f, X, Y, dz, alpha = 1, tint = 0xffffff, glow = 1, flip = false) {
    if (!a || alpha <= 0.02) return;
    O.alpha = alpha > 0.98 ? 1 : alpha; O.tint = tint; O.glow = glow; O.flip = flip;
    const z = dz + 1; S.draw(a, f, X / PPM, (z * PPM - Y) / VS, z, O); n++;
  }

  // ── sources → fire records ──
  function recFor(x, z) {
    let best = null, bd = 6; // 999 house fires sit in the front garden (entrance + 0.6 m), the bakery's 0.85 m out
    for (const r of statics.recs) {
      const b = r.b; if (b.noCut || b.layer === 'ground') continue;
      const d = Math.max(b.minX - x, x - b.maxX, b.minZ - z, z - b.maxZ, 0); if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  function fireOf(obj, x, z, pid = null, open = false) {
    let F = bySrc.get(obj); if (F && fires.get(F.key) === F) return F;
    let r = null; // the building: firefx's placeId when it has one (a terrace house is one row record here), else the nearest within 6 m
    if (pid) for (const q of statics.recs) if (q.b.placeId === pid || q.b.residences?.includes(pid)) { r = q; break; }
    if (!r && !open) r = recFor(x, z);
    const key = r ? r.b.id : `pt:${Math.round(x)}:${Math.round(z)}`;
    F = fires.get(key);
    if (!F) { F = { key, r, x, z, I: 0, tgt: 0, peak: 0, burnT: 0, outT: 0, steam: 0, water: null, seen: -1, job: { waits: 0 }, G: null, E: null, seed: (Math.round(x * 13) * 31 + Math.round(z * 7)) >>> 0 }; fires.set(key, F); }
    bySrc.set(obj, F); return F;
  }
  function clearFire(F) {
    for (const item of F.darkened || []) item.h.set(item.original);
    fires.delete(F.key);
  }
  ctx.bus?.on('game:loaded', () => {
    for (const F of fires.values()) clearFire(F);
    props.length = 0;
  });
  function gather(simDt) {
    for (const F of fires.values()) { F.tgt = 0; F.water = null; }
    const state = ctx.life?.dispatch?.fx, fx = state?.fires;
    // The dispatch effect disappears after 14s. A closed building keeps its
    // soot until repairs finish, including when loading partway through.
    if (state?.closures) for (const [id, c] of state.closures) {
      const f = c.fire;
      if (!f || !state.closed(id)) continue;
      const F = fireOf(f, f.x, f.z, id);
      F.managed = true; F.seen = frame;
      if(f.out)F.I=0;
      if (!F.burnT && f.age > 0) {
        F.burnT = Math.max(0, f.age - (f.outT || 0));
        F.I = f.out ? 0 : f.intensity;
        F.peak = Math.max(F.I, Math.min(1, F.burnT / 3));
        F.outT = f.out ? (fx?.includes(f) ? f.outT : LINGER) : 0;
      }
    }
    if (fx) for (const f of fx) {
      if (!Number.isFinite(f.x) || !Number.isFinite(f.z)) continue;
      if (f.out && f.placeId && state.closures && !state.closed(f.placeId)) continue;
      const F = fireOf(f, f.x, f.z, f.placeId || null, f.kind === 'open'); F.seen = frame;
      const I = f.out ? 0 : clamp(f.intensity ?? 1);
      if (I > F.tgt) F.tgt = I; if (f.water && !f.out) F.water = f.water;
    }
    if (synth) { const F = fireOf(synth, synth.x, synth.z); F.seen = frame; if (synth.I > F.tgt) F.tgt = synth.I; if (synth.water) F.water = synth.water; }
    if (frame % 20 === 0) { props.length = 0; for (const c of ctx.scene?.children || []) if (c.name === 'fire') props.push(c); }
    for (const p of props) {
      if (!p.parent || p.visible === false) continue;
      // The rescue prop outlives the hose. Do not reignite an extinguished
      // dispatch fire while the rescue dialogue is still playing.
      const ev = storyEventOf(p);
      if (ev?.data?.fx) continue;
      const F = fireOf(p, p.position.x, p.position.z); F.seen = frame;
      let I = p.userData?.intensity;
      if (I == null) I = ev ? 0.6 + 0.4 * clamp((ev.simT || 0) / 14) : 1;
      if (p.userData?.out) I = 0;
      if (I > F.tgt) F.tgt = I;
    }
  }
  const storyEventOf = (p) => { const act = ctx.story?._story?.events?.active; if (!act) return null; for (const ev of act.values()) if (ev.data?.fire === p) return ev; return null; };

  function step(F, simDt) {
    const live = F.seen === frame && F.tgt > 0.01;
    if (live) { F.I += (F.tgt - F.I) * (1 - Math.exp(-simDt * (F.tgt > F.I ? 0.9 : 0.6))); F.burnT += simDt; F.outT = 0; }
    else { F.I = Math.max(0, F.I - simDt * 0.3); if (F.I <= 0) F.outT += simDt; }
    if (F.I > F.peak) F.peak = F.I;
    F.steam += ((F.water ? 1 : 0) - F.steam) * (1 - Math.exp(-simDt * 0.7));
    if (F.seen !== frame && (F.managed || (F.I <= 0 && F.outT > AFTER))) clearFire(F);
  }

  // Darken only the cutaway's static handles. Their source canvases and
  // shared atlas entries stay pristine. Update in steps as the fire spreads.
  function damageRoom(F, strength) {
    const room = F.r.int, E = F.E, level = Math.round(strength * 8);
    if (F.room !== room) {
      F.room = room; F.level = -1; F.darkened = [];
      for (const h of room.hs) {
        const {x, z, tint = 0xffffff, glow = 1} = h.o;
        if (x < E.left || x >= E.right) continue;
        const shared = x === F.r.b.minX;
        if (shared && F.r.b.units?.length > 1) continue;
        let amount = shared ? .5 : .45;
        if (!shared) for (const seat of E.seats) {
          if (seat.thr < F.peak) amount = Math.max(amount, .87 - .105*Math.hypot(x-seat.x, z-seat.z));
        }
        F.darkened.push({h, original:{tint, glow}, amount});
      }
    }
    if (F.level === level) return;
    F.level = level;
    for (const {h, original, amount} of F.darkened) {
      h.set({tint: mixC(original.tint, 0x281e22, amount*level/8), glow: original.glow*(1-level/8)});
    }
  }

  // ── drawing ──
  function drawFire(F, T, view, U) {
    const r = F.r, E = F.E, I = F.I, wind = ctx.world?.weatherState?.wind ?? 0.3, wpx = 7 + wind * 26; // drift east, px/s
    const shown = r ? (r.h ? r.alpha : 0) : 1, cut = r?.int?.floor === 0 ? r.int.a : 0;
    const scorch = clamp(F.burnT / 14) * clamp(F.peak * 1.4) * (F.managed ? 1 : 1 - clamp((F.outT - AFTER + 90) / 90));
    const night = U.uGlowK.value;
    if (cut > .05) {
      damageRoom(F, scorch);
      if (scorch > .02 && E.right - E.left >= 3.5 && r.b.d >= 2.5) {
        const b = r.b;
        for (const [i, s] of E.seats.entries()) {
          if (F.peak <= s.thr) continue;
          const x = clamp(s.x, E.left + 1.75, E.right - 1.75);
          const z = clamp(s.z, b.minZ + 1.25, b.maxZ - 1.25);
          // Sort the debris behind furniture and feet, above the ground pass.
          put(asset(`fire:ash:${i%3}`, 'paintAsh', [i%3]), 0, x*PPM, z*PPM, b.minZ-.1, scorch*cut, 0xffffff, 0, !!s.v);
          put(asset(`fire:sc:24:${s.v}`, 'paintScorch', [24,s.v]), 0, x*PPM, b.minZ*PPM-2, b.minZ+.02, scorch*cut*.88);
        }
      }
    }
    // soot (behind the flames), charred roof
    if (scorch > 0.02 && shown > 0.05) {
      for (const s of E.scorch) if (F.peak > s.thr) put(asset(`fire:sc:${Math.min(24, s.w)}:${s.v}`, 'paintScorch', [Math.min(24, s.w), s.v]), 0, s.X, s.Y, r.z + 0.003, scorch * 0.9 * shown);
      // burnt-out rooms behind the glass once the flames have gone from them
      for (const w of E.wins) if (F.peak > w.thr + 0.1 && I < w.thr) put(asset(`fire:wb:${w.w}x${w.h}`, 'paintWindowBurnt', [w.w, w.h, 0]), 0, w.X, w.Y, r.z + 0.0035, clamp(scorch * 1.5) * shown, 0xffffff, 1);
      if (F.peak > 0.75 && F.I < 0.5) for (const q of E.roof) put(asset('fire:char', 'paintChar', [30, 14, 0]), Math.floor(T * 1.3) & 1, q.X, q.Y - 3, r.z + 0.004, scorch * shown, 0xffffff, 1.5);
    }
    if (I > 0.01) {
      // rooms on fire behind the glass, flames licking out and up the wall
      if (shown > 0.05) for (const w of E.wins) {
        if (I < w.thr) continue; const k = clamp((I - w.thr) * 4);
        put(asset(`fire:w:${w.w}x${w.h}`, 'paintWindowFire', [w.w, w.h, 0]), Math.floor(T * w.fps * 0.5 + w.ph * 4) & 3, w.X, w.Y, r.z + 0.004, shown * (k > 0.6 ? 1 : 0.6), 0xffffff, 1.6);
        if (I > w.flame) put(flame(w.kind, w.v), Math.floor(T * w.fps + w.ph * 8) & 7, w.X + (w.w >> 1), w.Y + Math.round(w.h * 0.55), r.z + 0.006, shown, 0xffffff, 2, w.flip);
      }
      // the door side
      const fa = r && F.E.side !== 'n' ? shown : 1;
      for (const f of E.front) if (I > f.thr) put(flame(f.kind, f.v), Math.floor(T * f.fps + f.ph * 8) & 7, f.X, f.Y, f.dz, fa, 0xffffff, 2, f.flip);
      if (shown > 0.05) for (const q of E.roof) if (I > q.thr) put(flame(q.kind, q.v), Math.floor(T * q.fps + q.ph * 8) & 7, q.X, q.Y, q.dz, shown, 0xffffff, 2, q.flip);
      // cut open (X-ray, or you are inside): fire on the floor and a smoky orange haze through the room
      if (cut > 0.05 && r) {
        for (const s of E.seats) if (I > s.thr) { const X = s.x * PPM, Y = s.z * PPM; put(flame(s.kind, s.v), Math.floor(T * s.fps + s.ph * 8) & 7, X, Y, s.z + 0.02, cut, 0xffffff, 2); }
        const b = r.b, wpx2 = Math.round((E.right-E.left) * PPM), rows = Math.ceil(b.d), sz = E.seats[0].z;
        for (let j = 0; j < rows; j++) {
          const z0 = b.minZ + j, lvl = Math.max(0, Math.min(3, Math.round(I * 3.2 - Math.abs(z0 + 0.5 - sz) * 0.25)));
          put(asset(`fire:hz:${wpx2}:${lvl}`, 'paintHaze', [wpx2, lvl]), Math.floor(T * 0.8 + j) & 1, Math.round(E.left * PPM), Math.round(z0 * PPM), Math.min(b.maxZ, z0 + 1) - 0.01, cut, 0xffffff, 1);
        }
      }
    }
    // smoke: puffs rise, grow and drift downwind; dark when it is fierce, pale steam under the hose, thin after
    const linger = I <= 0.01 ? clamp(1 - F.outT / LINGER) : 0;
    const dens = I > 0.01 ? 0.35 + 0.65 * I : linger * 0.35;
    if (dens > 0.02) {
      const P = asset('fire:puffs', 'paintPuffs'), dark = clamp(I * 1.3) * (1 - F.steam * 0.75);
      const tint = I > 0.01 ? mixC(0xe4e6ea, 0x4e4844, dark) : 0xa8a49e; // after: a thin pale grey thread
      let src = 0;
      for (const s of E.smoke) {
        const N = Math.round((I > 0.01 ? 10 + 22 * I : 3 + 6 * linger) * s.w), L = 7.5;
        for (let k = 0; k < N; k++) {
          const seed = F.seed + src * 977 + k * 131, off = hash(seed) * L, tt = T + off, cyc = Math.floor(tt / L), age = tt - cyc * L, u = age / L;
          const hh = hash(seed + cyc * 7919);
          const X = s.X + (hh - 0.5) * s.spread * (1 - u * 0.4) + age * wpx * (0.4 + u) + Math.sin(age * 1.3 + hh * 6) * 3;
          const Y = s.Y - age * (17 + hh * 6) - u * u * 14;
          const rad = 2 + u * (8 + 9 * I) + hh * 2; let si = 0; while (si < ART.PUFF_R.length - 1 && ART.PUFF_R[si] < rad) si++;
          const fi = si * 2 + (hh > 0.5 ? 1 : 0);
          const a = (I > 0.01 ? dens : linger * 0.8) * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45);
          const lit = I > 0.01 ? night * I * clamp(1 - u * 2.2) * (1 - F.steam) : 0; // firelit from below after dark
          put(P, fi, X, Y, s.dz + age * 0.3 + k * 0.0003, a, mixC(mixC(tint, 0xd8d6d2, u * 0.45 * (1 - F.steam)), 0xb0603a, lit * 0.75), 0);
        }
        src++;
      }
    }
    // sparks rising from the flames
    if (I > 0.15) {
      const Em = asset('fire:emb', 'paintEmbers'), em = I > 0.72 ? (E.emAll || (E.emAll = E.front.concat(E.roof))) : E.front, N = Math.round(6 + 14 * I);
      for (let k = 0; k < N && em.length; k++) {
        const seed = F.seed + 5000 + k * 71, Pd = 1.4 + hash(seed) * 1.3, tt = T + hash(seed + 1) * Pd, cyc = Math.floor(tt / Pd), age = tt - cyc * Pd, u = age / Pd;
        const h2 = hash(seed + cyc * 337), e = em[Math.floor(h2 * em.length) % em.length];
        const X = e.X + (hash(seed + cyc * 91) - 0.5) * 16 + Math.sin(age * 4 + h2 * 9) * 3 + age * wpx * 0.7, Y = e.Y - 20 - age * (24 + h2 * 22);
        put(Em, u < 0.3 ? 0 : u < 0.6 ? 1 : u < 0.85 ? 2 : 3, X, Y, (e.dz ?? r?.z ?? F.z) + 0.05, 1, 0xffffff, 2.5);
      }
    }
    // the hose: a stream of water arcing from the engine's monitor onto the fire, steam where it lands
    if (F.water && I > 0.005) {
      const w = F.water, tgt = E.front[0] || E.roof[0]; if (tgt) {
        const D = asset('fire:drops', 'paintDrops'), sx = w.x * PPM, sy = w.z * PPM - (w.y ?? 2) * VS, tx = tgt.X, ty = tgt.Y - 18;
        const dist = Math.hypot(tx - sx, ty - sy), arc = 18 + dist * 0.18, zs = w.z, zt = tgt.dz + 0.02, N = Math.max(20, Math.min(64, Math.round(dist / 2.5)));
        for (let k = 0; k < N; k++) { // a dashed jet: drops and streaks travelling along the arc, spreading as they fall
          const u = (k / N + T * 0.85 + hash(k + 3) * 0.015) % 1, j = hash(k * 13 + Math.floor(T * 6)) - 0.5, sp = u * u * 5;
          const X = sx + (tx - sx) * u + j * sp, Y = sy + (ty - sy) * u - arc * 4 * u * (1 - u) + j * sp * 0.6;
          put(D, k % 3 === 0 ? 1 : u > 0.85 ? 2 : 0, X, Y, u > 0.6 ? zt : zs + (zt - zs) * u, 1, 0xffffff, 0.9);
        }
        for (let k = 0; k < 10; k++) { const u = ((k / 10) + T * 2.3) % 1, a = hash(k * 5 + 1) * 6.28; put(D, 2, tx + Math.cos(a) * u * 14, ty + Math.sin(a) * u * 6 - u * 5, zt, 1 - u * 0.8, 0xffffff, 0.9); }
        const P = asset('fire:puffs', 'paintPuffs');
        for (let k = 0; k < 7; k++) { const L = 3, tt = T + k * L / 7, age = tt % L, u = age / L, hh = hash(k * 31 + Math.floor(tt / L)); put(P, Math.min(13, 4 + Math.floor(u * 8)), tx + (hh - 0.5) * 16 + age * wpx * 0.5, ty - age * 14, zt + 0.1 + age * 0.3, 0.85 * (1 - u) * clamp(I * 3), 0xf4f7fa, 0); }
      }
    }
    // light pools for fx/firelight.js: (x, z, radius m, strength), flickering on sim time
    // (after dark only: by day the pool is faint and drawing the light map for it alone cost ~1.3 ms GPU on the N95)
    if (I > 0.01 && nPools < 32 && night > 0.03) {
      const fl = 0.82 + 0.1 * Math.sin(T * 11.3 + F.seed) + 0.08 * Math.sin(T * 4.7 + F.seed * 0.3);
      for (const p of E.pools) { if (nPools >= 32) break; const o = nPools * 4; pools[o] = p.x; pools[o + 1] = p.z; pools[o + 2] = (3.5 + 6 * I) * p.r; pools[o + 3] = I * fl * (0.25 + 0.95 * night) * (1 - F.steam * 0.3); nPools++; }
    }
  }

  function update(dt, view, simDt=ctx.time?.simDt??0) {
    if (frame === 30) prefetch();
    frame++; n = 0; nPools = 0; stat.fires = 0; takes = 0;
    const t0 = performance.now(), U = ctx.pixel?.uniforms;
    gather(simDt);
    if (!fires.size) { ctx.pixel?.fx?.fireLight?.set(pools, 0); stat.sprites = 0; return; }
    const T = U?.uSimTime?.value ?? 0;
    const hw = view.W / (2 * view.zoom * PPM), hh = view.H / (2 * view.zoom * PPM), vx0 = (view.cam.x - hw) * PPM, vx1 = (view.cam.x + hw) * PPM, vy0 = (view.cam.z - hh) * PPM, vy1 = (view.cam.z + hh) * PPM;
    for (const F of fires.values()) {
      step(F, simDt); if (!fires.has(F.key)) continue; stat.fires++;
      if (F.r && !F.G && !F.job.done) { F.G = windowsFor(ctx, skin, F.r, F.job); if (F.G) F.E = null; }
      if (!F.E || (F.r && !F.Er && F.r.h)) { F.E = layout(F.r, F.G, F.x, F.z, F.seed); F.Er = !!F.r?.h; }
      const B = F.E.box; if (B.x1 < vx0 || B.x0 > vx1 || B.y1 < vy0 || B.y0 > vy1) continue;
      drawFire(F, T, view, U);
    }
    ctx.pixel?.fx?.fireLight?.set(pools, nPools);
    stat.sprites = n; stat.ms = performance.now() - t0;
  }
  // debug: state of every fire the view knows about
  const list = () => [...fires.values()].map((F) => ({ key: F.key, building: F.r?.b?.name || F.r?.b?.id || null, side: F.E?.side, I: +F.I.toFixed(2), peak: +F.peak.toFixed(2), burnT: +F.burnT.toFixed(1), outT: +F.outT.toFixed(1), steam: +F.steam.toFixed(2), water: !!F.water, windows: F.G ? F.G.wins.length : null }));
  return { update, stat, list, fires };
}
