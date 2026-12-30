// Household balances are held by people. Divide shared supplies and outstanding
// bills by destination when a family splits, preserving each original creditor.
export function refreshHomes(H,people){
  const before=[...H.map.values()].map(h=>({h,ids:[...h.members]}));
  const existing=new Set(H.map.keys()),old=new Map(H.byNpc);
  H.byNpc.clear();
  for(const {h} of before){h.members=[];h.adults=h.kids=0;}
  for(const n of people)H.join(n);
  for(const h of H.map.values())if(!existing.has(h.id)&&h.members.some(id=>old.has(id))){
    // The starter cupboard is only for genuinely new households.
    for(const k in h.pantry)h.pantry[k]=0;
  }
  const transfers=[];
  for(const {h,ids} of before){
    const groups=new Map();
    for(const id of ids){
      const dest=H.byNpc.get(id);
      if(!dest)continue;
      if(!groups.has(dest))groups.set(dest,[]);
      groups.get(dest).push(id);
      if(dest===h)continue;
      for(const k of ['wear','sick','want'])if(h[k]?.[id]!=null){
        (dest[k]??={})[id]=h[k][id];delete h[k][id];
      }
    }
    if(!groups.size||groups.size===1&&groups.has(h))continue;
    const debts=h.debts?.length?h.debts:h.arrears?[['outside',Math.round(h.arrears*100)]]:[];
    let count=[...groups.values()].flat().length;
    let adults=ids.filter(id=>H.byNpc.has(id)&&H.E.npc(id)?.age>=18).length;
    const stock={...h.pantry},claims=new Map(debts);
    for(const k in h.pantry)h.pantry[k]=0;
    h.debts=[];h.arrears=0;
    for(const [dest,who] of groups){
      const grown=who.filter(id=>H.E.npc(id)?.age>=18).length;
      const pantry={};
      for(const [k,qty] of Object.entries(stock)){
        pantry[k]=who.length===count?qty:Math.floor(qty*who.length/count);
        stock[k]-=pantry[k];
      }
      const bills=[];
      for(const [id,due] of claims){
        const portion=Math.round(due*(adults?grown/adults:who.length/count));
        if(portion)bills.push([id,portion]);
        claims.set(id,due-portion);
      }
      transfers.push({dest,pantry,bills});
      adults-=grown;count-=who.length;
    }
    if(!groups.has(h)){
      const partner=groups.keys().next().value;
      if(h.car){partner.car=true;partner.tank=(partner.tank||0)+h.tank;}
      if(h.bag?.length)(partner.bag??=[]).push(...h.bag);
      h.car=false;h.tank=0;h.bag=[];
    }
  }
  for(const {dest,pantry,bills} of transfers){
    for(const [k,qty] of Object.entries(pantry))dest.pantry[k]=(dest.pantry[k]||0)+qty;
    const claims=new Map(dest.debts?.length?dest.debts:dest.arrears?[['outside',Math.round(dest.arrears*100)]]:[]);
    for(const [id,amount] of bills)claims.set(id,(claims.get(id)||0)+amount);
    dest.debts=[...claims];
    dest.arrears=[...claims.values()].reduce((s,x)=>s+x,0)/100;
  }
  for(const [id,h] of H.map)if(!h.members.length)H.map.delete(id);
}
