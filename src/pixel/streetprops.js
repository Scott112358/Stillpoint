import { clockSquare } from './art/clock-square.js';
// Street furniture the 3D world bakes into merged meshes, re-placed as sprites from plan data:
// hedges (W.hedges, connection-masked 1 m tiles), railings (W.railRuns), bus shelters (L.BUS_STOPS),
// traffic lights (life/signals.js state), café tables (dressing.js rule), A-boards (W.aBoards),
// festoons (W.festoons) and High Street bunting (dressing.js rule). Animated bits (bunting flutter,
// traffic-light phases) follow simDt, so they hold still in the pause.
import { elev } from './ground.js';
import { makeLazy } from './lazy.js';
import { Img, sprite } from './art/tiles-img.js';

// A low cutaway through the real dividing wall and four roof supports.
function shelterPlan() {
  const p=new Img(120,72);
  p.rect(2,31,116,10,'#255453');p.rect(3,32,114,7,'#dce6d5');
  p.rect(3,37,114,2,'#aecbbc');
  for(const x of [4,116])for(const z of [4,68]){
    p.rect(x-3,z-3,6,6,'#255453');p.rect(x-2,z-2,4,4,'#74a09c');
  }
  return sprite(p,60,36);
}

const PPM = 16, VS = 12;
const FLAGS = ['#e0503a', '#f0c040', '#3f7f8c', '#f4f1ea', '#5b8fd0', '#d070b0', '#8fa58a'];

// a sagging string between two 3D points, projected (3 flutter frames side by side); anchor = end A
function paintSpan(A, B, sag, kind, seed) {
  const pa = [A[0] * PPM, A[2] * PPM - A[1] * VS], pb = [B[0] * PPM, B[2] * PPM - B[1] * VS];
  const sagPx = Math.round(sag * VS);
  const x0 = Math.floor(Math.min(pa[0], pb[0])) - 4, y0 = Math.floor(Math.min(pa[1], pb[1])) - 2;
  const w = Math.ceil(Math.max(pa[0], pb[0])) - x0 + 5, h = Math.ceil(Math.max(pa[1], pb[1])) - y0 + sagPx + 9;
  const cv = document.createElement('canvas'); cv.width = w * 3; cv.height = h;
  const gc = kind === 'festoon' ? document.createElement('canvas') : null; if (gc) { gc.width = w * 3; gc.height = h; }
  const g = cv.getContext('2d'), gg = gc?.getContext('2d');
  const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), n = Math.max(2, Math.round(len)), step = kind === 'festoon' ? 6 : 7;
  for (let f = 0; f < 3; f++) {
    const ox = f * w;
    const P = (t) => [Math.round(pa[0] + (pb[0] - pa[0]) * t - x0), Math.round(pa[1] + (pb[1] - pa[1]) * t - y0 + sagPx * 4 * t * (1 - t))];
    g.fillStyle = '#3a3a3a';
    for (let i = 0; i <= n; i++) { const [x, y] = P(i / n); g.fillRect(ox + x, y, 1, 1); }
    let k = 0;
    for (let d = step / 2; d < len; d += step, k++) {
      const [x, y] = P(d / len);
      if (kind === 'festoon') { const c = ['#ffd27a', '#ff8a6a', '#9ad0ff', '#c8ff9a'][(k + seed) % 4]; g.fillStyle = '#fff'; g.fillRect(ox + x, y + 1, 1, 1); g.fillStyle = c; g.fillRect(ox + x, y + 2, 1, 1); gg.fillStyle = c; gg.fillRect(ox + x - 1, y + 1, 3, 3); continue; }
      const c = FLAGS[(k + seed) % FLAGS.length], sw = ((k + f) % 3) - 1;
      for (let j = 0; j < 4; j++) { g.fillStyle = j === 0 ? '#ffffff55' : c; const hw = 2 - Math.floor(j * 0.6); g.fillRect(ox + x - hw + (j > 1 ? sw : 0), y + 1 + j, hw * 2 + 1, 1); }
    }
  }
  const ax = Math.round(pa[0] - x0), ay = Math.round(pa[1] - y0);
  return { canvas: cv, glow: gc, w, h, ax, ay, frames: [0, 1, 2].map((f) => ({ x: f * w, y: 0, w, h, ax, ay })) };
}

export function makeStreetProps(ctx, S, skin) {
  const W = ctx.world?.W, L = ctx.layout, out = [], anim = [], lights = [];
  const lazy = makeLazy(); let n = 0;
  // queued: painted and added when its 64 m cell first nears the view; `then(handle)` runs after
  const add = (key, painter, o, then) => { n++; lazy.put(o.x, o.z, () => { try { const h = S.add(S.asset(key, painter), o); out.push(h); then?.(h); } catch (e) { console.warn('[pixel] prop', key, e.message); } }); };

  // ── hedges: 1 m cells, frame = mask of connected neighbours (N1 E2 S4 W8) ──
  const fountain=clockSquare(W,L,add);
  const cells = new Map(), key = (x, z) => x * 100003 + z;
  for (const r of W?.hedges || []) {
    for (let x = Math.round(r.minX); x < Math.max(Math.round(r.minX) + 1, Math.round(r.maxX)); x++) for (let z = Math.round(r.minZ); z < Math.max(Math.round(r.minZ) + 1, Math.round(r.maxZ)); z++) cells.set(key(x, z), { x, z, y: r.y || 0, tall: r.tall });
  }
  for (const c of cells.values()) {
    const m = (cells.has(key(c.x, c.z - 1)) ? 1 : 0) | (cells.has(key(c.x + 1, c.z)) ? 2 : 0) | (cells.has(key(c.x, c.z + 1)) ? 4 : 0) | (cells.has(key(c.x - 1, c.z)) ? 8 : 0);
    add(`hedge:${c.tall ? 1 : 0}`, () => skin.hedges(c.tall ? 1 : 0), { x: c.x + 0.5, z: c.z + 1, y: elev(c.y), frame: m });
  }

  // ── railings: 1 m tiles along axis-aligned runs; posts every ~2.4 m (the promenade sea rail is a landmark strip) ──
  const SEA_Z = L.SEA_Z ?? 262;
  for (const r of W?.railRuns || []) {
    const style = r.color === '#2a6f75' ? 'prom' : r.color === '#25332e' ? 'park' : 'iron';
    const dx = r.bx - r.ax, dz = r.bz - r.az, len = Math.hypot(dx, dz); if (len < 0.5) continue;
    if (style === 'prom' && Math.abs(dz) < 0.1 && Math.abs(r.az - SEA_Z) < 3) continue;
    const alongX = Math.abs(dx) >= Math.abs(dz), n = Math.max(1, Math.round(len));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = r.ax + dx * t, z = r.az + dz * t, y = elev(r.y || 0);
      if (alongX) { const post = i % 3 === 0; add(`rail_h:${style}:${post}`, () => skin.prop('railing_h', { style, post }), { x, z, y }); }
      else add(`rail_v:${style}`, () => skin.prop('railing_v', { style }), { x, z: z + 0.5, y });
    }
  }

  // ── bus shelters (world/props.js busShelter rule) ──
  for(const x of L.SHELTERS || []){
    const z=(L.PROMENADE.z0+L.SEA_Z)/2+2;
    add('prom:shelter-plan',shelterPlan,{x,z,y:0,ground:true});
  }
  const shelters=[];
  for (const b of W?.benchSeats || []) if (b.shelter) {
    const {x, z, rot} = b.shelter;
    // Keep the glass behind the seated occupants even on side-facing stops.
    add(`bus_shelter:${rot.toFixed(2)}`, () => skin.prop('bus_shelter', { rot }),
      { x, z, y:elev(b.y), bias: Math.abs(Math.sin(rot)) > .5 ? -1.6 : -.66 },
      h=>shelters.push({x,z,h,side:Math.abs(Math.sin(rot))>.5,open:false}));
  }

  // ── café tables (dressing.js) and A-boards ──
  const tables = [];
  const cafe = L.place?.('cafe'); if (cafe) for (const dx of [-7.5, 7.5]) tables.push([cafe.x + dx, cafe.z + cafe.d / 2 + 1.4, ['#2a7f86', '#f1ebde'][tables.length % 2]]);
  const pub = L.place?.('pub'); if (pub) for (const dz of [-6, 6]) tables.push([pub.x + pub.w / 2 + 2.6, pub.z + dz, '#2f5d46']);
  for (const [x, z, color] of tables) add(`cafe_table:${color}`, () => skin.prop('cafe_table', { color }), { x, z, y: 0 });
  for (const a of W?.aBoards || []) { try { const p = a.F.p(a.x, 0, 1.25); const seed = Math.floor((a.seed || 0) * 4); add(`a_board:${seed}`, () => skin.prop('a_board', { seed }), { x: p[0], z: p[2], y: 0 }); } catch {} }

  // ── festoons (promenade + pier) and High Street bunting: projected strings, flutter frames ──
  const span = (A, B, sag, kind, seed) => {
    const k = `span:${kind}:${A.map((v) => v.toFixed(1))}:${B.map((v) => v.toFixed(1))}`;
    const zf = Math.max(A[2], B[2]) + 0.2;
    add(k, () => paintSpan(A, B, sag, kind, seed), { x: A[0], y: A[1], z: A[2], bias: zf - A[2] }, (h) => { if (kind === 'bunting') anim.push({ h, ph: seed % 3 }); });
  };
  (W?.festoons || []).forEach((f, i) => span(f.a, f.b, f.sag ?? 0.8, 'festoon', i));
  const hz = L.PROLOGUE.crossingPoint.z, K = L.KERB_H ?? 0.15;
  if (hz != null) {
    const hs = (W?.lamps || []).filter((l) => l.r === 8 && Math.abs(Math.abs(l.z - hz) - 6.55) < 0.2 && Math.abs(l.x) < 230 && l.h === 5.0).sort((a, b) => a.x - b.x);
    // straight runs along each kerb, post to post in front of the shopfronts (the 3D town's diagonal
    // zig-zags read as long stray diagonals from above, so the pixel view does not copy them)
    for (const side of [-1, 1]) {
      const row = hs.filter((l) => Math.sign(l.z - hz) === side);
      for (let i = 0; i < row.length - 1; i++) { const a = row[i], b = row[i + 1]; if (b.x - a.x > 4 && b.x - a.x < 32) span([a.x, K + 4.35, a.z], [b.x, K + 4.35, b.z], 0.7, 'bunting', i + (side > 0 ? 50 : 0)); }
    }
  }

  // ── traffic lights: four corner poles per signalled junction, lamps follow the controller ──
  const sig = ctx.life?.traffic?.signals;
  const DEF = [{ sx: -1, sz: -1, axis: 'x', back: false }, { sx: 1, sz: -1, axis: 'z', back: true }, { sx: 1, sz: 1, axis: 'x', back: false }, { sx: -1, sz: 1, axis: 'z', back: false }];
  for (const c of sig?.list || []) {
    const J = c.J || c.junction || c; if (J?.x == null) continue;
    for (const d of DEF) add(`traffic_light:${d.back}`, () => skin.prop('traffic_light', { back: d.back }), { x: J.x + d.sx * 7, z: J.z + d.sz * 7, y: 0, frame: 0 }, (h) => lights.push({ h, c, axis: d.axis, f: -1 }));
  }
  const FR = { red: 0, red_amber: 1, green: 2, amber: 3 };

  let t = 0, last = -1;
  function update(dt, view, simStep=ctx.time?.simDt??0) {
    lazy.update(view);
    const P=ctx.observer?.target?.position || ctx.player?.position;
    for(const s of shelters){
      const open=!!(ctx.pixel?.xray || (P && Math.abs(P.x-s.x)<(s.side?1.25:2.5) &&
        Math.abs(P.z-s.z)<(s.side?2.55:1.35)));
      if(open!==s.open){s.open=open;s.h.set({frame:open?1:0});}
    }
    t += simStep;
    fountain?.(t);
    for (const l of lights) { let st = 'red'; try { st = l.c.stateFor(l.axis); } catch {} const f = FR[st] ?? 0; if (f !== l.f) { l.f = f; l.h.set({ frame: f }); } }
    const wind = ctx.world?.weatherState?.wind ?? 0.3, step = Math.floor(t * (1.5 + wind * 4));
    if (step !== last) { last = step; for (const a of anim) a.h.set({ frame: (step + a.ph) % 3 }); }
  }
  return { update, handles: out, lights, lazy, count: () => ({ placed: out.length, queued: n }) };
}
