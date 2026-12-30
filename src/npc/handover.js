import { ITEMS } from '../player/needs.js';
import { receipt } from './receipts.js';
import { shared } from '../town/support-actions.js';

export const range=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.z-b.z):Infinity;
export const available=n=>n&&!n.despawned&&!n.hidden&&!n.carried&&!n.onBus&&!n.driving&&
  !n.life?.dead&&!n.life?.collapsed&&!n._hzHold&&!n.override?.hazard;
export const shareable=id=>Object.hasOwn(ITEMS,id)&&(ITEMS[id].food>0||
  ['newspaper','catfood','cat_treats','formula','nappies'].includes(id));
export const drinks=new Set(['tea','coffee','water','pint']);
export const held=ctx=>(ctx.player?.inventory?.list?.()||[]).filter(it=>shareable(it.id)&&it.qty>0&&!it.revealing);
export function closeEnough(ctx,n){
  const p=ctx.player?.position;
  if(!available(n)||!p||ctx.time.paused||ctx.observer?.active||range(n.position,p)>2.65||
    Math.abs((p.y||0)-(n.position.y||0))>1.5)return false;
  const room=q=>ctx.world.isIndoors(q.x,q.z,q.y);
  return ctx.world?.isIndoors?room(p)===room(n.position):!n.inside||ctx.world?.playerIndoors===n.at;
}
export function refusal(ctx,n,item,qty){
  if(!available(n))return 'I can’t take that.';
  return giftRefusal(ctx,n,item,qty);
}
// Also used when a resident opens their own post at home, out of sight.
export function giftRefusal(ctx,n,item,qty){
  if(!shareable(item)||!Number.isSafeInteger(qty)||qty<1)return 'I can’t take that.';
  if(item==='pint'&&!(n.age>=18))return 'No alcohol for me, thanks.';
  if(n.relationshipWithPlayer < -10||ctx.minds?.recall?.(n.id,{about:'player',kind:'crime',n:4})?.some(m=>
    m.source==='self'&&!m.heardFrom?.length&&ctx.time.day-(m.lastDay??m.day)<3))return 'I’d rather not, thanks.';
  if(!n.pocket)ctx.trade?.contents?.(n);
  if(!Array.isArray(n.pocket)||n.pocket.length+qty>24)return 'I haven’t got room to carry that.';
}

// Normal trade saves each portion separately. Keep the marker on the
// portion so a drink taken back or traded away cannot be consumed twice.
export function receive(ctx,n,item,qty,source){
  const def=ITEMS[item];
  for(let i=0;i<qty;i++)n.pocket.push({...def,qty:1,owner:n.id,fromPlayer:true,
    receivedAt:ctx.time.worldSeconds});
  const note='The player '+(source==='post'?'sent me ':'gave me ')+qty+' × '+def.name+
    (source==='post'?' through the post.':source==='service'?' at our table.':'.');
  receipt(ctx,n,'received',item,note.replace('The player','You'));
  ctx.npcs.remember?.(n.id,note,{about:'player',kind:'gift',valence:.4});
  if(['player','post'].includes(source)&&item!=='pint')
    shared(ctx,'player',n,'Shared '+qty+' × '+def.name+'.','gift',source==='player',item);
  ctx.bus.emit('npc:received',{npc:n,item,qty,source});
}

export function give(ctx,n,item,qty=1){
  const fail=reply=>({ok:false,kind:'give',reply,item,qty});
  if(!closeEnough(ctx,n))return fail('Come a little closer so I can take it.');
  const inv=ctx.player.inventory;
  const reason=refusal(ctx,n,item,qty);
  if(reason)return fail(reason);
  const def=ITEMS[item];
  if(!inv?.has?.(item,qty)||inv.get(item)?.revealing||!inv.remove(item,qty))
    return fail('I haven’t got it. Have you got '+(qty>1?'that many':'one')+' with you?');
  receive(ctx,n,item,qty,'player');
  ctx.ui?.toast?.((n.first||n.name)+' received '+qty+' × '+def.name,{icon:def.icon,secs:3});
  return {ok:true,kind:'give',item,qty,reply:'Thank you! '+(qty>1?'I’ve got all '+qty+'.':
    item==='tea'?'Just what I needed. A proper cuppa.':'I’ve got it.')};
}

export function giftAction(ctx,n){
  if(!held(ctx).length||!ctx.ui?.showChoice||!closeEnough(ctx,n))return;
  return {key:'G',label:'Give '+(n.first||n.name)+' an item',run:async()=>{
    const options=held(ctx).map(it=>({label:it.name,value:it.id,hint:it.qty+' carried'}));
    if(!options.length)return;
    const id=await ctx.ui.showChoice({title:'Give one item to '+n.name,options,cancelable:true});
    if(!options.some(o=>o.value===id))return;
    const result=give(ctx,n,id);
    ctx.npcs.say?.(n.id,result.reply,4);
    if(!result.ok)ctx.ui.toast?.(result.reply);
  }};
}

export function enjoyGift(ctx,n){
  if(!n.pocket?.length||n.animMode!=='sit'||!n.settled||!available(n)||n.talkingToPlayer||!n.needs)return;
  const index=n.pocket.findIndex(it=>!it.commitment&&it.fromPlayer&&it.owner===n.id&&ITEMS[it.id]?.food>0&&
    (drinks.has(it.id)||n.needs.hunger>.25));
  if(index<0)return;
  const it=n.pocket[index],now=ctx.time.worldSeconds;
  if(now-it.receivedAt<180||now-(n.lastGiftMeal??-Infinity)<300)return;
  n.lastGiftMeal=now;
  n.pocket.splice(index,1);
  const def=ITEMS[it.id];
  receipt(ctx,n,'finished',it.id,'I finished the '+def.name.toLowerCase()+' you gave me.');
  n.needs.hunger=Math.max(0,n.needs.hunger-def.food/100);
  n.needs.energy=Math.min(1,Math.max(0,n.needs.energy+(def.energy||0)/100));
  ctx.npcs.remember?.(n.id,'I finished the '+def.name.toLowerCase()+' the player gave me.',{about:'player',kind:'gift'});
  ctx.bus.emit('npc:consumed',{npc:n,item:it.id});
}
