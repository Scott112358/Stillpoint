import { ITEMS } from '../player/needs.js';
import { stock } from './commitment-goods.js';

const snacks=new Set(['apple','pear','banana','sandwich','pastry','crisps','chocolate','scone','protein_bar']);
function free(n,item){
  return item.owner===n.id&&!item.revealing&&!item.commitment&&!item.fromPlayer&&
    (item.qty??1)===1&&!item.delivery;
}
function eligible(n){
  return n?.age>=18&&n.role==='townsfolk'&&!n.override&&!n.life?.collapsed&&
    !n.life?.today?.sick&&!n._hzHold&&!n.talkingToPlayer&&!n.onPhone&&n.needs;
}
function together(A,n,other){
  const {ctx}=A;
  return eligible(n)&&eligible(other)&&!ctx.time.paused&&!ctx.time.hold&&
    ctx.npcs.get(n.id)===n&&ctx.npcs.get(other.id)===other&&A.canSee(n,other)&&
    Math.hypot(n.position.x-other.position.x,n.position.z-other.position.z)<=2.65;
}
function need(ctx,n,other){
  const r=ctx.town.agency.of(n.id);
  if(r?.askedForFood===ctx.time.day||!(n.rel?.get(other.id)?.aff>=12))return;
  const hungry=n.needs.hunger>=.6,tired=n.needs.energy<.46;
  if(!hungry&&!tired)return;
  const items=stock(ctx,n);
  if(!items||items.length>=24)return;
  if(hungry&&!items.some(x=>snacks.has(x.id)&&!x.commitment))return 'food';
  if(tired&&!items.some(x=>x.id==='water'&&!x.commitment))return 'water';
}
const ask=kind=>kind==='food'?'Have you got anything to eat? I’m hungry.':'I’m flagging. Have you got any water to spare?';

// A conversation can end between lines. Preparing dialogue never takes an
// item, infers what someone else carries or commits them to a reply.
export function share(A,a,b){
  const {ctx}=A;
  if(!ctx.commitments||!together(A,a,b))return;
  for(const [n,m] of [[a,b],[b,a]]){
    const kind=need(ctx,n,m);
    if(!kind)continue;
    const request={kind,from:n.id,to:m.id};
    return [[n,ask(kind),{favour:{request}}],[m,'Let me check.',{favour:{request,reply:true}}]];
  }
}
export function spoken(A,speaker,other,{request:q,reply}){
  const {ctx}=A,agency=ctx.town.agency;
  if(!together(A,speaker,other))return;
  const n=reply?other:speaker,m=reply?speaker:other;
  if(q.from!==n.id||q.to!==m.id||q.closed)return;
  const r=agency.person(n.id);
  if(!reply){
    if(need(ctx,n,m)!==q.kind)return;
    q.asked=true;r.askedForFood=ctx.time.day;
    agency.record(n.id,'Asked '+m.name+' for '+q.kind+'.',{type:'step',kind:'ask',person:m.id});
    return ask(q.kind);
  }
  if(!q.asked)return;
  q.closed=true;
  const willing=m.rel?.get(n.id)?.aff>=12&&!ctx.commitments.active(m)&&
    (q.kind==='food'?m.needs.hunger<.5:m.needs.energy>=.46);
  const item=willing&&stock(ctx,m)?.find(x=>free(m,x)&&(q.kind==='food'?snacks.has(x.id):x.id==='water'));
  if(item){
    const result=ctx.commitments.agree(m,{kind:'give',requester:n.id,items:[{id:item.id,qty:1}]});
    if(result?.ok)return 'Of course. You can have my '+ITEMS[item.id].name.toLowerCase()+'.';
  }
  agency.record(n.id,m.name+' couldn’t spare any '+q.kind+'.',{type:'effect',kind:'declined',person:m.id});
  return 'Sorry, I can’t spare any just now.';
}

// Residents eat one held portion in a free moment, without touching a
// promised item, a player's table order or a pending trade.
export function snack(ctx,n,r){
  const t=ctx.time;
  if(!eligible(n)||n.chatWith||n.hidden||n.onBus||n.driving||n.carried||n.tableRun||
    n.goalBlock?.kind==='sleep'||n.needs.hunger<.6&&n.needs.energy>=.46||
    t.worldSeconds-(r.lastSnack??-Infinity)<1800)return;
  const held=stock(ctx,n);
  if(!held)return;
  const gift=held.find(it=>it.delivery&&it.receivedFrom&&it.owner===n.id&&!it.commitment&&
    (snacks.has(it.id)&&n.needs.hunger>=.6||it.id==='water'&&n.needs.energy<.46));
  const item=gift||(n.needs.hunger>=.6&&r.snackDay!==t.day&&
    held.find(it=>free(n,it)&&snacks.has(it.id)&&!r.plan?.steps?.some(s=>s.item===it.id&&r.plan.status==='active')));
  if(!item)return;
  held.splice(held.indexOf(item),1);
  r.lastSnack=t.worldSeconds;r.snackDay=t.day;
  const def=ITEMS[item.id];
  n.needs.hunger=Math.max(0,n.needs.hunger-def.food/100);
  if(def.energy)n.needs.energy=Math.min(1,n.needs.energy+def.energy/100);
  const from=gift&&ctx.npcs.get(gift.receivedFrom);
  const text='Finished my '+def.name.toLowerCase()+(from?' from '+from.name:'')+'.';
  ctx.town.agency.record(n.id,text,{type:'effect',kind:'meal',person:from?.id});
  ctx.bus.emit('npc:consumed',{npc:n,item:item.id});
}
