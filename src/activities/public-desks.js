import { villageText } from '../core/village-name.js';
import { fireWatch } from '../life/fire-watch.js';
import { visible } from '../player/desk-talk.js';

const workshops = [
  ['reading', 'Write a story starter', 'I finished a visitor’s story about the lost ferry ticket.'],
  ['art', 'Sketch a poster for the fair', 'I made my own school fair poster from the visitor’s sketch.'],
  ['sport', 'Design a team relay', 'I tried a new route for a relay in the playground.'],
  ['care', 'Plan a quiet corner', 'I helped plan a quiet spot in the hall for children who need a break.']
];
const stage = {called:'Call received', queued:'Waiting for a crew', turnout:'Turning out',
  enroute:'On the way', onscene:'On scene', return:'Returning to base'};
const close = {label:'Close',value:null};
const worker = (n, id) => n.at === id && n.inside && n.settled && n.goalBlock?.place === id &&
  n.goalBlock.kind === 'work' && !n.hidden && !n.despawned && !n.override && !n.talkingToPlayer &&
  !n.carried && !n.onBus && !n.life?.today?.off && !n.life?.dead && !n.life?.collapsed && !n.life?.hospital;

export function installPublicDesks(A) {
  const {ctx, say, state} = A, {time, player} = ctx;
  const dispatch = ctx.life?.dispatch;
  const choose = (title,text,options) => ctx.ui.showChoice({title,text,options,cancelable:true});
  const current = id => A.free() && !ctx.justice?.isHeld?.('player') &&
    !dispatch?.fx?.closed(id) && ctx.world.isIndoors(player.position.x,player.position.z,player.position.y) === id;
  const open = id => !ctx.town?.society?.isClosed?.(id) && ctx.econ?.inHours?.(id) !== false;
  const near = (f,r) => Math.hypot(player.position.x-f.x, player.position.z-f.z) <= r;
  function register(id,f,label,action,r=2.65) {
    const here = () => current(id) && near(f,r) && visible(ctx.world,player.position,f,r,f.id);
    A.reg({id:'public_'+id+'_'+f.id, pos:f, radius:r, priority:id==='school'?3:2,
      when:here, acts:()=>[{key:'E',label,run:()=>{
        if (!here()) return;
        if (time.paused) return say('Let time run to speak to someone here.');
        return action(()=>here() && !time.paused);
      }}]});
  }

  const teachers = () => ctx.npcs.list.filter(n =>
    ['teacher','headteacher'].includes(n.jobKey) && worker(n,'school'));
  const classList = () => ctx.npcs.list.filter(n => n.at === 'school' && n.inside && n.settled &&
    !n.hidden && !n.override && !n.despawned && !n.life?.dead && !n.life?.hospital && !n.life?.collapsed &&
    n.spot?.tag === 'desk' && n.goalBlock?.kind === 'school' && ['child','pupil'].includes(n.jobKey));
  const period = () => time.hour >= 9 && time.hour < 12 ? 12 :
    time.hour >= 12.75 && time.hour < 15.2 ? 15.2 : 0;
  async function school(here) {
    const title = villageText('Merrowby Academy · Reception');
    if (!open('school')) return say('Reception closed. Visit Monday to Friday, 08:00 to 16:15.',5);
    const staff = teachers(), pupils = classList();
    const teacher = staff.find(n=>n.jobKey === 'headteacher') || staff[0];
    if (!teacher) return say('No teacher is available. Please wait in the hall or call back later.',5);
    const room = staff.find(n=>n.jobKey === 'teacher' && pupils.some(p=>p.spot.room === n.spot?.room));
    const topic = pupils.find(n=>n.development?.lesson?.day === time.day)?.development.lesson.topic;
    const status = period() ? pupils.length + ' at their desks' + (topic ? ' · ' + topic : '') :
      time.hour < 9 ? 'Before lessons' : time.hour < 12.75 ? 'Lunch break' : 'Lessons have finished';
    const offered = state.schoolVisit === time.day;
    const ready = room && !offered && period() > time.hour + 1/3;
    const msg = offered ? 'Thanks for helping today. We welcome one workshop each school day.' :
      'Visitors stay in the hall. Teachers can share your work with a class during lessons, 09:00 to 12:00 and 12:45 to 15:12.';
    const opt = [{label:'View class work',value:'work',hint:'Anonymous examples from today’s project.'}];
    if (ready) opt.unshift({label:'Prepare a class workshop', value:'help',
      hint:'20 minutes · ' + room.name + ' will lead the session.'});
    const choice = await choose(title,teacher.name + ' · ' + status + '\n' + msg,[...opt,close]);
    if (!choice || !here()) return;
    if (choice === 'work') {
      const work = ctx.npcs.list.map(n=>n.development?.lesson).filter(p=>p?.day === time.day);
      return choose(work[0]?.topic || 'Class work',work.length ?
        [...new Set(work.map(p=>'“'+p.text+'”'))].slice(0,4).join('\n\n') :
        'The first projects go up here once a teacher has taught the morning class.',[close]);
    }
    const k = await choose('Class workshop',room.name + ' will offer your activity alongside the class project. Pupils choose whether to join.',
      workshops.map(([value,label])=>({value,label})));
    const activity = workshops.find(w=>w[0]===k);
    if (!activity || !here() || !teachers().includes(room) || !open('school') || !ready || state.schoolVisit === time.day) return;
    const day = time.day;
    const result = await ctx.ui.waitUntil(time.worldSeconds + 1200, {reason:activity[1]});
    if (!result?.reached || !here() || time.day !== day || !open('school') || !period() || !teachers().includes(room)) {
      return say('The session was interrupted. No workshop was recorded.');
    }
    const group = classList().filter(n=>n.spot.room === room.spot?.room);
    if (!group.length) return say('The class has left. Try again during lessons.');
    const joined = ctx.generations.childhood.workshop(group,room,k,activity[2]);
    state.schoolVisit = day;
    const outcome = joined ? joined + ' of ' + group.length + ' chose your activity.' : 'Everyone chose to carry on with the class project.';
    room.remember?.('The visitor prepared a workshop for my class. ' + outcome,
      {kind:'help',about:'player',rel:joined ? 3 : 1,key:'workshop:'+day});
    await choose('Workshop · ' + room.name,outcome + (joined ? '\n\n“' + activity[2] + '”' : ''),[close]);
  }

  // Use the very same incident as a witness or a 999 caller. The watch
  // never lights another fire or calls an engine out for an empty map pin.
  const fires = () => (dispatch?.fx?.fires || []).filter(f=>!f.out);
  const duty = () => fireWatch(ctx).filter(n=>n.settled);
  const findJob = fire => dispatch.jobs.find(j => j.fire === fire && j.stage !== 'done');
  const place = f => (f.placeId && villageText(ctx.layout.place(f.placeId)?.name)) || A.placeName(f);
  async function station(here) {
    const watch = duty(), person = watch[0];
    const live = dispatch.jobs.filter(j=>j.service === 'fire' && stage[j.stage]);
    const jobs = live.map(j=>stage[j.stage] + ' · ' + place(j.fire || j.at));
    const ready = state.watchKit && state.watchKit.until > time.worldSeconds;
    const text = (person ? person.name + ' · ' + watch.length + ' at the station' :
      'No one at the desk. Use the emergency intercom to reach control.') +
      '\n' + (jobs.join('\n') || 'No engines out.') + (ready ? '\nSpare kit packed for the next call.' : '') +
      '\nFor an emergency anywhere in town, call 999.';
    const choices = fires().filter(f=>!findJob(f)).map(f=>({label:'Report fire · '+place(f),value:f.id}));
    if (person && !ready && !fires().length && !live.length) choices.push({
      label:'Help pack spare kit',value:'kit',hint:'10 minutes with the crew · Faster turnout on this watch’s next call.'});
    const choice = await choose(villageText('Merrowby Fire Station'),text,[...choices,
      {label:'Watch log',value:'log',hint:'See which crews responded and what happened.'},close]);
    if (!choice || !here()) return;
    if (choice === 'kit' && person) {
      const change = time.hour < 8 ? 8 : time.hour < 18 ? 18 : 32;
      const until = time.worldSeconds + (change - time.hour) * 3600;
      if (time.worldSeconds + 600 >= until) return say('The watch is changing. Try again in a few minutes.');
      const result = await ctx.ui.waitUntil(time.worldSeconds + 600,{reason:'Packing spare kit with ' + person.first});
      if (!result?.reached || !here() || !duty().includes(person) || fires().length ||
          dispatch.jobs.some(j=>j.service==='fire'&&j.stage!=='done')) return say('Kit check interrupted. The crew will finish it.');
      state.watchKit = {until, by:person.id};
      person.remember?.('We packed the spare kit together at the station.',{about:'player',kind:'help',rel:2,key:'kit:'+until});
      return say('Spare kit packed. The next local engine can leave sooner before the watch changes.',6);
    }
    if (choice === 'log') {
      const log = [...live,...dispatch.done.slice().reverse().filter(j=>j.service === 'fire')].slice(0,4);
      return choose('Watch log',log.length ? log.map(j=>{
        const names = j.fireCrew?.map(id=>ctx.npcs.get(id)?.name).filter(Boolean).join(', ');
        return [place(j.fire || j.at),j.resolved || stage[j.stage],names || (j.mutual ? 'Bryncoed' : '')].filter(Boolean).join(' · ');
      }).join('\n\n') : 'No call-outs recorded since the watch started.',[close]);
    }
    const fire = fires().find(f=>f.id === choice);
    if (!fire || findJob(fire)) return say('Control has already dealt with this report.');
    const emergency = ctx.phones.emergency;
    const inc = emergency.incidents.find(i=>!i.closed && i.fire === fire) ||
      emergency.incident({kind:'fire', at:fire, fire, severity:1}, 'station');
    const caller = duty()[0];
    emergency.call999(caller?.id || 'player',{incident:inc});
    const job = findJob(fire);
    if (!job) return say('Report logged. No engine has been assigned yet.');
    caller?.remember?.('I took a fire report at the station for ' + place(fire) + '.',
      {kind:'help',about:'player',rel:3,key:'report:'+job.id});
    say((caller?.name || 'Control') + ' logged the fire at ' + place(fire) + '. ' + stage[job.stage] + '.',6);
  }
  for (const id of ['school','office','firestation']) {
    for (const f of ctx.world.interiors[id]?.furniture || []) {
      if (id === 'school' && f.kind === 'counter') register(id,{...f,x:f.x+0.8,z:f.z+0.75},'School reception',school,3.25);
      if (id === 'office' && ['counter','noticeboard'].includes(f.kind))
        register(id,f,'Calder & Finch · Work and vacancies',()=>ctx.pursuits.office());
      if (id === 'firestation' && ['workstation','noticeboard','hose'].includes(f.kind))
        register(id,f,'Fire reports and watch log',station,2.45);
    }
  }
}
