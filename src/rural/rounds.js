import { farmFit } from './husbandry.js';
import { options } from './production.js';
import { driverOffer, tractorOffer } from './fleet.js';
import { hash, money } from '../town/util.js';

// The depot posts spare rounds between residents' ordinary reviews.
// Consider one volunteer at a time. Never replace a plan in progress,
// a pending model reply or an appointment to get a driver on the road.
export function notice(R){
  const A=R.ctx.town?.agency,t=R.s.transport,hour=R.U.hour(),day=R.U.day();
  if(!t||!A?.propose||hour<6||hour>=20)return;
  if(A.pending?.offer)return;
  // Each board can use one of the existing daily model turns. A refusal
  // leaves the job open for other villagers.
  const online=!A.pending&&A.online?.()&&t.fieldAsked!==day;
  const request=t.fieldRequest?.until>R.U.now()?t.fieldRequest:null;
  if(!t.tractor.driver&&(online||request||R.s.last%3===0)){
    for(const site of request?.site==='allotments'?['allotments','farm']:['farm','allotments']){
      const field=R.s.production.fields[site];
      const urgent=field?.growth>=1&&R.U.now()-field.ripe>=24*3600;
      if(!online&&!urgent&&site!==request?.site)continue;
      const op=options(R,site).find(id=>/sow|harvest/.test(id));
      const requested=site===request?.site&&op===request.op;
      if(!op||R.balance(site)<4||R.s.tasks[site]?.until>R.U.now())continue;
      let best;
      for(const n of R.ctx.npcs.list){
        const person=A.of(n.id);
        if(!n.life||n.age<18||n===A.pending?.n||person?.plan?.status==='active'||person?.workOffer===day||
          person?.fieldDay===day||person?.rethinkAt!=null||person?.plan?.source==='model'&&person.plan.day===day)continue;
        const likes=[n.job,n.persona?.want,n.life.hobbies,person?.project?.aim].join(' ');
        const interest=/garden|grow|farm|horticultur|tractor|allotment/i.test(likes);
        const score=hash([n.id,day,'fields'])%100+farmFit(R,site,n)*32+
          (interest?70:0)+(n.jobKey==='jobless'?65:0)+(R.balance(n.id)<100?35:0);
        if(best&&score<best.score)continue;
        const job=tractorOffer(R,n,site,op,1);
        if(job)best={n,job,score};
      }
      // Give experienced or interested residents a chance to wake up.
      if(!best)continue;
      if(online&&(hour>=9||best.score>=100)&&A.askAboutWork(best.n,best.job)){
        if(requested)delete t.fieldRequest;
        t.fieldAsked=day;return;
      }
      // With a day left before spoilage the farmer can look for a willing
      // neighbour between reviews. Check the actual job again on departure.
      if(!(urgent||requested)||best.score<90)continue;
      const r=A.of(best.n.id),step=R.check(best.n,{kind:'supply',choice:best.job.id});
      if(!r||!step)continue;
      r.fieldDay=day;r.reviews++;A.counters.local++;
      A.propose(best.n,r,{goal:step.label,steps:[step],evidence:[],
        motive:requested?'A driver was requested for '+R.name(site)+'.':'The crop at '+R.name(site)+' has been ripe for a day and will spoil soon.',
        obstacle:'The tractor might be in use when I reach the barn.',
        tomorrow:'Check the field again.'},'local',requested?'Field notice':'Harvest notice');
      if(requested)delete t.fieldRequest;
      return;
    }
  }
  const wanted=R.s.loads.filter(x=>x.road&&!x.van&&!x.done&&!x.failed).length;
  if(wanted<4&&R.s.last%2)return;
  const running=t.vans.filter(v=>v.driver).length;
  if(!wanted||running>=Math.min(t.vans.length,Math.ceil(wanted/2)))return;
  const volunteers=[];
  for(const n of R.ctx.npcs.list){
    const r=A.of(n.id);
    if(!r||n===A.pending?.n||r.plan?.status==='active'||r.roundDay===day||!n.life?.drives||
      r.plan?.source==='model'&&r.plan?.day===day||r.rethinkAt!=null)continue;
    const offer=driverOffer(R,n);
    if(!offer)continue;
    const appetite=hash([day,n.id,'freight'])%100;
    const fatigue=(n.needs?.stress||0)*28+(n.needs?.hunger||0)*17;
    if(appetite+fatigue>offer.score*9)continue;
    const distance=Math.hypot(n.position.x+235,n.position.z+72);
    volunteers.push({n,r,offer,score:offer.score-appetite/20-distance/125});
  }
  if(!volunteers.length)return;
  const {n,r,offer}=volunteers.sort((a,b)=>b.score-a.score)[0];
  const step=R.check(n,{kind:'supply',choice:offer.id});
  if(!step)return;
  r.roundDay=day;
  if(t.vanAsked!==day&&A.askAboutWork?.(n,offer)){t.vanAsked=day;return;}
  r.reviews++;A.counters.local++;
  A.propose(n,r,{goal:'Take a delivery round from West Lane Stores',steps:[step],evidence:[],
    motive:(wanted===1?'There is one order':('There are '+wanted+' orders'))+' waiting and the depot pays '+money(offer.rate)+' a drop.',
    obstacle:'I need to collect a van before somebody else takes it.',
    tomorrow:'See whether the depot needs a hand again.'},'local','Depot notice');
}
