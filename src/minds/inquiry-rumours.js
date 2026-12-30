import { contact, present, willing } from './inquiry-site.js';

// Only a claim already heard by the questioner can start an enquiry. A
// local price, a sign of life, or a gap on a shelf cannot explain a rumour.
export function personalClaims(M,id){
  const out=[];
  for(const r of M.rumours?.items||[]){
    if(!r.place||r.knows.has(id)||(!r.believers.has(id)&&!r.doubters.has(id)))continue;
    if(r.state!=='spreading'&&r.debunkedBy!=='disputed')continue;
    const m=M.file(id)?.mems.find(m=>m.sid===r.sid);
    if(!m&&r.origin!==id)continue;
    const source=m?.heardFrom?.[0]||'self';
    const t=m?.t??r.t0;
    out.push({event:'rumour/'+r.id,version:'claim',kind:'rumour',topic:'rumour',text:r.claim,
      place:r.place,t,day:Math.floor(t/86400)+1,mode:source==='self'?'inferred':'heard',
      source,chain:source==='self'?[]:[source],about:[r.place],uncertain:true,
      confidence:r.doubters.has(id)?.2:.48,valence:r.v});
  }
  return out;
}

// Only called after actual contact. A witness needs their own established
// knowledge of this specific story. A second repetition isn't evidence.
export function checkClaim(M,id,other,event){
  const r=M.rumours.items.find(r=>'rumour/'+r.id===event);
  if(M.vclock||!r||!personalClaims(M,id).some(a=>a.event===event&&M.now().t>=a.t&&M.now().t-a.t<=172800))return;
  const person=M.npc(other);
  const visitor=M.npc(id);
  if(!contact(M.ctx,visitor,person)||!willing(person,visitor)||!present(M.ctx,visitor,r.place)||person.at!==r.place||
    person.workPlace!==r.place&&person.work!==r.place||
    r.knows.get(other)?.sure!==true)return;
  const k=M.knowledge;
  const a=k.list(other,{event}).find(a=>a.version==='correction'&&a.mode==='seen'&&!a.corrected)||
    k.record(other,{event,topic:'rumour',kind:'rumour',place:r.place,mode:'seen',version:'correction',
      text:r.truth,corrects:'claim',confidence:.96,about:[r.place],investigated:true});
  if(!a)return;
  const quote='I work here. '+a.text+'.';
  const heard=k.tell(other,id,a,{channel:'enquiry',quote});
  if(!heard)return;
  if(r.believers.has(id))M.rumours.correct(id,r,other,false);
  else M.rumours.teach(id,r,other,false);
  return heard;
}
