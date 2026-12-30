// One small plan per cutaway, dropped with the interior. The ceiling
// comes off in this view, so keep the actual fittings on visible walls.
import { Pix } from '../art/buildings-kit.js';
import { flameLight } from '../art/props-acts.js';

function sconce(cool) {
  const p=new Pix(9,11),g=new Pix(9,11),ink='#49382c';
  p.rect(2,1,5,10,ink); p.rect(3,2,3,8,cool?'#8699a0':'#bc8033');
  p.rect(1,2,7,6,ink); p.rect(0,3,9,4,ink);
  p.rect(1,3,7,4,cool?'#c5ebff':'#ffd786');
  p.rect(2,2,5,4,'#fffce2'); g.rect(1,3,7,4,cool?'#c5ebff':'#ffcf75');
  p.hline(2,0,5,cool?'#a9bbc0':'#d69741'); p.set(4,9,'#fedf93');
  return {canvas:p.toCanvas(),glow:g.toCanvas(),w:9,h:11,ax:4,ay:10};
}

export function fittings(ctx,r,id) {
  const {b,int}=r,{minX:x,minZ:z,maxX:X,maxZ:Z}=b;
  const units=int.floor===2?b.flats:b.units;
  const site=ctx.world.interiors?.[id]?.footprint||ctx.world.W?.interiors?.[id]?.footprint;
  const rooms=[];
  function add(l,t,h,f,key) {
    const clip=[l,t,h,f], fixtures=[];
    const nx=Math.ceil((h-l)/5.6),nz=Math.ceil((f-t)/5.6);
    const room={key,clip,fixtures};
    rooms.push(room);
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++) {
      const a=l+(i+.5)*(h-l)/nx,c=t+(j+.5)*(f-t)/nz;
      fixtures.push([a,c,5.4,1]);
    }
    // Partition fixtures sit on plaster rather than doorways or windows.
    function wall(a,c,raised) {
      if(a<=l+.3||a>=h-.3||c<t||c>f-1)return;
      const rack=id==='church'&&ctx.activities?.spots?.church?.candles;
      if(rack&&Math.abs(rack.x-a)<1.4&&Math.abs(rack.z-c)<1.4)return;
      if(raised&&int.lightPlan.windows?.some(w=>Math.abs(w.x+x-a)<.35+w.w/2))return;
      if(raised&&int.lightPlan.fittings?.some(w=>Math.abs(w.x+x-a)<.35+w.w/2))return;
      if(b.door&&Math.abs(b.door.x-a)<1&&Math.abs(b.door.z-c)<1)return;
      fixtures.push([a,c+.1,2.45,.92,raised?1.15:.12]);
    }
    if(!site&&t===z)for(let i=0;i<nx;i++)wall(l+(i+.5)*(h-l)/nx,z,true);
    for(const p of int.lightPlan.parts||[]) {
      const [a,,h,c]=p.r;
      if(h-a<3.4)continue;
      const n=Math.ceil((h-a)/6);
      for(let i=0;i<n;i++) {
        const u=a+(i+.5)*(h-a)/n;
        if(!p.gaps?.some(g=>g[0]-.4<u&&g[2]+.4>u))wall(u+x,c+z,false);
      }
    }
    for(const s of int.hs) {
      const k=s.asset?.meta?.kind;
      if(k!=='lamp'&&k!=='cabinet'&&k!=='desk'&&k!=='workstation')continue;
      const a=s.o.x,c=s.o.z-.45;
      if(a>l&&a<h&&c>t&&c<f)fixtures.push([a,c,2.65,k==='lamp'?1.4:.53]);
    }
  }
  if(units)for(const u of units)add(x+u.x0,z+u.z0,x+u.x1,z+u.z1,u.id);
  else if(site)for(const a of site)add(a.minX,a.minZ,a.maxX,a.maxZ,id);
  else if(id==='home')add(x+4.75,z+2.25,x+11.25,Z,id);
  else add(x,z,X,Z,id);
  return rooms;
}

export function roomLights(ctx,px,r,id,level,pool,night,sun,near) {
  if(!r.int.lightPlan)return;
  const clinical=['hospital','ward','physio','clinic'].includes(id);
  const cool=clinical||['police','office','school'].includes(id);
  const tint=cool?[.84,.94,1]:[1,.85,.64];
  const plan=r.int.fittings??=fittings(ctx,r,id);
  for(const {key,clip,fixtures} of plan) {
    const open=level(key);
    if(!open)continue;
    const site=id==='church'||id==='school';
    const k=(.25-.087*sun+(site?.19:-.14)*night)*r.int.a*(.7+.3*open)*(clinical?.72:1);
    for(const [x,z,radius,power,mount] of fixtures){
      if(!near(x,z))continue;
      pool('rooms',x,z,radius,tint,k*power,clip,null,1);
      if(mount&&px.sprites?.draw){
        const asset=px.sprites.asset('wall-light:'+cool,()=>sconce(cool));
        px.sprites.draw(asset,0,x,mount,z,{alpha:r.int.a,bias:.04,glow:.42});
      }
    }
  }
  if(id==='church'){
    const rack=ctx.activities?.groups?.pubchurch?.votives, n=rack?.lit();
    if(!n)return;
    const t=px.uniforms?.uSimTime?.value||0;
    const pulse=.96+.05*Math.sin(9*t)+.04*Math.sin(16*t);
    const clip=plan.find(({clip:[l,t,h,f]})=>rack.x>=l&&rack.x<=h&&rack.z>=t&&rack.z<=f)?.clip;
    pool('rooms',rack.x,rack.z-.68,1.5+Math.sqrt(n)*.28,[1,.56,.16],pulse*(.18+.045*Math.sqrt(n)),clip,null,1);
    // The tall wicks project *above* the floor clip. A tight halo
    // follows just their visible tips, even in shaded daytime rooms.
    const candles=ctx.activities.state?.candles;
    for(let i=0; candles&&i<12;i++)if(candles[i]>ctx.time.worldSeconds){
      const tip=flameLight(i);
      pool('rooms',rack.x+tip.x,rack.z+tip.z,.30,[1,.34,.045],.83*pulse,undefined,null,1);
    }
  }
}
