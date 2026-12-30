import { priorities } from '../generations/priorities.js';

export function lifeStory(n,add){
  add('button','‹  Family register','ob-link').dataset.page='family';
  add('button','People who shaped me  ›','ob-link').dataset.page='formative';
  const s=n.lifeStory;
  if(!s){add('p','The first notes will appear as the day unfolds.');return;}
  const p=n.persona;
  const subject=priorities[s.focus]?.label||priorities[s.interest]?.label;
  const top=add('div','','ob-path-now');
  add('span',subject||'What matters now','ob-path-title',top);
  if(p.want)add('p','“I want '+p.want+'.”','ob-quote',top);
  if(p.values)add('p','Values '+p.values+'.','ob-path-values',top);
  const topics=Object.entries(s.topics).sort((a,b)=>b[1].strength+b[1].pending-a[1].strength-a[1].pending);
  if(topics.length){
    add('h3','Recent influences');
    for(const [key,t] of topics.slice(0,3)){
      const row=add('div','','ob-path-event');
      add('strong',priorities[key].label,'',row);
      add('span',t.count>1?t.count+' days':'Day '+t.latest.day,'ob-sub',row);
      const line=add('div','','ob-path-meter',row);
      add('i','','',line).style.width=Math.min(100,Math.round(t.strength*100/32))+'%';
      add('p',t.latest.text,'',row);
      if(!t.strength)add('div','Still sinking in','ob-sub',row);
    }
  }
  const changes=[...s.changes,...Object.values(s.chapters)]
    .sort((a,b)=>b.day-a.day);
  const seen=new Set();
  add('h3','Turning points');
  if(!changes.length)add('p','No change of heart recorded yet. Watch how experiences add up over the next few days.');
  for(const e of changes){
    const id=e.day+'/'+e.field;
    if(seen.has(id))continue;
    seen.add(id);
    const item=add('div','','ob-path-note');
    add('time','Age '+e.age+' · Day '+e.day+' · '+({worry:'Concern',want:'Wish',values:'Values'})[e.field],'',item);
    add('p',e.to[0].toUpperCase()+e.to.slice(1)+'.','',item);
    if(e.from)add('div','Previously · '+e.from,'ob-sub',item);
    add('div','Day '+e.evidence.day+' · '+e.evidence.text,'ob-path-why',item);
  }
  if(s.before.want){
    add('h3','First recorded · age '+s.age);
    add('p','“I want '+s.before.want+'.”','ob-quote');
    add('p','Day '+s.since+(s.before.values?' · '+s.before.values:''),'ob-sub');
  }
  if(n.development)add('button','Growing up  ›','ob-link').dataset.page='childhood';
}
