import { DAY, OUTDOOR } from './util.js';
import { workRoute } from './persistence-work.js';
import { spec, share } from './joint-assets.js';
import { open } from './agency-commerce.js';

// Retry the missed shift only. Never replay a pledge, invitation or purchase.
const work=p=>[p.id,p.stage,p.jobs.length,p.serviced||0,p.sales||0].join('/');
export function blockedShift(B,p,n,step,why){
  const P=B.ctx.town?.agency?.persistence;
  if(!P||!['restore','operate'].includes(step.kind)||step.choice!=null||spec(p).mode==='care'||spec(p).mode==='event')return;
  const task=work(p),id='shift/'+task;
  P.setback(n,{id,domain:'joint',importance:share(p,n.id)?4:3,
    goal:'Take a shift on a shared project',reason:why,code:'site',
    until:B.U.now()+3*DAY,data:{task,step:{kind:step.kind,project:p.id,choice:step.choice}}});
}
export function registerShifts(B){
  const {ctx,U}=B;
  const freeSite=site=>open(ctx,site)&&(!OUTDOOR.has(site)||U.weather()!=='storm');
  function options(n,r){
    const A=ctx.town.agency,record=A.of(n.id),{step,task}=r.data;
    if(record?.plan?.status==='active'||A.pending?.n===n||!A.propose)return [];
    const p=B.find(step.project),out=[];
    const ready=p=>p&&!(p.slot?.until>U.now())&&freeSite(spec(p).site);
    if(p&&work(p)===task&&ready(p)&&B.check(n,step))
      out.push({action:'retry',label:'Try the postponed project shift again',key:task,step});
    const other=B.rows.find(q=>q!==p&&['repair','service'].includes(q.stage)&&share(q,n.id)&&
      ready(q)&&B.check(n,{kind:'restore',project:q.id}));
    if(other)out.push({action:'adapt',label:'Offer a repair shift on another project I co-own',key:work(other),
      step:{kind:'restore',project:other.id}});
    return out;
  }
  workRoute(ctx,'joint',{
    options,
    attempt(n,r,action){
      const A=ctx.town.agency,person=A.of(n.id),choice=options(n,r).find(o=>o.action===action);
      if(!choice)return {state:'blocked',text:'The shift was no longer available.'};
      const next=B.check(n,choice.step);
      if(!next)return {state:'blocked',text:'The workshop needs have changed.'};
      person.reviews=(person.reviews||0)+1;
      A.propose(n,person,{goal:r.goal,motive:'My previous shift fell through.',steps:[next],
        evidence:[],obstacle:'I need time to reach the work site.'},'local','Reconsidered a postponed shift');
      r.data.link=person.plan.link;
      return {state:'started',text:'I’ve planned the shift. I still need to show up and do the work.'};
    }
  });
  ctx.bus?.on?.('agency:record',e=>{
    if(!['done','failed'].includes(e.type))return;
    const A=ctx.town?.agency,r=A?.of(e.id)?.setbacks?.find(row=>
      row.domain==='joint'&&row.state==='started'&&row.data.link===e.link);
    if(!r)return;
    if(e.type==='done')A.persistence.resolve(e.id,r.id,'I completed my shift on the shared project.');
    else A.persistence.setback(e.id,{id:r.id,domain:'joint',code:'site',reason:'The arranged shift fell through.'});
  });
}
