import { hash } from '../town/util.js';
import { dressForWork, spec, birthday, restore, farewell, moveTogether, homePlaces } from './roster.js';
import { careForChild, childCarer, maternity, planFamily, weeks, nextVisit, supplies } from './family.js';
import { createChildhood } from './childhood.js';
import { childhoodFact, schoolMemory } from './development.js';
import { createStories, storyFact } from './stories.js';
import { ageing } from './ageing.js';
import { createBonds } from './bonds.js';
import { correctChronology } from './people.js';
import { createImmigration } from './immigration.js';
import { createMoves } from './moves.js';
import { remembrance } from './remembrance.js';

const DAY=86400;
const fresh=day=>({rate:28,day,years:0,serial:0,wait:0,people:{},expecting:[],young:[],memorial:[],events:[]});
export function init(ctx){
  const people=()=>ctx.npcs.list.filter(n=>n.role==='townsfolk');
  const originals=people().map(spec);
  const sites=ctx.layout.HOUSING_SITES||[];
  const alterations=ctx.layout.HOME_ALTERATIONS||[];
  const complete=x=>ctx.town?.council?.stage?.(x.id)===4;
  let last=-1;
  const G={
    at:(n,place)=>ctx.lives.scheduledAt?.(n,place)??(n.inside&&n.at===place),
    ctx,people,get:id=>ctx.npcs.get(id),cap:originals.length,
    homes:[...new Set([...originals.map(n=>n.home),...(ctx.layout.FLATS||[]).map(x=>x.id),...(ctx.layout.RESIDENCES||[]).map(x=>x.id)])].filter(Boolean),
    availableHomes(){
      return [...new Set([...G.homes,...(ctx.town?.land?.homes?.()||[]),...sites.filter(complete).map(x=>x.home),
        ...alterations.filter(x=>x.kind==='split'&&complete(x)).map(x=>x.home)])];
    },
    occupancy(home){
      const stay=G.s.stays?.find(x=>x.returnHome===home);
      return (homePlaces(G).get(home)||0)+(stay?.ids.length||0)+
        (stay?G.s.expecting.filter(p=>stay.ids.includes(p.mother||p.parents[0])).length:0);
    },
    beds(home){
      if(G.moves.shelter(home))return 6;
      return ctx.town?.council?.bedLimit?.(home)??
        alterations.find(x=>(x.parent===home||x.home===home)&&complete(x))?.beds??
        sites.find(x=>x.home===home)?.beds??5;
    },
    s:fresh(ctx.time.day),get day(){return ctx.time.day;},get hour(){return ctx.time.hour;},
    get soc(){return ctx.town?.society;},
    seed:key=>hash((G.soc?.state.variant||0)+'|'+key),
    pick:(arr,key)=>arr[G.seed(key)%arr.length],
    id:()=> 'resident_'+(++G.s.serial)+'_'+G.seed('arrival'+G.s.serial).toString(36),
    person(n){
      return G.s.people[n.id]??={born:G.s.years-n.age-(G.seed('birthday'+n.id)%365)/365,
        lifespan:Math.max(n.age+.3,80+G.seed('life'+n.id)%17)+G.seed('season'+n.id)%365/365,history:[]};
    },
    occupied:()=>people().length+G.s.young.length+G.s.expecting.length,
    sync(){
      ctx.econ.refreshRoster();
      ctx.lives.refreshRoster();
      ctx.bus.emit('generations:roster',{});
    },
    record(kind,text,ids,place,move){
      const e={kind,text,ids:[...new Set(ids)],day:G.day};
      const care=['care','review','support'].includes(kind);
      G.s.events.unshift(e);G.s.events.length=Math.min(100,G.s.events.length);
      for(const id of e.ids){
        const n=G.get(id);if(!n||n.life.dead)continue;
        const h=G.person(n).history;
        // Repeated rounds must not displace a birth, wedding or first day of school.
        if(care){
          const earlier=h.findIndex(x=>x.kind===kind);
          if(earlier>=0)h.splice(earlier,1);
        }
        h.unshift(e);h.length=Math.min(16,h.length);
        if(!care||G.day-(G.person(n).lastCareNote??-10)>=3){
          if(care)G.person(n).lastCareNote=G.day;
          G.soc?.U.remember(id,text.replace('The player sent','The stranger sent'),{kind:'family',priority:care?'low':'high',about:e.ids.filter(x=>x!==id)});
        }
      }
      if(!care)G.soc?.record(kind,text,e.ids.filter(G.get),place,!['retirement','arrival','school'].includes(kind));
      G.stories.milestone(e);
      ctx.bus.emit('generations:'+kind,move?{...e,move}:e);
    },
    setRate(days){if([7,28,365].includes(days))G.s.rate=days;},
    give(id,item){
      const b=G.s.young.find(x=>x.id===id);
      if(!b||!Object.hasOwn(supplies,item)||b.age>=(item==='formula'?1:3)||!ctx.player.inventory.remove(item,1))return false;
      b[item]+=supplies[item];
      for(const parent of b.parents.map(G.get).filter(Boolean)){
        parent.relationshipWithPlayer=Math.min(100,(parent.relationshipWithPlayer||0)+2);
      }
      G.record('gift','The player sent '+(item==='formula'?'a tin of formula':'a pack of nappies')+' to '+b.first+'’s family.',[...b.parents,'player'],b.home);
      return true;
    },
    dialogue(n,question,out){
      if(n?.life){
        const {answer,parentAge}=G.bonds.recall(n,question);
        correctChronology(out,parentAge);
        if(answer&&!out.ai&&!out.action&&!out.plan&&!out.offer){out.say=answer;out.remember=null;return;}
      }
      const project=schoolMemory(n.development,question);
      if(project&&!out.ai&&!out.action&&!out.plan&&!out.offer&&/\b(what did you|who taught|tell me about|do you remember)\b/i.test(question)){
        out.say=(n.age>=18?'Back at school, we did ':'We did ')+project.topic+' with '+project.teacher+'. '+project.text;
        out.remember=null;
        return;
      }
      const child=G.s.young.findLast(c=>c.parents.includes(n.id));
      if(!child||/(?:teacher|friend|partner|doctor|nurse)/i.test(question)||!/(?:nam(?:e|ed)|call(?:ed|ing)?|christen)/i.test(question)||!/(?:baby|little one|newborn|daughter|son|child)/i.test(question))return;
      // Preserve a refusal, but don't let a stale conversation overwrite a registered name.
      if(/(?:private|rather not|not (?:telling|sharing)|keep .*ourselves)/i.test(out.say))return;
      if(!out.ai||!out.say.toLowerCase().includes(child.first.toLowerCase())){
        out.say='We called '+(child.sex==='f'?'her ':'him ')+child.first+'. '+child.care+'.';
        out.remember=null;
      }
    },
    fact(n,cue=''){
      if(!n?.life)return '';
      const d=G.s.people[n.id],p=G.s.expecting.find(x=>x.parents.includes(n.id));
      const lines=[];
      const move=G.moves.fact(n.id);
      if(move)lines.push(move);
      const partner=G.get(n.kin?.partner);
      if(n.age<18){
        const parents=n.kin.parents.map(G.get).filter(Boolean);
        if(parents.length)lines.push('Your parents here are '+parents.map(x=>x.name).join(' and ')+'.');
        const siblings=n.kin.siblings.map(G.get).filter(Boolean);
        if(siblings.length)lines.push('Your siblings include '+siblings.map(x=>x.first+' ('+x.age+')').join(' and ')+'.');
        lines.push('Speak naturally for your age ('+n.age+').');
      }
      const ties=G.bonds.recall(n,cue);
      const project=schoolMemory(n.development,cue);
      if(ties.fact&&(ties.answer||!project))lines.push('People who shaped you, in your own words: '+ties.fact+
        ' Only recall events that actually happened. A planned meeting may still fall through.');
      if(n.development&&!ties.answer)lines.push(childhoodFact(n,G,cue));
      const path=storyFact(n,cue);
      if(path&&!project)lines.push(path);
      if(partner)lines.push('Your partner is '+partner.name+'.');
      if(p){
        const mum=G.get(p.mother);
        if(mum)lines.push((mum===n?'You are':mum.first+' is')+' '+weeks(p)+' weeks pregnant. '+p.visits.length+
          ' antenatal visits completed. Next at St Agnes: '+nextVisit(p)+'. The baby has not been born yet.');
        else lines.push('You are preparing to adopt a baby.');
      }
      for(const b of G.s.young)if(b.parents.includes(n.id)||n.id===b.guardian)
        lines.push((b.parents.includes(n.id)?'Your ':'You help care for the ')+(b.sex==='f'?'daughter':'son')+
          ' '+b.first+' is '+ageLabel(b.age)+(b.birthday===G.day&&!b.adopted?' (born today, under a day old)':'')+'. '+b.care+'.');
      if(d?.frailty>.47)lines.push('You have been finding daily tasks harder.'+(G.get(d.helper)?' '+G.get(d.helper).first+(d.lastHelp===G.day?' visited today.':' plans to help today, but has not arrived yet.'):''));
      const recent=d?.history.find(e=>G.day-e.day<=5);
      if(recent)lines.push((recent.day===G.day?'Today: ':'Earlier: ')+recent.text.replace('The player','The person you are talking to'));
      if(n.life.hospital)lines.push('You are a patient at St Agnes for '+n.life.hospital.reason+'.');
      return lines.length?'CURRENT FAMILY RECORD (true now, takes priority over earlier chat and memories, keep others’ medical details private): '+lines.join(' '):'';
    },
    update(){
      const slot=Math.floor(ctx.time.worldSeconds/900);
      if(ctx.time.paused||ctx.time.hold)return;
      if(slot===last){
        if(G.s.young.length)companions();
        return;
      }
      last=slot;
      const s=G.s,days=Math.max(0,G.day-s.day),delta=days/s.rate;
      s.day=G.day;
      for(const n of people())G.person(n);
      s.years+=delta;
      for(const n of people()){
        const d=G.person(n),old=n.age;
        n.bioAge=s.years-d.born;
        n.age=Math.floor(n.bioAge+1e-8);
        G.childhood.advance(n,old);
        if(n.age!==old)birthday(G,n,old);
        if(n.life.dead&&n.age>=68){farewell(G,n,'illness or injury');continue;}
        G.stories.advance(n,old);
        ageing(G,n,d);
      }
      G.childhood.school();
      G.bonds.home.evening();
      for(const p of [...s.expecting]){p.progress+=delta;maternity(G,p);}
      for(const b of [...s.young])careForChild(G,b);
      G.moves.update();
      G.immigration.update();
      G.remembrance.tick();
      if(days)planFamily(G);
      display();
    },
    serialize:()=>({capacity:G.cap,state:structuredClone(G.s),roster:people().map(spec)}),
    load(data,ledgerCapacity){
      G.s=data?structuredClone(data.state):fresh(G.day);
      // Saved capacity includes unfilled places, not just today's living residents.
      // Before capacity was recorded here, it was sealed in the ledger.
      const saved=ledgerCapacity ?? data?.capacity;
      G.cap=Number.isSafeInteger(saved) && saved>0 ? saved : data?.roster ?
        data.roster.length + G.s.young.length + G.s.expecting.length : originals.length;
      if(G.s.expanded===true)G.immigration.expand();
      G.stories.reset();
      G.childhood.reset();
      restore(G,data?.roster||originals);
      G.remembrance.restore();
      G.childhood.restore();
      G.stories.restore();
      if(!data){
        // Respect the previous visual ages and calendar in pre-register saves.
        G.s.rate=365;
        const elapsed=Math.max(0,ctx.time.worldElapsed||0)/DAY/365;
        for(const n of people())G.person(n).born=-n.age-elapsed;
      }
      last=-1;
    }
  };
  G.moves=createMoves(G);
  G.remembrance=remembrance(G);
  G.immigration=createImmigration(G);
  G.stories=createStories(G);
  G.bonds=createBonds(G);
  G.childhood=createChildhood(G);
  function display(){
    for(const n of people()){
      const p=G.s.expecting.find(x=>x.mother===n.id);
      n.bump=p?(p.progress>=.59?3:p.progress>=.4?2:p.progress>=.24?1:0):0;
      n.caringFor=null;
      n.bioAge=G.s.years-G.person(n).born;
      ctx.wellbeing.appearance.refresh(n);
    }
    companions();
  }
  const previousCarers=new Set();
  function companions(){
    for(const n of previousCarers)n.caringFor=null;
    previousCarers.clear();
    const pair=(n,b)=>{n.caringFor=b;previousCarers.add(n);};
    for(const b of G.s.young){
      const carer=childCarer(G,b,true);
      if(carer)pair(carer,b);
    }
  }
  ctx.bus.on('society:event',e=>{
    if(e.kind!=='wedding')return;
    const a=G.get(e.npcs[0]),b=G.get(a?.kin?.partner);
    if(a&&b){
      const item={kind:'wedding',day:G.day,text:e.text,ids:[a.id,b.id]};
      for(const x of [a,b])G.person(x).history.unshift(item);
      G.stories.milestone(item);
      moveTogether(G,a,b);
    }
  });
  ctx.bus.on('lives:tradeChanged',({npc,key})=>dressForWork(G,npc,key));
  ctx.bus.on('game:loaded',()=>{
    // Daily plans are rebuilt on loading. Rebook unfinished care without paying or feeding twice.
    G.childhood.restore();
    G.stories.restore();
    for(const b of G.s.young)b.assigned=null;
    for(const p of G.s.expecting)if(p.last!==G.day)p.attempt=null;
    display();
  });
  ctx.bus.on('game:start',p=>{if(!p?.continued){G.stories.reset();G.childhood.reset();G.s=fresh(G.day);G.remembrance.restore();last=-1;display();}});
  return G;
}
export function ageLabel(age){
  return age<1?(age<1/12?'newborn':Math.floor(age*12)+(age<2/12?' month old':' months old')):Math.floor(age)+(age<2?' year old':' years old');
}
