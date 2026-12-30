import { villageText } from '../core/village-name.js';
import { JOBS, worksToday } from '../npc/jobs.js';
import { makePersona } from '../npc/persona.js';
import { WAGES } from '../econ/catalog.js';
import { emptyKin, homePlaces } from './roster.js';
import { openLet } from './housing.js';

const fee=30;
const system='You are an experienced worker considering a permanent move to Merrowby. Decide from the advertised terms and your preferences. You may decline. Reply only with JSON {"pick":"move" or "decline","reason":"hours" or "pay" or "home" or "ties"}.';

// An existing flatshare needs a yes from every adult. A stable preference
// prevents repeatedly asking someone who would rather live alone.
export function createImmigration(G){
  const {ctx}=G;
  const reports=()=>G.s.invitations||[];
  const current=()=>reports().find(a=>a.active);
  function housing(){
    const used=homePlaces(G);
    const empty=[],shared=[],groups=new Map();
    for(const n of G.people()){
      if(!groups.has(n.home))groups.set(n.home,[]);
      groups.get(n.home).push(n);
    }
    for(const home of G.availableHomes()){
      if(home==='home'||home==='nell_home'||G.moves.busy(home)||!openLet(G,home))continue;
      if(!used.has(home)){empty.push({home,hosts:[]});continue;}
      const hosts=groups.get(home);
      if(!hosts||hosts.length>=Math.min(3,G.beds(home))||hosts.length!==used.get(home))continue;
      if(hosts.every(n=>n.age>=21&&n.age<66&&!n.life?.dead&&!n.kin.partner&&!n.kin.children.length&&
          !n.caringFor&&!G.s.expecting.some(p=>p.parents.includes(n.id))&&
          hosts.every(x=>x===n||n.kin.flatmates.includes(x.id))&&
          G.seed('share:'+n.id)%4!==0))shared.push({home,hosts});
    }
    return {empty,shared};
  }
  function room(applicant){
    const {empty,shared}=housing();
    const options=empty.length?empty:shared,areas=ctx.town?.districts;
    if(!applicant||!areas?.preference)return options[0];
    // Only rank rooms that already meet capacity and flatmate consent rules.
    return options.sort((a,b)=>areas.preference(applicant,b.home)-areas.preference(applicant,a.home))[0];
  }
  const story=()=>Number(ctx.qp?.('storynpc','1')!=='0');
  function expand(){
    if(G.cap+story()>120)return false;
    G.cap=150-story();
    G.s.expanded=true;
    return true;
  }
  function capacity(){
    const occupied=G.occupied()+story(),max=G.cap+story(),{empty,shared}=housing();
    return {occupied,max,available:Math.max(0,max-occupied),homes:empty.length,shares:shared.length,canExpand:max<=120,
      reserved:G.s.young.length+G.s.expecting.length};
  }
  function openings(){
    const courses=ctx.econ.education?.view()||[];
    return ctx.econ.recruitment.vacancies().filter(v=>
      v.missing>courses.filter(c=>(c.active||c.awaiting)&&c.job===v.job).length);
  }
  function options(){
    if(current()||G.occupied()>=G.cap||!room())return [];
    const cash=ctx.econ.account('council').balance;
    if(!(cash>=fee)||ctx.econ.education?.affordable?.(fee)===false)return [];
    return openings().filter(v=>{
      const j=JOBS[v.job];
      if(!j?.shift||!WAGES[v.job]||j.ages[0]>65||j.ages[1]<21)return false;
      // Keep the employer's three shifts of payroll intact after buying the advert.
      return WAGES[v.job][1]!=='council'||cash-fee>=3*v.rate*(j.shift[1]-j.shift[0]);
    }).map(v=>({...v,fee,ready:true}));
  }
  function invite(job){
    const v=options().find(x=>x.job===job);
    if(!v||ctx.econ.pay('council','outside',fee,'Regional recruitment advert')!==fee)return false;
    const {label,place,rate,shift}=v,day=G.day;
    const list=G.s.invitations??=[];
    list.unshift({job,label,place,rate,shift,day,until:day+7,fee,active:true,status:'Advert open',
      applicants:0,declined:0,hires:0,reason:null,source:null});
    list.length=Math.min(12,list.length);
    return true;
  }
  function close(a,status){
    a.active=false;a.status=status;
  }
  function check(a){
    if(current()!==a)return false;
    if(G.day>a.until)return close(a,'Advert expired');
    if(!openings().some(v=>v.job===a.job&&v.rate>=a.rate))
      return close(a,'Post or funding no longer available');
    if(G.occupied()>=G.cap||!room()){
      a.status='Waiting for a place and a home';
      return false;
    }
    return true;
  }
  function settle(a,persona,{home,hosts}){
    const jobKey=a.job,j=JOBS[jobKey],{age,sex}=persona;
    const spec={id:G.id(),role:'townsfolk',age,sex,jobKey,persona,home,kin:emptyKin()};
    if(j.days==='rota'){
      const staff=G.people().filter(n=>n.jobKey===jobKey);
      const days=Array.from({length:7},(_,day)=>staff.filter(n=>worksToday(j,day,n)).length);
      const load=rotaOff=>days.reduce((sum,count,day)=>sum+(worksToday(j,day,{rotaOff})?count:0),0);
      spec.rotaOff=days.map((_,i)=>i).sort((x,y)=>load(x)-load(y))[0];
    }
    close(a,villageText('Moved to Merrowby'));
    const n=ctx.npcs.spawn(spec);
    for(const host of hosts){n.kin.flatmates.push(host.id);host.kin.flatmates.push(n.id);}
    a.id=n.id;a.hires=1;G.s.wait=0;
    G.person(n);
    // Roster refresh opens the normal account, funded by the finite outside reserve.
    G.sync();ctx.npcs.replan(n.id);
    G.record('arrival',n.name+villageText(' moved to Merrowby after answering the council advert for ')+a.label+'.',[n.id],home);
  }
  // Pending promises belong to this exact saved notice. Loading a different
  // village or running past the response day makes the original answer stale.
  const pending=new WeakSet();
  function update(){
    const a=current();
    if(!a||G.day<=a.day||a.last===G.day||pending.has(a)||!check(a))return;
    const day=G.day,j=JOBS[a.job],rng=ctx.rng.fork(G.seed('outside:'+a.job+':'+day));
    const age=rng.int(Math.max(21,j.ages[0]),Math.min(65,j.ages[1])),sex=j.sex||rng.pick(['m','f']);
    const persona=makePersona(rng,{age,sex,job:a.label});
    const applicant={age,jobKey:a.job,persona,traits:persona.traits,kin:emptyKin()};
    const offer=room(applicant);
    const rent=ctx.econ.rent?.(offer.home,1+offer.hosts.length);
    const ties=rng.chance(.3),night=j.shift[1]>22||j.shift[0]<6;
    const minimum=Math.round(a.rate*rng.range(.75,1.12)*100)/100;
    const reason=minimum>a.rate?'pay':ties||offer.hosts.length&&rng.chance(.25)?'ties':night&&rng.chance(.4)?'hours':'home';
    const finish=reply=>{
      pending.delete(a);
      if(day!==G.day||!check(a))return;
      const now=room(applicant);
      if(now.home!==offer.home||now.hosts.length!==offer.hosts.length||now.hosts.some(n=>!offer.hosts.includes(n)))return;
      if(ctx.econ.rent?.(now.home,1+now.hosts.length)!==rent)return;
      const r=reply?.json;
      const valid=['move','decline'].includes(r?.pick)&&['hours','pay','home','ties'].includes(r.reason);
      a.last=day;a.applicants++;a.name=persona.name;
      a.reason=valid?r.reason:reason;a.source=valid?'ai':'local';
      if(valid?r.pick==='move':reason==='home')return settle(a,persona,now);
      a.declined++;a.status='Applicant declined';
      if(day===a.until)close(a,'Advert ended without a hire');
    };
    const brain=ctx.brain;
    if(!brain?.online||brain.fastForward||ctx.qp?.('marketai','1')==='0')return finish();
    pending.add(a);
    a.status='Awaiting a reply';
    const details={age,traits:persona.traits,qualifiedFor:a.label,shift:a.shift,hourlyPay:a.rate,
      neighbourhood:ctx.town?.districts?.describe?.(offer.home),dailyHouseholdRentOrUpkeep:rent,
      preferredMinimum:minimum,strongLocalTiesElsewhere:ties,flatmates:offer.hosts.length};
    return brain.ask({system,messages:[{role:'user',content:JSON.stringify(details)}],json:true,
      tier:'ambient',maxTokens:90,temperature:.68,timeoutMs:14500}).catch(()=>null).then(finish);
  }
  return {options,invite,capacity,expand,room,view:()=>structuredClone(reports()),update,active:()=>!!current()};
}
