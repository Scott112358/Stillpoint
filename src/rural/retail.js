import { recipes, goods, reason, put, make } from './production.js';
import { bookShelf, cost, label } from './orders.js';
import { money } from '../town/util.js';

// Existing shops keep their accounts, shelf capacities, demand forecasts
// and opening hours. Give local producers a window before a top-up order.
export function reserve(R,shop,item,qty,unit){
  if(!R.s.started||!R.outputs.has(item)||!qty||item==='newspaper')return 0;
  const held=Math.ceil(qty*(item==='fish_chips'||item==='bread'?.5:.35));
  const now=R.U.now(),id=shop+'/'+item;
  R.s.retail[id]={shop,item,qty:held,unit,due:now+4*3600,expires:now+11*3600};
  return held;
}

export function fillShelves(R){
  const s=R.s,now=R.U.now(),E=R.ctx.econ;
  for(const [id,o] of Object.entries(s.retail)){
    const {shop,item,unit}=o;
    if(now>=o.expires||E.ceased?.(shop)){delete s.retail[id];continue;}
    // Offer the farm shop's short-dated stock first. It has already
    // bought these lots. Never pay their original grower a second time.
    const rescue=(s.production.batches.farmshop||[]).filter(b=>b.item===item&&b.expires>now&&b.expires<=now+36*3600)
      .reduce((sum,b)=>sum+b.qty,0);
    const from=rescue?'farmshop':R.sites().filter(a=>R.produces(a.id,item)&&R.stock(a.id,item))
      .sort((a,b)=>R.stock(b.id,item)-R.stock(a.id,item))[0]?.id;
    if(!from&&(now<o.due||R.U.weather()==='storm'))continue;
    const qty=from?Math.min(o.qty,rescue||R.stock(from,item)):o.qty;
    if(from&&from!==shop&&s.transport){
      if(bookShelf(R,from,o,qty,rescue)){
        o.qty-=qty;
        if(!o.qty)delete s.retail[id];
      }
      continue;
    }
    const factor=from?1:1.12;
    const sale=E.receiveOrder(shop,item,qty,unit*factor,from?R.account(from):'outside');
    if(!sale){delete s.retail[id];continue;}
    o.qty-=sale.qty;
    if(!o.qty)delete s.retail[id];
    if(from){
      R.take(from,item,sale.qty);
      s.totals.shelf+=sale.qty;
      if(rescue)s.totals.rescued=(s.totals.rescued||0)+sale.qty;
    }else{
      s.missed[item]=(s.missed[item]||0)+1;
      s.totals.topUps+=sale.qty;
    }
    R.note(R.name(shop)+' received '+sale.qty+' × '+label(item)+' from '+(from===shop?'its own kitchen or workshop':from?R.name(from):'the depot')+
      ' for '+money(sale.paid)+'.',from||'depot',null,'local',shop);
  }
}

const jointSites={press:'library',loom:'townhall',oven:'bakery',binding:'library',mending:'market',
  kitchen:'pub',knitting:'townhall'};

// A joint workshop buys its inputs from the workplace. The shop pays the
// partnership, which immediately reimburses materials out of that receipt.
export function fulfil(R,p,item,qty,unit){
  const site=jointSites[p.type];
  if(p.type==='van'){
    const from=['bakery','pub','cafe'].find(id=>R.stock(id,item)>0);
    if(!from)return null;
    const count=Math.min(qty,R.stock(from,item));
    return {from,count,fee:cost(item,count),collect:()=>R.take(from,item,count)};
  }
  if(!site)return {count:qty,fee:0};
  const id=site==='townhall'?'townhall_'+item:item;
  const recipe=recipes[id];
  if(!recipe||reason(R,site,id))return null;
  const count=Math.min(qty,recipe.outputs[item]||0);
  const fee=Object.entries(recipe.inputs).reduce((a,[k,n])=>a+cost(k,n),0);
  if(!count||fee>=unit*count)return null;
  return {from:site,count,fee:Math.round(fee*100)/100,collect:()=>{
    if(!make(R,site,id,p.slot?.id))return false;
    R.s.totals.made++;
    return R.take(site,item,count);
  }};
}

export function exportBatch(R,site,item,count,actor,source){
  const value=cost(item,count,.85);
  if(R.stock(site,item)<count||!R.pay('outside',site,value,'depot export'))return;
  R.take(site,item,count);
  const text=R.name(site)+' sold '+count+' × '+label(item)+' through the goods depot for '+money(value)+'.';
  R.note(text,site,actor,source,'depot');
  R.s.totals.exports++;
  return text;
}

// With an empty village the counter still has the first paid delivery.
// From then on it has to compete for batches like any other buyer.
export function openingStock(R){
  for(const [item,qty] of [['apple',5],['pear',5],['bread',4],['eggs',4],['honey',3]]){
    if(R.pay('farmshop','outside',cost(item,qty,1.25),'opening produce'))
      put(R,'farmshop',item,qty,'Goods depot');
  }
}

export const farmGoods=['apple','pear','bread','eggs','honey','cheese','jam','strawberries','groceries'];
export const prices=k=>cost(k,1,1.65);
export function shop(R,item,id,source='local'){
  const ctx=R.ctx,n=R.U.npc(id);
  if(!farmGoods.includes(item))return;
  const stock=R.stock('farmshop',item),p=prices(item);
  const near=n?n.at==='farmshop'&&!n.inside&&!n.hidden:R.near('farmshop');
  if(!stock||!near||R.U.hour()<7||R.U.hour()>=19||
    ctx.town?.society?.isClosed?.('farmshop')||!R.pay(id,'farmshop',p,'farm shop'))return;
  R.take('farmshop',item,1);
  if(id==='player')ctx.player.inventory.add(item,1);
  else {
    const hh=ctx.lives?.household?.(id);
    if(item==='groceries'&&hh?.pantry&&typeof hh.pantry.food==='number')hh.pantry.food++;
    else if(n.needs)n.needs.hunger=Math.max(0,(n.needs.hunger||0)-.25);
  }
  const text=(n?.name||'You')+' bought '+label(item).toLowerCase()+' for '+money(p)+' at the farm shop.';
  R.note(text,'farmshop',id,source);
  R.s.totals.counter++;
  return text;
}
