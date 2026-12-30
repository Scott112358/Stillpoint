import { garment, garmentId, playerSlotId, npcSlotId, canShow, dressNpc } from './clothes.js';
import { bestSpare } from './taste.js';
import { hashString } from '../core/rng.js';

// Fabric condition is independent of bathing and the economy's wear-out cost.
// Only dressed hours soil fabric. Washing machines use ordinary village time.
const hours={top:20,legs:34,coat:48};
const cycle=7200;
const tops=['#2f6f7a','#b5543c','#506792','#8fa58a','#d29a3e','#6e4a6a'];
function drawer(key,top,legs) {
  const colour=tops[hashString(key)%tops.length];
  return {age:{},clean:[garmentId(top==='cl.shirt.'+colour.slice(1)?'sweat':'shirt',colour),
    legs==='cl.basicjeans.3b4f73'?'cl.chinos.6b6255':'cl.basicjeans.3b4f73'],loads:[]};
}
function finish(d,now,home) {
  if(!d.loads.length)return;
  d.loads=d.loads.filter(load=>{
    if(load.until==null && home)load.until=now+cycle;
    if(load.until==null || now<load.until)return true;
    d.clean.push(load.id);return false;
  });
}
const dirty=(d,sub)=>d.age[sub]>=hours[sub];
const status=(d,sub)=>dirty(d,sub)?'Needs washing':d.age[sub]>hours[sub]*.55?'Worn':'Clean';
function age(d,sub,h) {d.age[sub]=Math.min(hours[sub],(d.age[sub]||0)+h);}
function queue(d,id,now,home) {d.loads.push({id,until:home?now+cycle:null});}
// A second-hand washer can shorten a particular load only once.
export function quickWash(d,now,apply){
  if(!d)return false;
  const load=d.loads.find(l=>l.until>now&&!l.quick);
  if(load){
    if(apply){load.until=Math.max(now,load.until-3600);load.quick=true;finish(d,now,true);}
    return true;
  }
  if(!(d.uniformUntil>now)||d.quickUniform===d.uniformUntil)return false;
  if(apply)d.quickUniform=d.uniformUntil=Math.max(now,d.uniformUntil-3600);
  return true;
}
function summary(d,now) {
  return d.loads.map(l=>({id:l.id,minutes:l.until==null?null:Math.max(0,Math.ceil((l.until-now)/60))}));
}

export function playerLaundry(p,ctx) {
  const atHome=()=>ctx.world?.playerIndoors==='home';
  const now=()=>ctx.time.worldSeconds;
  let drawerState;
  const state=()=>drawerState??=drawer(p.appearance.name,playerSlotId(p.appearance,'top'),playerSlotId(p.appearance,'legs'));
  function mark(d) {
    p.dirtyClothes=dirty(d,'top')||dirty(d,'legs')||dirty(d,'coat');
    p.dirtyFabric=(dirty(d,'top')?1:0)+(dirty(d,'legs')?2:0)+(dirty(d,'coat')?4:0);
  }
  function tick(h,active=false) {
    const d=state(),before=p.dirtyClothes;
    finish(d,now(),atHome());
    const fabric=h>0?ctx.town?.possessions?.commerce?.house?.fabric('player')??1:1;
    if(h>0)for(const k of Object.keys(hours)) {
      if(p.appearance[k]!=='none')age(d,k,h*(active?1.65:1)*fabric);
    }
    mark(d);
    if(!before && p.dirtyClothes)ctx.ui?.toast?.('Your clothes need a wash. Change at your wardrobe in Flat 3.',{secs:4});
  }
  return {
    tick,atHome,
    quickWash:apply=>atHome()&&quickWash(state(),now(),apply),
    pattern:id=>state().patterns?.[id]||'plain',
    inspect() {
      const d=state();finish(d,now(),atHome());
      return {clean:[...d.clean],loads:summary(d,now()),wear:Object.fromEntries(Object.keys(hours).map(k=>[k,status(d,k)]))};
    },
    take(id) {
      const d=state();finish(d,now(),atHome());
      const i=d.clean.indexOf(id);
      if(!atHome() || i<0)return false;
      d.clean.splice(i,1);return true;
    },
    swap(sub,old,next) {
      if(!Object.hasOwn(hours,sub))return {};
      const d=state(),wash=old && dirty(d,sub);
      if(wash)queue(d,old,now(),atHome());
      // Keep the fabric choice with the particular top through a wash.
      if(sub==='top' && old)(d.patterns??={})[old]=p.appearance.pattern;
      const wear=d.folded??={};
      if(old&&!wash)wear[old]=d.age[sub]||0;
      d.age[sub]=wear[next]||0;
      delete wear[next];mark(d);
      return {wash:!!wash,pattern:d.patterns?.[next]||'plain'};
    },
    serialize:()=>structuredClone(state()),
    load(saved) {drawerState=saved?structuredClone(saved):null;mark(state());}
  };
}

const offDuty=n=>n.inside && n.at===n.home && !!n.home && !n.override && !n.life?.hospital &&
  !n.life?.collapsed && !n.driving && !n.onBus && !n.carried && !n.despawned && !n.life?.dead &&
  !['work','school'].includes(n.goalBlock?.kind);
// Hang coats and bags by the door. Keep outdoor kit intact for the trip out.
const indoor=new WeakMap();
export function visibleOutfit(n) {
  if(!offDuty(n))return n.look;
  if(n.homeLook)return n.homeLook;
  if(!n.look || !canShow(n.look,'top'))return n.look;
  const saved=indoor.get(n);
  if(saved?.source===n.look && saved.version===n.lookV)return saved.look;
  const look={...n.look,coat:null,apron:null,hat:null,scarf:null,bag:null};
  indoor.set(n,{version:n.lookV,source:n.look,look});
  return look;
}
function uniformLook(C,n,d,w) {
  const l={...n.look,outfit:null,coat:null,apron:null,vest:null,tie:null,hat:null,scarf:null,
    bag:null,sleeves:'long',legsKind:null,shortsLegs:null,skirt:null};
  const spare=[...w.spare,...d.clean];
  d.casual=['top','legs'].map(sub=>bestSpare(C,n,spare,sub)).filter(Boolean);
  for(const id of d.casual)dressNpc(l,id);
  return l;
}

export function residentLaundry(C,n,h,asleep) {
  if(!n?.look || !n.home || n.role==='story')return;
  const ctx=C.ctx,now=ctx.time.worldSeconds,w=C.wardrobe(n);
  const d=w.laundry??=drawer(n.id,npcSlotId(n.look,'top'),npcSlotId(n.look,'legs'));
  const home=offDuty(n), uniform=!canShow(n.look,'top');
  finish(d,now,home);
  if(!asleep && !n.life?.hospital && !n.life?.dead && h>0){
    const fabric=ctx.town?.possessions?.commerce?.house?.fabric(n)??1;
    for(const k of ['top','legs'])age(d,k,h*(n.speed>1.8?1.6:1)*fabric);
  }
  // Workwear is issued by the employer. Keep it separate from charity stock
  // and from casual clothes, including when loading a save mid-evening.
  const change=home&&!asleep&&!n.talkingToPlayer && !ctx.time.paused && !ctx.time.hold;
  if(uniform) {
    if(change && (!n.homeLook||dirty(d,'top')||dirty(d,'legs'))) {
      n.homeLook=uniformLook(C,n,d,w);n.lookV=(n.lookV||0)+1;
      if(dirty(d,'top')||dirty(d,'legs')){
        d.uniformUntil=now+cycle;d.age={};d.changed=now;
      }
    }else if(!home && n.homeLook){delete n.homeLook;n.lookV=(n.lookV||0)+1;}
    if(d.uniformUntil<=now)delete d.uniformUntil;
  } else if(change) {
    for(const k of ['top','legs']) {
      if(!dirty(d,k))continue;
      const old=w.worn[k]||npcSlotId(n.look,k);
      const options=[...w.spare,...d.clean];
      const chosen=bestSpare(C,n,options,k,old);
      const pile=w.spare.includes(chosen)?w.spare:d.clean,i=pile.indexOf(chosen);
      if(i<0 || !old || !dressNpc(n.look,pile[i]))continue;
      w.worn[k]=pile.splice(i,1)[0];n.lookV=(n.lookV||0)+1;
      queue(d,old,now,true);d.age[k]=0;d.changed=now;
    }
  }
  if(d.changed===now && d.announced!==now){
    d.announced=now;
    ctx.bus.emit('laundry:change',{npc:n.id,home:n.home});
    n.remember?.('Changed into clean clothes and put a wash on.',{kind:'routine',priority:'low',key:'laundry:'+ctx.time.day});
  }
  markResident(n,d);
}
export function markResident(n,d){
  n.dirtyClothes=dirty(d,'top')||dirty(d,'legs');
  n.dirtyFabric=(dirty(d,'top')?1:0)+(dirty(d,'legs')?2:0);
}
export function laundryStatus(C,n) {
  const d=C.wardrobe(n).laundry;
  if(!d)return null;
  const now=C.ctx.time.worldSeconds,loads=summary(d,now);
  return {changed:d.changed,clean:[...d.clean],loads,dirty:!!n.dirtyClothes,
    washing:loads.length>0 || d.uniformUntil>now,casual:!!n.homeLook};
}
