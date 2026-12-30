import { sendRequest, readRequest, closeRequest, contactable } from '../town/persistence-contact.js';
import { askForGroceries, present } from './grocery-help.js';
import { isFree } from './ambitions-plan.js';

const paused=S=>S.ff||S.ctx.catchingUp||S.ctx.time.paused||S.ctx.time.hold;
const quiet=(S,n)=>!n.onPhone&&!n.talkingToPlayer&&!n.chatWith&&!S.ctx.phones?.people?.asleep?.(n.id);
const healthy=(S,n)=>present(S,n,n.home)&&quiet(S,n)&&!n.life.today.caring&&
  !n.life.today.sick&&!n.life.today.youngCare&&!n.life.ill&&!n.life.collecting&&!n.life.foodDrop&&
  n.life.health>=.55&&n.needs.hunger<=.6&&n.needs.energy>=.25&&!n._promise&&!n.tableRun&&
  !S.ctx.commitments?.active?.(n)&&!S.ctx.phones?.plans?.openFor?.(n.id)?.length;
const willing=(n,p)=>(n.rel?.get(p.id)?.aff||0)>=0;

// The helper checks their own kitchen and diary. A contact's disclosure
// does not grant them access to the other person's schedule or food stocks.
function windowFor(S,n,p,food){
  const h=S.hour(),block=S.blockNow(n),a=S.door(n.home),b=S.door(p.home);
  if(!healthy(S,n)||!isFree(block)||block.escort||!a||!b||h<8||h>19)return;
  const distance=Math.hypot(a.x-b.x,a.z-b.z);
  if(distance>220)return;
  const walk=distance*1.6*(S.ctx.time.timeScale||20)/3600/(n.walkSpeed||1.2);
  const end=h+walk+(food ? .5 : .9);
  if(block.e<end||n.life.today.pickup?.some(x=>x.s-.45<end&&x.s+1.5>h)||
    S.ctx.town?.society?.reserved?.(n.id,h,end)||
    n.life.acts?.some(x=>x.s<end&&x.e>h&&(x.cook||x.eat||/sleep|bath|shower|using the loo/.test(x.act))))return;
  if(food&&(!(S.econ()?.pantry?.(n.home)?.food>=(S.homes.get(n.home)?.length||1)*3+1)||
    S.home.st(n.home).gaveDay===S.day()))return;
  return {end,arrive:h+walk};
}
export function supportOptions(S,n,v){
  const p=S.byId.get(v.person),food=v.kind==='groceries';
  if(paused(S)||(!food&&v.kind!=='company')||n.life.supportVisit||!['pending','deferred'].includes(v.state)||
    !S.ctx.town.support.needs(n).includes(v)||!contactable(S.ctx,n,p)||n.home===p.home||!willing(n,p))return [];
  const w=windowFor(S,n,p,food);
  if(!w||S.now()+(w.end-S.hour())*3600+600>=v.until)return [];
  return [{action:'offer',key:v.id,label:food?'Offer to bring food from my cupboard':'Offer to visit and keep them company'}];
}
export function supportTry(S,n,v,key){
  if(!supportOptions(S,n,v).some(x=>x.action===key))return {state:'blocked',text:'I couldn’t make the visit.'};
  const food=v.kind==='groceries';
  const q=n.life.supportVisit={id:v.id,who:v.person,place:S.byId.get(v.person).home,
    food,until:Math.min(v.until,S.now()+3600)};
  sendRequest(S.ctx,q,n.id,q.who,food?'I’ve got food to spare. Shall I bring some round?':
    'Would you like some company? I could pop round for a chat. No pressure.',food?'groceries':'outing',q.until);
  return {state:'started',text:'I offered to come round and waited for a reply.'};
}

function accepts(S,n,p,q){
  const t=p.life.today,earlier=p.life.eveningConfidence;
  const d=t.confided||(earlier?.until>S.now()&&earlier.home===p.home&&earlier);
  if(d?.id!==q.id||d.to!==n.id||d.kind!==(q.food?'groceries':'company')||
    !present(S,p,p.home)||!quiet(S,p)||!willing(p,n)||t.invite&&t.invite!==q.id||t.hosting||
    t.pickup?.some(x=>x.s-.45<S.hour()+1&&x.s+1.5>S.hour())||
    p._promise||p.life.collecting||p.life.foodDrop||p.tableRun||
    S.blockNow(p).e<S.hour()+.75||S.ctx.town.society?.reserved?.(p.id,S.hour(),S.hour()+1))return false;
  if(q.food){
    const house=S.home.st(p.home);
    if(house.helpDay===S.day()||
      S.ctx.town.agency?.persistence?.pending(p,p.life.foodRequest)?.data?.stage||
      S.econ().pantry(p.home)?.food>=S.homes.get(p.home)?.length)return false;
  }else if(!t.caring&&!(p.needs.social<.55)||t.sick||p.needs.energy<.25)return false;
  const trust=(p.rel?.get(n.id)?.aff||0)+S.ctx.town.support.trust(p,n);
  const privatePerson=p.traits?.some(t=>['proud','guarded','aloof'].includes(t));
  return S.hash('offer/'+q.id)%100<55+trust-(privatePerson?25:0);
}
export function checkOffer(S,n){
  const q=n.life.supportVisit;
  if(q&&(S.ff||S.ctx.catchingUp))delete q.since;
  if(!q||paused(S))return;
  const ctx=S.ctx,s=ctx.town.support,p=S.byId.get(q.who),v=s?.needs(n).find(x=>x.id===q.id);
  function stop(text,state='missed'){
    closeRequest(ctx,q);
    if(p?.life?.today?.invite===q.id)delete p.life.today.invite;
    delete n.life.supportVisit;
    s?.close(n,q.id,state,text);
  }
  if(!v||v.state!=='started'||v.until<=S.now()||v.person!==p?.id||v.kind!==(q.food?'groceries':'company')||
     !contactable(ctx,n,p)||
     p.home!==q.place||!willing(n,p))return stop('We couldn’t arrange a visit.');
  if(q.visiting){
    if(q.until<=S.now()||S.blockNow(n)?.act!=='keeping company'||p.life.today.invite!==q.id)
      return stop('The visit fell through.');
    if(!present(S,n,q.place)||!present(S,p,q.place)||!quiet(S,n)||!quiet(S,p)||!willing(p,n)){
      delete q.since;return;
    }
    if(S.now()-(q.last??S.now())>600)delete q.since;
    q.last=S.now();q.since??=q.last;
    if(q.last-q.since<600)return;
    delete n.life.supportVisit;
    delete p.life.today.invite;
    p.needs.social=Math.min(1,p.needs.social+.15);
    s.give({id:'visit/'+q.id,needId:q.id,kind:'company',text:'Came round and stayed for a chat.',
      place:p.home,from:n,to:p});
    return;
  }
  const kind=q.food?'groceries':'outing';
  const read=readRequest(ctx,q,q.replied?p.id:n.id,q.replied?n.id:p.id,kind,q.until);
  if(read===undefined)return;
  if(!read)return stop('We didn’t confirm the visit in time.');
  const reader=q.replied?n:p;
  if(!quiet(S,reader)||reader.driving||reader.carried||reader.life.hospital||
    reader.life.collapsed||reader.override||ctx.justice?.isHeld?.(reader.id))return;
  closeRequest(ctx,q);
  if(!q.replied){
    q.yes=accepts(S,n,p,q);q.replied=true;
    if(q.yes)p.life.today.invite=q.id;
    sendRequest(ctx,q,p.id,n.id,q.yes?'Yes, please. I’m at home now.':'No thanks, I’ll manage.',kind,q.until);
    return;
  }
  if(!q.yes)return stop('They said no. I left it there.','declined');
  const w=windowFor(S,n,p,q.food);
  if(!w||!accepts(S,n,p,q)||p.life.today.invite!==q.id||
      w.end>S.blockNow(p).e||S.now()+(w.end-S.hour())*3600>=v.until)return stop('The visit no longer fitted.');
  if(q.food){
    const sent=askForGroceries(S,p.home,S.homes.get(p.home),S.hour(),{host:p,donor:n,needId:q.id,until:v.until});
    if(!sent)return stop('I couldn’t bring the groceries after all.');
    delete n.life.supportVisit;return;
  }
  q.visiting=true;q.until=S.now()+(w.end-S.hour())*3600;
  S.replan(n,S.hour(),w.end,'visit',p.home,{act:'keeping company',host:p.id,arrive:w.arrive,text:'keeping '+p.first+' company'});
}
