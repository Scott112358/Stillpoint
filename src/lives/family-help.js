import { closeRequest, contactable, readRequest, sendRequest } from '../town/persistence-contact.js';

const family=n=>[n.kin?.partner,...['parents','children','siblings'].flatMap(k=>n.kin?.[k]||[])];
const free=(S,n)=>!n.onPhone&&!n.chatWith&&!n.talkingToPlayer&&!n.driving&&!n.carried&&!n.override&&
  !n.life.hospital&&!n.life.collapsed&&!S.ctx.justice?.isHeld?.(n.id)&&
  !S.ctx.phones.people?.asleep?.(n.id);

// An unaffordable shop can prompt one request to a known relative. A
// shopper cannot look through relatives' bank balances to pick the richest.
export function askRelative(S,n,category){
  const ctx=S.ctx,s=ctx.town.support;
  if(n.age<18||!['food','drink','medicine'].includes(category)||!free(S,n)||S.ff||
    ctx.catchingUp||ctx.time.paused||ctx.time.hold||S.hour()>22)return;
  const house=S.home.st(n.home);
  if(house.fundsDay===S.day())return;
  const eligible=family(n).filter(Boolean).map(id=>S.byId.get(id)).filter(p=>contactable(ctx,n,p)&&
    p.home!==n.home&&(n.rel?.get(p.id)?.aff||0)>=0&&
    !(house.lastRelative===p.id&&S.day()-house.fundsDay<3));
  const score=p=>s.U.aff(n.id,p.id)+s.trust(n,p);
  const p=eligible.sort((a,b)=>score(b)-score(a))[0];
  if(!p)return;
  house.fundsDay=S.day();house.lastRelative=p.id;
  const q=n.life.today.funds={id:['shop',S.day(),n.id,p.id].join('/'),who:p.id,place:n.home,
    category,until:S.now()+3600,before:S.econ().account(n.id)?.balance};
  sendRequest(ctx,q,n.id,p.id,'I couldn’t cover the shopping. Could you help a little today?','groceries',q.until);
}

export function checkRelative(S,n){
  const q=n.life.today.funds,ctx=S.ctx;
  if(!q||S.ff||ctx.catchingUp||ctx.time.paused||ctx.time.hold)return;
  const p=S.byId.get(q.who),E=S.econ(),s=ctx.town.support;
  const read=readRequest(ctx,q,n.id,q.who,'groceries',q.until);
  if(read===undefined||read&&p&&(!free(S,p)||['work','school','sleep','away'].includes(S.blockNow(p)?.kind)))return;
  delete n.life.today.funds;closeRequest(ctx,q);
  if(!read||!contactable(ctx,n,p)||!family(n).includes(p.id)||n.home!==q.place||p.home===n.home||
    !Number.isFinite(q.before)||E.account(n.id)?.balance>q.before||
    !E.shoppingList(n.home)?.some(x=>x.cat===q.category))return;
  s.request({id:q.id,from:n,to:p,kind:'groceries',essential:true});
  const balance=E.account(p.id)?.balance;
  const willing=55+s.U.aff(p.id,n.id)/2+s.bias(p,n,'groceries')+
    (s.U.has(p,['generous','kind'])?15:s.U.has(p,'frugal')?-12:0);
  if(!(balance>80)||p.life.today.lent||(p.rel?.get(n.id)?.aff||0)<0||S.hash(q.id)%100>=willing||
    E.shoppingList(p.home)?.some(x=>x.urgent&&['food','drink','medicine'].includes(x.cat))){
    S.text(p,n,'Sorry, I can’t manage it today.',{kind:'money',reply:true});
    return;
  }
  const amount=Math.floor(Math.min(balance-80,40,15+balance*.05));
  if(amount<1)return;
  const paid=E.pay(p.id,n.id,amount,'family help');
  if(!Number.isFinite(paid)||paid<=0)return;
  p.life.today.lent=true;
  S.food.stats.borrowed++;
  S.food.errandDay.delete(n.home);
  S.text(p,n,'I’ve sent £'+paid+' to help with the shopping.',{kind:'money',reply:true});
  s.give({id:q.id,from:p,to:n,kind:'groceries',amount:paid,text:'Sent some money towards essential shopping.'});
  S.log('borrow',p.name+' sent £'+paid+' to '+n.name+' for shopping',{npc:n.id,from:p.id,amount:paid});
}
