import { isFree } from '../lives/ambitions-plan.js';
import { makeU, fmtH } from './util.js';
import { market, purchase, complete, list } from './commitment-goods.js';
import { tillPoint } from '../npc/checkout.js';

const marker=r=>'errand/'+r.id;
const current=(n,h)=>n.plan?.find(b=>b.s<=h&&b.e>h);
const ours=(n,r)=>n.plan?.find(b=>b.act===marker(r)&&b.place===r.place);
const atShop=(ctx,n,id)=>{
  if(n.id==='nell'&&n.override?.errand&&n.override.done){
    const d=ctx.world?.doorOf?.(id);
    if(n.override.counter===id){
      const p=n.position;
      return ctx.world.isIndoors(p.x,p.z,p.y)===id&&Math.hypot(p.x-n.override.x,p.z-n.override.z)<.8;
    }
    return !ctx.world?.interiors?.[id]&&n.override.place===id&&!!d&&Math.hypot(n.position.x-d.x,n.position.z-d.z)<.95;
  }
  if(n.at!==id||!n.inside||n.hidden||n.onBus||n.driving||n.carried||!n.position)return false;
  const p=n.position;
  const till=ctx.world?.interiors?.[id]?.till;
  if(till && (Math.hypot(p.x-till.x,p.z-till.z)>2.6 || n.nav?.gaveUp ||
     n.goal?.kind==='checkout'&&!n.settled))return false;
  return !ctx.world?.isIndoors||ctx.world.isIndoors(p.x,p.z,p.y)===id;
};

// Release only our own remaining visit. A changed rota, fire evacuation
// or a newer promise must never be overwritten after a pause or reload.
export function clearTrip(ctx,n,r){
  if(r.trip?.story&&n?.override?.errand===r.id){
    const dest=ctx.story?._story?.arc?.nellSpot?.();
    if(n.override.counter)n.exitVia=ctx.world.doorOf(r.place);
    if(dest&&!ctx.story.inScene&&!ctx.story.ending)n.setOverride({type:'goTo',x:dest.x,z:dest.z,
      returningErrand:ctx.time.worldSeconds+7200});
    else n.setOverride({type:'idle'});
  }
  const {hour,day}=ctx.time,b=n&&ours(n,r);
  if(b&&r.trip?.day===day&&b.e>hour){
    const previous=r.trip.returnTo;
    ctx.lives?.divert?.(n.id,{kind:previous.kind,place:previous.place,
      from:Math.max(hour,b.s),until:b.e,reason:'return/'+r.id});
  }
  delete r.trip;
}

// Walk through the public door, keeping the visitor in front of the
// till. Never target a staff point behind a counter or skip a wall.
function insideStop(ctx,n,r){
  const room=ctx.world.interiors?.[r.place],d=ctx.world.doorOf(r.place);
  if(!room||!d||Math.hypot(n.position.x-d.x,n.position.z-d.z)>.95)return;
  if(room.till){
    const p=tillPoint(ctx,n,r.place);
    if(!p)return;
    n.setOverride({type:'goTo',...p,counter:r.place,errand:r.id,direct:true});
    return true;
  }
  const sx=room.center.x-d.x,sz=room.center.z-d.z;
  const scale=Math.hypot(sx,sz);
  for(const distance of [2.4,1.8,1.25,.9]){
    const x=d.x+sx*distance/scale,z=d.z+sz*distance/scale;
    if(ctx.world.isIndoors(x,z,n.position.y)!==r.place||ctx.world.blocked(x,z,.32))continue;
    n.setOverride({type:'goTo',x,z,counter:r.place,errand:r.id,direct:true});
    return true;
  }
}

function obstacle(ctx,n,r){
  const U=makeU(ctx),h=U.hour(),b=current(n,h);
  if(U.sick(n)||n.life?.collapsed)return 'I’m unwell. I’ll try again when I’m better.';
  if(ctx.justice?.isHeld?.(n.id)||n._hzHold||n.override?.hazard||n.life?.holiday?.away)return 'I can’t travel just now.';
  if(n.life?.today?.caring||n.caringFor)return 'I’m looking after someone.';
  if(n.onBus||n.driving||n.carried)return 'I’m still travelling.';
  const meeting=ctx.phones?.plans?.openFor?.(n.id)?.some(x=>
    x.state!=='agreed'||(x.leaveAt??x.at)<=U.now()+1800);
  if(n._promise||n._arrHold>U.now()||meeting||n.tableRun)return 'I have an appointment to keep first.';
  if(n.override?.type==='follow')return 'I’ll go once we’ve said goodbye.';
  if(n.id==='nell'&&n.role==='story'){
    if(ctx.story?.prologueRunning||ctx.story?.inScene||ctx.story?.ending)return 'I need to finish what I’m doing first.';
    if(h<7||h>=23)return 'I’ll go after seven in the morning.';
    if(!r.started&&r.when==='home'&&h<19&&U.dayOf(r.created)===U.day())return 'I’ll stop at the shop on my way home this evening.';
    if(!n.override||n.override.type==='idle'||n.override.type==='goTo'&&
      (n.override.errand===r.id||n.override.done))return;
  }
  if(n.override)return 'I need to finish another commitment first.';
  if(b&&b.act!==marker(r)&&!b.act?.startsWith?.('return/promise_')&&!isFree(b)){
    const event=b.kind==='work'?'at work':b.kind==='school'?'at school':b.kind==='sleep'?'asleep':'busy';
    return 'I’m '+event+' until '+fmtH(b.e)+'.';
  }
}

function planVisit(ctx,n,r,shop){
  const U=makeU(ctx),h=U.hour(),b=current(n,h);
  if(n.id==='nell'&&n.role==='story'){
    if(!ctx.world?.doorOf?.(shop.place))return 'I can’t find the shop entrance.';
    r.place=shop.place;
    r.started??=U.now();
    r.trip={day:U.day(),from:h,until:Math.min(h+2.5,23),story:true};
    // Story residents have no daily rota. Walk to the public entrance
    // for collection, retaining normal doors, pathfinding and collision.
    n.setOverride({type:'goTo',place:r.place,errand:r.id});
    return;
  }
  if(!b||!isFree(b)&&!b.act?.startsWith?.('return/promise_')||!ctx.lives?.divert)return 'I haven’t got a free stretch in my day yet.';
  const next=n.plan.find(x=>x.s>=b.e);
  if(r.when==='home'&&!r.started){
    const home=x=>x?.place===n.home||x?.kind==='home'||x?.kind==='sleep';
    const later=n.plan.find(x=>x.s>h&&home(x));
    if(!home(b)&&!home(next)&&later)return 'I’ll go before I head home at '+fmtH(later.s)+'.';
    if(!home(b)&&home(next)&&b.e-h>1.75)return 'I’ll stop at the shop on my way home at '+fmtH(b.e)+'.';
    if(home(b)&&n.at===n.home&&n.plan.some(x=>x.s>h&&x.kind==='work'))return 'I’ll go on my way home from work.';
  }
  const until=Math.min(h+1.75,b.e,24);
  if(until-h<.4||U.busy(n,h,until)||ctx.town?.society?.reserved?.(n.id,h,until)||
    ctx.town?.gatherings?.free?.(n.id,h,until)===false)return 'I need a longer break to get there.';
  const from=h+.005;
  if(!ctx.lives.divert(n.id,{kind:'leisure',place:shop.place,from,until,reason:marker(r)}))
    return 'I couldn’t fit the visit into my day.';
  r.place=shop.place;
  r.started??=U.now();
  r.trip={day:U.day(),from,until,returnTo:r.when==='home'?{kind:'home',place:n.home}:{kind:b.kind,place:b.place}};
}

function candidates(ctx,n,r,planning=false){
  const rows=market(ctx),choices=[];
  const balance=ctx.econ.account(n.id)?.balance;
  const remaining=r.items.filter(x=>!x.collected);
  const needed=remaining.reduce((a,x)=>a+x.unit*x.qty,0);
  let reason='The shop looks closed. I’ll check again later.',rank=0;
  const note=(v,text)=>{if(v>rank){rank=v;reason=text;}};
  for(const line of remaining){
    for(const row of rows){
      if(line.id!==row.id||r.shop&&row.place!==r.shop)continue;
      if(!row.trading)continue;
      const local=atShop(ctx,n,row.place);
      // A villager can plan from price lists. Only a visit reveals the till
      // and stock. The actual sale repeats all checks.
      const inspect=local||n.role!=='townsfolk'||!ctx.town?.agency?.persistence;
      if(inspect&&!row.staffed){note(1,local?'Nobody is serving at '+row.title+'.':'I can’t confirm anyone is serving at '+row.title+'.');continue;}
      if(inspect&&!(row.stock>=line.qty)){note(2,row.title+(local?' is':' may be')+' short of '+row.name.toLowerCase()+'.');continue;}
      const total=+(needed+(row.price-line.unit)*line.qty).toFixed(2);
      if(!(balance>=total)){note(3,'I don’t have enough money for the remaining shopping.');continue;}
      if(r.limit!=null&&total+r.spent>r.limit+.001){note(4,'The price has gone over my budget. I’ll check again later.');continue;}
      const score=(!planning&&r.chosen===row.place?2000:0)+(local?1000:0)+(r.trip&&r.place===row.place?100:0)-
        (r.avoid?.place===row.place&&r.avoid.until>ctx.time.worldSeconds?50:0)-row.price;
      choices.push({line,row,score});
    }
  }
  choices.sort((a,b)=>b.score-a.score);
  return {pick:choices[0],choices,reason,problem:rank>0};
}

export function errandOptions(ctx,n,row){
  const r=ctx.commitments?.active(n),h=ctx.time.hour,b=current(n,h);
  if(!r||r.id!==row.data.promise||r.kind!=='shop'||r.status!=='blocked'||complete(r)||
    r.trip||r.deadline<=ctx.time.worldSeconds||obstacle(ctx,n,r)||!isFree(b)||b.e-h<.4)return [];
  const {choices}=candidates(ctx,n,r,true);
  if(!choices.length)return [];
  const same=choices.find(x=>!r.place||x.row.place===r.place);
  const other=r.place&&!r.shop&&choices.find(x=>x.row.place!==r.place);
  const options=[];
  if(same)options.push({action:'retry',key:same.row.place,label:'Use my free time to keep the shopping promise'});
  if(other)options.push({action:'adapt',key:other.row.place,label:'Try another shop within the agreed budget'});
  return options;
}

export function shopStep(C,n,r){
  const {ctx}=C,t=ctx.time,now=t.worldSeconds;
  function pause(why,delay=300,release=true){
    if(release)clearTrip(ctx,n,r);
    r.retry=now+delay;
    C.change(r,'blocked',why);
    if(!release||r.trip||ctx.catchingUp||n.role!=='townsfolk'||n.age<18||
        why.startsWith('I’ll go before')||why.includes('on my way home')||n.override?.type==='follow')return;
    delete r.chosen;
    ctx.town?.agency?.persistence?.setback(n,{domain:'promise',id:r.id,goal:'Keep my shopping promise',
      reason:why,code:'errand',importance:5,until:r.deadline,next:now+600,data:{promise:r.id}});
  }
  if(n.chatWith||n.talkingToPlayer)return;
  const why=obstacle(ctx,n,r);
  if(why)return pause(why,90,n.onBus||n.driving?false:true);
  if(r.trip&&(r.trip.day!==t.day||r.trip.until<=t.hour||
    (r.trip.story?n.override?.errand!==r.id:!ours(n,r)))){
    r.avoid={place:r.place,until:now+3600};
    return pause('I didn’t reach the counter in time. I’ll try another route.',180);
  }
  const {pick,reason,problem}=candidates(ctx,n,r);
  if(!pick)return pause(reason);
  const {line,row}=pick;
  if(r.trip&&r.place!==row.place){
    if(r.status!=='shopping'||problem)return pause(reason,30);
    // Different items on a list may always have needed different shops.
    clearTrip(ctx,n,r);
    r.retry=now+30;
    return C.change(r,'shopping','Next stop is '+row.title+' for '+list([line])+'.');
  }
  if(r.trip?.story&&n.override?.done&&n.override.place&&ctx.world.interiors?.[row.place]){
    if(!insideStop(ctx,n,r))return pause('I couldn’t get through the shop entrance.');
    r.retry=now+1;
    return;
  }
  if(atShop(ctx,n,row.place)){
    r.place=row.place;
    const error=purchase(ctx,n,r,line,row);
    if(error)return pause(error);
    delete r.chosen;
    const receipt='Bought '+list([line])+' at '+row.title+' for £'+line.paid.toFixed(2)+'.';
    C.change(r,complete(r)?'collected':'shopping',receipt+(complete(r)?' Ready to hand over.':' More to collect.'));
    if(complete(r))clearTrip(ctx,n,r);
    r.retry=now+1;
    return;
  }
  if(!r.trip){
    const problem=planVisit(ctx,n,r,row);
    if(problem)return pause(problem);
  }
  C.change(r,'travelling','Heading to '+row.title+' for '+list([line])+'.');
  r.retry=now+20;
}
