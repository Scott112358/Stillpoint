import { hash, makeU, clamp } from './util.js';

// These are observations about earlier decisions, not a trait that grows
// every time the resident encounters the same obstacle.
function experience(people,row) {
  const similar=(people.setbacks||[]).filter(x=>x!==row&&x.domain===row.domain);
  return {
    worked:similar.find(x=>x.state==='done'&&x.attempts)?.action,
    failed:similar.find(x=>x.state==='dropped'&&x.attempts)?.action
  };
}
export function decide(ctx,n,r,row,actions){
  const {worked,failed}=experience(r,row);
  const U=makeU(ctx),needs=n.needs||{},now=U.now(),attempt=row.attempts;
  // Hunger is a reason to obtain food. When too depleted to go out, a
  // request from home can still be considered before resting.
  const hungry=row.domain==='groceries'&&needs.hunger>.76;
  const assisted=hungry&&actions.some(a=>a.action==='help');
  const low=needs.energy<.34||needs.stress>.73||(!hungry&&needs.hunger>.76);
  const urgent=row.until-now<7200;
  const social=U.social(n)===1||U.has(n,['friendly','chatty','kind']);
  const steady=U.has(n,['careful','bookish','stubborn','hardworking','patient']);
  const drive=clamp(47+row.importance*9+(steady?9:0)+(urgent?8:0)-attempt*13-
    row.deferrals*5-(low?35:0)+(worked?6:0)-(failed?7:0),6,97);
  function score(a){
    const adapted=a.action==='adapt'||a.action==='help';
    return (a.priority||0)+(worked===a.action?7:0)-(failed===a.action?5:0)+
      (adapted?3*attempt:3)-(attempt&&row.action===a.action?6:0)+
      (a.action==='help'&&social?6:0)+(a.action==='help'&&assisted&&low?14:0)+
      hash([n.id,row.id,attempt,a.action])%7;
  }
  const best=actions.slice().sort((a,b)=>score(b)-score(a))[0];
  const roll=hash([n.id,row.id,attempt,row.deferrals,row.since])%100;
  const rest=low&&!assisted&&!(urgent&&row.importance>=4);
  const fallback=rest?'rest':best&&roll<drive?best.action:
    attempt+row.deferrals>=2&&roll>drive+8?'drop':'defer';
  const options=Object.fromEntries(actions.map(a=>[a.action,a.label]));
  if(low)options.rest='Leave this alone until I have more energy.';
  options.defer='Keep this in mind for a later free moment.';
  options.drop='Stop pursuing this idea.';
  // Avoid sharing the text of a dispute, any promise, contact details,
  // costs, circumstances of illness or the journal with the provider.
  return {options,fallback,
    instructions:'Choose what to do after an obstacle. Allow other commitments, consent and rest. No outcome is guaranteed.',
    state:{area:row.domain,importance:row.importance,obstacle:row.code||'setback',
      attempts:attempt,delays:row.deferrals,energy_low:!!low,time_short:urgent,
      tried_before:row.action||'none',earlier_success:worked||'none',
      earlier_setback:failed||'none',determination:drive}};
}

export function interruption(ctx,n,p,act){
  const U=makeU(ctx),t=ctx.time,b=U.blockAt(n,t.hour);
  if(n.life?.today?.caring)return ['care','Someone needed my care.'];
  if(n.life?.hospital||n.life?.collapsed||n.life?.health<.4||U.sick(n))
    return ['health','I had to look after my health.'];
  if(n.needs?.energy<.18)return ['energy','I was too tired to carry on.'];
  if(n.needs?.hunger>.87)return ['hunger','I needed something to eat.'];
  if(n.life?.holiday?.away||n.departed)return ['away','I was away.'];
  if(n._promise||ctx.commitments?.busy?.(n))return ['promise','I had a commitment to keep.'];
  if(n.tableRun||b?.kind==='work')return ['work','I was needed at work.'];
  if(b?.kind==='school')return ['school','I had to be at school.'];
  if(b?.kind==='sleep')return ['sleep','It was time to sleep.'];
  if(n.override?.hazard||n.carried||ctx.justice?.isHeld?.(n.id))return ['safety','I couldn’t continue safely.'];
  if(n.onPhone||n.talkingToPlayer||n.chatWith)return ['conversation','I was in a conversation.'];
  if(n.override)return n.override.type==='sit'?['seated','I sat down for another activity.']:
    ['diverted','Another activity took me away.'];
  if(t.worldSeconds>=p.until)return n.onBus||n.driving?['transit','My time ran out in transit.']:
    p.since!=null?['short','I needed longer at the destination.']:
    ['journey','My free time ended before I was ready.'];
  if(ctx.catchingUp)return ['away','I couldn’t finish while time moved on.'];
  if(b?.act!==act||b.place!==p.place)return ['schedule','My plans changed.'];
  if(ctx.town?.society?.reserved?.(n.id,t.hour,t.hour+.01)||
    ctx.town?.gatherings?.free?.(n.id,t.hour,t.hour+.01)===false)
    return ['meeting','I had a meeting to attend.'];
  return ['unavailable','The visit was no longer possible.'];
}
