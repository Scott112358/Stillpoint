import { GOODS } from './heirloom-goods.js';
import { hash } from './util.js';

const fail=msg=>({ok:false,msg});
const name=item=>GOODS[item.kind].name;
const eligible=(r,person)=>!r.for||r.for===person||r.by===person;
const clean=s=>typeof s==='string'?s.replace(/[<>\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,150):'';

export function readObject(O,item,who,open){
  if(!O.owns(item,who)||O.isShop(item.owner)||open&&!O.accessible(item,who))
    return fail('You need to own the piece and have it here to inspect it.');
  const person=item.holder,notes=[];
  let unread=0,found=0;
  for(const [index,r] of item.notes.entries()){
    if(!eligible(r,person))continue;
    const fresh=!r.seen.includes(person);
    if(fresh&&!open){unread++;continue;}
    if(fresh){
      found++;r.seen.push(person);
      if(r.seen.length>12)r.seen.splice(1,1);
      O.remember(who,item.id,'letter','Found a handwritten note from '+r.name+' with the '+name(item).toLowerCase()+'.');
    }
    notes.push({t:r.t,name:r.name,author:r.author,text:r.text,index,fresh});
  }
  if(found){
    O.touch(item,who,'Found the handwriting inside',O.U.has(who,['nostalgic','gentle','romantic'])?22:10);
    item.revision++;
  }
  const m=item.meaning.find(row=>row.person===person);
  return {ok:true,msg:found?'Found a note tucked inside.':'',history:structuredClone(item.history),
    notes,unread,meaning:m?.value||0,reason:m?.reason||'',heirloom:item.heirloom,locked:O.locked(item)};
}

export function inscribe(O,item,who,raw,to,origin=false){
  if(!O.owns(item,who)||!origin&&!O.accessible(item,who))return fail('Bring it here first.');
  const text=clean(raw);
  if(!text||item.notes.length>=6)return fail('Leave a short message. Each piece holds up to six notes.');
  if(item.notes.some(r=>r.by===item.holder&&r.text===text))return fail('That note is already inside.');
  const author=item.owner,person=item.holder;
  item.notes.push({author,by:person,name:author==='player'?'Player':O.U.name(author),
    t:origin?null:O.U.now(),text,for:to?O.identity(to):null,seen:[person]});
  item.revision++;
  if(!origin)O.remember(who,item.id,'written','Tucked a note into the '+name(item).toLowerCase()+'.');
  return {ok:true,msg:'Note tucked inside.'};
}
export function erase(O,item,index){
  if(!O.accessible(item,'player')||!Number.isInteger(index)||item.notes[index]?.author!=='player')
    return fail('You can remove only your own notes while the piece is here.');
  item.notes.splice(index,1);item.revision++;
  return {ok:true,msg:'Your note was removed.'};
}

export function becomeTreasured(O,item,who){
  item.heirloom=true;
  O.note(item,'treasured','Became a keepsake after regular use.');
  O.remember(who,item.id,'treasured','The '+name(item).toLowerCase()+' has become part of my life.');
}

export function shared(O,a,b){
  if(!b||O.U.npc(b.id)!==b||b.role!=='townsfolk'||b.life?.dead||b.departed||b.despawned||
    b.override||b.onPhone||b.hidden||b.chatWith||b.onBus||b.driving||b.carried||b.extHidden||
    O.U.asleep(b)||O.U.busy(b,O.U.hour(),O.U.hour()+.01))return false;
  const person=a==='player'?O.ctx.player:a;
  const x=person?.position,y=b.position;
  if(!x||!y||Math.hypot(x.x-y.x,x.z-y.z)>3.5||Math.abs((x.y||0)-(y.y||0))>1.8)return false;
  if(!O.ctx.town?.awareness?.canSee?.(b,person,undefined,3.5))return false;
  if(O.ctx.minds?.avoids?.(b.id,a==='player'?'player':a.id))return false;
  const r=O.ctx.town?.attachment?.get?.(b,a);
  return !r||r.phase!=='distant'&&!(r.spaceUntil>O.U.now()||r.noContactUntil>O.U.now());
}

export function offerGift(O,item,n){
  if(!O.owns(item,'player')||item.place!=='carried'||O.locked(item))
    return fail('Bring the piece with you and remove its protection first.');
  if(!n?.metPlayer||n.age<18||!shared(O,'player',n))return fail('Find an adult you know with time to talk nearby.');
  const warmth=O.U.aff(n.id,'player'),day=O.U.day();
  if(warmth<8||item.declined?.[0]===n.id&&day-item.declined[1]<7)return fail('Best to give them some space.');
  const willing=40+Math.min(45,warmth)+(O.U.has(n,['gentle','nostalgic'])?12:0)-(n.needs?.stress>.55?30:0);
  if(hash([item.id,n.id,day])%100>=willing){
    item.declined=[n.id,day];return fail(n.name+' would rather you kept it.');
  }
  if(!O.move(item,n,{kind:'gift',place:'carried',text:'Given by the player to '+n.name+'.'}))
    return fail('There is no room to carry that at present.');
  const text='Accepted the '+name(item).toLowerCase()+' from the player.';
  O.remember(n,item.id,'gift',text);
  O.remember('player',item.id,'gift','Gave the '+name(item).toLowerCase()+' to '+n.name+'.');
  O.touch(item,n,'A gift from the player',15);
  O.ctx.town?.support?.give?.({id:'object/'+item.id+'/'+item.revision,from:'player',to:n,
    kind:'gift',text:'Gave a '+name(item).toLowerCase()+'.'});
  return {ok:true,msg:n.name+' accepted your gift.'};
}
