import { hash, DAY } from './util.js';
import { staffing } from './market-staff.js';
import { succession } from './market-succession.js';
import { expand, growth, unitPrice } from './market-premises.js';

export class MarketExpansion {
  constructor(M){this.M=M;}
  owns(a,r){
    const M=this.M;
    return M.expansion===this&&!!r&&!r.trust&&M.adult(a)&&M.of(a)===r&&M.trade.current(r)&&!M.trade.busy;
  }
  pay(from,to,amount,reason){
    const E=this.M.ctx.econ;
    return !!(E?.account(from)?.kind&&E.account(to)?.kind&&E.account(from).balance>=amount&&
      E.pay(from,to,amount,reason)===amount);
  }
  release(r,serial=r.serial){
    this.endShift(r);delete r.sale;
    for(const [k,v] of Object.entries(this.M.visits))if(v.serial===serial)delete this.M.visits[k];
  }
  tick(){
    const {M}=this,{U}=M;
    const hour=Math.floor(U.now()/3600);
    if(this.estateHour!==hour){
      this.estateHour=hour;
      for(const [k,r] of Object.entries(M.stores))if(r.trust)this.mature(r,k);
    }
    for(const r of M.list()){
      if(!r.owner)continue;
      if(r.trust){this.mature(r);continue;}
      if(r.staff)this.rota(r);
      if(U.hour()<8||U.hour()>=16||r.review===U.day())continue;
      r.review=U.day();
      if(r.sale&&r.sale.day<U.day()){
        const people=U.list().filter(n=>this.willing(n,r,r.sale.price));
        const buyer=people[hash([r.serial,U.day()])%people.length];
        if(buyer&&this.buy(buyer,r,r.sale).ok)continue;
      }
      if(r.owner!=='player'&&!r.sale&&r.type!=='casual')this.review(M.U.npc(r.owner),r);
    }
  }
  review(n,r){
    const {M}=this,{U}=M;
    if(!this.owns(n,r)||U.now()-r.since<DAY)return;
    const t=M.trade.report(r),cash=U.balance(r.owner);
    if(n.age>=66){
      const child=n.kin?.children?.map(id=>U.npc(id)).find(c=>c&&this.willing(c,r,0));
      if(child&&this.give(n,r,child).ok)return;
    }
    if(n.age>=70||cash<55+r.rate||t.profit<0&&U.now()-r.since>4*DAY){
      this.listSale(n,r,this.value(r));return;
    }
    if(!growth(M,r)&&cash>=unitPrice+90){
      this.expand(n,r,M.list().find(x=>x.type==='shop'&&!x.owner).id);return;
    }
    if(r.staff&&t.profit<0){this.dismiss(n,r);return;}
    if(r.staff||t.profit<6||cash<80||!(t.stock+t.home))return;
    const candidates=U.list().filter(c=>this.window(r,c)).sort((a,b)=>
      Number(this.family(n,b))-Number(this.family(n,a))||U.aff(b.id,r.owner)-U.aff(a.id,r.owner));
    for(const c of candidates)if(this.hire(n,r,c,this.family(n,c)?3:5).ok)return;
  }
}
Object.assign(MarketExpansion.prototype,staffing,succession,{expand});
