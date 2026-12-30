// Choose kerb bays on the road graph. Only moving cars consume traffic
// pool slots. The household keeps its single car, colour and bay between trips.
import {moveLat} from './lateral.js';
import {nearLoadingBay} from '../core/loading-bays.js';

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const colours=[0x335776,0x853c46,0x73907d,0xd0cec9,0x4f5559];

function foot(ctx,at,skip,pickup=false) {
  // The lane centre is 3 m from the road centre and a bay is 1.95 m further out.
  const s=Math.sin(at.yaw),c=Math.cos(at.yaw);
  // Leave space for a caller to stand slightly off the marker without
  // obstructing the approaching vehicle’s pedestrian safety envelope.
  for(const d of pickup?[2.85,2.55,2.15]:[1.85,2.35,2.85]) for(const t of [0,1,-1,2,-2]) {
    const x=at.x+c*d+s*t,z=at.z-s*d+c*t;
    if(ctx.layout.isOnRoad(x,z)||ctx.world?.blocked?.(x,z,.38)||ctx.life.solid.overlaps(x,z,.38,skip))continue;
    return {x,z};
  }
}

export class Kerbs {
  constructor(ctx) {
    this.ctx=ctx;
    this.T=ctx.life.traffic;
    this.cars=new Map();
    this.bays=this.T.G.parking.map(({x,z,yaw,lane},index)=>{
      const l=this.T.G.laneById.get(lane);
      return {index,x,z,yaw,lane:l,s:l.project(x,z).s};
    });
    // G.parking leaves enough room for the largest van. A cab can also
    // collect on the other side if its own whole footprint fits clear of
    // a bend, stop or junction. Keep these separate from long-stay bays.
    for(const lane of this.T.G.lanes) {
      if(lane.road==='R_airport'||this.bays.some(b=>b.lane===lane))continue;
      for(let s=18;s<lane.stopS-15;s+=2) {
        const p=lane.sample(s,{}),x=p.x+p.hz*1.9,z=p.z-p.hx*1.9;
        if(nearLoadingBay(lane,x,z))continue;
        if(ctx.layout.BUS_STOPS.some(b=>distance(b,{x,z})<15)||
           this.bays.some(b=>distance(b,{x,z})<6.4))continue;
        let clear=true;
        for(let d=-2.4;d<=2.4;d+=.3)
          if(!ctx.layout.isOnRoad(x+d*p.hx+p.hz*.96,z+d*p.hz-p.hx*.96))clear=false;
        if(clear)this.bays.push({x,z,s,lane,yaw:Math.atan2(p.hx,p.hz),short:true,index:this.bays.length});
      }
    }
  }
  seconds(b,from,v) {
    let lane=v?.path||from.lane,s=v?.s??from.s,seconds=0,turns=0;
    if(lane.kind==='turn'){seconds+=(lane.len-s)/7;lane=lane.outLane;s=0;}
    while(lane&&lane!==b.lane&&turns++<32) {
      seconds+=(lane.len-s)/10+2.5;
      const t=turns===1&&v?.path===lane&&v.n1||this.T._pickTurn({goalLane:b.lane},lane);
      if(!t)return Infinity;
      seconds+=t.len/t.limit;
      lane=t.outLane;s=0;
    }
    return lane===b.lane?seconds+Math.max(0,b.s-s)/8+2:Infinity;
  }
  nearest(point,limit,used=new Set(),from=null,taxi=false) {
    let best=null,score=Infinity;
    for(const b of this.bays) {
      if(b.short&&!taxi)continue;
      if(Math.abs(b.x-point.x)>=limit||Math.abs(b.z-point.z)>=limit||used.has(b.index))continue;
      if(from?.lane===b.lane&&b.s<from.s+14)continue;
      const d=distance(point,b);
      if(d>=limit||this.T.parked.some(v=>v.active!==false&&distance(v,b)<5.4))continue;
      const walk=foot(this.ctx,b,null,taxi);
      if(!walk)continue;
      const cost=taxi?distance(point,walk)+.42*this.seconds(b,from):d;
      if(cost<score){score=cost;best={...b,walk};}
    }
    return best;
  }
  at(index,pickup=false) {
    const b=this.bays[index];
    if(b)return {...b,walk:foot(this.ctx,b,null,pickup)};
  }
  park(home,b) {
    let car=this.cars.get(home);
    if(!car) {
      const model='hatch',sp=this.T.fleet.spec[model];
      let hash=0;
      for(const c of String(home))hash=(hash*31+c.charCodeAt(0))>>>0;
      car={id:'family_'+home,home,model,kind:'car',parked:true,speed:0,
        len:sp.len,half:sp.len/2,wid:sp.wid,tint:colours[hash%colours.length]};
      this.cars.set(home,car);
      this.T.parked.push(car);
    }
    Object.assign(car,{x:b.x,z:b.z,yaw:b.yaw,index:b.index,active:true});
    this.ctx.life.solid.staticDirty=true;
    return car;
  }
  clear() {
    for(const c of this.cars.values()) {
      const i=this.T.parked.indexOf(c);
      if(i>=0)this.T.parked.splice(i,1);
    }
    this.cars.clear();
    this.ctx.life.solid.staticDirty=true;
  }
  merge(car,b,model) {
    // Wait for a usable gap. Never inject a car on top of a queue.
    const T=this.T,v=T._free(model);
    if(!v||b.lane.vehicles.some(u=>Math.abs(u.s-b.s)<u.half+v.half+3+(u.s<b.s?u.speed*1.4:0)))return;
    const p=b.lane.sample(b.s,{});
    if(this.ctx.life.solid.overlaps(p.x,p.z,1,car))return;
    car.active=false;this.ctx.life.solid.staticDirty=true;
    T._activate(v,b.lane,b.s,0);
    Object.assign(v,{keep:true,tint:car.tint,lat:-1.95,x:b.x,z:b.z,stillT:0});
    moveLat(v,b.s,b.s+10,0);
    T._sync(v);
    return v;
  }
  depart(v) {
    moveLat(v,v.s,v.s+10,0);
    v.pullOut=true;
  }
  route(v,b) {
    v.stillT=0;
    this.ctx.life.dispatch._goal(v,{lane:b.lane,s:b.s+v.half+.6},false);
  }
  pull(v,b) {
    if(v.path!==b.lane||v.pullDone||v.ov||b.s-v.s>12)return;
    if(this.T.parked.some(c=>c.active!==false&&distance(c,b)<5.4))return;
    v.pullDone=true;
    moveLat(v,v.s,b.s,b.short?-1.9:-1.95);
  }
  release(v) {
    v.keep=false;v.goalLane=null;v.stopLane=null;v.moment=null;v.stillT=0;
    this.T._deactivate(v);
  }
  roadside(v) {
    if(!v?.path)return;
    const p=v.path.sample(v.s,{});
    return foot(this.ctx,{x:p.x+1.95*p.hz,z:p.z-1.95*p.hx,yaw:Math.atan2(p.hx,p.hz)},v);
  }
}
