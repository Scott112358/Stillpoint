import { ITEMS } from '../player/needs.js';
import { available, drinks } from './handover.js';
import { namedGoods, pricing, quantity } from './order-words.js';

const meals = new Set(['cafe','pub','bakery','chippy']);
const money = n => '£' + n.toFixed(2);
export const counter = (ctx,place) => meals.has(place) || !!ctx.econ?.shops?.[place]?.player;
export const onDuty = (ctx,n,place) => available(n) && !n.override && n.inside && n.at===place &&
  ctx.econ?.staffAt?.(place)?.some(s=>s===n||s===n.id);
export function counterItem(ctx,place,id) {
  if(meals.has(place))return ITEMS[id]?.food ? ITEMS[id] : null;
  return ctx.econ.shopItems?.(place)?.find(row=>row.id===id&&!row.def?.wear)?.def;
}

// Questions about stock and prices use the same catalogue as the till.
// They never reserve an item, create a ticket or touch either wallet.
export function menuReply(ctx,n,text){
  const place=n.at,E=ctx.econ;
  if(!counter(ctx,place)||!onDuty(ctx,n,place))return;
  const menu=/\b(?:menu|what (?:hot |cold )?drinks|which (?:hot |cold )?drinks|what (?:do you|can i) (?:serve|order|buy|sell))\b/i.test(text);
  const price=pricing.test(text),stock=/\b(?:do you (?:serve|sell|have|stock)|have you got|in stock|how many)\b/i.test(text);
  if(!menu&&!price&&!stock)return;
  const {matches}=namedGoods(text);
  if(!menu&&!matches.length&&!/\b(?:do you (?:serve|sell|stock)|how much (?:is|are|for)|price of)\b/i.test(text))return;
  const say=say=>({say,settled:true});
  if(!E.isOpen(place)||ctx.npcs.fireClosed?.(place))return say('Sorry, we’re closed.');
  if(!menu&&matches.length===1){
    const id=matches[0],item=counterItem(ctx,place,id),unit=E.price(place,id);
    if(!item||!(unit>0))return say('Sorry, we don’t sell that here.');
    const left=E.stock(place,id);
    if(!left)return say('Sorry, '+item.name.toLowerCase()+' is sold out.');
    const offer=/[£$€%]|\b(?:\d+p|pence|pounds?|discounts?|deals?|cheaper|refund)\b/i.test(text);
    const q=offer||!price?1:quantity(text);
    const total=q>1&&q<=12?' '+q+' would be '+money(q*unit)+'.':'';
    return say(item.name+' · '+money(unit)+' each.'+total+(stock||left<q?' We’ve got '+left+' left.':'')+
      (offer?' That’s the till price. Nothing charged.':''));
  }
  if(!menu&&!matches.length)return say('Try the till for the full list of what we sell.');
  const hot=/\bhot drinks\b/i.test(text),cold=/\bcold drinks\b/i.test(text);
  const ids=matches.length?matches:meals.has(place)?Object.keys(ITEMS):E.shopItems(place).map(x=>x.id);
  const rows=ids.filter(id=>{
    if(!counterItem(ctx,place,id)||!(E.price(place,id)>0)||!E.stock(place,id))return false;
    if(!/\bdrinks\b/i.test(text))return true;
    const warm=['tea','coffee'].includes(id);
    return drinks.has(id)&&(!hot||warm)&&(!cold||!warm);
  }).map(id=>id.replaceAll('_',' ')+' '+money(E.price(place,id)));
  return say(rows.length?'We’ve got '+rows.slice(0,8).join(', ')+(rows.length>8?'. More at the till.':'.'):
    'Sorry, we’ve nothing like that on at the moment.');
}
