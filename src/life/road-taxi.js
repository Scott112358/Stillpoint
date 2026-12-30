import {distance} from './road-kerbs.js';

export class TaxiBookings {
  constructor(roads) {
    this.roads=roads;
    this.ctx=roads.ctx;
    const ctx=this.ctx,bookings=this;
    ctx.interact?.register({
      id:'taxi_pickup',kind:'vehicle',radius:2,height:1.6,
      get priority(){return bookings.pending()?.phase==='waiting'&&!ctx.world?.playerIndoors?98:-1;},
      getPosition:o=>this.pending()?o.copy(ctx.player.position):o.set(1e9,0,1e9),
      actions:()=>{
        const j=this.pending();
        if(!j)return [];
        const metres=distance(j.pickup.walk,ctx.player.position);
        const ready=j.phase==='waiting'&&metres<2.6&&!ctx.world?.playerIndoors;
        const label=metres>=2.6?'Taxi pickup · '+Math.ceil(metres)+' m':j.phase==='walk'?j.driver.first+' is walking to the car':j.driver.first+' · '+this.eta(j);
        return [
          ...(ready?[{key:'E',label:'Board taxi · £'+j.fare.price.toFixed(2),run:()=>this.board(j)}]:[]),
          {key:'F',label:(ready?'':label+' · ')+'Cancel taxi',run:()=>this.roads.finish(j,'cancelled')}
        ];
      }
    });
  }
  pending() {
    const j=this.roads.people.get(this.ctx.player);
    if(j?.fare&&!j.fare.paid)return j;
  }
  request(V,f,n,o,worker) {
    const ctx=this.ctx,p=n||ctx.player,id=n?.id||'player';
    if(V.E.ledger.balance(id)<o.price)return {ok:false,text:'You need £'+o.price.toFixed(2)+' for the fare.'};
    if(!worker||this.roads.busy(p))return {ok:false,text:'No new booking available.'};
    this.V=V;
    const to=n?.goal||ctx.world.doorOf?.(o.id)||ctx.layout.placePos?.(o.id);
    const indoors=!n&&ctx.world?.playerIndoors;
    const origin=indoors&&ctx.world.doorOf?.(indoors);
    const fare={id,passenger:p,origin,price:o.price,label:o.label,firm:f.id,paid:false,goal:n?.goal};
    const j=to&&this.roads.start(worker,o.id,to,null,fare);
    if(!j)return {ok:false,text:'No car or clear stopping place available. No charge.'};
    if(n)this.roads.walk(n,j.pickup.walk,'taxi',o.id);
    else this.mark(j);
    const m=Math.ceil(distance(p.position,j.pickup.walk));
    return {ok:true,pending:true,text:worker.first+' · '+this.eta(j)+'. '+(indoors?'Head outside to the':'Wait at the')+' marked kerb ('+m+
      ' m). Press E to board and pay £'+o.price.toFixed(2)+' or F to cancel free.'};
  }
  eta(j) {
    if(j.phase==='waiting')return 'ready at the kerb';
    const t=this.ctx.time;
    if(j.estimate?.phase===j.phase&&t.worldSeconds<j.estimate.until)return j.estimate.text;
    const v=j.v,walk=v?0:1.5*distance(j.driver.position,j.from.walk)/(j.driver.walkSpeed||1.2)+3;
    const seconds=walk+this.roads.K.seconds(j.pickup,j.from,v);
    const mins=Math.max(1,Math.round(seconds*(t.timeScale||20)/60));
    const text=!Number.isFinite(seconds)?'delayed':v&&v.speed<.2&&j.elapsed>4?'in traffic · ~'+mins+' min':'~'+mins+' min to pickup';
    j.estimate={until:t.worldSeconds+30,phase:j.phase,text};
    return text;
  }
  mark(j) {
    const ui=this.ctx.ui;
    if(ui?.waypoint&&ui.waypoint.id!=='stop_taxi')j.previous=ui.waypoint;
    ui?.setWaypoint?.({...j.pickup.walk,name:'Taxi pickup',id:'stop_taxi'});
  }
  unmark(j) {
    const ui=this.ctx.ui;
    if(ui?.waypoint?.id==='stop_taxi'||!ui?.waypoint)ui?.setWaypoint?.(j.previous||null);
  }
  abandoned(j) {
    const {passenger:p,paid}=j.fare;
    if(p===this.ctx.player) {
      if(paid)return p.riding?.vehicle!==j.v;
      return p.driving||p.riding||p.state==='down'||p.resting||p.carrying||p.anchored||this.ctx.pursuits?.cycling||
        distance(p.position,j.pickup.walk)>90;
    }
    return p.life?.dead||p.despawned||p.override||p.carried||p.life?.collapsed;
  }
  arrived(j) {
    if(j.fare.passenger===this.ctx.player)this.ctx.ui?.toast?.(j.driver.first+' is here. Board at the marked kerb with E.');
  }
  wait(j) {
    if(j.elapsed>45)return this.roads.finish(j,'pickup missed');
    const p=j.fare.passenger;
    if(p!==this.ctx.player&&!p.chatWith&&distance(p.position,j.pickup.walk)<1.5)this.board(j);
  }
  board(j) {
    const V=this.V,roads=this.roads,n=j.driver,a=j.fare,p=a.passenger;
    if((p===this.ctx.player&&this.ctx.world?.playerIndoors)||j.phase!=='waiting'||a.paid||roads.people.get(p)!==j||this.abandoned(j)||
       distance(p.position,j.pickup.walk)>=2.6||distance(j.v,p.position)>5)return;
    // Recheck the reserved driver and fare at the kerb. No commissions,
    // purchases or promises of payment on a cancelled or missed collection.
    const f=V?.state.firms[a.firm];
    if(!f||f.price!==a.price||!V.sale(f,a.id,a.price,a.label,n.id,j))
      return roads.finish(j,'booking expired');
    a.paid=true;
    if(p===this.ctx.player) {
      this.unmark(j);
      this.mount(j);
    } else {
      roads.seat(j,p,true);
      V.state.purchases[p.id]=V.day;
      V.people.memory(p,'I paid £'+a.price.toFixed(2)+' for a taxi with '+n.first+'.');
    }
    roads.setRoute(j,'ride',j.end);
    roads.K.depart(j.v);
  }
  mount(j) {
    const h=this.ctx.player.enterVehicle(j.v,{taxi:true});
    if(!h)return false;
    h.to=j.place;h.label=j.fare.label;h.driver=j.driver.id;
    h.endEarly=()=>{
      j.early=true;
      this.ctx.ui?.toast?.('Stopping at the next safe kerb. The fare is already paid.');
    };
    return true;
  }
  finish(j,what,spot,skip) {
    const a=j.fare,p=a.passenger;
    if(p!==this.ctx.player) {
      if(p!==skip||p.driving?.road)this.roads.resume(p,spot,p===skip?null:a.goal);
      return;
    }
    const ui=this.ctx.ui;
    if(!a.paid) {
      this.unmark(j);
      ui?.toast?.('Taxi '+what+'. No charge.');
      return;
    }
    if(p.riding?.vehicle===j.v)p.exitVehicle({stop:spot});
    const door=this.ctx.world.doorOf?.(j.place)||j.point;
    if(what==='arrived') {
      const d=Math.round(distance(p.position,door));
      if(d>7)ui?.setWaypoint?.({...door,id:j.place,name:a.label});
      ui?.toast?.(a.label+' · '+d+' m on foot.');
    } else ui?.toast?.('Taxi stopped here · '+what+'.');
  }
}
