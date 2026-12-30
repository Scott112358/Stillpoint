import { route, routeLength } from './routes.js';

export const waiting=x=>x.road&&!x.done&&!x.arrived&&!x.van&&!x.failed;
const metres=(from,to)=>from===to?0:routeLength(route(from,to));
const journey=(from,to)=>Math.max(45,Math.ceil(metres(from,to)*2.45));

// Issue a delivery window at order time. Hard-to-reach shops allow for
// the drive. Requests after the last round go on the morning board.
export function deliveryDue(R,from,to){
  const h=R.U.hour(),now=R.U.now();
  const board=h>=20?R.U.at(R.U.day()+1,7):h<7?R.U.at(R.U.day(),7):now;
  return board+5400+journey(from,to);
}

const live=(R,x)=>waiting(x)&&R.stock(x.bin,x.item)===x.qty;
export function manifest(R,v,time){
  const remaining=v.shiftEnd-time;
  if(remaining<600)return [];
  const now=R.U.now(),stock=R.s.production.batches;
  let first,best=-Infinity;
  const pickable=[];
  for(const x of R.s.loads){
    if(x.dispatched>time||!live(R,x))continue;
    const pickup=journey(v.at,x.from),trip=journey(x.from,x.to);
    const budget=pickup+trip+journey(x.to,v.home)+600;
    if(budget>remaining)continue;
    const expires=stock[x.bin].reduce((t,b)=>Math.min(t,b.expires||Infinity),Infinity);
    const urgency=expires<now+4*3600?4:x.deal?2:x.shelf?1:0;
    const score=(now-x.dispatched)/7200+urgency-pickup/650-trip/2800+(x.priorityUntil>now?3:0);
    pickable.push(x);
    if(score>best){first=x;best=score;}
  }
  if(!first)return [];
  // Combine goods from the same collection. Each order keeps its own
  // stock, use-by date and payee, even when another buyer refuses theirs.
  const loads=[first];
  let at=first.to,spent=journey(v.at,first.from)+journey(first.from,at)+420;
  while(loads.length<4){
    let bestCost=Infinity,choice;
    for(const x of pickable){
      if(x.from!==first.from||loads.includes(x))continue;
      const cost=180+(x.to===at?0:journey(at,x.to));
      if(spent+cost+journey(x.to,v.home)+180>remaining||cost>=bestCost)continue;
      choice=x;bestCost=cost;
    }
    if(!choice)break;
    loads.push(choice);spent+=bestCost;at=choice.to;
  }
  for(const x of loads)x.van=v.id;
  return loads.map(x=>x.id);
}

export function cancelLoads(R,v){
  for(const x of R.s.loads){
    if(x.van!==v.id||x.done)continue;
    if(x.collected)x.failed=true;
    delete x.van;
  }
}

export function collect(R,v,time){
  const ids=[];
  for(const id of v.manifest){
    const x=R.s.loads.find(o=>o.id===id);
    if(!x||x.van!==v.id)continue;
    if(R.stock(x.bin,x.item)!==x.qty){x.failed=true;continue;}
    x.collected=time;
    ids.push(x.id);
  }
  v.manifest=ids;
  v.load=ids.shift();
  return R.s.loads.find(x=>x.id===v.load);
}
