import { villageText } from '../core/village-name.js';
import { options } from '../npc/disclosure.js';

const selective=a=>!a.corrected&&!a.private&&!a.doubted;
const uncertain=a=>a.partial||a.conflict||a.mode!=='seen'||a.confidence<.65;
const unresolved=a=>a.version!=='resolved'&&a.version!=='withdrawn';
export function personalEvidence(ctx,n){
  const rows=ctx.minds?.knowledge?.list(n.id)||[],seen=new Set();
  const score=a=>a.confidence+Number(a.conflict)+Number(!!a.intent&&a.intent!=='notice')*.35+
    Math.abs(a.valence||0)*.35+a.day*.5-(a.everyday?.2:0);
  return rows.filter(a=>selective(a)&&unresolved(a)&&ctx.time.day-a.day<=3)
    .sort((a,b)=>score(b)-score(a)).filter(a=>{
      if(seen.has(a.event))return false;
      seen.add(a.event);return true;
    }).slice(0,2).map(a=>({
      id:'account/'+a.event+'/'+a.version+'/'+(a.chain.at(-1)||n.id),event:a.event,day:a.day,
      heard:a.mode!=='seen',kind:a.kind,topic:a.topic,place:a.place,intent:a.intent,
      reaction:a.reaction,mode:a.mode,uncertain:!!uncertain(a),confidence:a.confidence,
      conflict:a.conflict,text:a.text.slice(0,155),source:a.source,
      basis:a.mode==='inferred'||a.uncertain?'inference':a.source!=='self'?'reported':
        a.mode==='heard'?'sound':a.partial?'glimpse':'direct'
    }));
}

export function personalPlans(ctx,n,r,f,evidence,propose){
  const a=f.available;
  for(const m of evidence){
    if(!m.event||m.day<f.day-1||r.plan?.evidence?.some(e=>e.event===m.event))continue;
    const motive=m.reaction||'I’d like a second opinion before I draw conclusions.';
    const suggest=(weight,goal,steps,obstacle,tomorrow,helper)=>propose(weight,goal,motive,obstacle,tomorrow,steps,helper,[m]);
    const activity={sketch:['Sketch the shapes I noticed','sketching'],music:['Try making some music','music'],
      reading:['Set aside some time to read','reading'],writing:['Write down a few ideas','writing'],
      exercise:['Fit in a little exercise','exercise'],
      gardening:['Spend some time gardening','gardening'],study:['Find out more about this','study']}[m.intent];
    if(activity&&!m.conflict&&(m.mode==='seen'||m.mode==='heard'&&m.source==='self'))
      suggest(5,activity[0],[{kind:'practise',subject:activity[1]}],
        'I need a quiet twenty minutes.','Try another angle when I’m free.');
    if(f.age<13||f.health<45)continue;
    if(m.intent==='avoid'&&f.age>=16){
      const place=['park','promenade','library'].find(id=>id!==f.location&&id!==m.place&&a.places.includes(id));
      if(place)suggest(6,'Spend some time away from the disturbance',[{kind:'travel',place}],
        'I’ll have to finish my duties first.','Try a quieter time.');
    }
    if((m.intent==='verify'||m.uncertain)&&m.intent!=='avoid'){
      // Choose among people physically near me. Their notes are not
      // inspected until we actually meet and they decide whether to answer.
      const person=a.nearby.find(id=>id!==m.source&&(n.rel?.get(id)?.aff??0)>=0);
      if(person)suggest(m.conflict?9:5,'Ask someone nearby for a second account',[{kind:'compare',person,event:m.event}],
        'They may have missed it too.','Keep an open mind if our accounts differ.',person);
    }
    if(m.kind!=='street'||m.uncertain)continue;
    const choice=m.intent==='repair'&&m.place===n.home?m.topic:m.intent==='tidy'?'invite':null;
    if(choice&&a.street?.some(row=>row.key===choice))suggest(8,choice==='invite'?'Organise a tidy-up':'Put my frontage in order',
      [{kind:'street',choice,...(choice==='invite'?{}:{target:m.event})}],
      'I need time at home and enough for any materials.','Check what still needs doing.');
    if(m.intent==='offer'||m.intent==='check'){
      const person=a.people.find(id=>n.rel?.has(id)&&ctx.npcs.get(id)?.home===m.place);
      if(!person)continue;
      const text=m.intent==='offer'?'Do you still need a hand with that window?':'Are you all right? I noticed the damaged window.';
      suggest(6,m.intent==='offer'?'Offer a hand with the window':'Check on a neighbour',
        [{kind:a.nearby.includes(person)?'talk':'text',person,text}],
        'They may already have sorted it.','Wait for them to get back to me.',person);
    }
  }
}

export function compare(ctx,n,other,event){
  const K=ctx.minds.knowledge,own=K.list(n.id,{event}).find(a=>selective(a)&&unresolved(a));
  if(!own||!uncertain(own)&&own.intent!=='verify')return {status:'failed',text:'I no longer need another account.'};
  const question='Did you see what happened'+(own.place?' at '+(villageText(ctx.layout.place(own.place)?.name)||'that spot'):'')+'?';
  n.say?.(question,3);
  const direct=K.list(other.id,{event}).find(a=>selective(a)&&a.mode==='seen'&&!a.partial);
  if(!direct){
    other.say?.('I can’t help with that, sorry.',3);
    return {status:'done',text:other.name+' couldn’t confirm what happened.'};
  }
  const choice=options(ctx,other,n.id,direct,{challenge:K.doubts(other.id,n.id,event)})[0];
  if(!choice)return {status:'done',text:other.name+' didn’t answer.'};
  other.say?.(choice.quote,5);
  K.tell(other.id,n.id,direct,{...choice,channel:'street'});
  return {status:'done',text:other.name+(choice.withheld?' didn’t want to discuss it.':' gave me their account. I’ll weigh it up.')};
}
