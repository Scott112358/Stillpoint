import { hash } from './util.js';
import { reachOut } from './aftercare-contact.js';

// Private promises follow the same clock and save slot as village relationships.
// Only people involved learn about them. Observers can follow both sides of the story.
export class Aftercare {
  constructor(s) {
    this.s=s;
    const bus=s.ctx.bus;
    bus.on('justice:crime',c=>this.setback(c.victim,c.kind==='theft'?
      (c.victimSaw===false?'losing something':'the theft'):'the assault',c.offender));
    bus.on('justice:arrest',c=>this.setback(c.id,'being arrested',null));
    bus.on('lives:admitted',e=>this.setback(e.npc,'going into hospital'));
    bus.on('lives:ambition',e=>{
      if(e.result==='failed'||e.result==='gaveup')this.setback(e.npc,'a failed plan');
      if(e.result==='done')this.finished(e.npc,e.id);
    });
    bus.on('npc:chat',e=>{if(e.lines?.length>=2)this.chat(e.a,e.b);});
  }
  get data(){return this.s.state.aftercare ??= {requests:[],loans:[],intent:{},recent:{},graduates:{},last:{}};}
  get U(){return this.s.U;}
  fact(id){
    const D=this.data, day=this.U.day(), note=D.recent[id], l=D.loans.find(x=>x.id===id || x.friend===id);
    const debt=l && (l.id===id?'I owe '+this.U.first(l.friend):this.U.first(l.id)+' owes me')+' £'+l.amount+' since '+l.reason+'.';
    return [debt, note?.until>=day?note.text:''].filter(Boolean).join(' ');
  }
  note(id,other,text,delta){
    const day=this.U.day();
    this.data.recent[id]={text,until:day+5};
    this.U.remember(id,text,{about:other?[other]:[],kind:'care',priority:'high',valence:delta});
    const a=this.s.ctx.lives?.ambitions?.of(id);
    if(a)this.s.ctx.lives.ambitions.reflect?.(id,a.id,delta/12);
  }
  setback(id,reason,offender){
    const n=this.U.npc(id), D=this.data, day=this.U.day();
    if(!n?.life || n.age<18 || D.requests.some(r=>r.id===id) || D.last[id]>=day-1)return;
    D.last[id]=day;
    this.note(id,offender,'I’m still shaken after '+reason+'.',-.65);
    if(offender && offender!=='player')this.U.bond(id,offender,-6);
    D.requests.push({id,reason,offender,due:this.U.now()+3600*(2+hash([this.s.state.variant,id,day])%7),day});
    this.s.record('setback',n.name+' is struggling after '+reason+'.',[id],null,true);
  }
  ready(n){return !!n?.life && !n.despawned && !n.life.dead && !this.s.ctx.justice?.isHeld(n.id);}
  // Never make someone rescue a stranger because the simulation knows they're in trouble.
  respond(r){
    if(this.s.ctx.town?.support)return reachOut(this,r);
    const U=this.U, day=U.day(), n=U.npc(r.id), D=this.data;
    if(!this.ready(n))return false;
    const peers=[...(n.rel||[])].map(([id])=>U.npc(id)).filter(m=>this.ready(m) && m.age>=18 &&
      m!==n && m.id!==r.offender && !m.life.hospital && !m.life.collapsed && U.aff(m.id,n.id)>=16 &&
      !D.loans.some(l=>l.friend===m.id) && D.last['help/'+m.id]!==day);
    const rank=m=>U.aff(m.id,n.id)+hash([this.s.state.variant,m.id,n.id,day])%18+(U.has(m,['kind','generous'])?12:0);
    const f=peers.sort((a,b)=>rank(b)-rank(a))[0];
    if(!f)return false;
    const id=n.id, other=f.id;
    D.last['help/'+other]=day;
    const amount=U.balance(id)<20 && U.balance(other)>=32 && !D.loans.some(l=>l.id===id)
      ? U.pay(other,id,6,'Help after '+r.reason) : 0;
    if(amount)D.loans.push({id,friend:other,amount,due:day+3,reason:r.reason});
    const what=amount?'lent £'+amount+' to ':'checked in on ';
    this.note(id,other,f.first+(amount?' lent me £'+amount+'. I said I’d pay it back in three days.':' checked on me after '+r.reason+'.'),.6);
    this.note(other,id,'I '+what+n.first+' after '+r.reason+'.',.3);
    U.bond(id,other,amount?6:4);
    if(n.needs)n.needs.stress=Math.max(0,(n.needs.stress||0)-.12);
    this.s.record('support',f.name+' '+what+n.name+' after '+r.reason+'.',[id,other],null,true);
    this.inspire(other,r.reason==='going into hospital'?'volunteer':'friend','Helping '+n.first+' made me rethink what matters.');
    return true;
  }
  settle(l){
    const U=this.U, n=U.npc(l.id), f=U.npc(l.friend);
    if(!this.ready(n)||!this.ready(f)||n.life.hospital)return false;
    const paid=U.balance(l.id)>=l.amount+8 && U.pay(l.id,l.friend,l.amount,'Repay neighbour')===l.amount;
    if(!paid && !l.late){
      l.late=true;l.due=U.day()+3;
      this.note(l.id,l.friend,'I need more time to pay '+f.first+' back.',-.35);
      this.note(l.friend,l.id,n.first+' missed our repayment date.',-.3);
      this.inspire(l.id,'newjob','I want enough coming in to keep my promises.');
      if(!l.agreed)U.bond(l.id,l.friend,-3);
      this.s.record('delay',n.name+' asked '+f.first+' for three more days to repay £'+l.amount+'.',[l.id,l.friend],null,true);
      return false;
    }
    const forgiven=!paid && (U.aff(l.friend,l.id)>=35 || U.has(f,'generous'));
    U.bond(l.id,l.friend,paid?5:l.agreed?0:forgiven?2:-14);
    const text=paid?n.name+' paid '+f.first+' back £'+l.amount+'.':forgiven?
      f.name+' forgave '+n.first+'’s loan.':f.name+' wrote off £'+l.amount+
      (l.agreed?'.':' and lost trust in '+n.first+'.');
    this.note(l.id,l.friend,text,(paid || forgiven) ? .5 : -.7);
    this.note(l.friend,l.id,text,(paid || forgiven) ? .5 : -.7);
    this.s.record('repayment',text,[l.id,l.friend],null,true);
    return true;
  }
  inspire(id,goal,why){this.data.intent[id]={goal,why,until:this.U.day()+21};}
  motive(id,goal){
    const hint=this.data.intent[id];
    return hint && hint.until>=this.U.day() && hint.goal===goal ? hint.why : '';
  }
  finished(id,goal){
    if(!this.U.npc(id))return;
    this.data.graduates[id]={goal,until:this.U.day()+14};
    const next={bake:'stall',instrument:'project',friend:'quiz',fit:'bike',paint:'book',newjob:'promotion',veg:'stall',bike:'fit'};
    if(next[goal])this.inspire(id,next[goal],'I pulled off my last plan. I want to build on it.');
  }
  chat(a,b){
    const D=this.data;
    for(const [n,m] of [[a,b],[b,a]]){
      const g=D.graduates[n?.id];
      if(!g || !m?.life || g.until<this.U.day() || this.U.aff(m.id,n.id)<16 ||
        !['instrument','paint','book','fit','veg','bake','quiz'].includes(g.goal))continue;
      const why=n.first+' did it and offered to show me how.';
      this.inspire(m.id,g.goal,why);
      this.note(m.id,n.id,why,.5);
      this.U.bond(n.id,m.id,4);
      this.s.record('mentor',n.name+' offered to help '+m.name+' follow in their footsteps.',[n.id,m.id],null,true);
      delete D.graduates[n.id];
    }
  }
  tick(){
    const D=this.data, U=this.U, day=U.day();
    const ctx=this.s.ctx;
    if(ctx.time.paused||ctx.time.hold||ctx.catchingUp)return;
    if(ctx.town?.support&&D.requests.length)
      D.requests=D.requests.filter(r=>!r.contact||!this.respond(r));
    if(!D.requests.length && !D.loans.length || U.hour()<8 || U.hour()>=21)return;
    const hour=Math.floor(U.now()/3600);
    if(D.hour===hour)return;
    D.hour=hour;
    D.requests=D.requests.filter(r=>day-r.day<=5 && (r.contact||r.due>U.now()||!this.respond(r)));
    D.loans=D.loans.filter(l=>l.due>day||!this.settle(l));
  }
}
