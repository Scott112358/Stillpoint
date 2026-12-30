// One key per household. The walker goes to the actual parked car, enters the
// lane graph, then walks from the destination kerb to the original door.
import {Kerbs,distance} from './road-kerbs.js';
import {TaxiBookings} from './road-taxi.js';
import {saveRoads,loadRoads} from './road-save.js';

export const free=n=>n&&!n.override&&!n.driving&&!n.onBus&&!n.carried&&!n.life?.dead&&!n.life?.collapsed&&!n.despawned;
export class RoadTrips {
  constructor(ctx) {
    this.ctx=ctx;
    this.K=new Kerbs(ctx);
    this.active=new Map();
    this.people=new Map();
    this.taxi=new TaxiBookings(this);
    this.events=[];
  }
  save(){return saveRoads(this);}
  load(data){loadRoads(this,data);}
  note(j,what) {
    const v=j.v||j.car;
    this.events.push({at:this.ctx.time.worldSeconds,who:j.driver.id,home:j.home,what,x:v.x,z:v.z,
      passenger:j.fare?.id,to:j.place});
    if(this.events.length>64)this.events.shift();
  }
  busy(n){return this.people.has(n);}
  canDrive(n,origin=n.position) {
    if(!n.life?.drives||n.age<18||!n.home||this.active.has(n.home)||this.active.size>=6||this.busy(n))return false;
    if(this.ctx.econ?.householdInfo?.(n.home)?.car===false)return false;
    const p=this.K.cars.get(n.home)||this.R?.doorOf(n.home);
    return !!p&&distance(origin,p)<80;
  }
  reservations() {
    const used=new Set();
    for(const j of this.active.values()) {
      used.add(j.end.index);
      if(j.pickup)used.add(j.pickup.index);
    }
    return used;
  }
  start(n,place,point,block,fare) {
    if(!this.R||!free(n)||!this.canDrive(n))return;
    const home=n.home,K=this.K,used=this.reservations();
    const model=fare?'taxi':'hatch';
    if(!K.T._free(model))return;
    let car=K.cars.get(home);
    const from=car?K.at(car.index):K.nearest(this.R.doorOf(home),64,used);
    if(!from?.walk||distance(n.position,from.walk)>80)return;
    used.add(from.index);
    const pickup=fare?K.nearest(fare.origin||fare.passenger.position,48,used,from,true):null;
    if(fare&&!pickup)return;
    if(pickup)used.add(pickup.index);
    const end=K.nearest(point,65,used,pickup||from);
    if(!end||distance(end,pickup||from)<14)return;
    if(!car)car=K.park(home,from);
    if(fare)this.R.leave(n);
    const j={home,driver:n,place,point,block,fare,car,from,pickup,end,model,phase:'walk',elapsed:0};
    j.walkLimit=Math.min(160,55+1.8*distance(n.position,from.walk)/Math.max(.8,n.walkSpeed||1.2));
    this.bind(j);
    this.walk(n,from.walk,fare?'taxiDriver':'car',place);
    this.note(j,'walking to car');
    return j;
  }
  bind(j) {
    this.active.set(j.home,j);
    this.people.set(j.driver,j);
    if(j.fare)this.people.set(j.fare.passenger,j);
  }
  walk(n,p,kind,place) {
    n.goal={kind,place,x:p.x,z:p.z};
    n.settled=false;n.hidden=false;n.inside=false;n.hurry=false;
    this.R.sys.walker.go(n,p.x,p.z);
  }
  seat(j,n,passenger=false) {
    this.R.sys.walker.stop(n);
    n.hidden=true;n.settled=false;n.inside=false;n.hurry=false;n.at=null;
    n.driving={road:j.home,place:j.place,taxi:passenger?j.driver.id:null,forHire:!!j.fare};
    this.move(n,j.v);
  }
  move(n,v) {
    n.position.x=v.x;n.position.z=v.z;n.yaw=v.yaw;
    n.speed=0;n._dirty=true;
  }
  setRoute(j,phase,b) {
    j.phase=phase;j.elapsed=0;j.target=b;
    this.K.route(j.v,b);
    j.v.moment=j.driver.name+(phase==='pickup'?' is on the way to a fare.':' is driving to '+this.R.sys.placeName(j.place)+'.');
    this.note(j,phase==='pickup'?'driving to pickup':'driving');
  }
  interrupt(n) {
    const j=this.people.get(n);
    if(j)this.finish(j,'interrupted',n);
  }
  update(dt) {
    if(!(dt>0))return;
    for(const j of this.active.values())this.step(j,dt);
  }
  step(j,dt) {
    const n=j.driver,p=j.fare?.passenger,K=this.K;
    j.elapsed+=dt;
    if(n.despawned||n.override||n.life?.dead||n.life?.collapsed||n.carried||n.home!==j.home||
      (p&&this.taxi.abandoned(j)))return this.finish(j,'interrupted');
    if(j.phase==='walk') {
      if(j.elapsed>(j.walkLimit||95))return this.finish(j,'no pickup');
      if(n.chatWith||n.talkingToPlayer||distance(n.position,j.from.walk)>1.25)return;
      if((j.nextTry||0)>j.elapsed)return;
      j.nextTry=j.elapsed+.4;
      j.v=K.merge(j.car,j.from,j.model);
      if(!j.v)return;
      this.seat(j,n);
      return this.setRoute(j,p?'pickup':'ride',j.pickup||j.end);
    }
    const v=j.v;
    this.move(n,v);
    if(j.fare?.paid&&p!==this.ctx.player)this.move(p,v);
    if(!v.active||v.broken||j.elapsed>240)return this.finish(j,'route blocked');
    if(j.phase==='waiting')return this.taxi.wait(j);
    if(j.early&&v.path?.kind==='lane'&&!v.committed&&v.stopLane!==v.path) {
      const s=v.s+Math.max(6,v.speed*v.speed/6+v.half+1);
      if(s<v.path.stopS-3) {
        v.stopLane=v.path;v.stopAt=s;v.stillT=0;
      }
    }
    if(!j.early)K.pull(v,j.target);
    if(!this.ctx.life.dispatch._arrived(v,dt))return;
    if(j.early)return this.finish(j,'early stop');
    if(distance(v,j.target)>4)return this.finish(j,'route blocked');
    if(j.phase==='pickup') {
      j.phase='waiting';j.elapsed=0;
      return this.taxi.arrived(j);
    }
    this.finish(j,'arrived');
  }
  resume(n,p,goal) {
    if(n.driving?.road) {
      n.driving=null;
      n.hidden=false;
      n.position.x=p.x;n.position.z=p.z;
      this.R.sys.snapY?.(n);
    }
    if(!free(n))return;
    this.R.sys.walker.stop(n);
    n.goal=null;n.goalBlock=null;
    if(!goal?.block)return;
    n.goalBlock=goal.block;
    n.goal={...goal,kind:'place',byRoad:true};
    n.hurry=goal.block.kind==='work';
    this.R.sys.walker.go(n,goal.x,goal.z);
  }
  finish(j,what,skip) {
    if(this.active.get(j.home)!==j)return;
    const {driver:n,v,fare,block,place,point}=j,K=this.K;
    this.active.delete(j.home);
    this.people.delete(n);
    if(fare)this.people.delete(fare.passenger);
    const spot=v&&(K.roadside(v)||{x:v.x,z:v.z});
    this.note(j,what);
    if(v) {
      // A held-up car must never jump to the booked destination.
      let bay=what==='arrived'?K.at(j.end.index):null;
      if(!bay||K.T.parked.some(c=>c.active!==false&&distance(c,bay)<5.4))
        bay=K.nearest(spot,50,this.reservations())||K.nearest(spot,Infinity,this.reservations());
      K.release(v);
      K.park(j.home,bay||j.from);
    }
    if(n!==skip||n.driving?.road)this.resume(n,spot,n===skip||fare?null:{...point,place,block});
    if(fare)this.taxi.finish(j,what,spot,skip);
  }
}
