import { DAY,makeU,OUTDOOR,hash } from './util.js';
import { free,isAvailable } from './agency-actions.js';
import { open } from './agency-commerce.js';
import { isOpen } from '../npc/schedule.js';
import { isFree } from '../lives/ambitions-plan.js';
import { apologyOption,apologise,readApology } from './estrangement.js';
import { closeRequest } from './persistence-contact.js';

const indoor=place=>place==='cafe'||place==='library';
const venue=place=>OUTDOOR.has(place)||indoor(place);
function inside(ctx,n,place){
  const p=n.position;
  return n.inside&&p&&ctx.world?.isIndoors?.(p.x,p.z,p.y)===place;
}
export function sharedVenue(ctx,a,b,place){
  if(!venue(place)||a.at!==place||b.at!==place)return false;
  return indoor(place)?inside(ctx,a,place)&&inside(ctx,b,place):!a.inside&&!b.inside;
}
function accessible(ctx,place,h){
  const site=ctx.layout?.place?.(place);
  if(!site||!venue(place)||ctx.npcs?.fireClosed?.(place)||ctx.town?.society?.isClosed?.(place))return false;
  if(!indoor(place))return true;
  const wd=(ctx.time.day-1)%7;
  return site.entrance&&ctx.world?.interiors?.[place]&&typeof ctx.world.isIndoors==='function'&&
    open(ctx,place)&&isOpen(place,h,wd===6,wd);
}

// The age clock is continuous when the player changes the length of a
// village year. Older saves without a date use ordinary calendar years.
function opportunity(ctx,n,row,loss){
  const t=ctx.time.worldSeconds,days=(t-loss.t)/DAY;
  const calendar=ctx.generations?.s;
  const known=Number.isFinite(loss.year)&&Number.isFinite(calendar?.years);
  const rate=known?calendar.rate||365:365;
  const elapsed=known?calendar.years-loss.year:days/365;
  const anniversary=Math.floor(elapsed+1e-7);
  if(anniversary===0)return days<=21&&loss.visited==null?0:null;
  if(anniversary<1||loss.lastYear===anniversary||
     (elapsed-anniversary)*rate>=Math.min(7,Math.ceil(rate/10))||
     (t-loss.visited)/DAY<Math.max(10,Math.min(90,rate*.6)))return null;
  const interest=Math.max(8,42+row.importance*.45+(loss.familiar?12:0)-4*(anniversary-1));
  return hash([n.id,row.person,loss.t,anniversary])%100<interest?anniversary:null;
}

// Called alongside the surviving relative’s first-hand notification. Never
// infer a death from a missed appointment or from a census entry disappearing.
export function knownLoss(ctx,n,peer,relation){
  const A=ctx.town?.attachment;
  if(!A||!peer.life?.dead||n.life?.dead||n.age<18||peer.age<18||n===peer)return;
  const before=A.list(n).find(r=>r.person===peer.id);
  if(before?.loyalty?.loss||!before&&relation!=='partner')return;
  const routine=[before?.pattern,before?.extra].find(p=>p?.interval&&p.kind==='regular'&&
    venue(p.place)&&!!p.inside===indoor(p.place));
  const meeting=before?.history?.find(e=>e.kind==='contact'&&['visit','chat','help'].includes(e.context)&&OUTDOOR.has(e.place));
  const place=[routine?.place,before?.loyalty?.sharedPlace,meeting?.place].find(venue);
  const row=A.change(n,peer,'grieving','I heard that '+peer.first+' died. I miss them.');
  if(!row)return;
  const state=row.loyalty??={};
  if(state.letter)closeRequest(ctx,state.letter);
  delete state.letter;delete state.rift;
  const t=ctx.time.worldSeconds;
  state.loss={name:peer.first,relation,place,t,visits:0,year:ctx.generations?.s?.years,
    familiar:!!routine,quietAt:t+21*DAY};
  row.next=ctx.time.worldSeconds+DAY;
}

const paused=ctx=>ctx.catchingUp||ctx.time.hold||ctx.time.paused;
const gone=(ctx,row)=>{
  const p=ctx.npcs.get(row.person);
  return !p||p.life?.dead;
};
const fit=(ctx,n)=>!paused(ctx)&&ctx.npcs.get(n.id)===n&&n.age>=18&&!n.life?.dead&&
  !n.despawned&&!n.departed&&!n.life?.hospital&&!n.life?.collapsed&&!n.life?.today?.caring&&
  !n.life?.today?.sick&&!n.override&&!n.onPhone&&!n.onBus&&!n.driving&&!n.carried&&
  !n.talkingToPlayer&&!n.chatWith&&!n.tableRun&&!n._promise&&!n.life?.foodDrop&&!n.life?.supportVisit&&
  !ctx.justice?.isHeld?.(n.id)&&!ctx.commitments?.busy?.(n);
function windowFor(ctx,n,row){
  const loss=row.loyalty?.loss,h=ctx.time.hour,t=ctx.time.worldSeconds;
  if(row.phase!=='grieving'||!loss?.place||loss.walk||opportunity(ctx,n,row,loss)==null||
    !gone(ctx,row)||t<loss.t+DAY||h<8||h>19||loss.retry>t||!fit(ctx,n)||
    n.needs?.energy<.3||n.needs?.hunger>.8||!accessible(ctx,loss.place,h)||
    ctx.world?.weather==='storm'||n.life?.today?.expecting?.until>t||
    !isAvailable(ctx,n)||!ctx.lives?.divert)return;
  const b=makeU(ctx).blockAt(n,h);
  if(!isFree(b))return;
  const until=Math.min(h+1.75,b.e);
  if(until<h+1||!accessible(ctx,loss.place,until)||!free(ctx,n,until)||n.life.today?.pickup?.some(p=>p.s-.5<until&&p.s+1>h)||
      n.life.acts?.some(x=>x.e>h&&x.s<until&&(x.eat||x.cook)))return;
  return until;
}
export function loyaltyOptions(ctx,n,row){
  if(!fit(ctx,n))return [];
  if(windowFor(ctx,n,row)){
    const loss=row.loyalty.loss,year=opportunity(ctx,n,row,loss);
    return [{action:'remember',key:[loss.place,loss.t,year].join('/'),label:year?
      'Spend a quiet moment at a familiar place around the anniversary.':'Spend a little time at a public place we shared.'}];
  }
  const option=apologyOption(ctx,n,row);
  return option?[option]:[];
}
const blocked=()=>({state:'blocked',text:'I left it for another day.'});
export function tryLoyalty(ctx,n,row,action){
  if(!fit(ctx,n)||!ctx.town.attachment.list(n).includes(row))return blocked();
  if(action==='reconcile')return apologise(ctx,n,row)||blocked();
  if(action!=='remember')return blocked();
  const until=windowFor(ctx,n,row);
  if(!until)return blocked();
  const loss=row.loyalty.loss,U=makeU(ctx),from=U.hour()+.02;
  if(!ctx.lives.divert(n.id,{kind:'leisure',place:loss.place,from,until,reason:'remembering'}))return blocked();
  loss.walk={from,until:U.at(U.day(),until),year:opportunity(ctx,n,row,loss)};
  return {state:'started',text:'I made time to go back to '+U.placeName(loss.place)+'.'};
}
export function tickLoyalty(ctx,n,row){
  if(paused(ctx))return;
  if(row.loyalty?.letter)readApology(ctx,n,row);
  const loss=row.loyalty?.loss,w=loss?.walk;
  if(!w)return;
  const A=ctx.town.attachment,U=makeU(ctx),t=U.now(),b=U.blockAt(n,U.hour());
  if(t>=w.until||row.phase!=='grieving'||!gone(ctx,row)||b?.act!=='remembering'||
     b.place!==loss.place||!fit(ctx,n)||ctx.world?.weather==='storm'||!accessible(ctx,loss.place,U.hour())){
    delete loss.walk;
    loss.retry=t+3*DAY;
    A.outcome(n,row,'missed','I didn’t get that quiet moment after all.');
    return;
  }
  if(n.hidden||n.extHidden||!n.settled||n.at!==loss.place||
      (indoor(loss.place)?!inside(ctx,n,loss.place):n.inside)){delete w.since;return;}
  if(t-w.last>650)delete w.since;
  w.last=t;w.since??=t;
  if(t-w.since<600)return;
  delete loss.walk;
  loss.visits=(loss.visits??(loss.visited?1:0))+1;
  loss.visited=t;loss.lastYear=w.year??0;
  const text=w.year?'I went back to '+U.placeName(loss.place)+' around the anniversary and remembered '+loss.name+'.':
    'I spent a while at '+U.placeName(loss.place)+'. I kept thinking about the time I spent there with '+loss.name+'.';
  A.outcome(n,row,'remembered',text);
  U.remember(n.id,text,{kind:'attachment',priority:w.year?'normal':'high',valence:w.year?0:-.15,about:[row.person]});
}
