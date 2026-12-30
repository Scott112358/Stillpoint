import { canVisit } from './joint-care.js';
import { projectScene, festivalSpot } from './joint-scene.js';
import { uses, tickUses } from './joint-uses.js';
import { makeU, money, hash } from './util.js';
import { adult } from './circles.js';
import { isAvailable } from './agency-actions.js';
import { budget, interested, limitFor, listings, liveProject,
  pounds, priceInPence, share, spec, wage } from './joint-assets.js';
import { registerShifts } from './shift-retries.js';
import { canWork, done, fail, settle, shift, taskName } from './joint-work.js';

import { lessons, succession, ties, touch, familyJob } from './joint-family.js';
import { management, checkDeal, deal, terms, lapse } from './joint-deals.js';
import { enrol, eligible, studies } from './joint-study.js';

const actions=new Set(['launch','back','withdraw','restore','operate']);
const titleOf=t=>typeof t==='string' && t.trim().length>=3 && t.length<=64 && !/[<>\p{Cc}\p{Cf}]/u.test(t)?t.trim():'';
const validMoney=a=>Number.isFinite(a)&&a>0&&a<=120&&pounds(priceInPence(a))===a;

export class JointProjects {
  constructor(ctx,record){
    this.ctx=ctx;this.U=makeU(ctx);this.record=record;this.load();registerShifts(this);
  }
  handles(kind){return actions.has(kind)||management.has(kind)||kind==='enrol';}
  load(data){
    this.seq=data?.seq||0;
    this.care=structuredClone(data?.care||{});
    this.lots=structuredClone(data?.lots||null);
    this.checkCatalogue=true;
    this.rows=structuredClone(data?.rows||[]);
    // Existing villages still have the original purchase and work records.
    for(const p of this.rows)if(p.acquired&&!p.ties){
      this.founders(p);
      for(const job of p.jobs)if(adult(this.U.npc(job.id))){
        touch(this,p,job.id,2,'Helped with repairs · '+job.job).skill=1;
      }
    }
    this.lastDay=data?.lastDay||0;
    this.courses=structuredClone(data?.courses||[]);
    projectScene(this);
  }
  serialize(){return structuredClone({seq:this.seq,lots:this.lots,care:this.care,rows:this.rows,courses:this.courses,lastDay:this.lastDay});}
  familyJob(n,jobs){return familyJob(this,n,jobs);}
  find(id){return this.rows.find(p=>p.id===id);}
  list(){
    return this.rows.map(p=>({...p,...spec(p),target:budget(p),balance:this.U.balance(p.id)}));
  }
  canVisit(n,site){return canVisit(this,n,site);}
  festivalSpot(n,c){return festivalSpot(this.ctx,n,c);}
  location(id){
    const p=this.find(id);
    if(!p||p.stage==='closed')return null;
    const d=spec(p);
    const boat=p.berth!=null&&this.ctx.life?.boats?.list?.find(b=>b.model==='motorboat'&&b.src.idx===p.berth);
    const site=p.slot?.until>this.U.now()&&p.slot.site||d.site;
    const where=boat||this.U.placePos(site);
    if(where&&p.event?.began)return {x:where.x,z:where.z,gathering:true,label:this.U.placeName(site)};
    return where?{x:where.x,z:where.z,label:boat?'Berth '+(p.berth+1)+' · '+p.title:this.U.placeName(site)}:null;
  }
  atWork(n){
    const p=this.rows.find(p=>p.slot?.id===n.id&&p.slot.until>this.U.now()&&(p.slot.site||spec(p).site)===n.at);
    if(!p)return '';
    const d=spec(p);
    return p.title+' · '+(p.stage==='ready'?p.slot.label||d.activity:taskName(p));
  }
  note(p,text,source='local',actor){
    p.log.unshift({text,day:this.U.day(),source,actor});
    if(p.log.length>22)p.log.pop();
  }
  announce(p,text,kind){
    this.note(p,text);
    for(const member of p.shares){
      const id=member.id;
      if(!adult(this.U.npc(id)))continue;
      this.record(id,text,{kind,link:p.id,person:id!==p.lead?p.lead:null});
      this.U.remember(id,text,{kind:'project',key:p.id+'/'+kind+(kind==='service'?p.sales:''),priority:'high',valence:kind==='closed'?-.2:.5,
        about:p.shares.map(s=>s.id).filter(x=>x!==id)});
    }
    this.U.news(text);
  }
  fact(id){
    const p=this.rows.find(q=>q.offer?.reply===id)||this.rows.find(q=>liveProject(q)&&share(q,id));
    if(!p){
      const learnt=this.rows.find(q=>ties(q,id)?.teacher);
      return learnt?learnt.title+' · '+ties(learnt,id).why+'.':'';
    }
    if(!share(p,id))return 'I have an offer to join '+p.title+'.';
    const d=spec(p),link=ties(p,id);
    return p.title+' · '+(p.stage==='raising'?'Raising funds for a '+d.label:
      (p.shares.length===1?'I own a ':'I co-own a ')+d.label+'. '+(p.stage==='ready'?'Ready to use.':p.stage==='service'?'Waiting for a service.':p.jobs.length+' of '+d.tasks.length+' repairs done.')+(link?' '+link.why+'.':'')+
      (p.offer?.reply===id?' I have a share offer to consider.':p.motion?' We are voting on expansion.':''));
  }
  openLot(n,lot){
    return lot && (!lot.former||lot.former===n.id||this.U.day()>(lot.offered||1)+10) &&
      (lot.relist||0)<=this.U.day() &&
      !this.rows.some(p=>liveProject(p)&&p.lot===lot.id);
  }
  headroom(n,p){
    if(!p||p.stage!=='raising'||p.until<this.U.day()||p.due.length)return 0;
    const s=share(p,n.id),goal=budget(p);
    if(s?.paidDay===this.U.day()||(!s&&p.shares.length>=8))return 0;
    return pounds(Math.max(0,Math.min(limitFor(this.U,n)*100,priceInPence(goal)-priceInPence(this.U.balance(p.id)),
      Math.floor(.7*goal)*100-(s?.pence||0))));
  }
  canLead(n){
    return adult(n) && limitFor(this.U,n)>=5 && this.rows.filter(p=>p.stage==='raising').length<5 &&
      !this.rows.some(p=>p.lead===n.id&&liveProject(p));
  }
  catalogue(){
    if(this.checkCatalogue){
      const known=new Set(this.lots?.map(l=>l.type));
      this.lots??=[];
      for(const l of listings(this.U))if(!known.has(l.type))this.lots.push({...l,offered:this.U.day()});
      this.checkCatalogue=false;
    }
    return this.lots;
  }
  options(n,aim){
    if(!adult(n)||!this.ctx.econ?.pay)return;
    const U=this.U,day=U.day();
    // Rotate the short list, preserving first refusal and personal interests.
    // Otherwise the original four lots hide every later addition.
    const lots=this.canLead(n)?this.catalogue().filter(l=>this.openLot(n,l)).map(l=>{
      const d=spec(l),target=budget(l),family=l.former===n.id;
      const rank=(family?4:0)+(interested(n,l,aim)?2:0)+hash([n.id,l.id,day])%100/100;
      return {lot:l.id,asset:d.label,site:d.site,family,target,max:Math.min(limitFor(U,n),Math.floor(.7*target)),
        purpose:d.activity,volunteer:d.volunteer,rank};
    }).sort((x,y)=>y.rank-x.rank).slice(0,5).map(({rank,...lot})=>lot):[];
    const projects=[];
    for(const p of this.rows){
      if(!liveProject(p))continue;
      const d=spec(p),s=share(p,n.id),mine=!!s,invited=p.invited===n.id && p.read;
      const stake=this.headroom(n,p),available=canWork(p,n,day)&&!(p.slot?.until>U.now()&&p.slot.id!==n.id);
      const business=terms(this,p,n);
      if(!mine&&!stake&&!available&&!business)continue;
      const options=available&&p.stage==='ready'?uses(this,p,n):undefined;
      if(!mine&&!stake&&!business&&options?.length===0)continue;
      const choices=options?.map(({id,label,person})=>({id,label,person}));
      const task=available&&options?.length!==0?(p.stage==='ready'?'operate':'restore'):null;
      const heard=p.air?.day>=day-2&&p.air.ids.includes(n.id);
      projects.push({project:p.id,title:p.title,asset:d.label,lead:p.lead,site:d.site,stage:p.stage,mine,business,invited:!!invited,
        affinity:U.aff(n.id,p.lead),stake,task,choices,volunteer:d.volunteer,heard, next:task==='restore'?taskName(p):task?d.activity:null,
        fee:task==='restore'?wage:undefined,daysLeft:p.stage==='raising'?p.until-day:undefined});
    }
    const priority=x=>x.business?.offer?.reply||x.business?.motion?.canVote?5:x.invited?4:x.heard?3:x.task==='operate'&&x.volunteer&&x.choices?.some(c=>c.person)?2.5:x.mine&&x.task?2:x.mine||x.stake?1:0;
    projects.sort((x,y)=>priority(y)-priority(x));
    return {limit:limitFor(U,n),course:studies(this,n),lots,projects:projects.slice(0,8)};
  }
  check(n,s){
    if(!adult(n)||!this.ctx.econ?.pay||!this.handles(s.kind))return null;
    const {kind,project,lot,person,amount}=s;
    if(kind==='enrol')return eligible(this,n)?{kind}:null;
    if(kind==='launch'){
      const item=this.catalogue().find(l=>l.id===lot),title=titleOf(s.title);
      if(!this.canLead(n)||!this.openLot(n,item)||!title||!validMoney(amount)||amount<5||
        amount>limitFor(this.U,n)||amount>Math.floor(.7*budget(item)))return null;
      if(person!=null&&(!adult(this.U.npc(person))||person===n.id||!this.ctx.phones?.text||
        !this.ctx.phones.contacts?.(n.id)?.some(a=>a.id===person)))return null;
      return {kind,title,lot,amount,person};
    }
    const p=this.find(project);
    if(!p||!liveProject(p))return null;
    if(management.has(kind))return checkDeal(this,p,n,s);
    if(kind==='back')return validMoney(amount)&&amount<=this.headroom(n,p)?{kind,project,amount}:null;
    if(kind==='withdraw')return p.stage==='raising'&&share(p,n.id)?{kind,project}:null;
    if(!canWork(p,n,this.U.day())||kind!==(p.stage==='ready'?'operate':'restore'))return null;
    const options=kind==='operate'?uses(this,p,n):undefined;
    if(!options)return s.choice==null?{kind,project}:null;
    const choice=options.find(x=>x.id===s.choice);
    return choice?{kind,project,choice:choice.id,label:choice.label}:null;
  }
  run(n,step,plan){
    const U=this.U,s=this.check(n,step);
    if(!s||U.npc(n.id)!==n||!isAvailable(this.ctx,n)){
      const row=this.find(step.project);
      if(row?.slot?.id===n.id&&row.slot.link===plan.link)delete row.slot;
      return fail('That project opportunity has changed.');
    }
    const {kind,amount,person}=s;
    if(kind==='enrol')return enrol(this,n,plan.source);
    let p=this.find(s.project);
    if(management.has(kind))return deal(this,p,n,s,plan.source);
    if(kind==='launch'){
      const lot=this.lots.find(l=>l.id===s.lot);
      let id;
      do{id='partnership-'+ ++this.seq;}while(U.balance(id)||this.find(id));
      p={id,lot:lot.id,former:lot.former,type:lot.type,price:lot.price,title:s.title,
        aim:plan.motive||plan.goal,berth:lot.berth,lead:n.id,source:plan.source,started:U.day(),until:U.day()+11,inspiredBy:plan.inspiredBy,stage:'raising',
        shares:[],jobs:[],log:[],due:[],sales:0,revenue:0,distributed:0,returned:0};
    }
    if(kind==='launch'||kind==='back'){
      if(U.pay(n.id,p.id,amount,'joint project stake')!==amount)return fail('Unable to set aside the money.');
      if(kind==='launch')this.rows.unshift(p);
      let owner=share(p,n.id);
      if(!owner){owner={id:n.id,pence:0,income:0};p.shares.push(owner);}
      owner.pence+=priceInPence(amount);owner.paidDay=U.day();
      const text=n.name+(kind==='launch'?' proposed '+p.title+' and put in ':' put ')+money(amount)+
        (kind==='launch'?'.':' into '+p.title+'.');
      this.note(p,text,plan.source,n.id);
      if(kind==='launch'){
        U.news(text+' Seeking partners for a '+spec(p).label+' at '+U.placeName(spec(p).site)+'.');
        if(person){
          p.invited=person;
          this.ctx.phones.text(n.id,person,'Interested in '+p.title+'? We can share a '+spec(p).label+
            '. Our target is '+money(budget(p))+'.',{kind:'partnership',expireH:36}).then(reply=>{
            if(reply?.read && this.find(p.id)===p && p.stage==='raising')p.read=true;
          }).catch(()=>{});
        }
      }else if(n.id!==p.lead)this.record(p.lead,text,{kind:'back',link:p.id,person:n.id,source:plan.source});
      this.purchase(p);
      return kind==='launch'?{...done(text),project:p.id}:done(text);
    }
    if(kind==='withdraw'){
      if(n.id===p.lead){this.close(p,'The organiser withdrew.');return done('Ended the appeal for '+p.title+'.');}
      const s=share(p,n.id),refund=pounds(s.pence);
      if(U.pay(p.id,n.id,refund,'project withdrawal')!==refund)return fail('Could not return this stake.');
      p.shares.splice(p.shares.indexOf(s),1);
      if(p.invited===n.id)delete p.invited;
      const text=n.name+' took back '+money(refund)+' from '+p.title+'.';
      this.note(p,text,plan.source,n.id);U.bond(n.id,p.lead,-1);return done(text);
    }
    return shift(this,p,n,step,plan);
  }
  founders(p){
    for(const s of p.shares)touch(this,p,s.id,1,p.former===s.id?'Back in my family':'Part of the '+spec(p).label+' partnership');
  }
  purchase(p){
    const U=this.U;
    if(p.stage!=='raising'||p.shares.length<2||U.balance(p.id)!==budget(p))return;
    if(U.pay(p.id,'outside',p.price,'second-hand equipment')!==p.price)return;
    p.stage='repair';p.acquired=U.day();
    this.founders(p);
    const d=spec(p);
    this.announce(p,p.title+' bought the '+d.label+' for '+money(p.price)+'. '+
      money(U.balance(p.id))+' set aside for repairs at '+U.placeName(d.site)+'.','bought');
    for(const s of p.shares)if(s.id!==p.lead)U.bond(s.id,p.lead,2);
  }
  close(p,why){
    if(p.stage!=='raising')return;
    p.stage='closed';p.closed=this.U.day();
    this.lots.find(l=>l.id===p.lot).relist=p.closed+4;
    p.due=p.shares.map(s=>({id:s.id,pence:s.pence,refund:true}));
    settle(this,p);
    this.announce(p,p.title+' closed before purchase. '+why+' Stakes '+(p.due.length?'are being returned.':'returned.'),'closed');
  }
  inherit(id,heir){
    const to=heir||'council';
    this.courses=this.courses.filter(c=>c.id!==id);
    for(const p of this.rows){
      lapse(this,p,id);
      if(p.ties)p.ties=p.ties.filter(t=>t.id!==id);
      if(p.invited===id)delete p.invited;
      for(const d of p.due)if(d.id===id)d.id=to;
      const s=share(p,id);
      if(!s||!liveProject(p))continue;
      succession(this,p,id,to);
      if(p.stage==='raising')this.close(p,'The partnership changed.');
    }
  }
  refreshLots(day){
    // A growing cohort can bring new former possessions to market. A
    // busy trade can also draw another seller, within local capacity.
    const fresh=listings(this.U), all=this.lots;
    const add=lot=>{
      const next={...lot,offered:day};
      if(lot.type==='skiff')next.berth=all.filter(l=>l.type===lot.type).length;
      all.push(next);
    };
    for(const item of fresh)if(item.former&&!all.some(l=>l.id===item.id))add(item);
    if(day%28!==0)return;
    for(const type of new Set(all.map(l=>l.type))){
      const lots=all.filter(l=>l.type===type);
      if(lots.length>=3 || !lots.every(l=>this.rows.some(p=>p.lot===l.id && (p.sales>=4||p.uses>=6))))continue;
      const existing=lots[0];
      add({type,price:existing.price,id:'lot-'+type+'-resale-'+day});
    }
  }
  tick(){
    if(this.lots&&this.checkCatalogue)this.catalogue();
    tickUses(this);
    lessons(this);
    const day=this.U.day();
    if(day===this.lastDay)return;
    this.lastDay=day;
    if(this.lots&&day%7===0)this.refreshLots(day);
    for(const p of this.rows){
      lapse(this,p);
      if(p.due.length)settle(this,p);
      if(p.stage!=='raising')continue;
      if(day>p.until){
        if(!p.extended&&p.shares.length>1&&this.U.balance(p.id)>=budget(p)*.65&&
          p.shares.every(s=>this.U.aff(s.id,p.lead)>=0)){
          p.extended=true;p.until+=5;
          this.announce(p,p.title+' agreed five extra days to reach the target.','extended');
        }else this.close(p,'The funding deadline passed.');
      }
    }
    this.rows=this.rows.filter(p=>p.stage!=='closed'||day-p.closed<=14||p.due.length);
  }
}
