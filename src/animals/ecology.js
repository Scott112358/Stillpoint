import { makeFamilies, den, distance } from './wild-families.js';
import { makeHabitat } from './wild-habitat.js';
import { plan, follow, advance, clearNewWalls } from './wild-travel.js';

export function makeEcology(ctx,pool){
  const {index}=pool,events=[],pending=new Map();
  const today=()=>ctx.time?.day||1;
  const now=()=>ctx.time?.worldSeconds??(today()-1)*86400;
  let day=today(),revision,inspect=0,elapsed=0;
  const leader=f=>index.get(f.leader);
  function record(f,kind,text,site,source='local'){
    const entry={day,familyId:f.id,kind,text,site,source};
    events.push(entry);
    if(events.length>96)events.shift();
    ctx.ecologyJev?.record?.(f,kind,text,site,source);
  }
  const pop=makeFamilies(ctx,pool,record),{families,byId}=pop;
  const habitat=makeHabitat(ctx,pop,index);
  habitat.refresh(day);
  function cancel(f){
    pending.delete(f.id);
    ctx.ecologyJev?.cancel?.(f);
  }
  function rest(f,reason,delay=1200){
    f.action='rest';f.reason=reason;f.target=null;f.path=null;f.via=null;
    f.nest={x:leader(f).position.x,z:leader(f).position.z};
    f.next=now()+delay;
  }
  function failed(f,reason){
    const t=f.target;
    if(t&&t.kind!=='grove'){
      ctx.raids?.aborted?.(f,leader(f),t,reason);
      f.avoid=t.id;f.avoidUntil=day+1;
    }
    record(f,'aborted',reason,t?.id||f.home,f.source);
    rest(f,reason,600);
  }
  function disturb(id,point){
    const f=byId.get(id);
    if(!f||ctx.time?.paused||!point)return false;
    cancel(f);
    if(f.target)failed(f,'Turned back from '+f.target.name+' after a disturbance.');
    f.threat={x:point.x,z:point.z};f.flight=now()+65;
    f.next=now()+240;
    return true;
  }
  function loss(f,why){
    cancel(f);
    if(f.target)failed(f,'Journey interrupted by a change at home.');
    f.lastHome=f.home;f.home=null;f.displaced=true;f.consulted=null;
    rest(f,why,0);record(f,'displaced',why,f.lastHome);
  }
  function inspectHomes(){
    const claims=new Map();
    for(const f of families){
      if(!f.home)continue;
      const place=den(f.home);
      if(!habitat.suitable(f.home,f.species)){
        loss(f,'Lost shelter at '+place.name+(habitat.read(f.home).standing?' after tree cutting.':' after development.'));
        continue;
      }
      const key=f.species+f.home,other=claims.get(key);
      if(!other){claims.set(key,f);continue;}
      const stronger=other.members.length-other.hunger>=f.members.length-f.hunger?other:f;
      claims.set(key,stronger);
      loss(stronger===f?other:f,'Lost a dispute over territory at '+place.name+'.');
    }
  }
  function calendar(){
    if(day===today())return;
    for(const f of families)cancel(f);
    while(day<today()){
      day++;habitat.refresh(day,true);inspectHomes();
      // During unobserved days only a family already on its territory can
      // browse there. A missed trip never awards eggs, crops or a new home.
      for(const f of families){
        if(f.home&&distance(leader(f).position,den(f.home).gate)<16)habitat.eat(f);
      }
      pop.advance(day,habitat.quarter);
    }
    day=today();
  }
  function choose(f,targets){
    let q=pending.get(f.id);
    if(q){
      const stale=Object.values(q.goals).some(t=>{
        if(!t)return false;
        if(t.kind==='grove')return !habitat.suitable(t.id,f.species);
        const live=targets.find(g=>g.id===t.id&&g.kind===t.kind);
        return !live||live.risk>t.risk||live.food<t.food||live.diet&&!live.diet.includes(f.species);
      });
      if(stale){cancel(f);q=null;}
    }
    if(!q){
      q=habitat.choices(f,day,targets);q.until=elapsed+4;
      pending.set(f.id,q);
    }
    let answer;
    if(ctx.ecologyJev&&day!==f.consulted&&Object.keys(q.options).length>1){
      answer=ctx.ecologyJev.select(f,q.facts,q.options,q.fallback);
      if(!answer&&elapsed<q.until)return;
      if(!answer)cancel(f);
      f.consulted=day;
    }
    pending.delete(f.id);
    const action=Object.hasOwn(q.options,answer?.choice)?answer.choice:q.fallback;
    f.action=action;f.source=answer?.source||'local';f.quarter=habitat.quarter;
    f.target=q.goals[action];f.reason=q.options[action];
    if(f.target){
      plan(ctx,f,leader(f).position,f.target,targets);
      if(f.via)f.reason+=' Passing through '+f.via+'.';
      f.departure=now();
    }else rest(f,f.reason,10800);
    if(action!=='forage'&&action!=='rest'||f.source==='jev')
      record(f,'decision',f.reason,f.target?.id||f.home,f.source);
  }
  function arrived(f,a){
    const t=f.target;
    if(t.kind==='grove'){
      if(!habitat.suitable(t.id,f.species))return failed(f,'No shelter remained at '+t.name+'.');
      if(f.action!=='forage'){
        if(families.some(o=>o!==f&&o.species===f.species&&o.home===t.id))
          return failed(f,'Another family claimed '+t.name+' first.');
        if(f.home)f.lastHome=f.home;
        f.home=t.id;f.displaced=false;f.settled=day;
        record(f,f.action,'Settled at '+t.name+'.',t.id,f.source);
      }
      const amount=habitat.eat(f);
      rest(f,(amount>.01?'Fed':'Resting')+' at '+t.name+'.',18000);
      return;
    }
    const target=ctx.raids?.targets?.().find(g=>g.id===t.id&&g.kind===t.kind);
    if(!target||distance(a.position,target)>1.8)return failed(f,'The food source at '+t.name+' changed.');
    const result=ctx.raids.attempt(f,a,target);
    if(result?.success)f.hunger=Math.max(0,f.hunger-Math.min(1,result.food||0));
    f.avoid=t.id;f.avoidUntil=day+1;
    const text=result?.text||'Left '+t.name+' without food.';
    record(f,result?.success?'fed':'repelled',text,t.id,f.source);
    rest(f,text,result?.success?900:480);
    if(!result?.success){
      f.threat={x:t.x,z:t.z};
      f.flight=now()+55;
    }
  }
  function tick(dt){
    if(ctx.time?.paused||ctx.time?.hold||dt<=0)return;
    elapsed+=dt;
    calendar();
    const change=ctx.town?.land?.revision;
    if(elapsed>=inspect||revision!==change){
      if(revision!==change)clearNewWalls(ctx,pool.wild);
      habitat.refresh(day);inspectHomes();inspect=elapsed+2;revision=change;
    }
    let targets;
    const due=[];
    for(const f of families){
      if(f.flight&&now()>=f.flight){
        const p=leader(f).position;
        f.flight=0;f.threat=null;f.nest={x:p.x,z:p.z};
      }
      if(f.target){
        if(now()-f.departure>21600)failed(f,'The journey took too long.');
        else if(f.target.kind==='grove'&&!habitat.suitable(f.target.id,f.species))
          failed(f,'The habitat changed during the journey.');
      }
      if(!f.target&&now()>=f.next)due.push(f);
    }
    due.sort((a,b)=>Number(b.displaced)-Number(a.displaced)||b.hunger-a.hunger);
    for(const f of due)choose(f,targets??=ctx.raids?.targets?.()||[]);
  }
  function steering(a,dt,seconds){
    const f=byId.get(a.familyId),adult=leader(f);
    if(a===adult&&f.target&&a.mode==='idle'){
      const state=advance(ctx,f,a,dt);
      if(state==='arrived')arrived(f,a);
      else if(state==='blocked')failed(f,'Could not find a clear route to '+f.target.name+'.');
    }
    a.travelling=!!f.target;
    a.pace=a===adult?(f.target?1.58:1.03):(f.target?1.92:1.16);
    return follow(f,a,adult,seconds);
  }
  function load(data){
    pending.clear();elapsed=inspect=0;revision=null;day=data?.day||today();
    events.length=0;events.push(...(data?.events||[]));
    pop.load(data);habitat.load(day,data?.food);
  }
  function list(){
    return families.map(f=>{
      const a=leader(f);
      return {...f,...habitat.facts(f,day),x:a.position.x,z:a.position.z,ageDays:a.ageDays};
    });
  }
  return {families,byId,events,list,tick,steering,disturb,load,
    catchUp(){calendar();habitat.refresh(day);inspectHomes();},
    feed(a){
      const f=byId.get(a.familyId);
      if(f){cancel(f);f.hunger=Math.max(0,f.hunger-.22/f.members.length);}
    },
    serialize:()=>({...pop.save(),day,events:structuredClone(events),food:habitat.save()})};
}
