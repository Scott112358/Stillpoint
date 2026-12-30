import { indoors } from '../town/research-wildlife.js';
import { hash } from '../town/util.js';
import { researchTitle } from '../town/research-subject.js';

const books={
  birds:['job_retired'],wildlife:['forest_walk','forest_planning'],
  history:['story_seats','village_press','culture_memory','culture_heirlooms'],architecture:['field_facades','village_homes'],
  politics:['village_mayor','village_council','culture_rota'],economics:['village_prices','village_sums','culture_pricing','culture_trends'],
  astronomy:['field_sky'],machinery:['recipe_repair']
};
const sources=s=>s.id.startsWith('register/')?['forest_walk','forest_planning']:
  s.id==='machine/barn'?['recipe_sow','recipe_repair']:
  s.id==='songbird/school'?['field_birds']:
  s.id.startsWith('songbird/')?['field_birds','forest_planning']:books[s.topic]||[];
export function insideResearch(ctx,n){
  return n?.age>=5&&ctx.npcs?.get?.(n.id)===n&&indoors(ctx,n,'library')&&!ctx.catchingUp&&
    !ctx.time.paused&&!ctx.time.hold&&!n.despawned&&!n.departed&&!n.hidden&&!n.extHidden&&!n.override&&
    !n.life?.dead&&!n.life?.hospital&&!n.life?.collapsed&&!n.chatWith&&!n.talkingToPlayer&&!n.onPhone&&
    !n.carried&&!n.onBus&&!n.driving&&!ctx.justice?.isHeld?.(n.id)&&ctx.library?.loans?.open?.();
}
function next(ctx,n,s,atDesk=false){
  const L=ctx.library;
  if(!L?.get||s.study?.day===ctx.time.day||!s?.id)return;
  for(const key of sources(s)){
    const b=L.get('ref_'+key);
    if(!b?.permanent||b.desk||b.authorId===n.id||atDesk&&L.loans.due(b.id))continue;
    for(let page=0;page<b.pages.length;page++){
      const event='study/'+s.id+'/'+b.id+'/'+page;
      if(!s.keys?.includes(hash(event))&&!s.pages?.includes(hash(event))&&!s.notes?.some(a=>a.event===event))return {b,page,event};
    }
  }
}
export function canRead(ctx,n,s){return !!next(ctx,n,s);}
export function readResearch(ctx,n,s){
  if(!insideResearch(ctx,n))return;
  const item=next(ctx,n,s,true);
  if(!item||!ctx.library.loans.canRead(n.id,item.b.id))return;
  const {b,page,event}=item;
  const r=ctx.library.read(n.id,b.id,page);
  if(!r||r.page!==page||r.id!==b.id||!r.text)return;
  const excerpt=r.text.split(/\n+|(?<=[.!?])\s+/).find(x=>x.length>=29&&x.length<=160)||r.text.slice(0,130)+'…';
  return {event,mode:'read',source:b.id,book:b.id,page,place:'library',
    text:'“'+b.title+'”, page '+(page+1)+' · '+excerpt};
}
const edition=(n,s)=>'study'+hash([n.id,s.id]).toString(36);
const own=(ctx,n,s)=>ctx.library?.get?.(edition(n,s));
// The store places a provisional copy in memory while saving. A submitted
// manuscript is only publishable evidence once that write has settled.
const saving=new WeakMap();
function comparison(s,days){
  const first=days[0],last=days.at(-1);
  const dates='Between days '+first.day+' and '+last.day+', ';
  if(s.topic==='birds'||s.topic==='wildlife'){
    const modes=[...new Set(days.map(a=>a.version))];
    return dates+'I recorded sightings on '+days.length+' different days. '+
      (modes.length>1?'The behaviour varied between visits. ':'I recorded the same activity each time. ')+
      'I cannot tell whether I saw the same individual twice.';
  }
  if(s.topic==='economics'){
    const diff=Math.round(100*(last.price-first.price));
    return dates+(diff?'the price '+(diff>0?'rose':'fell')+' by '+Math.abs(diff)+'p.':
      'my first and last prices matched.')+' One label tells me little about the cost of a whole basket.';
  }
  if(s.topic==='astronomy'){
    const angles=days.map(a=>a.degrees);
    return dates+'my lowest reading was '+Math.min(...angles)+'° and the highest was '+Math.max(...angles)+
      '°. I could only compare the hours when I had a clear view.';
  }
  if(s.id==='archive/library')return dates+'the reader count changed from '+first.count+' to '+last.count+
    '. It measures how many readers opened the book. I cannot tell who finished it.';
  return {architecture:'I would put these details on the same plan and check the scale against a measured drawing.',
    machinery:'Moving and stopped vehicles can both be in service. My visits were too short to measure a full working day.',
    politics:'I compared dated public notices. Those notices say nothing about individual votes.',
    history:'The register records changes in land use. A return visit could show what has changed on the ground.'}[s.topic];
}
function manuscript(ctx,n,s){
  if(!researchTitle(ctx,s))return;
  const a=s.study;
  if(!a||a.mode!=='read'||a.day>ctx.time.day||a.source!==a.book||a.private||a.doubted||a.corrected||
    !sources(s).some(k=>'ref_'+k===a.book)||a.event!=='study/'+s.id+'/'+a.book+'/'+a.page)return;
  const b=ctx.library?.get?.(a.book);
  if(!b?.permanent||!b.pages[a.page]||!b.readers?.[n.id])return;
  const seen=[s.origin,...s.notes].filter(x=>x&&x.mode==='seen'&&x.source==='self'&&x.place===s.place&&
    !x.private&&!x.doubted&&!x.corrected&&x.day<=ctx.time.day&&x.event==='field/'+s.id+'/'+x.day);
  const days=[...new Map(seen.map(x=>[x.day,x])).values()].sort((a,b)=>a.day-b.day);
  if(days.length<2)return;
  const title=('Field notes · '+s.title+' · '+n.name).slice(0,80);
  const pages=['What I found\n\n'+comparison(s,days)];
  for(let i=0;i<days.length;i+=4)
    pages.push(days.slice(i,i+4).map(x=>'Day '+x.day+'\n'+x.text).join('\n\n'));
  if(s.risk?.place===s.place&&s.risk.mode==='seen'&&s.risk.source==='self'&&!s.risk.private&&
     !s.risk.corrected&&!s.risk.doubted&&s.risk.day<=ctx.time.day)
    pages.push('Register check · Day '+s.risk.day+'\n\n'+s.risk.text);
  pages.push('What I read\n\n'+b.title+' by '+b.author+', page '+(a.page+1)+'. I consulted this page on day '+
    a.day+'.\n\nThese are observations from particular visits. Other visitors may see something different.');
  const category={history:'local',architecture:'local',politics:'politics',economics:'politics',machinery:'hobbies'}[s.topic]||'science';
  return {id:edition(n,s),title,category,pages,blurb:'A dated record of '+days.length+' visits, with a reference to “'+b.title+'”.'};
}
export function canPublish(ctx,n,s){
  if(!ctx.library||n.age<18||s.submission&&!s.submission.failed||s.publication||!s.readings||s.visits<2||own(ctx,n,s))return false;
  const id=edition(n,s);
  if(ctx.library.pending().some(b=>b.id===id)||ctx.library.archived().some(b=>b.id===id))return false;
  return !!manuscript(ctx,n,s);
}
export function publishResearch(ctx,n,s){
  if(!insideResearch(ctx,n)||!canPublish(ctx,n,s)||!ctx.library.computerReady(n))return;
  const draft=manuscript(ctx,n,s),sent=ctx.library.offerCopy(n,draft);
  if(!sent)return;
  // Record the reply against this exact subject only. Reconcile with the
  // live shelf on a game turn, never mutate a different slot from a callback.
  const state={pending:true};
  saving.set(s,state);
  const settled=result=>{state.pending=false;state.failed=!result?.ok&&!result?.queued;};
  Promise.resolve(sent).then(settled,()=>settled(null));
  return {mode:'submitted',event:'submitted/'+draft.id+'/'+ctx.time.worldSeconds,source:'self',place:'library',book:draft.id,
    text:'I submitted “'+draft.title+'” at the library computer.'};
}
export function publication(ctx,n,s){
  if(!s.submission||s.publication||s.submission.book!==edition(n,s)||saving.get(s)?.pending)return;
  const b=own(ctx,n,s);
  if(!b){
    const id=s.submission.book;
    if(!ctx.library.pending().some(row=>row.id===id)&&!ctx.library.archived().some(row=>row.id===id)&&
      (saving.get(s)?.failed||ctx.time.worldSeconds-s.submission.t>=600))s.submission.failed=true;
    return;
  }
  if(!b||b.authorId!==n.id||!b.published||b.published.day>ctx.time.day)return;
  return {mode:'published',event:'published/'+b.id,source:b.id,book:b.id,place:'library',
    text:'“'+b.title+'” went on the library shelf on day '+b.published.day+'.'};
}
