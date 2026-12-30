import { fmtH } from '../town/util.js';

const describe={
  idle:'Carry on',stay:'Settle',watch:'Watch',flee:'Move away',approach:'Come closer'
};
const percent=n=>Math.round(n*100)+'%';

export function animalView(ctx,add){
  add('button','‹  Back to village','ob-link').dataset.page='village';
  add('h3','Animal encounters');
  add('p','Recent reactions to you. Jev can suggest a response. An animal can always move away.','ob-sub');
  const list=ctx.animalJev?.recent||[];
  const remembered=[];
  for(const [id,r] of ctx.animalCare?.records||[]){
    const last=r.history?.at(-1),a=ctx.animals.get(id);
    if(last&&a&&r.species===a.species)remembered.push({a,last});
  }
  if(!list.length&&!remembered.length)add('p','Stand quietly near an animal, then check back here.');
  const jump=remembered.length&&list.length?add('button','Lasting memories  ↓','ob-link'):null;
  for(const a of list){
    const card=add('div','','ob-path-now');
    add('div',(a.source==='jev'?'Jev':'Local')+'  ·  '+fmtH(a.at/3600)+'  ·  '+a.metres.toFixed(1)+' m','ob-path-title',card);
    add('p',a.name+'  ·  '+describe[a.intent],'',card);
    add('div','Trust '+percent(a.trust)+'  ·  Fear '+percent(a.fear),'ob-sub',card);
    add('div',a.reason,'ob-sub',card);
  }
  if(remembered.length){
    const heading=add('h3','Lasting memories');
    if(jump)jump.onclick=()=>heading.scrollIntoView({block:'start'});
    add('p','Animals you have met, starting with the most recent encounter.','ob-sub');
    remembered.sort((a,b)=>b.last.at-a.last.at);
    for(const {a,last} of remembered.slice(0,16)){
      const r=ctx.animalCare.info(a);
      const card=add('div','','ob-path-now');
      add('div',a.name+'  ·  '+r.feeling,'ob-path-title',card);
      add('p',last.event,'',card);
      add('div','Trust '+percent(r.trust)+'  ·  Fear '+percent(r.fear),'ob-sub',card);
    }
  }
}
