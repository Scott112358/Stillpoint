import { pitch, result } from './market-leases.js';
import { fail } from './market-production.js';
import { money } from './util.js';

export const unitPrice=120;
export function growth(M,r){
  const t=M.trade.report(r);
  if(r.type!=='lease')return 'A weekly pitch is required.';
  if(t.sales<6||t.profit<25)return 'Reach six sales and £25 trading profit.';
  if(!M.list().some(x=>x.type==='shop'&&!x.owner))return 'Both arcade units are occupied.';
  if(M.U.balance(r.owner)<unitPrice)return 'Save '+money(unitPrice)+' for the purchase.';
}
export function expand(actor,r,id){
  const {M}=this,unit=M.get(id);
  if(!this.owns(actor,r)||unit?.type!=='shop'||unit.owner)return fail('This move is unavailable.');
  const why=growth(M,r);
  if(why)return fail(why);
  if(!this.pay(r.owner,'council',unitPrice,'Market Arcade · '+unit.name))return fail('Purchase declined.');
  const moved={...r,id,type:'shop',premises:unit.premises,ask:0,rate:0,due:Number.MAX_SAFE_INTEGER,
    purchase:unitPrice,moved:M.U.now(),attended:0};
  delete moved.sale;
  if(moved.trade){
    for(const lot of moved.trade.lots)lot.counter=false;
    moved.trade.revision++;
  }
  for(const [k,v] of Object.entries(M.visits))if(v.serial===r.serial)delete M.visits[k];
  M.rows[id]=moved;M.rows[r.id]=pitch(r.id);
  const msg=moved.name+' bought '+unit.name+' for '+money(unitPrice)+' from the council. Pitch '+(r.id+1)+' returned.';
  M.log(moved,msg);
  return {...result(true,msg),id};
}
