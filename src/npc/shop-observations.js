// Only public availability at a real transaction. Never pass on a basket,
// customer identity, balance, quantity or a shop's hidden stock count.
import { available } from './handover.js';

export function watchCounters(ctx){
  function notice(e,sold){
    const {placeId:place,item}=e, k=ctx.minds?.knowledge;
    // A normal shop menu holds the clock, but the till is still staffed.
    if(!k||!ctx.econ?.shops?.[place]||!item||e.sim||e.paused||ctx.time.paused)return;
    const present=n=>available(n)&&n.inside&&n.at===place&&!n.life?.hospital&&n.animMode!=='sleep';
    const customer=ctx.npcs.get?.(e.npc||e.buyer);
    const staff=(ctx.econ.atCounter?.(place)||[]).filter(present);
    const observers=new Set(staff);
    if(present(customer))observers.add(customer);
    if(!observers.size)return;
    const when=ctx.time.clockString(), label=ctx.econ.shops[place].title||ctx.layout.place(place).name;
    const goods=(ctx.econ.goods?.[item]?.name||item.replaceAll('_',' ')).toLowerCase();
    const version=sold?'available':'soldout';
    // A sale and a later shortage can both be true. Time belongs to the event.
    const minute=Math.floor(ctx.time.worldSeconds/60);
    const event=['till',place,item,minute,version].join(':');
    const text=label+(sold?' had ':' had run out of ')+goods+' at '+when+'.';
    for(const n of observers){
      const role=n===customer?'customer':'counter';
      // Only a single server at an actual player purchase can address the
      // buyer personally. NPC purchases can come out of a household account.
      const buyer=sold&&staff.length===1&&e.buyer==='player'?'player':undefined;
      // A busy till isn't a stock ledger in someone's head. Keep a sample
      // per shift, and keep player encounters and shortages distinct.
      if(!buyer){
        const recent=k.list(n.id,{topic:'shop'}).filter(a=>a.mode==='seen'&&a.place===place&&
          a.role===role&&a.version===version&&!a.buyer);
        const gap=sold&&role==='counter'?7200:1800;
        if(recent.some(a=>ctx.time.worldSeconds-a.t<gap))continue;
      }
      k.record(n.id,{event,version,topic:'shop',kind:'stock',mode:'seen',place,role,buyer,
        confidence:.95,text,about:[],valence:sold?.05:-.15});
    }
  }
  ctx.bus.on('econ:sale',e=>notice(e,true));
  ctx.bus.on('econ:soldOut',e=>notice(e,false));
}

export function tillReply(ctx,a,to){
  if(a.mode!=='seen'||a.kind!=='stock'||!a.role)return;
  const shop=ctx.econ?.shops?.[a.place]?.title;
  if(!shop||!a.text.startsWith(shop+' had '))return;
  if(a.role==='customer')return 'I went in myself. '+a.text;
  const line='We'+a.text.slice(shop.length);
  if(a.buyer===to)return 'I served you myself. '+line;
  return 'I was on the till at '+shop+'. '+line;
}
