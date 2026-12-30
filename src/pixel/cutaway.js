import { hospitalArea } from '../core/hospital-plan.js';
// Smallville-style cutaway for building records (statics.js). Three looks per building:
//   full   - the painted building
//   behind - the player is hidden behind it: the roof layer drops away (layers().roof) showing the rooms,
//            the façade stays, dithered if it still covers the player
//   open   - the player is inside it, or X-ray is on: building gone, interior shown instead (art/interiors.js
//            floor on the ground layer, north inner wall + rims + partitions, furniture sorted with people,
//            the cut front rim in front). Interiors paint lazily (one per frame, the player's own first).
// Everything fades with Bayer-dithered alpha; people hidden by any static sprite show as silhouettes
// (sprites.js), so nobody gets lost behind a tall building.
import { elev } from './ground.js';
import { displayPlaces, drawFamilyDisplays } from './art/keepsakes.js';
import { marketSlots, dressMarket } from './market-hall.js';
import { behindRoof, exposedRooms } from './room-shapes.js';

const PPM = 16;
export function makeCutaway(ctx, S, skin) {
  const displays=new Map();
  const openRooms=[];
  let xray = false, painted = 0;
  const ease = (a, b, dt) => { const k = 1 - Math.exp(-14 * Math.max(dt, 0.016)); const v = a + (b - a) * k; return Math.abs(v - b) < 0.06 ? b : v; };

  function layers(r) {
    if (r.lay !== undefined) return r.lay;
    r.lay = null;
    try {
      const L = skin.layers(r.b); if (!L) return null;
      const o = r.chunk.key;
      const id=r.b.id+(r.b.split?':split':'');
      const roof = S.asset(`roof:${id}`, () => L.roof, o), walls = S.asset(`walls:${id}`, () => L.walls, o);
      r.lay = { roof: S.add(roof, { x: r.x, z: r.z, y: 0, bias: 0.002, alpha: 0 }), walls: S.add(walls, { x: r.x, z: r.z, y: 0, bias: 0.002, alpha: 0 }), ar: 0, aw: 0 };
    } catch (e) { console.warn('[pixel] layers', r.b.id, e.message); }
    return r.lay;
  }
  function interior(r, floor) {
    if (r.int && r.int.floor === floor) return r.int;
    const changingFloor=r.int?.a>0;
    dropInterior(r);
    const I = skin.interior(r.b, floor); if (!I) { r.int = { floor, none: true, hs: [] }; return r.int; }
    const beds=(floor===2?r.b.flats:r.b.units)?.map(u=>u.beds+(u.extended?'up':'')).join('.')||'';
    const o = r.chunk.key, k = `int:${r.b.id}:${floor}:${beds}`, x0 = I.x0, z0 = I.z0, hs = [];
    const put = (name, src, at) => { try { hs.push(S.add(S.asset(`${k}:${name}`, () => src, o), { ...at, alpha: 0 })); } catch (e) { console.warn('[pixel] interior', name, e.message); } };
    // The converted bay cuts through just one part of the host roof. Reuse
    // the streamed exterior behind the floor without allocating another atlas page.
    const loft=floor===2 && (r.b.flats?.[0]?.loft || r.b.flats?.[0]?.attic);
    if(loft && r.h.asset)hs.push(S.add(r.h.asset,{x:r.x,z:r.z,bias:-r.b.d-.2,tint:0x9696a4,alpha:0,glow:0}));
    put('floor', { canvas: I.floor.canvas, w: I.floor.w, h: I.floor.h, ax: 0, ay: 0 }, { x: x0, z: z0, y: 0, ground: !loft });
    put('walls', { canvas: I.walls.canvas, glow: I.walls.glow, w: I.walls.w, h: I.walls.h, ax: 0, ay: I.walls.oy }, { x: x0, z: z0, y: 0, bias: 0.01 });
    // seats and beds sort behind whoever uses them: at their north edge (a long sofa or pew running north-south
    // would otherwise hide a sitter on its upper half)
    const stalls=(r.b.placeId==='market'||/^arcade[12]$/.test(r.b.placeId))&&!loft ? marketSlots(ctx,I) : [];
    let screen;
    I.furniture.forEach((f, i) => {
      if (f.kind==='tv' && r.b.placeId==='home' && floor===0 && f.glow) {
        // The glass stays dark when switched off, even after dusk. Use the
        // same screen pixels for the daytime picture and its night light.
        screen={asset:S.asset(`${k}:screen`,()=>({...f,canvas:f.glow}),o),x:x0+f.x,z:z0+f.z};
        f={...f,glow:null};
      }
      if(!stalls.some(s=>s.f===f))put(`f${i}`, f, { x: x0 + f.x, z: z0 + f.z, y: 0, bias: /chair|stool|sofa|bench|pew|bed|seat|clinic/.test(f.kind || '') ? -Math.max(0.45, (f.dz || 0) + 0.05) : 0 });
    });
    for(const s of stalls)delete s.f;
    put('front', { canvas: I.front.canvas, w: I.front.w, h: I.front.h, ax: 0, ay: I.front.ay }, { x: x0, z: z0 + (I.front.z ?? I.d), y: 0, bias: 0.01 });
    // The old storey is already gone. Fade only on entry, never through an
    // empty footprint when swapping plans on the staircase.
    const spans=exposedRooms(ctx.world,r.b,floor,(I.walls.oy||0)/PPM);
    r.int = { floor, hs, spans, a: 0, changingFloor, stalls, screen, lightPlan:I.lightPlan, displays:displayPlaces(I,floor===2?r.b.flats:r.b.units) }; painted++;
    return r.int;
  }
  function dropInterior(r) { if (r.int) { for (const h of r.int.hs) h.remove(); r.int = null; } }
  function drop(r) { dropInterior(r); if (r.lay) { r.lay.roof.remove(); r.lay.walls.remove(); } r.lay = undefined; }

  // metres the sprite rises north of its footprint around world x (meta.reach: px per 16 px sprite column)
  function reachAt(r, x) {
    const m = r.meta; if (!m) return r.b.h * 0.75; if (!m.reach) return m.over ?? r.b.h * 0.75;
    const k = Math.floor(((x - r.x) * PPM + m.ax) / 16); return Math.max(m.reach[k - 1] || 0, m.reach[k] || 0, m.reach[k + 1] || 0) / PPM;
  }
  function update(dt, recs, view) {
    displays.clear();
    openRooms.length=0;
    const watch = ctx.observer?.target, guest = ctx.rooms.position(watch), P = guest || watch?.position || ctx.player?.position;
    const inside = watch ? ctx.world?.isIndoors?.(P.x, P.z, P.y) : ctx.world?.playerIndoors;
    let budget = xray ? 3 : 1;
    const vis = view ? { x0: view.cam.x - view.W / (2 * view.zoom * PPM) - 4, x1: view.cam.x + view.W / (2 * view.zoom * PPM) + 4, z0: view.cam.z - view.H / (2 * view.zoom * PPM) - 4, z1: view.cam.z + view.H / (2 * view.zoom * PPM) + 30 } : null;
    for (const r of recs) {
      const b = r.b; if (!r.h || b.noCut) continue;
      let mode = 'full';
      const mine = guest ? guest.r === r : inside && (b.placeId === inside || b.residences?.includes(inside));
      // Public places can include paths and yards. Follow the same indoor
      // boundary as the walker, even in a connected wing or an observer view.
      const site=ctx.world?.interiors?.[b.placeId];
      const inFoot = !site && P && P.x > b.minX && P.x < b.maxX && P.z > b.minZ && P.z < b.maxZ;
      if (xray || mine || inFoot || hospitalArea(inside)&&hospitalArea(b.placeId)) mode = b.noInterior ? 'ghost' : 'open';
      else if(P&&behindRoof(P,site,b))mode='ghost';
      // behind: only where the sprite really reaches north of its footprint (towers, spires); fitted buildings
      // stay on their footprint (art/buildings-fit.js), so walking or driving past their north side never fades them
      else if (P && P.x > b.minX - 0.4 && P.x < b.maxX + 0.4 && P.z < b.maxZ && P.z < b.minZ && reachAt(r, P.x) > 0.5 && P.z > b.minZ - reachAt(r, P.x) - 0.4) mode = 'behind';
      const onScreen = !vis || !(b.maxX < vis.x0 || b.minX > vis.x1 || b.maxZ < vis.z0 || b.minZ - b.h > vis.z1);
      r.mode = mode;
      // targets
      let full = 1, roof = 0, walls = 0, int = 0;
      if (mode === 'ghost') full = b.landmark?.id==='shelter' ? 0 : 0.25;
      else if (mode === 'behind') {
        const L = layers(r);
        if (L && r.meta) {
          full = 0; roof = 0;
          // roof off: the rooms show through, the façade stays (dithered if it still hides the player)
          if (!b.noInterior && onScreen && (!r.int || r.int.floor !== 0) && budget-- > 0) interior(r, 0);
          if (r.int && !r.int.none) int = 1;
          const wTop = b.maxZ * PPM - (r.meta.ay - r.meta.facadeY), pFeet = P.z * PPM - elev(P.y) * 12, pHead = pFeet - 30;
          walls = pFeet > wTop && pHead < b.maxZ * PPM ? 0.4 : 1;
        } else full = 0.3;
      } else if (mode === 'open') {
        full = 0;
        const own = mine || inFoot;
        const selected=xray && ctx.rooms.upper && b.flats?.[0]?.loft && ctx.observer?.site?.loft===b.flats[0].id;
        const upstairs = selected || (guest?.r === r ? guest.floor === 2 : xray && ctx.rooms.upper && b.flats && !(own && watch));
        const floor = upstairs ? 2 : own && P.y > 2.4 ? 1 : 0;
        if ((!r.int || r.int.floor !== floor) && onScreen && (own || budget-- > 0)) interior(r, floor);
        if (r.int?.floor===floor && !r.int.none) int = 1; else if (onScreen) full = 1;
      }
      
      // ease and apply
      if (r.alpha !== full) {
        r.alpha = xray ? full : ease(r.alpha, full, dt);
        r.h.set({ alpha: r.alpha });
        if (!b.site) r.siteArt?.set({ alpha: r.alpha });
        r.alterationArt?.set({alpha:r.alpha});
      }
      if(onScreen&&r.alpha>0&&ctx.town?.market&&/^arcade[12]$/.test(b.placeId)){
        r.frontage??=[{id:b.placeId==='arcade1'?15:16,x:r.x,z:b.maxZ,outside:true}];
        dressMarket(ctx,S,r.frontage,r.alpha);
      }
      if (r.lay) {
        const ar = ease(r.lay.ar, roof, dt), aw = ease(r.lay.aw, walls, dt);
        if (ar !== r.lay.ar) { r.lay.ar = ar; r.lay.roof.set({ alpha: ar }); }
        if (aw !== r.lay.aw) { r.lay.aw = aw; r.lay.walls.set({ alpha: aw }); }
      }
      if (r.int && !r.int.none) {
        const ai = xray || r.int.changingFloor ? int : ease(r.int.a, int, dt);
        r.int.changingFloor=false;
        if(onScreen&&ai>0&&r.int.stalls.length)dressMarket(ctx,S,r.int.stalls,ai);
        const screen=r.int.screen;
        if(onScreen&&ai>0&&screen&&ctx.world.home?.life?.state.tv)
          S.draw(screen.asset,0,screen.x,0,screen.z,{bias:.01,alpha:ai});
        if (ai !== r.int.a) { r.int.a = ai; for (const h of r.int.hs) h.set({ alpha: ai }); }
        if(onScreen&&mode==='open'&&ai>0)for(const p of r.int.displays){
          p.alpha=ai;
          displays.set(p.id,p);
        }
        if(onScreen&&ai>0)openRooms.push(...r.int.spans);
        if (ai === 0 && int === 0 && !xray) dropInterior(r); // free the slots (assets stay packed until the chunk goes)
      }
    }
    drawFamilyDisplays(ctx,S,displays);
  }
  return {
    update, drop, openRooms,
    // Use the bird's projected position, as a high gull may be over the
    // street in world space while its wings cover the exposed living room.
    coversRoom(x,z) {
      for(const b of openRooms)if(x>b.minX-.65&&x<b.maxX+.65&&z>b.minZ-.4&&z<b.maxZ+.9)return true;
      return false;
    },
    get xray() { return xray; }, set xray(v) { xray = !!v; if (!xray) ctx.rooms.upper=false; },
    stats: () => ({ interiors: painted }),
  };
}
