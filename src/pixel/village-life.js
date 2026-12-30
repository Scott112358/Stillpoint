import { loftAccess } from './art/lofts.js';
import { basket, patio, curtain, lampPool, leaf } from './art/garden-life.js';
import { Pix } from './art/buildings-kit.js';

// Late summer on day 1. Seasons only affect the view, and follow time skips and reloads.
export const season = day => Math.floor((((day || 1) + 3) % 28) / 7);
export function atCurtain(n,v){
  return !!(v?.unit && !v.private && !v.patient && !v.operating && v.pose!=='lie' &&
    v.activity!=='sleep' && !n.hidden && !n.extHidden && !n.despawned && !n.life?.dead &&
    n.inside && n.at===v.unit.id && Number.isFinite(v.x) && Number.isFinite(v.z));
}
const tint = [0xffffff, 0xffffff, 0xc9dcf0, 0xf2ffdc];
// A backlit profile on the fabric. Keep this deliberately indistinct.
function curtainShadow(sitting){
  const h=sitting?7:10,P=new Pix(7,h),ink='#522b38';
  P.rect(2,0,3,4,ink);P.rect(1,1,5,2,ink);P.rect(3,3,2,2,ink);
  P.rect(1,5,5,h-5,ink);P.rect(0,6,7,h-6,ink);P.set(5,3,ink);
  return {canvas:P.toCanvas(),ax:0,ay:0,w:7,h};
}
export function treeSkin(S, skin, t, quarter) {
  const { kind, s, seed } = t;
  if ([3, 4, 'pine', 'palm'].includes(kind)) quarter = 0;
  const autumn = quarter === 1 ? 0.84 : quarter === 2 ? -1 : 0;
  const a = S.asset(`tree:${kind}:${s}:${seed}:${autumn}`, () => skin.tree(kind, s, seed, autumn));
  t.quarter = quarter; t.h?.remove();
  t.h = S.add(a, { x: t.x, z: t.z + (t.planter ? 0.01 : 0), y: t.planter ? 0.6 : 0, frame: a.frames.length > 1 ? t.f : 0, tint: tint[quarter] });
  t.evergreen = [3, 4, 'pine', 'palm'].includes(kind);
  return a.frames.length > 2;
}

export function villageLife(ctx, S) {
  const W = ctx.world?.W, L = ctx.layout, homes = new Map(), flats = new Map();
  for (const f of L.FLATS) {
    if (!flats.has(f.over)) flats.set(f.over, []);
    flats.get(f.over).push(f.id);
  }
  const lamps = (W?.lamps || []).filter((p, i) => p.r >= 6 && i % 3 !== 1 && !W.coll.blocked(p.x, p.z + 1.3, 0.65));
  const leaves = (W?.trees || []).filter(t => ![3, 4, 'pine', 'palm'].includes(t.kind));
  let last = -1, quarter, hour, rain, temperature;
  const figures=new Map();
  function update(sim, cx, cz, hw, hh) {
    const T = ctx.time, wet = ctx.world?.weatherState?.wet || 0;
    rain = ctx.world?.weatherState?.rain || 0;
    quarter = season(T.day); hour = T.hour; temperature = ctx.glass?.temperature ?? 16;
    const tick = Math.floor(T.worldSeconds / 15);
    figures.clear();
    const dusk=(ctx.pixel?.uniforms?.uGlowK?.value??0)>.17;
    if (tick !== last || dusk) {
      last = tick; homes.clear();
      for (const n of ctx.npcs?.list || []) {
        if (!n.home || n.despawned || n.life?.dead) continue;
        const v=ctx.rooms?.position(n), home=v?.unit?.id||n.home;
        const state = v?.unit ? (v.activity==='sleep' ? 1 : 2) :
          n.inside && n.at === home ? (n.goalBlock?.kind === 'sleep' ? 1 : 2) : 0;
        homes.set(home, Math.max(state, homes.get(home) || 0));
        if(dusk&&ctx.graphics?.level>=2&&!ctx.pixel.xray&&atCurtain(n,v))figures.set(home,v);
      }
    }
    const near = p => Math.abs(p.x - cx) <= hw && Math.abs(p.z - cz) <= hh + 5;
    if (wet > 0.08 && !(ctx.graphics?.level>0)) for (let i = 0; i < lamps.length; i++) {
      const p = lamps[i]; if (!near(p)) continue;
      const seed = i % 3, amount = Math.min(1, wet * 1.6 - seed * 0.18);
      if (amount < 0.08) continue;
      const a = S.asset('lamp-pool:' + seed, () => lampPool(seed));
      // Sort from the rear of the puddle so people always walk over it.
      S.draw(a, Math.floor(sim * (rain > 0.1 ? 6 : 1.2) + i) & 3, p.x, -2, p.z + 0.3, { alpha: amount, glow: 0.62 });
    }
    if (quarter === 1) for (let i = 0; i < leaves.length; i++) {
      const t = leaves[i]; if (!near(t)) continue;
      const seed = i % 3, a = S.asset('loose-leaf:' + seed, () => leaf(seed));
      const phase = (sim * (0.13 + seed * 0.02) + i * 0.618) % 1;
      if (phase < 0.8) {
        const u = phase / 0.8, dx = Math.sin(u * 11 + i) * 0.6 + u * 2.2 - 0.6;
        S.draw(a, Math.floor(phase * 28) % 3, t.x + dx, (1 - u) * 4.1, t.z + 0.4 + u);
      }
      for (let j = 0; j < 3; j++) S.draw(a, j % 2, t.x + Math.cos(i * 6 + j * 2) * 1.2, 0, t.z + 0.6 + j * 0.34);
    }
    for (const p of W?.patios || []) {
      if (!near(p)) continue;
      const a = S.asset('patio:' + p.kind + p.seed, () => patio(p.kind, p.seed));
      const f = rain > 0.1 || hour < 7 || hour >= 19 ? 3 : [0, 1, 2, 1][Math.floor(sim * 2 + p.seed) & 3];
      S.draw(a, p.kind === 'line' ? f : 0, p.x, 0, p.z);
    }
  }

  function prepare(r) {
    const b = r.b, m = r.meta, ids = [...(b.residences || []), ...(flats.get(b.placeId) || [])];
    if (b.placeId === 'nell_home') ids.push(b.placeId);
    const doors = ids.map(id => L.place(id)).filter(Boolean);
    const nearest = u => {
      const x = r.x + (u - m.ax) / 16;
      let best = null, d = Infinity;
      for (const p of doors) {
        const gap = Math.abs(p.entrance.x - x);
        if (gap < d) { d = gap; best = p.id; }
      }
      return best;
    };
    m.pots = m.chimneys.map(c => nearest(c.x));
    m.panes = doors.length ? m.curtains.map(c => ({ ...c, home: nearest(c.x + c.w / 2) })) : [];
    m.baskets = [];
    if (doors.length || ['cafe', 'bakery', 'pub', 'newsagent', 'chippy'].includes(b.placeId)) {
      for (const d of m.doors) {
        if (d.back) continue;
        const x = d.x + Math.round(d.w / 2) + 17;
        if (x > m.w - 14) continue;
        m.baskets.push({ x, y: d.y - Math.min(34, d.h), seed: Math.abs(Math.floor(d.x + r.seed)) % 6 });
      }
    }
  }
  function facade(r, at) {
    const m = r.meta;
    if (!m.pots) prepare(r);
    // The shop below keeps its own opening hours and window treatment.
    if (r.siteArt && r.b.flats) {
      const b=r.b, id=b.flats[0].id;
      const d=L.place(id).entrance;
      const a=S.asset('loft-door:'+b.placeId,()=>loftAccess(b.placeId));
      const x=b.placeId==='library'?b.minX:d.x;
      const z=b.placeId==='market'?b.maxZ:b.placeId==='library'?d.z:b.minZ;
      S.draw(a,0,x,0,z,{bias:b.placeId==='market' ? .004 : -2,glow:.4});
    }
    for (const c of m.panes) {
      const state = homes.get(c.home);
      if (state === undefined || (state !== 1 && ctx.pixel.uniforms.uGlowK.value<.18)) continue;
      const awake = state === 2;
      const a = S.asset(`cloth:${c.w}:${c.h}:${c.colour}:${awake}`, () => curtain(c.w, c.h, c.colour, awake));
      const [x, y, z] = at(r, c.x, c.y);
      S.draw(a, 0, x, y, z, { bias: 0.005 });
      const v=figures.get(c.home);
      if(awake&&c.w>=8&&c.h>=8&&r.mode==='full'&&v?.r===r){
        if(!!v.floor!==(m.ay-c.y-c.h>30) || Math.abs(z-v.z)>4.5 || Math.abs(x+c.w/32-v.x)>1.35)continue;
        const seated=v.pose==='sit'||c.h<11;
        const profile=S.asset('curtain-shadow:'+seated,()=>curtainShadow(seated));
        const dx=Math.min(c.w-7,Math.max(0,Math.round((v.x-x)*16-3)));
        S.draw(profile,0,x+dx/16,y-(c.h-profile.h)/12,z,{bias:.0055});
      }
    }
    if (quarter !== 2) for (const p of m.baskets) {
      const a = S.asset('basket:' + p.seed, () => basket(p.seed));
      const [x, y, z] = at(r, p.x, p.y);
      S.draw(a, 0, x, y, z, { bias: 0.006 });
    }
  }
  function heated(r, i, k) {
    const id = r.b.placeId;
    if (id === 'bakery') return hour >= 4 && hour < 16;
    if (id === 'cafe') return hour >= 6 && hour < 18;
    if (id === 'pub') return hour >= 11 || hour < 1;
    const present = homes.get(r.meta.pots[i]);
    if (present === 0) return false;
    const cold = [0.14, 0.41, 0.75, 0.27][quarter] + (16 - temperature) * 0.025;
    return k < cold + (hour < 9 || hour > 17 ? 0.17 : 0) + rain * 0.18 + (present === 2 ? 0.13 : 0);
  }
  return { update, facade, heated };
}
