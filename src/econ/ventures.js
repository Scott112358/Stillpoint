import { TRADES, active, canWork, round } from './trades.js';
import { Enterprise } from './enterprise.js';
import { Capital } from './capital.js';
import { Services } from './services.js';
import { Editions } from './editions.js';

const fresh=()=>({seq:0,ideas:{},firms:{},news:[],busy:{},purchases:{},services:{},editions:{}});
const blocked=new Set(['work','sleep','school','away','bus','patrol','rounds','visit','errand']);
export class Ventures {
  constructor(E){
    this.E=E;
    this.state=fresh();
    this.capital=new Capital(this);
    this.people=new Enterprise(this);
    this.services=new Services(this);
    this.editions=new Editions(this);
  }
  get day(){return this.E.clock.day;}
  get slot(){return this.day*24+Math.floor(this.E.clock.hour);}
  firms(){return Object.values(this.state.firms);}
  load(saved){
    const roads=this.E.ctx.life?.roadTrips;
    if(roads)roads.taxi.V=this;
    this.state={...fresh(),...structuredClone(saved||{})};
    this.editions.restore?.();
  }
  save(){return structuredClone(this.state);}
  current(f){return f&&this.state.firms[f.id]===f;}
  news(f,text,kind='venture'){
    const log=this.state.news;
    log.unshift({day:this.day,text,firm:f.id});if(log.length>28)log.pop();
    this.E.trade.report(f.id,kind,text,[f.owner,...f.staff].map(id=>this.E.npc(id)));
  }
  // One paid round per free worker per hour, shared across all their ventures.
  worker(f,booking){
    if(!this.current(f)||this.E.clock.hour<7||this.E.clock.hour>=22)return null;
    const ids=[...f.staff,f.owner];
    for(let i=0;i<ids.length;i++){
      const id=ids[(i+f.sales)%ids.length],n=this.E.npc(id);
      const roads=this.E.ctx.life?.roadTrips,assigned=booking&&booking.driver===n&&roads?.people.get(n)===booking;
      if(booking&&!assigned)continue;
      if(!assigned&&(n?.driving||roads?.busy(n)||f.kind==='taxi'&&roads&&n&&!roads.canDrive(n)))continue;
      if(!canWork(this.E,n,f.kind)||this.state.busy[id]===this.slot||n.onBus||
        n.override||n.life?.today?.holiday||n.life?.shift||n.chatWith)continue;
      const h=this.E.clock.hour;
      const b=n.plan?.find(x=>x.s<=h&&h<x.e);
      if(!blocked.has(b?.kind)&&!b?.fixed&&!b?.meeting&&!n.life?.holiday?.away)return id;
    }
    return null;
  }
  cost(f,to,amount,reason){
    if(!this.current(f)||!(amount>0))return false;
    const paid=this.E.ledger.pay(f.id,to,amount,reason);
    if(!paid)return false;
    f.costs=round(f.costs+paid);
    return true;
  }
  sale(f,buyer,amount,reason,worker=f.owner,booking){
    const E=this.E,L=E.ledger;
    if(!this.current(f)||!(amount>0)||buyer===f.owner||f.staff.includes(buyer)||
      !active(E.npc(f.owner))||!Number.isFinite(amount))return false;
    const service=TRADES[f.kind].group==='service';
    if(service&&(!worker||worker!==this.worker(f,booking)))return false;
    if(worker!==f.owner&&!f.staff.includes(worker))return false;
    const paid=L.pay(buyer,f.id,amount,reason);
    if(!paid)return false;
    f.sales++;f.revenue=round(f.revenue+paid);f.last=this.day;
    f.recent.push(this.day);if(f.recent.length>30)f.recent.shift();
    if(service){
      this.state.busy[worker]=this.slot;
      this.cost(f,'outside',paid*.12,'materials and travel');
    }
    // Assistants are paid a commission from completed work, never a second salary.
    if(worker!==f.owner)this.cost(f,worker,paid*.6,'piecework');
    if(f.sales===1)this.news(f,f.name+' made its first sale.');
    return true;
  }
  inherit(n,heir){
    const next=heir?.id||'council';
    for(const f of this.firms()){
      f.staff=f.staff.filter(id=>id!==n.id);
      if(f.credit?.id===n.id)f.credit.id=next;
      if(f.stake?.id===n.id)f.stake.id=next;
      if(f.owner!==n.id)continue;
      if(active(heir)&&this.people.owns(heir.id).length<2){
        f.owner=heir.id;f.staff=f.staff.filter(id=>id!==heir.id);
        this.people.learn(heir,f.kind,'the family business');
        this.news(f,heir.name+' inherited '+f.name+'.','takeover');
      }else this.capital.close(f,next);
    }
    for(const key of ['ideas','purchases','busy'])delete this.state[key][n.id];
  }
  hour(h){
    if(this.state.tick===this.slot)return;
    this.state.tick=this.slot;
    if(this.state.day!==this.day){
      this.state.day=this.day;
      this.capital.daily();
      this.services.daily?.();
      this.editions.daily?.();
    }
    this.services.hour?.(h);this.editions.hour?.(h);
    if(h===10)this.people.consider();
    if(h===14)this.people.manage();
    if(h===16)this.capital.market();
    if([8,11,17,18].includes(h))this.people.customers(h);
  }
  view(){
    const firms=this.firms().map(f=>{
      const {kind,id,name,price,started,adUntil,sales,owner,staff}=f;
      const {label,description,group}=TRADES[kind],service=group==='service';
      const options=service?this.services.options(f,'player'):[];
      const source=id=>this.state.firms[id]?.name||this.E.ledger.acc.get(id)?.name||'a local backer';
      const backing=[f.credit?'Business loan from '+source(f.credit.id):'',f.stake?source(f.stake.id)+' holds 30%':''].filter(Boolean).join(' · ');
      return {id,kind,name,price,started,adUntil,sales,owner,staff:staff.slice(),label,description,service,group,
        staffNames:staff.map(id=>this.E.npc(id)?.name).filter(Boolean),backing,deals:f.loans,last:f.last,
        founder:this.E.npc(owner)?.name||'Local resident',options,
        unavailable:service&&!options.length?this.services.unavailable(f,'player'):''};
    });
    return {day:this.day,balance:this.E.ledger.balance('player'),firms,products:this.editions.view('player'),
      catalog:Object.values(TRADES).map(({kind,label,description})=>({kind,label,description})),
      news:this.state.news.slice(0,10)};
  }
  api(){
    return {
      view:()=>this.view(),
      // Residents commission small parts of bigger jobs. Honour the same
      // worker, account, supply and commission rules as any other service.
      streetOrder:(buyer,kind,amount)=>{
        for(const f of this.firms()){
          if(f.kind!==kind||buyer===f.owner||f.staff.includes(buyer))continue;
          const worker=TRADES[kind].group==='service'?this.worker(f):f.owner;
          if(worker&&this.sale(f,buyer,amount,'street improvements',worker))return {id:f.id,name:f.name};
        }
        return null;
      },
      localFirms:()=>this.firms().map(({owner,kind})=>({owner,kind})),
      artist:id=>!!this.state.ideas[id]?.known?.artist||
        this.firms().some(f=>f.kind==='artist'&&(f.owner===id||f.staff.includes(id))),
      designHour:(id,start,serial)=>{
        const key=[this.slot,id,start,serial].join('/');
        if(this.state.busy[id]===this.slot)return this.state.drawing?.[id]===key;
        this.state.busy[id]=this.slot;
        (this.state.drawing??={})[id]=key;
        return true;
      },
      publishers:buyer=>this.firms().filter(f=>f.kind==='paper'&&active(this.E.npc(f.owner))&&
        buyer!==f.owner&&!f.staff.includes(buyer)&&this.E.ledger.hasAccount(f.id))
        .map(({id,name,owner})=>({id,name,owner})),
      readMarketPage:(id,page)=>{
        const p=this.editions.products.find(x=>x.id===id&&x.kind==='paper');
        if(p?.day===this.day&&p.buyers.player?.until>this.day&&p.marketAds?.length&&page===p.pages.length-1)
          this.E.ctx.town?.market?.voice?.readPage(p);
      },
      buy:id=>this.editions.buy('player',id),
      cancel:id=>this.editions.cancel('player',id),
      order:(id,option)=>{
        const f=this.state.firms[id];
        return f&&TRADES[f.kind]?.group==='service'?this.services.order(f,'player',option):
          {ok:false,text:'That service is no longer available.'};
      },
      wantsComputer:id=>this.editions.wantsComputer(id),
      computer:n=>this.editions.computer(n),
      university:n=>this.people.study(n,'a university enterprise course',['developer','scientist','author','investor']),
      fact:n=>this.people.fact(n)
    };
  }
}
