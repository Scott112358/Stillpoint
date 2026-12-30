import { roomTitle } from './circles.js';
import { villageName } from '../core/village-name.js';
// Research conversations are local encounters. Someone else's notes are
// never used as a route to find them. Both people can decline.
import { country } from '../core/countryside.js';
import { parcels } from '../core/woodland.js';
import { PLAN_PLACES } from '../npc/schedule.js';
import { isFree } from '../lives/ambitions-plan.js';
import { alert, contact } from '../minds/inquiry-site.js';
import { isAvailable } from './agency-actions.js';
import { open } from './agency-commerce.js';
import { offer } from './association-life.js';
import { habitatRisk } from './research-evidence.js';
import { researchLabel, setAim } from './research-goals.js';
import { hash, makeU } from './util.js';

const venues=new Set([...PLAN_PLACES,'hall',...Object.keys(country),...parcels.map(p=>p.id)]
  .filter(id=>!['home','vet','hospital','bank'].includes(id)));
const projects=(ctx,n)=>ctx.town?.agency?.of?.(n.id)?.research||[];
const active=s=>s?.phase!=='dormant'&&s?.interest>=15&&researchLabel(s.topic);
const scholarly=s=>s?.notes?.find(a=>!a.private&&!a.corrected&&!a.doubted&&
  ['seen','read','published'].includes(a.mode));
const experienced=(n,s)=>s.expertise>=40&&s.days>=4&&n.age>=18;
function available(ctx,n,U,planning=false){
  const h=ctx.time.hour,b=n?.plan?.find(b=>b.s<=h&&b.e>h);
  const home=planning&&n?.hidden&&n.inside&&n.at===n.home;
  return n?.role==='townsfolk'&&n.age>=18&&!ctx.catchingUp&&
    (isFree(b)||b?.act==='research')&&(home?ctx.npcs?.get?.(n.id)===n&&isAvailable(ctx,n):alert(ctx,n))&&
    !ctx.commitments?.busy?.(n)&&!n.tableRun&&!(n.life?.health<.4||n.needs?.energy<.18||n.needs?.hunger>.87)&&
    !n.chat&&!n.life?.today?.strike&&!n.life?.today?.holiday&&!n.life?.shift&&
    !n.carried&&!n.carrying&&!n.override&&!n.despawned&&!n.departed&&!(n.needs?.stress>=.8)&&
    !ctx.justice?.isHeld?.(n.id)&&!U.busy(n,h,h+.03)&&!U.asleep(n);
}

const today=(ctx,s,id)=>s.contacts?.some(c=>c.person===id&&
  ctx.time.worldSeconds-c.t<72000);
function willing(ctx,U,n,s,p){
  const affinity=U.aff(n.id,p.id);
  if(affinity<-5||s.socialDay===ctx.time.day||today(ctx,s,p.id)||!active(s)||!scholarly(s))return false;
  if(affinity<10&&n.traits?.some(t=>['shy','anxious'].includes(t))&&s.interest<60)return false;
  const inclination=ctx.town?.support?.bias(n,p,'mentoring')||0;
  return hash([n.id,p.id,s.id,U.day(),'share'])%100<35+s.interest+affinity+U.social(n)*14+inclination;
}

function encounter(ctx,n,s,U){
  if(!active(s)||!projects(ctx,n).includes(s)||!venues.has(n.at)||n.at===n.home||ctx.town?.land?.home?.(n.at)||!available(ctx,n,U)||!scholarly(s))return;
  for(const p of ctx.npcs?.list||[]){
    if(p===n||p.at!==n.at||p.at===p.home||!p.position||
      Math.hypot(p.position.x-n.position.x,p.position.z-n.position.z)>4)continue;
    if(!available(ctx,p,U)||!contact(ctx,n,p)||!contact(ctx,p,n)||!willing(ctx,U,n,s,p))continue;
    const other=projects(ctx,p).filter(a=>a.topic===s.topic&&willing(ctx,U,p,a,n))
      .sort((a,b)=>Number(b.id===s.id)-Number(a.id===s.id)||b.expertise-a.expertise)[0];
    if(other)return {p,other};
  }
}

export function meetingPlace(ctx,n,s){
  const U=makeU(ctx);
  if(!active(s)||s.socialDay===ctx.time.day||!available(ctx,n,U,true)||!scholarly(s))return;
  if(encounter(ctx,n,s,U))return n.at;
  if(!s.visits&&!s.readings)return;
  if(s.society){
    const g=ctx.town?.agency?.groups?.list?.().find(g=>g.id===s.society&&g.members.includes(n.id));
    if(g?.booking?.day===U.day()&&Math.abs(g.booking.start-U.hour())<.75&&open(ctx,'hall'))return 'hall';
  }
  // A shared reading hour brings interested people to a public place
  // without consulting anyone else's schedule, diary or live position.
  if(U.hour()>=14&&U.hour()<16&&open(ctx,'library'))return 'library';
}

const methods={
  birds:'compare the bird’s behaviour on different visits',
  wildlife:'tell a change in behaviour from a change in numbers',
  history:'check the date of a record before comparing it with a later one',
  architecture:'compare entrances and street frontages on a sketch',
  astronomy:'record the same part of the sky at different times',
  machinery:'trace a machine’s movement from one part to the next',
  economics:'compare unit prices for the same goods',
  politics:'distinguish a proposal from a decision'
};
function note(n,s,p,peer,event){
  const label=researchLabel(s.topic);
  const role=experienced(p,peer)&&peer.expertise>=s.expertise+15?'learner':
    experienced(n,s)&&s.expertise>=peer.expertise+15?'mentor':'peer';
  const text=role==='learner'?'A more experienced enthusiast showed me how to '+methods[s.topic]+'.':
    role==='mentor'?'I showed another enthusiast how to '+methods[s.topic]+'.':
    'I compared notes on '+label+' with another enthusiast.';
  return {event,mode:'discussed',source:p.id,about:[p.id],place:n.at,role,text};
}
function remember(ctx,n,s,p,note){
  const t=ctx.time.worldSeconds;
  s.peers=[p.id,...(s.peers||[]).filter(id=>id!==p.id)].slice(0,10);
  s.contacts=[{t,person:p.id,role:note.role,event:note.event,place:n.at},...(s.contacts||[])].slice(0,8);
}
// Called after appending either journal. Only the second append can find
// the other side of this lesson. An ordinary exchange between peers is mutual.
export function recogniseMentor(ctx,n,s,a){
  const support=ctx.town?.support;
  if(!support||a.mode!=='discussed'||!['learner','mentor'].includes(a.role))return;
  const p=ctx.npcs.get(a.source),learned=a.role==='learner';
  if(!p||!contact(ctx,n,p)||!contact(ctx,p,n)||n.at!==a.place||p.at!==a.place)return;
  if(!projects(ctx,p).some(other=>other.topic===s.topic&&other.notes?.some(m=>
    m.event===a.event&&m.t===a.t&&m.source===n.id&&m.role===(learned?'mentor':'learner'))))return;
  const from=learned?p:n,to=learned?n:p;
  support.give({id:a.event,from,to,kind:'mentoring',place:a.place,
    text:'Showed how to '+methods[s.topic]+'.',
    witnesses:ctx.npcs.list.filter(w=>w.at===a.place&&w.age>=18).map(w=>w.id)});
}
export function socialResearch(ctx,n,s,solved){
  const U=makeU(ctx),pair=encounter(ctx,n,s,U);
  if(!pair)return;
  const {p,other}=pair;
  const event=['discussion',s.topic,...[n.id,p.id].sort(),U.day()].join('/');
  if([s,other].some(a=>a.last>U.now()||a.keys?.includes(hash(event))||a.notes?.some(m=>m.event===event)))return;
  const mine=note(n,s,p,other,event),theirs=note(p,other,n,s,event);
  if(solved&&!solved(ctx,p,other,theirs))return;
  remember(ctx,n,s,p,mine);
  remember(ctx,p,other,n,theirs);
  U.bond(n.id,p.id,mine.role==='peer'?4:6);
  organise(ctx,n,s,p,other);
  return mine;
}

const clubs={
  birds:['Bird Club','Compare bird sightings and keep a shared watch list'],
  wildlife:['Wildlife Circle','Compare seasonal field notes and record local wildlife'],
  history:['History Circle','Check local stories against records and old photographs'],
  architecture:['Buildings Society','Sketch local buildings and investigate their history'],
  astronomy:['Astronomy Club','Compare observations of the night sky'],
  machinery:['Mechanics Club','Bring diagrams and share what we know about machines'],
  economics:['Economics Circle','Compare public prices and discuss the local economy'],
  politics:['Civic Forum','Discuss public proposals and listen to different views']
};
function founder(n,s){
  return s.interest>=50&&s.days>=3&&s.expertise>=26&&s.visits>=1&&
    (s.readings>=1||s.visits>=3)&&(!n.traits?.includes('shy')||s.interest>=75)&&
    hash([n.id,s.topic,'chair'])%100<s.interest+15;
}
function organise(ctx,n,s,p,other){
  const A=ctx.town?.agency?.groups;
  if(!A?.groups||!A.run||ctx.time.paused||ctx.time.hold)return;
  const pair=[[n,s],[p,other]];
  let g=A.groups.find(x=>x.researchTopic===s.topic);
  if(!g){
    pair.sort((a,b)=>b[1].expertise-a[1].expertise);
    const options=pair.filter(([who,project])=>founder(who,project));
    const lead=options.find(([,a])=>a.risk?.threat&&habitatRisk(ctx,a))||options[0];
    if(!lead||pair.some(([,a])=>a.days<2||a.interest<25||a.expertise<10))return;
    const [who,a]=lead;
    const conservation=['birds','wildlife'].includes(a.topic)&&a.risk?.threat&&habitatRisk(ctx,a);
    const [title,purpose]=conservation?['Habitat Society','Watch local habitats and raise concerns about proposed changes']:clubs[a.topic];
    // A village can use emoji or a longer name than the Hall accepts for a club.
    const name=roomTitle(villageName()+' '+title)||'Village '+title;
    const result=A.run(who,{kind:'found',name,purpose,
      tradition:'Open with a finding and a question for the next meeting',every:7,fund:'tea'},{source:'local'});
    if(result.status!=='done')return;
    g=A.groups.find(x=>x.id===result.group);
    if(!g)return;
    g.researchTopic=a.topic;
    g.researchEvent=conservation?a.risk.event:scholarly(a).event;
    a.society=g.id;
    A.record(who.id,result.text,{kind:'found',link:g.researchEvent,group:g.id});
  }
  const inviter=pair.find(([who])=>g.members.includes(who.id));
  if(!inviter||g.invites.length+g.members.length>=10)return;
  const [guest,project]=pair.find(entry=>entry!==inviter);
  if(g.members.includes(guest.id)||g.declined.includes(guest.id)||g.invites.some(i=>i.id===guest.id))return;
  if(project.interest<25||A.U.aff(inviter[0].id,guest.id)<0)return;
  offer(A,g,inviter[0].id,guest.id,true);
  project.society=g.id;
  A.record(inviter[0].id,'Offered an invitation to '+g.name+' in person.',{kind:'invite',person:guest.id,group:g.id});
}

export function researchAmbition(ctx,n,s){
  if(!active(s)||!n||n.age<18||n.life?.dead||n.departed||n.despawned||
    ctx.time.paused||ctx.time.hold||ctx.catchingUp)return;
  setAim(ctx,n,s);
}
