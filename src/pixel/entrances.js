// Entrances: make every enterable building's way in obvious from the street (art/props-door.js paints the kit).
// Every position comes from logic: `ctx.world.enterables[].door` (the same door the interiors, NPC routines and the
// home's E prompt use) and the building record's footprint (statics.js). The facing is the footprint edge nearest
// that door; the kit sits at the door's wall point on that edge.
//   n / e / w doors (a wall the oblique view cannot show): a porch on the ground layer (step, mat, canopy or hood
//     seen from above), an A-board for shops and cafés, warm light spill at night.
//   s doors (painted on the façade): night spill, pot plants either side for homes, an A-board for shops.
//   every door: a proximity hint (pulsing outline round the doorway + a chevron bobbing toward it) that fades in
//     within ~4.5 m and never shows while the building is cut open or the player is indoors / in a vehicle.
// Nothing here has a collider; props are placed only on pavement-like ground, never on road or kerb cells.
//
// makeEntrances(ctx, S, skin, statics) -> { list, update(dt, view), audit() }
import { paintPorch, paintSpill, paintDoorHint, paintHintArrow } from './art/props-door.js';
import { hashStr } from './art/palette.js';
import { emergencyPath } from './art/emergency-door.js';
import {flatBell,workAccess} from './art/flat-bell.js';
import {nearWalk} from '../core/green.js';

const KIND = { cafe: 'cafe', pub: 'pub', home: 'home', residence: 'home', church: 'church', school: 'civic', library: 'civic', civic: 'civic', bank: 'civic', police: 'civic', hospital: 'civic', market: 'civic', station: 'civic' };
const AWN = ['#2a7f86', '#c2593b', '#2f6d4f', '#1f3a5f', '#7a2430', '#c98a2b'];
const WALKABLE = new Set(['pave', 'cobble', 'plaza', 'boardwalk', 'tarmac']);
const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
const ARROW = { n: 'down', s: 'up', e: 'left', w: 'right' };
const OUT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function makeEntrances(ctx, S, skin, statics) {
  const W = ctx.world, list = [];
  for (const e of W?.enterables || []) {
    const r = statics.recs.find((q) => q.b.placeId === e.id) || statics.recs.find((q) => q.b.residences?.includes(e.id))
      || statics.recs.find((q) => !q.b.landmark && e.door.x > q.b.minX - 1.6 && e.door.x < q.b.maxX + 1.6 && e.door.z > q.b.minZ - 1.6 && e.door.z < q.b.maxZ + 1.6);
    if (!r) continue;
    const b = r.b, dx = e.door.x, dz = e.door.z;
    const ed = { n: Math.abs(dz - b.minZ), s: Math.abs(dz - b.maxZ), w: Math.abs(dx - b.minX), e: Math.abs(dx - b.maxX) };
    const facing = Object.keys(ed).sort((p, q) => ed[p] - ed[q])[0];
    const wall = facing === 'n' ? { x: dx, z: b.minZ } : facing === 's' ? { x: dx, z: b.maxZ } : facing === 'e' ? { x: b.maxX, z: dz } : { x: b.minX, z: dz };
    list.push({ id: e.id, name: e.name, type: e.type, kind: KIND[e.type] || KIND[e.id] || 'shop', facing, door: { x: dx, z: dz }, wall, r, seed: hashStr('door:' + e.id), built: false, wait: 0, hint: 0, spill: null, porch: null });
  }
  const asset = (key, fn) => S.asset(key, fn);
  // The pixel API is published after installation. Resolve it at placement.
  const walkable = (x, z) => { const m = ctx.pixel?.ground?.matName?.(x, z); return !m || WALKABLE.has(m); };
  const clear = (x, z, rad) => walkable(x, z) && !(ctx.furniture?.near?.(x, z, rad) || []).length && !(ctx.world?.W?.aBoards || []).some((a) => { try { const p = a.F.p(a.x, 0, 1.25); return Math.hypot(p[0] - x, p[2] - z) < 3; } catch { return false; } });
  const at = (en, out, along) => { const [ox, oz] = OUT[en.facing]; return { x: en.wall.x + ox * out + (oz ? along : 0), z: en.wall.z + oz * out + (ox ? along : 0) }; }; // out: metres from the wall, along: metres along it
  const drawnDoor = (en) => { // the nearest front door painted on the façade (sprite px -> world x)
    const m = en.r.meta; if (!m?.doors?.length) return null; let best = null;
    for (const d of m.doors) { if (d.back) continue; const x = en.r.x + (d.x - m.ax) / 16; if (!best || Math.abs(x - en.door.x) < Math.abs(best.x - en.door.x)) best = { x, w: d.w, h: d.h }; }
    return best;
  };

  function build(en) {
    en.built = true;
    for(const f of ctx.layout?.FLATS||[])if(f.over===en.id){
      const title=f.name.match(/^Flat \d+/)?.[0].toUpperCase()||'FLAT';
      const [dx,dz]=OUT[en.facing],p=f.entrance;
      const bell=asset('flat-bell:'+title,()=>flatBell(title));
      S.add(bell,{x:p.x-dx*.78,z:p.z-dz*.78,y:0});
    }
    if(en.id==='hospital')S.add(asset('hospital:approach',emergencyPath),
      {x:en.wall.x,z:en.wall.z,y:0,ground:true});
    const st = en.r.meta?.style || {}, col = st.awning || (st.frame && lum(st.frame) > 0.12 ? st.frame : AWN[en.seed % AWN.length]); // near-black frames read as a hazard stripe
    const shopish = en.kind === 'shop' || en.kind === 'cafe';
    if (en.facing !== 's') {
      const side = en.facing === 'e' || en.facing === 'w', under = side && st.portico ? 30 : side && st.awning ? 20 : 0;
      en.under = under / 16;
      const a = asset(`porch:${en.id}`, () => paintPorch({ facing: en.facing, kind: en.kind, seed: en.seed, col, under }));
      en.porch = S.add(a, { x: en.wall.x, z: en.wall.z, y: 0, ground: true });
    } else if (en.kind === 'home') { // a pot plant either side of the front door
      const d = drawnDoor(en), x = d ? d.x : en.door.x;
      for (const s of [-1, 1]) { const p = { x: x + s * 1.05, z: en.wall.z + 0.32 }; if (!walkable(p.x, p.z)) continue; const a = asset(`tub:door:${s}`, () => skin.prop('tub', { color: s < 0 ? '#c96b7c' : '#e9c98f', seed: 3 + s })); S.add(a, { x: p.x, z: p.z, y: 0 }); }
    }
    if (shopish) { // an A-board on the pavement beside the door, on whichever side is free
      const out = (en.under || 0) + 1.35;
      const shared=ctx.layout?.FRONTAGES?.filter(a=>a.shared===en.id)
        .map(a=>[a.start,...(a.via||[]),a.end])||[];
      for (const s of en.seed & 1 ? [1, -1] : [-1, 1]) {
        const p=at(en,out,s*2.2);
        if(!clear(p.x,p.z,.9)||nearWalk(shared,p.x,p.z,1.75))continue;
        const a=asset(`a_board:${en.seed%4}`,()=>skin.prop('a_board',{seed:en.seed%4}));
        S.add(a,{x:p.x,z:p.z,y:0});
        break;
      }
    }
    const sw = en.facing === 's' ? Math.round((drawnDoor(en)?.w ?? 16) + 8) : 26;
    // The ground light belongs on the path beyond the canopy, clear of its stripes.
    const cover = en.porch ? (en.under * 16 || (shopish ? 14 : en.kind === 'home' ? 8 : 12)) : 0;
    const light = asset(`spill:${en.facing}:${sw}:${cover}`, () => paintSpill({ facing: en.facing, w: sw, cover }));
    en.spill = S.add(light, { x: en.wall.x, z: en.wall.z, y: 0, ground: true, glow: cover ? .22 : 1, alpha: 0 });
    en.spillA = 0;
    const d = en.facing === 's' ? drawnDoor(en) : null;
    en.hintA = asset(`hint:${en.facing}:${d ? d.w + ':' + d.h : ''}`, () => paintDoorHint({ facing: en.facing, w: d?.w, h: d?.h }));
    en.hintX = d ? d.x : en.wall.x;
  }
  const arrows = {}; let t = 0;
  function update(dt, view) {
    t += dt; if (!view || !skin.useArt) return;
    const P = ctx.player?.position, inside = W?.playerIndoors, busy = !!(ctx.player?.driving || ctx.player?.riding);
    const hw = view ? view.W / (2 * view.zoom * 16) + 24 : 1e9, hh = view ? view.H / (2 * view.zoom * 16) + 24 : 1e9;
    workAccess(ctx,S,view,hw,hh);
    for (const en of list) {
      if (!en.built) {
        if (Math.abs(en.wall.x - view.cam.x) > hw || Math.abs(en.wall.z - view.cam.z) > hh) continue;
        if (!en.r.meta && en.wait++ < 90) continue; // wait for the building's paint (its awning colour, drawn door)
        try { build(en); } catch (e) { console.warn('[pixel] entrance', en.id, e.message); continue; }
      }
      // the porch and spill lie outside the footprint, so they stay while the building is cut open (they show
      // where you came in); only the hint gives way to the cutaway
      const open = en.r.mode === 'open' || en.r.mode === 'ghost';
      // proximity hint (real time: it is UI, so it still works while time is stopped)
      const dist = P ? Math.hypot(P.x - en.door.x, P.z - en.door.z) : 1e9;
      // The illuminated emergency canopy and arrows on the path already
      // mark the opening. No second flashing outline or overlapping arrows.
      const want = !P || inside || busy || open || ctx.pixel?.xray || en.id==='hospital' ? 0 : Math.max(0, Math.min(1, (5 - dist) / 1.6));
      en.hint += (want - en.hint) * Math.min(1, dt * 6); if (en.hint < 0.02 && want === 0) en.hint = 0;
      if (en.hint > 0 && en.hintA) {
        const a = Math.round(en.hint * 8) / 8, f = Math.floor(t * 2.4) & 3;
        if (en.facing === 's') S.draw(en.hintA, f, en.hintX, 0, en.wall.z + 0.06, { alpha: a, glow: 0 });
        else S.draw(en.hintA, f, en.wall.x, 0, en.wall.z, { alpha: a, glow: 0, bias: -2.5 }); // a ground decal: people stand over it
        // the chevron points the way in from just beyond the mat (or the front step for s) and gives way once
        // the player is standing at the door, so it never sits on top of them
        const aa = Math.round(a * Math.max(0, Math.min(1, (dist - 0.9) / 0.9)) * 8) / 8, dir = ARROW[en.facing];
        if (aa > 0) {
          const ar = arrows[dir] ||= S.asset('hint:arrow:' + dir, () => paintHintArrow(dir));
          const [ox, oz] = OUT[en.facing], o = en.facing === 's' ? 1.15 : 1.55 + (en.under || 0); // tip just beyond the step / mat
          S.draw(ar, Math.floor(t * 5) & 3, (en.facing === 's' ? en.hintX : en.wall.x) + ox * o, 0, en.wall.z + oz * o + 0.02, { alpha: aa, bias: -2.5 });
        }
      }
    }
  }
  // door-position audit: logic door vs the door the façade paints (s), or the kit's wall point (n/e/w)
  function audit() {
    return list.map((en) => {
      const d = en.facing === 's' ? drawnDoor(en) : null;
      return { id: en.id, name: en.name, facing: en.facing, door: [+en.door.x.toFixed(2), +en.door.z.toFixed(2)], wall: [+en.wall.x.toFixed(2), +en.wall.z.toFixed(2)], drawn: d ? +d.x.toFixed(2) : en.facing === 's' ? (en.r.meta ? 'none' : 'not painted yet') : 'kit', dx: d ? +(d.x - en.door.x).toFixed(2) : null, built: en.built };
    });
  }
  return { list, update, audit };
}
