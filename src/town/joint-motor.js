import { fares, takeFare } from '../econ/taxis.js';
import { adult } from './circles.js';
import { open } from './agency-commerce.js';
import { clamp, money, OUTDOOR } from './util.js';

export const motorAssets={
  car:{mode:'motor',label:'classic car',site:'square',price:280,volunteer:true,
    topics:/\b(cars?|motoring|motors?|driving|taxi|lifts?|chauffeur|mechanic|vehicles?|bus driver)\b/i,
    trades:['builder','busdriver','busdriverLate','carer'],
    tasks:['Strip the interior and check the chassis','Weld the sills','Rebuild the engine',
      'Refit the seats and belts','Test the brakes and steering'],
    lessons:['spotting rust','setting the ignition timing','planning a lift round'],
    activity:'take the car out'},
  van:{mode:'motor',label:'bakery van',site:'market',price:235,batch:10,
    topics:/\b(vans?|courier|delivery|deliveries|bakers?|baking|bakery|bread|pastries|catering|sandwiches)\b/i,
    trades:['builder','trader','baker','bakeshop','shopassist'],
    tasks:['Replace the clutch','Repair the sliding door','Fit washable racks','Test a loaded stop'],
    lessons:['checking tyre wear','securing trays','costing a bread round'],
    activity:'deliver fresh baking'}
};

const rounds=[
  ['cornershop','bread','loaves'],['cafe','cake','cakes'],['supermarket','bread','loaves'],
  ['cornershop','sandwich','sandwiches'],['cafe','sandwich','sandwiches']
];
const failed=text=>({status:'failed',text});
const routeId=([to,item])=>to+'-'+item;

export function motorOptions(B,p,n){
  const {U,ctx}=B;
  if(p.stage!=='ready'||U.weather()==='storm'||!adult(n)||p.lastRun?.day===U.day())return [];
  if(p.type==='car')return [
    {id:'lift',label:'Offer a free lift on the town round'},
    {id:'coast',label:'Unwind on a seafront drive',site:'promenade'}
  ];
  if(p.type!=='van')return [];
  return rounds.flatMap(route=>{
    const [to,item,label]=route;
    if(!open(ctx,to)||U.balance(to)<=50)return [];
    const cap=ctx.econ.shops?.[to]?.items?.find(line=>line[0]===item)?.[2];
    if(cap!=null&&ctx.econ.stock?.(to,item)>=cap)return [];
    return [{id:routeId(route),label:'Take '+label+' to '+U.placeName(to)}];
  });
}

// Traffic is a visual counterpart of the timed trip, never the authority
// for a delivery or an arrival. Borrow an ordinary fleet slot only when
// there is room. No retained vehicle, road closure or dispatch job.
const outings=new WeakMap();
function showRun(B,p,n,start,end){
  const life=B.ctx.life,dispatch=life?.dispatch;
  if(!life?.spawnVehicle||!dispatch?.laneFor||!start||!end)return;
  const from=dispatch.laneFor(start.x,start.z,75),to=dispatch.laneFor(end.x,end.z,75);
  if(!from||!to)return;
  const {lane,s}=from;
  if(lane.vehicles.some(v=>Math.abs(v.s-s)<12))return;
  const pos=lane.sample(s,{});
  if(life.vehicleAt?.(pos.x,pos.z,4))return;
  const v=life.spawnVehicle(p.type,{model:p.type==='car'?'estate':'van',laneId:lane.id,s,speed:0});
  if(!v)return;
  v.dest=to.lane.to;
  v.moment=n.name+' is out in the '+motorAssets[p.type].label+' restored by '+p.title+'.';
  const active=outings.get(B)||new Map();
  active.set(v,{count:v.activations,dest:v.dest,moment:v.moment,start:B.U.now()});
  outings.set(B,active);
}

export function tickMotor(B){
  const active=outings.get(B);
  if(!active)return;
  for(const [v,run] of active){
    if(B.U.now()===run.start)continue;
    active.delete(v);
    if(v.activations!==run.count)continue;
    if(v.dest===run.dest)v.dest=null;
    if(v.moment===run.moment)v.moment=null;
  }
  if(!active.size)outings.delete(B);
}

// Select a walker at departure. Reserving somebody before the shift would
// interrupt their plans or leave the car chasing a pedestrian long gone.
function passenger(B,n){
  const {ctx,U}=B;
  let pick;
  for(const m of U.list()){
    if(m.id===n.id||!adult(m)||m.id==='player'||m.talkingToPlayer||m.life?.collapsed||
       m.life?.today?.caring||m.life?.today?.holiday||m.__dog||U.sick(m)||ctx.justice?.isHeld?.(m.id)||
       typeof m.teleport!=='function'||!Number.isFinite(m.goal?.x)||!Number.isFinite(m.goal?.z))continue;
    const [offer]=fares({ctx},m);
    if(!offer||offer.need<.35||U.aff(m.id,n.id)<0)continue;
    if(!pick||offer.need>pick.offer.need)pick={m,offer};
  }
  return pick;
}

function drive(B,p,n,id){
  const {ctx,U}=B,ride=id==='lift'&&passenger(B,n);
  if(ride){
    const {m,offer}=ride, start={x:m.position.x,z:m.position.z},goal=m.goal;
    takeFare({ctx},m,offer,n);
    U.bond(n.id,m.id,1);
    const text=n.name+' gave '+m.name+' a free lift to '+U.placeName(offer.id)+'.';
    U.remember(m.id,text,{about:[n.id],valence:.4,kind:'project'});
    showRun(B,p,n,start,goal);
    return {to:offer.id,text};
  }
  const coast=id==='coast';
  if(Number.isFinite(n.life?.happy))n.life.happy=clamp(n.life.happy+(coast ? .05 : .02));
  if(Number.isFinite(n.needs?.stress))n.needs.stress=clamp(n.needs.stress-(coast ? .1 : .04));
  const to=coast?'pier':'park';
  showRun(B,p,n,n.position,U.placePos(to));
  return {to,text:n.name+(coast?' took the classic car along the seafront and unwound.':
    ' drove the town round. Nobody needed a lift this time.')};
}

export function finishMotor(B,p,n,choice){
  const {U,ctx}=B;
  const selected=motorOptions(B,p,n).find(o=>o.id===choice?.id);
  if(!selected||!p.shares.some(s=>s.id===n.id)||p.lastJob===U.day())
    return failed('That run is no longer available.');
  const from=selected.site||motorAssets[p.type].site;
  if(n.at!==from||!!n.inside===OUTDOOR.has(from)||n.hidden||n.driving||n.onBus||n.carried||n.override||!open(ctx,from))
    return failed('The driver or vehicle is unavailable.');
  let run;
  if(p.type==='car')run=drive(B,p,n,selected.id);
  else {
    const [to,item,label]=rounds.find(r=>routeId(r)===selected.id);
    const skilled=p.ties?.some(t=>t.id===n.id&&t.skill>=2);
    const capacity=motorAssets.van.batch*(p.upgrade?1.5:1)+(skilled?1:0);
    const sale=ctx.econ.localDelivery?.(p.id,to,item,capacity);
    if(!sale)return failed('No room or funds for that order. No payment taken.');
    const text=n.name+' delivered '+sale.qty+' × '+(sale.qty===1?item:label)+' to '+U.placeName(to)+' for '+money(sale.paid)+'.';
    run={to,text,paid:sale.paid};
    showRun(B,p,n,n.position,U.placePos(to));
  }
  p.lastRun={day:U.day(),from,to:run.to,text:run.text};
  return {status:'done',text:run.text,...(run.paid?{paid:run.paid}:{})};
}
