// Projected pools share the low-resolution light map and its pixel-art dithering.
// Bounds are in plan metres, so light in one flat stops at the party wall.
import * as THREE from 'three';
import { PROJ } from './glsl.js';
import { smallLight } from '../art/garden-life.js';
import { makeWindows } from './windows.js';
import { roomLights } from './fixtures.js';
import { ROOM_MASK } from './room-mask.js';

const vertexShader = PROJ + `
in vec4 aPool; in vec4 aClip; in vec4 aTint;
out vec2 vOffset; out vec2 vLocal; flat out vec4 vClip; flat out vec4 vTint; flat out float vPool;
void main(){
  vOffset = position.xy * aPool.z;
  vLocal = aPool.xy + vOffset;
  vClip = aClip; vTint = aTint;
  vPool = aPool.w;
  if(vPool>0.) vOffset /= aPool.z;
  gl_Position = clipOf(texelOf(vec3(vLocal.x,0.,vLocal.y)));
}`;
const fragmentShader = `precision highp float;
${ROOM_MASK}
in vec2 vOffset; in vec2 vLocal; flat in vec4 vClip; flat in vec4 vTint; flat in float vPool;
layout(location=0) out highp vec4 colour;
void main(){
  float d;
  if(vPool>0.) {
    if(any(lessThan(vLocal,vClip.xy)) || any(greaterThan(vLocal,vClip.zw))) discard;
    d = length(vOffset);
  } else {
    vec2 f = vec2(sin(vTint.w),cos(vTint.w));
    float along = dot(vOffset,f);
    if(along < 0.) discard;
    bool beacon=vPool<0.;
    float side = dot(vOffset,vec2(f.y,-f.x)) / (beacon?.27+.135*along:.31+.38*along);
    d = length(vec2(along/(beacon?16.:5.4),side));
  }
  if(d>=1.|| (vPool<2.&&sheltered(vLocal))) discard;
  colour = vec4(.5 * vTint.xyz * (1.-smoothstep(0.,1.,d)),0.);
}`;

export function household(ctx) {
  const at = new Map();
  for (const n of ctx.npcs.list) {
    const room = ctx.rooms.position(n);
    const id = room?.unit?.id || (n.inside && n.at);
    if (!id) continue;
    const asleep = room ? room.activity === 'sleep' : n.goalBlock?.kind === 'sleep';
    at.set(id, Math.max(at.get(id) || 0, asleep ? 1 : 2));
  }
  const p = ctx.player;
  if (ctx.world.playerIndoors && p && !ctx.observer?.active)
    at.set(ctx.world.playerIndoors, Math.max(at.get(ctx.world.playerIndoors) || 0, p.sleeping ? 1 : 2));
  return at;
}

export function premises(ctx, id, at) {
  if (!id) return 0;
  if (id==='home'||ctx.rooms.addresses.has(id)) return at.get(id) === 2 ? 1 : 0;
  const open = ctx.lives?.service?.(id)?.open ?? ctx.econ?.isOpen?.(id);
  return open ? 1 : at.get(id) === 2 ? .53 : 0;
}

export function torch(ctx, n, lamps, level) {
  const player = n === ctx.player;
  if (n.inside || n.driving || n.riding || n.sitting || n.carried || n.hidden || n.extHidden ||
      n.onPhone || n.object3D?.visible === false || !n.position) return 0;
  if (player) {
    if (ctx.pursuits?.cycling || ctx.observer?.active || n.poseOverride ||
        !['walk','run'].includes(n.state) || !n.inventory.has('phone')) return 0;
  } else if (!(n.speed > .15) || ['lie','sit','sitGround'].includes(n.animMode) ||
      ctx.rooms.position(n) || ctx.rooms.obscured(n) || !ctx.phones?.has(n.id)) return 0;
  // Walking to the exit clears the schedule flag before reaching the wall.
  const id=ctx.rooms.indoorAt ? ctx.rooms.indoorAt(n.position) : player && ctx.world.playerIndoors;
  if(id && (player || (level ? level(id) : premises(ctx,id,household(ctx))))) return 0;
  let factor = 1;
  for (const p of lamps) {
    const d2 = (p.x-n.position.x)**2 + (p.z-n.position.z)**2;
    if (d2 < 9) return 0;
    if (d2 < 36) factor = Math.min(factor, (d2-9)/27);
  }
  return factor;
}

const amber = [1,.65,.30], warm = [1,.79,.55], white = [.83,.94,1], cool = [.61,.83,1];
const limit = 384;
export function makeLocalLights(ctx, px, scene, base, blend, lamps) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  for (const name of ['aPool','aClip','aTint'])
    g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g,new THREE.ShaderMaterial({glslVersion:THREE.GLSL3, vertexShader, fragmentShader, uniforms:base,...blend}));
  mesh.frustumCulled=false;
  scene.add(mesh);
  const stats = {rooms:0, entrances:0, gardens:0, phones:0,panes:0,beacons:0};
  const windows=makeWindows(px,scene,base,blend);
  const S = px.sprites;
  const all = [-1e4,-1e4,1e4,1e4];
  let count, night;
  function pool(type,x,z,r,tint,k,clip=all,yaw=null,scale=night) {
    if (count>=limit || k*scale<.01) return;
    const a=g.attributes;
    a.aPool.setXYZW(count,x,z,r,type==='rooms' ? 2 : yaw===null ? 1 : type==='beacons' ? -1 : 0);
    a.aClip.setXYZW(count,...clip);
    a.aTint.setXYZW(count,tint[0]*k*scale,tint[1]*k*scale,tint[2]*k*scale,yaw??0);
    count++; stats[type]++;
  }
  function glow(h,k) {
    if (!h || h.lightLevel===k) return;
    h.set({glow:k}); h.lightLevel=k;
  }
  function skylights(h,on) {
    const frame=on ? 1 : 0;
    if (h.o.frame!==frame) h.set({frame,glow:on ? .48 : 0});
  }
  function update(view, k, sun=0) {
    count=0; night=k;
    stats.rooms=stats.entrances=stats.gardens=stats.phones=stats.beacons=0;
    mesh.visible=false;
    const dx=view.W/(32*view.zoom)+8, dz=view.H/(32*view.zoom)+10;
    const near = (x,z) => Math.abs(x-view.cam.x)<dx && Math.abs(z-view.cam.z)<dz;
    if (night<=.01) {
      for (const {r} of ctx.rooms.sites || []) if (r.siteArt && r.b.flats) skylights(r.siteArt,false);
      for (const en of px.entrances.list) if (en.spillA) { en.spillA=0; en.spill.set({alpha:0}); }
      const visible=windows.update(view,sun);
      stats.panes=windows.count;
      let at;
      const level=id=>premises(ctx,id,at??=household(ctx));
      for(const r of px.statics.recs)if(r.h&&r.mode==='open'&&r.int?.a){
        const b=r.b;
        if (b.minX>view.cam.x+dx || b.maxX<view.cam.x-dx || b.maxZ<view.cam.z-dz || b.minZ>view.cam.z+dz)continue;
        roomLights(ctx,px,r,b.placeId||b.annex||b.serves,level,pool,night,sun,near);
      }
      return finish(visible);
    }
    const at=household(ctx);
    const level=id=>premises(ctx,id,at);
    const light=windows.update(view,sun,id=>level(id)*night);
    stats.panes=windows.count;
    for (const r of px.statics.recs) {
      if (!r.h) continue;
      const b=r.b;
      const lens=r.meta?.beacon;
      if(lens){
        const x=r.x+(lens.x-r.meta.ax)/16,z=r.z+(lens.y-r.meta.ay)/16;
        if(Math.abs(x-view.cam.x)<dx+16&&Math.abs(z-view.cam.z)<dz+16) {
          const angle=(px.uniforms?.uSimTime?.value??0)*.74;
          pool('beacons',x,z,16,[1,.94,.73],.64,all,angle);
          pool('beacons',x,z,2.6,warm,.36);
        }
      }
      if (b.minX>view.cam.x+dx || b.maxX<view.cam.x-dx || b.minZ>view.cam.z+dz+8 || b.maxZ<view.cam.z-dz) continue;
      const id=b.placeId||b.annex||b.serves;
      const active=level(id), clinical=['hospital','police','clinic'].includes(id);
      // Terraces share a single wall sprite. Individual curtain overlays
      // already light each occupied front, so don't illuminate its neighbours.
      const windows=b.units ? (b.units.every(u=>level(u.id)) ? .82 : 0) : active;
      glow(r.h,lens?1:windows); glow(r.lay?.walls,lens?1:windows);
      // The porch light keeps the path visible after the nave closes.
      // Its painted glass is three pixels west and nine north of the door.
      const porch=id==='church'&&ctx.world.interiors?.church?.bounds;
      if(porch&&r.alpha>0){
        const x=porch.minX-3/16,z=(porch.minZ+porch.maxZ)/2-9/16;
        pool('entrances',x,z,.62,amber,2.3*r.alpha);
        pool('entrances',x,z,2.4,warm,.48*r.alpha);
      }
      // Follow the upstairs household, independently of the business below.
      if (r.siteArt && b.flats) skylights(r.siteArt, night>.32 && level(b.flats[0].id));
      if (r.mode!=='open' || !r.int?.a) continue;
      roomLights(ctx,px,r,id,level,pool,night,sun,near);
      const units=r.int.floor===2 ? b.flats : b.units;
      const lamps=units?.[0]?.loft ? .65*level(units[0].id) : 0;
      for(const h of r.int.hs) glow(h,units ? (h.asset===r.h.asset ? 0 : lamps) : active);
      const home=id==='home'&&ctx.world.interiors?.home?.bounds;
      const {minX:x,minZ:z,maxX:X,maxZ:Z}=home||b;
      if (units) {
        for(const u of units) {
          const clip=[x+u.x0,z+u.z0-1.6,x+u.x1,z+u.z1];
          if (level(u.id)) pool('rooms',x+(u.x0+u.x1)/2,z+(u.z0+u.z1)/2,Math.max(4,(u.z1-u.z0)*.88),warm,.34,clip);
        }
      } else if (active && id!=='church' && id!=='school') {
        const nx=Math.ceil((X-x)/7), nz=Math.ceil((Z-z)/7);
        for(let i=0;i<nx;i++) for(let j=0;j<nz;j++)
          pool('rooms',x+(i+.5)*(X-x)/nx,z+(j+.5)*(Z-z)/nz,6.3,clinical?white:warm,(home?.31:.47)*active,[x,home?z:z-1.6,X,Z]);
        if(['cafe','pub','bakery'].includes(id))for(const h of r.int.hs){
          if(h.asset?.meta?.kind==='table')pool('rooms',h.o.x,h.o.z-.5,2.38,amber,.36*active,[x,z,X,Z]);
        }
      }
    }
    for (const [n,v] of ctx.rooms.residents) {
      if (!near(v.x,v.z) || !ctx.rooms.visible(n) || v.activity==='sleep') continue;
      const b=v.r.b, u=v.unit, reading=v.activity==='reading';
      pool('rooms',v.x,v.z-.45,reading?2.6:3.7,v.patient||v.operating||v.private?white:reading?amber:warm,
        v.patient ? .16 : .45,[b.minX+(u?.x0??0),b.minZ+(u?.z0??0)-1.6,b.minX+(u?.x1??b.w),b.minZ+(u?.z1??b.d)]);
    }
    for (const en of px.entrances.list) {
      if (!en.built || !near(en.wall.x,en.wall.z)) continue;
      // The A&E path is painted with permanent chevrons. Its two side
      // lights replace the generic central pool and yellow door decal.
      const emergency=en.id==='hospital';
      const k=level(en.id), a=emergency ? 0 : Math.round(k*night*16)/16;
      if (a!==en.spillA) { en.spillA=a; en.spill.set({alpha:a}); }
      glow(en.porch,k);
      if(k&&!emergency) pool('entrances',en.hintX,en.wall.z,3.6,amber,(en.porch ? .26 : .43)*k);
      if(k&&emergency)for(const side of [-1,1])
        pool('entrances',en.hintX+side*2.6,en.wall.z+1.1,4.1,amber,.30*k);
    }
    for (const [id,{r,unit:u,floor}] of ctx.rooms.addresses) {
      if (floor || !level(id)) continue;
      const x=r.b.minX+u.doorX, z=u.facing==='n' ? r.b.minZ-.45 : r.b.maxZ+.45;
      if (near(x,z)) pool('entrances',x,z,2.75,amber,.54);
    }
    for (const p of ctx.world.W.patios || []) {
      if (!near(p.x,p.z) || p.kind==='line' || at.get(p.home)!==2) continue;
      const x=p.x+1.5,z=p.z-.25;
      S.draw(S.asset('garden-lantern',()=>smallLight(false)),0,x,0,z,{bias:.05});
      pool('gardens',x,z,3,amber,.68);
    }
    function walker(n) {
      if (night<.42 || !n?.position || !near(n.position.x,n.position.z)) return;
      const k=torch(ctx,n,lamps,level);
      if (k<=.01) return;
      const yaw=n===ctx.player?n.rotY??0:n.yaw??0;
      const {x,y,z}=n.position, hand=x+Math.cos(yaw)*.27+Math.sin(yaw)*.15;
      S.draw(S.asset('phone-torch',()=>smallLight(true)),0,hand,y+.86,z+.05,{bias:.07,glow:k});
      pool('phones',hand,z,5.5,cool,.73*k,all,yaw);
    }
    walker(ctx.player);
    for (const n of ctx.npcs.list) walker(n);
    return finish(light);
  }
  function finish(light){
    mesh.visible=count>0;
    g.instanceCount=count;
    if(count) for(const a of [g.attributes.aPool,g.attributes.aClip,g.attributes.aTint]) {
      a.clearUpdateRanges(); a.addUpdateRange(0,count*4); a.needsUpdate=true;
    }
    return mesh.visible||light;
  }
  return {update,stats};
}
