import { yieldTraffic } from './yielding.js';
import { notice } from './rounds.js';
import { drives, drive, pose, describe, moveCrew, roadTick, restoreFleet } from './fleet.js';
import { farmFit } from './husbandry.js';
import { nearWest } from '../core/west-rooms.js';
import { country } from '../core/countryside.js';
import { makeU, hash, money } from '../town/util.js';
import { adult } from '../town/circles.js';
import { developmentTypes, inheritDevelopment, tickDevelopment } from './development.js';
import { orders, label } from './orders.js';
import { productionState, recipes, goods, stock, put, take, phase, make, options, tickProduction } from './production.js';
import { reserve, fulfil, openingStock, fillShelves } from './retail.js';
import { opportunities, work, recommend, atSite } from './work.js';
import { counters, playerShift } from './counter.js';
import { woodland, landType, onPlot, forestWork } from './forestry.js';
import { yard } from './yard.js';

const original=[...Object.keys(country).filter(x=>x!=='barn'&&!x.startsWith('plot')),
  'marina','bakery','chippy','market','cafe','pub','library','townhall'];
const base=new Set(original);
const products=Object.values(recipes).reduce((map,d)=>{
  for(const item of Object.keys(d.outputs))(map[d.type]??=new Set()).add(item);
  return map;
},{});
const newState=()=>({production:productionState(),plots:{},loads:[],retail:{},demand:{},missed:{},policy:{},
  since:{},failed:{},seq:0,trust:{},contracts:[],leads:{},workers:{},tasks:{},log:[],land:[],day:0,
  totals:{made:0,shelf:0,imports:0,local:0,exports:0,contracted:0,topUps:0,counter:0,wages:0},last:-1});

export class Rural {
  constructor(ctx){
    this.ctx=ctx;this.U=makeU(ctx);
    this.outputs=new Set(Object.values(products).flatMap(x=>[...x]));
    this.load();this.yard=yard(this);counters(this);
  }
  load(d){
    for(const id of this.drivers?.keys()||[]){
      const n=this.U.npc(id);if(n?.driving?.cab)this.ctx.npcs.workCab(n,null);
    }
    this.s=d?structuredClone(d):newState();
    this.refresh();restoreFleet(this);
  }
  vehicles(){return this.fleet?.map(v=>pose(this,v))||[];}
  move(){yieldTraffic(this,this.U.now());moveCrew(this);}
  serialize(){return structuredClone(this.s);}
  type(id){return base.has(id)?id:this.s.plots[id]?.stage==='open'?this.s.plots[id].type:landType(this,id);}
  forestWork(id){return forestWork(this,id);}
  name(id){
    if(woodland.has(id))return woodland.get(id).name;
    if(id==='housing')return 'Housing yard at the Village Hall';
    if(id==='outside')return 'Trade reserve';
    const p=this.s.plots[id];
    if(this.ctx.econ?.shops?.[id])return this.ctx.econ.shops[id].title;
    return p?.stage==='open'?developmentTypes[p.type].label+' · '+country[id].name:
      country[id]?.name||this.U.placeName(id);
  }
  lead(id){return woodland.has(id)?this.ctx.town?.land?.get(id)?.owner:this.s.plots[id]?.lead||this.s.leads[id];}
  refresh(){
    this.list=[...original,...Object.keys(this.s.plots),...woodland.keys()].filter(id=>this.type(id))
      .map(id=>({id,type:this.type(id),lead:this.lead(id)}));
  }
  sites(){return this.list;}
  location(site){
    const p=country[site]||woodland.get(site)?.gate||this.U.placePos(site==='housing'?'townhall':site);
    if(p)return {x:p.x,z:p.z,label:this.name(site)};
  }
  near(site){
    const n=this.ctx.player?.position,p=this.location(site);
    const shift=this.s.player;
    if(n&&shift?.site===site&&shift.yard){
      const b=this.yard.get(shift.yard);
      return !!b&&b.site===site&&Math.hypot(n.x-shift.x,n.z-shift.z)<4.5;
    }
    if(nearWest(this,site,n)||onPlot(this,site,n))return true;
    return !!n&&!!p&&Math.hypot(n.x-p.x,n.z-p.z)<4.5;
  }
  workerAt(site){
    const task=this.s.tasks[site];
    if(!Number.isFinite(task?.start)||task.id==='player'||task.until<=this.U.now())return;
    const n=this.U.npc(task.id);
    return n&&!n.despawned&&!n.life?.dead&&!n.life?.collapsed&&!this.U.sick(n)&&atSite(this,n,site)?n:null;
  }
  farmAssistant(){
    if(this.s.tasks.farmshop?.job==='serve')return this.workerAt('farmshop');
  }
  account(id){return id.startsWith('till:')?id.slice(5):country[id]||base.has(id)||woodland.has(id)?'rural_'+id:id;}
  balance(id){return this.U.balance(this.account(id));}
  pay(a,b,amount,why){
    const value=Math.round(amount*100)/100;
    return value>0&&this.U.pay(this.account(a),this.account(b),value,why)===value;
  }
  stock(site,item){return stock(this,site,item);}
  take(site,item,qty){return take(this,site,item,qty);}
  phase(site){return phase(this,site);}
  produces(site,item){return products[this.type(site)]?.has(item);}
  need(site,item,qty){(this.s.demand[site]??={})[item]=qty;}
  trust(id,v){this.s.trust[id]=Math.max(-8,Math.min(8,(this.s.trust[id]||0)+v));}
  reserve(...args){return reserve(this,...args);}
  joint(id,item,qty,unit){
    const p=this.ctx.town.agency.joint.find(id);
    return p&&p.stage==='ready'?fulfil(this,p,item,qty,unit):null;
  }
  note(text,site,actor,source='local',other,routine=false){
    const s=this.s,row={day:this.U.day(),hour:this.U.hour(),text,site,actor,source,other};
    s.log.unshift(row);if(s.log.length>160)s.log.pop();
    if(site?.startsWith('plot')&&actor){
      s.land.unshift(row);if(s.land.length>50)s.land.pop();
    }
    if(!routine&&actor&&adult(this.U.npc(actor)))this.U.remember(actor,text,{kind:'project',key:'trade/'+site+'/'+row.day+'/'+text.slice(0,42)});
  }
  inherit(id,to){
    inheritDevelopment(this,id,to);
    const s=this.s;
    for(const k in s.leads)if(s.leads[k]===id)delete s.leads[k];
    delete s.workers[id];
    delete s.production.farmers?.[id];
    delete s.transport?.history[id];
    s.contracts=s.contracts.filter(c=>c.reply!==id||c.agreed);
    this.appoint();
  }
  appoint(){
    const people=this.U.list().filter(n=>adult(n)&&n.role==='townsfolk');
    const taken=new Set(Object.values(this.s.leads));
    for(const id of original){
      if(adult(this.U.npc(this.s.leads[id])))continue;
      const fit=n=>farmFit(this,id,n)*2+Number(n.workPlace===id)*50+Number(this.s.workers[n.id]?.site===id)*20+
        Number(n.jobKey==='builder'&&['garage','workshop','salvage'].includes(id))*10+hash([n.id,id])/4294967296;
      const n=people.filter(n=>!taken.has(n.id)).sort((a,b)=>fit(b)-fit(a))[0];
      if(n){this.s.leads[id]=n.id;taken.add(n.id);}
    }
    this.refresh();
  }
  begin(){
    // Distinct producer accounts: a till never pays itself. The common
    // reserve supplies opening capital once, including on a pre-farm save.
    for(const site of original)this.pay('outside',site,120,'rural working capital');
    openingStock(this);
    this.s.started=true;
    this.appoint();
  }
  startDay(){
    const s=this.s;
    s.day=this.U.day();
    for(const key in s.missed)s.missed[key]=Math.floor(s.missed[key]/2);
    s.contracts=s.contracts.filter(c=>c.until>=s.day);
    this.appoint();
    tickDevelopment(this);
    this.refresh();
    for(const id of Object.keys(s.tasks))if(s.tasks[id].until<=this.U.now())delete s.tasks[id];
  }
  produce(site,id,n,source,paid=false){
    const wage=id==='repair'?6:4;
    if(paid&&this.balance(site)<wage)return;
    const result=make(this,site,id,n.id);
    if(!result)return;
    let text=n.name+' · '+result+' at '+this.name(site);
    const s=this.s;
    if(paid&&this.pay(site,n.id,wage,'production shift')){
      const w=s.workers[n.id]??={shifts:0,earned:0};
      w.site=site;w.day=this.U.day();w.shifts++;w.earned+=wage;
      s.totals.wages+=wage;
      text+=' · earned '+money(wage);
    }
    s.totals.made++;
    this.note(text,site,n.id,source,undefined,!paid);
    return text;
  }
  // Existing shift workers fill real orders on the clock. Paid casual work
  // is separately chosen, travelled to and timed by the resident planner.
  onDuty(){
    const t=this.ctx.time;
    for(const site of ['marina','bakery','chippy','market','pub','cafe']){
      if(this.s.tasks[site]?.until>this.U.now()||this.ctx.econ.ceased?.(site))continue;
      const worker=(site==='marina'?this.ctx.npcs.list:this.ctx.econ.staffAt?.(site))?.find(n=>adult(n)&&!this.U.sick(n)&&!n.override&&
        !n.carried&&!n.onBus&&n.at===site&&n.plan?.some(b=>b.kind==='work'&&b.place===site&&b.s<=t.hour&&b.e>t.hour));
      if(!worker)continue;
      const id=recommend(this,site,options(this,site));
      if(id)this.produce(site,id,worker,'local');
    }
  }
  checkPlayer(){if(!this.near(this.s.player.site)||this.ctx.player.state==='down'||this.ctx.observer?.active)playerShift(this);}
  tick(){
    const s=this.s,slot=Math.floor(this.U.now()/600);
    if(slot<=s.last||this.ctx.time.hold||this.ctx.time.paused||!this.ctx.econ?.pay)return;
    s.last=slot;
    if(!s.started)this.begin();
    if(s.day!==this.U.day())this.startDay();
    tickProduction(this);
    roadTick(this);
    playerShift(this);
    orders(this);
    if(slot%6===0)this.onDuty();
    fillShelves(this);
    notice(this);
  }
  offers(n){return opportunities(this,n);}
  check(n,step){
    if(step.kind!=='supply'||typeof step.choice!=='string')return null;
    const item=opportunities(this,n,true).find(i=>i.id===step.choice);
    return item?{kind:'supply',choice:item.id,label:item.label,place:item.site,...(item.rate?{rate:item.rate}:{})}:null;
  }
  run(n,step,plan){return drives(step.choice)?drive(this,n,step,plan):work(this,n,step,plan);}
  atWork(n){
    if(this.drivers?.has(n.id))return describe(this,this.drivers.get(n.id));
    const task=this.s.tasks[n.at];
    return task?.id===n.id&&this.workerAt(n.at)===n?task.label:'';
  }
}
