// Short-lived marks in the presentation layer. Sample travelled distance,
// never spawn a trail when a resident teleports or a streamed actor returns.
import { Pix } from '../art/buildings-kit.js';
import { M } from '../groundmap.js';
import { season } from '../village-life.js';

// In the jar the thermometer reads 11 °C on a clear night, 8 in rain
// and 6 in a gale. Allow faint condensation at the winter night minimum.
export function vapour(ctx) {
  const temp=ctx.glass?.temperature??16;
  return temp<=8 ? .84 : temp<=11 && season(ctx.time?.day)===2 ? .52 : 0;
}

function paint(kind){
  const w=18,h=16,n=8,P=new Pix(w*n,h),frames=[];
  for(let i=0;i<n;i++){
    const cx=i*w+9;
    frames.push({x:i*w,y:0,w,h,ax:9,ay:11});
    if(kind==='breath'){
      for(let j=0;j<4;j++){
        const y=10-Math.round(i*.88+j*.67),x=cx+Math.round(Math.sin(i*.63+j*1.8)*i*.56);
        P.rect(x-1,y,2+(i>>2),1+(j&1),'#d3dcef');
        P.set(x+1,y-1,'#f1f7fc');
      }
    }else if(kind==='spray'){
      for(const s of [-1,1]){
        P.set(cx+s*(i+1),10-Math.round(Math.sin(i*.39)*5),'#d1f1ee');
        P.set(cx+s*Math.round(i*.56),10-Math.round(Math.sin(i*.36)*3),'#f6faff');
        P.hline(cx+s*Math.round(1+i*.8)-1,11,3,'#b8dbdf');
      }
    }else{
      const sn=Math.sin(i*Math.PI/4),cs=Math.cos(i*Math.PI/4);
      for(let x=-1;x<=1;x++)for(let z=-2;z<=2;z++){
        if(z===-1||Math.abs(x*z)===2)continue;
        P.set(cx+Math.round(cs*x+sn*z),10+Math.round(cs*z-sn*x),z===2?'#46565a':'#263139');
      }
    }
  }
  return {canvas:P.toCanvas(),frames,w,h,ax:9,ay:11};
}

const MAX=100;
export function makeFootfalls(ctx,px){
  const S=px.sprites,marks=Array.from({length:MAX},()=>({end:-1}));
  const stats={marks:0,indoors:0,sprays:0,breaths:0};
  let index=0,last=new WeakMap(),active=false;
  const asset=kind=>S.asset('weather:'+kind,()=>paint(kind));
  return {stats,update(level){
    const sim=px.uniforms.uSimTime.value, wet=px.uniforms.uWet.value;
    const cold=vapour(ctx);
    stats.marks=stats.indoors=stats.sprays=stats.breaths=0;
    if(!level || !(wet>.08 || cold)){
      if(active){for(const m of marks)m.end=-1;last=new WeakMap();active=false;}
      return;
    }
    active=true;
    const {cam,RW,RH}=px.view,dx=RW/32+2,dz=RH/32+3;
    const near=p=>p && Math.abs(p.x-cam.x)<dx && Math.abs(p.z-cam.z)<dz;
    const rain=px.uniforms.uWeather.value.x;
    function track(a,p,tyre=false,room=null){
      if(!near(p))return;
      let t=last.get(a);
      if(!t){t={x:p.x,z:p.z,stamp:sim,side:1,charge:0};last.set(a,t);}
      const age=sim-t.stamp;t.stamp=sim;
      const x=p.x-t.x,z=p.z-t.z,d=Math.hypot(x,z);
      if(!tyre&&!room&&cold&&stats.breaths<(level*6)){
        const phase=(sim*.41+(a.id?.length||1)*.398+Math.abs(p.x*.06))%1;
        if(phase<.32){
          const f=Math.floor(phase*25),yaw=a.yaw??a.rotY??0;
          S.draw(asset('breath'),f,p.x+Math.sin(yaw)*(.34+phase)+phase*.47,1.48+phase,p.z,
            {bias:.12,alpha:cold*(1.-phase*2.4)});stats.breaths++;
        }
      }
      if(age>.35 || age<0 || d>(tyre?4:2.2)){t.x=p.x;t.z=p.z;t.charge=0;return;}
      if(room)t.charge=Math.max(0,t.charge-age*.08);
      if(d<(tyre?.78:.48))return;
      t.x=p.x;t.z=p.z;
      if(wet<=.08)return;
      const mat=px.ground.matAt(p.x,p.z);
      if(!room && !((mat>=M.pave&&mat<=M.tarmac)||mat===M.dirt||mat===M.wetsand))return;
      if(room && t.charge<.14)return;
      if(!room)t.charge=wet;
      const u=x/d,v=z/d;
      t.side=-t.side;
      const spread=tyre?(p.wid||1.8)*.54:.105;
      const back=tyre?(p.len||4.2)*.31:.12;
      const m=marks[index++%MAX];
      m.x=p.x+spread*v*t.side-u*back;m.z=p.z-spread*u*t.side-v*back;
      m.frame=(Math.round(Math.atan2(u,v)*4/Math.PI)+8)%8;
      m.start=sim;m.tyre=tyre;m.end=sim+(tyre?.27:room?6:4.3/(1+rain));m.y=0;
      m.room=room;m.strength=t.charge;
      if(room)t.charge-=.25;
    }
    function walker(n){
      if(!n||n.carried||n.driving||n.riding||n.hidden||n.extHidden||n.sitting||n.poseOverride||n.object3D?.visible===false||
        !near(n.position)||n.position.y>.35||ctx.rooms.position(n))return;
      const room=ctx.rooms.indoorAt?.(n.position)||(n===ctx.player&&ctx.world.playerIndoors)||null;
      if(n!==ctx.player&&(n.inside||room))return;
      track(n,n.position,false,room);
    }
    if(!ctx.observer?.active)walker(ctx.player);
    if(level>=2)for(const n of ctx.npcs.list)walker(n);
    if(wet>.3){
      const traffic=ctx.life?.traffic;
      for(const v of traffic?.vehicles||[])if(v.active!==false)track(v,v,true);
      for(const v of traffic?.parked||[])if(v.driven)track(v,v,true);
    }
    if(wet<=.08)return;
    for(const m of marks){
      if(m.end<=sim||sim<m.start||!near(m))continue;
      const inside=ctx.rooms.indoorAt?.(m);
      if(m.room ? m.room!==inside||ctx.world.playerIndoors!==inside||ctx.observer?.active : inside)continue;
      if(!m.tyre && stats.marks<32*level){
        const alpha=.89*Math.min(wet,m.strength)*(m.end-sim)/(m.end-m.start);
        S.draw(asset('sole'),m.frame,m.x,0,m.z,{bias:-.62,alpha});stats.marks++;
        if(m.room)stats.indoors++;
      }
      const frame=Math.floor((sim-m.start)*29);
      if(!m.room && wet>.32 && frame<8){
        S.draw(asset('spray'),frame,m.x,.08,m.z,{bias:-.28,alpha:Math.min(1,wet*1.7)});stats.sprays++;
      }
    }
  }};
}
