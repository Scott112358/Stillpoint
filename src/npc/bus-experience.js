const hour=3600;
const personal=(ctx,n)=>(ctx.minds?.knowledge?.list(n.id,{topic:'bus'})||[])
  .filter(a=>a.mode==='seen'&&!a.partial&&!a.corrected&&!a.doubted&&!a.conflict);
const timeSensitive=n=>n.traits?.some(t=>['careful','anxious','impatient'].includes(t));
const tired=n=>n.age>65||n.needs?.energy<.3;

// A passenger's outcome and a sighting of the bus are different facts.
// Neither gives away why it was delayed or whether the next one will run.
export function noticeBus(ctx,n,stop,version){
  const {time:t}=ctx,K=ctx.minds?.knowledge;
  if(!K||t.hold||t.paused||n.role!=='townsfolk'||!stop||!n.position||n.hidden||n.inside||
    n.departed||n.despawned||n.onBus||n.driving||n.carried||n.life?.dead||n.life?.hospital||n.life?.collapsed||
    Math.hypot(n.position.x-stop.x,n.position.z-stop.z)>(version==='missed'?16:12))return;
  const history=personal(ctx,n),today=history.filter(a=>a.day===t.day);
  if(today.length>=3||version==='arrived'&&today.some(a=>a.version==='arrived')||
    history.some(a=>a.place===stop.id&&t.worldSeconds-a.t<3*hour&&
      (a.version!=='arrived'||version==='arrived')))return;
  const at=stop.name||'the stop';
  const [text,reaction,valence]={
    missed:['The 7 pulled away from '+at+' just as someone approached the stop.',
      timeSensitive(n)?'I’d rather walk than risk missing it again.':'I’ll need to get to the stop earlier.',-.22],
    waited:['A half-hour wait at '+at+' ended without a ride on the 7.',
      tired(n)?'It was a long wait, but it’s a long walk too.':'I could have covered a fair distance on foot.',-.35],
    boarded:['The 7 picked up at '+at+'.',
      tired(n)?'That saved my legs.':'I’d try that stop again.',.25],
    arrived:['The 7 stopped at '+at+'.',
      timeSensitive(n)?'That’s one arrival. I’d still leave a bit of time.':'That could save me a walk.',.08]
  }[version];
  const event=['bus',stop.id,Math.floor(t.worldSeconds),version].join('/');
  K.record(n.id,{event,version,topic:'bus',kind:'transport',place:stop.id,mode:'seen',
    confidence:version==='arrived'?.86:.98,text,reaction,valence,about:[]});
}

// The usual trip options, time limits and random draw still apply. Only
// recent personal experience at the proposed boarding stop shifts the odds.
export function busPreference(ctx,n,stop){
  const a=personal(ctx,n).filter(a=>a.place===stop.id&&a.confidence>=.65)
    .sort((x,y)=>y.t-x.t)[0];
  if(!a)return;
  const age=(ctx.time.worldSeconds-a.t)/hour;
  if(age<0||age>=30)return;
  const weight={waited:-.34,missed:-.18,boarded:.17,arrived:.06}[a.version];
  if(!weight)return;
  const bias=weight<0?(timeSensitive(n)?1.2:tired(n)?.6:1):1;
  return {shift:weight*bias*a.confidence*(1-age/30),account:a.text,reaction:a.reaction,
    hoursAgo:Math.floor(age),confidence:a.confidence};
}
