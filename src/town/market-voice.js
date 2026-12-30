import { hash, money, DAY } from './util.js';
import { books, fail, key, round } from './market-production.js';
import { learning } from './market-learning.js';
import { designers, request, draw, progress } from './market-design-work.js';

const board='noticeboard';
const expired=()=>fail('This offer has changed. Check the stall again.');
const featured=(r,p)=>p.id==='trial'?r.trade.trial?.key:p.id;
const address=r=>r.premises?' · Market Arcade '+(r.id-14):' · Covered Market '+(r.id+1);
const matches=(r,c)=>c.client===r.person&&c.serial===r.serial&&c.pitch===r.id&&c.trader===r.name&&
  c.line.endsWith(address(r));
const summary=(c,now)=>({channel:c.channel,line:c.line,active:!c.cancelled&&c.end>now,reads:c.readers.length,
  sales:c.sales,text:c.title+' · '+c.name+' · '+(c.paid&&c.end<=now?'ended · ':'')+
  (c.cancelled||!c.paid&&c.end<=now?'cancelled, no charge':!c.paid?'waiting for print · '+money(c.cost)+' on publication':
    money(c.cost)+' · '+c.readers.length+(c.readers.length===1?' reader':' readers')+' · '+
    c.sales+(c.sales===1?' later purchase':' later purchases'))});

export class MarketVoice {
  constructor(M){this.M=M;this.load();}
  load(d){this.quotes=new WeakMap();this.seq=d?.seq||0;}
  serialize(){return {seq:this.seq};}
  clear(r){
    delete r.campaigns;
    delete r.design;
    delete r.reviewedAds;
  }
  current(r){
    const {M}=this,n=r?.owner==='player'?'player':M.U.npc(r?.owner);
    return !!n&&M.trade.authorised(n,r)&&M.adult(n)&&!!M.ctx.econ.account(r.owner)?.kind;
  }
  expense(r,amount){
    const t=books(r);
    t.promotion=round((t.promotion||0)+amount);
    t.revision++;
  }
  active(r){
    const now=this.M.U.now();
    return (r.campaigns||[]).filter(c=>matches(r,c)&&!c.cancelled&&c.end>now);
  }
  closeStale(r){
    for(const c of r.campaigns||[]){
      if(c.cancelled||c.end<=this.M.U.now()||matches(r,c))continue;
      if(c.paid)c.end=this.M.U.now();
      else{
        c.cancelled=true;
        this.M.log(r,c.title+' booking cancelled after the stall changed. No charge.');
      }
    }
  }
  stocked(r,c){
    return this.M.trade.offers(r).some(p=>p.stock&&p.id===c.sku&&featured(r,p)===c.product&&p.name===c.name);
  }
  publishers(r){
    const {M}=this;
    return (M.ctx.econ.ventures?.publishers?.(r.owner)||[]).filter(f=>M.adult(M.U.npc(f.owner)));
  }
  choices(r){
    const {M}=this,{ctx,U}=M,E=ctx.econ;
    if(!this.current(r))return [];
    const choices=designers(M,r),ads=this.active(r);
    const cards=M.list().flatMap(row=>this.active(row)).filter(c=>c.channel===board);
    const canPin=cards.length<3&&ctx.activities?.spots?.boards?.length&&
      E.account('council')?.kind&&!ads.some(c=>c.channel===board);
    const publisher=!ads.some(c=>c.channel==='paper')&&this.publishers(r)[0];
    const lines=M.trade.offers(r).filter(p=>p.stock>0).sort((a,b)=>Number(b.id==='trial')-Number(a.id==='trial')||b.stock-a.stock);
    for(const p of lines){
      const product={sku:p.id,name:p.name,product:featured(r,p),stock:p.stock};
      if(canPin)choices.push({...product,channel:board,cost:2,id:'council',title:'Noticeboard',
        label:'Pin a card · '+p.name,detail:'£2 to the council · up to seven days while trading.'});
      if(publisher)choices.push({...product,channel:'paper',cost:6,id:publisher.id,person:M.identity(publisher.owner),
        title:'Gazette · '+publisher.name,label:'Gazette · '+p.name,
        detail:'£6 to '+publisher.name+' on first print within two days, subject to stock.'});
    }
    return choices.filter(c=>E.account(r.owner).balance>=c.cost&&r.due>U.now());
  }
  quote(r,q){
    const offer=Object.freeze({...q});
    this.quotes.set(offer,{r,serial:r.serial,person:r.person,now:this.M.U.now(),name:r.name,rev:books(r).revision});
    return offer;
  }
  view(r,quote=true){
    const now=this.M.U.now();
    return {brand:r.brand,job:progress(r),campaigns:(r.campaigns||[]).map(c=>summary(matches(r,c)?c:{...c,end:now},now)),
      offers:quote&&r.owner==='player'?this.choices(r).map(q=>this.quote(r,q)):[]};
  }
  commit(q){
    const x=this.quotes.get(q),{M}=this,{U,ctx}=M;
    if(!x)return expired();
    this.quotes.delete(q);
    const {r,serial,person,now,name,rev}=x;
    if(M.get(r.id)!==r||r.serial!==serial||r.person!==person||r.name!==name||books(r).revision!==rev||
      now>U.now()||U.now()-now>600||!this.choices(r).some(v=>JSON.stringify(v)===JSON.stringify(q)))return expired();
    if(q.channel==='design')return request(M,r,q);
    const paid=q.channel===board;
    if(paid){
      if(ctx.econ.pay(r.owner,q.id,q.cost,'Covered Market · noticeboard')!==q.cost)return expired();
      this.expense(r,q.cost);
    }
    const line=r.name+' · '+(r.brand?r.brand.motif+' label · ':'')+q.name+address(r);
    const c={...q,client:person,serial:r.serial,pitch:r.id,trader:r.name,ref:++this.seq,line,paid,readers:[],sales:0,
      end:Math.min(r.due,U.now()+(paid?7:2)*DAY)};
    r.campaigns=[c,...(r.campaigns||[])].slice(0,6);
    const msg=paid?'Posted a £2 noticeboard card for '+q.name+'.':'Booked '+q.name+' with '+q.title+' · £6 when printed.';
    M.log(r,msg);
    return {ok:true,msg};
  }
  print(V,f,p){
    const {M}=this;
    if(!V.current(f)||p.firm!==f.id||p.day!==M.U.day()||!p.printed)return;
    const lines=[];
    for(const r of M.list()){
      this.closeStale(r);
      const c=this.active(r).find(c=>!c.paid&&c.id===f.id);
      if(!c||!this.current(r)||M.identity(f.owner)!==c.person||!this.stocked(r,c)||
        !this.publishers(r).some(a=>a.id===c.id)||!V.sale(f,r.owner,c.cost,'Covered Market · advertising'))continue;
      this.expense(r,c.cost);
      c.paid=true;
      c.end=M.U.now()+3*DAY;
      (p.marketAds??=[]).push(c.ref);
      lines.push(c.line);
      M.log(r,c.title+' printed '+c.name+' · £6.');
    }
    if(lines.length)p.pages.push('Market advertisements\n\n'+lines.join('\n\n'));
  }
  read(n,p){
    if(!p.marketAds?.length||p.day!==this.M.U.day()||p.buyers[n.id]?.used!==p.day)return;
    for(const r of this.M.list())for(const c of this.active(r))
      if(c.id===p.firm&&p.marketAds.includes(c.ref))this.notice(n,r,c);
  }
  notice(n,r,c){
    const {M}=this,id=M.identity(n);
    if(!c.paid||!M.adult(n)||r.owner===key(n)||c.readers.some(x=>x.id===id)||!this.current(r))return;
    c.readers.push({id,t:M.U.now()});
    M.U.remember(key(n),'I saw this in the '+c.title+' adverts. '+c.line+'.');
  }
  readPage(p){
    for(const r of this.M.list())for(const c of this.active(r))
      if(c.id===p.firm&&p.marketAds.includes(c.ref))this.notice('player',r,c);
  }
  readBoard(){
    for(const {r,c} of this.cards())this.notice('player',r,c);
  }
  cards(){
    return this.M.list().flatMap(r=>this.active(r).filter(c=>c.channel===board&&this.current(r)).map(c=>({r,c})));
  }
  passers(){
    const {M}=this,{U,ctx}=M,cards=this.cards();
    if(!cards.length)return;
    for(const n of U.list()){
      if(!M.adult(n)||!n.position||n.inside||n.hidden||n.onBus||n.driving||n.carried||n.override||
        n.chatWith||n.talkingToPlayer||n.life?.collapsed||U.busy(n,U.hour(),U.hour()+.01)||
        ctx.justice?.isHeld?.(n.id)||!ctx.activities?.spots?.boards?.some(b=>
          Math.hypot(n.position.x-b.x,n.position.z-b.z)<2.8&&
          (ctx.town?.awareness||ctx.awareness)?.sense?.(n,{position:b},{sight:2.8,detail:2.8,peripheral:0})==='seen'))continue;
      for(const {r,c} of cards)if(hash([n.id,c.ref,U.day()])%100<45)this.notice(n,r,c);
    }
  }
  seen(n,r,p){
    const {M}=this;
    if(!r.campaigns?.length)return;
    const id=M.identity(n);
    for(const c of this.active(r)){
      if(!c.paid||(p?c.sku!==p.id||c.name!==p.name||featured(r,p)!==c.product:!this.stocked(r,c)))continue;
      const reader=c.readers.find(x=>x.id===id);
      if(reader&&M.U.now()-reader.t<3*DAY)return {c,reader};
    }
  }
  interest(n,r){return this.seen(n,r)?8:0;}
  boost(n,r,p){
    const seen=this.seen(n,r,p);
    const lift=seen?10-Math.floor((this.M.U.now()-seen.reader.t)/DAY)*3:0;
    return lift+(r.brand&&hash([key(n),r.brand.motif])%3!==0?3:0);
  }
  sold(a,r,p,item){
    if(r.brand&&item?.market)item.market.brand={...r.brand};
    const seen=this.seen(a,r,p);
    if(seen)seen.c.sales++;
  }
  consider(r){
    const {M}=this,{U,ctx}=M;
    if(!r.owner||r.owner==='player'||r.reviewedAds===U.day()||!r.trade||!M.isOpen(r)||
      M.seller(r)?.id!==r.owner||!this.current(r))return;
    const report=M.culture?.review(r);
    if(!report||!(report.misses||report.heard.length||r.trade.trial||report.turnouts>=2&&!r.trade.sales))return;
    r.reviewedAds=U.day();
    const n=U.npc(r.owner),study=learning(ctx,n);
    const options=this.choices(r).filter(q=>ctx.econ.account(r.owner).balance-q.cost>=65+(r.rate||0));
    const slow=report.misses>0||!r.trade.sales;
    const label=options.find(q=>q.channel==='design');
    // Don't keep buying publicity on the strength of the same old refusal.
    const evidence=JSON.stringify([report.turnouts,report.heard[0]?.t,r.trade.trial?.key,r.brand?.name]);
    const fresh=q=>!r.campaigns?.some(c=>c.channel===q.channel&&c.evidence===evidence&&!c.sales);
    const paper=options.find(q=>q.channel==='paper'&&fresh(q));
    const card=options.find(q=>q.channel===board&&fresh(q));
    const pick=label&&(study.design||slow&&!r.design)?label:
      paper&&(study.ads||r.trade.trial||r.campaigns?.length)?paper:card||paper;
    if(pick&&this.commit(this.quote(r,pick)).ok&&pick.channel!=='design')r.campaigns[0].evidence=evidence;
  }
  tick(minute){
    if(minute%2===0)this.passers();
    for(const r of this.M.list()){
      this.closeStale(r);
      if(r.design)draw(this,r,minute);
      for(const c of r.campaigns||[])if(!c.paid&&!c.cancelled&&(c.end<=this.M.U.now()||
        !this.publishers(r).some(f=>f.id===c.id&&this.M.identity(f.owner)===c.person))){
        c.cancelled=true;
        this.M.log(r,c.title+' could not run the advert. No charge.');
      }
      if(minute%10===0)this.consider(r);
    }
  }
}
