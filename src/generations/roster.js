import { villageText } from '../core/village-name.js';
import { JOBS } from '../npc/jobs.js';
import { preferredJob } from './development.js';
import { makeLook } from '../npc/look.js';
import { MUST } from '../npc/population.js';

export const emptyKin=()=>({partner:null,parents:[],children:[],siblings:[],grandparents:[],grandchildren:[],flatmates:[]});
export const spec=n=>structuredClone({id:n.id,age:n.age,sex:n.sex,home:n.home,jobKey:n.jobKey,kin:n.kin,persona:n.persona,
  dog:n.__dog && !n.__dog.pursuitInactive ? {name:n.__dog.name,tint:n.__dog.tint,size:n.__dog.scale} : undefined,
  dogOwner:n.dogOwner,rotaOff:n.rotaOff,appearance:n.look,role:'townsfolk'});

export function restore(G,roster){
  const {ctx}=G, keep=new Set(roster.map(s=>s.id));
  for(const n of G.people())if(!keep.has(n.id))ctx.npcs.despawn(n.id);
  for(const s of structuredClone(roster)){
    const n=G.get(s.id)||ctx.npcs.spawn(s);
    Object.assign(n,{age:s.age,sex:s.sex,home:s.home,kin:s.kin,persona:s.persona,traits:s.persona.traits,
      name:s.persona.name,first:s.persona.first,surname:s.persona.surname,look:s.appearance,dogOwner:s.dogOwner,rotaOff:s.rotaOff??n.rotaOff,
      caringFor:null,bump:0,bioAge:s.age,lookV:(n.lookV||0)+1});
    n.rel.clear();n.friends=[];
    // Keep the exact clothes from this slot as the base for the wardrobe loader.
    ctx.econ?.baseOutfit?.(n);
  }
  ctx.life?.restoreDogs?.(roster);
  G.sync();
  for(const s of roster){
    const n=G.get(s.id);
    if(n.jobKey!==s.jobKey)ctx.lives.transition(n,s.jobKey);
  }
}

export function dressForWork(G,n,key){
  const {ctx}=G;
  const outfit=JOBS[key].outfit||'casual';
  const clothes=makeLook(ctx.rng.fork(G.seed(n.id+':'+key)),{age:n.age,sex:n.sex,outfit,jobKey:key});
  for(const k of ['apron','vest','hat','hatColor','bag','tie','coat','top','skirt','shoes','legs','legsKind','sleeves','scarf','shoeKind'])n.look[k]=clothes[k];
  n.look.outfit=outfit;
  delete n.homeLook;n.lookV=(n.lookV||0)+1;
}
function startJob(G,n,key){
  const {ctx}=G;
  const prev=n.job;
  ctx.lives.transition(n,key);
  dressForWork(G,n,key);
  ctx.npcs.replan(n.id);
  const msg=key==='jobless'?'left college without taking a job':key==='retired'?'retired from work as '+prev:key==='student'?'started college':key==='pupil'?'started secondary school':'started work as '+n.job;
  G.record(key==='retired'?'retirement':key==='jobless'?'training':'career',n.name+' '+msg+'.',[n.id],n.workPlace);
}

function vacancies(G,age,sex){
  const counts={};
  for(const n of G.people())counts[n.jobKey]=(counts[n.jobKey]||0)+1;
  return MUST().filter(key=>{
    if(counts[key]){counts[key]--;return false;}
    const j=JOBS[key];
    return G.ctx.econ?.hiring?.(j.place)!==false && !j.volunteer && age>=j.ages[0] && age<=j.ages[1] && (!j.sex||j.sex===sex);
  });
}

export function birthday(G,n,old){
  const age=n.age;
  n.persona.age=age;
  if(age>=66 && old<66 && n.jobKey!=='retired')startJob(G,n,'retired');
  // Leave the choice of a specialist post to the apprenticeship interview,
  // even if the student already earned their qualification before leaving.
  else if(age>=21 && age<66 && n.jobKey==='student' && (G.ctx.econ?.studying?.(n.id)||
    Object.keys(JOBS).some(k=>G.ctx.econ?.requiresTraining?.(k)&&G.ctx.econ.qualified?.(n.id,k))))startJob(G,n,'jobless');
  else if(age>=21 && age<66 && ['child','pupil','student'].includes(n.jobKey)){
    const jobs=vacancies(G,age,n.sex).filter(k=>!G.ctx.econ?.requiresTraining?.(k));
    const family=n.kin.parents.map(id=>G.get(id)?.jobKey);
    const choices=jobs.slice(0,5);
    const role=G.ctx.town?.agency?.joint?.familyJob(n,jobs)||preferredJob(n.lifeStory?.interest?{lead:n.lifeStory.interest}:n.development,jobs)||choices.find(k=>family.includes(k))||G.pick(choices,n.id+'work')||(age>=22?'office':'shopassist');
    startJob(G,n,role);
  }else if(age>=17 && ['pupil','child'].includes(n.jobKey))startJob(G,n,'student');
  else if(age>=11 && n.jobKey==='child')startJob(G,n,'pupil');
  if(old<18&&age>=18)G.sync();
  // Leaving home is now considered alongside other voluntary moves.
}

// A child will need a bed at school age. Reserve it while they still
// have a crib, including pregnancies and adoptions waiting to complete.
export function homePlaces(G){
  const places=new Map();
  const add=home=>places.set(home,(places.get(home)||0)+1);
  for(const n of G.people())add(n.home);
  for(const b of G.s.young)add(b.home);
  for(const p of G.s.expecting){
    const carer=G.get(p.mother)||p.parents.map(G.get).find(Boolean);
    if(carer)add(carer.home);
  }
  return places;
}

export function enrol(G,b){
  const {ctx}=G, kin=emptyKin();
  kin.parents=b.parents;kin.grandparents=b.grandparents;
  kin.siblings=b.siblings;
  const n=ctx.npcs.spawn({id:b.id,role:'townsfolk',first:b.first,surname:b.surname,age:5,sex:b.sex,
    kin,home:b.home,jobKey:'child',dogOwner:false,appearance:b.appearance});
  G.s.young=G.s.young.filter(c=>c!==b);
  const d=G.person(n);
  d.born=b.born;
  d.history.push({kind:'birth',day:b.birthday,text:n.name+(b.adopted?' joined the family.':' was born at St Agnes.'),ids:[n.id,...b.parents]});
  G.sync();
  G.childhood.enrol(n,b);
  for(const id of [...kin.parents,...kin.grandparents,...kin.siblings,b.guardian]){
    const other=G.get(id);
    if(!other)continue;
    for(const [a,x] of [[other,n],[n,other]])a.rel.set(x.id,{aff:55,fam:1,kind:'family'});
    G.soc?.syncFriends(other);
  }
  G.soc?.syncFriends(n);
  ctx.npcs.replan(n.id);
  G.record('school',n.name+villageText(' started at Merrowby Academy.'),[n.id,...b.parents],'school');
}

// A town without prospective parents still needs people to fill vacancies.
export function welcome(G){
  if(G.occupied()>=G.cap||G.immigration.active()||G.s.invitations?.some(a=>a.hires&&a.last===G.day))return false;
  const room=G.immigration.room();
  if(!room)return false;
  const id=G.id(),sex=G.pick(['m','f'],id),age=28+G.seed(id)%10;
  const jobKey=vacancies(G,age,sex)[0]||'office';
  const {home,hosts}=G.ctx.town?.districts?G.immigration.room({id,age,jobKey,traits:[],kin:emptyKin()}):room;
  const n=G.ctx.npcs.spawn({id,role:'townsfolk',age,sex,jobKey,home,kin:emptyKin()});
  for(const host of hosts){n.kin.flatmates.push(host.id);host.kin.flatmates.push(n.id);}
  G.person(n);
  const ids=[n.id];
  let who=n.name;
  if(!hosts.length && G.beds(home)>=2 && G.occupied()<G.cap && G.seed('pair'+id)%4!==0){
    const other=G.id(),gender=G.seed(other)%6===0?sex:sex==='f'?'m':'f';
    const age2=26+G.seed(other)%10;
    const x=G.ctx.npcs.spawn({id:other,role:'townsfolk',age:age2,sex:gender,
      jobKey:vacancies(G,age2,gender)[0]||'office',home,kin:emptyKin()});
    for(const [a,b] of [[n,x],[x,n]]){
      a.kin.partner=b.id;
      a.rel.set(b.id,{aff:65,fam:1,kind:'partner'});
      G.soc?.syncFriends(a);
    }
    ids.push(x.id);G.person(x);who+=' and '+x.name;
  }
  G.sync();for(const id of ids)G.ctx.npcs.replan(id);
  G.record('arrival',who+villageText(' moved to Merrowby. ')+n.first+' started work as '+n.job+'.',ids,home);
  return true;
}

// Newlyweds can share a home without leaving a child behind at the old address.
export function moveTogether(G,a,b){
  if(!a||!b||a.home===b.home||a.kin.partner!==b.id||b.kin.partner!==a.id)return;
  return G.moves.wedding(a,b);
}

export function farewell(G,n,reason){
  const {ctx,soc,s}=G;
  const family=[n.kin.partner,...n.kin.children,...n.kin.siblings,...n.kin.grandchildren,...n.kin.parents];
  const close=[...new Set([...family,...n.friends.map(f=>f.id)])].map(G.get).filter(x=>x&&x!==n&&!x.life.dead);
  const heir=close.find(x=>x.age>=18)||close[0];
  if(!n.life.dead)ctx.lives.mortality(n,true);
  if(n.__dog){n.__dog.hidden=true;n.__dog.pursuitInactive=true;}
  ctx.econ.bequeath(n,heir);
  ctx.town?.possessions?.bequeath(n,heir);
  ctx.town?.market?.bequeath(n,heir);
  const message=n.name+' died aged '+n.age+' ('+reason+').'+(heir?' '+heir.name+' inherited the personal estate.':'');
  G.record('farewell',message,[n.id,...close.slice(0,6).map(x=>x.id)],n.home);
  const legacy=n.lifeStory?.changes.find(x=>x.field==='want');
  const entry={id:n.id,name:n.name,age:n.age,day:G.day,kin:n.kin,heir:heir?.id,
    legacy:legacy&&{age:legacy.age,want:legacy.to}};
  s.memorial.unshift(entry);
  G.remembrance?.register(entry,n,close);
  for(const x of G.people()){
    x.kin.flatmates=x.kin.flatmates.filter(id=>id!==n.id);
    if(x.kin.partner===n.id)x.kin.partner=null;
    if(x.life.sweetheart===n.id)x.life.sweetheart=null;
    if(x.partnerOf===n.id)x.partnerOf=null;
    x.rel.delete(n.id);x.friends=x.friends.filter(f=>f!==n);
  }
  if(soc){
    const state=soc.state;
    state.couples=state.couples.filter(c=>c.a!==n.id&&c.b!==n.id);
    for(const c of state.clubs)c.members=c.members.filter(id=>id!==n.id);
    for(const m of state.sessions)if(m.ids.includes(n.id)){
      m.ids=m.ids.filter(id=>id!==n.id);
      m.routed=m.routed.filter(id=>id!==n.id);
      m.arrivals=m.arrivals.filter(id=>id!==n.id);
      if(m.together.includes(n.id)){m.together=[];m.since=null;}
    }
    delete state.people[n.id];
  }
  delete s.people[n.id];
  ctx.npcs.despawn(n.id);
  // Keep ancestral ids in the family tree, even when nobody living shares a house.
  const home=G.people().filter(x=>x.home===n.home);
  if(home.length && !home.some(x=>x.age>=18)){
    const places=homePlaces(G);
    const carers=[...close.filter(x=>x.age>=18),...G.people().filter(x=>x.age>=21&&x.age<65&&!x.life.dead)];
    const carer=carers.find(x=>!G.moves.busy(x.home)&&x.home!=='park'&&
      ctx.town?.council?.tenure?.(x.home)?.kind!=='retirement'&&places.get(x.home)+home.length<=G.beds(x.home));
    if(carer)for(const child of home){child.home=carer.home;ctx.npcs.replan(child.id);}
  }
  G.sync();
}
