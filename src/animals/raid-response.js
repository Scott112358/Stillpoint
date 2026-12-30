import { DAY, money } from '../town/util.js';
import { farmSkill } from '../rural/husbandry.js';
import { atSite } from '../rural/work.js';

const group=id=>({id:'residents_'+id});
const brace='Brace the gate',watch='Secure the existing catches';
const interest=n=>n.life?.hobbies?.some(k=>['gardening','birds','nature','animals','woodwork'].includes(k));
export function release(A,id){
  if(A.pending.delete(id))A.ctx.ecologyJev?.cancel?.(group(id));
}

// A report is separate from a decision. It can wait overnight. Only people
// with evidence know the incident, and only the current lead can hire help.
export function consider(A,t,s){
  const {R,now}=A,id=t.id,U=R.U,n=U.npc(t.lead),home=t.type==='patio';
  if(s.job&&(s.owner!==t.lead||now>s.deadline)){
    s.job=null;
    s.last='The call for help at '+t.name+' lapsed. No shift paid.';
    A.log(t,'lapsed',s.last);
  }
  if(!s.witness||s.reviewed===s.at||s.job||now-s.at>2*DAY||now-s.reportAt<300||
      U.sick(n)||n.life?.collapsed||U.asleep(n)||n.driving||n.onBus)return release(A,id);
  if(s.told!==s.at){
    if(n.id!==s.witness)U.remember(n.id,(s.witness==='player'?'The player':U.name(s.witness))+' reported wildlife damage. '+s.report,{kind:'project'});
    s.told=s.at;
  }
  if(home){
    // Households tie the lid down when they next use their own bin.
    s.lid=true;s.reviewed=s.at;
    s.last=n.name+' will fasten the food caddy next time they put scraps out.';
    A.log(t,'response',s.last,n.id);
    return;
  }
  const boards=R.stock(id,'planks'),funds=R.balance(id),skill=farmSkill(R,n.id)?.skill||0;
  const facts={resident:n.name,job:n.job,role:'lead',skill,interest:!!interest(n),place:t.name,report:s.report,
    losses:s.losses,stock:t.items.map(k=>[k,R.stock(id,k)]),funds,boards};
  const options={wait:'Leave the store as it is and review after another loss.'};
  if(funds>=4)options.watch='Hire a neighbour for £4 to secure the existing catches for a day.';
  if(funds>=(boards?4:6.5))options.brace='Hire a neighbour for £4 to brace the gate for six days using a plank'+
    (boards?' already on site.':' ordered separately from the supplier for about £2.');
  const serious=t.kind==='coop'||s.losses>1||skill>=2||facts.interest;
  const fallback=serious&&options.brace?'brace':options.watch?'watch':'wait';
  const J=A.ctx.ecologyJev;
  const picked=J?.select?J.select(group(id),facts,options,fallback):{choice:fallback,source:'local'};
  if(!picked){A.pending.set(id,true);return;}
  release(A,id);
  const valid=Object.hasOwn(options,picked.choice);
  const action=valid?picked.choice:fallback,source=valid?picked.source:'local';
  s.reviewed=s.at;
  if(action==='wait')s.last=n.name+' put off repairs at '+t.name+(funds<4?' · less than £4 in the site account.':'.');
  else{
    s.job=action;s.owner=n.id;s.deadline=now+3*DAY;
    s.last=n.name+' asked for help at '+t.name+' · '+(action==='brace'?'brace the gate':'secure the catches')+
      ' for £4.'+(action==='brace'&&!boards?' One plank needed.':'');
  }
  A.log(t,'response',s.last,n.id,source);
}

// The normal rural planner decides whether another resident wants the
// shift. Its travel, availability and 30-minute attendance checks all apply.
export function guardOffer(A,id,n){
  const s=A.state.sites[id],R=A.R;
  if(!s?.job||s.deadline<A.now||s.owner===n.id||s.owner!==R.lead(id)||R.balance(id)<4||
      s.job==='brace'&&!R.stock(id,'planks')||!A.site(id))return;
  const skilled=interest(n)||n.jobKey==='builder'||farmSkill(R,n.id)?.skill;
  return {id:'shift/'+id+'/'+s.job,site:id,score:8+Number(!!skilled)+Number(R.U.aff(n.id,s.owner)>10),
    label:(s.job==='brace'?brace:watch)+' for '+R.U.name(s.owner)+' at '+R.name(id)+' · 30 min for £4'};
}
export function install(A,id,n,job,plan,step){
  const {R,now}=A,s=A.state.sites[id],t=A.site(id);
  const task=R.s.tasks[id];
  if(task?.id!==n.id||task.link!==plan?.link||!(task.until>now)||!(now-step?.since>=1800))return;
  if(!t||s?.job!==job||!atSite(R,n,id)||!guardOffer(A,id,n))return;
  if(!R.pay(id,n.id,4,'wildlife protection shift'))return;
  if(job==='brace'&&!R.take(id,'planks',1)){
    R.pay(n.id,id,4,'protection shift reversed');return;
  }
  const w=R.s.workers[n.id]??={shifts:0,earned:0};
  w.site=id;w.day=R.U.day();w.shifts++;w.earned+=4;
  R.s.totals.wages+=4;
  s.job=null;s.reviewed=s.at;s.fitted=job;
  s.guard=job==='brace'?'The timber brace':'The secured catches';
  s.until=now+(job==='brace'?6:1)*DAY;
  s.last=n.name+(job==='brace'?' braced the gate with one plank':' secured the catches')+' at '+t.name+
    ' for '+R.U.name(s.owner)+' · earned £4. Cover for '+(job==='brace'?'six days.':'one day.');
  A.log(t,'installed',s.last,n.id,plan.source);
  R.U.remember(s.owner,s.last,{kind:'project',about:[n.id]});
  R.U.bond(s.owner,n.id,1);
  return s.last;
}

export async function inspect(A,id){
  const {R,ctx,state,now}=A,t=A.site(id);
  if(!t||!R.near(id)||ctx.observer?.active)return;
  const s=state.sites[id]||{},options=[];
  const text=[R.U.name(t.lead)+' manages this site · '+money(R.balance(id))];
  text.push(t.items.length?'Food in store · '+t.items.map(k=>R.stock(id,k)+' '+k).join(', '):'No exposed food in store.');
  if(s.until>now)text.push(s.guard+' · '+Math.ceil((s.until-now)/3600)+' game hours left.');
  if(s.job)text.push(s.job==='brace'&&!R.stock(id,'planks')?'Waiting for a plank.':'A £4 shift is open to neighbours.');
  if(s.at!=null){
    text.push(s.losses+' lost · '+(s.saved||0)+' visits turned away.');
    if(s.last)text.push(s.witness?s.last:s.evidence);
    if(now-s.at<DAY*2){
      if(!s.witness)options.push({label:'Report the signs to '+R.U.name(t.lead),hint:s.evidence,value:'report'});
      if(!(s.until>now)&&s.helped!==s.at)
        options.push({label:'Close the loose catch',hint:'Help for six hours using the existing latch',value:'latch'});
    }
  }
  options.push({label:'Leave',value:null});
  const at=s.at;
  const pick=await ctx.ui.showChoice({title:t.name+' · Wildlife',text:text.join('\n'),options,cancelable:true});
  if(!pick||!options.some(k=>k.value===pick)||state!==A.state||A.site(id)?.lead!==t.lead||!R.near(id)||
      ctx.observer?.active||s.at!==at||A.now-at>=DAY*2)return;
  if(pick==='report'&&!s.witness)A.report(t,s,{id:'player'});
  else if(pick==='latch'&&!(s.until>A.now)&&s.helped!==at){
    s.guard='The closed catch';s.until=A.now+21600;s.helped=at;s.fitted='latch';
    s.last='You closed the catch at '+t.name+' for six hours.';
    A.log(t,'help',s.last,'player','player');
  }else return;
  R.U.toast(s.last,'good');
}
