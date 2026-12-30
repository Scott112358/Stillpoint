import { adult } from '../town/circles.js';
import { hash, money } from '../town/util.js';
import { free, isAvailable } from '../town/agency-actions.js';
import { country } from '../core/countryside.js';
import { recipes, reason } from './production.js';
import { depotBays, keepLeft, route, tractorRoute, vehiclePose, routeLength } from './routes.js';
import { manifest, cancelLoads, collect, waiting as queued } from './consignments.js';
import { drop, label } from './orders.js';
import { roundPreference } from '../minds/rural-choices.js';

const H=3600, base='depot', tractor='tractor';
const fields=new Map();
const wage=2;
const gate=v=>v.kind===tractor?'barn':base;
export const drives=id=>id?.startsWith('drive/')||id?.startsWith('tractor/');
const parked=(id,kind,home)=>({id,kind,home,at:home,mode:'parked',condition:100});
export function restoreFleet(R){
  if(!R.ctx.npcs?.workCab)return;
  R.s.transport??={vans:depotBays.map((_,i)=>parked('van'+(i+1),'van','bay'+i)),
    tractor:parked(tractor,tractor,'barn'),history:{},log:[],
    totals:{drops:0,refused:0,late:0,repairs:0,fields:0,km:0,wages:0,fees:0,subsidy:0}};
  const s=R.s.transport;
  R.fleet=[s.tractor,...s.vans];
  R.drivers=new Map(R.fleet.filter(v=>v.driver).map(v=>[v.driver,v]));
  R.lastTraffic=undefined;R.trafficPoses=null;R.waitingTraffic?.clear();
  R.lastRoad=-1;
  // Restore cab occupancy before the first render, including paused saves.
  for(const [id,v] of R.drivers){
    const n=R.U.npc(id);
    if(!n||v.mode==='report'||n.override||n.onBus||n.carried)continue;
    R.ctx.npcs.workCab(n,v.id);
    const p=pose(R,v);n.position.x=p.x;n.position.z=p.z;
  }
}
const docket=(R,v)=>R.s.loads.find(x=>x.id===v.load);

function note(R,v,text,site=base){
  const t=R.s.transport;
  t.log.unshift({day:R.U.day(),hour:R.U.hour(),actor:v.driver,source:v.source,text,site});
  if(t.log.length>50)t.log.pop();
  R.note(text,site,v.driver,v.source,v.site,true);
}
function fieldPath(site){
  if(!fields.has(site))fields.set(site,[...route('barn',site),...tractorRoute(site),...route(site,'barn')]);
  return fields.get(site);
}
function path(v){return v.mode==='field'?fieldPath(v.site):route(v.from,v.to);}
const rolling=v=>['fetch','deliver','home','field'].includes(v.mode);
export function pose(R,v){
  const now=R.U.now(),moving=rolling(v);
  const progress=moving?Math.min(1,Math.max(0,(now-v.start)/(v.end-v.start))):0;
  const at=moving?keepLeft(vehiclePose(path(v),progress)):v.pose||(v.kind==='van'?depotBays[+v.home.slice(3)]:{x:-211,z:33,yaw:0});
  let port;
  if(v.mode==='load'||v.mode==='unload'){
    const f=Math.min(1,Math.max(0,(now-v.end+180)/180));
    const out=Math.sin(f*Math.PI),dx=Math.sin(at.yaw),dz=Math.cos(at.yaw);
    const side=country[v.at]?1.42:1.65+out*1.65;
    port={x:at.x+dz*side-dx*(out*2.2-.8),z:at.z-dx*side-dz*(out*2.2-.8),
      yaw:at.yaw+(f<.5?Math.PI:0),carry:v.mode==='unload'?f<.56:f>.44};
  }
  return {...at,port,id:v.id,driver:v.mode==='report'?null:v.driver,kind:v.kind,job:v.job,site:v.site,
    cargo:v.load!=null?docket(R,v)?.item:null,
    handling:v.mode==='load'||v.mode==='unload'?v.mode:null,
    broken:v.mode==='repair',moving:moving&&!R.waitingTraffic?.has(v.id)&&progress<1&&!R.ctx.time.hold&&!R.ctx.time.paused,
    loaded:v.mode==='deliver'||v.mode==='unload'||v.mode==='repair',progress};
}
function fit(R,n,isTractor){
  const h=R.U.hour();
  if(!adult(n)||n.role!=='townsfolk'||R.drivers.has(n.id)||h<6||h>20||!isAvailable(R.ctx,n))return 0;
  if(!isTractor&&(!n.life?.drives||R.s.transport.history[n.id]?.day===R.U.day()))return 0;
  for(const duration of isTractor?[3,2.25,1.75]:[6,5,4,3,2.5,2,1.5]){
    const e=Math.min(h+duration,22.7);
    if(e-h>=1.5&&free(R.ctx,n,e))return e;
  }
  return 0;
}
export function driverOffer(R,n){
  const t=R.s.transport;
  const refusal=R.ctx.town?.agency?.of?.(n.id)?.declinedShift;
  if(refusal?.day===R.U.day()&&refusal.id==='drive/depot')return;
  if(!t||!n.life?.drives||!t.vans.some(v=>v.mode==='parked')||!fit(R,n,false))return;
  const count=R.s.loads.filter(queued).length;
  if(!count||R.balance(base)<12)return;
  const rate=wage+(R.balance(base)>95&&count>=8?(count>=16?1:.5):0);
  const keen=/van|delivery|driver|motoring|mechanic|taxi/i.test([n.job,n.persona?.want,n.life.hobbies].join(' '));
  const experience=t.history[n.id]?.drops||0;
  return {id:'drive/depot',site:base,rate,label:'Take a van round from West Lane Stores · '+count+' waiting · '+money(rate)+' per drop',
    score:3.3+2*(rate-wage)+Math.min(3,count/4)+Math.min(1.5,experience*.2)+(keen?2:0)+(n.jobKey==='jobless'?1:0)
      +roundPreference(R.ctx,n)};
}
export function tractorOffer(R,n,site,job,score){
  if(R.s.transport.tractor.mode!=='parked'||!fit(R,n,true))return;
  return {id:'tractor/'+site+'/'+job,site:'barn',label:'Drive the tractor from the barn · '+recipes[job].label+
    ' at '+R.name(site)+' · £4',score:score+1.2};
}

export function drive(R,n,step,plan){
  const t=R.s.transport,id=n.id,h=R.U.hour(),now=R.U.now();
  if(!t)return {status:'failed',text:'No vehicles available.'};
  const current=R.drivers.get(id);
  if(current?.link===plan.link)return {status:'wait',text:describe(R,current)};
  if(step.dispatched){
    const receipt=t.history[id]?.receipt;
    delete step.until;
    return receipt?.link===plan.link?receipt:{status:'failed',text:'My driving shift was interrupted.'};
  }
  const checked=R.check(n,step);
  const [kind,site,job]=step.choice.split('/'),farm=kind===tractor;
  const v=farm?t.tractor:t.vans.find(v=>v.mode==='parked'),end=fit(R,n,farm);
  if(!checked||checked.place!==step.place||!v||v.mode!=='parked'||!end||
    !R.ctx.lives?.divert?.(id,{kind:'leisure',place:gate(v),reason:'agency',from:h,until:end}))
    return {status:'failed',text:'No suitable vehicle or free driving shift.'};
  Object.assign(v,{driver:id,source:plan.source,link:plan.link,mode:'report',job:job||'delivery',site,
    shiftEnd:R.U.at(R.U.day(),end),started:now,trips:0,rate:step.rate||wage});
  R.drivers.set(id,v);
  if(farm)R.s.tasks[site]={id,until:v.shiftEnd,link:v.link,label:step.label};
  step.dispatched=true;step.until=v.shiftEnd;
  note(R,v,n.name+' took the '+(farm?'tractor job at '+R.name(site):'delivery round from West Lane Stores')+'.',site);
  return {status:'wait',text:describe(R,v)};
}

export function describe(R,v){
  const x=docket(R,v);
  if(v.mode==='parked')return 'Parked at '+R.name(gate(v));
  if(v.mode==='report')return 'Heading to '+R.name(gate(v));
  if(v.mode==='field')return recipes[v.job].label+' by tractor at '+R.name(v.site);
  if(v.mode==='home')return 'Returning to West Lane Stores';
  if(v.mode==='standby')return 'Waiting for a collection';
  if(!x)return 'Finishing the round';
  const load=x.qty+' × '+label(x.item);
  return v.mode==='repair'?'Broken down with '+load:v.mode==='fetch'?'Collecting '+load+' from '+R.name(x.from):
    v.mode==='load'?'Loading '+load:v.mode==='unload'?'Unloading at '+R.name(x.to):'Taking '+load+' to '+R.name(x.to);
}

function finish(R,v,time,text){
  const id=v.driver,t=R.s.transport,n=R.U.npc(id);
  cancelLoads(R,v);
  const ok=!!text||v.trips>0;
  const message=text||(v.trips?'Completed '+v.trips+(v.trips===1?' drop':' drops')+' · earned '+money(v.trips*v.rate):'Shift interrupted before completing work.');
  const history=t.history[id]??={drops:0};
  if(v.kind==='van'){history.day=R.U.day();history.drops+=v.trips;}
  history.receipt={link:v.link,status:ok?'done':'failed',text:message};
  if(n?.driving?.cab===v.id){
    // Fast-forward can cross the final leg without rendering the return.
    // Step out beside the parked vehicle, unless an emergency took over.
    if(v.at===v.home&&!n.override&&!n.carried&&!n.life?.dead&&
        (v.mode==='standby'||v.mode==='home'||v.mode==='field')&&v.end<=time){
      const bay=v.kind==='van'?depotBays[+v.home.slice(3)]:country.barn;
      n.position.x=bay.x;n.position.z=bay.z+(v.kind==='van'?-3:2);
    }
    R.ctx.npcs.workCab(n,null);
  }
  if(R.s.tasks[v.site]?.link===v.link)delete R.s.tasks[v.site];
  R.drivers.delete(id);
  const empty=parked(v.id,v.kind,v.home);empty.condition=v.condition;
  for(const k in v)delete v[k];
  Object.assign(v,empty);
}
function leg(v,to,mode,now){
  const from=v.at;
  // One stop can have several consignments. Keep the same parking pose
  // while the driver gets the next box, even on a one-way street.
  if(from===to&&v.pose&&(mode==='deliver'||mode==='fetch')){
    v.mode=mode==='deliver'?'unload':'load';v.end=now+180;return;
  }
  Object.assign(v,{from,to,mode,start:now});
  const length=routeLength(path(v));
  const duration=mode==='field'?Math.max(1800,Math.ceil(length*6)):Math.max(45,Math.ceil(length*2.45));
  v.end=now+duration;
}
function next(R,v,time){
  const remaining=v.shiftEnd-time;
  v.manifest=manifest(R,v,time);
  v.load=v.manifest[0];
  const chosen=docket(R,v);
  if(!chosen){
    if(v.at!==v.home){leg(v,v.home,'home',time);return;}
    if(remaining<1200){finish(R,v,time);return;}
    v.mode='standby';v.end=time+300;return;
  }
  leg(v,chosen.from,'fetch',time);
}
function settle(R,v,x,n){
  const totals=R.s.transport.totals;
  const success=drop(R,x);
  R.ctx.bus?.emit('rural:drop',{actor:n.id,point:v.pose,site:x.to,success,late:success&&R.U.now()>x.due+600});
  if(!success){
    totals.refused++;
    note(R,v,n.name+' could not hand over the '+label(x.item)+'. No sale.',x.to);
    return;
  }
  const charge=Math.min(wage,Math.max(.05,Math.round(x.price*10)/100));
  const paid=R.pay(x.shelf?'till:'+x.to:x.to,base,charge,'haulage')?charge:0;
  // The depot's capped service contract also accrues up to 35p per
  // consignment towards actual repairs. Stop the allowance at £140.
  const maintenance=R.balance(base)<140?.35:0;
  const top=Math.round((wage+maintenance-paid)*100)/100;
  if(top&&R.pay('outside',base,top,'freight support'))totals.subsidy+=Math.round(top*100);
  totals.fees+=Math.round(paid*100);
  const earned=R.pay(base,n.id,v.rate,'delivery wage');
  if(earned){v.trips++;totals.wages+=v.rate;}
  totals.drops++;
  const late=R.U.now()>x.due+600;
  if(late)totals.late++;
  if(R.U.now()-x.dispatched<=4200)totals.within70=(totals.within70||0)+1;
  note(R,v,n.name+' delivered '+x.sold+' × '+label(x.item)+' from '+R.name(x.from)+' to '+R.name(x.to)+
    (late?' · late':'')+(earned?' · earned '+money(v.rate):''),x.to);
}

function advance(R,v,n,time){
  const x=docket(R,v),t=R.s.transport;
  if(rolling(v)){
    v.pose=vehiclePose(path(v),1);v.at=v.to;
    const m=routeLength(path(v));
    t.totals.km+=m/1000;
    if(v.kind==='van')v.condition=Math.max(0,v.condition-m/190);
  }
  switch(v.mode){
    case 'field':{
      const ok=R.produce(v.site,v.job,n,v.source,true);
      if(ok)t.totals.fields++;
      finish(R,v,time,ok);return;
    }
    case 'home':case 'standby':return next(R,v,time);
    case 'fetch':v.mode='load';v.end=time+180;return;
    case 'load':{
      const x=collect(R,v,time);
      if(!x)return next(R,v,time);
      if(v.condition<5||v.condition<30&&hash(v.id+'/'+x.id)%5===0){
        v.mode='repair';v.end=time+1800;
        t.totals.repairs++;
        R.ctx.bus?.emit('rural:van',{actor:n.id,point:v.pose,load:x.id,broken:true});
        note(R,v,n.name+' rang West Lane Motors. The van broke down while collecting '+label(x.item)+'.',x.from);
        return;
      }
      return leg(v,x.to,'deliver',time);
    }
    case 'repair':
      if(R.stock('garage','tools')&&R.pay(base,'garage',6,'van repair'))R.take('garage','tools',1);
      else if(!R.pay(base,'outside',9,'roadside service'))return finish(R,v,time);
      v.condition=100;
      R.ctx.bus?.emit('rural:van',{actor:n.id,point:v.pose,load:x.id,broken:false});
      return leg(v,x.to,'deliver',time);
    case 'deliver':v.mode='unload';v.end=time+180;return;
    case 'unload':
      if(x)settle(R,v,x,n);
      v.load=v.manifest.shift();
      if(v.load!=null)return leg(v,docket(R,v).to,'deliver',time);
      return next(R,v,time);
  }
}

export function roadTick(R){
  if(!R.fleet)return;
  const {U,ctx}=R,now=U.now();
  for(const v of R.fleet){
    if(!v.driver)continue;
    const n=U.npc(v.driver);
    if(!adult(n)||n.override||n.carried||n.life?.collapsed||n.life?.today?.caring||U.sick(n)||ctx.justice?.isHeld?.(n.id))
      {finish(R,v,now);continue;}
    if(v.mode==='report'){
      if(now>v.shiftEnd-600){finish(R,v,now);continue;}
      const p=country[gate(v)];
      if(n.at!==gate(v)||n.inside||n.onBus||n.hidden||n.driving||n.chatWith||n.talkingToPlayer||
        Math.hypot(n.position.x-p.x,n.position.z-p.z)>3)continue;
      if(v.kind===tractor&&((v.shiftEnd-now)<Math.max(1800,routeLength(fieldPath(v.site))*6)||reason(R,v.site,v.job))){
        finish(R,v,now);continue;
      }
      ctx.npcs.workCab(n,v.id);
      if(v.kind===tractor)leg(v,'barn','field',now);
      else next(R,v,now);
    }else{
      if(!n.driving?.cab)ctx.npcs.workCab(n,v.id);
      for(let pass=0;pass<18&&v.driver&&v.end<=now;pass++)advance(R,v,n,v.end);
      if(v.driver&&now>=v.shiftEnd+600)finish(R,v,now);
    }
  }
}

export function moveCrew(R){
  if(!R.drivers?.size)return;
  const now=R.U.now();
  if(now-R.lastRoad>=30){roadTick(R);R.lastRoad=now;}
  for(const [id,v] of R.drivers){
    if(v.mode==='report')continue;
    const n=R.U.npc(id);
    if(!n?.driving?.cab)continue;
    const p=pose(R,v);
    const actor=p.port||p;
    n.position.x=actor.x;n.position.z=actor.z;n.yaw=actor.yaw;
    if(v.mode==='field'&&p.moving&&v.lastPass!==Math.floor(now/120)){
      v.lastPass=Math.floor(now/120);
      R.ctx.bus?.emit('rural:tractor',{actor:id,point:p});
    }
  }
}
