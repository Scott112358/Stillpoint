import { travel, isAvailable } from '../town/agency-actions.js';
import { makeU } from '../town/util.js';
import { recommend, finished } from './learning.js';

const wait=text=>({status:'wait',text});
const fail=text=>({status:'failed',text});

// A model may request a subject. IDs, progress, availability and dates
// always come from the library itself. Never put an unread text in a prompt.
export function enquiry(L,n,step){
  const ctx=L.ctx,U=makeU(ctx),now=U.now();
  if(!L.loans.open())return fail('The library is closed.');
  if(!L.loans.here(n.id)){
    if(step.book)return fail('I had to leave before I finished reading.');
    return travel(U,n,step);
  }
  if(n.override||n.onBus||n.driving||n.carried||U.sick(n)||ctx.justice?.isHeld?.(n.id))
    return fail('My visit was interrupted.');
  if(!n.hidden&&!isAvailable(ctx,n))return fail('Another commitment interrupted my reading.');
  if(!step.book){
    const b=step.edition?L.catalogue.get(step.edition):recommend(L,n,step.topic)[0];
    if(step.edition&&(!b||b.desk||b.authorId===n.id||L.loans.out(b.id)))
      return fail('The copy of “'+step.topic+'” I wanted is no longer on the shelf.');
    if(!b)return fail('I could not find an unread copy on '+step.topic+' today.');
    step.book=b.id;step.since=now;step.next=now+600;
    return wait('Looking up '+step.topic+' in the index. I found “'+b.title+'”.');
  }
  const b=L.catalogue.get(step.book);
  if(!b||!L.loans.canRead(n.id,b.id))return fail('That copy is no longer on the shelf.');
  if(now<step.next)return wait('Reading “'+b.title+'”.');
  if(!finished(L,n.id,b)){
    const page=L.state.reading?.[n.id]?.pages[b.id]||0;
    const r=L.read(n.id,b.id,page);
    if(!r)return fail('I could not continue reading.');
    if(!r.last){
      step.next=now+600;
      return wait('Reading “'+b.title+'” · page '+(page+1)+' of '+b.pages.length);
    }
  }
  return {status:'done',text:'Finished “'+b.title+'” by '+b.author+' at the library.'};
}
