import { goods, recipes, condition, transfer, put, canPut, canTransfer } from './production.js';
import { deliveryDue } from './consignments.js';
import { jobAt } from './recipes.js';
import { money } from '../town/util.js';

export const cost=(item,qty,factor=1)=>Math.round(goods[item].price*100*qty*factor)/100;
export const label=item=>goods[item]?.label||item;
const keyOf=(site,item)=>site+'/'+item;
const stockist=(R,site,item)=>R.stock(site,item)>0;

// Only request working stock. A newly opened shop never orders a lifetime
// supply of a durable input and a worn machine can only request one tool.
export function needs(R){
  for(const {id,type} of R.sites()){
    const demand=R.s.demand[id]={};
    if(type==='forestry'){
      const lot=R.ctx.town.land.get(id);
      if(lot.resting&&!Object.values(lot.cuts).some(c=>c.planted==null))continue;
    }
    for(const recipe of Object.values(recipes)){
      if(recipe.type!==type)continue;
      for(const [item,n] of Object.entries(recipe.inputs)){
        if(item==='seed'&&R.phase(id)!==0)continue;
        // Land the chippy’s catch for the morning run. A second order
        // after lunch would spoil overnight before the next order.
        if(item==='fish'&&R.U.hour()>=11&&R.U.hour()<21)continue;
        if(item==='beeswax'||(item!=='seed'&&R.produces(id,item)))continue;
        demand[item]=Math.max(demand[item]||0,n*(item==='seed'||type==='farmshop'||type==='chippy'?1:2));
      }
    }
    if(condition(R,id)<=25)Object.assign(demand,jobAt(type,'repair').inputs);
    if(R.ctx?.raids?.needsBoard(id))demand.planks=Math.max(demand.planks||0,1);
  }
  if(R.s.demand.farmshop){
    // Keep staples on the counter. Rotate the short-lived lines as
    // cash tightens, avoiding a permanent order for every ingredient.
    const day=R.U.day(),d=R.s.demand.farmshop;
    Object.assign(d,{apple:2,pear:2,honey:2,eggs:2});
    if(day%2)d.bread=1;else d.strawberries=1;
    if(R.balance('farmshop')<80){
      if(!R.s.missed.butter&&!R.s.missed.cheese&&!Object.entries(R.s.demand).some(([site,m])=>
        (m.cheese&&R.stock(site,'cheese')<m.cheese)||(m.butter&&R.stock(site,'butter')<m.butter)))delete d.milk;
      if(R.stock('farmshop','jam')||day%3)delete d.fruit;
      if(day%2){delete d.veg;delete d.potato;}
    }
  }
}

// The buyer's normal choice is a spot purchase. A signed agreement gives
// first refusal at its negotiated price while a local-only buyer waits.
function dispatch(R,site,item,need,now){
  const s=R.s,k=keyOf(site,item),day=R.U.day();
  if(s.loads.some(x=>x.to===site&&x.item===item))return;
  const contract=s.contracts.find(c=>c.to===site&&c.item===item&&c.agreed&&c.until>=day);
  const policy=s.policy[site]?.until>=day?s.policy[site].mode:'near';
  const offers=R.sites().filter(a=>a.id!==site&&stockist(R,a.id,item)&&
    (item==='scrap'||item==='wastepaper'||R.produces(a.id,item)));
  // Give managed timber and milled boards a local outlet. A signed
  // agreement still wins over an ordinary spot order.
  const score=a=>Number(contract?.from===a.id)*1000+Math.min(20,R.stock(a.id,item))+(s.trust[a.id]||0)+
    (a.type==='forestry'||a.type==='sawmill'?40:0);
  offers.sort((a,b)=>score(b)-score(a));
  const seller=offers[0]?.id;
  const since=s.since[k]??=now;
  const waiting=now-since;
  if(!seller&&waiting>=4*3600&&s.failed[k]!==day){
    s.failed[k]=day;
    s.missed[item]=(s.missed[item]||0)+1;
    if(contract){
      R.trust(contract.from,-1);
      R.note(R.name(contract.from)+' missed an order for '+label(item)+' at '+R.name(site)+'.',site);
    }
  }
  if(!seller&&site==='farmshop'&&item!=='tools')return;
  if(!seller&&R.type?.(site)==='sawmill'&&item==='timber'&&R.sites().some(a=>a.type==='forestry'))return;
  if(!seller&&(policy==='local'||waiting<3600*(contract?12:policy==='fast'?1:6)))return;
  const from=seller||'outside',deal=contract?.from===from;
  const qty=Math.min(need,seller?R.stock(from,item):need);
  const price=cost(item,qty,deal?contract.factor:seller?1:1.25);
  if(!qty||R.balance(site)<price||s.loads.length>=80)return;
  const index=++s.seq;
  const bin='cart'+index;
  if(seller&&!transfer(R,from,bin,item,qty))return;
  // Title and payment pass together on receipt. Imported loads have no
  // physical presence or resale value in the terrarium before clearance.
  s.loads.push({id:index,from,to:site,item,qty,price,bin,dispatched:now,due:seller&&s.transport?deliveryDue(R,from,site):now+(seller?3600:14400),deal,
    road:!!(seller&&R.s.transport)});
  delete s.since[k];
}

// The stock is reserved in a sealed bin. The supplier retains title until handover.
export function bookShelf(R,from,o,qty,rescue){
  const s=R.s,now=R.U.now(),id=++s.seq,bin='cart'+id;
  if(s.loads.length>=80||!transfer(R,from,bin,o.item,qty))return false;
  s.loads.push({id,from,to:o.shop,item:o.item,qty,bin,price:Math.round(o.unit*qty*100)/100,
    dispatched:now,due:deliveryDue(R,from,o.shop),road:true,shelf:true,unit:o.unit,rescue:!!rescue});
  return true;
}

function receive(R,x,now){
  const {from,to,item,qty,price,bin}=x,s=R.s;
  if(x.done)return true;
  if(x.road){
    if(!x.arrived&&!x.failed&&!x.van&&(now-x.dispatched>=86400||!R.stock(bin,item)))x.failed=true;
    if(!x.arrived&&!x.failed)return false;
    if(x.shelf&&!x.failed&&R.stock(bin,item)===qty){
      const sale=R.ctx.econ.receiveOrder(to,item,qty,x.unit,R.account(from));
      if(sale){
        R.take(bin,item,sale.qty);
        s.totals.shelf+=sale.qty;
        if(x.rescue)s.totals.rescued=(s.totals.rescued||0)+sale.qty;
        x.sold=sale.qty;x.price=sale.paid;
        R.note(R.name(to)+' received '+sale.qty+' × '+label(item)+' by van from '+R.name(from)+' for '+money(sale.paid)+'.',from,null,'local',to);
      }
      if(!R.stock(bin,item))return true;
      x.failed=true;
    }
  }else if(now<x.due)return false;
  const imported=from==='outside';
  if(imported&&R.U.weather()==='storm'&&now<x.due+86400)return false;
  const enough=R.balance(to)>=price&&(imported?canPut(R,to,item,qty):canTransfer(R,bin,to,item,qty));
  const available=imported||R.stock(bin,item)===qty;
  if(x.failed||x.shelf||!enough||!available||!s.demand[to]?.[item]){
    x.failed=true;
    if(!imported&&R.stock(bin,item)>0&&!transfer(R,bin,from,item,R.stock(bin,item)))return false;
    if(x.sold)return true;
    if(!imported)R.trust(from,-1);
    if(x.road)s.missed[item]=(s.missed[item]||0)+1;
    R.note(label(item)+' delivery to '+R.name(to)+' fell through. No payment taken.',to);
    return true;
  }
  if(!R.pay(to,from,price,imported?'depot import':'local materials'))return false;
  const delivered=imported?put(R,to,item,qty,'Goods depot'):transfer(R,bin,to,item,qty);
  if(!delivered){
    R.pay(from,to,price,'delivery reversed');
    return false;
  }
  x.sold=qty;
  if(!imported)R.trust(from,1);
  s.totals[imported?'imports':'local']++;
  if(x.deal)s.totals.contracted++;
  R.note(R.name(to)+' paid '+money(price)+' for '+qty+' × '+label(item)+' from '+
    (imported?'the goods depot':R.name(from))+(x.deal?' under contract.':'.'),to,null,'local',from);
  return true;
}

export function drop(R,x){
  if(!x.road||x.done||x.failed||x.arrived)return false;
  x.arrived=true;
  x.done=receive(R,x,R.U.now());
  if(!x.done)x.failed=true;
  return !!x.sold;
}

export function orders(R){
  const s=R.s,now=R.U.now();
  s.loads=s.loads.filter(x=>{
    if(!receive(R,x,now))return true;
    delete s.production.batches[x.bin];
    return false;
  });
  if(s.lastOrder===Math.floor(now/3600))return;
  s.lastOrder=Math.floor(now/3600);
  needs(R);
  const requests=Object.entries(s.demand);
  // Offer today's cut to the mill before construction draws raw logs.
  if(R.type)requests.sort(([a],[b])=>Number(R.type(b)==='sawmill')-Number(R.type(a)==='sawmill'));
  for(const [site,demand] of requests){
    for(const [item,target] of Object.entries(demand)){
      const need=target-R.stock(site,item);
      if(need>0)dispatch(R,site,item,need,now);
      else delete s.since[keyOf(site,item)];
    }
  }
}

export function choices(R,n){
  const day=R.U.day(),s=R.s,list=[];
  for(const c of s.contracts){
    if(c.agreed||c.reply!==n.id||c.until<day)continue;
    const who=R.lead(c.from)===n.id?c.to:c.from;
    const desc=label(c.item)+' with '+R.name(who)+' at '+money(cost(c.item,1,c.factor))+' each';
    const close=R.U.aff(n.id,R.lead(who))>10||s.trust[who]>0;
    list.push({id:'accept/'+c.id,label:'Agree five days of '+desc,score:close?9:4});
    if(!c.counter)list.push({id:'counter/'+c.id,label:'Counter at '+money(cost(c.item,1,1.08))+' for '+label(c.item),score:close?3:5});
    list.push({id:'reject/'+c.id,label:'Refuse '+desc,score:close?1:2.5});
  }
  for(const {id,lead} of R.sites()){
    if(lead!==n.id)continue;
    if(!(s.policy[id]?.until>=day)&&Object.keys(s.demand[id]||{}).length){
      const green=R.U.has(n,['kind','generous','frugal'])||/local|green|environment/.test(n.persona?.want||'');
      list.push({id:'local/'+id,label:'Buy only local inputs for two days at '+R.name(id),score:green?3:1});
      list.push({id:'fast/'+id,label:'Allow earlier imports at a 25% premium for two days at '+R.name(id),score:R.balance(id)>60?2:1});
    }
    if(s.contracts.some(c=>c.to===id))continue;
    for(const item of Object.keys(s.demand[id]||{})){
      for(const a of R.sites()){
        if(a.id===id||!a.lead||a.lead===lead||!R.produces(a.id,item))continue;
        const score=3+(R.U.aff(lead,a.lead)>15?2:0)+(s.missed[item]?1:0)+(s.trust[a.id]||0)*.2;
        list.push({id:['offer',id,a.id,item].join('/'),label:'Offer '+R.name(a.id)+' '+money(cost(item,1,.95))+
          ' per '+label(item)+' for five days at '+R.name(id),score});
      }
    }
  }
  return list;
}

export function agree(R,n,id,source){
  const s=R.s,day=R.U.day(),[kind,to,from,item]=id.split('/');
  const c=s.contracts.find(c=>c.id===Number(to));
  let text,site;
  if(kind==='local'||kind==='fast'){
    s.policy[to]={mode:kind,until:day+1};
    site=to;text=n.name+' chose '+(kind==='local'?'local suppliers only':'express imports if needed')+' for '+R.name(to)+'.';
  }else if(kind==='offer'){
    s.contracts.push({id:++s.seq,from,to,item,reply:R.lead(from),until:day+3,factor:.95});
    site=to;text=n.name+' asked '+R.name(from)+' for a five-day '+label(item)+' agreement.';
  }else if(c&&c.reply===n.id&&!c.agreed){
    site=c.to;
    if(kind==='accept'){
      c.agreed=true;c.until=day+4;
      text=n.name+' accepted five days of '+label(c.item)+' from '+R.name(c.from)+' to '+R.name(c.to)+'.';
    }else if(kind==='counter'&&!c.counter){
      c.id=++s.seq;c.counter=true;c.factor=1.08;c.reply=R.lead(c.to);c.until=day+3;
      text=n.name+' countered at '+money(cost(c.item,1,c.factor))+' per '+label(c.item)+'.';
    }else if(kind==='reject'){
      s.contracts.splice(s.contracts.indexOf(c),1);text=n.name+' declined the '+label(c.item)+' agreement.';
    }
  }
  if(text){
    R.note(text,site,n.id,source,from||c?.from);
    const peer=R.lead(site)===n.id?R.lead(from||c?.from):R.lead(site);
    if(peer)R.U.remember(peer,text,{kind:'project',about:[n.id]});
  }
  return text;
}
