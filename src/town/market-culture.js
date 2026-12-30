import { DAY,hash,money } from './util.js';
import { books,fail,key,round } from './market-production.js';
import { recipes } from './market-goods.js';
import { learning } from './market-learning.js';
import { experiment } from './market-experiments.js';

const trim=(rows,n=10)=>{if(rows.length>n)rows.length=n;};
const defaults=()=>({heard:[],notes:[],turnouts:0,attempts:0,misses:0});
const states={
  price:'I’d consider it at a lower price.',
  different:'I’d like something different on the counter.',
  design:'A more distinctive design would catch my eye.',
  satisfied:'I like this as it is.',
  later:'Just looking today, thanks.'
};
const lines=r=>[
  ...recipes(r.business).map(p=>({key:p.key,label:'I’d be interested in '+p.name.toLowerCase()+'.'})),
  ...Object.entries(states).map(([key,label])=>({key,label}))
];
const fingerprint=(r,p)=>r.business+'/'+(p.key||p.name);
const details=(r,p)=>({serial:r.serial,shop:r.name,business:r.business,name:p.name,
  sku:p.id,recipe:p.key,key:fingerprint(r,p),price:p.price});

export class MarketCulture{
  constructor(M,d){
    this.M=M;this.people=d?.people||{};this.pending=new Map();
  }
  serialize(){return {people:this.people};}
  list(a){return this.people[this.M.identity(a)]||[];}
  remember(a,data){
    const id=this.M.identity(a),rows=this.people[id]??=[];
    rows.unshift({t:this.M.U.now(),...data});trim(rows);
    return rows[0];
  }
  taste(n,r){
    const {M}=this,s=hash([M.identity(n),r.business,'taste']);
    const fav=recipes(r.business);
    return {favourite:fav[s%fav.length]?.key,
      careful:M.U.has(n,['careful','frugal'])||(s>>>6)%4===0,
      curious:!!n.life?.hobbies?.includes('baking')&&r.business==='preserves'||(s>>>10)%2===0};
  }
  review(r){return r.trade?.discovery||defaults();}
  record(r){return books(r).discovery??=defaults();}
  log(r,text,src){
    const d=this.record(r);
    d.notes.unshift({text,t:this.M.U.now(),src});trim(d.notes,14);
  }
  trends(){
    const now=this.M.U.now(),by=new Map();
    for(const [id,rows] of Object.entries(this.people))for(const x of rows){
      if(x.kind!=='bought'||now-x.t>4*DAY||x.t>now)continue;
      if(!by.has(x.key))by.set(x.key,{...x,buyers:new Set()});
      by.get(x.key).buyers.add(id);
    }
    return [...by.values()].filter(x=>x.buyers.size>=2).map(x=>({key:x.key,business:x.business,
      name:x.name,recipe:x.recipe,count:x.buyers.size})).sort((a,b)=>b.count-a.count);
  }
  // Consumers respond to their own purchases, recommendations and pitches.
  // The Observer’s cross-village counts are never an NPC’s source of knowledge.
  interest(n,r){
    if(!r.owner)return 0;
    const now=this.M.U.now();
    const x=this.list(n).find(v=>v.serial===r.serial&&now-v.t<4*DAY);
    const familiar=x?.kind==='heard'?13:x?.kind==='bought'?5:x?.kind==='passed'?-4:0;
    return familiar+(this.M.voice?.interest(n,r)||0);
  }
  boost(n,r,p){
    const now=this.M.U.now(),taste=this.taste(n,r),k=fingerprint(r,p);
    const relevant=this.list(n).filter(v=>v.key===k&&now-v.t<=4*DAY);
    const friends=new Set(relevant.filter(x=>x.kind==='heard').map(x=>x.source)).size;
    const familiar=relevant.some(x=>x.kind==='bought')?8:0;
    const design=p.key?(taste.favourite===p.key?20:taste.curious?6:-6):0;
    const price=taste.careful?(p.price>=4?-9:4):0;
    return design+price+familiar+Math.min(20,friends*11);
  }
  meet(a,b){
    const {M}=this,ctx=M.ctx;
    if(!M.adult(a)||!M.adult(b)||a===b||ctx.catchingUp||ctx.time.paused||ctx.time.hold||
       !ctx.awareness?.canSee?.(a,b,undefined,4)||!ctx.awareness.canSee(b,a,undefined,4))return;
    for(const [speaker,other] of [[a,b],[b,a]]){
      const x=this.list(speaker).find(v=>v.kind==='bought'&&M.U.now()-v.t<=3*DAY&&v.liked);
      if(!x||x.shared>=3||ctx.minds?.avoids?.(speaker.id,other.id)||
         (other.rel?.get(speaker.id)?.aff??0)<5||hash([speaker.id,other.id,M.U.day()])%100>=72)continue;
      const source=M.identity(speaker);
      if(this.list(other).some(y=>y.key===x.key&&y.source===source&&M.U.now()-y.t<4*DAY))continue;
      this.remember(other,{kind:'heard',source,key:x.key,serial:x.serial,recipe:x.recipe,
        name:x.name,business:x.business,shop:x.shop,text:speaker.name+' recommended '+x.name+' from '+x.shop+'.'});
      x.shared=(x.shared||0)+1;
    }
  }
  present(r,a){
    const {M}=this;
    return r?.owner&&M.trade.current(r)&&M.trade.customer(a,r)&&key(a)!==r.owner&&
      M.seller(r)&&M.seller(r)!==a;
  }
  last(r,a){
    return this.list(a).find(x=>x.serial===r.serial&&x.t>=this.M.U.at(this.M.U.day(),0)&&
      ['bought','passed','looked'].includes(x.kind));
  }
  customers(a,r){
    const {M}=this;
    if(!r?.owner||a!==M.seller(r))return [];
    return M.U.list().filter(n=>this.present(r,n)).map(n=>({
      id:n.id,name:n.name,asked:!!this.last(r,n)?.asked,
      canAsk:!this.last(r,n)?.asked&&!!(this.last(r,n)||M.trade.offers(r).some(p=>p.stock))}));
  }
  ask(a,r,id){
    const {M}=this,n=M.U.npc(id);
    if(!a||a!==M.seller(r)||!n||!this.present(r,n))return fail('Wait until you are both at the counter.');
    const seen=this.last(r,n);
    if(seen?.asked)return fail('Already asked today.');
    const p=seen||M.trade.offers(r).find(x=>x.stock);
    if(!p)return fail('There is nothing on show.');
    const x=seen||this.remember(n,{...details(r,p),kind:'looked',text:'Looked at '+p.name+' at '+r.name+'.'});
    const d=this.record(r);
    x.asked=true;d.attempts++;
    if(M.ctx.minds?.avoids?.(id,r.owner)||hash([M.identity(n),r.serial,M.U.day(),'answer'])%100<
       (n.persona?.social==='introvert'?47:15)){
      this.log(r,'A visitor preferred not to comment.');
      return fail('No comment, thanks.');
    }
    const pref=this.taste(n,r);
    const code=x.kind==='bought'&&x.liked?'satisfied':pref.careful&&x.price>=3?'price':
      pref.favourite!==x.recipe?pref.favourite:pref.curious?'design':'later';
    return this.hear(r,x,lines(r).find(o=>o.key===code));
  }
  hear(r,x,response){
    const d=this.record(r),text=response.label;
    d.heard.unshift({t:this.M.U.now(),code:response.key,text,sku:x.sku,name:x.name});trim(d.heard);
    return {ok:true,msg:text};
  }
  replies(a,r){
    return a==='player'&&this.present(r,a)&&!this.last(r,a)?.asked&&
      (this.last(r,a)||this.M.trade.offers(r).some(p=>p.stock))?lines(r):[];
  }
  feedback(a,r,k){
    const reply=this.replies(a,r).find(q=>q.key===k);
    if(!reply)return fail('No fresh conversation at this stall.');
    const x=this.last(r,a)||this.remember(a,{...details(r,this.M.trade.offers(r).find(p=>p.stock)),
      kind:'looked',text:'I gave the trader my opinion.'});
    x.asked=true;
    return this.hear(r,x,reply);
  }
  visit(a,r,p,ok){
    const {M}=this,d=this.record(r),last=this.last(r,a);
    if(!last||last.kind==='looked'){
      d.turnouts++;
      if(!ok)d.misses++;
      if(d.test){
        const same=o=>o.id===d.test.sku&&o.name===d.test.name&&o.price===d.test.price;
        if(same(p)||M.trade.offers(r).some(o=>o.stock&&same(o)))d.test.visits++;
      }
    }
    const liked=ok&&a!=='player'&&this.boost(a,r,p)>=0;
    const x=this.remember(a,{...details(r,p),kind:ok?'bought':'passed',asked:last?.asked,liked,
      text:(ok?'Bought ':'Passed on ')+p.name+' at '+r.name+' for '+money(p.price)+'.'});
    const seller=M.seller(r);
    if(!x.asked&&a!=='player'&&seller&&seller!=='player'&&
       (learning(M.ctx,seller).feedback||!ok||hash([a.id,M.U.day()])%3===0))this.ask(seller,r,a.id);
  }
  passed(n,r,seen){
    const last=this.last(r,n);
    if(last&&last.kind!=='looked')return;
    this.visit(n,r,seen.find(p=>p.key)||seen[0],false);
  }
  sold(a,r,p){
    const {M}=this,d=this.record(r),trial=r.trade.trial;
    if(p.id==='trial'&&trial){
      trial.sold++;trial.revenue=round(trial.revenue+p.price);
      this.log(r,'Sold '+p.name+' at '+money(p.price)+'.');
    }
    if(d.test?.sku===p.id&&p.price===d.test.price&&p.name===d.test.name){
      d.test.sold++;d.test.revenue=round(d.test.revenue+p.price);
    }
    this.visit(a,r,p,true);
    if(!p.key)return;
    // Other makers can notice public sales only while actually trading nearby.
    const seller=M.seller(r),subject=a==='player'?M.ctx.player:a;
    for(const other of M.rows){
      if(other===r||other.business!==r.business||other.owner==='player')continue;
      const n=M.seller(other);
      if(!n||n===seller||n===a||!M.ctx.awareness?.canSee?.(n,subject,undefined,8)||
         !M.ctx.awareness.canSee(n,seller==='player'?M.ctx.player:seller,undefined,8))continue;
      this.remember(n,{kind:'seen',...details(r,p),source:M.identity(a),
        text:'Saw a customer buy '+p.name+' at '+r.name+'.'});
    }
  }
}
Object.assign(MarketCulture.prototype,experiment);
