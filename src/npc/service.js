import { ITEMS } from '../player/needs.js';
import { available, closeEnough, give, range, receive, refusal } from './handover.js';
import { request } from './order-words.js';
import { receipt } from './receipts.js';
import { counter as isCounter, counterItem, onDuty } from './counter.js';
export { menuReply } from './counter.js';

// An accepted ticket holds no cash or stock. Only delivery can settle it.
const tickets=new WeakMap();
const counters=new Set(['cafe','pub','bakery','chippy']);
const money=x=>'£'+x.toFixed(2);
const room=ctx=>ctx.world?.playerIndoors??ctx.world?.isIndoors?.(ctx.player.position.x,
  ctx.player.position.z,ctx.player.position.y);
const companion=(ctx,n,place)=>ctx.npcs.list.find(q=>q!==n&&q.inside&&q.at===place&&available(q)&&
  q.override?.type==='follow'&&q.override.target==='player'&&q.spot?.kind==='seat'&&!q.spot.outdoor);
const seated=q=>q?.settled&&q.animMode==='sit'&&q.spot?.kind==='seat';
const who=n=>n.first||n.name;
const label=o=>o.qty+' × '+o.def.name;
const reply=(o,ok,text,pending=false)=>({kind:'order',qty:o.qty,item:o.item,ok,reply:text,pending});
const menuItems=(ctx,place)=>Object.keys(ITEMS).filter(id=>ITEMS[id].food>0&&ctx.econ.price(place,id)>0);

export function commerceContext(ctx,n){
  const bits=[],ticket=tickets.get(ctx);
  if(ticket&&(ticket.n===n||ticket.guest===n)&&!ticket.finished&&!ticket.cancelled)
    bits.push(label(ticket)+' ordered for the table. Delivery and payment still pending.');
  const gifts=n.pocket?.filter(it=>it.fromPlayer).map(it=>it.name);
  if(gifts?.length)bits.push('Still carrying from player: '+gifts.join(', ')+'.');
  if(counters.has(n.at)&&onDuty(ctx,n,n.at)){
    const menu=menuItems(ctx,n.at)
      .map(id=>id+' '+money(ctx.econ.price(n.at,id))+' ('+ctx.econ.stock(n.at,id)+' left)');
    bits.push(ctx.econ.isOpen(n.at)?'At work. Only these items can be served. No extra items or prices. Counter or table orders, one line at a time. No new sale from this question. '+menu.join(', '):'Closed.');
  }
  return bits.join(' ');
}

function check(ctx,o){
  const {place,n,item,qty,guest}=o,E=ctx.econ;
  if(!onDuty(ctx,n,place)||!E.isOpen?.(place)||ctx.npcs.fireClosed?.(place))return 'I can’t serve you just now.';
  if(room(ctx)!==place||ctx.observer?.active||ctx.player.state==='down')return 'Please stay inside for service.';
  const unit=E.price(place,item);
  if(!(unit>0)||!o.def)return 'Sorry, we don’t sell that here.';
  if(unit>o.unit)return 'The price has changed. Please order again.';
  if(!(E.stock(place,item)>=qty))return 'Sorry, there isn’t enough left for that order.';
  if(!(E.account('player')?.balance>=Math.round(unit*qty*100)/100))return 'That’s more than you’ve got on you.';
  if(!ctx.player.inventory?.add||ctx.player.inventory.get(item)?.stack===false)return 'There’s no room for that.';
  if(guest&&(guest.at!==place||!guest.inside||guest.override?.type!=='follow'||refusal(ctx,guest,item,1)))
    return 'Your companion can’t take their share. Please order again.';
}

function settle(ctx,o){
  const error=check(ctx,o);
  if(error)return reply(o,false,error);
  const {place,item,qty,n,guest}=o;
  // Use the same catalogue definition and full-quantity sale as the till.
  const sale=ctx.econ.buy('player',place,item,qty);
  if(!sale?.ok)return reply(o,false,'The till couldn’t complete the sale. Nothing charged.');
  ctx.player.inventory.add(o.def,qty-(guest?1:0));
  if(guest){
    receive(ctx,guest,item,1,'service');
    ctx.npcs.say?.(guest.id,'Thanks, that’s mine!',3);
  }
  const text=label(o)+' · '+(sale.comp?'On the house':money(sale.price))+
    (guest?' · One for '+who(guest)+', the rest for you.':'.');
  const paid=sale.comp?'It was on the house.':'You paid '+money(sale.price)+' in total.';
  const line='I served '+label(o)+'. '+paid+(guest?' One was for '+who(guest)+'.':'');
  if(o.entry)Object.assign(o.entry,{kind:'sale',line,at:ctx.time.worldSeconds});
  else receipt(ctx,n,'sale',item,line).place=place;
  ctx.bus?.emit?.('npc:served',{npc:n,place});
  ctx.npcs.remember?.(n.id,'I served the player '+text+(sale.comp?'':' Paid in full.'),{kind:'trade',about:'player'});
  ctx.ui?.toast?.(text,{icon:o.def.icon,secs:5});
  return reply(o,true,'Here you go! '+text);
}

export function commerce(ctx,n,text){
  const place=n.at,active=tickets.get(ctx);
  if(active?.n===n&&!active.finished&&/\b(?:cancel|forget|never mind|nevermind|changed my mind|no thanks|don['’]?t want)\b/i.test(text)&&
    !/\b(?:if|did|don['’]?t cancel|do not cancel|what happens|how (?:can|do))\b/i.test(text)){
    active.cancelled=true;
    cancelReceipt(ctx,active,'You cancelled the table order.');
    return reply(active,true,'Cancelled. No charge.');
  }
  const counter=isCounter(ctx,place)&&n.override?.type!=='follow'&&(n.workPlace===place||n.spot?.kind==='counter'||onDuty(ctx,n,place));
  const o=request(text,counter);
  if(!o)return null;
  if(o.error)return {...o,ok:false,reply:o.error};
  if(o.kind==='give')return give(ctx,n,o.item,o.qty);
  if(active)return reply(o,false,active.finished?'I’ll be back at the counter shortly.':'There’s already an order on the way.');
  if(!onDuty(ctx,n,place)||ctx.staffing?.atCounter?.(n,place)===false)
    return reply(o,false,'Please ask someone on duty at the counter.');
  if(!closeEnough(ctx,n))return reply(o,false,'Come a bit closer to my end of the counter, please.');
  const guest=companion(ctx,n,place);
  if(o.table&&!counters.has(place))return reply(o,false,'We only serve at the till here.');
  const table=counters.has(place)&&!o.takeaway&&(o.table||ctx.player.sitting||guest&&o.qty>1);
  Object.assign(o,{n,place,def:counterItem(ctx,place,o.item),guest:table&&o.qty>1?guest:null,unit:ctx.econ.price(place,o.item)});
  const error=check(ctx,o);
  if(error)return reply(o,false,error);
  if(!table)return settle(ctx,o);
  const seats=ctx.world.interiors?.[place]?.spots?.some(s=>s.kind==='seat'&&!s.outdoor);
  if(!seats&&!ctx.player.sitting&&!guest)return reply(o,false,'We can only serve you at the counter here.');
  o.start=ctx.time.worldSeconds;
  o.home={x:n.position.x,z:n.position.z,yaw:n.yaw};
  o.phase='waiting';
  o.entry=receipt(ctx,n,'pending',o.item,'You ordered '+label(o)+' for the table. '+money(o.unit*o.qty)+' due on delivery. Nothing paid yet.');
  o.entry.place=place;
  tickets.set(ctx,o);
  return reply(o,true,label(o)+' · '+money(o.unit*o.qty)+'. '+
    (o.guest?'Join '+who(o.guest)+' at the table. ':'Take a seat inside. ')+
    'I’ll bring it over when we finish chatting. Pay on delivery.',true);
}

function approach(ctx,o,seat){
  const choices=[];
  for(const r of [1.1,1.55])for(let i=0;i<12;i++){
    const x=seat.x+r*Math.cos(i*Math.PI/6),z=seat.z+r*Math.sin(i*Math.PI/6);
    const p={x,z};
    if(ctx.world.isIndoors&&ctx.world.isIndoors(x,z,o.n.position.y)!==o.place||
      ctx.world.blocked?.(x,z,.31)||range(p,ctx.player.position)<.7||
      range(p,o.guest?.position)<.7)continue;
    choices.push(p);
  }
  return choices.sort((a,b)=>range(a,o.home)-range(b,o.home))[0];
}

function walk(sys,o,p,phase){
  const {n}=o;
  o.phase=phase;n.tableRun=phase==='out'?{item:o.item,qty:o.qty}:{};
  n.settled=false;n.animMode='walk';
  sys.walker.go(n,p.x,p.z,{direct:true});
  n.nav.path=sys.walker.fix.refine(n.position.x,n.position.z,n.nav.path);
}

export function clearService(sys){
  const o=tickets.get(sys.ctx);
  if(!o)return;
  tickets.delete(sys.ctx);
  const n=o.n;
  if(n.tableRun&&!n.override&&n.at===o.place){
    sys.walker.stop(n);n.animMode='idle';n.settled=true;n.yaw=o.home.yaw;
  }
  delete n.tableRun;
}

// Persist only the same server's unpaid order. Keep the original expiry
// and target, never the transient path, a price calculated later or a sale.
export function saveService(ctx,n){
  const o=tickets.get(ctx);
  if(o?.n!==n||o.finished||o.cancelled||o.entry.kind!=='pending'||!onDuty(ctx,n,o.place)||
    !ctx.econ.isOpen(o.place)||room(ctx)!==o.place||ctx.npcs.fireClosed?.(o.place))return;
  const {place,item,qty,start,unit,seat}=o;
  const {x,z}=o.resume?.position||n.position;
  return {place,item,qty,start,unit,guest:o.guest?.id,seat:seat&&{...seat},position:seat&&{x,z}};
}

export function loadService(ctx,n,data){
  const {place,item,qty,start,unit,guest:id,seat,position}=data.service;
  const i=data.receipts?.findIndex(r=>r.kind==='pending'&&r.place===place&&r.item===item&&r.at===start);
  const entry=n.receipts?.[i],guest=id&&ctx.npcs.list.find(q=>q.id===id);
  const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  if(!entry||tickets.has(ctx)||!counters.has(place)||!Object.hasOwn(ITEMS,item)||!ITEMS[item].food||
    !Number.isInteger(qty)||qty<1||qty>12||!Number.isFinite(start)||!Number.isFinite(unit)||unit<=0||
    id!=null&&(!guest||guest===n||qty<2)||seat&&(!finite(seat)||!finite(position)))return;
  // The roster is rebuilt before the workers, furniture and player's seat
  // are restored. Validate the physical situation on the first running tick.
  Object.assign(entry,data.receipts[i]);
  tickets.set(ctx,{n,place,item,qty,start,unit,guest,seat,entry,def:ITEMS[item],
    phase:'waiting',resume:{position}});
}

function cancelReceipt(ctx,o,reason){
  const line=reason+' '+label(o)+'. Nothing charged.';
  Object.assign(o.entry,{kind:'cancelled',line,at:ctx.time.worldSeconds});
  ctx.npcs.remember?.(o.n.id,line,{kind:'trade',about:'player'});
}

function end(sys,o,result){
  const {ctx}=sys,n=o.n;
  o.finished=true;
  if(!result.ok&&!o.cancelled)cancelReceipt(ctx,o,result.reply);
  if(!result.ok)ctx.ui?.toast?.(result.reply+' No payment taken.',{kind:'warn',secs:5});
  if(!n.talkingToPlayer&&available(n)&&!n.override)ctx.npcs.say?.(n.id,result.reply,4);
  if(n.tableRun&&available(n)&&!n.override&&n.at===o.place&&onDuty(ctx,n,o.place)){
    o.start=ctx.time.worldSeconds;
    walk(sys,o,o.home,'back');
  }else clearService(sys);
}

export function updateService(sys){
  const {ctx}=sys,o=tickets.get(ctx);
  if(!o||ctx.time.paused||ctx.time.hold)return;
  const {n,guest}=o,elapsed=ctx.time.worldSeconds-o.start;
  const expired=elapsed<0||elapsed>1800||ctx.catchingUp;
  if(o.finished){
    if(expired||n.override||!available(n)||n.nav.arrived||n.at!==o.place||!onDuty(ctx,n,o.place))clearService(sys);
    return;
  }
  if(o.cancelled||expired||!available(n)||n.override||n.at!==o.place||room(ctx)!==o.place||
    !onDuty(ctx,n,o.place)||!ctx.econ.isOpen(o.place)||ctx.npcs.fireClosed?.(o.place)){
    const why=o.cancelled?'Order cancelled.':expired?'The table order timed out.':
      room(ctx)!==o.place?'You left before I could serve you.':'Service was interrupted.';
    end(sys,o,reply(o,false,why));return;
  }
  if(o.resume){
    const error=check(ctx,o);
    const p=o.resume.position;
    if(error||!ctx.world.interiors?.[o.place]||guest&&guest.override?.target!=='player'||
        o.seat&&(ctx.world.isIndoors(p.x,p.z,n.position.y)!==o.place||
        !guest&&(!ctx.player.sitting||range(ctx.player.sitting,o.seat)>.1)))
      return end(sys,o,reply(o,false,error||'I couldn’t resume the table order.'));
    o.home={x:n.position.x,z:n.position.z,yaw:n.yaw};
    if(o.seat){
      n.position.x=p.x;n.position.z=p.z;
      n.tableRun={item:o.item,qty:o.qty};
    }
    delete o.resume;
  }
  if(n.talkingToPlayer||n.chatWith)return;
  if(o.phase==='waiting'){
    const seat=guest?seated(guest)&&guest.position:ctx.player.sitting;
    if(!seat)return;
    if(o.seat&&range(seat,o.seat)>.6)return end(sys,o,reply(o,false,'I couldn’t find you at the table.'));
    const p=approach(ctx,o,seat);
    if(!p)return end(sys,o,reply(o,false,'There’s no space beside that table.'));
    o.seat={x:seat.x,z:seat.z};
    walk(sys,o,p,'out');
    return;
  }
  if(!n.nav.arrived)return;
  n.animMode='idle';
  n.yaw=Math.atan2(o.seat.x-n.position.x,o.seat.z-n.position.z);
  if(range(n.position,o.seat)>2||guest&&(!seated(guest)||range(guest.position,o.seat)>.6)||
    !guest&&(!ctx.player.sitting||range(ctx.player.position,o.seat)>1))
    return end(sys,o,reply(o,false,'I couldn’t find you at the table.'));
  if(range(ctx.player.position,o.seat)>2.65)return;
  o.finished=true;
  end(sys,o,settle(ctx,o));
}
