import { portrait } from '../pixel/art/villager.js';

export function peoplePage(ctx,n,add){
  const G=ctx.generations;
  const {teacher,examples,ties}=G.bonds.views(n);
  add('button','‹  Family register','ob-link').dataset.page='family';
  const event=(e,parent)=>{
    const item=add('div','','ob-path-note',parent);
    add('time','Age '+e.age+' · Day '+e.day,'',item);
    add('p',e.text,'',item);
  };
  function header(card,label,id,name,ended){
    const other=G.get(id);
    const h=add('div','','ob-bond-head',card);
    if(other&&!ended)portrait(add('div','','ob-mini',h),other,'neutral');
    const title=add('div','','',h);
    add('div',label,'ob-path-title',title);
    if(!other||ended){add('p',name,'ob-quote',title);return;}
    const btn=add('button',name+'  ›','ob-link',title);
    btn.dataset.who=id;btn.dataset.page='formative';
    btn.title='Follow '+name;
  }
  if(!ties.length&&!examples.length&&!teacher){
    add('p','No stories recorded yet. Look in after a few days of school or shared dinners at home.');
    return;
  }
  if(ties.length)add('h3','Friendships & family');
  for(const tie of ties){
    const card=add('div','','ob-path-now ob-bond');
    header(card,tie.label,tie.other,tie.name,tie.ended);
    if(tie.plan||tie.meetings)add('div',[tie.plan,tie.meetings?tie.meetings+' catch-up'+(tie.meetings===1?'':'s'):''].filter(Boolean).join(' · '),'ob-path-values',card);
    if(tie.ended)add('div','Died on day '+tie.ended,'ob-sub',card);
    if(tie.grief&&!tie.moments.some(m=>m.kind==='comfort'))add('p','Both grieving for '+tie.grief+'.','',card);
    for(const m of tie.moments)event(m,card);
  }
  if(teacher){
    add('h3','School days');
    const card=add('div','','ob-path-now ob-bond');
    header(card,'Favourite teacher',teacher.id,teacher.name);
    event(teacher.turn,card);
    add('div',teacher.lessons+' lessons together','ob-sub',card);
  }
  if(examples.length)add('h3','What I learnt at home');
  for(const r of examples){
    const card=add('div','','ob-path-now ob-bond');
    header(card,r.follows==null?'Still deciding':r.follows?'Following their example':'Finding my own way',r.id,r.name);
    add('div','Day '+r.source.day+' · From '+r.name+'’s life','ob-path-why',card);
    add('p',r.source.text,'',card);
    event(r.turn,card);
    add('div',r.days+' days of influence','ob-sub',card);
  }
}
