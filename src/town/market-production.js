import { products } from './market-goods.js';
import { hash, money } from './util.js';
import { GOODS } from './heirloom-goods.js';

export const fail=msg=>({ok:false,msg});
export const round=v=>Math.round(v*100)/100;
export const owner=r=>r.type==='established'?'market':r.owner;
export const key=a=>a==='player'?a:a?.id;
const live=(b,now)=>!b.expires||b.expires>now;
export function books(r){
  return r.trade??={lots:[],prices:{},revision:0,revenue:0,costs:0,sales:0,waste:0,
    reputation:50,source:'',local:0,imported:0,next:0,labels:{}};
}
function prune(t,now){
  const valid=t.lots.filter(b=>live(b,now)&&b.qty>0);
  if(valid.length===t.lots.length)return;
  for(const b of t.lots)if(!live(b,now))t.waste+=b.qty;
  t.lots=valid;
  t.revision++;
}
function source(M,p){
  if(p.used)return {label:'Bring it in person',cost:0};
  const R=M.ctx.town?.rural;
  // Buy only output already in a producer's store, never a van load, an
  // unharvested field or a workshop's reserved supply of components.
  const site=R?.sites().find(s=>R.produces(s.id,p.input)&&R.stock(s.id,p.input)>=p.units&&
    !M.ctx.econ?.ceased?.(s.id));
  if(site)return {supplier:R.account(site.id),site:site.id,label:R.name(site.id),cost:p.cost};
  if(p.local)return {label:'Waiting for a local batch',cost:p.cost};
  return {supplier:'outside',label:'Goods depot',cost:round(p.cost*1.35)};
}
function eligible(O,r,i){
  return i&&O.owns(i,r.owner)&&!O.locked(i)&&!i.heirloom&&!i.bequest&&i.condition>=20&&
    GOODS[i.kind].category==='Books'&&O.value(i,r.owner)<25&&
    (r.owner==='player'||O.preference(O.U.npc(r.owner),i)==='sell');
}
export function currentBook(M,r,b){
  const O=M.ctx.town.possessions,i=O.get(b?.copy);
  return eligible(O,r,i)&&i.place==='carried'&&i.revision===b.version?i:undefined;
}
function output(M,row,p){
  const {ctx,U}=M;
  if(p.legacy)return {...p,price:ctx.econ?.price?.('market',p.id),stock:ctx.econ?.stock?.('market',p.id)||0,home:0};
  const t=books(row), now=U.now(), delivery=source(M,p);
  let stock=0,home=0,expires=0;
  let copy;
  for(const b of t.lots){
    if(b.id!==p.id||!live(b,now))continue;
    if(p.used){
      copy=currentBook(M,row,b);
      if(!copy)continue;
    }
    if(b.counter)stock+=b.qty;else home+=b.qty;
    if(b.expires&&(!expires||expires>b.expires))expires=b.expires;
  }
  return {...p,stock,home,expires,cost:delivery.cost,source:copy?GOODS[copy.kind].name+' · '+copy.condition+'%':p.source+' · '+delivery.label,
    price:t.labels[p.id]===p.name?t.prices[p.id]:p.price};
}

export class Production {
  constructor(M){this.M=M;this.busy=false;}
  current(r){
    const M=this.M;
    return !!r&&!r.trust&&M.get(r.id)===r&&r.type!=='keepsake'&&!!owner(r)&&
      (r.type==='established'||r.due>M.U.now()&&M.identity(r.owner)===r.person);
  }
  offers(r){return this.current(r)?products(r).map(p=>output(this.M,r,p)):[];}
  report(r){
    const {M}=this, {U}=M, t=books(r);
    const costs=round(t.costs+(r.rent||0)+(r.wages||0)+(t.promotion||0));
    const competition=M.list().filter(x=>x!==r&&x.owner&&x.business===r.business&&M.isOpen(x)).length;
    const waste=t.waste+t.lots.reduce((s,b)=>s+(live(b,U.now())?0:b.qty),0);
    const lines=this.offers(r);
    return {revenue:t.revenue,costs,sales:t.sales,profit:round(t.revenue-costs),waste,competition,
      reputation:t.reputation,source:t.source,local:t.local,imported:t.imported,materials:t.costs,promotion:t.promotion||0,
      stock:lines.reduce((s,p)=>s+p.stock,0),home:lines.reduce((s,p)=>s+p.home,0)};
  }
  authorised(a,r){
    const {M}=this;
    return this.current(r)&&r.owner===key(a)&&r.type!=='established'&&
      (a==='player'||a&&a.age>=18&&M.U.npc(a.id)===a&&!a.despawned&&!a.departed&&!a.life?.dead);
  }
  setPrice(a,id,sku,price){
    const {M}=this, r=M.get(id);
    if(!this.authorised(a,r))return fail('Only the current tenant can price goods.');
    const p=products(r).find(i=>i.id===sku),t=books(r);
    if(!p||!Number.isFinite(price)||round(price)!==price||price<p.min||price>p.max)
      return fail(p?'Choose a price between '+money(p.min)+' and '+money(p.max)+'.':'Unknown product.');
    t.prices[sku]=price;t.labels[sku]=p.name;t.revision++;
    return {ok:true,msg:'New price · '+money(price),price};
  }
  canProduce(a,id,sku){return this.make(a,id,sku,false);}
  produce(a,id,sku){return this.make(a,id,sku,true);}
  make(a,id,sku,apply){
    const {M}=this, {ctx,U}=M, r=M.get(id);
    if(this.busy||!this.current(r))return fail('The pitch is unavailable.');
    const fixed=r.type==='established';
    if(fixed){
      if(!a||M.seller(r)!==a||!M.isOpen(r))return fail('The counter needs a trader.');
    }else{
      if(!this.authorised(a,r)||!ctx.town.possessions?.atHome(a))return fail('Prepare batches at your own home.');
      if(a!=='player'&&(a.life?.collapsed||a.onBus||a.driving||a.override||a.carried||a.chatWith||
        U.busy(a,U.hour(),U.hour()+.2)||U.asleep(a)||a.life?.acts?.some(b=>b.s<=U.hour()&&b.e>U.hour()&&!b.leisure&&!b.makingStock)))
        return fail('No free time at home.');
    }
    const p=products(r).find(i=>i.id===sku);
    if(!p||p.legacy)return fail('That product is not made here.');
    const now=U.now(),t=books(r);
    if(p.id==='trial'&&t.trial.made&&!t.trial.adopted)return fail('Review the test batch before making more.');
    if(t.next>now)return fail('Next batch in '+Math.ceil((t.next-now)/60)+' minutes.');
    if(p.used){
      if(t.lots.some(b=>b.copy&&currentBook(M,r,b)))return fail('You already have a book listed.');
      const O=ctx.town.possessions;
      const i=O.list(a).find(i=>eligible(O,r,i)&&O.accessible(i,a)&&O.fits(a,'carried',i));
      if(!i)return fail('Bring an unprotected book with room to carry it.');
      const msg='List your copy of '+GOODS[i.kind].name+' at the stall.';
      if(apply){
        if(!O.relocate(i,'carried'))return fail('No room to carry this book.');
        t.lots=t.lots.filter(b=>!b.copy);
        t.lots.push({id:sku,qty:1,counter:false,copy:i.id,version:i.revision,maker:r.owner,made:now,expires:0});
        t.revision++;
      }
      return {ok:true,msg,price:0};
    }
    const inStock=t.lots.reduce((s,b)=>s+(live(b,now)?b.qty:0),0);
    if(inStock+p.qty>(r.type==='casual'?12:r.premises?48:24))return fail('No storage space for that batch.');
    const {supplier,site,label,cost}=source(M,p), payer=owner(r);
    if(!supplier)return fail('Waiting for enough local stock.');
    const balance=ctx.econ.account(payer);
    if(!balance?.kind||balance.balance-cost<(fixed||a==='player'?0:45))return fail('Not enough spare cash for materials.');
    const msg=p.qty+' × '+p.name+' · '+label+' · '+money(cost);
    if(!apply)return {ok:true,msg,price:cost};
    this.busy=true;
    try{
      if(ctx.econ.pay(payer,supplier,cost,'Market materials · '+p.name)!==cost)return fail('Supplier payment refused.');
      if(site&&!ctx.town.rural.take(site,p.input,p.units)){
        ctx.econ.pay(supplier,payer,cost,'Reversed market order');
        return fail('Materials no longer available.');
      }
      prune(t,now);
      const hours=!p.food?0:r.business==='preserves'?72:p.id==='fish'?10:24;
      t.lots.push({id:sku,qty:p.qty,counter:fixed,made:now,expires:hours?now+hours*3600:0,
        cost,source:label,site:site||'outside',maker:payer,local:!!site});
      t.source=label;t.costs=round(t.costs+cost);
      if(p.id==='trial'){
        t.trial.made+=p.qty;t.trial.cost=round(t.trial.cost+cost);
        M.culture?.log(r,'Made '+p.qty+' × '+p.name+' using '+p.source+' from '+label+' for '+money(cost)+'.');
      }
      t[site?'local':'imported']+=p.units;
      t.revision++;t.next=now+(fixed?3600:p.kind?1800:1200);
      return {ok:true,msg,price:cost};
    }finally{this.busy=false;}
  }
  open(r){
    if(!this.current(r))return;
    const {M}=this, t=books(r);
    prune(t,M.U.now());
    const a=M.seller(r);
    if(!a)return;
    if(r.type==='established'){
      const p=products(r)[0];
      if(p&&!p.legacy&&!t.lots.length)this.produce(a,r.id,p.id);
      return;
    }
    const holder=this.authorised(a,r);
    if(!(holder||M.expansion?.worker(r)===a)||!M.at(a,r,'counter'))return;
    for(const b of t.lots)if(!b.counter&&(!b.copy||holder&&currentBook(M,r,b))){b.counter=true;t.revision++;}
  }
  prepare(n,r){
    if(!this.authorised(n,r))return fail('No trading agreement.');
    const lines=this.offers(r);
    const trial=r.trade?.trial;
    if(trial&&!trial.made){
      const now=this.M.U.now(),result=this.produce(n,r.id,'trial');
      if(result.ok||r.trade.next>now)return result;
      // The idea is not a standing order. Keep trading with affordable
      // lines and put it aside after a day without materials or room.
      if(!trial.blocked){
        this.M.culture?.log(r,trial.name+' on hold. '+result.msg);
        trial.blocked=now;
      }else if(now-trial.blocked>=86400)this.M.culture?.choose(n,r,'retire');
    }
    if(lines.reduce((s,p)=>s+p.home+p.stock,0)>=8)return fail('Enough stock for now.');
    const choices=lines.filter(p=>p.home+p.stock<3&&(p.id!=='trial'||trial.adopted));
    const rank=p=>(p.home+p.stock)*30+(p.id==='special'?-10:p.id==='trial'&&trial.adopted?-25:0)+hash([r.owner,p.id,this.M.U.day()])%10;
    choices.sort((a,b)=>rank(a)-rank(b));
    for(const p of choices){
      const made=this.produce(n,r.id,p.id);
      if(made.ok)return made;
    }
    return fail('No batch ready to start.');
  }
}
