import { adult } from './circles.js';
import { hash, money } from './util.js';
import { SHOPS } from '../econ/catalog.js';

// Buyers are shop accounts. A project only counts a sale once the buyer
// has taken stock, and a second outlet can be chosen if one has filled up.
export const workshops={
  oven:{mode:'workshop',label:'village bread oven',site:'bakery',price:95,
    topics:/bak|bread|scone|cook|pastr|cake|food/i,trades:['baker','bakeshop','cafeowner'],
    tasks:['Repoint the firebricks','Replace the door seal','Check the bake'],
    activity:'bake for a local shop',batch:8,
    orders:[['bakery','bread'],['cornershop','bread'],['bakery','scone'],['cafe','cake']],
    lessons:['feeding a starter','kneading dough','scoring loaves']},
  binding:{mode:'workshop',label:'bookbinding bench',site:'library',price:68,
    topics:/book|print|read|library|history|stories|writing|poet|novel/i,trades:['teacher','librarian','newsagent'],
    tasks:['Refit the sewing frame','True the spine press'],
    activity:'bind a short print run',batch:3,orders:[['newsagent','paperback'],['newsagent','magazine']],
    lessons:['folding sections','sewing a spine','marbling endpapers']},
  mending:{mode:'workshop',label:'umbrella repair bench',site:'market',price:44,
    topics:/rain|repair|umbrella|mend|sew|storm|weather|recycl|reuse|tinker/i,trades:['builder','outfitter','trader'],
    tasks:['Sort spare ribs and ferrules','Fit the canopy jig'],
    activity:'repair umbrellas for resale',batch:3,orders:[['market','umbrella'],['supermarket','umbrella'],['cornershop','umbrella']],
    lessons:['fitting a ferrule','stitching a canopy','replacing a spoke']},
  kitchen:{mode:'workshop',label:'travelling pie kitchen',site:'pub',price:125,
    topics:/pie\b|market|pub\b|lunch|food|cook|recipe|cater|eat|café/i,trades:['baker','barstaff','landlord'],
    tasks:['Replace the hotplate','Fit the cold box','Test the warmer'],
    activity:'prepare a lunch order',batch:5,orders:[['pub','pie'],['cafe','sandwich'],['cornershop','sandwich'],['pub','ploughmans']],
    lessons:['crimping a pie','planning a menu','pricing portions']},
  knitting:{mode:'workshop',label:'sock knitting machine',site:'townhall',price:56,
    topics:/knit|craft|wool|clothing|winter|sock|fashion|sew/i,trades:['outfitter','fashassist','trader'],
    tasks:['Clean the needle bed','Replace the yarn feeder'],
    activity:'knit for the clothes stall',batch:4,orders:[['market','socks'],['market','scarf']],
    lessons:['casting on','turning a heel','grafting a toe']},
  radio:{mode:'radio',volunteer:true,label:'community radio desk',site:'library',price:110,
    topics:/radio|music|journal|neighbour|report|news|communic|gossip|broadcast|interview|writing/i,
    trades:['librarian','teacher','newsagent'],tasks:['Rewire the mixing desk','Soundproof the booth','Test the microphones'],
    activity:'broadcast a village appeal',lessons:['recording an interview','editing a clip','reading a bulletin']}
};

export function orders(B,p){
  const E=B.ctx.econ;
  return workshops[p.type].orders.flatMap(([buyer,item])=>{
    const capacity=SHOPS[buyer].items.find(row=>row[0]===item)[2];
    const stock=E?.stock?.(buyer,item);
    if(E?.ceased?.(buyer)||stock>=capacity||B.U.balance(buyer)<=50)return [];
    return [{id:buyer+'/'+item,label:'Supply '+item+' to '+B.U.placeName(buyer),buyer,item,
      demand:stock==null?0:Math.max(0,1-stock/capacity)}];
  }).sort((a,b)=>b.demand-a.demand);
}

// A broadcast may help a different group raise money or find a craftsperson.
// Only listeners receive a memory. The decision to help is still theirs.
export function bulletins(B,p){
  return B.rows.filter(q=>q!==p&&['raising','repair','service'].includes(q.stage)&&
    !(q.stage==='raising'&&q.until<B.U.day())&&!(q.air?.day>=B.U.day()-1))
    .map(q=>({id:q.id,label:(q.stage==='raising'?'Seek backers for ':'Find a repairer for ')+q.title}));
}
export function broadcast(B,p,n,choice,source){
  const q=B.find(choice.id),U=B.U,day=U.day();
  if(!bulletins(B,p).some(x=>x.id===choice.id))return {status:'failed',text:'That appeal is over.'};
  const text=n.name+' broadcast an appeal for '+q.title+(q.stage==='raising'?
    ' with '+money(U.balance(q.id))+' raised.':' to find someone to work on it.');
  const listeners=U.list().filter(a=>adult(a)&&a!==n&&!a.driving&&!a.onBus&&
    !q.shares.some(s=>s.id===a.id)&&!U.busy(a,U.hour(),U.hour()+.01)&&!U.asleep(a))
    .sort((a,b)=>hash([a.id,day,p.id])-hash([b.id,day,p.id])).slice(0,8);
  q.air={day,by:n.id,ids:listeners.map(a=>a.id)};
  for(const a of listeners)U.remember(a.id,text,{kind:'project',priority:'low',about:[n.id,q.lead],key:p.id+'/'+q.id+'/'+day});
  const line=text+' '+listeners.length+' listening.';
  B.note(q,line,source,n.id);
  return {status:'done',text:line};
}
