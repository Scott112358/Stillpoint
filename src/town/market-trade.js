import { hash, money, clamp } from './util.js';
import { GOODS } from './heirloom-goods.js';
import { products } from './market-goods.js';
import { Production, owner, key, fail, books, round, currentBook } from './market-production.js';

const subjects={reading:'Books',baking:'Kitchen',birds:'Outdoors',gaming:'Toys',knitting:'Clothing'};
const appliance=new Set(['washer','washerdryer','tub','vacuum','upright','mixer','radio','player']);
const changed=()=>fail('This offer has changed. Check the counter again.');

export class MarketTrade extends Production {
  constructor(M){
    super(M);
    this.quotes=new WeakMap();
  }
  customer(a,r){
    const {M}=this;
    if(a==='player')return M.ctx.player?.stats&&M.at(a,r,'stand');
    return a&&a.age>=18&&a.role==='townsfolk'&&M.U.npc(a.id)===a&&!a.despawned&&!a.departed&&
      !a.hidden&&!a.carried&&!a.onBus&&!a.driving&&!a.override&&!a.life?.dead&&!a.life?.collapsed&&
      !M.U.sick(a)&&!M.ctx.justice?.isHeld?.(a.id)&&!a.talkingToPlayer&&!a.chatWith&&
      !M.U.busy(a,M.U.hour(),M.U.hour()+.01)&&M.at(a,r,'stand');
  }
  repairs(a){
    return this.M.ctx.town.possessions?.list(a).filter(i=>i.place==='carried'&&!i.equipped&&
      i.condition<100&&appliance.has(i.kind)).sort((x,y)=>x.condition-y.condition)||[];
  }
  quote(a,id,sku,targetId){
    const {M}=this, {ctx,U}=M, E=ctx.econ, O=ctx.town.possessions;
    const r=M.get(id);
    if(!this.current(r)||!M.isOpen(r))
      return fail('This pitch is closed.');
    if(!this.customer(a,r))return fail('Stand at the customer side of this counter.');
    if(a==='player'&&id===5&&ctx.ui?.tillAt?.('market')?.ready()===false)
      return fail('Return to the staffed bread counter.');
    const seller=M.seller(r);
    if(!seller||r.type!=='established'&&!M.at(seller,r,'counter'))return fail('Wait for the trader to return.');
    if(key(a)===key(seller)||key(a)===owner(r))return fail('You cannot buy from your own stall.');
    if(r.type!=='established')this.open(r);
    const p=this.offers(r).find(x=>x.id===sku);
    if(!p?.stock||!(p.price>0))return fail('None ready at this stall.');
    const payer=E.account(key(a));
    if(!payer?.kind||!E.account(owner(r))?.kind||payer.balance<p.price)return fail('Not enough money to trade.');
    if(a!=='player'&&(payer.balance-p.price<45||p.price>payer.balance*.2))return fail('Keeping enough for bills.');
    if(p.food&&(a==='player'?ctx.player.stats.hunger>=100:!(a.needs?.hunger>0)))return fail('Already full.');
    if(p.kind&&(!O||!p.used&&O.items.size>=1800||!O.fits(a,'carried',{kind:p.kind})))return fail('Make room to carry this first.');
    if(p.used&&key(seller)!==owner(r))return fail('Wait for the owner to bring the book in person.');
    const target=p.repair?this.repairs(a).find(i=>!targetId||i.id===targetId):undefined;
    if(p.repair&&!target)return fail('Bring a worn appliance to the counter.');
    const offer=Object.freeze({ok:true,id,sku,price:p.price,targetId:target?.id,
      msg:target?'Restore '+GOODS[target.kind].name+' from '+target.condition+'% to 100%.':p.name});
    const t=books(r);
    this.quotes.set(offer,{a,r,p,seller,payee:owner(r),serial:r.serial,t,revision:t.revision,now:U.now(),
      target,condition:target?.condition,version:target?.revision,identity:O?.identity(a)});
    return offer;
  }
  commit(offer){
    const quote=this.quotes.get(offer);
    if(!quote||this.busy)return changed();
    this.quotes.delete(offer);
    const {a,r,p,t,target,seller,payee,revision,now,identity}=quote, {M}=this, {U,ctx}=M, E=ctx.econ;
    if(M.get(r.id)!==r||owner(r)!==payee||quote.serial!==r.serial||books(r)!==t||U.now()<now||U.now()-now>600||
      revision!==t.revision||target?.condition!==quote.condition||target?.revision!==quote.version)return changed();
    const fresh=this.quote(a,r.id,p.id,offer.targetId);
    if(!fresh.ok)return fresh;
    const check=this.quotes.get(fresh);
    if(check.seller!==seller||check.target!==target||check.identity!==identity||check.p.name!==p.name||
      fresh.price!==p.price||check.p.stock!==p.stock||check.revision!==revision)return changed();
    const b=t.lots.find(x=>x.id===p.id&&x.counter&&x.qty>0&&(!x.expires||x.expires>U.now()));
    if(p.used&&(key(seller)!==payee||!currentBook(M,r,b)))return changed();
    if(!b&&!p.legacy)return changed();
    this.busy=true;
    try{
      const actor=key(a);
      let price=p.price;
      if(p.legacy){
        // The existing grocery till owns both its stock debit and any reputation discount.
        const sale=E.buy(actor,'market',p.id,1);
        if(!sale.ok)return fail(sale.reason);
        price=sale.price;
      }else if(E.pay(actor,payee,price,'Covered Market · '+p.name)!==price)return fail('Payment refused.');
      const item=this.deliver(a,r,b,p,target,price);
      if(!item){
        E.pay(payee,actor,price,'Reversed · '+p.name);
        return fail('No room for this purchase.');
      }
      if(b&&!--b.qty)t.lots.splice(t.lots.indexOf(b),1);
      const base=products(r).find(i=>i.id===p.id)?.price??price;
      t.sales++;t.revenue=round(t.revenue+price);t.revision++;
      t.reputation=clamp(t.reputation+(price>base*1.4?-2:b?.local?3:1),0,100);
      t.last={day:U.day(),item:p.id,price,buyer:actor,seller:key(seller)};
      if(r.owner){
        M.culture?.sold(a,r,p);
        M.voice?.sold(a,r,p,item);
      }
      if(!p.legacy)ctx.bus?.emit?.('econ:sale',{buyer:actor,seller:payee,stall:payee,pitch:r.id,
        placeId:r.premises||'market',item:'stall:'+p.id,cat:'stall',qty:1,price,unit:price});
      return {ok:true,price,itemId:item.id,msg:p.name+' · '+money(price)};
    }finally{this.busy=false;}
  }
  deliver(a,r,b,p,target,price){
    const {ctx}=this.M,O=ctx.town.possessions;
    if(p.food){
      if(a==='player'){
        ctx.player.stats.hunger=clamp(ctx.player.stats.hunger+p.food,0,100);
        ctx.player.stats.mood=clamp(ctx.player.stats.mood+3,0,100);
      }else{
        a.needs.hunger=clamp(a.needs.hunger-p.food/100);
        ctx.wellbeing?.meal?.(a,p.food/100,p.id==='tea');
      }
      return true;
    }
    if(target){
      target.condition=100;
      O.note(target,'repair','Repaired at '+r.name+' with parts from '+b.source+'.');
      O.touch(target,a,'Repair at the market',p.deluxe?8:5);
      return target;
    }
    if(p.used){
      const copy=currentBook(this.M,r,b);
      if(copy&&O.move(copy,a,{kind:'bought',place:'carried',text:'Second-hand book from '+r.name,price}))return copy;
      return false;
    }
    const item=O.create({owner:a,place:'carried',kind:p.kind,condition:p.deluxe?100:94,
      text:p.name+' · '+r.name+' · materials from '+b.source+'.'});
    if(item){
      item.market={pitch:r.id,product:p.name,maker:b.maker,source:b.source,made:b.made};
      if(['gifts','photography','jewellery'].includes(r.business)){
        const name=(a==='player'?ctx.player.appearance?.name:a.name)||'the owner';
        O.note(item,'dedication',(p.id==='portrait'?'Portrait of ':'Made for ')+name+' · '+r.name+'.');
      }
      O.touch(item,a,p.name,p.deluxe?8:4);
    }
    return item;
  }
  browse(n,r){
    const {M}=this, {U,ctx}=M;
    if(!this.current(r)||!n||n==='player'||!this.customer(n,r)||!M.seller(r))return fail('Not at the counter.');
    const O=ctx.town.possessions, identity=O.identity(n);
    if(M.list().some(s=>s.trade?.customers?.some(c=>c.identity===identity&&c.day===U.day())))
      return fail('Already bought at a pitch today.');
    if(r.type!=='established')this.open(r);
    const mine=O.list(n), report=this.report(r), options=[],seen=[];
    for(const p of this.offers(r)){
      if(!p.stock||p.kind&&(mine.length>=6||mine.some(i=>i.kind===p.kind&&(p.kind!=='jamjar'||i.uses<3))))continue;
      if(p.food&&n.needs?.hunger<.2)continue;
      const guide=products(r).find(i=>i.id===p.id)?.price||p.price;
      const interest=p.kind&&n.life?.hobbies?.some(h=>subjects[h]===GOODS[p.kind].category);
      const need=p.food?n.needs.hunger*40:p.repair?45:interest?25:0;
      if(r.owner)seen.push(p);
      const bias=r.owner?(M.culture?.boost(n,r,p)||0)+(M.voice?.boost(n,r,p)||0):0;
      const demand=30+need+report.reputation*.42-(p.price/guide-1)*48-report.competition*10+bias;
      const score=demand-hash([identity,r.id,p.id,U.day()])%100;
      if(score>=0)options.push({p,score});
    }
    for(const {p} of options.sort((a,b)=>b.score-a.score)){
      const q=this.quote(n,r.id,p.id);
      if(!q.ok)continue;
      const sale=this.commit(q);
      if(sale.ok){
        const t=books(r);
        t.customers=(t.customers||[]).filter(c=>c.day===U.day());
        t.customers.push({identity,day:U.day()});
        O.remember(n,sale.itemId,'purchase','Bought '+p.name+' at '+r.name+'.');
      }
      return sale;
    }
    if(seen.length)M.culture?.passed(n,r,seen);
    return fail('Nothing caught their eye today.');
  }
}
