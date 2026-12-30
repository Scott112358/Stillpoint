// Short, first-person records of real exchanges with this player. Only the
// originating till, pocket or handover can write them. No inventory here.
export function receipt(ctx,n,kind,item,line){
  const entry={kind,item,line,at:ctx.time.worldSeconds};
  n.receipts=[entry,...(n.receipts||[]).slice(0,5)];
  return entry;
}

// Unaccepted offers expire. A pending line without the matching service
// ticket is history only. loadService reconnects a valid unpaid ticket.
export function restoreReceipts(records){
  return records.map(r=>r.kind==='pending'?{...r,kind:'cancelled',
    line:'That table order stopped before delivery. Nothing charged.'}:
    r.kind==='offer'?{...r,kind:'expired',line:'That offer ended without a sale.'}:{...r});
}

export function receiptPrompt(ctx,n){
  const entries=n.receipts?.slice(0,3);
  if(!entries?.length)return '';
  const day=Math.floor(ctx.time.worldSeconds/86400);
  return 'Verified exchanges with the player, newest first. These override guesses and earlier dialogue. '+
    entries.map(r=>'['+(day-Math.floor(r.at/86400))+' days ago] '+r.line).join(' ');
}

export function recallReceipt(ctx,n,input,namedGoods){
  const s=input.toLowerCase().replaceAll('’',"'");
  if(/\b(?:if|imagine|suppose|would|could have|tomorrow|next time|errand|shopping list)\b/.test(s))return;
  const claim=/\b(?:i(?:'ve|ve| have)? (?:already |just )?(?:given|gave|handed|passed) you|did i (?:just |already )?(?:give|hand|pass) you|have i (?:just |already )?(?:given|handed|passed) you)\b/.test(s);
  const history=/\b(?:have i (?:already |just )?(?:paid|ordered|bought)|did i (?:already |just )?(?:pay|order|buy)|did you (?:charge|sell|serve) me|what (?:have i ordered|did i order|was the (?:bill|total)|do i owe)|how much (?:have i paid|did i pay|do i owe|was (?:it|that|the bill))|who paid|i paid you|any money exchanged|payment (?:made|taken)|money (?:taken|changed hands)|cancelled my order)\b/.test(s);
  const both=/\b(?:both|two|last two|which) orders\b/.test(s);
  const earlier=/\b(?:cancelled|first|earlier) (?:table )?order\b/.test(s);
  if(!history&&!claim&&!both&&!earlier)return;
  const {matches}=namedGoods(s);
  const day=Math.floor(ctx.time.worldSeconds/86400)-Number(/\byesterday\b/.test(s));
  const entries=n.receipts?.filter(x=>Math.floor(x.at/86400)===day&&(!matches.length||matches.includes(x.item))&&
    (claim?x.kind==='received':x.kind!=='received'&&x.kind!=='finished'));
  const orders=entries?.filter(x=>x.place);
  if(both&&orders?.length)return orders.slice(0,2).reverse().map(x=>x.line).join(' ');
  if(earlier&&orders?.length)return (s.includes('cancelled')?orders.find(x=>x.kind==='cancelled'):orders.at(-1))?.line;
  const r=entries?.[0];
  const favour=ctx.commitments?.history?.(n)?.find(x=>x.requester==='player'&&
    (!matches.length||x.items.some(i=>matches.includes(i.id))));
  if(favour&&(!r||favour.updated>r.at))return;
  if(r)return r.line;
  // Companions have a separate record tied to this outing.
  if(claim&&matches.length&&!n.conversation?.outing&&!ctx.phones?.plans?.openFor?.(n.id)?.some(r=>r.state==='met'))
    return "I don't remember you handing that to me.";
}
