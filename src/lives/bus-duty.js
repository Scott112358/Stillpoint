import { emergencyLanding } from '../life/bus-journey.js';

// The depot is the Station Road stop. Drivers sign on there in person.
// A handover needs both an arrived relief driver and a stationary bus.
export class BusDuty {
  constructor(services) {
    this.services=services;
    this.S=services.S;
    this.ctx=this.S.ctx;
    this.T=this.ctx.life?.traffic;
    this.api=this.ctx.life?.bus;
    this.stop=this.T?.stops?.find(s=>s.id==='stop_station');
    this.first=true;
    this.next=0;
    this.reason='No driver is on shift';
    if(this.api&&this.stop)this.api.duty=this;
  }

  ready(n) {
    return n.at==='@depot' && n.settled && !n.carried && !n.onBus && !n.driving &&
      !n.override && !n.talkingToPlayer && !n.despawned;
  }

  release(b) {
    const n=b.operator;
    b.operator=null;
    b.agency=false;
    if(!n)return;
    delete n.busVehicle;
    delete n.busReturning;
    // Settle the extra driving time when the relief actually arrives,
    // without waiting for the next staggered needs / activity sample.
    if(n.life?.shift?.place==='@depot'&&!this.services.onShift(n,'bus'))this.S.rhythm.endShift(n);
    if(n.at==='@depot'&&!n.override&&!n.life?.hospital&&!n.life?.collapsed){
      n.position.set(this.stop.x,.1,this.stop.z);
      n.hidden=true;n.inside=true;
    }
  }

  assign(b,n) {
    b.operator=n||null;
    b.agency=!n;
    b.notInService=false;
    b.finishing=false;b.handover=false;
    b.driverEmergency=false;
    if(n) {
      n.busVehicle=b.id;
      n.hidden=true;n.inside=false;n.speed=0;
      n.position.set(b.x,.6,b.z);
    }
  }

  // Spawn a bus returning from its off-map depot only at a clear berth.
  start(b,contract) {
    const T=this.T,s=this.stop,lane=s.lane;
    const distance=s.front-b.half-.5;
    if(distance<0||distance>=lane.len)return false;
    const p={};lane.sample(distance,p);
    if(T.vehicles.some(v=>v!==b&&Math.hypot(v.x-p.x,v.z-p.z)<v.half+b.half+4))return false;
    for(const n of [this.ctx.player,...this.S.list]){
      if(!n||n.hidden||!n.position)continue;
      const dx=n.position.x-p.x,dz=n.position.z-p.z;
      if(Math.abs(dx*p.hx+dz*p.hz)<b.half+1&&Math.abs(dx*p.hz-dz*p.hx)<b.wid/2+.9)return false;
    }
    if(contract&&!contract())return false;
    b.isBus=true;b.route=T.busSeq;b.routeI=T.busSeq.indexOf(lane.to);
    T._activate(b,lane,distance,0);T.listDirty=true;
    b.dwellStop=s;b.dwellT=8;
    return true;
  }

  park(b) {
    this.release(b);
    b.notInService=true;b.driverIncident=null;b.driverEmergency=false;b.finishing=false;
    if(b.dwellStop)this.ctx.bus.emit('life:busDeparted',{stopId:b.dwellStop.id,bus:b});
    b.dwellStop=null;b.dwellT=0;
    this.T._deactivate(b);
    if(b!==this.T.bus){b.isBus=false;this.services.busX=null;}
  }

  reset() {
    if(!this.stop)return;
    for(const b of [this.T.bus,this.services.busX]){
      if(!b)continue;
      if(b.operator){delete b.operator.busVehicle;delete b.operator.busReturning;}
      b.operator=null;b.agency=false;b.driverIncident=null;b.driverEmergency=false;b.finishing=false;b.handover=false;
    }
    this.first=true;this.next=0;
  }

  restore(b,row) {
    const n=row.driver&&this.ctx.npcs?.get?.(row.driver);
    if(n&&this.ready(n))this.assign(b,n);
    else if(row.agency)this.assign(b,null);
    else if(row.driver||row.driverEmergency)b.driverEmergency=true;
    if(row.incident&&n&&b.operator===n)this.incident(n,row.incident);
    if(b.driverEmergency||row.finishing)b.finishing=true;
    b.notInService=false;
  }

  incident(n,kind) {
    const b=[this.T.bus,this.services.busX].find(v=>v?.active&&v.operator===n);
    if(!b)return false;
    b.driverIncident=kind;b.driverEmergency=true;b.finishing=true;
    return true;
  }

  move() {
    if(!this.stop||this.S.ff)return;
    for(const b of [this.T.bus,this.services.busX]){
      if(!b?.active||!b.isBus)continue;
      const n=b.operator;
      if(n&&(n.life?.collapsed||n.life?.hospital||n.life?.dead||n.despawned||n.override||n.carried||n.at!=='@depot')){
        b.finishing=true;b.driverEmergency=true;
        delete n.busVehicle;delete n.busReturning;b.operator=null;
      }
      if(b.driverEmergency){
        if(b.speed<.03&&!b.script){
          if(b.operator&&b.driverIncident){
            const p=emergencyLanding(this.ctx,b);if(!p)continue;
            const kind=b.driverIncident;
            b.driverIncident=null;b.operator=null;
            delete n.busVehicle;delete n.busReturning;
            n.position.set(p.x,this.ctx.world?.groundHeight?.(p.x,p.z)??.1,p.z);
            n.hidden=false;n.inside=false;n.at=null;
            // Capture actual riders before evacuation clears the seats.
            const passengers=this.api.residents?.save?.(b)?.map(r=>r.id) || [];
            this.S.health.crisis(n,kind,passengers);
          }
          this.api.evacuate(b);
          if(!this.api.occupied(b))this.park(b);
        }
        continue;
      }
      if(n){
        n.position.set(b.x,.6,b.z);n.hidden=true;n.inside=false;
        n.busReturning=!!(b.finishing||b.handover);
      }
      if(b.dwellT>0&&b.dwellStop===this.stop&&(b.finishing||b.handover))this.next=0;
    }
    if(this.S.now()>=this.next)this.refresh();
  }

  refresh() {
    const S=this.S,T=this.T;
    if(!this.stop||!T.bus||!this.api||S.ff)return;
    this.next=S.now()+10;
    this.api.checkWave?.();
    const main=T.bus;
    if(T.returningBus){this.services.busX=T.returningBus;T.returningBus=null;}
    const shifts=this.services.roster('bus');
    const ready=shifts.filter(n=>this.ready(n));
    const pol=this.ctx.town?.policy?.get?.('bus'), h=S.hour();
    const agency=pol==='more'&&ready.length===1&&h>=7&&h<19;
    const available=()=>ready.find(n=>n.busVehicle==null);
    const contract=()=>agency && ready.some(n=>n.busVehicle!=null) && this.ctx.town?.policy?.busRan?.()===true;
    const need=pol==='fewer'?Math.min(1,ready.length):Math.min(2,ready.length+Number(agency));
    for(const b of [main,this.services.busX]) {
      if(!b?.active||b.driverEmergency||b.script||!b.isBus)continue;
      const desired=b===main?need>0:need>1;
      const valid=b.operator?ready.includes(b.operator):b.agency&&agency;
      if(desired&&valid){b.handover=false;b.finishing=false;b.notInService=false;continue;}
      const depot=b.dwellStop===this.stop&&b.dwellT>0;
      if(!depot&&b.operator&&desired&&available()){
        // A relief driver is already waiting. Keep serving the route
        // until the incoming driver can take over this very vehicle.
        b.finishing=false;b.handover=true;
        continue;
      }
      b.handover=false;
      if(depot||(this.first&&!b.operator&&!b.agency)){
        if(depot)this.release(b);
        const n=available();
        if(desired&&(n||contract())){
          this.assign(b,n);continue;
        }
        if(!this.api.occupied(b)){
          this.park(b);continue;
        }
      }
      // Finish existing tickets and take the bus back to Station Road.
      b.finishing=true;
      if(!b.operator&&!b.agency)b.driverEmergency=true;
    }
    for(let i=0;i<need;i++){
      const b=i===0?main:this.services.busX||T._free('bus');
      if(!b||b.active)continue;
      const n=available();
      if(!n&&!agency)continue;
      if(!this.start(b,n?null:contract))continue;
      if(i===1){this.services.busX=b;this.services.stats.busExtra++;}
      this.assign(b,n);
      this.ctx.bus.emit('life:busArrived',{stop:this.stop,stopId:this.stop.id,name:this.stop.name,bus:b});
    }
    this.first=false;
    const running=this.services.busCount();
    if(!running&&this.running){
      this.services.stats.busOut++;
      this.services.headway?.clear();
      this.api.cancelWave?.();
      S.log('bus','The 7 has stopped taking passengers at '+S.clock(),{});
    }
    if(running&&!this.running)S.log('bus','The 7 is in service at '+S.clock(),{});
    if(this.running!==running)this.services.cache.delete('bus');
    this.running=running;
    this.reason= h<5.75||h>=23.25?'First scheduled shift at 05:45':
      !shifts.length?'No driver is on shift':!ready.length?'Waiting for a driver at Station Road':
      'Waiting for a clear berth or driver change at Station Road';
  }
}
