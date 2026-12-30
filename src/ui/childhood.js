import { interests,keys } from '../generations/development.js';
import { portrait } from '../pixel/art/villager.js';

export function siblings(G,n){
  return n.kin.siblings.map(G.get).filter(x=>x?.development&&!x.life.dead)
    .sort((a,b)=>Number(b.home===n.home)-Number(a.home===n.home)||Math.abs(a.age-n.age)-Math.abs(b.age-n.age));
}

export function childhood(ctx,n,add,compare){
  const G=ctx.generations,d=n.development;
  add('button','‹  Family register','ob-link').dataset.page='family';
  if(!d){add('p','Childhood notes begin at school age.');return;}
  const family=siblings(G,n);
  const peer=family.find(x=>x.id===compare)||family[0];
  const pair=peer?[n,peer]:[n];
  const labelFor=x=>[n,...family].some(y=>y!==x&&x.first===y.first)?x.first+' ('+x.age+')':x.first;
  const panels=add('div','','ob-children');
  for(const x of pair){
    const card=add('div','','ob-child',panels);
    portrait(add('div','','ob-mini',card),x,'happy');
    add('strong',x.first+' · '+x.age,'',card);
    const r=x.development;
    const voice=r.outgoing>=72?'Outgoing':r.outgoing<31?'Quiet':'Easy in familiar company';
    add('div',r.lead?interests[r.lead].label:'Exploring','',card);
    add('div',voice,'ob-sub',card);
  }
  const label=peer?'Growing up together':'Growing up';
  add('h3',peer&&n.home!==peer.home?'Sibling stories':label);
  const scores=add('div','','ob-interests');
  for(const k of [...keys,'outgoing','careful']){
    const name=interests[k]?.label||(k==='outgoing'?'Outgoing':'Thrifty');
    const row=add('div','','ob-interest',scores);
    const bar=x=>{
      const r=x.development;
      const value=Math.round(r.score[k]??r[k]);
      const rail=add('div','','',row);
      rail.title=x.first+' · '+name+' '+value+' / 100';
      rail.setAttribute('aria-label',rail.title);
      rail.setAttribute('role','img');
      const fill=add('i','','',rail);fill.style.width=value+'%';
    };
    bar(n);add('span',name,'',row);
    if(peer)bar(peer);else add('div','','ob-empty',row);
  }
  if(family.length>1){
    const next=family[(family.indexOf(peer)+1)%family.length];
    add('button','Compare with '+labelFor(next)+'  ›','ob-link').dataset.compare=next.id;
  }
  const shared=d.lesson&&peer?.development.lesson?.day===d.lesson.day;
  const project=shared?d.lesson:null;
  if(project||pair.some(x=>x.development.lesson)){
    add('h3',project?project.topic+' · Day '+project.day:'Last school project');
    for(const x of pair){
      const note=x.development.lesson;if(!note)continue;
      const entry=add('div','','ob-saying');
      add('b',labelFor(x)+(project?'':' · '+note.topic+' · Day '+note.day),'',entry);
      add('p','“'+note.text+'”','',entry);
    }
  }
  if(peer){
    const follow=add('button','Follow '+labelFor(peer)+'  ›','ob-link');
    follow.dataset.who=peer.id;follow.dataset.page='childhood';follow.dataset.with=n.id;
  }
  const lessons=new Map();
  for(const [i,x] of pair.entries())for(const r of G.bonds.views(x).examples){
    const key=r.id+'/'+r.topic;
    if(!lessons.has(key))lessons.set(key,[]);
    lessons.get(key).push({i,r});
  }
  if(lessons.size){
    add('h3','Lessons from home');
    const score=group=>group.length===1?0:group[0].r.follows===group[1].r.follows?1:2;
    for(const group of [...lessons.values()].sort((a,b)=>score(b)-score(a))){
      const {name,topic}=group[0].r;
      add('div',name+' · '+({work:'Work',money:'Money',care:'Caring for others'})[topic],'ob-path-values');
      for(const {i,r} of group){
        const entry=add('div','','ob-saying'+(i===1?' ob-second':''));
        add('b',labelFor(pair[i])+' · Age '+r.turn.age+' · Day '+r.turn.day,'',entry);
        add('p','“'+r.turn.text+'”','',entry);
      }
    }
  }
  for(const x of pair){
    const r=x.development;
    add('h3',labelFor(x)+' · '+(r.graduated?'At eighteen':'What matters'));
    const people=add('button','People who shaped '+labelFor(x)+'  ›','ob-link');
    people.dataset.page='formative';
    if(x!==n)people.dataset.who=x.id;
    const want=r.atEighteen?.want||interests[r.lead]?.want;
    if(want)add('p','“I want '+want+'.”','ob-quote');
    else add('p','Still trying things out.');
    const values=r.graduated?r.atEighteen?.values:x.persona.values;
    if(values)add('p','Values '+values+'.');
    const notes=[r.turn,r.ambition,r.friend,r.home,r.money,r.loss,...r.moments].filter(Boolean);
    const seen=new Set();
    for(const note of notes){
      if(seen.has(note.text)||note.kind==='lesson'&&note.day===r.lesson?.day&&note!==r.turn)continue;
      seen.add(note.text);
      const entry=add('div','','ob-line');
      const when=note.age<1?'Baby':'Age '+note.age;
      add('time',when+' · Day '+note.day+(note===r.turn?' · Turning point':''),'',entry);
      add('p',note.text+(note.teacher?' · '+note.teacher:''),'',entry);
    }
    add('p','Since day '+r.since+' · '+r.lessons+' school projects · '+r.company+' social moments','ob-sub');
  }
}
