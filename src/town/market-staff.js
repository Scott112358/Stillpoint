import { freeWindows } from '../lives/ambitions-plan.js';
import { hash, money, fmtH } from './util.js';
import { round, fail, key } from './market-production.js';
import { result } from './market-leases.js';

const live=(M,s)=>{
  const n=s&&M.U.npc(s.id);
  return M.adult(n)&&M.identity(n)===s.person?n:null;
};
function canAttend(M,n,h,end){
  return !n.life?.collapsed&&!n.override&&!n.carried&&!n.driving&&!n.onBus&&!n.hidden&&!n.chatWith&&
    !n.talkingToPlayer&&!M.ctx.justice?.isHeld?.(n.id)&&!M.U.busy(n,h,end);
}
export const staffing={
  employed(n){
    return !!n&&this.M.list().some(r=>r.staff?.id===n.id&&live(this.M,r.staff)===n);
  },
  window(r,n){
    const {M}=this, {U}=M;
    if(!M.adult(n)||!n.home||n.id===r.owner||M.of(n)||this.employed(n)||n.life?.today?.holiday)return;
    const a=Math.max(U.hour(),r.open),b=r.close;
    for(const [start,end] of freeWindows(n.plan,a,b)){
      const until=Math.min(start+2,end);
      if(until-start<1||!canAttend(M,n,start,until)||M.ctx.town?.society?.reserved?.(n.id,start,until))continue;
      return {start,until};
    }
  },
  hire(actor,r,n,wage){
    const {M}=this,{U}=M;
    if(!this.owns(actor,r)||r.staff)return fail('A free position is required.');
    const span=this.window(r,n);
    if(!span)return fail('They have no suitable free time today.');
    const family=this.family(actor,n);
    if(!Number.isFinite(wage)||round(wage)!==wage||wage<2||wage>100)return fail('Offer £2 to £100 for each attended shift.');
    if(U.balance(key(actor))<wage)return fail('You need enough for the first shift.');
    const aff=U.aff(n.id,r.owner);
    const minimum=family?2:3+hash([M.identity(n),'shift'])%4;
    if(aff< -15||wage<minimum||U.sick(n))
      return fail(n.name+' declined.'+(aff>=-15?' They would consider '+money(minimum)+' per shift.':''));
    r.staff={id:n.id,person:M.identity(n),family,wage,...span};
    const msg=n.name+' accepted '+money(wage)+' per attended shift, '+fmtH(span.start)+' to '+fmtH(span.until)+'.';
    M.log(r,msg);
    return result(true,msg);
  },
  dismiss(a,r){
    if(!this.owns(a,r)||!r.staff)return fail('No active arrangement.');
    this.endShift(r);
    this.M.log(r,'Cover ended at '+r.name+'.');
    return result(true,'Cover ended. Wages already earned stay with the worker.');
  },
  endShift(r){
    const s=r.staff;
    if(s&&this.M.visits[s.id]?.serial===r.serial)delete this.M.visits[s.id];
    delete r.staff;
  },
  worker(r){
    const {M}=this,{U}=M,h=U.hour(),s=r.staff;
    if(!s||s.paid!==U.day()||h<s.start||h>=s.until||r.trust||!M.isOpen(r))return null;
    const n=live(M,s);
    return n&&canAttend(M,n,h,h+.001)&&M.at(n,r,'counter')?n:null;
  },
  rota(r){
    const {M}=this,{U}=M,s=r.staff,n=live(M,s),h=U.hour(),day=U.day();
    if(!n||M.of(n)||U.aff(s.id,r.owner)< -15||r.open>=s.until||r.close<=s.start){
      this.endShift(r);M.log(r,'The cover agreement at '+r.name+' ended.');return;
    }
    if(h<s.start||h>=s.until||s.paid===day||!M.isOpen(r)||!canAttend(M,n,h,h+.001))return;
    if(!r.trade?.lots.some(b=>b.qty&&!b.copy&&(!b.expires||b.expires>U.now())))return;
    const v=M.visits[s.id];
    if(v?.day!==day||v.serial!==r.serial||v.side!=='counter'){
      if(v?.day===day&&v.until>h)return;
      if(h+.25<s.until&&U.balance(r.owner)>=s.wage)M.plan(n,r,'counter',Math.min(s.until,r.close));
      return;
    }
    if(v.until<=h||v.person!==s.person||!M.at(n,r,'counter'))return;
    if(!this.pay(r.owner,s.id,s.wage,'Relief wages · '+r.name)){
      this.endShift(r);M.log(r,'Cover cancelled before work. Insufficient funds.');return;
    }
    s.paid=day;r.wages=round(r.wages+s.wage);
    M.log(r,n.name+' started work at '+r.name+' and received '+money(s.wage)+'.');
  }
};
