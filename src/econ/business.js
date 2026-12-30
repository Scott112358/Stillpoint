// Private high-street premises. Essential suppliers and public/charity
// services retain their existing safety net. All sums in this file are £.
import { backerInterest, changedPlan } from '../minds/inquiry-effects.js';
import { SHOPS, OWNERS, WAGES, fmtH } from './catalog.js';
import { Livelihoods } from './livelihoods.js';

const firms=['bakery','cafe','market','pub','chippy','newsagent','gym','boutique','outfitters'];
const fresh=()=>({stage:'open',pressure:0,owner:null,investor:null,advance:0,until:0,history:[]});
const round=n=>Math.round(n*100)/100;
export class Businesses {
  constructor(E) {
    this.E=E;
    this.firms=Object.fromEntries(firms.map(id=>[id,fresh()]));
    this.work=new Livelihoods(this);
  }
  save(){return structuredClone({firms:this.firms,work:this.work.state});}
  load(d){
    for(const id of firms)this.firms[id]={...fresh(),...structuredClone(d?.firms?.[id])};
    this.work.load(d?.work);
  }
  closed(id){return this.firms[id]?.stage==='closed';}
  hiring(id){const r=this.firms[id];return !r || (r.stage==='open'&&!this.debt(id));}
  debt(id){return this.E.payroll.claims.reduce((sum,c)=>sum+(c.payer===id?c.pence:0),0)/100;}
  staff(id){return this.E.npcList().filter(n=>WAGES[n.jobKey]?.[1]===id&&!n.life?.dead);}
  owner(id){
    const r=this.firms[id];
    if(r?.owner)return this.E.npc(r.owner);
    if(!this.closed(id))return this.E.npcList().find(n=>OWNERS[n.jobKey]===id);
  }
  inherit(id,heir){
    for(const r of Object.values(this.firms)){
      if(r.owner===id)r.owner=heir?.age>=18?heir.id:null;
      if(r.investor===id)r.investor=heir?.id||'council';
    }
  }
  hours(id){
    const r=this.firms[id],d=SHOPS[id];
    if(!r||r.stage==='open')return null;
    if(r.stage==='closed')return {...d,shut:[0,1,2,3,4,5,6]};
    return {...d,open:[d.open[0]+1,d.open[1]-1.5]};
  }
  // Avoid ordering another batch of perishables on an empty rota.
  dark(id){
    const E=this.E;
    if(!this.firms[id]||E.simulating||!E.ctx.lives?.currentBlock)return false;
    return !this.staff(id).some(n=>!n.life?.today?.off&&n.plan?.some(b=>b.kind==='work'&&b.place===id));
  }
  view(id){
    const r=this.firms[id]; if(!r)return null;
    const d=this.hours(id)||SHOPS[id];
    return {stage:r.stage,owner:this.owner(id)?.name,investment:r.advance,investor:this.E.npc(r.investor)?.name,
      wages:this.debt(id),hours:this.closed(id)?null:d.open.map(fmtH).join(' to '),history:r.history.slice(-5).reverse()};
  }
  report(id,kind,text,people=[]){
    const E=this.E,r=this.firms[id],day=E.clock.day;
    if(r){r.history.push({day,kind,text});if(r.history.length>12)r.history.shift();}
    E.ledger.note('business',text);
    E.emit('econ:trade',{day,placeId:id,kind,text,ids:[...new Set(people.filter(Boolean).map(n=>n.id))]});
  }
  // A named local risks savings, keeping enough for their own household.
  // No rescue if nobody can afford it. Close contacts and workers get first refusal.
  backer(id,amount,trace){
    const E=this.E,r=this.firms[id],owner=this.owner(id),staff=this.staff(id);
    const rank=n=>(staff.includes(n)?4:0)+(n.traits?.includes('restless')?2:0)+
      (staff.some(s=>s.kin?.siblings?.includes(n.id)||s.kin?.partner===n.id)?3:0)+E.ledger.balance(n.id)/5000;
    const candidates=E.npcList().filter(n=>n!==owner&&n.id!==r.lastOwner&&n.age>=21&&n.age<75&&!n.life?.dead&&
      !n.life?.hospital&&!E.ctx.justice?.isHeld?.(n.id)&&!E.households.of(n.id)?.arrears&&
      !Object.values(this.firms).some(f=>f.owner===n.id||f.investor===n.id)&&!OWNERS[n.jobKey]&&
      E.ledger.balance(n.id)>=amount+(n.traits?.includes('frugal')?2500:1200))
      .sort((a,b)=>rank(b)-rank(a));
    // Only the original funding round considers a potential backer's visit.
    // A public price says nothing about insolvency or the private cash balance.
    if(!trace||E.simulating||candidates.length<2)return candidates[0];
    let best=candidates[0],score=-Infinity,note;
    for(const n of candidates){
      const view=backerInterest(E.ctx,n,id),weight=rank(n)+(view?.weight||0);
      if(weight>score){score=weight;best=n;note=view?.note;}
    }
    if(note&&best!==candidates[0])trace.event=note.event;
    return best;
  }
  invest(id,r){
    if(r.advance||r.attempted)return;
    r.attempted=true;
    const E=this.E,amount=600,trace={},n=this.backer(id,amount,trace);
    if(!n||!E.ledger.pay(n.id,id,amount,'local investment'))return;
    r.investor=n.id;r.advance=amount*1.05;
    if(trace.event)changedPlan(E.ctx,n,trace.event,'I backed '+E.orgName(id)+
      ' after checking the place for myself.');
    this.report(id,'investment',n.name+' invested £600 in '+E.orgName(id)+' for up to £630 from future takings.',[n,...this.staff(id)]);
  }
  change(id,r,stage){
    r.stage=stage;
    const ctx=this.E.ctx;
    for(const n of this.staff(id)) ctx.npcs?.replan?.(n.id);
    ctx.lives?.tradeChanged?.();
    if(stage==='closed')for(const ad of [...(this.E.ads?.list||[])])if(ad.placeId===id)this.E.ads.end(ad);
  }
  close(id,r){
    const E=this.E,staff=this.staff(id),owner=this.owner(id);
    r.lastOwner=owner?.id;r.owner=null;r.until=E.clock.day+5;
    this.change(id,r,'closed');
    this.report(id,'closure',E.orgName(id)+' has ceased trading. The premises are up for sale.',[owner,...staff]);
    for(const n of staff)this.work.leave(n,id);
    E.payroll.settle(id,0);
  }
  auction(id,r){
    const E=this.E;
    if(E.clock.day<r.until)return;
    r.until=E.clock.day+4;
    const amount=Math.max(900,Math.ceil(this.debt(id))+650);
    const hire=this.work.applicant(id);
    if(!hire)return;
    const n=this.backer(id,amount);
    if(!n||!E.ledger.pay(n.id,id,amount,'purchase of business'))return;
    r.owner=n.id;r.pressure=0;r.attempted=true;r.review=E.clock.day+7;
    E.payroll.settle(id,400);
    this.change(id,r,'short');
    this.report(id,'takeover',n.name+' took over '+E.orgName(id)+' for £'+amount+'. Trading resumes on shorter hours.',[n]);
    this.work.hire(...hire);
  }
  daily(day){
    const E=this.E,L=E.ledger;
    for(const [id,r] of Object.entries(this.firms)){
      if(this.closed(id)){this.auction(id,r);continue;}
      const cash=L.balance(id),debt=this.debt(id),loan=E.payroll.loans[id]||0;
      const risk=debt>0 || cash<150 || (loan>1050&&cash<450);
      if(!risk&&cash>800&&r.advance){
        const paid=L.pay(id,r.investor,Math.min(r.advance,(cash-800)*.2),'investment return');
        r.advance=round(r.advance-paid);if(!r.advance)r.investor=null;
      }
      if(!risk&&cash>1400&&!loan&&!r.advance&&r.owner)
        L.pay(id,r.owner,(cash-1400)*.1,'owner dividend');
      r.pressure=risk?r.pressure+1:Math.max(0,r.pressure-1);
      if(r.stage==='open'&&(r.pressure>=3||debt>0)){
        this.change(id,r,'short');r.review=day+5;
        this.report(id,'hours',E.orgName(id)+' now opens from '+this.view(id).hours+' and has frozen hiring.',this.staff(id));
        this.invest(id,r);
      }
      if(r.stage!=='short')continue;
      const staff=this.staff(id);
      if(debt>0&&r.pressure>=5&&staff.length>1&&day>=(r.nextLoss||0)){
        const n=staff.filter(n=>n!==this.owner(id)).sort((a,b)=>(E.payroll.owed.get(b.id)||0)-(E.payroll.owed.get(a.id)||0))[0];
        if(n){this.work.leave(n,id);r.nextLoss=day+4;}
      }
      if((debt>0&&r.pressure>=9)||(cash<100&&r.pressure>=12)){
        this.close(id,r);continue;
      }
      if(!staff.length){
        const hire=this.work.applicant(id);
        if(hire)this.work.hire(...hire);
        else if(day>=r.review)this.close(id,r);
        continue;
      }
      if(day>=r.review&&!r.pressure&&!debt&&cash>=450){
        this.change(id,r,'open');r.attempted=false;
        this.report(id,'recovery',E.orgName(id)+' restored its usual opening hours and lifted its hiring freeze.',this.staff(id));
      }
    }
    this.work.daily(day);
  }
}
