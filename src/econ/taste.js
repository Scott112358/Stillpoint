import { garment,npcSlotId,playerSlotId } from './clothes.js';
import { hashString } from '../core/rng.js';

const day=C=>C.ctx.time.day??1;
const band=(C,n)=>C.E.ledger&&C.E.households?C.band(n):2;
const cap=x=>Math.max(0,Math.min(1,x));
const story=(t,day,text)=>{
  t.notes.unshift({day,text});t.notes.length=Math.min(6,t.notes.length);
};

// A small set of impressions. Repeated meetings reinforce them, and over
// several weeks a colour can quietly fall out of favour. No global trends.
function taste(C,n){
  const w=C.wardrobe(n);
  if(!w.taste){
    const g=garment(npcSlotId(n.look,'top'));
    w.taste={favourite:g?.colour,notes:[],likes:[],last:{},thrift:0,practical:0};
  }
  return w.taste;
}
function weight(item,today){return item.strength*2**(-Math.max(0,today-item.day)/18);}
function learn(t,g,amount,today){
  const other=t.likes.find(x=>x.style===g.style&&x.colour===g.colour);
  const strength=Math.min(2.8,amount+(other?weight(other,today):0));
  t.likes=t.likes.filter(x=>x!==other);
  t.likes.unshift({style:g.style,colour:g.colour,day:today,strength});
  t.likes.sort((a,b)=>weight(b,today)-weight(a,today));
  t.likes.length=Math.min(t.likes.length,8);
}
function notice(C,n,other,outfit){
  const ctx=C.ctx,isPlayer=other===ctx.player;
  if(!n?.look||!outfit||n.role==='story'||other.role==='story'||n.life?.dead||other.life?.dead||ctx.time.paused)return;
  const r=n.rel?.get?.(other.id);
  const affinity=isPlayer?n.relationshipWithPlayer:r?.aff;
  if(!(affinity>=25))return;
  const t=taste(C,n),today=day(C),id=isPlayer?'player':other.id;
  if(t.last[id]===today)return;
  const sub=outfit.coat&&outfit.coat!=='none'?'coat':'top';
  const g=garment(isPlayer?playerSlotId(outfit,sub,other.wornIds?.[sub]):npcSlotId(outfit,sub));
  if(!g||(other.dirtyFabric&(sub==='top'?1:4)))return;
  t.last[id]=today;
  if(!isPlayer&&outfit.topStyle&&sub==='top')g.style=outfit.topStyle;
  const who=isPlayer?'the stranger':other.first;
  learn(t,g,.55+affinity/135,today);
  const text='I liked the '+g.colour+' '+sub+' '+who+' wore.';
  story(t,today,text);
  n.remember?.(text,{kind:'chat',about:id,priority:'low',key:'outfit:'+id+':'+today});
}
export function seeOutfits(C,a,b,visibleOutfit){
  if(!a?.look||!b?.look||a===b)return;
  notice(C,a,b,visibleOutfit(b));notice(C,b,a,visibleOutfit(a));
}
export function listenForStyle(C,visibleOutfit){
  const {bus,player}=C.ctx;
  bus.on('npc:chat',({a,b,lines})=>{
    if(!a?.look||!b?.look||!(lines?.length>=2))return;
    seeOutfits(C,a,b,visibleOutfit);
  });
  bus.on('npc:dialogueEnd',({npc,transcript})=>{
    if(player&&transcript?.some(x=>x.role==='player'))notice(C,npc,player,player.appearance);
  });
}

export function experience(C,n){
  if(!n?.look||!n.home||n.role==='story'||C.ctx.time.paused||n.life?.dead)return;
  const t=taste(C,n),today=day(C);
  if(t.day!==today){
    const b=band(C,n),prior=t.thrift;
    const dt=Math.max(0,Math.min(30,today-(t.day??today-1)));
    t.day=today;
    t.practical*=.94**dt;
    t.thrift=cap(t.thrift*.88**dt+(b<=1?.26:0));
    if(t.thrift>=.5&&prior<.5)story(t,today,'Money has been tight. I’m looking for bargains.');
    if(t.thrift<.5&&prior>=.5)story(t,today,'I can be a little less careful about prices again.');
  }
  // Only a soaking outside or a real shift can change this preference.
  const wet=!n.inside&&!n.hidden&&!n.driving&&!n.onBus&&!n.carried&&
    ['rain','storm'].includes(C.ctx.world?.weather)&&!n.look.coat;
  const shift=n.at&&n.at===n.workPlace&&n.goalBlock?.kind==='work'&&
    ['builder','fisher','cleaner','postie','firefighter'].includes(n.jobKey);
  if((wet||shift)&&t.weatherDay!==today){
    t.weatherDay=today;
    const prior=t.practical;
    t.practical=cap(prior+(wet?.48:.17));
    if(prior<.45&&t.practical>=.45)story(t,today,wet?'I got caught in the rain. Something waterproof next time.':'Long shifts have made me value practical clothes.');
  }
}
export function purchase(C,n,g,secondHand){
  const t=taste(C,n),today=day(C);
  learn(t,g,.34,today);
  if(secondHand)t.thrift=cap(t.thrift+.14);
  story(t,today,'Picked out '+g.name.toLowerCase()+(secondHand?' second-hand.':'.'));
}

// Higher is a better fit. Stock, price caps and payment remain the shop's job.
export function preference(C,n,id,price=0,donated=false){
  const t=C.wardrobe(n).taste,g=garment(id);if(!t||!g)return 0;
  let value=g.colour===t.favourite?.22:0;
  for(const e of t.likes){
    const score=(e.colour===g.colour?.95:0)+(e.style===g.style?.45:0);
    value+=weight(e,day(C))*score;
  }
  if(['wellies','boots','raincoat','parka','waxed','worktrous','fleece','hoodie'].includes(g.tmpl))
    value+=t.practical*1.3;
  value+=t.thrift*((donated?.9:0)-price/24);
  return value;
}
export function bestSpare(C,n,ids,sub,old){
  let best=null,score=-Infinity;
  for(const id of ids){
    if(id===old||garment(id)?.sub!==sub)continue;
    const rank=preference(C,n,id)+(C.wardrobe(n).spare.includes(id)?.25:0)+(hashString(n.id+'|'+day(C)+'|'+id)%100)/500;
    if(rank>score){score=rank;best=id;}
  }
  return best;
}
export function styleNotes(C,n){
  const t=C.wardrobe(n).taste;if(!t)return null;
  const like=t.likes.find(x=>weight(x,day(C))>.35);
  const choice=like?.colour||t.favourite;
  const bits=[];
  if(choice)bits.push('Fond of '+choice);
  if(t.practical>=.45)bits.push('looks for practical clothes');
  if(t.thrift>=.5)bits.push('watches the price');
  return {summary:bits.join(', '),notes:t.notes};
}
