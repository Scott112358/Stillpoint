import { TRADES } from './trades.js';
import { workRoute } from '../town/persistence-work.js';
import { DAY } from '../town/util.js';

// A declined offer is final. Reconsider only the founder's own resources,
// using the same setup prices, family buffer and ownership rules as before.
export function fundingMiss(C,n,kind,backer){
  const {V,E}=C,idea=V.state.ideas[n.id],now=E.ctx.time.worldSeconds;
  const P=E.ctx.town?.agency?.persistence;
  if(!P||!idea||!idea.known[kind]||V.people.owns(n.id).some(f=>f.kind===kind))return;
  idea.declined??={};
  const refused=idea.declined[kind]??=[];
  if(!refused.includes(backer.agent.id))refused.push(backer.agent.id);
  const alternative=Object.keys(idea.known).filter(k=>TRADES[k]?.capital<TRADES[kind].capital&&
    idea.known[k].day<V.day&&C.eligible(n,k)).sort((a,b)=>TRADES[a].capital-TRADES[b].capital)[0];
  const id='backing/'+kind+'/'+V.day;
  P.setback(n,{id,domain:'enterprise',importance:3,goal:'Find a way to start a venture',
    reason:'I didn’t secure funding. I won’t ask the same person again.',code:'funding',
    until:now+4*DAY,data:{kind,alternative}});
  if(P?.pending(n,id))idea.fundingIssue=id;
}

export function registerFunding(C){
  const {V,E}=C;
  function choices(n,r){
    const idea=V.state.ideas[n.id],owned=V.people.owns(n.id);
    if(!idea||idea.fundingIssue!==r.id||E.simulating||E.npc(n.id)!==n||n.life?.holiday?.away||
      n.onBus||n.driving||n.life?.today?.holiday||E.households?.of?.(n.id)?.arrears||
      owned.some(f=>f.kind===r.data.kind)||owned.length&&!owned.some(f=>f.sales>=4&&f.started<=V.day-7))return [];
    const options=[];
    for(const [action,kind] of [['retry',r.data.kind],['adapt',r.data.alternative]]){
      const spec=TRADES[kind];
      if(!spec||!(idea.known[kind]?.day<V.day)||!C.eligible(n,kind)||C.spare(n)<spec.capital)continue;
      options.push({action,kind,label:action==='retry'?'Use my own spare savings for the original idea':
        'Choose a cheaper idea I already know and fund it myself'});
    }
    return options;
  }
  workRoute(E.ctx,'enterprise',{
    options:choices,
    attempt(n,r,action){
      const kind=choices(n,r).find(o=>o.action===action)?.kind;
      if(!kind||!C.open(n,kind,{cash:TRADES[kind].capital}))
        return {state:'blocked',text:'I can’t cover the setup cost safely now.'};
      return {state:'done',text:'I started a '+TRADES[kind].label.toLowerCase()+' using my own savings.'};
    }
  });
}
