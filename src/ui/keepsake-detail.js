import { labelGraphic } from '../pixel/art/market-label.js';
import { add,btn,goods,icon,label,stamp,pounds,room,recorded,recordText } from './keepsake-kit.js';

function confirm(box,label,why,fn) {
  const actions=add(box,'div','','ks-actions');
  const start=()=>{actions.replaceChildren();btn(actions,label,()=>{
    actions.replaceChildren();add(actions,'p',why);
    btn(actions,'Cancel',start).focus();
    btn(actions,'Confirm · '+label,fn,'ks-primary');
  },'ks-primary');};
  start();
}

function offer({ctx,place,mode,item,details,refresh}) {
  const O=ctx.town.possessions,C=O.commerce;
  const q=C.quote('player',place,item.id,mode.toLowerCase());
  const text=mode+(mode==='Donate'?'':' · '+pounds(q.price));
  if(!q.ok)add(details,'p',q.msg,'ks-warning');
  else if(place!=='market'&&ctx.ui.tillAt?.(place)?.ready()===false)
    add(details,'p','Return to a staffed till.','ks-warning');
  else if(mode==='Buy'||mode==='Repair'){
    btn(details,text,()=>refresh(C.commit(q).msg,true),'ks-primary');
  }else confirm(details,text,'You’ll give up this item. Any notes inside stay with it. A later owner may read them.',
    ()=>refresh(C.commit(q).msg,true));
  if(mode==='Buy'){
    const facts=O.peek(item);
    add(details,'h4',place==='market'?'From the dealer’s card':'From the shop label');
    add(details,'p',facts.story);
    add(details,'small','Buy and examine it to see what’s tucked inside.');
  }else{
    const card=O.preview(item,'player');
    if(card.reason)add(details,'p',card.reason);
    if(mode!=='Repair')add(details,'small','Check the notes in your Bag before parting with this item.');
  }
}

function gift(ctx,item,details,refresh) {
  const me=ctx.player.position;
  const people=ctx.npcs.list.filter(n=>n.metPlayer&&n.role==='townsfolk'&&n.age>=18&&n.position&&!n.hidden&&!n.despawned&&
    !n.life?.dead&&!n.onBus&&!n.carried&&Math.hypot(me.x-n.position.x,me.z-n.position.z)<=3.5&&
    ctx.world.isIndoors(n.position.x,n.position.z,n.position.y)===room(ctx)&&ctx.town.awareness?.canSee?.(n,ctx.player,undefined,3.5));
  if(!people.length)return add(details,'small','To offer a gift, carry this item over to an adult you know.');
  for(const n of people)confirm(details,'Offer to '+n.name,'The item and its notes will go with them if they accept.',
    ()=>refresh(ctx.town.possessions.gift(item,n).msg,true));
}

function contents({ctx,item,details,refresh},card,access) {
  const O=ctx.town.possessions;
  if(card.reason)add(details,'p',card.reason);
  if(!access){add(details,'p','Visit home to handle this item.');return;}
  const actions=add(details,'div','','ks-actions');
  const carried=item.place==='carried', home=room(ctx)==='home';
  const use=O.commerce.canUse('player',item.id);
  const verb=goods(item).use;
  const b=btn(actions,item.equipped?'Take off':verb,()=>refresh(O.commerce.use('player',item.id).msg),'ks-primary');
  if(!use.ok){b.disabled=true;add(actions,'small',use.msg);}
  if(home)btn(actions,carried?'Leave at home':'Carry with me',
    ()=>refresh(O.put(item,carried?'home':'carried').msg));
  btn(actions,item.locked?'Remove protection':'Protect from sale',()=>refresh(O.keep(item,!item.locked).msg));
  if(item.heirloom)add(details,'small','★ Family treasure');
  else confirm(details,'Mark as family treasure','This becomes a permanent part of its story. Choose protection separately to prevent sale or donation.',()=>refresh(O.treasure(item).msg));
  if(item.locked)add(details,'small','Protected from sale, donation and gifting.');
  else if(carried&&!item.equipped)gift(ctx,item,details,refresh);
  add(details,'h4','Inside the item');
  if(card.unread)btn(details,'Examine · '+card.unread+' unread',()=>refresh(O.inspect(item,'player').msg),'ks-primary');
  else if(!card.notes?.length)add(details,'small','No notes to read yet.');
  for(const note of card.notes||[]){
    const slip=add(details,'div','','ks-slip');
    add(slip,'p',note.text);
    add(slip,'small',note.name+' · '+stamp(note.t));
    if(note.author==='player')confirm(slip,'Remove note','Take your note out for good?',
      ()=>refresh(O.removeNote(item,note.index).msg));
  }
  const write=add(details,'details','','ks-write');
  add(write,'summary','Tuck in a note');
  add(write,'small','Later owners can read this. Up to 150 characters.');
  const field=add(write,'textarea');
  field.maxLength=150;field.rows=3;field.placeholder='What do you want the next owner to know?';
  field.setAttribute('aria-label','Note for a future owner');
  const error=add(write,'small');
  btn(write,'Fold and tuck inside',()=>{
    const r=O.write(item,field.value.trim());
    if(!r.ok){error.textContent=r.msg;return;}
    refresh(r.msg);
  },'ks-primary');
  add(details,'h4','Where it’s been');
  for(const event of card.history||[]){
    const line=add(details,'p','','ks-line');
    add(line,'small',stamp(recorded(event)));add(line,'span',recordText(event));
  }
}

export function itemDetail(view) {
  const {ctx,place,item,details}=view, g=goods(item);
  const top=add(details,'div','','ks-feature');
  icon(top,item);
  const info=add(top,'div');
  add(info,'small',[g.category,!place&&label(item),g.heavy&&'Bulky'].filter(Boolean).join(' · '));
  add(info,'h3',g.name);
  const brand=item.market?.brand;
  if(brand){
    const wrap=add(details,'div');
    labelGraphic(wrap,brand);
    add(wrap,'small',brand.name+' · drawn by '+brand.artist);
  }
  const line=add(details,'div','','ks-condition');
  add(line,'span','Condition · '+Math.round(item.condition)+'%');
  const track=add(line,'div');add(track,'i').style.width=Math.max(0,Math.min(100,item.condition))+'%';
  add(details,'p',g.description);
  if(g.heavy)add(details,'small','Bulky · Takes the whole trolley. Carry it on its own.');
  if(place)return offer(view);
  const access=item.place==='carried'||room(ctx)==='home';
  contents(view,ctx.town.possessions.preview(item,'player'),access);
}
