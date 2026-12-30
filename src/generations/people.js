import { DAYS, fmtH } from '../town/util.js';
import { estranged } from '../town/estrangement.js';

const moods={rivalry:'Playground rivals',jealousy:'Sibling rivalry',bullying:'Bullying at school'};
function status(p,i){
  if(p.ended)return p.best?'In memory · school best friend':'In memory';
  if(p.apology)return 'An apology offered';
  if(p.hurt)return moods[p.hurt.kind];
  if(p.comfort)return 'Closer after loss';
  if(p.peace&&!p.best)return 'Made peace';
  if(p.best)return 'Best friends since school';
  if(p.protection)return p.protection.words[i].startsWith('I ')?'Looking out for a sibling':'Looked after by a sibling';
  if(p.siblings)return 'Growing up together';
  return 'School friends';
}

export function portraits(G,n){
  const file=G.s.people[n.id];
  const teacher=file?.teachers?.[file.teacher];
  const examples=Object.values(file?.examples||{}).filter(r=>r.turn).sort((a,b)=>b.turn.day-a.turn.day);
  const ties=[];
  for(const p of Object.values(G.s.bonds||{})){
    if(p.a!==n.id&&p.b!==n.id)continue;
    const i=p.a===n.id?0:1,other=i?p.a:p.b;
    const r=p.ritual;
    const meeting=r&&G.soc?.state.sessions?.find(x=>x.id===r.id&&x.day===G.day&&!x.cancelled&&!x.credited&&G.hour<x.start+1.5);
    const notes=[...p.notes,p.best,p.protection,p.game,p.first].filter(Boolean);
    const seen=new Set();
    const moments=[];
    for(const e of notes){
      if(seen.has(e.kind))continue;
      seen.add(e.kind);
      moments.push({day:e.day,age:e.ages[i],kind:e.kind,text:e.words[i]});
    }
    const best=p.best,age=best?.ages[i];
    const name=p.names[1-i];
    const grown=n.age>=18&&G.get(other)?.age>=18;
    const regular=r&&grown&&G.bonds.current(r.id);
    const place=regular?G.soc?.U.placeName?.(r.place)||r.place:'';
    const plan=meeting?'Today at '+fmtH(meeting.start)+' · '+place:regular?
      DAYS[r.weekday]+'s · '+place:'';
    const distant=!p.ended&&estranged(G.ctx,n,other);
    const label=distant?'Not speaking at present':status(p,i);
    ties.push({other,name,label,age,moments,plan:distant?'':plan,distant,meetings:r?.meetings??p.meetings??0,ended:p.ended,
      siblings:p.siblings,grief:p.grief?.name,best:!!best,hurt:p.hurt?.kind,apology:!!p.apology,
      score:(p.best?9:p.hurt?7:p.siblings?6:p.peace?5:1)-(p.ended?3:0)});
  }
  ties.sort((a,b)=>b.score-a.score||(b.moments[0]?.day||0)-(a.moments[0]?.day||0));
  return {teacher,examples,ties};
}

function account(t){
  const first=t.moments.find(x=>x.kind==='play');
  const detail=t.moments[0];
  const end=t.ended?' '+t.name+' died on day '+t.ended+'.':'';
  if(t.best){
    if(t.distant)return t.name+' and I were best friends at school. I’d rather leave it there.';
    const count=t.meetings===1?' We’ve had one catch-up.':t.meetings?' We’ve had '+t.meetings+' catch-ups.':'';
    const plan=t.plan.replace(' · ',' at ');
    const routine=!plan?'':plan.startsWith('Today')?' We arranged to meet '+plan.replace('Today','today')+'.':
      ' We try to meet on '+plan+'.';
    const early=first&&first.age!==t.age?'We already knew each other when I was '+first.age+'. ':'';
    return early+t.name+' and I became best friends when I was '+t.age+'.'+(first?' '+first.text:'')+count+routine+end;
  }
  const grief=t.grief?' We lost our parent '+t.grief+'.':'';
  const hurt=t.moments.find(m=>m.kind in moods);
  const past=hurt&&hurt!==detail?' '+hurt.text:'';
  const situation=t.apology?' We haven’t made peace yet.':'';
  return (t.siblings?t.name+' is my sibling.':'At school I knew '+t.name+'.')+past+grief+
    (detail?' '+detail.text:'')+situation+end;
}

export function recollection(G,n,cue=''){
  const {teacher,examples,ties}=portraits(G,n);
  const words=cue.toLowerCase();
  const named=ties.find(t=>words.includes(t.name.toLowerCase()))||
    ties.find(t=>words.split(/[^a-z'-]+/).includes(t.name.split(' ')[0].toLowerCase()));
  const school=teacher?.turn.text;
  const money=examples.find(x=>x.topic==='money');
  let answer,grounding='',parentAge;
  if(/favou?rite teacher|teacher.*(?:like|inspir|favou?rite)/i.test(cue))answer=school;
  else if(money&&/frugal|money|saving|penn(y|ies)|going without|spend/i.test(cue)&&
    !/borrow|lend|give me|buy|sell|price|how much money|pay me/i.test(cue)){
    answer=n.age<18?money.turn.text:'When I was '+money.turn.age+', I remember thinking, “'+money.turn.text+'”';
    parentAge=money.source.age;
    const stance=money.follows==null?'were still undecided':money.follows?'agreed with putting money aside':'pushed back against worrying about every penny';
    grounding=' Your parent '+money.name+' was careful with money. Their own recorded experience'+
      (money.source.age!=null?' at age '+money.source.age:'')+': “'+money.source.text+'”'+
      ' Your separate reaction at age '+money.turn.age+': you '+stance+
      '. Keep these two perspectives distinct. Do not invent a childhood for your parent or possessions or savings for yourself.';
    if(n.age>=18)grounding+=' That was then. These days you '+(n.lifeStory?.careful>=60?'prefer to save.':
      n.lifeStory?.careful<25?'feel less need to hold money back.':'take a balanced view of spending.');
  }
  else if(/learn.*(?:parent|home)|take after|family influence/i.test(cue))answer=examples[0]?.turn.text;
  else if(/\bfriend|sibling|sister|brother|bully|bullied|rival|jealous|made peace|left out|meet up|apolog|fell out|reconcil/i.test(cue)||named&&/remember|know|think of|tell me about|what happened/i.test(cue)){
    const sibling=/sibling|sister|brother|jealous/i.test(cue);
    const conflict=/bully|bullied|rival|jealous|made peace|left out|apolog|fell out|reconcil/i.test(cue);
    const t=named||ties.find(x=>(!sibling||x.siblings)&&(conflict?x.moments.some(m=>m.kind in moods):sibling||x.best));
    if(t)answer=account(t);
  }
  const background=[ties.length&&ties[0].score>1?account(ties[0]):'',examples[0]?.turn.text,school].filter(Boolean);
  return {answer,parentAge,fact:answer?answer+grounding:background.slice(0,2).join(' ')};
}

// The model sometimes moves a recent missed meal into the parent's childhood.
// Correct only that dated claim, leaving the speaker's response and choices intact.
export function correctChronology(out,age){
  if(!(age>=18)||!out.ai)return;
  const childhood=/\bwhen (she|he|they|mum|dad) (was|were) (?:little|young|a (?:child|kid)|growing up)\b/gi;
  for(const key of ['say','remember']){
    if(typeof out[key]!=='string')continue;
    out[key]=out[key].replace(/[^.!?]+/g,sentence=>/went without|go(?:ing)? without|missed (?:lunch|dinner|breakfast)|short of money|behind on (?:the )?bills/i.test(sentence)?
      sentence.replace(childhood,'when $1 $2 '+age)
        .replace(/\b(mum|dad|she|he|they)\b([^.!?]*?)\bas a (?:kid|child)\b/gi,'$1$2at age '+age):sentence);
  }
}
