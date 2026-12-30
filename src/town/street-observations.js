import { streetTitle } from './street-catalogue.js';

// The same physical feature can prompt different plans. A reaction belongs
// to the observer, separate from the description they could pass on.
export function interpret(S,n,item){
  const {U}=S,{kind,home}=item,own=n.home===home;
  const practical=U.ctx.econ?.ventures?.localFirms?.().find(f=>f.owner===n.id)?.kind||n.jobKey;
  const experienced=U.ctx.minds.knowledge.list(n.id,{topic:kind,limit:6})
    .some(m=>m.event!==item.id&&m.mode==='seen'&&m.version==='present'&&!m.corrected);
  const artist=n.life?.hobbies?.some(h=>['painting','sketching','writing'].includes(h))||
    practical==='artist'||U.has(n,'dreamy');
  const worry=U.has(n,'anxious')||n.needs?.stress>.65;
  const reading=(intent,reaction,valence=-.12)=>({intent,reaction,valence});
  if(kind==='crack'){
    if(/joiner|builder|plasterer|caretaker|handyman/.test(practical))
      return reading(own?'repair':'offer',own?'I can fit another pane if I can afford the glass.':'There might be repair work for me here.',.16);
    if(worry||experienced&&U.has(n,'careful'))
      return reading('avoid',experienced?'Another pane gone. I’ll give the glass a wide berth.':'Someone could get cut. I’ll keep back.',-.44);
    if(artist)return reading('sketch','Those lines look like a map of the coast. I’d like to draw them.',.24);
    if(own)return U.balance(n.id)<18?reading('save','I can’t cover £18 for glass just now.',-.32):
      reading('repair','I’d like the draught stopped before the next wet day.');
    if(U.has(n,['kind','gentle','generous'])||/nurse|medic|teacher/.test(n.jobKey))
      return reading('check','I hope nobody was hurt. I could check on them.',-.28);
    return reading('verify','I wonder how that happened. There may be a perfectly ordinary explanation.');
  }
  if(kind==='litter'||kind==='weeds'){
    if(kind==='weeds'&&n.life?.hobbies?.includes('birds'))return reading('leave','I’d leave a few seed heads for the birds.',.16);
    if(worry||n.needs?.energy<.25)return reading('leave','I’ve enough to cope with today.');
    return own?reading('repair',experienced?'Again already? I’d best get on with it.':'A few minutes outside would tidy that up.'):
      reading('tidy','I could get a few neighbours together to tidy up.');
  }
  if(artist)return reading('sketch','I could try those shapes in my own sketchbook.',.36);
  if(U.has(n,['proud','careful'])&&kind==='graffiti'&&!item.protected)
    return reading('verify','I wonder if anyone asked before putting that there.',-.19);
  return reading('notice',experienced?'Seems to be catching on around here.':'That gives the street a bit of character.',.18);
}

function observe(S,n,item,removed){
  const K=S.U.ctx.minds.knowledge;
  const rows=K.list(n.id,{event:item.id});
  const version=removed?'resolved':'present';
  if(rows.some(m=>m.version===version&&m.mode==='seen'&&!m.corrected))return;
  if(removed&&!rows.some(m=>m.version==='present'&&!m.corrected))return;
  const place=item.home,subject=streetTitle(item),label=S.U.placeName(place);
  const article=['weeds','litter','lights','flowers','herbs','ivy','bunting'].includes(item.kind)?'':/^[aeiou]/i.test(subject)?'an ':'a ';
  const text=removed?(item.kind==='crack'?'The window at '+label+' has been repaired.':'The '+subject+' at '+label+' has been cleared.'):
    (['weeds','lights','flowers','herbs'].includes(item.kind)?'There are ':'There’s ')+article+subject+' at '+label+'.';
  const view=removed?{corrects:'present',reaction:'Things have changed since then.',intent:'notice',valence:.14}:interpret(S,n,item);
  K.record(n.id,{event:item.id,place,version,text,kind:'street',topic:item.kind,
    mode:'seen',confidence:.96,about:[],...view});
}

// Shuttered homes use the simulation's indoor occupancy. Only a resident
// actually at home can notice their own damaged window from inside.
export function noticeStreet(S,item,removed=false,visitors){
  const {ctx}=S.U;
  if(!ctx.minds?.knowledge||!ctx.awareness?.sense||ctx.time.paused||ctx.time.hold)return;
  const p=S.T.districts.plots.get(item.home);
  if(!p)return;
  const target={position:p};
  for(const n of visitors||ctx.npcs.list){
    if(!n.position||n.role!=='townsfolk'||n.despawned||n.departed||n.carried||n.life?.dead||
      n.life?.hospital||n.life?.collapsed||n.life?.holiday?.away||n.onBus||n.driving)continue;
    if(n.inside){
      if(n.at!==item.home||n.home!==item.home||item.kind!=='crack'||S.U.asleep(n))continue;
    }else{
      if(Math.abs(n.position.x-p.x)>9||Math.abs(n.position.z-p.z)>9)continue;
      if(ctx.awareness.sense(n,target,{detail:9})!=='seen')continue;
    }
    observe(S,n,item,removed);
  }
}

// Sample the street independently of the camera. Index residents once per
// interval instead of testing every wall against the entire village.
export function scanStreets(S){
  const {ctx}=S.U,now=ctx.time.worldSeconds;
  if(!ctx.minds?.knowledge||!ctx.awareness?.sense||now<S.nextLook)return;
  S.nextLook=now+60;
  if(!S.s.items.length&&!S.s.cleared?.length)return;
  const grid=new Map();
  for(const n of ctx.npcs.list){
    if(!n.position||n.hidden&&!n.inside)continue;
    const p=n.inside?S.T.districts.plots.get(n.at):n.position;
    if(!p)continue;
    const key=Math.floor(p.x/18)+','+Math.floor(p.z/18);
    if(!grid.has(key))grid.set(key,[]);
    grid.get(key).push(n);
  }
  function check(item,removed){
    const p=S.T.districts.plots.get(item.home);
    if(!p)return;
    for(let x=Math.floor((p.x-9)/18);x<=Math.floor((p.x+9)/18);x++)
      for(let z=Math.floor((p.z-9)/18);z<=Math.floor((p.z+9)/18);z++){
        const people=grid.get(x+','+z);
        if(people)noticeStreet(S,item,removed,people);
      }
  }
  for(const i of S.s.items)check(i,false);
  if(S.s.cleared?.length){
    S.s.cleared=S.s.cleared.filter(i=>now-i.removed<2*86400&&!S.items(i.home).some(n=>n.kind===i.kind));
    for(const i of S.s.cleared)check(i,true);
  }
}

// At a scheduled doorstep inspection residents see their own frontage.
export function inspectHome(S,n){
  if(!S.U.ctx.minds?.knowledge||!n.inside||n.at!==n.home||S.U.asleep(n))return;
  for(const i of S.items(n.home))if(i.group==='issue')observe(S,n,i,false);
}
