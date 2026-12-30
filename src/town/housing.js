import { adult, demand, purpose, terms, eligible, invite } from './housing-terms.js';
import { HOUSING_SITES, HOME_ALTERATIONS } from '../core/layout.js';
import { hash, money } from './util.js';
import { commission, specification, supplies, work } from './housing-work.js';

const initial=()=>({finished:{},news:[],next:0});
const free=(U,n)=>adult(n)&&!U.sick(n)&&!n.life.shift&&!n.life.holiday?.away&&!n.life.collapsed&&!U.ctx.justice?.isHeld?.(n.id);
const sites=[...HOUSING_SITES,...HOME_ALTERATIONS];
const byId=new Map(sites.map(x=>[x.id,x]));
const byHome=new Map(sites.map(x=>[x.home,x]));
const changes=new Map();
for(const x of HOME_ALTERATIONS){
  if(!changes.has(x.parent))changes.set(x.parent,[]);
  changes.get(x.parent).push(x);
}
const labels={homes:'homes for residents',cost:'cost',green:'green space',jobs:'local jobs',noise:'noise'};

export class Housing {
  constructor(O){this.O=O;this.U=O.U;this.C=O.C;this.T=O.T;}
  get state(){return this.O.state.housing??=initial();}
  site(id){return byId.get(id);}
  tenure(home){
    const site=byHome.get(home),r=site&&this.state.finished[site.id];
    if(r)return {kind:r.kind||'market',owner:r.owner,applicant:r.applicant,day:r.day};
  }
  planning(home){
    const s=this.state,p=s.petition||s.build,site=p&&this.site(p.site);
    return !!site&&(site.parent===home||site.home===home);
  }
  bedLimit(home){
    const list=changes.get(home);
    if(!list)return;
    const s=this.state,p=s.petition||s.build;
    return list.find(x=>s.finished[x.id]||x.kind==='split'&&p?.site===x.id)?.beds;
  }
  alterations(home){
    if(!changes.has(home)||this.bedLimit(home))return [];
    return changes.get(home).filter(x=>(this.O.state.cooldown['housing/'+x.id]||0)<=this.U.day());
  }
  valid(p){
    const n=this.U.npc(p.id),site=this.site(p.site);
    if(!site||!adult(n)||site.parent&&changes.get(site.parent).some(x=>this.state.finished[x.id]))return;
    const t=terms(this,n,site,p.kind||'market');
    if(t.land!==(p.land||0)||t.owner!==p.owner||!eligible(this,n,site,t))return;
    return t;
  }
  stage(id){
    const s=this.state;
    return s.finished[id]?4:s.build?.site===id?s.build.stage:0;
  }
  record(text,source='local'){
    const s=this.state;
    s.news.unshift({day:this.U.day(),text,source});
    s.news.length=Math.min(20,s.news.length);
    this.O.stamp=-1;
  }
  view(){
    const s=this.state,b=s.build;
    return {petition:s.petition,news:s.news.slice(0,8),build:b&&{...b,supplies:supplies(this.T,b),balance:this.U.balance('housing')},
      sites:sites.filter(x=>!x.parent||this.stage(x.id)||s.petition?.site===x.id)
        .map(({id,name,home,kind,beds,parent})=>({id,name,home,kind,beds,parent,stage:this.stage(id),finished:s.finished[id]}))};
  }
  options(n){
    const p=this.U.placePos(n.home),s=this.state;
    const score=x=>{
      const door=x.address.entrance;
      const distance=p?Math.hypot(door.x-p.x,door.z-p.z):0;
      return (s.consulted?.[x.id]||0)*1000+distance+hash(n.id+'site'+x.id)%60;
    };
    return HOUSING_SITES.filter(x=>!this.stage(x.id)&&
      (this.O.state.cooldown['housing/'+x.id]||0)<=this.U.day()).sort((a,b)=>score(a)-score(b));
  }
  tick(h){
    const {U}=this,s=this.state,day=U.day();
    if(s.build)return work(this,h);
    if(!this.T.rural||!U.ctx.econ?.decide)return;
    if(s.petition){
      const p=s.petition;
      if(!this.O.state.motion?.site&&!this.O.state.agenda&&!adult(U.npc(p.id))){
        this.record('The application for '+this.site(p.site).name+' closed because the applicant is no longer here.');
        delete s.petition;s.next=day+1;return;
      }
      if(p.refused&&day>p.refused&&h>=8&&h<=17&&p.asked!==day&&day<=p.refused+3)return this.appeal(p);
      if(!p.refused&&!this.O.state.motion?.site&&!this.O.state.agenda&&p.day+2<=day&&h>=8&&h<=17&&!p.revised&&p.revising!==day&&
        p.comments.filter(x=>x.pick==='object').length>=2)
        return this.revise(p);
      if((p.refused?day>p.refused+3:s.petition.day+14<day)&&!this.O.state.motion?.site){
        this.record('The consultation on '+this.site(s.petition.site).name+' expired.');
        s.next=day+2;delete s.petition;
      }
      return;
    }
    if(day<s.next||h<8||h>17||s.asked===day)return;
    const cap=U.ctx.generations?.immigration?.capacity();
    if(!cap)return;
    const people=U.list().filter(adult),pressure=demand(this,cap);
    const list=people.filter(n=>free(U,n)&&n.id!==s.lastApplicant);
    const bid=invite(this,list,cap,pressure);
    s.asked=day;
    if(!bid){delete s.lastApplicant;return;}
    const {n,choices:offers,best}=bid;
    s.lastApplicant=n.id;
    const choices={wait:'Leave things as they are'};
    for(const t of Object.values(offers)){
      const site=this.site(t.site);
      choices[t.key]=purpose[t.kind]+' · '+site.name+' · '+site.beds+' beds · '+t.funding;
    }
    const willing=hash(n.id+'homes'+day)%6!==0;
    return U.ctx.econ.decide([{n,question:'Ask the village to develop a home? Choose a site or wait.',
      details:{funding:'Only offer your own money if willing to pay after a council vote.',
        councilBalance:U.balance('council'),emptyHomes:cap.homes,possibleShares:cap.shares,places:cap.available,adultsAtHome:pressure.counts.get(n.home),
        saving:pressure.saving,unhoused:pressure.unhoused,homesWithThreeAdults:pressure.crowded,
        reservedForChildren:cap.reserved},options:choices,reasons:Object.keys(labels),
      fallback:willing?best.key:'wait',reason:willing?'homes':'cost',
      apply:(pick,source,reason)=>{
        if(s!==this.state||day!==U.day()||s.build||s.petition||U.npc(n.id)!==n||!adult(n))return;
        const offer=offers[pick],site=offer&&this.site(offer.site);
        if(!site){this.record(n.name+' preferred to wait ('+labels[reason]+').',source);s.next=day+2;return;}
        if(!free(U,n)||!eligible(this,n,site,offer)||terms(this,n,site,offer.kind).land!==offer.land)return;
        const p=s.petition={day,site:site.id,...terms(this,n,site,offer.kind),applicant:n.id,name:n.name,id:n.id,source,reason:labels[reason],comments:[]};
        const text=n.name+' proposed '+purpose[p.kind].toLowerCase()+' at '+site.name+' for '+site.beds+' occupants ('+p.reason+').';
        this.record(text,source);U.remember(n.id,text,{kind:'project',key:'proposal/'+day});
        this.C.publish(text,'motion',false);
        this.consult(p,list.filter(x=>x.home!==n.home));
      }}]);
  }
  appeal(p){
    const {U}=this,s=this.state,n=U.npc(p.id),day=U.day();
    if(!free(U,n)||!this.valid(p))return;
    p.asked=day;
    const site=this.site(p.site);
    return U.ctx.econ.decide([{n,question:'Appeal the council refusal with a daytime building condition?',
      details:{site:site.name,proposal:purpose[p.kind||'market'],funding:p.funding,objections:p.comments.filter(x=>x.pick==='object').map(x=>x.reason)},
      options:{appeal:'Consult neighbours again and give up evening shifts',accept:'Accept the refusal'},
      reasons:Object.keys(labels),fallback:p.comments.length&&p.comments.every(c=>c.pick==='object')?'accept':'appeal',reason:'homes',
      apply:(pick,source)=>{
        if(this.state!==s||s.petition!==p||day!==U.day()||!this.valid(p))return;
        if(pick!=='appeal'){
          this.record(n.name+' accepted the refusal at '+site.name+'.',source);
          delete s.petition;s.next=day+2;return;
        }
        const next=s.petition={...p,day,appeal:true,conditions:'Building must finish before 17:00 each day.',revised:true,comments:[]};
        delete next.refused;
        const text=n.name+' appealed the refusal at '+site.name+'. '+next.conditions;
        this.record(text,source);this.C.publish(text,'motion',false);
        this.consult(next,U.list().filter(x=>x.home!==n.home&&free(U,x)));
      }}]);
  }
  revise(p){
    const s=this.state,{U}=this,n=U.npc(p.id),old=this.site(p.site),day=U.day();
    if(!free(U,n))return;
    const site=old.parent?old:this.options(n).find(x=>x.kind!==old.kind)||old;
    const deal=terms(this,n,site,p.kind||'market');
    if(!eligible(this,n,site,deal))return;
    p.revising=day;
    const green=site.kind==='flat';
    return U.ctx.econ.decide([{n,question:'Change your housing proposal in response to neighbours?',
      details:{site:old.name,beds:old.beds,objections:p.comments.filter(x=>x.pick==='object').map(x=>x.reason),
        alternate:site.name,alternativeBeds:site.beds,alternativeCost:specification(site).budget,
        funding:deal.funding},
      options:{revise:site===old?'Give up evening shifts':green?'Convert an upper floor instead':'Switch to a meadow cottage',keep:'Keep the original application',withdraw:'Withdraw it'},
      reasons:Object.keys(labels),fallback:site===old||green?'revise':'keep',reason:green?'green':'cost',
      apply:(pick,source,reason)=>{
        if(s!==this.state||s.petition!==p||U.day()!==day||U.npc(n.id)!==n||this.O.state.motion?.site)return;
        p.revised=true;
        if(pick==='withdraw'){
          this.record(n.name+' withdrew the application for '+old.name+'.',source);
          delete s.petition;s.next=day+2;return;
        }
        if(pick==='keep'){this.record(n.name+' kept the application for '+old.name+'.',source);return;}
        if(!eligible(this,n,site,deal))return;
        const conditions=site===old?'Building must finish before 17:00 each day.':undefined;
        const next=s.petition={...p,...deal,site:site.id,day,source,conditions,reason:labels[reason],comments:[]};
        const text=conditions?n.name+' revised the plan for '+site.name+'. '+conditions:n.name+' proposed '+site.name+' instead of '+old.name+' after neighbours raised concerns.';
        this.record(text,source);this.C.publish(text,'motion',false);
        this.consult(next,U.list().filter(x=>x.home!==n.home&&free(U,x)));
      }}]);
  }
  consult(p,list){
    const site=this.site(p.site),{U}=this,green=site.kind==='cottage',door=site.address.entrance;
    const distance=n=>{
      const pos=U.placePos(n.home);
      return pos?Math.hypot(door.x-pos.x,door.z-pos.z):Infinity;
    };
    const homes=new Set();
    const locals=list.sort((a,b)=>distance(a)-distance(b)).filter(n=>{
      if(homes.has(n.home))return false;
      homes.add(n.home);return true;
    }).slice(0,3);
    const visited=this.state.consulted??={};
    visited[site.id]=(visited[site.id]||0)+1;
    const cases=locals.map(n=>{
      const d=this.T.districts?.forHome(n.home);
      const homeLife=this.T.streets?.fact(n);
      // Nearby residents can value their quiet corner and still favour homes
      // for neighbours who are priced out. Neither concern is an automatic veto.
      const quiet=d?.quiet>.72&&U.has(n,['careful','shy','anxious']);
      const wildlife=green&&d?.frontage?.interests?.coast&&n.life?.hobbies?.includes('birds');
      const threshold=(green?38:25)+(quiet?13:0)+(wildlife?12:0)-18*(d?.pressure||0)-(p.conditions?18:0)+(p.kind==='private'?10:0);
      const oppose=hash(n.id+'land'+site.id)%100<threshold;
      return {n,question:'Support or object to this neighbourhood housing proposal?',
        details:{site:site.name,proposal:purpose[p.kind||'market'],funding:p.funding,conditions:p.conditions,beds:site.beds,meadow:green,budget:specification(site).budget,
          neighbourhood:d?.identity,homeLife,localHousingPressure:d?.pressure},
        options:{support:'Support',object:'Object',skip:'No comment'},reasons:Object.keys(labels),
        fallback:oppose?'object':'support',reason:oppose?(green?'green':'noise'):'homes',
        apply:(pick,source,reason)=>{
          if(this.state.petition!==p||this.O.state.motion?.site||this.O.state.agenda||!adult(n)||U.day()>p.day+1||pick==='skip')return;
          p.comments.push({id:n.id,name:n.name,pick,source,reason:labels[reason]});
          U.ctx.bus?.emit('land:decision',{people:[n.id],result:pick,use:'house'});
          const text=n.name+(pick==='object'?' objected to ':' backed ')+site.name+' ('+labels[reason]+').';
          this.record(text,source);U.remember(n.id,text,{kind:'project',key:'consult/'+p.day});
        }};
    });
    if(cases.length)return U.ctx.econ.decide(cases);
  }
  plan(sample){
    const {U}=this,p=this.state.petition,c=sample.workforce?.capacity;
    if(!p||p.refused||U.day()<=p.day||!c||this.stage(p.site)||this.state.build||!this.T.rural)return;
    const {shortage,unhoused,saving,crowded}=demand(this,c);
    if(!shortage&&p.kind!=='extension')return;
    const site=this.site(p.site),{shifts}=specification(site);
    const deal=this.valid(p),r=sample.now;
    if(!deal||U.balance('housing')!==0)return;
    const {fee,bank}=deal;
    if(fee&&(r.cash-fee<r.publicBudget*5||U.ctx.econ.education?.affordable?.(fee)===false)||
      bank&&U.balance('bank')<bank+1000)return;
    const objections=p.comments.filter(x=>x.pick==='object'),yes=p.comments.length-objections.length;
    if(objections.length>=2&&!p.revised&&(p.revising===U.day()||U.day()<p.day+3))return;
    const wait=c.homes?0:Math.min(4,Math.floor((U.day()-p.day)/3));
    return {key:'housing/'+site.id,route:'housing',site:site.id,fee,priority:Math.max(2,(c.homes?8:11)+wait+yes-3*objections.length),
      kind:deal.kind,applicant:p.id,owner:p.owner,land:deal.land,comments:p.comments,appeal:p.appeal,
      title:(p.appeal?'Appeal · ':'')+purpose[deal.kind]+' at '+site.name,
      reason:p.name+' asked for '+site.beds+' beds. '+c.homes+' empty homes. '+
        (unhoused?unhoused+' without a permanent home. ':'')+(saving?saving+' saving for a deposit. ':'')+
        (crowded?crowded+' homes with three or more adults. ':'')+yes+' in support, '+objections.length+' objections.'+
        (objections.length?' Concerns include '+[...new Set(objections.map(o=>o.reason))].join(' and ')+'.':''),
      detail:deal.funding+' Buy supplies and fund '+shifts+' paid shifts. '+(p.conditions||'')};
  }
  support(seat,m,profile){
    const local=m.comments?.find(c=>c.id===seat.id);
    const publicHome=m.kind==='social'||m.kind==='retirement';
    const concern=local?.pick==='object'?-.95:local?.pick==='support' ? .35:0;
    return concern+(publicHome?profile.facts.solidarity*.45:0)+(m.appeal ? .15:0);
  }
  enact(m){return commission(this,m);}
  rejected(m){
    const s=this.state;
    if(s.petition?.site!==m.site)return;
    this.record(m.result+' · '+this.site(m.site).name+'.');
    const p=s.petition;
    if(m.result==='Did not pass'&&!p.appeal&&p.comments.some(x=>x.pick==='object')){
      this.U.ctx.bus?.emit('land:decision',{people:[p.id],result:'declined',use:'house'});
      p.refused=this.U.day();
      this.record(p.name+' has three days to appeal with new conditions.');return;
    }
    this.U.ctx.bus?.emit('land:decision',{people:[p.id],result:m.result==='Did not pass'?'declined':'lapsed',use:'house'});
    delete s.petition;s.next=this.U.day()+3;
  }
  review(m){
    const done=this.state.finished[m.site];
    if(!done)return;
    const site=this.site(m.site),tenants=this.U.list().filter(n=>n.home===site.home);
    const occupied=tenants.length?(tenants.length===1?tenants[0].name+' moved in.':tenants.length+' people moved in.'):'Vacant at review.';
    return {score:tenants.length?1:0,outcome:site.name+' opened on day '+done.day+' for '+money(done.cost)+'. '+occupied};
  }
}
