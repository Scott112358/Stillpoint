import { adult } from './circles.js';
import { hash } from './util.js';

// Keep a seat for every invitation still in transit. A visitor is never
// made a member or enrolled in another meeting by turning up.
export function freeSeats(booking) {
  return Math.max(0,10-booking.guests.filter(g=>['yes','sent','waiting','read'].includes(g.reply)).length);
}

const visitor = b=>b.guests.find(g=>g.id==='player' && g.visitor);
export function visitRoom(hall,id,join) {
  const b=hall.calendar().find(b=>b.id===id);
  if (!b?.visitors || b.host==='player' || hall.ctx.time.paused) return false;
  const guest=visitor(b);
  if (!join) {
    if (guest?.reply!=='yes') return false;
    if (guest.arrived) guest.reply='left';
    else b.guests.splice(b.guests.indexOf(guest),1);
    return true;
  }
  if (hall.closed() || guest || !freeSeats(b) || hall.ctx.justice?.isHeld?.('player')) return false;
  if (hall.calendar().some(o=>o.day===b.day && o.start===b.start &&
    o.guests.some(g=>g.id==='player' && g.reply==='yes'))) return false;
  b.guests.push({id:'player',reply:'yes',visitor:true});
  return true;
}

// A passing resident can read a public notice in person and make a
// decision. Keep a refusal private. An invitation always takes precedence.
export function readNotice(hall,b) {
  const {U,ctx}=hall,now=U.now();
  if(!b.visitors || b.ended || now<(b.nextCheck||0) || hall.closed() || !freeSeats(b))return;
  const until=U.at(b.day,b.start)-now;
  if(until<1800 || until>86400)return;
  b.nextCheck=now+120;
  const boards=ctx.activities?.spots?.boards;
  if(!boards?.length)return;
  const considered=b.considered??=[];
  for(const n of U.list()){
    if(!adult(n) || !n.position || n.hidden || n.inside || n.onBus || n.carried || n.driving ||
       n.talkingToPlayer || n.override || considered.includes(n.id) || b.guests.some(g=>g.id===n.id))continue;
    if(!boards.some(p=>Math.hypot(n.position.x-p.x,n.position.z-p.z)<3))continue;
    if(U.sick(n) || U.busy(n,U.hour(),U.hour()+.02) || ctx.justice?.isHeld?.(n.id))continue;
    considered.push(n.id);
    const chance=.12+U.social(n)*.35+Math.min(.25,U.aff(n.id,b.host)/150);
    if(hash([hall.s.state.variant,n.id,b.id,'visitor'])%100>=chance*100 ||
       !hall.circles.free(n.id,b.day,b.start,b.id))continue;
    b.guests.push({id:n.id,reply:'yes',visitor:true});
    U.remember(n.id,'I saw a notice for “'+b.title+'” and decided to go. '+hall.when(b),{kind:'meeting',key:b.id});
    if(!freeSeats(b))break;
  }
}
