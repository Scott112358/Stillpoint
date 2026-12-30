import { isFree } from './ambitions-plan.js';
import { contactable, closeRequest, readRequest, sendRequest } from '../town/persistence-contact.js';
import { askForGroceries, present } from './grocery-help.js';

const owner=S=>S.ctx.town?.agency?.persistence;
const enough=(S,n)=>S.econ()?.pantry?.(n.home)?.food>=S.homes.get(n.home)?.length;
const active=(S,n)=>n&&present(S,n,n.home)&&!S.ff&&!S.ctx.catchingUp&&!n.onPhone&&
  !n.talkingToPlayer&&!n.chatWith&&!S.ctx.phones?.people?.asleep?.(n.id);

// Older saves kept only contact IDs. Anchor those once to the last known
// request day so neither a new shortage nor a reload renews the cooldown.
export function recentFoodAsks(k,day){
  if(!Array.isArray(k.foodAsked))return [];
  const last=Number.isInteger(k.requestDay)?Math.min(day,k.requestDay):day;
  return k.foodAsked.slice(-16).map(x=>typeof x==='string'?{id:x,day:last}:x)
    .filter(x=>typeof x?.id==='string'&&Number.isInteger(x.day)&&x.day<=day&&day-x.day<3);
}

function contact(S,n){
  const k=S.home.st(n.home);
  if(k.helpDay===S.day()||n.life.today.invite)return;
  const asked=recentFoodAsks(k,S.day());
  // Choose by existing ties, never by inspecting someone else's purse,
  // availability, timetable, food stocks or willingness to help.
  return (S.ctx.phones?.contacts?.(n.id)||[]).map(c=>S.byId.get(c.id))
    .filter(p=>contactable(S.ctx,n,p)&&p.home!==n.home&&!asked.some(x=>x.id===p.id)&&
      (n.rel?.get(p.id)?.aff??0)>=0)
    .sort((a,b)=>score(b)-score(a))[0];
  function score(p){return (n.rel?.get(p.id)?.aff||0)+(S.ctx.town?.support?.trust(n,p)||0);}
}
function canShop(S,n){
  const h=S.hour(),F=S.food,b=S.blockNow(n);
  return b&&isFree(b)&&h<20&&h+.75<=b.e&&F.errandsToday(n.home)<2&&F.free(n,h)&&
    !n.life.today.caring&&!n.life.today.youngCare&&!F.booked(n,h)&&!n._promise&&
    !S.ctx.commitments?.active?.(n)&&!S.ctx.phones?.plans?.openFor?.(n.id)?.length;
}
export function groceryOptions(S,n,row){
  const result=[];
  if(!active(S,n)||row.data.home!==n.home||enough(S,n)||S.hour()<8||S.hour()>19||row.data.stage)return result;
  if(canShop(S,n))result.push({action:'retry',label:'Use a free stretch to go shopping myself'});
  const p=contact(S,n);
  if(p)result.push({action:'help',key:p.id,label:'Ask a friend or relative if they can spare some food'});
  return result;
}
export function groceryTry(S,n,row,action){
  const d=row.data;
  if(!groceryOptions(S,n,row).some(x=>x.action===action))return {state:'blocked',text:'The opportunity passed.'};
  if(action==='retry'){
    if(!S.food.needShop(n,true))return {state:'blocked',text:'I couldn’t arrange a trip to the shops.'};
    d.stage='shopping';d.by=S.now()+3000;
    return {state:'started',text:'I made time for a shopping trip.'};
  }
  const p=contact(S,n),k=S.home.st(n.home);
  d.by=Math.min(S.now()+3600,row.until);
  d.stage='asked';d.to=p.id;
  k.foodAsked=[...recentFoodAsks(k,S.day()),{id:p.id,day:S.day()}].slice(-16);
  sendRequest(S.ctx,row,n.id,p.id,'We’re short of food. Could you spare anything and bring it round?','groceries',d.by);
  return {state:'started',text:'I asked someone I know for help with groceries.'};
}
export function checkRequest(S,n){
  if(S.ff||S.ctx.catchingUp||S.ctx.time.paused||S.ctx.time.hold)return;
  const P=owner(S),id=n.life.foodRequest,row=P?.pending(n,id);
  function stop(why){
    delete n.life.foodRequest;
    if(row){closeRequest(S.ctx,row);P.drop(n,id,why);}
  }
  if(!row||n.home!==row.data.home||row.until<=S.now())return stop('I can’t keep this request open.');
  const d=row.data;
  if(enough(S,n)&&(active(S,n)||d.stage==='shopping'&&n.inside&&S.blockNow(n)?.kind==='shop')){
    delete n.life.foodRequest;
    closeRequest(S.ctx,row);
    return P.resolve(n,id,'The household has enough food again.');
  }
  if(!d.stage)return;
  if(d.stage==='asked'){
    if(row.state!=='started'||row.domain!=='groceries')return stop('I can’t keep this request open.');
    const read=readRequest(S.ctx,row,n.id,d.to,'groceries',d.by);
    if(read===undefined)return;
    const p=S.byId.get(d.to);
    // Reading the text itself briefly animates the phone.
    if(read&&(n.onPhone||p?.onPhone))return;
    if(!read||!contactable(S.ctx,n,p)||!active(S,n))return stop('We didn’t manage to arrange a delivery.');
    closeRequest(S.ctx,row);
    S.ctx.town?.support?.request({id:'food/'+n.id+'/'+id,from:n,to:p,kind:'groceries',
      essential:true,text:'Asked for help with groceries.'});
    if(active(S,p)&&askForGroceries(S,n.home,S.homes.get(n.home),S.hour(),{host:n,donor:p,id})){
      d.stage='delivery';d.by=p.life.foodDrop.until+300;
      return;
    }
    if(!p.life.hospital&&!p.life.collapsed&&!p.carried&&!p.driving&&!p.onPhone&&!p.override)
      S.text(p,n,'Sorry, I can’t bring groceries round today.',{kind:id,reply:true});
    return stop('No delivery arranged. I’ll leave it there.');
  }
  if(S.now()>=d.by){
    if(d.stage==='delivery')return stop('We missed each other.');
    delete d.stage;
    P.setback(n,{id,domain:'groceries',goal:row.goal,code:'shortage',importance:5,until:row.until,data:d,
      reason:'I still need groceries after that trip.'});
  }
}
