import { ITEMS } from '../player/needs.js';
import { shareable, closeEnough, available, range } from '../npc/handover.js';
import { open } from './agency-commerce.js';
import { money } from './util.js';

// Only everyday, stackable items. Services, personal property and alcohol
// can't travel through a shopping request or a peer's offer of food.
const portable=id=>typeof id==='string'&&id!=='pint'&&(shareable(id)||id==='milk'||id==='water')&&
  Object.hasOwn(ITEMS,id)&&ITEMS[id].stack!==false;
export const count=items=>items.reduce((a,b)=>a+b.qty,0);
export const list=items=>items.map(x=>x.qty+' × '+ITEMS[x.id].name).join(', ');
export const complete=r=>r.items.every(x=>x.qty===x.collected);
export const stock=(ctx,n)=>{
  if(!n.pocket)ctx.trade?.contents?.(n);
  return n.pocket;
};

export function basket(items){
  if(!Array.isArray(items)||!items.length||items.length>24)return;
  const rows=[];
  for(const item of items){
    if(!item||!portable(item.id)||!Number.isInteger(item.qty)||item.qty<1||item.qty>24)return;
    const row=rows.find(x=>x.id===item.id);
    if(row)row.qty+=item.qty;
    else rows.push({id:item.id,qty:item.qty,collected:0,delivered:0});
  }
  if(count(rows)<=24)return rows;
}

export function market(ctx){
  const rows=[],E=ctx.econ;
  for(const [place,shop] of Object.entries(E?.shops||{})){
    const lines=shop.items?.filter(([id])=>portable(id));
    if(!lines?.length)continue;
    const trading=open(ctx,place)&&!ctx.npcs?.fireClosed?.(place);
    const staffed=!ctx.staffing?.isDesk?.(place)||ctx.staffing.present(place).length>0;
    for(const [id] of lines){
      const price=E.price(place,id);
      if(!Number.isFinite(price)||price<=0)continue;
      rows.push({place,id,name:ITEMS[id].name,title:shop.title||place,price,
        stock:E.stock(place,id),open:trading&&staffed,staffed,trading});
    }
  }
  return rows;
}

export function selectGoods(n,r,prior){
  const chosen=[];
  for(const line of r.items){
    const units=n.pocket.filter(it=>it.id===line.id&&!it.revealing&&(!it.owner||it.owner===n.id)&&
      (it.qty??1)===1&&(!it.commitment||it.commitment===prior));
    if(units.length<line.qty)return;
    chosen.push(...units.slice(0,line.qty));
  }
  return chosen;
}
export function intact(n,r){
  const reserved=n.pocket?.filter(it=>it.commitment===r.id&&it.owner===n.id&&(it.qty??1)===1)||[];
  return r.items.every(x=>reserved.filter(it=>it.id===x.id).length===x.collected);
}
export function release(n,r){
  for(const it of n?.pocket||[])if(it.commitment===r.id)delete it.commitment;
}

export function canMeet(ctx,n,peer){
  if(ctx.awareness?.canSee?.(n,peer||ctx.player)===false)return false;
  if(!peer)return !ctx.player?.driving&&!ctx.player?.riding&&ctx.player?.state!=='down'&&closeEnough(ctx,n);
  if(!available(n)||!available(peer)||!!n.inside!==!!peer.inside||n.inside&&n.at!==peer.at||
    range(n.position,peer.position)>2.65||Math.abs((n.position.y||0)-(peer.position.y||0))>1.5)return false;
  const room=p=>ctx.world?.isIndoors?.(p.x,p.z,p.y);
  return room(n.position)===room(peer.position);
}

// All validation is synchronous with the sale. The shop handles stock
// and both sides of the ledger. One receipt backs each collected line.
export function purchase(ctx,n,r,line,offer){
  const {place,price,title}=offer;
  if(!offer.open)return 'The shop is closed or unstaffed.';
  if(offer.stock<line.qty)return 'There isn’t enough stock.';
  if(n.pocket.length+line.qty>24)return 'There’s no room left in my bag.';
  if(ctx.econ.account(n.id).balance<+(line.qty*price).toFixed(2))return 'I can’t afford that now.';
  const sale=ctx.econ.buy(n.id,place,line.id,line.qty);
  if(!sale?.ok)return title+' declined the sale. '+(sale?.reason||'No payment taken.');
  line.collected=line.qty;
  line.paid=sale.price;
  line.shop=place;
  r.spent=+(r.spent+sale.price).toFixed(2);
  for(let i=0;i<line.qty;i++)n.pocket.push({id:line.id,name:ITEMS[line.id].name,qty:1,owner:n.id,commitment:r.id});
  r.receipts.push({at:ctx.time.worldSeconds,place,id:line.id,qty:line.qty,paid:sale.price});
}

export function handOver(ctx,n,peer,r){
  const inv=ctx.player?.inventory;
  if(peer){
    if(!stock(ctx,peer)||peer.pocket.length+count(r.items)>24)return 'There’s no room in their bag.';
  }else if(!inv?.add||r.items.some(x=>inv.get?.(x.id)?.stack===false))return 'There’s no room in your bag.';
  // All eligible player items are stackable. Keep a rollback list for an
  // inventory refusing a line, so retries cannot duplicate earlier lines.
  const sent=[];
  if(!peer)for(const x of r.items){
    if(!inv.add(x.id,x.qty)){
      for(const prev of sent)inv.remove(prev.id,prev.qty);
      return 'Your bag couldn’t take the order.';
    }
    sent.push(x);
  }
  for(let i=n.pocket.length-1;i>=0;i--){
    const it=n.pocket[i];
    if(it.commitment!==r.id)continue;
    n.pocket.splice(i,1);
    if(peer)peer.pocket.push({id:it.id,name:ITEMS[it.id].name,qty:1,owner:peer.id,
      receivedFrom:n.id,receivedAt:ctx.time.worldSeconds,delivery:r.id});
  }
  for(const x of r.items)x.delivered=x.qty;
}

export function quote(ctx,n,r){
  const goods=market(ctx);
  let estimate=0;
  for(const line of r.items){
    const choices=goods.filter(x=>x.id===line.id&&(!r.shop||r.shop===x.place));
    if(!choices.length){
      const title=ctx.econ?.shops?.[r.shop]?.title;
      const alternative=goods.find(x=>x.id===line.id&&x.open&&x.stock>=line.qty);
      return (title?title+' doesn’t sell '+ITEMS[line.id].name.toLowerCase()+'.':
        'I can’t buy '+ITEMS[line.id].name.toLowerCase()+' there.')+
        (title&&alternative?' You could try '+alternative.title+'.':'');
    }
    const cheapest=choices.sort((a,b)=>a.price-b.price)[0];
    line.unit=cheapest.price;
    estimate+=cheapest.price*line.qty;
  }
  r.estimate=+estimate.toFixed(2);
  if(!(ctx.econ.account(n.id)?.balance>=r.estimate))return 'I can’t afford '+money(r.estimate)+' out of my own money.';
  if(n.pocket.length+count(r.items)>24)return 'There isn’t room in my bag for all of that.';
}
