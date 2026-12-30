// What one person can see and hear going on around them right now: fires, someone collapsed, sirens, 999 already
// rung or not, the fire crew at work. mind.js puts this in every prompt (dialogue, Read the moment, overheard
// exchanges) so nobody stands next to a burning bakery asking "what's happening?". Plain facts, nearest first.
// Also `can999(npc)`: whether this person could ring 999 / radio it in right now, and `emergencyFor(npc)`: the
// nearest thing worth ringing about (used by the call_999 dialogue action and the offline fallback).

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const howFar = (d) => (d < 12 ? 'right next to you' : d < 35 ? 'just across the road from you' : d < 80 ? 'up the street from you' : 'a way off, but you can see it');
const SVC = { fire: 'the fire brigade', ambulance: 'an ambulance', police: 'the police' };

// Dispatch records aren't public. A caller knows their request. Someone
// standing beside the vehicle can see the crew, but not the call log.
function response(ctx,n,inc,fire){
  const jobs=ctx.life?.dispatch?.jobs||[];
  return jobs.find(j=>j.stage!=='done'&&j.stage!=='return'&&
    (fire?j.fire===fire:inc.id&&j.incident===inc.id)&&
    (j.caller===n.id||j.fireCrew?.includes(n.id)||j.stage==='onscene'&&j.v&&
      ctx.awareness?.canSee?.(n,{position:j.v},undefined,14)));
}

function incidentView(sys,n,inc){
  if(inc.kind==='fire'||inc.npc===n.id||dist(n.position,inc.at)>45)return;
  const {ctx}=sys,job=response(ctx,n,inc);
  const patient=inc.npc&&sys.byId.get(inc.npc);
  const target=patient||{position:inc.at,inside:inc.indoors,at:inc.home};
  // A call about an earlier crime doesn't create a visible crime at that spot.
  if(inc.source==='call'||inc.source==='player'||inc.npc&&(!patient||patient.life?.hospital||
    dist(patient.position,inc.at)>4)||inc.indoors&&(!n.inside||inc.home&&inc.home!==n.at)){
    if(job)return {job};
    return;
  }
  const medical=['medical','collapse','fall'].includes(inc.kind);
  const sight=inc.kind==='theft'?5:14;
  const recent=ctx.time.worldSeconds-inc.t<=15;
  const mode=ctx.awareness?.sense?.(n,target,{sight,detail:sight,hearing:recent?6:0});
  const witnessed=inc.passengers?.includes(n.id)||medical&&patient&&
    ctx.minds?.knowledge?.list(n.id,{topic:inc.kind}).some(a=>a.t===inc.t&&a.mode==='seen'&&
      !a.partial&&!a.corrected&&a.about.includes(patient.id));
  if(mode!=='seen'&&!witnessed){
    if(job)return {job};
    if(mode==='heard')return {partial:'You heard a noise nearby. The cause is unclear.'};
    if(mode==='glimpse')return {partial:medical?'You glimpsed someone on the ground.':'You caught a glimpse of a disturbance.'};
    return;
  }
  const who=patient&&mode==='seen'&&n.rel?.has(patient.id)?patient.name:'Someone';
  if(mode!=='seen')return {job,detail:'You saw someone go down'};
  return {job,detail:medical?who+' is down':who+' appears to be in trouble ('+inc.kind+')'};
}

function fireView(sys,n,f){
  const {ctx}=sys,H=sys.hazard?.active?.get(f.placeId);
  const mine=!!f.placeId&&(n.hazard?.place===f.placeId&&n.hazard.role!=='watch'||
    n.rescued?.place===f.placeId&&n.rescued.at>=(f.startedAt??0));
  const job=response(ctx,n,null,f);
  const target={position:f.door||f};
  const visible=ctx.awareness?.sense?.(n,target,{sight:45,detail:45})||
    H?.seen?.has(n)&&ctx.awareness?.canSee?.(n,target,undefined,45);
  if(mine||job||visible)return {mine,job,visible};
}

export function sceneFor(sys, npc) {
  const ctx = sys.ctx, me = npc.position, lines = [];
  // carried out of a fire while time was stopped (story/events/fire.js): what they lived through, for the rest of the day
  const R = npc.rescued, now = ctx.time?.worldSeconds ?? 0;
  if (R && now - R.at < 8 * 3600) {
    const mins = Math.round((now - R.at) / 60);
    lines.push(`WHAT JUST HAPPENED TO YOU (${mins < 2 ? 'moments ago' : mins < 90 ? `${mins} minutes ago` : 'earlier today'}): ${sys.placeName(R.place)} caught fire with you inside. ${R.text}${R.player ? ' The stranger in front of you was right there when you came to.' : ''} You are still shaken.`);
  }
  // fires (a burning building or an open fire), plus what's being done about it
  for (const f of fires(ctx)) {
    const d=dist(me,f),view=fireView(sys,npc,f);
    if(!view){
      if(!f.out&&d<20)lines.push('You can smell smoke nearby.');
      continue;
    }
    const {mine,job,visible}=view;
    const name = f.placeId ? sys.placeName(f.placeId) : null;
    if(!visible&&!mine){
      lines.push('The fire brigade have been called'+(name?' to '+name:'')+'.');
      continue;
    }
    let s = f.out ? `${name || 'A fire'} ${name ? 'has just been on fire' : 'was burning'} ${howFar(d)}; it's out now, the front blackened and still smoking.`
      : `${name ? `${name} is ON FIRE` : 'A fire is burning'} ${howFar(d)} (about ${Math.round(d)} m): flames${f.kind === 'building' ? ' through the front and roof' : ''}, thick black smoke, people shouting.`;
    if (mine) s = f.out ? `You got out of ${name} when it caught fire; it's out now.` : `${npc.rescued ? `${name} is still burning` : `You've just got out of ${name}, which is on fire${npc.hazard?.role === 'staff' ? ' (you work there)' : ''}`}, ${howFar(d)}. You are shaken and coughing.`;
    if(!f.out&&job)s+=' The fire brigade have been called.';
    if (!f.out && d<20 && visible && f.story === 'fire' && storyTrapped(ctx)) s += ' Someone is shouting that people are still inside.';
    lines.push(s);
  }
  // someone collapsed or hurt nearby (open 999 incidents), not counting the fires above
  for (const inc of incidents(ctx)) {
    const view=incidentView(sys,npc,inc);
    if(!view)continue;
    const {partial,detail,job}=view;
    const status=job?'A call has been made for '+SVC[job.service]+'.':'';
    lines.push(partial||[detail&&detail+' '+howFar(dist(me,inc.at))+'.',status].filter(Boolean).join(' '));
  }
  // sirens and emergency vehicles you can hear or see (not ones already described at a fire)
  const D = ctx.life?.dispatch; const near = [];
  for (const j of D?.jobs || []) { const v = j.v; if (!v || j.stage !== 'enroute') continue; const d = Math.hypot(v.x - me.x, v.z - me.z); if (d < 160) near.push(`${j.service === 'fire' ? 'a fire engine' : j.service === 'ambulance' ? 'an ambulance' : 'a police car'} (${d < 40 ? 'right by you' : 'getting closer'})`); }
  if (near.length && !lines.some((l) => /fire engine is/.test(l))) lines.push(`Sirens: ${near.slice(0, 2).join(', ')}.`);
  return lines.slice(0, 3).join('\n');
}

// can this person call it in right now? (a police officer or paramedic on duty has a radio; anyone else a phone)
export function can999(npc) {
  if (!npc || npc.hidden || npc.role === 'story') return null;
  if (/police|pcso/i.test(npc.jobKey || '') && ['work', 'patrol'].includes(npc.goalBlock?.kind)) return 'radio'; // on duty
  if (npc.age < 9) return null;
  return 'phone';
}
// the nearest thing worth calling about, and which service
export function emergencyFor(sys, npc, service) {
  const ctx = sys.ctx, me = npc.position;
  const choices=[],open=incidents(ctx);
  if(!service||service==='fire')for(const f of fires(ctx)){
    if(f.out||dist(me,f)>160)continue;
    const view=fireView(sys,npc,f);
    if(view)choices.push({service:'fire',kind:'fire',fire:f,at:{x:f.x,z:f.z},placeId:f.placeId,
      inc:open.find(i=>i.fire===f),knownCall:!!view.job});
  }
  for(const inc of open){
    if(inc.kind==='fire'||service&&!inc.services.includes(service))continue;
    const view=incidentView(sys,npc,inc);
    if(!view?.detail)continue;
    const requested=service||inc.services.find(s=>!inc.called.includes(s))||inc.services[0];
    choices.push({inc,service:requested,at:inc.at,kind:inc.kind,knownCall:view.job?.service===requested});
  }
  const rank=e=>dist(me,e.at)+(e.knownCall||e.inc?.called.includes(e.service)?200:0);
  return choices.sort((a,b)=>rank(a)-rank(b))[0]||null;
}

function fires(ctx) {
  const out = (ctx.life?.dispatch?.fx?.fires || []).filter((f) => !f.out || (f.outT ?? 0) < 600);
  return out.sort((a, b) => (a.out ? 1 : 0) - (b.out ? 1 : 0));
}
function incidents(ctx) { return (ctx.phones?.emergency?.incidents || []).filter((i) => !i.closed); }
function storyTrapped(ctx) {
  try { const ev = ctx.story?.events?.live?.().find((e) => e.def?.id === 'fire'); return !!ev && ev.state === 'live' && (ev.data?.people || []).some((a) => !a.saved); } catch { return false; }
}
