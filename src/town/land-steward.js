import { hash, money } from './util.js';
import { account, adult } from './land-use.js';
import { transfer } from '../rural/batches.js';

function handBack(L,a){
  const R=L.T.rural,s=R.s,{U}=L,id=a.id;
  if(Object.keys(a.cuts).length||s.tasks[id]||s.player?.site===id||s.loads.some(x=>x.to===id||x.from===id))return;
  // Donate leftover seed, kit and unsold wood to the established copse.
  for(const item of new Set((s.production.batches[id]||[]).map(b=>b.item))){
    const qty=R.stock(id,item);
    if(qty&&!transfer(R,id,'woodland',item,qty))return;
  }
  const balance=U.balance(account(id));
  if(balance&&U.pay(account(id),a.owner,balance,'woodland account closed')!==balance)return;
  const owner=a.owner;
  delete s.demand[id];delete s.policy[id];
  Object.assign(a,{owner:'council',stage:'wild',use:'reserve',day:U.day(),resting:false});
  L.revision++;R.refresh();
  L.record(U.name(owner)+' returned '+R.name(id)+' to the council as a nature reserve.',id,'local',owner);
  U.ctx.bus?.emit('land:decision',{people:[owner],result:'returned',use:'reserve'});
}

export function manage(L,a){
  const {U,T,s}=L,R=T.rural,day=U.day(),id=a.id,n=U.npc(a.owner);
  if(a.resting)return handBack(L,a);
  const cash=U.balance(account(id)),since=day-a.day;
  const trees=Object.values(a.cuts);
  const forest=a.use==='forestry'&&since>=10;
  if(!adult(n)||since<1||since%7!==0||a.review===day)return;
  const options={keep:'Keep the present operation'};
  const dividend=Math.floor((cash-100)/2);
  if(dividend>0)options.share='Withdraw '+money(dividend)+' of the surplus';
  if(cash<18&&U.balance(n.id)>145)options.invest='Put in another £40';
  if(forest)options.rest='Replant every stump and donate the recovered wood to the village';
  if(Object.keys(options).length===1)return;
  const rest=forest&&hash([id,day,n.id])%100<(U.has(n,['gentle','kind'])?32:12);
  const fallback=rest?'rest':options.invest?'invest':options.share?'share':'keep';
  a.review=day;
  return U.ctx.econ.decide([{n,question:'Review the future of your site at '+R.name(id)+'.',
    details:{cash,since,activity:a.use,recovering:trees.length},options,
    reasons:['wildlife','income','jobs','risk','community'],fallback,reason:rest?'wildlife':'income',
    apply:(pick,source)=>{
      if(s!==L.s||day!==U.day()||U.npc(n.id)!==n||!adult(n)||a.owner!==n.id||
        a.stage!=='open'||a.resting||!Object.hasOwn(options,pick)||pick==='keep')return;
      if(pick==='share'&&(U.balance(account(id))<100+dividend||U.pay(account(id),n.id,dividend,'site dividend')!==dividend))return;
      if(pick==='invest'&&(U.balance(n.id)<145||U.pay(n.id,account(id),40,'site investment')!==40))return;
      if(pick==='rest')a.resting=true;
      if(pick==='rest')U.ctx.bus?.emit('land:decision',{people:[n.id],result:'rest',use:'forestry'});
      L.record(n.name+' at '+R.name(id)+' · '+options[pick]+'.',id,source,n.id);
    }}]);
}
