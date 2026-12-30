import { country } from '../core/countryside.js';
import { woodland } from '../rural/forestry.js';
import { adult, roomTitle } from './circles.js';
import { isFree } from '../lives/ambitions-plan.js';
import { estranged } from './estrangement.js';
import { atTill } from '../npc/checkout.js';
import { compare } from './personal-evidence.js';
import { makeU, OUTDOOR } from './util.js';
import { buy, contents, employ, employment, exchange, open, portable, pounds, price, purchases } from './agency-commerce.js';

export const actionGuide = 'Use {kind,...}. travel(place) walks then waits for arrival. buy(place,item) there from purchases. '+
  'talk(person,text), give(person,item), sell(person,item,amount,min?) need a nearby willing adult. Sell in pounds, min is your lowest counteroffer. '+
  'text(person,text) to contacts. Speak only for yourself (1–160 chars). book(title,day,start,guests) uses a hall slot and up to 9 contact IDs. '+
  'street(choice) for a listed doorstep action while home. Use the exact key from available.street. '+
  'apply(place,person) or hire(place,person) from jobs at the workplace, subject to agreement.';
const failed = text => ({status:'failed',text});
const done = text => ({status:'done',text});
const wait = text => ({status:'wait',text});
const places = ctx => [...new Set([...OUTDOOR,'townhall','library','church','bank',
  ...Object.keys(ctx.econ?.shops || {})])].filter(p=>ctx.layout?.place?.(p) || ctx.world?.interiors?.[p]).slice(0,40);
const live = (ctx,n) => !!n && n.role!=='story' && !n.despawned && !n.life?.dead &&
  n.id!=='player' && ctx.npcs?.get?.(n.id)===n;
const contacts = (ctx,n) => (ctx.phones?.contacts?.(n.id) || []).map(p=>p.id)
  .filter(id=>id!==n.id && !estranged(ctx,n,id) && live(ctx,ctx.npcs.get(id)) && ctx.npcs.get(id).age>=13 && ctx.phones.has(id)).slice(0,16);
const healthy = (ctx,n) => live(ctx,n) && !n.override && !n.onBus && !n.carried && !n.driving &&
  !n.chatWith && !n.talkingToPlayer && !n.life?.collapsed && !n.life?.today?.caring && !makeU(ctx).sick(n) && !ctx.justice?.isHeld?.(n.id);

export function free(ctx,n,until) {
  const h = ctx.time.hour, U = makeU(ctx);
  if (n.plan?.some(b=>b.e>h && b.s<until && b.act!=='agency' && !isFree(b))) return false;
  if (U.busy(n,h,until) || U.asleep(n,h) || ctx.town?.society?.reserved?.(n.id,h,until)) return false;
  return ctx.town?.gatherings?.free?.(n.id,h,until) !== false;
}
// Private interiors use the cutaway renderer. Hidden in the street view
// still counts as present only during the actual scheduled visit.
export function homeVisit(ctx,n) {
  const h=ctx.time.hour;
  return n.inside && ctx.rooms?.addresses?.has(n.at) &&
    n.plan?.some(b=>b.kind==='visit'&&b.act==='agency'&&b.place===n.at&&b.s<=h&&h<b.e);
}
export function isAvailable(ctx,n) {
  return healthy(ctx,n) && !ctx.time.paused && !ctx.time.hold && (!n.hidden || n.at===n.home && n.inside || homeVisit(ctx,n)) && free(ctx,n,ctx.time.hour+.01);
}
function beside(a,b) {
  return a!==b && !a.hidden && !b.hidden && a.at===b.at && !!a.inside===!!b.inside && !!a.position && !!b.position &&
    Math.hypot(a.position.x-b.position.x,a.position.z-b.position.z)<=4;
}
export function together(ctx,a,b) {
  return !!a && !!b && beside(a,b) && ctx.awareness?.canSee(a,b)!==false && isAvailable(ctx,a) && isAvailable(ctx,b);
}
function arrived(n,place) {
  return n.at===place && !n.hidden && !!n.settled && ((country[place]||woodland.has(place)||OUTDOOR.has(place)) ? !n.inside : !!n.inside);
}
function slots(ctx,n) {
  const hall = ctx.town?.society?.hall, list = [];
  if (!hall?.clerk?.(n.id)) return list;
  for (let day=ctx.time.day;day<=ctx.time.day+7 && list.length<6;day++) {
    if (hall.organised(n.id,day)) continue;
    const hours = hall.slots(day).filter(h=>hall.circles.free(n.id,day,h));
    for (const start of hours.slice(0,2)) list.push({day,start});
  }
  return list;
}

export function actionOptions(ctx,n) {
  const U = makeU(ctx), balance = U.balance(n.id), destinations = places(ctx);
  const nearby = U.list().filter(m=>m.age>=13 && together(ctx,n,m)).slice(0,8).map(m=>m.id);
  const numbers = ctx.phones?.has?.(n.id) ? contacts(ctx,n) : [];
  const jobs = adult(n) ? employment(U,n).filter(j=>j.kind==='apply' || U.npc(j.person)?.at===j.place).slice(0,6) : [];
  return {places:destinations, people:[...new Set([...nearby,...numbers,...jobs.map(j=>j.person)])],
    nearby,contacts:numbers,pocket:contents(ctx,n).slice(0,24),balance,
    street:ctx.town?.streets?.residents.options(n).filter(c=>c.key!=='pass'),
    purchases:adult(n)?purchases(ctx,destinations,balance,ctx.awareness?.room?.(n)):[],jobs,slots:adult(n)?slots(ctx,n):[]};
}

// Project model input onto named fields. In particular a model cannot supply
// a completed journey, receipt, previous response, owner or acceptance.
export function checkStep(ctx,n,raw) {
  if (!live(ctx,n) || !raw || typeof raw!=='object' || Array.isArray(raw)) return null;
  const {kind,place,item,person,amount,day,start,guests=[]} = raw;
  const social = kind==='talk' || kind==='text' || kind==='compare';
  if((social||kind==='give')&&estranged(ctx,n,person))return null;
  if (!(n.age>=(social?13:kind==='travel'?16:18))) return null;
  const other = id => typeof id==='string' && id!==n.id && live(ctx,ctx.npcs.get(id)) &&
    ctx.npcs.get(id).age>=(social?13:18);
  switch (kind) {
    case 'compare': {
      const {event}=raw;
      if(!other(person)||typeof event!=='string'||!event||!together(ctx,n,ctx.npcs.get(person)))return null;
      return ctx.minds?.knowledge?.list(n.id,{event}).some(a=>!a.private&&!a.corrected&&!a.doubted)?
        {kind,person,event}:null;
    }
    case 'street': {
      if(typeof raw.choice!=='string'||raw.choice==='pass')return null;
      const c=ctx.town?.streets?.residents.options(n).find(x=>x.key===raw.choice);
      if(!c||raw.place!==undefined&&raw.place!==n.home||raw.label!==undefined&&raw.label!==c.label)return null;
      const target=ctx.town.streets.items?.(n.home).find(i=>i.kind===c.key)?.id;
      if(raw.target!==undefined&&target!==raw.target)return null;
      return {kind,choice:c.key,label:c.label,place:n.home,...(target?{target}:{})};
    }
    case 'travel': return places(ctx).includes(place) && (adult(n) || OUTDOOR.has(place) || place==='library') ? {kind,place} : null;
    case 'buy': {
      if (!places(ctx).includes(place)) return null;
      const cost = price(ctx,place,item);
      return pounds(cost) && (amount===undefined || amount===cost) ? {kind,place,item,amount:cost} : null;
    }
    case 'give': return other(person) && portable(item) ? {kind,person,item} : null;
    case 'sell': {
      const min = raw.min===undefined ? amount : raw.min;
      return other(person) && portable(item) && pounds(amount) && pounds(min) && min<=amount ?
        {kind,person,item,amount,min} : null;
    }
    case 'talk': case 'text': {
      const text = typeof raw.text==='string' && raw.text.trim();
      if (!other(person) || !text || text.length>160 || /[<>\x00-\x1f]/.test(text)) return null;
      if (kind==='text' && (!ctx.phones?.has?.(n.id) || !contacts(ctx,n).includes(person))) return null;
      return {kind,person,text};
    }
    case 'book': {
      const title = roomTitle(raw.title), hall = ctx.town?.society?.hall;
      if (!title || !Number.isInteger(day) || !Number.isFinite(start) || !Array.isArray(guests) || guests.length>9 || new Set(guests).size!==guests.length ||
          !hall?.slots(day).includes(start) || hall.organised(n.id,day) || !hall.circles.free(n.id,day,start)) return null;
      const numbers = contacts(ctx,n);
      return guests.every(id=>numbers.includes(id) && adult(ctx.npcs.get(id))) ? {kind,title,day,start,guests:[...guests]} : null;
    }
    case 'apply': case 'hire':
      return employment(makeU(ctx),n).find(j=>j.kind===kind && j.place===place && j.person===person &&
        (raw.rate===undefined || raw.rate===j.rate) && (raw.job===undefined || raw.job===j.job)) || null;
    default: return null;
  }
}

// Only a validated project shift can supply a private address for a visit.
// Public travel actions still go through the destination list in checkStep.
export function travel(U,n,step,kind='leisure') {
  const {place} = step, ctx = U.ctx, h = U.hour();
  if (!open(ctx,place)) return failed('The destination is closed.');
  if (step.until!=null && (!(step.until>U.now()) ||
      !n.plan?.some(b=>b.act==='agency' && b.place===place && b.e>h)))
    return failed('The journey was interrupted.');
  if (arrived(n,place)) return done('Reached '+U.placeName(place)+'.');
  if (step.until!=null)return wait('On the way to '+U.placeName(place)+'.');
  const until = (country[place]||woodland.has(place)?[2.5,1.75,1.25]:step.kind==='read'?[2,1.5,1.25,.75,.45]:[1.25,.75,.45]).map(d=>h+d).find(end=>end<=23.9 && free(ctx,n,end));
  if (!until || !ctx.lives?.divert?.(n.id,{kind,place,from:h+.02,until,
    reason:'agency',tag:place==='townhall'?'queue':undefined})) return failed('No free time to get there.');
  step.until = U.at(U.day(),until);
  return wait('Set off for '+U.placeName(place)+'.');
}

// The save contains only a timestamp and eventual receipt. The promise touches
// only its own step. On load an interrupted request is never submitted twice.
const inFlight = new WeakSet();
// During a long clock step the network can mark a message as read before
// promise callbacks run. Keep only the actual outgoing envelope in memory.
const deliveries = new WeakMap();
function awaitReceipt(U,step,promise) {
  step.sent = U.now();
  inFlight.add(step);
  const finish = receipt => { step.receipt=receipt; inFlight.delete(step); };
  Promise.resolve(promise).then(finish,()=>finish(failed('The connection was lost.')));
  return wait('Waiting for a reply.');
}
function receipt(U,n,step) {
  if (step.kind==='book') {
    const hall = U.ctx.town?.society?.hall;
    const row = hall?.data.bookings.find(b=>b.host===n.id && b.title===step.title && b.day===step.day && b.start===step.start);
    if (row && (!step.receipt || step.receipt.id===row.id)) return done('Booked '+row.title+' · '+hall.when(row));
  }
  if (!step.receipt && deliveries.get(step)?.read) step.receipt=done('Read.');
  if (!step.receipt) return inFlight.has(step) && (U.ctx.catchingUp || U.now()-step.sent<8000) ? wait('Waiting for a reply.') : failed('Could not confirm a reply.');
  if (step.receipt.status==='failed') return failed(step.receipt.text);
  if (step.kind!=='text' || !live(U.ctx,U.npc(step.person))) return failed('Could not confirm the request.');
  U.remember(step.person,n.name+' texted me “'+step.text+'”.',{kind:'message',about:[n.id]});
  return done(U.name(step.person)+' read my message.');
}

export function runAction(ctx,n,step,plan) {
  if (!step || !live(ctx,n)) return failed('No longer available.');
  if (ctx.time.paused || ctx.time.hold) return wait('Time is paused.');
  const U = makeU(ctx);
  if (step.sent!=null && (step.kind==='text' || step.kind==='book')) return receipt(U,n,step);
  const s = checkStep(ctx,n,step);
  if (!s) return failed('Those details are no longer valid.');
  if (!isAvailable(ctx,n)) return failed('I’m unavailable.');
  const peer = U.npc(s.person);
  switch (s.kind) {
    case 'compare': return compare(ctx,n,peer,s.event);
    case 'street': return ctx.town.streets.residents.perform(n,s.choice,plan?.source==='model'?'model':'local')?
      done('At '+U.placeName(n.home)+' I chose to '+s.label+'.'):failed('Things changed on my doorstep.');
    case 'travel': return travel(U,n,step);
    case 'buy': {
      if(n.at!==s.place||!n.inside||n.hidden)return failed('I’m not inside the shop.');
      if(ctx.world?.interiors?.[s.place]?.till) {
        if(!open(ctx,s.place)||ctx.npcs.fireClosed?.(s.place))return failed('The shop is shut.');
        if(!n.settled || !atTill(ctx,n,s.place)) {
          if(n.goal?.kind==='checkout'&&n.settled||step.counter!=null&&U.now()-step.counter>=1200)
            return failed('I couldn’t reach the till.');
          step.counter??=U.now();
          return wait('Heading to the till at '+U.placeName(s.place)+'.');
        }
      }
      return arrived(n,s.place) ? buy(U,n,s) : failed('I’m not inside the shop.');
    }
    case 'give': case 'sell':
      return together(ctx,n,peer) ? exchange(U,n,peer,s) : failed('We’re not together and free.');
    case 'talk':
      if (U.aff(peer.id,n.id)<-20) return failed(peer.name+' did not want to talk.');
      if (!together(ctx,n,peer)) return {...failed('We couldn’t meet in person.'),code:'apart'};
      U.say(n.id,s.text,6);
      U.remember(peer.id,n.name+' said “'+s.text+'”.',{kind:'conversation',about:[n.id]});
      return done('Spoke to '+peer.name+' about “'+s.text+'”.');
    case 'text': {
      if (!ctx.phones.text) return failed('The phone is unavailable.');
      const network=ctx.phones.network, before=network?.seq;
      const sent=ctx.phones.text(n.id,peer.id,s.text,{kind:'agency',expireH:2});
      const msg=network?.inboxes?.get(peer.id)?.at(-1);
      if(msg && network.seq!==before && msg.from===n.id && msg.text===s.text && msg.meta.kind==='agency')
        deliveries.set(step,msg);
      return awaitReceipt(U,step,sent.then(r=>r?.read ? done('Read.') : failed('The message went unread.')));
    }
    case 'book': {
      const hall = ctx.town.society.hall;
      if (!hall.clerk(n.id)) return failed('The clerk is unavailable.');
      return awaitReceipt(U,step,hall.request(n.id,s.title,s.day,s.start,s.guests)
        .then(r=>r?.ok ? {id:r.booking.id} : failed(r?.text || 'Booking declined.')));
    }
    case 'apply': case 'hire': {
      // An owner can interview someone at the counter while on duty.
      const serving = s.kind==='apply' && peer.goalBlock?.kind==='work' && peer.goalBlock.place===s.place &&
        ctx.lives.staff?.(s.place)?.includes(peer) && healthy(ctx,peer);
      if (!arrived(n,s.place) || !arrived(peer,s.place) || !beside(n,peer) || !open(ctx,s.place) ||
          (!serving && !isAvailable(ctx,peer))) return failed('We couldn’t meet at work.');
      return employ(U,n,peer,s);
    }
    default: return failed('Unknown action.');
  }
}
