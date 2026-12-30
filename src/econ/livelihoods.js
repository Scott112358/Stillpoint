import { registerTraining, studySessions, checkAttendance } from './training-retries.js';
import { JOBS } from '../npc/jobs.js';
import { WAGES } from './catalog.js';
import { ITEMS } from '../player/needs.js';

import { researchJob } from '../town/research-goals.js';
import { considerMove } from './loyalty.js';

const fresh=()=>({seekers:{},stall:null});
export const courses=['office','smcashier','barista','outfitassist','newsagent','shopassist'];
const fit=(E,n)=>n&&!E.education?.reserved(n.id)&&n.age>=18&&n.age<66&&!n.life.dead&&!n.life.hospital&&n.life.health>.55&&
  !n.life.today?.off&&!n.life.today?.caring&&!n.life.collapsed&&!E.ctx.justice?.isHeld?.(n.id);
const eligible=(n,k)=>n.age>=JOBS[k].ages[0]&&n.age<=JOBS[k].ages[1];
const food=new Set(['cafe','bakery','market','chippy','pub']);
export class Livelihoods {
  constructor(trade){this.trade=trade;this.E=trade.E;this.state=fresh();registerTraining(this,courses);}
  load(state){
    this.hide();
    this.studyMinute=null;
    this.state=state?structuredClone(state):fresh();
  }
  leave(n,id){
    const E=this.E,job=n.jobKey;
    E.ctx.lives.changeTrade(n,'jobless');
    this.state.seekers[n.id]={day:E.clock.day,from:id,job,lessons:0};
    const owed=E.payroll.owed.get(n.id);
    this.trade.report(id,'jobLoss',n.name+(id==='square'?' gave up the pitch in Clock Square. ':' left '+E.orgName(id)+'. ')+(owed?'£'+owed.toFixed(2)+' in wages still due.':'Looking for work.'),[n]);
    if(n.needs)n.needs.stress=Math.min(1,(n.needs.stress||0)+.15);
  }
  hire(n,k){
    const id=JOBS[k].place;
    this.E.ctx.lives.changeTrade(n,k);
    delete this.state.seekers[n.id];
    this.trade.report(id,'newJob',n.name+' found work as '+JOBS[k].label+'.',[n]);
  }
  // First offer a reopened shop to someone with experience there.
  applicant(id){
    const E=this.E,people=E.npcList().filter(n=>fit(E,n)&&!n.life.shift);
    const keys=Object.keys(WAGES).filter(k=>WAGES[k][1]===id&&JOBS[k]?.shift&&!['landlord','cafeowner','outfitter'].includes(k));
    const rank=n=>{
      const a=this.state.seekers[n.id];
      if(n.jobKey==='jobless')return a?.course&&E.clock.day-a.day<7?0:a?.from===id?5:4;
      if(n.jobKey==='student')return 3;
      // An experienced worker will move for a better wage or to escape
      // unpaid shifts, but not if they are their old employer's only cover.
      const [,from]=WAGES[n.jobKey]||[];
      if(!['shopassist','outfitassist','fashassist','barista','bakeshop','smcashier','barstaff','office'].includes(n.jobKey)||
        from===id||this.trade.staff(from).filter(x=>!x.life.hospital).length<3)return 0;
      if(E.payroll.owed.get(n.id))return 2;
      return keys.some(k=>eligible(n,k)&&E.payroll.rate(k)>E.payroll.rate(n.jobKey))||n.traits?.includes('restless')?1:0;
    };
    const candidates=people.filter(n=>keys.some(k=>eligible(n,k))&&rank(n)).sort((a,b)=>rank(b)-rank(a));
    for(const n of candidates){
      const k=this.state.seekers[n.id]?.job;
      const job=keys.includes(k)&&eligible(n,k)?k:keys.find(k=>eligible(n,k));
      if(considerMove(E,n,job))return [n,job];
    }
    return null;
  }
  daily(day){
    const E=this.E,s=this.state;
    for(const id of Object.keys(s.seekers))if(E.npc(id)?.jobKey!=='jobless')delete s.seekers[id];
    const stall=s.stall,holder=stall&&E.npc(stall.id);
    if(stall){
      this.hide();
      if(holder?.jobKey!=='stallholder'||holder.life.dead||day-stall.lastSale>=4){
        if(holder?.jobKey==='stallholder'&&!holder.life.dead)this.leave(holder,'square');
        this.trade.report('square','stallClosed',stall.name+' stopped trading in Clock Square.',[holder]);
        s.stall=null;
      }else {stall.stock=0;stall.customers={};} // unsold food spoils overnight
    }
    for(const n of E.npcList()){
      if(n.jobKey!=='jobless'||!fit(E,n))continue;
      const a=s.seekers[n.id]??={day,lessons:0};
      if(a.adDay!=null&&E.recruitment.studying(n,a))continue;
      if(a.searchIssue&&E.ctx.town?.agency?.persistence?.pending(n,a.searchIssue))continue;
      delete a.searchIssue;
      if(day<=a.day)continue;
      const independent=n.traits?.some(t=>['restless','proud','chatty'].includes(t))||food.has(a.from);
      // After giving up a pitch, try a different livelihood before risking
      // another licence fee. A new career can make trading viable later.
      if(a.from!=='square'&&!a.course&&!s.stall&&independent&&E.ledger.balance(n.id)>=180&&!E.households.of(n.id)?.arrears&&
         E.ledger.pay(n.id,'council',45,'market pitch')){
        s.stall={id:n.id,name:(n.first||n.name)+'’s Bake Stand',stock:0,price:1.55,sold:0,lastSale:day,
          pitch:this.pitch()};
        E.ctx.lives.changeTrade(n,'stallholder');
        delete s.seekers[n.id];
        this.trade.report('square','startup',n.name+' opened a pastry stall in Clock Square after paying £45 for a pitch.',[n]);
        continue;
      }
      if(!a.course||!this.trade.hiring(JOBS[a.course]?.place)||!eligible(n,a.course)){
        a.course=courses.filter(k=>eligible(n,k)&&k!==a.job&&this.trade.hiring(JOBS[k].place)&&!E.recruitment?.advertised(k))
          .sort((a,b)=>this.trade.staff(WAGES[a][1]).length-this.trade.staff(WAGES[b][1]).length||
            Number(researchJob(E.ctx,n,b))-Number(researchJob(E.ctx,n,a)))[0];
        a.lessons=0;
        if(a.course)this.trade.report('library','training',n.name+' is retraining at the library to work as '+JOBS[a.course].label+'.',[n]);
      }
      if(a.lessons>=2&&a.course)this.hire(n,a.course);
    }
  }
  // The rescheduled class may start and finish between hourly ticks.
  attendance(){
    const t=this.E.ctx.time,minute=Math.floor(t.worldSeconds/60);
    if(t.paused||t.hold||this.studyMinute===minute)return;
    this.studyMinute=minute;
    checkAttendance(this,minute,fit);
  }
  hour(h){
    const E=this.E,ctx=E.ctx,s=this.state,day=E.clock.day;
    studySessions(this,h,fit);
    const stall=s.stall;
    if(!stall||!this.serving()||stall.lastHour===day*24+h)return;
    stall.lastHour=day*24+h;
    const n=E.npc(stall.id);
    if(stall.baked!==day&&E.ledger.pay(n.id,'outside',18,'stall ingredients')){
      stall.stock=36;stall.baked=day;
    }
    if(stall.stock>0)this.sell('outside',Math.min(stall.stock,2+Math.floor(E.rng()*4)));
  }
  pitch(){
    const ctx=this.E.ctx,block=ctx.layout?.place('square')?.block;
    if(!block)return;
    const b=ctx.layout.buildRect(...block);
    // Use the same civic block as the fountain. The old project anchors
    // were set before the roads moved and can fall on a parking bay.
    return ctx.town?.T?.props?.free(b.x1-24,(b.z0+b.z1)/2+1,4,'pastry',1.5,1.5);
  }
  serving(){
    const E=this.E,s=this.state.stall,n=s&&E.npc(s.id);
    return !!(n&&n.jobKey==='stallholder'&&fit(E,n)&&n.life.shift?.place==='square'&&
      E.ctx.lives.currentBlock(n)?.place==='square'&&E.weather!=='storm');
  }
  sell(buyer,qty=1){
    const s=this.state.stall,E=this.E;
    if(!s||!this.serving()||qty<=0||!Number.isInteger(qty)||s.stock<qty||buyer===s.id)return false;
    if(!E.ledger.pay(buyer,s.id,s.price*qty,'market pastries'))return false;
    s.stock-=qty;s.sold+=qty;s.lastSale=E.clock.day;
    if(buyer==='player'){
      E.ctx.player.inventory.add(ITEMS.pastry);
      E.emit('econ:sale',{buyer,seller:s.id,placeId:'square',item:'pastry',qty,unit:s.price,price:s.price*qty,cat:'stall'});
    }
    return true;
  }
  // Price-sensitive day trippers switch to the independent stall.
  divert(id,it){
    const s=this.state.stall;
    return !!(s?.stock&&food.has(id)&&['pastry','cake','sausage_roll','scone'].includes(it.id)&&
      it.price>s.price&&this.E.rng()<.3&&this.sell('outside'));
  }
  passers(){
    const s=this.state.stall,E=this.E;
    if(!s?.stock||!this.at||!this.serving())return;
    for(const n of E.npcList()){
      if(n.id===s.id||n.hidden||n.inside||n.life?.shift||!(n.needs?.hunger>.55)||
         Math.hypot(n.position.x-this.at.x,n.position.z-this.at.z)>3||
         E.ledger.balance(n.id)<5||s.customers?.[n.id]===E.clock.day)continue;
      if(!this.sell(n.id))continue;
      (s.customers??={})[n.id]=E.clock.day;
      n.needs.hunger=Math.max(0,n.needs.hunger-.22);
      E.ctx.wellbeing?.meal?.(n,.22,false);
      E.emit('econ:sale',{buyer:n.id,placeId:'square',item:'pastry',qty:1,unit:s.price,price:s.price,cat:'food'});
    }
  }
  hide(){
    if(!this.at)return;
    this.E.ctx.town?.T?.props?.remove('independent-stall');
    this.unregister?.();this.at=null;
  }
  display(){
    const E=this.E,ctx=E.ctx,s=this.state.stall;
    if(!s||!this.serving())return this.hide();
    const n=E.npc(s.id),p=n.position;
    if(n.hidden||n.speed>.2||n.at!=='square')return this.hide();
    if(this.at&&Math.hypot(this.at.x-p.x,this.at.z-p.z)<.7)return;
    this.hide();
    const spot=this.at={x:p.x,z:p.z};
    ctx.town?.T?.props?.add('independent-stall','stall',{col:'#b45139'},{x:p.x,z:p.z-.6});
    this.unregister=ctx.interact?.register({id:'independent-stall',kind:'shop',radius:2.4,priority:1,
      getPosition:v=>v.set(spot.x,0,spot.z),
      actions:()=>ctx.time.paused?[]:[{key:'E',label:s.name+' · '+(s.stock?'Pastry £1.55':'Sold out'),run:()=>{
        ctx.ui.toast(this.sell('player')?'Bought a custard pastry.':s.stock?'Unable to buy a pastry.':'Sold out for today.');
      }}]});
  }
}
