// Mr Miggles: the player's cat. A chunky British Blue who lives at Flat 3. He wanders a
// small waypoint graph between his spots (sofa, windowsill, the bed upstairs, the fire,
// his bowl), naps, follows you about a bit, hops up beside you for the telly, and likes
// a stroke. Everything runs on ctx.time.simDt, so he freezes mid-step when time stops.
import * as THREE from 'three';
import { yieldAtHome } from '../animals/home-yield.js';

// waypoint graph (house-local x, z; level 0 ground / 1 upstairs)
const N = [[-0.5, 2.6, 0], [-1.9, 3.8, 0], [-0.4, 6.2, 0], [0.25, 3.6, 0], [1.4, 6.0, 0], [2.55, 6.0, 0], [2.6, 3.4, 0], [2.6, -0.65, 1], [1.6, -1.0, 1], [0.1, -1.15, 1], [-0.4, 1.0, 1], [-0.9, 2.2, 1], [-0.85, 1.5, 0], [-0.9, -0.9, 0], [1.6, -3.6, 0]];
const E = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 12], [3, 4], [2, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [12, 13], [13, 14], [1, 12]];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angD = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

export function makeCat(ctx, W) {
  const H = W.house; if (!H) return null;
  const { F, K } = H;
  const adj = N.map(() => []); for (const [a, b] of E) { adj[a].push(b); adj[b].push(a); }
  const wpos = (lx, ly, lz) => { const q = F.p(lx, ly, lz); return { x: q[0], y: q[1], z: q[2] }; };
  // spots: where he settles. node = graph node to approach from; perch = hop-up point (local)
  const SPOTS = {
    sofa: { node: 3, perch: [H.sofaCat.x, H.sofaCat.y, H.sofaCat.z], yaw: -Math.PI / 2, poses: ['loaf', 'sit', 'lie'] },
    sill: { node: 2, perch: [H.sill.x, H.sill.y, H.sill.z], yaw: 0, poses: ['sit', 'loaf'] },
    bed: { node: 11, perch: [H.bedCat.x, 2.8 + H.bedCat.y, H.bedCat.z], yaw: -Math.PI / 2, poses: ['lie', 'loaf'] },
    fire: { node: 1, at: [-1.95, 3.8], yaw: -Math.PI / 2, poses: ['loaf', 'lie', 'groom'] },
    bowl: { node: 14, at: [1.92, -4.05], yaw: Math.PI, poses: ['sniff'] },
  };

  const st = { x: 0, y: K, z: 0, yaw: 0, state: 'rest', pose: 'loaf', t: 6, path: [], speed: 0.75, spot: 'sofa', hop: null, petT: 0, followT: 0, look: null, fedT: 0, moving: false };
  const cat = { position: new THREE.Vector3(), visible: true, st, get spot() { return st.spot; } };
  const place = (name) => { const s = SPOTS[name]; const p = s.perch ? wpos(...s.perch) : wpos(s.at[0], 0, s.at[1]); st.x = p.x; st.y = p.y; st.z = p.z; st.yaw = F.rot + s.yaw; st.spot = name; st.state = 'rest'; st.pose = s.poses[0]; st.t = 20 + Math.random() * 30; st.path = []; };
  place('sofa');

  const nodeW = (i) => wpos(N[i][0], N[i][2] ? 2.8 : 0, N[i][1]);
  function nearestNode(x, z, level) { let b = 0, bd = 1e9; N.forEach((n, i) => { if (level != null && n[2] !== level) return; const w = nodeW(i); const d = (w.x - x) ** 2 + (w.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
  function route(from, to) { const prev = new Map([[from, -1]]); const q = [from]; while (q.length) { const c = q.shift(); if (c === to) break; for (const n of adj[c]) if (!prev.has(n)) { prev.set(n, c); q.push(n); } } const out = []; let c = to; while (c !== -1 && c !== undefined) { out.unshift(c); c = prev.get(c); } return out[0] === from ? out : [to]; }
  const levelOf = (y) => (y - K > 1.6 ? 1 : 0);
  function goTo(name, speed = 0.75) {
    const s = SPOTS[name]; const start = nearestNode(st.x, st.z, levelOf(st.y));
    const pts = route(start, s.node).map(nodeW);
    if (st.hop || (st.y - H.ground(st.x, st.z, st.y) > 0.2)) { const p0 = pts[0]; st.hop = { x0: st.x, y0: st.y, z0: st.z, x1: p0.x, y1: p0.y, z1: p0.z, t: 0, d: 0.45 }; pts.shift(); }
    if (s.at) pts.push(wpos(s.at[0], 0, s.at[1]));
    st.path = pts; st.goal = name; st.state = 'walk'; st.speed = speed;
  }
  function followPlayer() {
    const p = ctx.player?.position; if (!p) return;
    const lv = H.level(p.y); if (lv !== levelOf(st.y)) return;
    const start = nearestNode(st.x, st.z, lv), end = nearestNode(p.x, p.z, lv);
    const pts = route(start, end).map(nodeW);
    const dx = p.x - pts[pts.length - 1].x, dz = p.z - pts[pts.length - 1].z, d = Math.hypot(dx, dz);
    if (d > 1.2 && d < 3.5) pts.push({ x: p.x - dx / d * 0.9, y: p.y, z: p.z - dz / d * 0.9 });
    if (st.y - H.ground(st.x, st.z, st.y) > 0.2) { const p0 = pts[0]; st.hop = { x0: st.x, y0: st.y, z0: st.z, x1: p0.x, y1: p0.y, z1: p0.z, t: 0, d: 0.45 }; pts.shift(); }
    st.path = pts; st.goal = null; st.state = 'walk'; st.speed = 0.95; st.followT = 18;
  }
  function choose() {
    const h = ctx.time.hour, night = h >= 22 || h < 6.5; const pp = ctx.player?.position;
    const near = pp && view_inside() && Math.hypot(pp.x - st.x, pp.z - st.z) < 8 && H.level(pp.y) === levelOf(st.y);
    if (near && Math.random() < (night ? 0.08 : 0.3)) return followPlayer();
    const r = Math.random();
    const name = night ? (r < 0.55 ? 'bed' : r < 0.85 ? 'sofa' : 'fire') : h < 9 && st.fedT <= 0 ? 'bowl' : r < 0.3 ? 'sill' : r < 0.55 ? 'sofa' : r < 0.75 ? 'fire' : r < 0.88 ? 'bed' : 'bowl';
    if (name === st.spot && st.state === 'rest') { st.t = 15 + Math.random() * 20; st.pose = SPOTS[name].poses[Math.floor(Math.random() * SPOTS[name].poses.length)]; return; }
    goTo(name);
  }
  let view_inside = () => false;
  cat.bindView = (v) => { view_inside = () => v.inside; cat.view = v; };
  cat.pet = () => { st.petT = 4; st.look = ctx.player?.position || null; if (st.state === 'walk') { st.state = 'rest'; st.path = []; st.t = 6; } };
  cat.feed = () => { goTo('bowl', 1.4); };
  cat.joinSofa = () => {
    if (levelOf(st.y) === 1 || st.hop) { place('sofa'); st.pose = 'loaf'; st.t = 60; return; }
    goTo('sofa', 1.6);
  };
  cat.place = place;

  cat.update = () => {
    const sdt = ctx.time.simDt;
    if (sdt > 0 && !yieldAtHome(ctx, st, sdt)) {
      st.fedT -= ctx.time.worldDt || 0; st.moving = false;
      const intent=st.careIntent,pl=ctx.player?.position;
      if(pl&&!st.hop&&intent&&intent!=='idle'&&st.petT<=0&&st.goal!=='bowl'){
        const d=Math.hypot(st.x-pl.x,st.z-pl.z);
        if(intent==='flee'&&st.lastIntent!==intent)goTo(levelOf(st.y)?'sofa':'bed',1.85);
        else if(intent==='approach'&&d>1.45&&st.state==='rest')followPlayer();
        else if(intent==='stay'||intent==='watch'||(intent==='approach'&&d<=1.45)){
          // Looking up should not put a four-second stroke timer in front of following.
          st.yaw=Math.atan2(pl.x-st.x,pl.z-st.z);
          if(st.state==='walk'){st.state='rest';st.path=[];}
          st.pose='sit';st.t=Math.max(1,st.t);st.followT=0;
        }
      }
      st.lastIntent=intent;
      if (st.petT > 0) { st.petT -= sdt; st.pose = 'sit'; st.look = ctx.player?.position || null; }
      else if (st.hop) {
        const h = st.hop; h.t += sdt; const u = Math.min(1, h.t / h.d);
        st.x = h.x0 + (h.x1 - h.x0) * u; st.z = h.z0 + (h.z1 - h.z0) * u; st.y = h.y0 + (h.y1 - h.y0) * u + Math.sin(Math.PI * u) * 0.35;
        st.pose = 'air'; if (h.x1 !== h.x0 || h.z1 !== h.z0) st.yaw = Math.atan2(h.x1 - h.x0, h.z1 - h.z0);
        if (u >= 1) { st.hop = null; if (st.state === 'hopup') { st.state = 'rest'; const s = SPOTS[st.spot]; st.yaw = F.rot + s.yaw; st.pose = s.poses[Math.floor(Math.random() * s.poses.length)]; } }
      } else if (st.state === 'walk') {
        const tgt = st.path[0];
        if (!tgt) { arrive(); }
        else {
          const dx = tgt.x - st.x, dz = tgt.z - st.z, d = Math.hypot(dx, dz), stp = st.speed * sdt;
          if (d <= stp) { st.x = tgt.x; st.z = tgt.z; st.path.shift(); } else { st.x += dx / d * stp; st.z += dz / d * stp; }
          if (d > 0.01) st.yaw = st.yaw + angD(Math.atan2(dx, dz), st.yaw) * (1 - Math.exp(-10 * sdt));
          st.y = damp(st.y, H.ground(st.x, st.z, st.y + 0.3) ?? K, 14, sdt); st.moving = true; st.pose = 'stand';
        }
      } else if (st.state === 'rest') {
        st.t -= sdt; st.look = null;
        const pp = ctx.player?.position; if (pp && Math.hypot(pp.x - st.x, pp.z - st.z) < 2.5 && st.pose !== 'lie') st.look = pp;
        if (st.followT > 0) { st.followT -= sdt; if (pp && Math.hypot(pp.x - st.x, pp.z - st.z) > 3 && st.followT > 0) followPlayer(); }
        if (st.t <= 0) choose();
      }
    }
    // hidden above the cut (upstairs while you're downstairs) and while far away
    const cutY = cat.view?.cutY ?? 1e5; const cam = ctx.camera.position;
    cat.visible = st.y < cutY - 0.3 && (cam.x - st.x) ** 2 + (cam.z - st.z) ** 2 < 160 * 160;
    cat.position.set(st.x, st.y, st.z);
  };
  function arrive() {
    const s = st.goal && SPOTS[st.goal];
    if (!s) { st.state = 'rest'; st.t = 6 + Math.random() * 8; st.pose = 'sit'; st.spot = null; return; }
    st.spot = st.goal;
    if (s.perch) { const p = wpos(...s.perch); st.hop = { x0: st.x, y0: st.y, z0: st.z, x1: p.x, y1: p.y, z1: p.z, t: 0, d: 0.5 }; st.state = 'hopup'; }
    else { st.state = 'rest'; st.yaw = F.rot + s.yaw; st.pose = s.poses[Math.floor(Math.random() * s.poses.length)]; }
    st.t = st.goal === 'bowl' ? 12 : 25 + Math.random() * 50;
  }
  ctx.debug.cat = () => ({ x: +st.x.toFixed(2), y: +st.y.toFixed(2), z: +st.z.toFixed(2), state: st.state, pose: st.pose, spot: st.spot, path: st.path.length, visible: cat.visible });
  return cat;
}
