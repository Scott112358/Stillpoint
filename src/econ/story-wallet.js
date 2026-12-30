// Story actors are outside payroll and households. Only Nell has an
// ongoing shopping role. Open after the save has restored its real ledger.
export function storyWallet(ctx,ledger){
  const ensure=()=>{
    const n=ctx.npcs?.get?.('nell');
    if(n?.role!=='story'||!ledger.capacity||ledger.hasAccount('nell'))return;
    ledger.open(n.id,'npc',n.name);
    ledger.pay('outside',n.id,20,'opening savings',{partial:true});
  };
  ctx.bus.on('game:loaded',ensure);
  ctx.bus.on('game:start',ensure);
}
