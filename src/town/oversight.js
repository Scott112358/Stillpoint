import { Housing } from './housing.js';
import { workforce } from './workforce.js';
import { briefing, proposals, enact, reviewOutcome } from './economic-agenda.js';
import { hash } from './util.js';

const blank=()=>({history:[],orders:[],records:[],motion:null,seq:0,cooldown:{},next:0});
const source=src=>src==='jev'?'model':'local';
const roster=b=>JSON.stringify([b.term,...b.members.map(x=>x.id)]);
const pending=(m,id)=>m.votes.find(v=>v.id===id&&v.vote==='pending');
const brief=s=>s.records.filter(r=>r.outcome).slice(0,3).map(r=>r.title+'. '+r.outcome);

// All lasting state lives in the existing council save. Pending requests are
// transient. On reload only unanswered seats get asked again.
export class Oversight {
  constructor(C){
    this.C=C;this.T=C.T;this.U=C.U;this.reset();this.planning=new Housing(this);
    this.U.ctx.bus.on('econ:impact',e=>{
      if(e.sim||!e.pid?.startsWith('publicPay:')||!Number.isFinite(e.amount))return;
      const order=this.state.orders.find(o=>o.key==='publicPay'&&this.inForce(o));
      const r=order&&this.state.records.find(m=>m.id===order.id&&m.rule===e.pid);
      if(r)r.payPence=(r.payPence||0)+Math.round(e.amount*100);
    });
  }
  reset(){this.waiting=new Set();this.hour=-1;this.stamp=-1;}
  get state(){return this.C.state.office??=blank();}
  sample(force=false){
    const U=this.U,E=U.ctx.econ,stamp=Math.floor(U.now()/60);
    if(!force&&this.stamp===stamp)return this.snap;
    const vacancies=E.recruitment.vacancies(),adverts=E.recruitment.view();
    const now={...E.economicReport(),vacant:vacancies.reduce((sum,v)=>sum+v.missing,0)};
    this.stamp=stamp;
    const report=briefing(now,this.state.history);
    const skills=workforce(U.ctx);
    const petition=this.C.affordable.plan();
    if(petition)report.alerts.push(petition.reason);
    if(skills.capacity?.homes===0)report.alerts.push('No vacant homes. A new household needs a home or a willing flatshare.');
    if(now.vacant&&!vacancies.some(v=>v.eligible))report.alerts.push('No jobseekers currently match these posts. Training takes time and relief covers individual shifts.');
    return this.snap={now,vacancies,adverts,workforce:skills,...report};
  }
  view(){
    const U=this.U,s=this.state,board=this.T.election.board(),day=U.day();
    const {now,vacancies,adverts,alerts,workforce}=this.sample(),m=s.motion;
    const status=!board.term?'Monitoring until the first poll.':
      board.members.length<2?'Fewer than two elected members. No measures can pass.':
      m?'A motion is before the council.':s.agenda?'Members are considering the latest figures.':
      !alerts.length?'No warning signs. The council is holding steady.':
      day<s.next?'Monitoring the last decision. Next meeting on day '+s.next+'.':
      'The council reviews the figures each morning.';
    const {econ,generations}=U.ctx;
    const housing={land:this.planning.view(),finance:econ.mortgages?.view(),pensions:econ.pensions?.view(),moves:generations?.moves?.view()};
    return structuredClone({day,hour:U.hour(),board,now,vacancies,alerts,status,workforce,housing,adverts:adverts.filter(a=>a.active),
      history:s.history,motion:m&&{...m,canVote:!!this.canVote(m,board,'player')},
      records:s.records,active:s.orders.filter(o=>this.inForce(o)&&day<=o.until)});
  }
  canVote(m,board,id){
    return this.state.motion===m&&roster(board)===m.roster&&this.U.now()<m.deadline&&pending(m,id);
  }
  vote(id,choice){
    const m=this.state.motion;
    if(!m||id!==m.id||!['yes','no'].includes(choice))return false;
    const seat=this.canVote(m,this.T.election.board(),'player');
    if(!seat)return false;
    Object.assign(seat,{vote:choice,source:'player'});this.C.changed();return true;
  }
  inForce(o){
    const P=this.T.policy,h=P.hist.findLast(x=>x.key===o.key);
    return P.get(o.key)===o.value&&h?.t===o.enacted&&h.why===o.why&&
      !this.T.election.mayorRec?.applied?.includes(o.key+':'+o.value);
  }
  expire(day){
    const T=this.T,s=this.state;
    s.orders=s.orders.filter(o=>{
      if(!this.inForce(o))return false; // repealed, replaced or taken up by a mayor
      if(day<=o.until)return true;
      if(T.policy.set(o.key,'normal','council','end of temporary measure')){
        T.reactPolicy?.(o.key,o.value,true,'The elected council');
        this.C.publish('The temporary measure has ended. '+T.policy.describe(o.key,'normal')+'.','expiry',false);
      }
      return false;
    });
  }
  review(sample){
    const day=this.U.day();
    for(const r of this.state.records){
      if(!r.passed||day<r.day+7)continue;
      // A former apprentice can take a post after the first review. Only
      // publish again when a graduate is hired or a new home gains a tenant.
      if(r.outcome&&(!['study','housing'].includes(r.route)||r.score))continue;
      const result=reviewOutcome(this.T,r,sample);
      if(!result||r.outcome&&!result.score)continue;
      Object.assign(r,result,{reviewed:day});
      // A fruitless appeal needs a longer pause before another request.
      if((r.cover||r.route)&&!r.score)this.state.cooldown[r.key]=day+14;
      const text='Review of “'+r.title+'”. '+r.outcome;
      for(const v of r.votes)if(v.id!=='player'&&this.U.npc(v.id))
        this.U.remember(v.id,text,{key:'councilReview:'+r.id,priority:'high'});
      this.C.publish(text,'followUp',false);
    }
  }
  recordScore(voter,id){
    const day=this.U.day(),n=this.U.npc(voter);
    let total=0;
    for(const m of this.C.state.office?.records||[]){
      if(!m.score||day-m.reviewed>=56)continue;
      const vote=m.votes.find(v=>v.id===id)?.vote;
      if(vote!=='yes'&&vote!=='no')continue;
      const personal=n&&m.job===n.jobKey?1.5:1;
      total+=m.score*(vote==='yes' ? .055:-.025)*personal*(1-(day-m.reviewed)/56);
    }
    return Math.max(-.2,Math.min(.2,total));
  }
  // The local option uses the same personal stakes and recent results as
  // the model. A councillor can oppose an otherwise well supported measure.
  support(seat,m,p){
    const precedent=this.state.records.find(r=>r.key===m.key&&r.rule===m.rule&&r.outcome);
    const stake=m.route==='affordable'?this.C.affordable.support(seat,m,p):
      m.route==='housing'?this.planning.support(seat,m,p):p.stakes[m.rule]||0;
    const mandate=seat.platform?.includes(m.rule) ? .35:0;
    const concern=m.key==='food'||m.job?p.facts.solidarity*.45:0;
    const variation=(hash(seat.id+'|'+m.key+'|'+this.U.day())%1000/1000-.5)*.8;
    return (m.priority-4)*.13+stake+mandate+concern+variation+(precedent?.score||0)*.18;
  }
  ask(board){
    const s=this.state,U=this.U,a=s.agenda;
    if(a){
      if(this.waiting.has('agenda'))return;
      const n=U.npc(a.chair.id);
      if(!n)return;
      this.waiting.add('agenda');
      const options={hold:'Hold steady and review tomorrow.'};
      a.list.forEach((v,i)=>options['plan'+i]=v.title+'. '+v.reason+' '+v.detail);
      this.C.choose(n,'budgetAgenda','Which one measure should go to a council vote, if any?',options,a.fallback,
        {alerts:a.alerts,previousReviews:brief(s),platform:a.chair.platform},(key,src)=>{
          if(s.agenda!==a||U.now()>=a.deadline||roster(this.T.election.board())!==a.roster)return;
          this.table(board,a,key,src);
        });
      return;
    }
    const m=s.motion;
    if(!m)return;
    for(const seat of board.members){
      const n=U.npc(seat.id);
      if(seat.id==='player'||!n||!pending(m,seat.id)||this.waiting.has(seat.id))continue;
      this.waiting.add(seat.id);
      const fallback=this.support(seat,m,this.C.priorities.profile(n))>=0?'yes':'no';
      this.C.choose(n,'economicVote','Vote on this proposal as an elected member. Weigh the trade-offs for residents and your own commitments.',
        {yes:'Approve the measure',no:'Keep existing arrangements'},fallback,
        {proposal:m.title,reason:m.reason,terms:m.detail,platform:seat.platform,previousReviews:brief(s)},(choice,src)=>{
          const v=this.canVote(m,this.T.election.board(),seat.id);
          if(v){Object.assign(v,{vote:choice,source:source(src)});this.C.changed();}
        });
    }
  }
  table(board,a,key,src){
    const s=this.state,U=this.U,day=U.day();
    s.agenda=null;this.waiting.clear();
    if(key==='hold'){s.next=day+1;return;}
    const plan=a.list[Number(key.slice(4))];
    s.motion={...plan,id:++s.seq,roster:a.roster,day,deadline:U.at(day+1,9),closes:'Day '+(day+1)+' at 09:00',
      sponsor:a.chair.name,source:source(src),votes:board.members.map(({id,name})=>({id,name,vote:'pending'}))};
    if(plan.route==='housing'&&plan.owner){
      const applicant=pending(s.motion,plan.owner);
      if(applicant)Object.assign(applicant,{vote:'abstain',source:'financial interest'});
    }
    if(plan.route==='affordable')this.C.affordable.tabled(s.motion);
    this.C.publish(a.chair.name+' proposed “'+plan.title+'”. Voting closes tomorrow at 09:00.','motion',false);
    this.ask(board);
  }
  meeting(board,sample){
    const s=this.state,U=this.U,day=U.day(),list=proposals(this.T,s,sample);
    s.next=day+1;
    if(!list.length)return;
    const members=board.members.filter(x=>x.id!=='player'&&U.npc(x.id));
    if(!members.length)return;
    const chair=members[s.seq%members.length],p=this.C.priorities.profile(U.npc(chair.id));
    const scores=list.map(m=>this.support(chair,m,p)+m.priority*.08),best=Math.max(...scores);
    s.agenda={list,chair,alerts:sample.alerts,roster:roster(board),deadline:U.now()+3600,
      fallback:best<0?'hold':'plan'+scores.indexOf(best)};
    this.ask(board);
  }
  close(board,sample){
    const s=this.state,m=s.motion,day=this.U.day();
    s.motion=null;this.waiting.clear();
    for(const v of m.votes)if(v.vote==='pending')v.vote='abstain';
    const yes=m.votes.filter(v=>v.vote==='yes').length;
    m.opened=m.day;m.day=day;
    if(m.roster!==roster(board))m.result='Seats changed';
    else if(yes<2)m.result='Did not pass';
    else if(!enact(this.T,s,m,sample))m.result='Lapsed as conditions changed';
    else {
      m.passed=true;m.result='Passed';
      const {cash,arrears,struggling,publicDebt}=sample.now;
      m.before={cash,arrears,struggling,publicDebt};
      this.stamp=-1;
    }
    if(!m.passed&&m.site)this.planning.rejected(m);
    if(m.route==='affordable')this.C.affordable.decision(m);
    s.cooldown[m.key]=day+(m.passed?10:4);
    s.records.unshift(m);s.records.length=Math.min(24,s.records.length);
    s.next=day+(m.passed?2:1);
    this.C.publish(m.result+' · '+m.title+'. '+yes+' in favour.','decision');
  }
  tick(){
    const U=this.U,T=this.T;
    if(!U.ctx.econ?.economicReport||!T.election?.board)return;
    const hour=Math.floor(U.now()/3600),s=this.state,day=U.day();
    if(hour===this.hour&&!s.motion&&!s.agenda)return;
    const board=T.election.board();
    if(s.agenda&&s.agenda.roster!==roster(board)){s.agenda=null;this.waiting.clear();}
    if(s.agenda&&U.now()>=s.agenda.deadline){
      if(day>=s.next){s.agenda=null;this.waiting.clear();}
      else this.table(board,s.agenda,s.agenda.fallback,'fallback');
    }
    const closing=s.motion&&(U.now()>=s.motion.deadline||s.motion.roster!==roster(board));
    if(hour===this.hour&&!closing)return;
    this.hour=hour;
    this.expire(day);
    this.C.affordable.tick();
    this.planning.tick(Math.floor(U.hour()));
    const sample=this.sample(true);
    if(s.history.at(-1)?.day===day)s.history.pop();
    s.history.push(sample.now);if(s.history.length>84)s.history.shift();
    this.review(sample);
    if(closing)this.close(board,sample);
    else if(s.motion||s.agenda)this.ask(board);
    else if(board.term&&board.members.length>=2&&day>=s.next&&U.hour()>=9&&U.hour()<18)
      this.meeting(board,sample);
  }
}
