import { ITEMS } from '../player/needs.js';
import { makePocket } from './pockets.js';
import { discussingGoods, namedGoods, quantity } from './order-words.js';
import { closeEnough } from './handover.js';
import { receipt } from './receipts.js';
import { shared } from '../town/support-actions.js';
import { watchCounters } from './shop-observations.js';

// Only catalogue goods are for sale. Personal keepsakes and quest items stay private.
const prices = { water: 1, crisps: .85, apple: .45, sandwich: 2.5, chocolate: 1.2, pastry: 1.5,
  banana: .55, tea: 1.2, coffee: 2, bread: 1.8, protein_bar: 1.5, sausage_roll: 1.6,
  cake: 2, scone: 1, pear: .5, newspaper: 1, strawberries: 2, catfood: 1, cat_treats: 1.2 };
const aliases = { water: 'water|bottled water|bottle of water', newspaper:'newspaper|gazette', catfood:'cat food',
  chocolate:'chocolate|choccy', crisps:'crisps|packet of crisps' };
const money = p => '£' + p.toFixed(2);
const matchItem = text => Object.keys(prices).find(id =>
  new RegExp('\\b('+(aliases[id] || id.replaceAll('_',' '))+')\\b','i').test(text));
const requested = text => !discussingGoods(text)&&!/\b(which shop|let'?s|shall we|fancy|want to|thinking of|are you|and|or|plus|several|dozen|half)\b|^i (?:got|have|had)\b/i.test(text)
  && /\b(give|spare|buy|sell|pass|have|got|lend|need|want|fetch|share|get|please|pls|hand|carrying|swap)\b/i.test(text)
  && quantity(text)===1&&namedGoods(text).matches.length===1
  && matchItem(text);
const free=(n,it)=>!it.revealing&&!it.commitment&&(!it.owner||it.owner===n.id)&&(it.qty??1)===1;
export function init(ctx) {
  watchCounters(ctx);
  const offers = new Map();
  const initial = new Map(ctx.npcs.list.filter(n=>n.pocket).map(n=>[n.id,n.pocket.map(it=>({...it}))]));
  const pocket = n => n.pocket ??= makePocket(ctx.rng.fork(n.rngSeed % 100000 | 0), n);
  const has = (n,id) => pocket(n).some(it=>it.id===id&&free(n,it));
  function contents(n) {
    const counts = new Map();
    for (const it of pocket(n)) if (prices[it.id]&&free(n,it))
      counts.set(it.id,(counts.get(it.id)||0)+1);
    return [...counts].map(([id,qty])=>({id,name:ITEMS[id].name,qty}));
  }
  function take(n,id) {
    const a = pocket(n), i = a.findIndex(it=>it.id===id&&free(n,it));
    if (!prices[id] || i<0 || !ctx.player.inventory.add(id,1)) return false;
    a.splice(i,1);
    return true;
  }
  function give(n,id) {
    const it=ctx.player.inventory.get(id);
    if (!it || !ctx.player.inventory.remove(id,1)) return false;
    pocket(n).push({...it,qty:1,owner:n.id});
    return true;
  }
  function recentHarm(n) {
    return ctx.minds?.recall?.(n.id,{about:'player',kind:'crime',n:4})?.some(m=>
      m.source==='self' && !m.heardFrom?.length && ctx.time.day-(m.lastDay??m.day)<3);
  }
  const closed = n => n.workFire && ctx.npcs?.fireClosed?.(n.workFire.place);
  function prompt(n,text) {
    if (closed(n)) return 'Your workplace is closed after a fire. Do not offer goods or sales.';
    const id=requested(text);
    const list=contents(n).map(it=>it.qty+' × '+it.name).join(', ') || 'no shareable goods';
    const health=ctx.wellbeing?.status(n), visitor=ctx.wellbeing?.status(ctx.player);
    const wary=recentHarm(n);
    return `You carry ${list}. ${wary?'The stranger recently harmed you. You will not trade with them.':''} ${health?.condition||''} ${visitor?.smelly?'Your visitor smells strongly of stale sweat. You notice it.':''}
${id && has(n,id) && !wary && n.relationshipWithPlayer>=-10 ? `They ask about ${ITEMS[id].name}. Choose based on your own needs and relationship. If giving it set action "give_item:${id}", if offering a sale set "sell_item:${id}" at exactly ${money(prices[id])}, or say why you decline with action "decline_item". Never take payment yet.` :
'Do not promise or hand over anything. If asked for an unavailable item, say you have none to spare.'}`;
  }
  function transfer(n,id,price,entry) {
    if (!has(n,id) || n.despawned || n.life?.dead) return 'Sorry, I haven’t got that on me now.';
    if (ctx.time.paused||ctx.player?.driving||ctx.player?.riding||ctx.player?.state==='down'||
      (n.position||ctx.player?.position)&&!closeEnough(ctx,n))return 'Come closer, please. Nothing handed over or charged.';
    if (recentHarm(n)||n.relationshipWithPlayer < -10)return 'I’d rather keep it, thanks.';
    if (price && ctx.econ?.pay('player',n.id,price,'Bought '+ITEMS[id].name)!==price)
      return 'Looks like you’re a bit short. Let’s leave it for now.';
    if (!take(n,id)) {
      if (price) ctx.econ.pay(n.id,'player',price,'Refund');
      return 'Hang on, I can’t find it.';
    }
    const item=ITEMS[id], note=(price?'Sold the stranger ':'Gave the stranger ')+item.name.toLowerCase()+(price?' for '+money(price):'')+'.';
    ctx.ui?.toast?.(item.name+' · '+(price?money(price):'Gift from '+n.first),{icon:item.icon});
    if(price)Object.assign(entry,{kind:'sale',at:ctx.time.worldSeconds,
      line:'I sold you the '+item.name.toLowerCase()+'. You paid '+money(price)+'.'});
    else receipt(ctx,n,'gift',id,'I gave you the '+item.name.toLowerCase()+' as a gift. Nothing to pay.');
    ctx.npcs.remember?.(n.id,note,{about:'player',kind:'trade',valence:.4});
    if(!price)shared(ctx,n,'player','Shared '+item.name+'.','gift',true,id);
    ctx.bus.emit(price?'npc:sold':'npc:gave',{npc:n,item,price});
    return null;
  }
  function close(n) {
    const offer=offers.get(n.id);
    offers.delete(n.id);
    if(offer)Object.assign(offer.entry,{kind:'expired',line:'I offered you the '+ITEMS[offer.id].name.toLowerCase()+'. No sale or payment.'});
    return offer;
  }
  function answer(n,text) {
    const offer=close(n);
    if (!offer || closed(n)) return;
    const agree=/^(yes|yeah|yep|sure|ok(?:ay)?|deal|go on|i.ll take it|buy|accept)\b[.,! ]*(?:£(\d+(?:\.\d{1,2})?)[.,! ]*)?(?:thanks|please|cheers|ta)?[.! ]*$/i.exec(text.trim());
    if (!agree && !/^(no|nah|decline|nope)\b/i.test(text)) return;
    const say=!agree?'No worries, I’ll hang on to it.':
      agree[2]!=null&&Number(agree[2])!==offer.price?'That wasn’t the price we discussed. Nothing charged.':
      transfer(n,offer.id,offer.price,offer.entry)||'There you go. '+money(offer.price)+' paid. Cheers!';
    n.transcript.push({role:'user',content:text},{role:'assistant',content:JSON.stringify({say})});
    return {say,settled:true};
  }
  function resolve(n,text,out) {
    if(out.settled)return;
    const id=requested(text), [action,arg]=String(out.action||'').split(':');
    const trading=['give_item','sell_item','decline_item'].includes(action);
    if (!id && !trading) return;
    out.action=null; out.remember=null;
    if (closed(n)) {
      out.say = 'Sorry, we’re closed because of the fire. I can’t sell you anything.';
      out.suggestions = [];
    } else if (!id || !has(n,id)) {
      if (!out.ai || trading || !/\b(no|none|haven.t|don.t|not|out of|sorry|can.t)\b/i.test(out.say)) out.say=id?`I haven’t got one on me. ${id==='water'?'Try the corner shop for water.':'Sorry.'}`:'Sorry, I can’t spare that.';
    } else {
      const harmed=recentHarm(n);
      const willing=n.relationshipWithPlayer>=-10 && !n.life?.dead && !harmed;
      const sale=action==='sell_item' || (!out.ai && (n.relationshipWithPlayer<12 || /\bbuy\b/i.test(text)));
      if (!willing || (out.ai && (!trading || action==='decline_item' || arg!==id))) {
        if (!out.ai || action!=='decline_item') out.say=harmed?'After what you did? I think you’d better leave me alone.':'Sorry, I’m keeping that for myself.';
      } else if(sale) {
        const price=prices[id];
        const entry=receipt(ctx,n,'offer',id,'I offered you '+ITEMS[id].name+' for '+money(price)+'. No payment or handover yet.');
        offers.set(n.id,{id,price,entry});
        out.say='I can sell you mine. '+ITEMS[id].name+' · '+money(price)+'?';
        out.suggestions=['Yes please','No thanks'];
      } else {
        out.say=transfer(n,id,0) || (out.ai&&!/£|\bpounds?\b|\bpaid\b|\bsell\b|\bcan’t\b|\bcan't\b/i.test(out.say)?out.say:'Here you go. You can have mine.');
      }
    }
    n.transcript.at(-1).content=JSON.stringify({say:out.say,mood:out.mood});
  }
  // Restock from an actual shop visit. Buying comes out of the resident's account.
  ctx.bus.on('npc:arrived',({npc:n,place})=>{
    if (!place || !n?.life || n.role==='story' || n.life.dead || ctx.time.paused || n.age<16 ||ctx.commitments?.busy(n)||
        n.goalBlock?.place!==place || !['shop','browse','errand'].includes(n.goalBlock.kind) ||
        !ctx.econ?.shops?.[place] || ctx.econ.account(n.id).balance<8) return;
    const id=!ctx.econ.spending&&!has(n,'water')?'water':!contents(n).some(it=>it.id!=='water')?'apple':null;
    if(id && ctx.econ.buy(n.id,place,id,1)?.ok) pocket(n).push({id,name:ITEMS[id].name,owner:n.id,qty:1});
  });
  function consume(n,id){
    const a=pocket(n), i=a.findIndex(it=>it.id===id&&!it.commitment);
    if(i<0)return false;
    a.splice(i,1); return true;
  }
  return {contents,take,give,consume,prompt,answer,resolve,close,
    serialize:()=>Object.fromEntries(ctx.npcs.list.filter(n=>n.pocket).map(n=>[n.id,n.pocket.map(({use,...it})=>it)])),
    load(data) {
      offers.clear();
      for(const n of ctx.npcs.list) n.pocket=(data?.[n.id]??initial.get(n.id))?.map(it=>({...it,...ITEMS[it.id],qty:1}))??null;
    }};
}
