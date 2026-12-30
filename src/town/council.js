import { eligible, Priorities } from './priorities.js';
import { Oversight } from './oversight.js';
import { Affordable } from './affordable.js';
import { interest } from './election-vote.js';
import { hash } from './util.js';

const blank=()=>({notes:{},effects:{},archive:[],review:null,next:0,attempt:{},seq:0});
const roll=(n,s)=>hash(n.id+'|'+n.rngSeed+'|'+s)%1000/1000;
const NEEDED=4;
const tradeoffs={
  'publicPay:cut':'Council wages fall by 5% of base pay for seven days. No rate below £12.50 can be cut. Repeal restores the workplace agreement.',
  'publicPay:raise':'Council workers get an extra 5% of base pay for seven days. Repeal ends the supplement early.',
  'tax:levy':'Local landlords give up 20p per pound of rental income for the council budget. Without the levy they keep it and the council loses that revenue.',
  'tax:cut':'Each household saves £1 a day. The council has £1 less per household to pay staff and run services.',
  'rent:cap':'Tenants pay 10% below the base rent. Owners receive less. Without the cap rents can rise with living costs.',
  'pay:floor':'Lower paid workers earn at least £12.50 an hour. Employers must cover the higher wage bill, including businesses already struggling.'
};
export class Council {
  constructor(T){
    this.T=T;this.U=T.U;
    this.load();
    this.priorities=new Priorities(T);
    this.affordable=new Affordable(this);
    this.office=new Oversight(this);
    this.U.priorities=this.priorities;
    this.U.ctx.bus.on('econ:trade',e=>{
      if(!e.sim&&['notice','strike','cancelled','noStrike'].includes(e.kind)){
        this.publish(e.text,e.kind,false);
        if(e.kind==='strike')for(const id of e.ids){
          if(T.attend.free(id,11.5,13))T.attend.divert(id,'square',12,13,'strike');
        }
      }
    });
  }
  load(saved){this.state={...blank(),...structuredClone(saved||{})};this.pending=new Set();this.office?.reset();}
  recordScore(voter,candidate){return this.office.recordScore(voter,candidate);}
  publish(text,kind,news=true){
    const U=this.U;
    this.state.archive.unshift({day:U.day(),kind,text});
    this.state.archive.length=Math.min(20,this.state.archive.length);
    this.T.chat.later('council',text,'election',60,{},true);
    if(news)U.news(text,3);
    this.changed();
  }
  changed(){this.U.ctx.bus.emit('town:council',{});}
  // The shared decision queue already handles budgets and timeouts. A reply
  // must still belong to the same save, person and decision window.
  choose(n,kind,question,options,fallback,details,apply){
    const U=this.U,ctx=U.ctx,s=this.state;
    const finish=({key,src})=>{
      if(this.state!==s||U.npc(n.id)!==n||!eligible(n))return;
      if(Object.hasOwn(options,key))apply(key,src);
    };
    if(!ctx.life?.jev?.available||!ctx.npcs?.choose||ctx.qp?.('townai','1')==='0'||ctx.brain?.fastForward)
      return finish({key:fallback,src:'fallback'});
    const p=this.priorities.profile(n);
    const order=roll(n,kind+U.day())<.5?options:Object.fromEntries(Object.entries(options).reverse());
    ctx.npcs.choose(n.id,kind,{instructions:question,options:order,fallback,
      state:{...details,councilBalance:ctx.econ?.account?.('council')?.balance,ownCircumstances:p.facts,personalExperience:p.memories,termEffects:p.effects.map(e=>e.text)}})
      .then(finish,()=>finish({key:fallback,src:'fallback'}));
  }
  active(){
    const P=this.T.policy;
    return Object.entries(P.all()).filter(([,v])=>v!=='normal').map(([k,v])=>({
      pid:k+':'+v,label:P.describe(k,v),normal:P.describe(k,'normal'),tradeoff:tradeoffs[k+':'+v]}));
  }
  current(r){
    const [k,v]=r.pid.split(':');
    return this.state.review===r&&this.T.policy.get(k)===v&&
      this.T.policy.hist.filter(h=>h.key===k).at(-1)?.t===r.enacted;
  }
  people(){return this.U.list().filter(eligible);}
  open(pid,who='player'){
    const s=this.state,U=this.U,day=U.day();
    if(s.review||day<s.next||!this.active().some(a=>a.pid===pid))return false;
    if(who!=='player'&&!eligible(U.npc(who)))return false;
    const enacted=this.T.policy.hist.filter(h=>h.key===pid.split(':')[0]).at(-1)?.t;
    s.review={id:++s.seq,pid,enacted,who,start:day,close:day+3,signers:[who],asked:[who],stage:'petition'};
    const name=who==='player'?'The newcomer':U.name(who);
    this.publish(name+' wants to reverse '+this.T.policy.label(pid)+'. Four signatures by day '+(day+3)+' at noon trigger a residents’ vote.','petition');
    if(who!=='player')U.remember(who,'I opened a petition against '+this.T.policy.label(pid)+'.',{priority:'high'});
    return true;
  }
  sign(who='player'){
    const r=this.state.review,U=this.U;
    if(!r||r.stage!=='petition'||!this.current(r)||r.signers.includes(who)||
      U.now()>=U.at(r.close,12)||who!=='player'&&!eligible(U.npc(who)))return false;
    r.signers.push(who);
    if(who!=='player')U.remember(who,'I signed the petition against '+this.T.policy.label(r.pid)+'.',{key:'petition:'+r.id});
    this.changed();return true;
  }
  invite(r){
    const U=this.U,day=U.day();
    if(r.invited===day)return;
    r.invited=day;
    const candidates=this.people().filter(n=>!r.asked.includes(n.id)&&n.id!==this.T.election.mayorRec?.npcId)
      .map(n=>({n,s:interest(U,n,r.pid),friend:U.aff(n.id,r.who)>20}))
      .filter(x=>x.s<-.08||x.friend).sort((a,b)=>a.s-b.s);
    for(const {n,s,friend} of candidates.slice(0,4)){
      r.asked.push(n.id);
      const fallback=roll(n,'sign'+r.id)<-s+(friend ? 0.27:0)?'sign':'pass';
      this.choose(n,'petition','Do you want a public vote to repeal this policy? Signing is public.',
        {sign:'Sign the petition',pass:'Leave it unsigned'},fallback,{policy:this.T.policy.label(r.pid),friendProposed:friend},
        key=>{if(key==='sign'&&this.state.review===r)this.sign(n.id);});
    }
  }
  beginVote(r){
    const pool=this.people().filter(n=>!r.signers.includes(n.id)&&n.id!==this.T.election.mayorRec?.npcId);
    r.panel=pool.sort((a,b)=>roll(a,r.id)-roll(b,r.id)).slice(0,7).map(n=>n.id);
    r.stage='vote';r.votes={};r.close=this.U.day()+1;
    this.publish(r.signers.length+' signatures. A panel of '+r.panel.length+' other residents will review '+this.T.policy.label(r.pid)+' by noon on day '+r.close+'.','review');
  }
  vote(r){
    const item=this.active().find(x=>x.pid===r.pid);
    for(const id of r.panel){
      const n=this.U.npc(id),key=r.id+'|'+id;
      if(!eligible(n)||r.votes[id]||this.pending.has(key))continue;
      const s=interest(this.U,n,r.pid);
      const fallback=s+(roll(n,'vote'+r.id)-.5)*.45<0?'repeal':'keep';
      this.pending.add(key);
      this.choose(n,'review','Decide this review from your own perspective. Which rule do you prefer? Keep the current rule or return to the standard rule. Either is valid.',
        {repeal:item.normal,keep:item.label},fallback,{consequences:item.tradeoff},
        choice=>{
          this.pending.delete(key);
          if(this.current(r)&&this.U.now()<this.U.at(r.close,12))r.votes[id]=choice;
        });
    }
  }
  finish(r,status){
    const U=this.U,T=this.T,[k,v]=r.pid.split(':'),name=T.policy.label(r.pid);
    let text=name+' · '+status;
    if(status==='count'){
      const votes=r.panel.filter(id=>eligible(U.npc(id))).map(id=>r.votes[id]);
      const yes=votes.filter(x=>x==='repeal').length,no=votes.filter(x=>x==='keep').length;
      const passed=yes>=3&&yes>r.panel.length/2;
      text='Residents voted '+yes+' to reverse '+name+' and '+no+' to keep it. '+(passed?'The standard rule returns.':'The policy stays.');
      if(passed){
        const m=T.election.mayorRec;
        if(m?.applied.includes(r.pid)){
          m.applied=m.applied.filter(p=>p!==r.pid);
          (m.reversed??=[]).push(r.pid);
        }
        T.policy.set(k,'normal','council','residents’ review');
        T.reactPolicy?.(k,v,true,'Residents');
      }
      for(const id of new Set([...r.signers,...r.panel]))if(eligible(U.npc(id)))
        U.remember(id,text,{key:'verdict:'+r.id,priority:'high'});
    }
    this.state.review=null;this.pending.clear();this.state.next=U.day()+7;
    this.publish(text,'verdict');
  }
  tick(){
    this.office.tick();
    const U=this.U,s=this.state,day=U.day(),r=s.review;
    if(r){
      if(!this.current(r))return this.finish(r,'Review closed because the policy changed.');
      if(U.now()>=U.at(r.close,12)){
        if(r.stage==='vote')return this.finish(r,'count');
        r.signers=r.signers.filter(id=>id==='player'||eligible(U.npc(id)));
        if(r.signers.length<NEEDED)return this.finish(r,'The petition fell short of four signatures.');
        this.beginVote(r);
      }
      return r.stage==='vote'?this.vote(r):this.invite(r);
    }
    if(U.hour()<12||s.checked===day||day<s.next)return;
    s.checked=day;
    for(const id of new Set([...Object.keys(s.notes),...Object.keys(s.effects)]))
      if(!U.npc(id)){delete s.notes[id];delete s.effects[id];}
    // One possible organiser a day. A strong opinion need not prompt action.
    const pool=this.people().filter(n=>n.id!==this.T.election.mayorRec?.npcId&&!U.sick(n));
    const lead=this.active().filter(a=>(s.attempt[a.pid]||0)<=day).flatMap(a=>
      pool.map(n=>({n,a,score:-interest(U,n,a.pid)}))).sort((a,b)=>b.score-a.score)[0];
    if(!lead||lead.score<.38)return;
    const {n,a,score}=lead;
    s.attempt[a.pid]=day+7;
    const chance=score*.6+(U.has(n,['blunt','stubborn']) ? 0.2:0)-(U.has(n,'shy') ? 0.25:0);
    this.choose(n,'challenge','Do you want to organise a petition about this council decision?',
      {open:'Publicly seek a review to restore '+a.normal,pass:'Let it stand'},
      roll(n,'petition'+day)<chance?'open':'pass',{policy:a.label},
      pick=>{if(day===U.day()&&pick==='open')this.open(a.pid,n.id);});
  }
  view(){
    const {archive,review:r,next}=this.state;
    return {recent:archive.slice(0,4),next,day:this.U.day(),active:this.active(),
      balance:this.U.ctx.econ?.account?.('council')?.balance,
      review:r&&{label:this.T.policy.label(r.pid),tradeoff:tradeoffs[r.pid],count:r.signers.length,needed:NEEDED,
        close:r.close,stage:r.stage,signed:r.signers.includes('player'),size:r.panel?.length}};
  }
}
