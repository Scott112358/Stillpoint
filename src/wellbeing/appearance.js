import { hashString } from '../core/rng.js';
import { DAY } from '../core/time.js';

// Dates are on the village clock. The extra years in the stillness are mental.
const sites=['cheek','brow','temple'];
const beards={none:0,stubble:1,tache:0,beard:2};
const dayOf=t=>Math.floor(t/DAY)+1;
const ageOf=(n,p,t)=>n===p?(t.ageYears??24):(n.bioAge??((n.age||0)+Math.max(0,t.worldElapsed||0)/DAY/365));
const canGroom=n=>n.inside&&n.at===n.home&&n.home&&!n.override&&!n.talkingToPlayer&&
  !n.life?.hospital&&!n.life?.dead&&!n.life?.collapsed&&!n.carried&&!n.despawned&&!n.driving&&!n.onBus&&
  !['work','school','sleep'].includes(n.goalBlock?.kind);

export function createAppearance(ctx,get) {
  const {player:p,time:t}=ctx;
  const now=()=>t.worldSeconds;
  const look=n=>n===p?p.appearance:n.look;
  function start(n) {
    const first=look(n);
    if(!first || n.role==='story')return;
    const seed=hashString((n.id||'player')+'|'+first.skin+'|'+first.hairColor);
    const age=ageOf(n,p,t);
    return get(n).appearance={
      first:structuredClone(first),age,at:now(),cut:now(),shaved:now(),seed,marks:[],events:[],
      grow:n===p?(first.body==='male'||first.beard!=='none'):!!first.beard||(n.sex==='m'&&n.age>=18),
    };
  }
  const state=n=>get(n).appearance||start(n);
  function event(n,d,text,remember=false){
    const day=dayOf(now());
    d.events.unshift({day,text});d.events.length=Math.min(8,d.events.length);
    if(remember)n.remember?.(text,{kind:'event',priority:'high',key:'appearance:'+day+':'+text});
  }
  function refresh(n,d=state(n)){
    if(!d)return;
    if(n.bioAge>=18 && n.sex==='m' && !d.grow){d.grow=true;d.shaved=now();}
    const a=look(n),age=ageOf(n,p,t),s=d.seed;
    const hairDays=Math.max(0,(now()-d.cut)/DAY),beardDays=Math.max(0,(now()-d.shaved)/DAY);
    const hair=a.hair&&a.hair!=='bald'?Math.min(3,Math.floor(hairDays/(5+s%3))):0;
    const base=d.beardStart??(beards[a.beard]||0);
    const beard=d.grow?Math.min(3,base+(beardDays>=12?3:beardDays>=5?2:beardDays>=1.5?1:0)):base;
    const natural=(!a.hair||a.hair==='bald')&&!beard?0:Math.max(0,Math.min(8,1+Math.floor((age-(34+s%12))/4)));
    const grey=d.dyed==null?natural:Math.min(natural,Math.max(0,Math.floor((now()-d.dyed)/DAY/4)));
    const lines=Math.max(0,Math.min(4,1+Math.floor((age-(37+s%9))/10)));
    const marks=d.marks.map(m=>{const days=(now()-m.at)/DAY;
      return {site:m.site,stage:days<2?'dressed':days<9?'healing':'faded'};
    });
    // Keep the same identity as the child grows. Don't change school or job rules here.
    const height=n===p?0:Math.floor(Math.max(0,Math.min(age,19)-Math.min(n.bioAge==null?n.age:d.age,19))*4)/4;
    const body=get(n);
    const build=body.base?Math.max(-5,Math.min(8,Math.round((body.weight/body.base-1)*20))):0;
    const bump=n.bump||0;
    const key=[bump,hair,beard,grey,lines,Math.floor(age),height,build,...marks.map(m=>m.site+m.stage)].join('/');
    if(n.physical?.key!==key)n.physical={bump,hair,beard,grey,lines,marks,key,age:Math.floor(age),height,build};
    d.initial??=structuredClone(n.physical);
  }
  function mark(n,damage,reason) {
    if(!n || damage<.3 || !Number.isFinite(damage))return;
    const d=state(n);if(!d)return;
    if(d.marks.some(m=>now()-m.at<3600))return;
    const site=d.marks.length===3?d.marks.at(-1).site:sites[(d.seed+d.marks.length)%3];
    const cause=reason==='Hit by traffic'?'a traffic accident':reason==='Crash injuries'?'a crash':
      reason==='assault'?'an assault':reason==='a fall'?'a fall':'an injury';
    d.marks.unshift({site,at:now(),cause});d.marks.length=Math.min(d.marks.length,3);
    event(n,d,'A cut on my '+site+' after '+cause.toLowerCase()+'.',true);
    refresh(n,d);
  }
  function resident(n,asleep) {
    const d=state(n);if(!d)return;
    if(!asleep&&!t.paused&&!t.hold&&canGroom(n)){
      const delay=(n.needs?.stress>.72||n.life?.ill)?4:0;
      const cut=n.look.hair&&n.look.hair!=='bald'&&(now()-d.cut)>=DAY*(14+d.seed%19+delay);
      const trim=d.grow&&(now()-d.shaved)>=DAY*((n.look.beard?5:1)+(d.seed>>>5)%6+delay);
      if(cut)d.cut=now();
      if(trim)d.shaved=now();
      if(cut||trim)event(n,d,cut?(trim?'A haircut and a trim at home.':'Trimmed my hair at home.'):
        (n.look.beard?'Tidied my beard at home.':'Shaved at home.'));
    }
    refresh(n,d);
  }
  const home=()=>ctx.world?.playerIndoors==='home';
  function groom(action) {
    if(!home()||get(p).dead)return false;
    const d=state(p);if(!d)return false;
    refresh(p,d);
    if(action==='trim'&&p.physical.hair){
      d.cut=now();event(p,d,'Tidied my hair.');
    }else if(action==='shave'&&(p.physical.beard||p.appearance.beard!=='none')){
      d.shaved=now();delete d.beardStart;p.setAppearance({...p.appearance,beard:'none'});event(p,d,'A clean shave.');
    }else if(action==='tidy'&&p.physical.beard>1){
      d.shaved=now();delete d.beardStart;
      if(p.appearance.beard!=='tache')p.setAppearance({...p.appearance,beard:p.physical.beard===3?'beard':'stubble'});
      event(p,d,'Trimmed my beard.');
    }else if(action==='grow'){
      d.grow=!d.grow;
      d.beardStart=p.physical.beard;
      d.shaved=now();
    }else return false;
    refresh(p,d);return true;
  }
  function restyled(before,after){
    const d=state(p);if(!d)return;
    const cut=before.hair!==after.hair,trim=before.beard!==after.beard;
    if(cut)d.cut=now();
    if(trim){d.shaved=now();delete d.beardStart;if(after.beard!=='none')d.grow=true;}
    if(before.hairColor!==after.hairColor)d.dyed=now();
    if(cut||trim||before.hairColor!==after.hairColor)event(p,d,'Tried a new look at home.');
    refresh(p,d);
  }
  function details(n=p){
    const d=state(n);if(!d)return null;
    refresh(n,d);
    const f=n.physical;
    const marks=d.marks.map((m,i)=>({day:dayOf(m.at),site:m.site,cause:m.cause,stage:f.marks[i].stage}));
    return {first:d.first,initial:d.initial,firstDay:dayOf(d.at),firstAge:Math.floor(d.age),age:f.age,grow:d.grow,
      hairDays:Math.floor((now()-d.cut)/DAY),beardDays:Math.floor((now()-d.shaved)/DAY),
      marks,events:d.events,features:f,description:describeChanges(f)};
  }
  let lastHour=-1;
  function update(){
    const hour=Math.floor(now()/3600);
    if(lastHour!==hour){lastHour=hour;refresh(p);}
  }
  function load(){
    lastHour=-1;
    for(const n of [p,...ctx.npcs.list]){
      delete n.physical;
      if(n===p||n.life)refresh(n);
    }
  }
  ctx.bus.on('game:start',({first,continued}={})=>{
    if(first&&!continued&&p.appearance)start(p);
    if(first&&!continued)load();
  });
  return {load,refresh,update,mark,resident,details,groom,restyled};
}

export function describeChanges(f){
  if(!f)return '';
  const features=[];
  if(f.hair)features.push(['','a few loose strands','grown-out hair','hair in need of a trim'][f.hair]);
  if(f.grey)features.push(f.grey<3?'silver strands':f.grey<7?'greying hair':'silver hair');
  if(f.lines)features.push(f.lines>2?'deep smile lines':'fine lines');
  if(f.beard)features.push(['','stubble','a beard','a long beard'][f.beard]);
  for(const m of f.marks)features.push((m.stage==='dressed'?'a plaster on the ':m.stage==='healing'?'a healing cut on the ':'a faint scar on the ')+m.site);
  return features.join(', ');
}
