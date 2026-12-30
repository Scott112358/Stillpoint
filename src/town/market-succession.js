import { key, round, fail } from './market-production.js';
import { archive, pitch, result } from './market-leases.js';
import { money, DAY } from './util.js';

function available(M,r,a){
  return M.adult(a)&&!M.of(a)&&
    (!M.expansion.employed(a)||r.staff?.id===a.id);
}
function young(M,id){
  return M.U.npc(id)||M.ctx.generations?.s?.young?.find(c=>c.id===id);
}
function birth(M,a){
  return M.ctx.generations?.s?.people?.[a.id]?.born??a.born??a.name;
}
export const succession={
  family(a,n){
    const k=(a==='player'?this.M.ctx.player:a)?.kin;
    return [k?.partner,...(k?.children||[]),...(k?.parents||[]),...(k?.siblings||[]),
      ...(k?.grandchildren||[])].includes(n.id)||n.kin?.parents?.includes(key(a))||n.kin?.partner===key(a);
  },
  value(r){
    const t=this.M.trade.report(r);
    return round(Math.max(3,t.profit*.65+t.stock+t.home+5)+(r.purchase||0));
  },
  listSale(a,r,price){
    if(!this.owns(a,r)||r.type==='casual')return fail('Only a current weekly tenant or shop owner can sell.');
    if(!Number.isFinite(price)||price!==round(price)||price<.01||price>100000)return fail('Set a price between 1p and £100,000.');
    r.sale=Object.freeze({serial:r.serial,price,day:this.M.U.day(),seller:r.person});
    const msg=r.name+' listed for '+money(price)+'.';
    this.M.log(r,msg);return result(true,msg);
  },
  withdraw(a,r){
    if(!this.owns(a,r)||!r.sale)return fail('No current listing.');
    delete r.sale;
    this.M.log(r,r.name+' withdrawn from sale.');
    return result(true,'Listing withdrawn.');
  },
  willing(n,r,price){
    const {M}=this,{U}=M;
    return n!=='player'&&available(M,r,n)&&!U.sick(n)&&U.aff(n.id,r.owner)>=-10&&
      U.balance(n.id)>=price+65+r.rate&&price<=this.value(r)&&
      (n.life?.stall||this.family(U.npc(r.owner)||'player',n)||U.aff(n.id,r.owner)>=15||
        M.trade.report(r).profit>0&&!U.has(n,'cautious'));
  },
  buy(buyer,r,offer){
    const {M}=this;
    if(!offer||offer!==r?.sale||offer.serial!==r.serial||offer.seller!==r.person||
      !this.owns(r.owner==='player'?'player':M.U.npc(r.owner),r)||r.type==='casual')return fail('The listing has changed.');
    if(!available(M,r,buyer))return fail('Finish your current job or pitch first.');
    const from=key(buyer),to=r.owner,{price}=offer;
    if(buyer!=='player'&&!this.willing(buyer,r,price))return fail('They declined the offer.');
    if(!this.pay(from,to,price,'Business purchase · '+r.name))return fail('Insufficient funds.');
    if(!this.transfer(r,buyer)){
      this.pay(to,from,price,'Purchase reversed · '+r.name);
      return fail('The transfer could not complete.');
    }
    const msg=r.name+' sold by '+M.U.name(to)+' to '+M.U.name(from)+' for '+money(price)+'.';
    M.log(r,msg);return result(true,msg);
  },
  transfer(r,next){
    const {M}=this,old=r.serial;
    if(!M.handover(r,next))return false;
    this.release(r,old);
    delete r.trust;delete r.review;delete r.attended;
    r.since=M.U.now();
    return true;
  },
  give(a,r,n){
    if(!this.owns(a,r)||r.type==='casual'||!n||n==='player')return fail('Choose an adult successor.');
    if(!this.willing(n,r,0)||!this.transfer(r,n))return fail('They cannot take this on or have declined.');
    const msg=n.name+' took over '+r.name+' as a gift.';
    this.M.log(r,msg);return result(true,msg);
  },
  bequeath(n,heir){
    const {M}=this,r=M.of(n);
    if(!r)return false;
    const children=(n.kin?.children||[]).map(id=>young(M,id)).filter(c=>c&&!c.life?.dead&&!c.departed&&!c.despawned);
    const next=(children.length?children:[heir]).find(c=>c&&c!=='player'&&available(M,r,c));
    if(next&&this.transfer(r,next)){
      M.log(r,next.name+' inherited '+r.name+' from '+n.name+'.');return true;
    }
    const child=children[0]||heir;
    if(!child||child==='player'||child===n||child.life?.dead)return false;
    this.release(r);
    M.voice?.clear(r);
    r.trust={id:child.id,born:birth(M,child)};
    r.serial=++M.sequence;
    r.owner=child.id;r.person='trust/'+r.serial;
    if(r.trade){
      r.trade.lots=r.trade.lots.filter(b=>!b.copy);
      for(const lot of r.trade.lots)lot.counter=false;
    }
    if(!r.premises){
      M.stores['estate/'+r.serial]=r;
      M.rows[r.id]=pitch(r.id);
    }
    M.log(r,r.name+' held in trust for '+(child.name||child.first)+'. '+(r.premises?'The shop stays closed.':'Pitch returned and stock stored.'));
    return true;
  },
  mature(r,storage){
    const {M}=this,t=r.trust,c=young(M,t.id);
    if(!c||c.life?.dead||c.departed||birth(M,c)!==t.born){
      if(storage)delete M.stores[storage];
      else M.release(r,'returned after the trust ended');
      return;
    }
    if(storage&&r.type==='casual'&&M.adult(c)){
      archive(M,r,M.identity(c));
      delete M.stores[storage];
      M.log(r,c.name+' inherited the stored batches from '+r.name+'. No new tenancy.');
      return;
    }
    if(!available(M,r,c))return;
    if(storage){
      const vacant=M.list().find(x=>x.type==='lease'&&!x.owner);
      if(!vacant||!M.hall()||M.U.balance(c.id)<65+vacant.ask||!M.payRent(c.id,vacant.ask))return;
      delete M.stores[storage];
      Object.assign(r,{id:vacant.id,type:'lease',rate:vacant.ask,ask:vacant.ask,due:M.U.now()+7*DAY,
        rent:round(r.rent+vacant.ask)});
      M.rows[r.id]=r;
      for(const [k,v] of Object.entries(M.forms))if(v.id===r.id)delete M.forms[k];
    }
    this.transfer(r,c);
    M.log(r,c.name+' inherited '+r.name+(storage?' and paid '+money(r.rate)+' for a weekly pitch.':'.'));
  }
};
