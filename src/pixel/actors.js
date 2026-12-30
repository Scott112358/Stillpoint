// Dynamic binding: every frame, read the live state the logic already owns (player, NPCs, story figures,
// traffic, parked cars, bus, train, planes, boats, birds, pets, the cat, the focus ring) and submit sprites.
// Never writes gameplay state. Art comes through the skin (artlink.js): real painters or placeholders.
import { nurseryAsset } from './art/nursery.js';
import { umbrellaOpen } from '../npc/umbrella.js';
import { playerUmbrella } from '../player/umbrella.js';
import { characterFrames } from './characters.js';
import { elev } from './ground.js';
import { surface } from './fx/surfaces.js';
import { drawCycle, drawFlies } from '../pursuits/art.js';
import { characterLook, drawVillager } from './art/villager.js';
import { activityCue } from './art/housework.js';
import { makePlanes } from './planes.js';
import { drawWorkingVehicles } from './working-vehicles.js';
import { drawOrder } from './order.js';
import { Pix } from './art/buildings-kit.js';
import { drawRaidSigns } from './art/raid-signs.js';
import { drawKeepsakes } from './art/keepsakes.js';
import { drawMorsel } from './art/animal-contact.js';

function paperBag() {
  const P = new Pix(9, 11);
  P.rect(2, 0, 5, 5, '#63422b'); P.rect(3, 1, 3, 3, 0);
  P.rect(0, 3, 9, 8, '#643f28'); P.rect(1, 4, 7, 6, '#b6783f');
  P.rect(1, 4, 5, 5, '#efbd72'); P.hline(1, 4, 5, '#ffe4a4'); P.rect(2, 6, 3, 2, '#387463');
  return { canvas: P.toCanvas(), w: 9, h: 11, ax: 4, ay: 10 };
}

// A reclining patient has their own face and hair above the bedclothes,
// without a uniform cap, work coat or outdoor accessories.
function patientFace(ctx,n,x,y) {
  const look=characterLook(n.look,false,n.physical);
  Object.assign(look,{hat:null,coat:null,top:'#bcd9de',tie:null,bag:null,outfit:null,topStyle:'jumper'});
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,14,13);ctx.clip();
  ctx.translate(x+7,y+25);
  ctx.scale(.216,.216);
  drawVillager(ctx,look,{mood:'asleep',headOnly:true});
  ctx.restore();
}

// NPC sheet key: a restyle (econ/clothes-npc.js bumps npc.lookV when someone puts on new clothes) gets a new sheet;
// everyone else keeps the plain key, so nothing is repainted that has not changed
const npcKey = (n) => (n.lookV ? `npc:${n.id}~${n.lookV}` : `npc:${n.id}`);
export function makeActors(ctx, S, skin) {
  let playerT = 0;
  // The outdoor sun shadow slides away at low angles. Keep a tiny patch
  // under each pair of shoes, including in rooms and under street lamps.
  const contact=S.asset('people:contact',()=>{
    const p=new Pix(14,4);
    p.hline(2,0,10,'#41363c');p.hline(0,1,14,'#463840');p.hline(1,2,12,'#463840');
    p.hline(4,3,6,'#584747');
    return {canvas:p.toCanvas(),w:14,h:4,ax:7,ay:2};
  });
  const detailed=skin.useArt && ctx.qp('portraits','1')!=='0' ? characterFrames(S,ctx) : null;
  function resident(n,x,y,z,yaw,mode,t,o,full=false,player=false,umbrella=null) {
    // The mirror must not reveal a resident inside, even through an open
    // cutaway when part of the projected reflection lands on the street.
    const indoor=!o.sil || n.inside || (player&&ctx.world.playerIndoors) || ctx.rooms.indoorAt?.(n.position);
    o={...o,surface:indoor ? surface.interior : surface.walker};
    const child=n.caringFor;
    if(child){
      const type=child.age>=2?'toddler':n.inside?'crib':'pram';
      const a=S.asset('nursery:'+type+':'+(child.appearance.skin||'')+':'+(child.appearance.hairColor||''),()=>nurseryAsset(type,child));
      const side=Math.sin(yaw)<0?-1:1;
      S.draw(a,0,x+side*.84,elev(y),z+.13,{flip:side<0,bias:.06});
    }
    if(mode==='idle'||mode==='walk'||mode==='run'||mode==='carry'||mode==='talk'){
      S.draw(contact,0,x,elev(y),z,{bias:-.08,alpha:.55});
    }
    const frame=detailed?.draw(n,mode,yaw,t,player,umbrella,x,z);
    if(frame){S.draw(frame,0,x,elev(y),z,o);stat.people++;return;}
    const sheet=player?skin.player(n.appearance,!!umbrella):skin.person(npcKey(n)+(full?':full':'')+(umbrella?':rain':''),n.look,full,!!umbrella);
    person(sheet,x,y,z,yaw,mode==='recline'?'lie':mode,t,o);
  }
  const stat = { people: 0, vehicles: 0, animals: 0 };
  const planes = makePlanes(ctx, S, skin);

  function person(a, x, y, z, yaw, mode, t, o = {}) {
    const f = skin.personFrame(a, mode, yaw, t);
    S.draw(a, f.frame, x, elev(y), z, { flip: f.flip, ...o }); stat.people++;
  }
  function vehicle(model, color, kind, x, z, yaw, len, wid, y = 0, flash = false, glow = 1) {
    const f = skin.vehicleSprite(model, color, kind, len, wid, yaw, ctx.pixel?.uniforms?.uSimTime?.value ?? 0, flash);
    S.draw(f.a, f.frame, x, y, z, { flip: f.flip, glow, surface:kind==='boat' ? surface.boat : surface.body }); stat.vehicles++;
  }
  function animal(kind, tint, x, y, z, yaw, mode, t, size, raw) {
    const g=ctx.animalCare?.gesture;
    const contact=raw&&g?.animal.raw===raw;
    if(contact){
      yaw=Math.atan2(g.origin.x-x,g.origin.z-z);
      t=g.elapsed;
      mode=kind==='duck'?'dabble':kind==='pigeon'||kind==='gull'?'peck':g.kind;
    }
    const a = skin.animal(kind, tint, size,contact&&(kind==='dog'||kind==='cat'));
    const f = skin.animalFrame(a, mode, yaw, t);
    const waterbird=mode==='swim'||mode==='dabble' ? surface.waterbird : 0;
    S.draw(a, f.frame, x, Math.min(30, Math.max(0, y)), z, { flip: f.flip, surface:waterbird }); stat.animals++;
  }

  // perf: queue sheets in the paint worker before they come into view (paintpool.js): townsfolk and vehicles
  // within PRE m of the view by distance, and once, after boot, every townsperson's crowd sheet at low priority. Anything still unpainted when it appears is painted on the spot, as before.
  const PRE = 48; let pfN = 0, bg = false;
  const nearPlayer = (n, P) => P && Math.abs(n.position.x - P.x) < 14 && Math.abs(n.position.z - P.z) < 14;
  function prefetch(view) {
    const cx = view.cam.x, cz = view.cam.z, hw = view.W / (2 * view.zoom * 16), hh = view.H / (2 * view.zoom * 16);
    const out = (x, z) => Math.max(0, Math.abs(x - cx) - hw, Math.abs(z - cz) - hh); // metres outside the view
    const P = ctx.player?.position, L = ctx.life;
    if(!detailed)for (const n of ctx.npcs?.list || []) {
      if (!n.position || n.hidden) continue; const d = out(n.position.x, n.position.z);
      if (d < PRE) { skin.prefetchPerson(npcKey(n), n.look, false, d); if (n.chat || n.talkingToPlayer || nearPlayer(n, P)) skin.prefetchPerson(`${npcKey(n)}:full`, n.look, true, d + 1); }
      else if (!bg) skin.prefetchPerson(npcKey(n), n.look, false, 120 + d / 10); // background: after the buildings near the view
    }
    // vehicles: only the heading each one shows as it nears the view (a heading is small; no background flood:
    // on a 4-core N95 a busy worker slows the main thread, so background work stays small and finite)
    const veh = (v) => { if (v.active === false || v.x == null) return; const d = out(v.x, v.z); if (d < PRE + 30) skin.prefetchVehicle(v.model || v.kind, v.tint ?? v.color, v.yaw ?? 0, d); };
    if (L?.traffic) { for (const v of L.traffic.vehicles) veh(v); for (const v of L.traffic.parked || []) veh(v); }
    // Birds share a handful of sheets. Every pet has its own colour and
    // size, so start its 16-heading paint only as it approaches the view.
    if (!bg) for (const b of L?.birds?.animals || []) skin.prefetchAnimal(b.kind, null, undefined, 40);
    for (const p of L?.pets?.all || []) {
      const d = out(p.x, p.z);
      if (d < PRE + 40) skin.prefetchAnimal(p.kind, p.tint, p.scale, d);
    }
    bg = true;
  }
  // cheap CPU cull (also keeps art painting lazy: a sheet is painted the first time it comes into view)
  let R = { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 };
  const near = (x, z, m = 0) => x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m;
  function update(dt, view) {
    detailed?.begin();
    stat.people = stat.vehicles = stat.animals = 0;
    if (view) { const hw = view.W / (2 * view.zoom * 16) + 8, hh = view.H / (2 * view.zoom * 16) + 8; R = { x0: view.cam.x - hw, x1: view.cam.x + hw, z0: view.cam.z - hh - 4, z1: view.cam.z + hh + 34 }; }
    const sim = ctx.pixel?.uniforms?.uSimTime?.value ?? 0;
    if (skin.pool && view && pfN++ % 10 === 0) prefetch(view);
    drawRaidSigns(ctx,S,near);
    drawKeepsakes(ctx,S,near);
    // ── player (keeps moving inside the pause, so it animates on real time) ──
    const pl = ctx.player;
    if (pl?.position && pl.object3D?.visible !== false && !pl.poseOverride && !ctx.rooms.obscured(pl)) { // poseOverride: activities/ draws the player (showering, asleep...)
      const st = pl.state || 'idle'; playerT += dt;
      const mode = pl.sitting ? 'sit' : st === 'walk' ? 'walk' : st === 'carry' ? 'carry' : st === 'run' ? 'run' : st === 'down' ? 'lie' : 'idle';
      const cycle = ctx.pursuits?.cycling;
      const py = pl.position.y - (ctx.pixel?.floorLift?.(pl.position.x, pl.position.y, pl.position.z) || 0);
      const g=ctx.animalCare?.gesture;
      if(g){
        const a=g.animal.position;
        const facing=Math.atan2(a.x-pl.position.x,a.z-pl.position.z);
        resident(pl,pl.position.x,py,pl.position.z,facing,'kneel',playerT,{bias:.003,sil:2},true,true);
        if(g.kind==='feed')drawMorsel(S,g,pl.position,elev(py));
      }else resident(pl, pl.position.x, py + (cycle ? 0.36 : 0), pl.position.z, pl.rotY ?? 0, cycle ? 'sit' : mode, playerT, { bias: 0.003, sil: 2 },true,true,playerUmbrella(ctx));
      if (cycle) drawCycle(S, pl, elev(py), playerT);
      drawFlies(S, ctx, pl, pl.position, sim);
    }
    // ── townsfolk ──
    for (const n of ctx.npcs?.list || []) {
      const v=ctx.rooms.position(n);
      if(v) {
        if(!near(v.x,v.z) || !ctx.rooms.visible(n)) continue;
        const full=v.pose==='lie';
        if(v.operating){
          const a=S.asset('theatre:'+npcKey(n),()=>{
            const canvas=document.createElement('canvas');
            canvas.width=34;canvas.height=14;
            const c=canvas.getContext('2d'); c.imageSmoothingEnabled=false;
            c.fillStyle='#355868';c.fillRect(2,3,31,11);
            c.fillStyle='#e1ebdc';c.fillRect(1,1,12,11);
            patientFace(c,n,0,0);
            c.fillStyle='#508f92';c.fillRect(11,1,21,11);
            c.fillStyle='#83c0b4';c.fillRect(11,2,20,7);
            c.fillStyle='#c5e3d7';c.fillRect(11,1,2,10);c.fillRect(15,2,13,1);
            c.fillStyle='#65a89e';c.fillRect(16,7,8,1);c.fillRect(25,4,2,5);
            return {canvas,w:34,h:14,ax:17,ay:7};
          });
          S.draw(a,0,v.x,.96,v.z,{bias:.75});stat.people++;
        } else if(v.patient) {
          // The hospital beds run north-south. Keep the patient's own hair and face
          // above the quilt and sort the head just in front of the mattress.
          const a=S.asset('patient:'+npcKey(n),()=>{
            const canvas=document.createElement('canvas');
            canvas.width=14;canvas.height=13;
            const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
            patientFace(c,n,0,0);
            c.fillStyle='#d8ebee';c.fillRect(1,12,12,1);
            return {canvas,w:14,h:13,ax:7,ay:6};
          });
          S.draw(a,0,v.x,0.56,v.z-0.69,{bias:2});
          const b=n.caringFor;
          if(b)S.draw(S.asset('nursery:crib:'+b.appearance.skin+':'+b.appearance.hairColor,()=>nurseryAsset('crib',b)),0,v.x-1.37,.12,v.z+.56,{bias:1.5});
          stat.people++;
        } else if(!v.private) {
          const pose=v.pose==='lie' && v.activity==='reading'?'recline':v.pose;
          resident(n,v.x,v.y,v.z,v.yaw,pose,sim+(n.anim?.seed||0),{bias:0.03},full);
        }
        if (!v.private && !v.patient) drawFlies(S, ctx, n, v, sim);
        // The reading and desk cues belong to the household floor plan.
        // A worker at a till or saw should have both hands free.
        if(v.unit)activityCue(S,v,sim);
        continue;
      }
      if (n.hidden || n.extHidden || n.object3D?.visible === false || !n.position || !near(n.position.x, n.position.z) || ctx.rooms.obscured(n)) continue;
      const am = n.animMode || 'idle', sp = n.speed || 0;
      const mode = am === 'lie' || n.carried ? 'lie' : am === 'sitGround' ? 'kneel' : am === 'sit' ? 'sit' : sp > 2.6 ? 'run' : sp > 0.15 ? 'walk' : n.talkingToPlayer || (n.chat && !n.listening) ? 'talk' : 'idle';
      // crowd sheets are 'lite' (idle/walk/sit); the full sheet is painted only for someone who runs, talks or lies
      const umbrella = umbrellaOpen(n,ctx.world.weather) ? n.look.umbrella : null;
      const pose = mode === 'lie' || mode === 'sit' ? mode : !umbrella && n.gestureTemp?.g === 'wave' ? 'wave' : n.sheltering && sp < 0.15 ? 'shelter' : mode;
      const full = pose !== 'idle' && pose !== 'walk' && pose !== 'sit';
      resident(n, n.position.x, n.position.y, n.position.z, n.yaw ?? 0, pose, sim + (n.anim?.seed || 0) * 3, { sil: 1 },full,false,umbrella);
      drawFlies(S, ctx, n, n.position, sim);
      if(n.tableRun?.item||n.life?.counterMeal||n.pocket?.length)drawOrder(S,n,sim,elev(n.position.y));
      if (n.carryingBag && mode !== 'lie' && mode !== 'sit') {
        const swing = sp > 0.15 ? Math.sin(sim * 10) * 0.08 : 0;
        S.draw(S.asset('paper-bag', paperBag), 0, n.position.x - 0.34 + swing, elev(n.position.y) + 0.04, n.position.z, { bias: 0.005 });
      }
    }
    // ── story figures that are not NPCs ──
    for (const a of ctx.story?._story?.actors || []) {
      if (a.handle || !a.fig || a.object3D?.visible === false) continue;
      const p = a.position; if (!near(p.x, p.z) || ctx.rooms.obscuredAt(p)) continue; const ap = a.spec?.appearance || {};
      person(skin.person(`actor:${a.id}`, { ...ap, top: ap.top || ap.coat, hairColor: ap.hairColor || ap.hair }), p.x, p.y, p.z, a.object3D?.rotation?.y ?? 0, a.target ? 'walk' : 'idle', sim);
    }
    // ── traffic, parked cars, bus ──
    stat.vehicles += drawWorkingVehicles(ctx, S, near, sim, resident);
    const L = ctx.life;
    if (L?.traffic) {
      for (const v of L.traffic.vehicles) { if (v.active === false || v.x == null || !near(v.x, v.z, 8)) continue; vehicle(v.model || v.kind, v.tint ?? v.color, v.kind, v.x, v.z, v.yaw, v.len || 4.2, v.wid || 1.8, 0, !!v.emergency); }
      for (const v of L.traffic.parked || []) { if (v.active === false || !near(v.x, v.z, 8)) continue; vehicle(v.model || v.kind, v.tint ?? v.color, v.kind, v.x, v.z, v.yaw, v.len || 4.2, v.wid || 1.8, v.driven ? (v.y || 0) : 0, false, v.driven ? 1 : 0); }
    }
    const tr = L?.train;
    if (tr?.group?.visible && near(tr.x, tr.z, 40)) {
      vehicle('tram', null, 'train', tr.x, tr.z, tr.yaw, tr.vehicle.length, tr.vehicle.wid);
    }
    stat.vehicles += planes.drawAll(L?.airport?.planes, near, sim); // planes.js
    // boats: plain {model, x, z, yaw} records from life/boats.js
    for (const r of L?.boats?.list || []) if (near(r.x, r.z, r.pad)) vehicle(r.model, null, 'boat', r.x, r.z, r.yaw, r.len, r.wid);
    // ── birds, pets, the cat ──
    for (const b of L?.birds?.animals || []) {
      if (b.x == null || b.hidden || !near(b.x, b.z)) continue;
      const height = Math.min(30, Math.max(0, b.y ?? 0));
      if (ctx.pixel.statics.cut.coversRoom(b.x, b.z - height * ctx.pixel.uniforms.uVScale.value)) continue;
      const fly = b.mode && /fly|glide|flee|circle|soar|scatter|land/.test(b.mode);
      animal(b.kind, null, b.x, height, b.z, b.yaw ?? 0, fly ? 'fly' : b.mode === 'swim' ? 'swim' : 'idle', sim + (b.idx || 0) * 0.37,undefined,b);
    }
    for (const p of L?.pets?.all || []) { if (p.x == null || p.hidden || !near(p.x, p.z) || ctx.rooms.obscuredAt(p)) continue; const sp = p.moving ? p.speed : 0; animal(p.kind, p.tint, p.x, p.y ?? 0, p.z, p.yaw ?? 0, sp > 2.2 ? 'run' : sp > .05 ? 'walk' : p.pose === 'sit' ? 'sit' : p.pose === 'lie' ? 'lie' : 'idle', sim, p.scale,p); }
    const cat = ctx.world?.home?.cat;
    if (cat?.st && cat.visible !== false && near(cat.st.x, cat.st.z) && !ctx.rooms.obscuredAt(cat.st)) animal('cat', 0x3a3a3a, cat.st.x, elev((cat.st.y ?? 0) - (ctx.pixel?.floorLift?.(cat.st.x, cat.st.y ?? 0, cat.st.z) || 0)), cat.st.z, cat.st.yaw ?? 0, cat.st.state === 'walk' ? 'walk' : cat.st.pose === 'lie' ? 'lie' : cat.st.pose === 'sit' ? 'sit' : 'idle', sim, 1.15, cat.st);
    // ── focus ring under the thing E/F/G would act on ──
    const ring = ctx.player?.focusRing; // player/focusring.js state
    if (ring?.visible && ring.opacity > 0.12) {
      const r = Math.round(ring.scale * 4) / 4;
      const a = S.asset(`ring:${r}`, () => skin.ring(Math.max(0.35, r)));
      S.draw(a, 0, ring.x, elev(ring.y - 0.04 - (ctx.pixel?.floorLift?.(ring.x, ring.y, ring.z) || 0)), ring.z, { bias: -0.08 });
    }
  }
  return { update, stat };
}
