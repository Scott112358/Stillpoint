import { JOBS } from '../npc/jobs.js';
import { CLOSED } from '../npc/schedule.js';
import { ITEMS } from '../player/needs.js';
import { money } from './util.js';
import { shared } from './support-actions.js';

// Same transferable goods as npc/trade. Keys, mementoes and story objects never qualify.
const goods = new Set(('water crisps apple sandwich chocolate pastry banana tea coffee bread protein_bar ' +
  'sausage_roll cake scone pear newspaper strawberries catfood cat_treats').split(' '));
export const portable = id => goods.has(id) && !!ITEMS[id];
export const pounds = p => Number.isFinite(p) && p > 0 && p <= 100 && Math.round(p*100)/100 === p;
const owned = (n,it) => !it.commitment && portable(it.id) && (!it.owner || it.owner === n.id) && !it.revealing && (it.qty ?? 1) === 1;
const failed = text => ({status:'failed',text});
const done = text => ({status:'done',text});

// Initialise through the normal trade system so the player's inventory inspection
// and residents see exactly the same seeded pockets, including after a reload.
export function contents(ctx,n) {
  if (!n.pocket) ctx.trade?.contents?.(n);
  return n.pocket?.filter(it=>owned(n,it)).map(it=>it.id) || [];
}
export function price(ctx,place,item) {
  return portable(item) && Object.hasOwn(ctx.econ?.shops || {},place) && ctx.econ.price?.(place,item);
}
export function open(ctx,place) {
  return !CLOSED.has(place) && !ctx.town?.society?.isClosed?.(place) && !ctx.econ?.ceased?.(place) &&
    ctx.lives?.service?.(place)?.open !== false && ctx.econ?.inHours?.(place) !== false &&
    (!Object.hasOwn(ctx.econ?.shops || {},place) || ctx.econ.isOpen?.(place) === true);
}
const served = (ctx,p) => !ctx.staffing?.isDesk?.(p) || ctx.staffing.present(p).length>0;
// A resident away from a shop knows its price list, not who is at the till
// or how many units remain. A sale is always checked again on arrival.
export function purchases(ctx,places,balance,room) {
  const out = [];
  for (const place of places) {
    const local=room===undefined||room===place;
    if (!ctx.econ?.shops?.[place] || (local ? !open(ctx,place)||!served(ctx,place)||ctx.npcs?.fireClosed?.(place) :
      CLOSED.has(place)||ctx.econ?.inHours?.(place)===false||ctx.econ?.ceased?.(place))) continue;
    let count = 0;
    for (const item of goods) {
      const amount = price(ctx,place,item);
      if (!pounds(amount) || amount > balance || local&&!(ctx.econ.stock(place,item) >= 1)) continue;
      out.push(local?{place,item,amount}:{place,item,amount,stock:'unknown'});
      if (++count === 3) break;
    }
  }
  return out.slice(0,24);
}
export function buy(U,n,{place,item,amount}) {
  const ctx = U.ctx, E = ctx.econ;
  if (!open(ctx,place)) return failed('The shop is shut.');
  if (!served(ctx,place)) return failed('There’s nobody at the till.');
  if (price(ctx,place,item) !== amount) return failed('The price changed.');
  if (U.balance(n.id)<amount || !(E.stock(place,item)>=1)) return failed('No stock or insufficient money.');
  contents(ctx,n);
  if (!Array.isArray(n.pocket) || n.pocket.length >= 24) return failed('No room to carry that.');
  const sale = E.buy?.(n.id,place,item,1);
  if (!sale?.ok) return failed(sale?.reason || 'The shop declined.');
  n.pocket.push({id:item,name:ITEMS[item].name,owner:n.id,qty:1});
  return done('Bought '+ITEMS[item].name+' at '+U.placeName(place)+' for '+money(sale.price)+'.');
}

// The recipient decides independently. Never spend their final £10, buy a
// duplicate, or pay more than their own valuation based on local shop prices.
export function exchange(U,n,peer,{kind,item,amount,min}) {
  const ctx = U.ctx, name = ITEMS[item].name;
  contents(ctx,n);
  const index = n.pocket?.findIndex(it=>it.id===item && owned(n,it));
  if (!(index>=0)) return failed('I no longer have '+name+'.');
  const theirGoods = contents(ctx,peer);
  if (!Array.isArray(peer.pocket) || peer.pocket.length>=24 || theirGoods.includes(item) || U.aff(peer.id,n.id)<0)
    return failed(peer.name+' declined '+name+'.');
  let paid = 0;
  if (kind==='sell') {
    const prices = Object.keys(ctx.econ?.shops || {}).map(p=>price(ctx,p,item)).filter(pounds);
    if (!prices.length) return failed('No local price to compare.');
    const keen = peer.needs?.hunger>.5 && ITEMS[item].food || U.aff(peer.id,n.id)>=20;
    const factor = U.has(peer,'frugal') ? .7 : keen ? 1.1 : .9;
    const bid = Math.min(Math.floor(Math.min(...prices)*100*factor), Math.round(U.balance(peer.id)*100)-1000)/100;
    paid = Math.min(amount,bid);
    if (!(paid>=min)) {
      const line = bid>0 ? 'I’d only pay '+money(bid)+'.' : 'I can’t spare that.';
      U.say(peer.id,line);
      return failed(peer.name+' declined. '+line);
    }
    if (U.pay(peer.id,n.id,paid,'Bought '+name)!==paid) return failed('The payment failed.');
    if (paid<amount) U.say(peer.id,'How about '+money(paid)+'?');
  }
  // The original recipient keeps their history. A later handover moves
  // the item only, never the first owner's personal receipt.
  const [{fromPlayer,receivedAt,receivedFrom,delivery,...it}] = n.pocket.splice(index,1);
  peer.pocket.push({...it,owner:peer.id});
  if(kind==='give')shared(ctx,n,peer,'Shared '+name+'.','gift',true,item);
  U.remember(peer.id,(paid?'I bought ':'I accepted ')+name+' from '+n.name+(paid?' for '+money(paid):'')+'.',
    {kind:'trade',about:[n.id]});
  return done((paid?'Sold ':'Gave ')+name+' to '+peer.name+(paid?' for '+money(paid)+(paid<amount?' after bargaining':''):'')+'.');
}

// Only entry-level posts with real shifts, an accountable owner and a funded payroll.
const jobs = ['barista','barstaff','bakeshop','outfitassist','fashassist','gymdesk','shopassist'];
export function employment(U,n) {
  const E = U.ctx.econ, out = [];
  if (!E?.hiring || !E.payRate || !U.ctx.lives?.changeTrade) return out;
  const all = U.list().filter(a=>a.age>=18 && !a.life?.dead);
  const applying = n.jobKey==='jobless';
  const candidates = applying ? [n] : all.filter(a=>a.jobKey==='jobless');
  if (!candidates.length) return out;
  for (const job of jobs) {
    const {place,ages,shift} = JOBS[job];
    if (!E.hiring(place) || all.filter(a=>a.jobKey===job).length>=4) continue;
    const rate = E.payRate(job);
    if (!(rate>0) || !(U.balance(place)>=rate*(shift[1]-shift[0])*3)) continue;
    const holder = E.business?.(place)?.owner;
    const owners = all.filter(a=>holder ? a.name===holder : place==='cornershop' && a.jobKey==='shopkeeper');
    if (owners.length!==1 || (!applying && owners[0]!==n)) continue;
    for (const a of candidates) {
      if (a===owners[0] || a.age<ages[0] || a.age>ages[1] || a.life?.shift ||
          a.life?.health<=.55 || E.training?.(a.id) || E.ownedBy?.(a.id)) continue;
      out.push({kind:applying?'apply':'hire',place,person:applying?owners[0].id:a.id,job,rate});
    }
  }
  return out;
}
export function employ(U,n,peer,s) {
  const worker = s.kind==='apply'?n:peer, boss = worker===n?peer:n;
  if (U.aff(peer.id,n.id)<0 || (worker===peer && U.has(worker,'frugal') && s.rate<11.5))
    return failed(peer.name+' declined the job terms.');
  const job = JOBS[s.job];
  // Either side can turn down terms. A busy workplace can decline an
  // unsolicited application even when there is enough money for a shift.
  if (boss===peer && U.list().filter(a=>a.jobKey===s.job && !a.life?.dead).length>=2 &&
      U.aff(boss.id,worker.id)<15 && !(U.ctx.lives.service?.(s.place)?.quality<1))
    return failed(boss.name+' already has enough cover.');
  U.ctx.lives.changeTrade(worker,s.job);
  if (worker.jobKey!==s.job) return failed('The change of job fell through.');
  const text = worker.name+' agreed to work as '+job.label+' for '+money(s.rate)+' an hour with '+boss.name+'.';
  U.remember(peer.id,text,{kind:'work',about:[n.id],priority:'high'});
  return done(text);
}
