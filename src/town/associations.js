import { adult, roomTitle } from './circles.js';
import { hash, makeU, money, DAY } from './util.js';
import { contacts, meeting, offer, proposal } from './association-life.js';

export const groupGuide='found(name 2-48 chars,purpose,tradition?,person? to invite,fund? tea/aid/hospice/lifeboat,every? 2-28 days), invite(group,person), join/decline(group) only on invitation, leave(group), contribute(group,amount £0.01-20), convene(group) requests a Hall meeting. Use group id or "mine" for your latest foundation. Membership is voluntary.';
const clean=(v,max)=>typeof v==='string' && v.trim().length>=2 && v.length<=max &&
  !/[<>\p{Cc}\p{Cf}]/u.test(v) ? v.trim().replace(/\s+/g,' ') : '';
const failed=text=>({status:'failed',text});
const funds=['tea','aid','hospice','lifeboat'];

export class Associations {
  constructor(ctx,record) {
    this.ctx=ctx;
    this.U=makeU(ctx);
    this.record=record;
    this.load();
  }
  serialize() { return structuredClone({seq:this.seq,groups:this.groups}); }
  load(d) {
    this.calls=new Set();
    this.seq=Number.isSafeInteger(d?.seq) && d.seq>0 && d.seq<1e12 ? d.seq : 0;
    this.groups=structuredClone(Array.isArray(d?.groups)?d.groups:[])
      .filter(g=>/^association-[1-9]\d*$/.test(g?.id) && funds.includes(g.fund) &&
        Array.isArray(g.members) && Array.isArray(g.invites));
    for(const g of this.groups) {
      // The phone network clears undelivered texts on load.
      g.invites=g.invites.filter(i=>i.read!=null);
    }
  }
  list() {
    const calendar=this.ctx.town?.society?.hall?.calendar() || [];
    return this.groups.map(g=>{
      const {id,name,purpose,leader,members,tradition,fund,every,next,meetings,lastMeeting,raised,spent,lastExpense}=g;
      const b=calendar.find(b=>b.circle===id);
      return {id,name,purpose,leader,members:[...members],balance:this.U.balance(id),tradition,fund,every,next,
        meetings,lastMeeting:structuredClone(lastMeeting),raised,spent,lastExpense,
        booking:b?{day:b.day,start:b.start}:null,invited:g.invites.filter(i=>i.read!=null).map(i=>i.id)};
    });
  }
  options(n) {
    return this.groups.flatMap(g=>{
      const member=g.members.includes(n.id), invited=g.invites.some(i=>i.id===n.id && i.read!=null);
      if(!member && !invited) return [];
      const {id,name,purpose,leader,tradition,fund,every}=g;
      return [{id,name,purpose,leader,tradition,fund,every,member,invited,balance:this.U.balance(id)}];
    });
  }
  suggest(n) { return proposal(this,n); }
  check(n,s) {
    if(!adult(n) || !s) return null;
    const {kind,group,amount,person}=s;
    if(kind==='invite' || (kind==='found' && person!=null)) {
      if(!this.ctx.phones?.text || !contacts(this.ctx,n).some(p=>p.id===person)) return null;
    }
    if(kind==='found') {
      const name=roomTitle(s.name), purpose=clean(s.purpose,150);
      const tradition=clean(s.tradition??'Take turns to chair the meeting',110);
      const fund=s.fund??'tea', every=s.every??7;
      if(!name || !purpose || !tradition || !funds.includes(fund) ||
          !Number.isInteger(every) || every<2 || every>28) return null;
      return {kind,name,purpose,tradition,fund,every,...(person?{person}:{})};
    }
    if(group!=='mine' && !this.options(n).some(o=>o.id===group)) return null;
    if(kind==='invite') return {kind,group,person};
    if(kind==='contribute' && Number.isFinite(amount) && amount>0 && amount<=20 &&
        Math.round(amount*100)/100===amount) return {kind,group,amount};
    if(['join','leave','decline','convene'].includes(kind)) return {kind,group};
    return null;
  }
  run(n,step,plan) {
    const s=this.check(n,step), {U,groups}=this;
    if(!s || this.ctx.time.paused || U.npc(n.id)!==n) return failed('This group action is unavailable.');
    const {kind,person,amount}=s, id=n.id;
    const done=text=>{
      U.remember(id,'I '+text[0].toLowerCase()+text.slice(1),{kind:'meeting'});
      return {status:'done',text};
    };
    if(kind==='found') {
      const {name,purpose,tradition,every,fund}=s;
      if(plan?.source==='local' && groups.some(g=>g.purpose===purpose))
        return failed('Someone has already started a group for that purpose.');
      if(groups.some(g=>g.name.toLowerCase()===name.toLowerCase() || g.leader===id))
        return failed('That name or organiser is already taken.');
      let key;
      do { key='association-'+ ++this.seq; } while(groups.some(g=>g.id===key) || U.balance(key)>0);
      const g={id:key,name,purpose,tradition,every,fund,leader:id,founder:id,members:[id],
        invites:[],declined:[],paid:[],created:U.day(),next:U.day(),meetings:0,lastMeeting:null,
        raised:0,spent:0,lastExpense:'',hour:fund==='tea'?14:undefined};
      groups.push(g);
      if(person) offer(this,g,id,person);
      const result=done('Founded '+name+'. '+purpose+'.'+(person?' Sent an invitation to '+U.first(person)+'.':''));
      return {...result,group:key};
    }
    const g=s.group==='mine' ? groups.findLast(g=>g.founder===id) : groups.find(g=>g.id===s.group);
    if(!g) return failed('No such group.');
    if(kind==='join' || kind==='decline') {
      const i=g.invites.find(i=>i.id===id && i.read!=null);
      if(!i || g.members.includes(id)) return failed('No invitation to answer.');
      g.invites.splice(g.invites.indexOf(i),1);
      if(kind==='decline') {
        g.declined.push(id);
        return done('Declined membership of '+g.name+'.');
      }
      g.members.push(id);
      return done('Joined '+g.name+'.');
    }
    if(!g.members.includes(id))return failed('Only members can do that.');
    if(kind==='invite') {
      if(g.members.length+g.invites.length>=10 || g.members.includes(person) ||
          g.declined.includes(person) || g.invites.some(i=>i.id===person)) return failed('Cannot invite this person.');
      offer(this,g,id,person);
      return done('Sent '+U.first(person)+' an invitation to '+g.name+'.');
    }
    if(kind==='leave') {
      g.members.splice(g.members.indexOf(id),1);
      g.declined.push(id);
      this.maintain(g);
      return done('Left '+g.name+'.');
    }
    if(kind==='contribute') {
      if(g.paid.includes(id) || U.balance(id)<amount+20) return failed('No spare contribution this round.');
      const paid=U.pay(id,g.id,amount,'association contribution');
      if(!paid)return failed('The transfer failed.');
      g.raised=Math.round((g.raised+paid)*100)/100;
      g.paid.push(id);
      return done('Gave '+money(paid)+' to '+g.name+'.');
    }
    if(g.members.length<2) return g.invites.length ? {status:'wait',text:'Waiting for replies.'} : failed('No one else has joined.');
    if(g.lastAttempt===U.day()) return failed('The group has already had a slot today.');
    const hall=this.ctx.town?.society?.hall;
    if(!hall)return failed('The Village Hall is unavailable.');
    const booked=hall.calendar().find(b=>b.circle===g.id);
    if(booked)return done('Confirmed the Village Hall booking for '+g.name+'. '+hall.when(booked)+'.');
    g.next=U.day();
    meeting(this,g);
    return {status:'wait',text:this.calls.has(g)?'Waiting for the Hall to confirm a booking.':
      'Looking for a free Hall slot and an available clerk.'};
  }
  elect(g) {
    // Each member backs the colleague they trust most. A tie favours continuity.
    const votes=new Map(g.members.map(id=>[id,0]));
    for(const voter of g.members) {
      const candidates=g.members.filter(id=>id!==voter);
      const pick=candidates.sort((a,b)=>this.U.aff(voter,b)-this.U.aff(voter,a) ||
        hash([voter,a,g.meetings])-hash([voter,b,g.meetings]))[0] || voter;
      votes.set(pick,votes.get(pick)+1);
    }
    const winner=[...votes.keys()].sort((a,b)=>votes.get(b)-votes.get(a) || Number(b===g.leader)-Number(a===g.leader))[0];
    if(winner && g.leader!==winner) {
      g.leader=winner;
      this.record(winner,'Took over as leader of '+g.name+'.',{group:g.id,kind:'lead'});
      this.U.remember(winner,'I took over as leader of '+g.name+'.');
    }
  }
  maintain(g) {
    const U=this.U;
    g.members=g.members.filter(id=>adult(U.npc(id)));
    g.invites=g.invites.filter(i=>adult(U.npc(i.id)) && g.members.includes(i.from) && U.now()-i.sent<2*DAY);
    if(!g.members.length || (g.members.length===1 && !g.invites.length && U.day()-(g.lastMeeting?.day??g.created)>=10)) {
      const balance=U.balance(g.id);
      if(balance && !U.pay(g.id,'council',balance,'association dissolved'))return;
      this.groups.splice(this.groups.indexOf(g),1);
      this.record(g.leader,g.name+' closed.'+(balance?' Passed '+money(balance)+' to the council.':''),{group:g.id,kind:'close'});
    } else if(!g.members.includes(g.leader)) this.elect(g);
  }
  tick() {
    const U=this.U;
    if(this.ctx.time.paused) return;
    for(const g of [...this.groups]) {
      this.maintain(g);
      if(!this.groups.includes(g) || !g.members.length) continue;
      for(const i of [...g.invites]) {
        const n=U.npc(i.id);
        // A resident may already have chosen their reply, including a
        // refusal. Never answer for them while that plan is in progress.
        const p=this.ctx.town?.agency?.of?.(i.id)?.plan;
        if(p?.status==='active' && p.steps.slice(p.index).some(s=>
          s.group===g.id && (s.kind==='join'||s.kind==='decline')))continue;
        if(i.read==null || U.now()-i.read<7200 || U.asleep(n) || U.busy(n,U.hour(),U.hour()+.03) ||
            this.ctx.justice?.isHeld?.(i.id)) continue;
        const r=this.run(n,{kind:i.answer,group:g.id});
        if(r.status==='done')this.record(i.id,r.text,{group:g.id,kind:i.answer,source:i.source,person:i.from});
      }
      meeting(this,g);
    }
  }
}
