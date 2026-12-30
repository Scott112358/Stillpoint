import { isFree } from '../lives/ambitions-plan.js';
import { isOpen } from '../npc/schedule.js';
import { fmtH, makeU, DAY, OUTDOOR, hash } from './util.js';
import { contactable, closeRequest, readRequest, sendRequest } from './persistence-contact.js';

// This is a fresh invitation after a shared logistical problem. Never
// revive an unanswered invitation, an argument or a cancelled player date.
export function postponed(ctx,m,reason){
  const P=ctx.town?.agency?.persistence;
  if(!P||ctx.catchingUp||m.retry||!['reunion','date','catchup'].includes(m.event))return;
  const [host,peer]=m.ids.map(id=>ctx.npcs.get(id));
  if(!contactable(ctx,host,peer))return;
  const id='meet/'+m.id+'/'+m.day;
  return P.setback(host,{domain:'social',id,goal:'Find another time to meet',reason,
    code:'postponed',importance:m.event==='catchup'?2:3,until:ctx.time.worldSeconds+2*DAY,
    data:{peer:peer.id,group:m.id,event:m.event,place:m.place}});
}
function relationship(ctx,n,p,d){
  const soc=ctx.town.society;
  if(!contactable(ctx,n,p)||ctx.generations?.bonds?.get?.(n,p)?.hurt)return;
  if(d.event==='date')return soc.state.couples.some(c=>c.id===d.group&&c.stage==='dating'&&
    n.life.sweetheart===p.id&&p.life.sweetheart===n.id);
  if(d.event==='reunion')return !!ctx.generations?.bonds?.current(d.group);
  return d.event==='catchup';
}
export function free(ctx,n,start,id){
  const a=start-.5,b=start+1.5;
  const blocks=n.plan?.filter(x=>x.e>a&&x.s<b);
  return blocks?.length&&blocks[0].s<=a&&blocks.at(-1).e>=b&&blocks.every((x,i)=>
    isFree(x)&&(!i||blocks[i-1].e>=x.s))&&
    !n.life?.today?.youngCare&&!n.life?.collecting&&!n.life?.today?.pickup?.some(p=>p.s-.5<b&&p.s+1.5>a)&&
    !n._promise&&!n.tableRun&&!n.life?.foodDrop&&!ctx.commitments?.active?.(n)&&
    ctx.town.society.meetings.free(n.id,a,b,id);
}
function venue(ctx,place,h){
  const U=makeU(ctx);
  if(ctx.town.society.isClosed(place)||!U.placePos(place)||U.weather()==='storm')return false;
  if(OUTDOOR.has(place))return !U.wet();
  const weekday=(ctx.time.day-1)%7;
  return ['library','pub'].includes(place)&&[h,h+1.2].every(t=>isOpen(place,t,weekday===6,weekday));
}
export function meetingOptions(ctx,n,row){
  const d=row.data,p=ctx.npcs.get(d.peer);
  if(d.sent||!relationship(ctx,n,p,d)||(n.rel?.get(p.id)?.aff||0)<0)return [];
  const options=[];
  // Propose from my diary only. The other person consults theirs if and
  // when they read my message. Leave time for a reply and the journey.
  for(const place of new Set([d.place,d.place==='library'?'park':'library'])){
    for(const start of [10,12,14,15.5,17,19,20]){
      if(start<ctx.time.hour+1.75||!venue(ctx,place,start)||
        makeU(ctx).at(ctx.time.day,start+1.5)>=row.until||!free(ctx,n,start))continue;
      const original=place===d.place;
      options.push({action:original?'retry':'adapt',start,place,key:[ctx.time.day,start,place].join('/'),
        label:original?'Suggest another time at the same place':'Suggest a different meeting place'});
      break;
    }
  }
  return options;
}
export function inviteAgain(ctx,n,row,action){
  const q=meetingOptions(ctx,n,row).find(o=>o.action===action);
  if(!q)return {state:'blocked',text:'I couldn’t find another suitable time.'};
  const U=makeU(ctx),d=row.data,until=U.at(U.day(),q.start-.5);
  const record={host:n.id,id:row.id,place:q.place,start:q.start,day:U.day(),until};
  const line='Shall we try '+U.placeName(q.place)+' today at '+fmtH(q.start)+' instead? No worries if not.';
  d.sent=true;
  (ctx.town.society.state.rainChecks??=[]).push(record);
  sendRequest(ctx,record,n.id,d.peer,line,'outing',until);
  return {state:'started',text:'I suggested '+U.placeName(q.place)+' at '+fmtH(q.start)+' and waited for a reply.'};
}
export function replies(soc){
  const {ctx,state:S,U}=soc;
  if(!S.rainChecks?.length||ctx.time.paused||ctx.time.hold||ctx.catchingUp)return;
  const P=ctx.town.agency.persistence;
  S.rainChecks=S.rainChecks.filter(q=>{
    const row=P.pending(q.host,q.id),n=U.npc(q.host);
    if(!n||!row)return false;
    const d=row.data,p=U.npc(d.peer);
    if(row.domain!=='social'||row.state!=='started'||!d.sent)return false;
    const read=readRequest(ctx,q,q.replied?d.peer:q.host,q.replied?q.host:d.peer,'outing',q.until);
    if(read===undefined)return true;
    const stop=why=>{closeRequest(ctx,q);P.drop(n,q.id,why);return false;};
    if(!read||q.day!==U.day()||row.until<=U.now()||!relationship(ctx,n,p,d))return stop('We couldn’t confirm another time.');
    if(!q.replied){
      if(p.onPhone||p.chatWith||p.driving||p.carried||p.tableRun||p.override||p.talkingToPlayer||
        U.asleep(p)||p.life?.hospital||p.life?.collapsed||ctx.justice?.isHeld?.(p.id))return true;
      const aff=p.rel?.get(n.id)?.aff||0;
      const willing=aff>=0&&p.needs?.energy>=.25&&!(p.needs?.stress>.8)&&
        hash([p.id,q.id,'another time'])%100<55+aff+U.social(p)*16;
      closeRequest(ctx,q);
      q.yes=willing&&free(ctx,p,q.start)&&venue(ctx,q.place,q.start);
      q.replied=true;
      sendRequest(ctx,q,p.id,n.id,q.yes?'Yes, see you there at '+fmtH(q.start)+'.':'Sorry, I’ll pass this time.','outing',q.until);
      return true;
    }
    if(!q.yes)return stop('They declined. I left it there.');
    if((n.rel?.get(p.id)?.aff||0)<0||(p.rel?.get(n.id)?.aff||0)<0||
       !free(ctx,n,q.start)||!free(ctx,p,q.start)||!venue(ctx,q.place,q.start))
      return stop('The new arrangement no longer worked.');
    closeRequest(ctx,q);
    const m={id:d.group,day:q.day,start:q.start,place:q.place,event:d.event,ids:[n.id,p.id],
      arrivals:[],routed:[],together:[],credited:false,retry:{host:n.id,id:row.id}};
    S.sessions.push(m);
    for(const who of m.ids)U.remember(who,'We agreed to meet at '+U.placeName(q.place)+' at '+fmtH(q.start)+' instead.');
    return false;
  });
}
export function stillFree(ctx,m){
  if(!m.retry)return true;
  const [n,p]=m.ids.map(id=>ctx.npcs.get(id));
  const row=ctx.town.agency.persistence.pending(m.retry.host,m.retry.id);
  return !!row&&relationship(ctx,n,p,row.data)&&venue(ctx,m.place,m.start)&&
    [n,p].every(x=>m.routed.includes(x.id)||free(ctx,x,m.start,m.id));
}
export function finishMeeting(ctx,m,met){
  if(!m.retry)return;
  const {host,id}=m.retry,P=ctx.town.agency.persistence;
  if(met)P.resolve(host,id,'We spent time together after rearranging our plans.');
  else P.drop(host,id,'The second meeting fell through.');
}
