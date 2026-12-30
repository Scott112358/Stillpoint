import { villageText } from '../core/village-name.js';
import { askAboutWork, answer } from '../rural/notices.js';
import { studyCredit } from './joint-study.js';
import { JointProjects } from './joint-projects.js';
import { linkFoundation, milestone, projectFor } from './agency-projects.js';
import { Associations } from './associations.js';
import { checkStep, isAvailable, runAction } from './agency-actions.js';
import { clean, localIdea, practiceStep, promptFor, readProposal, situation } from './agency-ideas.js';
import { DAY, hash } from './util.js';
import { Curiosity } from './curiosity.js';
import { Research } from './research.js';
import { Persistence } from './persistence.js';
import { Support } from './support.js';
import { Attachment } from './attachment.js';
import { Memories } from './memories.js';
import { Heritage } from './heritage.js';
import { Possessions } from './possessions.js';
import { trackResearchAims } from './research-goals.js';

// One turn per ordinary resident per day. The oldest outstanding model turn
// gets first refusal. Off-screen residents use precisely the same queue.
const living=n=>n?.role==='townsfolk' && !n.despawned && !n.life?.dead;
const groupActs=new Set(['found','invite','join','decline','leave','contribute','convene']);
const active=p=>p?.status==='active';
const maxCalls=18;
const subjects=new Set(['reading','writing','sketching','music','exercise','gardening','study']);
const fresh=()=>({reviewed:0,asked:0,skills:{},log:[],reviews:0});
export class Agency {
  constructor(ctx){
    this.ctx=ctx;
    this.support=new Support(ctx);
    this.attachment=new Attachment(ctx);
    this.memories=new Memories(ctx);
    this.heritage=new Heritage(ctx);
    this.possessions=new Possessions(ctx,false);
    this.joint=new JointProjects(ctx,(id,text,extra)=>this.record(id,text,{...extra,type:'joint'}));
    this.groups=new Associations(ctx,(id,text,extra)=>this.record(id,text,{...extra,type:'group'}));
    this.load();
    trackResearchAims(this);
    ctx.bus?.on?.('npc:chat',({a,b})=>{
      this.curiosity.conversation(a,b);
      this.curiosity.conversation(b,a);
    });
  }
  load(data){
    this.pending=null;
    this.support.load(data?.support);
    this.attachment.load(data?.attachment);
    this.memories.load(data?.memories);
    this.heritage.load(data?.heritage);
    this.possessions.load(data?.possessions);
    this.curiosity=new Curiosity(this);
    this.research=new Research(this);
    this.persistence=new Persistence(this);
    this.people=new Map(structuredClone(data?.people||[]));
    this.groups.load(data?.groups);
    this.joint.load(data?.joint);
    this.counters={day:0,calls:0,model:0,local:0,done:0,failed:0,...data?.counters};
    this.recent=structuredClone(data?.recent||[]);
    const slot=Math.floor(this.ctx.time.worldSeconds/600);
    this.last=data?.last===slot?slot:slot-1;
  }
  serialize(){
    return {last:this.last,people:structuredClone([...this.people]),support:this.support.serialize(),attachment:this.attachment.serialize(),groups:this.groups.serialize(),joint:this.joint.serialize(),
      memories:this.memories.serialize(),heritage:this.heritage.serialize(),possessions:this.possessions.serialize(),
      counters:{...this.counters},recent:structuredClone(this.recent)};
  }
  of(id){return this.people.get(id);}
  person(id){
    if(!this.people.has(id))this.people.set(id,fresh());
    return this.of(id);
  }
  record(id,text,extra={}){
    const ctx=this.ctx,n=ctx.npcs.get(id);
    if(!living(n))return;
    const r=this.person(id);
    const event={id,name:n.name,t:ctx.time.worldSeconds,day:ctx.time.day,text:clean(text,270),
      type:extra.type||'step',source:extra.source==='model'?'model':'local',
      goal:extra.goal,person:extra.person,group:extra.group,link:extra.link,kind:extra.kind,outcome:extra.outcome};
    r.log.unshift(event);
    if(r.log.length>16)r.log.pop();
    if(['done','failed','group','joint'].includes(event.type)){
      this.recent.unshift(event);
      if(this.recent.length>48)this.recent.pop();
    }
    ctx.bus.emit('agency:record',extra.project ? {...event,project:extra.project} : event);
  }
  fact(n){
    const p=this.of(n.id)?.plan;
    const shared=this.joint.fact(n.id);
    if(!p)return shared;
    return [shared,active(p)?'Intention only: '+p.goal+'. '+p.motive:
      p.status==='failed'?'An obstacle to '+p.goal+': '+p.block:''].filter(Boolean).join(' ');
  }
  check(n,s){
    if(!s || typeof s.kind!=='string')return null;
    if(s.kind==='read'){
      if(s.title!==undefined){
        if(typeof s.title!=='string'||!(n.age>=13)||!this.ctx.library?.enquire)return null;
        const chosen=this.ctx.library.search(s.title).find(b=>b.title===s.title&&!b.due&&b.authorId!==n.id);
        return chosen?{kind:'read',topic:chosen.title,edition:chosen.id,place:'library'}:null;
      }
      const topic=clean(s.topic,64);
      return this.ctx.library?.enquire&&n.age>=13&&topic.length>1?{kind:'read',topic,place:'library'}:null;
    }
    if(s.kind==='supply')return this.ctx.town?.rural?.check(n,s)||null;
    if(this.joint.handles(s.kind))return this.joint.check(n,s);
    if(s.kind==='practise')return practiceStep(s);
    return groupActs.has(s.kind)?this.groups.check(n,s):checkStep(this.ctx,n,s);
  }
  propose(n,r,candidate,source,reason){
    const {ctx}=this, t=ctx.time;
    const previous=r.plan;
    if(previous){
      // Keep the last decision with the precise notes used, even if the
      // underlying memory has since been compressed.
      const {goal,motive,source,day,index,steps,status,block,evidence,link}=previous;
      r.prior={goal,motive,source,day,index,total:steps.length,status,block,evidence,link};
    }
    const link=n.id+'/'+t.day+'/'+r.reviews;
    const {goal,motive,obstacle,helper,tomorrow,evidence,steps}=candidate;
    r.plan={link,source,goal,motive,obstacle,helper,tomorrow,evidence,steps,day:t.day,
      inspiredBy:candidate.remote?r.prior?.source:null,started:t.worldSeconds,status:'active',index:0,reason,
      health:n.life?.health??1,job:n.jobKey};
    projectFor(r,r.plan,candidate.aim);
    this.record(n.id,goal,{type:'review',source,person:helper,link});
  }
  reflect(n,r,s,data,reason){
    const t=this.ctx.time,f=s.facts,p=r.plan;
    if(r.reviewed===t.day)r.rethought=t.day;
    delete r.rethinkAt;
    r.reviewed=t.day;r.reviews++;
    r.feeling={happy:f.happy,health:f.health,balance:f.available.balance,day:t.day};
    const keep=active(p);
    let candidate;
    const underway=keep&&(p.steps[p.index].sent!=null||p.steps[p.index].until!=null);
    if(data && !data.keep&&!underway)candidate=readProposal(data,s,step=>this.check(n,step));
    const source=candidate || (keep&&data?.keep===true)?'model':'local';
    this.counters[source]++;
    if(!candidate && keep){
      if(data&&!data.keep&&!reason)reason=underway?'Already under way':'No usable model plan';
      r.lastReview={source,text:'Carry on with the current plan.',reason};
      this.record(n.id,r.lastReview.text,{source,type:'review',goal:p.goal,link:p.link});
      return;
    }
    if(!candidate){
      for(const idea of localIdea(this.ctx,n,r,s,this.groups,this.joint)){
        const steps=idea.steps.map(step=>this.check(n,step));
        if(steps.every(Boolean)){candidate={...idea,steps};break;}
      }
      if(!reason)reason='No usable model plan';
    }
    if(!candidate)return;
    if(candidate.remote)reason='Posting the appeal after the journey fell through';
    if(candidate.adapted)reason='Changed approach after a missed conversation';
    r.lastReview={source,text:candidate.motive,reason};
    this.propose(n,r,candidate,source,reason);
  }
  askAboutWork(n,offer){return askAboutWork(this,n,offer,maxCalls);}
  review(n,tryModel){
    const ctx=this.ctx,t=ctx.time,r=this.person(n.id);
    const s=situation(ctx,n,r,this.groups,this.joint,tryModel);
    if(!tryModel){
      const reason=ctx.catchingUp?'Time away':ctx.brain?.fastForward?'Fast-forward':
        !ctx.brain?.online?'Offline':!this.online()?'AI planning off':'Local turn';
      this.reflect(n,r,s,null,reason);return;
    }
    r.asked=t.worldSeconds;
    this.counters.calls++;
    const q=this.pending={n,r,s,start:t.worldSeconds,day:t.day};
    // Completion only queues a reply. Validation and actions happen on game
    // time, never while the clock is held or after a different slot loads.
    const accept=result=>{
      if(this.pending!==q)return;
      q.ready=true;
      q.data=result?.json;
    };
    try{Promise.resolve(ctx.brain.ask(promptFor(s.facts))).then(accept,()=>accept(null));}
    catch{accept(null);}
  }
  online(){
    const c=this.ctx;
    return c.brain?.online && !c.brain.fastForward && !c.catchingUp &&
      c.npcs.config?.aiPlans!==false && c.qp?.('agencyai','1')!=='0';
  }
  settle(){
    const q=this.pending;
    if(!q)return;
    const ctx=this.ctx,t=ctx.time;
    const current=ctx.npcs.get(q.n.id)===q.n && living(q.n) && q.day===t.day;
    const expired=!current || !this.online() || t.worldSeconds-q.start>3600;
    if(!expired&&!q.ready)return;
    this.pending=null;
    if(!current)return;
    if(q.offer){if(!expired)answer(this,q,q.data);return;}
    this.reflect(q.n,q.r,q.s,expired?null:q.data,expired?'Review interrupted':q.data?'':'No model reply');
  }
  complete(n,r,result){
    const p=r.plan,s=p.steps[p.index],t=this.ctx.time;
    if(result.status==='wait' && p.wait===result.text)return;
    p.wait=result.status==='wait'?result.text:null;
    const done=result.status==='done',failed=result.status==='failed';
    if(done){
      if(s.kind==='found'&&result.group||s.kind==='launch'&&result.project)linkFoundation(r,p,result);
      p.index++;
    }
    if(failed){
      p.block=result.text;p.code=result.code;p.status='failed';
      // One additional review after a setback. Allow time for the facts
      // to change and leave a gap before approaching another resident.
      if(r.rethought!==t.day)r.rethinkAt=t.worldSeconds+3600;
    }
    if(p.index===p.steps.length)p.status='done';
    const type=active(p)?'step':p.status;
    const event={type,source:p.source,person:s.person,group:s.group,kind:s.kind,goal:p.goal,link:p.link,outcome:result.status};
    this.record(n.id,result.text,{...event,project:s.project});
    if(done && s.person && ['hire','apply','text','talk','give','sell'].includes(s.kind)){
      const impact={hire:'agreed a job with me',apply:'agreed a job with me',
        talk:'spoke to me',give:'gave me '+s.item,sell:'sold me '+s.item};
      const words=s.kind==='text'||s.kind==='talk'?' “'+s.text+'”':'.';
      this.record(s.person,(s.kind==='text'?'I read a text from '+n.name:n.name+' '+impact[s.kind])+words,
        {type:'effect',kind:s.kind,source:p.source,person:n.id,link:p.link});
    }
    if(!active(p)){
      milestone(r,p,t.day,result.text);
      this.counters[type]++;
      p.finished=t.worldSeconds;
      // Only verified outcomes enter memory, never a model's prediction.
      this.ctx.minds?.add?.(n.id,{kind:'agency',key:'agency/'+p.link,text:result.text,
        priority:'low',valence:failed?-.18:.2,about:s.person?[s.person]:[]},{quiet:true});
    }
  }
  practise(n,r,s){
    const now=this.ctx.time.worldSeconds,where=n.at;
    if(!subjects.has(s.subject))return {status:'failed',text:'I couldn’t find that activity.'};
    const outside=['park','promenade','pier','marina','square'].includes(where);
    const home=where===n.home;
    const gym=where==='gym' && n.inside && !n.hidden;
    const unsuitable=s.subject==='gardening'?!home&&where!=='park':
      s.subject==='exercise'?!outside&&!home&&!gym:s.subject==='music'?!home&&!['park','townhall'].includes(where):false;
    if(unsuitable){delete s.since;return {status:'wait',text:'Looking for somewhere suitable for '+s.subject+'.'}}
    if(!where || (!n.settled && !(n.at===n.home&&n.inside)) || n.speed>.2){
      delete s.since;return;
    }
    if(s.where!==where || s.since==null || now-s.last>650){
      s.since=now;s.where=where;
    }
    s.last=now;
    if(now-s.since<1200)return {status:'wait',text:'Taking twenty minutes for '+s.subject+'.'};
    if(s.subject==='study')studyCredit(this.joint,n);
    r.skills[s.subject]=(r.skills[s.subject]||0)+1;
    this.ctx.bus?.emit?.('town:practice',{npc:n,subject:s.subject,place:where});
    if(n.life && Number.isFinite(n.life.happy))n.life.happy=Math.min(1,n.life.happy+.025);
    if(n.needs && Number.isFinite(n.needs.stress))n.needs.stress=Math.max(0,n.needs.stress-.05);
    return {status:'done',text:'Spent twenty minutes on '+s.subject+' at '+(villageText(this.ctx.layout.place(where)?.name)||'home')+'.'};
  }
  act(n,r){
    const {ctx}=this,p=r.plan,s=p.steps[p.index],t=ctx.time;
    if(s.sent==null && s.until==null){
      const changed=(p.health>=.55 && n.life?.health<.4)?'My health has changed. I need to reconsider.':
        s.person && !living(ctx.npcs.get(s.person))?'The person I hoped to meet is no longer available.':
        p.job!==n.jobKey && ['apply','hire'].includes(s.kind)?'My job has changed since I made this plan.':'';
      if(changed){this.complete(n,r,{status:'failed',text:changed});return;}
    }
    if(t.worldSeconds-p.started>2*DAY){
      this.complete(n,r,{status:'failed',text:'I couldn’t find the time in two days.'});return;
    }
    // The passenger is unavailable for work or shopping precisely because
    // they are still getting there. Keep the original destination and deadline.
    const b=n.goalBlock;
    if((n.onBus||n.driving)&&s.until>t.worldSeconds&&b?.act==='agency'&&
        (!s.place||s.place===b.place)&&n.plan?.some(q=>q.act==='agency'&&
          q.place===b.place&&q.s<=t.hour&&t.hour<q.e)){
      p.wait='Still travelling.';return;
    }
    if(s.sent==null && s.until==null && !isAvailable(ctx,n)){
      if(s.kind==='practise'||s.kind==='supply'||this.joint.handles(s.kind))delete s.since;
      const b=n.plan?.find(b=>b.s<=t.hour&&b.e>t.hour);
      const wait=n.life?.hospital||n.life?.today?.sick?'Resting until I feel better.':
        b?.kind==='work'?'Waiting until after my shift.':b?.kind==='school'?'Waiting until after school.':
        b?.kind==='sleep'?'Asleep.':n.onBus||n.driving?'Still travelling.':'Waiting for a free moment.';
      p.wait=wait;
      return;
    }
    const result=s.kind==='read'?ctx.library.enquire(n,s):s.kind==='supply'?ctx.town.rural.run(n,s,p):this.joint.handles(s.kind)?this.joint.run(n,s,p):s.kind==='practise'?this.practise(n,r,s):groupActs.has(s.kind)?
      this.groups.run(n,s,p):runAction(ctx,n,s,p);
    if(result)this.complete(n,r,result);
  }
  tick(){
    const {ctx}=this,t=ctx.time,slot=Math.floor(t.worldSeconds/600);
    if(t.hold || t.paused || slot<=this.last)return;
    this.last=slot;
    this.support.daily();
    const day=t.day,all=ctx.npcs.list.filter(living);
    this.attachment.observe(all);
    this.memories.observe(all);
    this.heritage.observe(all);
    this.possessions.tick(all);
    if(this.counters.day!==day){
      this.counters.day=day;this.counters.calls=0;this.counters.inquiryCalls=0;this.counters.researchCalls=0;
      this.counters.persistenceCalls=0;
      for(const id of this.people.keys())if(!living(ctx.npcs.get(id))){
        this.people.delete(id);
        this.persistence.queued.delete(id);
        this.research.pending.delete(id);
      }
    }
    this.settle();
    ctx.town?.rural?.tick();
    this.groups.tick();this.joint.tick();
    if(t.hour<6 || t.hour>=23)return;
    const due=[];
    for(const n of all){
      const r=this.person(n.id);
      if(n===this.pending?.n)continue;
      if(this.persistence.tick(n,r))continue;
      if(this.support.tick(n))continue;
      if(this.attachment.tick(n))continue;
      if(this.memories.tick(n))continue;
      if(this.research.tick(n,r,slot))continue;
      if(this.curiosity.tick(n,r,slot)||ctx.commitments?.busy(n))continue;
      ctx.awareness?.snack?.(n,r);
      if(active(r.plan))this.act(n,r);
      if(r.reviewed<day||r.rethinkAt<=t.worldSeconds)due.push(n);
    }
    if(!due.length)return;
    const get=n=>this.people.get(n.id);
    const rank=n=>get(n).rank??=hash(n.id+'/review');
    due.sort((a,b)=>get(a).reviewed-get(b).reviewed || get(a).asked-get(b).asked || rank(a)-rank(b));
    // Rotate the first model turn to those waiting longest. Fill the other
    // slots from the opposite end. A slow provider cannot stall the village.
    // If morning cargo is waiting, keep one turn for a van notice until
    // noon. Otherwise all turns can be spent before the first volunteer.
    const rural=ctx.town?.rural?.s;
    const reserve=t.hour<12&&rural?.transport&&rural.transport.vanAsked!==day&&
      rural.loads.some(x=>x.road&&!x.done&&!x.van&&!x.failed)?1:0;
    if(this.online()&&!this.pending&&this.counters.calls<maxCalls-reserve)this.review(due.shift(),true);
    for(let i=0;i<2 && due.length;i++){
      // Clear overdue reviews first. Leave residents who have waited longest
      // for a model call at the front of the queue when possible.
      const oldest=get(due[0]).reviewed;
      const pos=due.findLastIndex(n=>get(n).reviewed===oldest);
      this.review(due.splice(pos,1)[0],false);
    }
  }
}
