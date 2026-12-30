// Adapters stay local to this village. Saved obstacles carry only plain
// identifiers and must be matched to a still-current course, plan or advert.
const routes=new WeakMap();
export function workRoute(ctx,domain,handler){
  if(!ctx)return;
  if(!routes.has(ctx))routes.set(ctx,new Map());
  routes.get(ctx).set(domain,handler);
}
const route=(ctx,row)=>routes.get(ctx)?.get(row.domain);
function current(ctx,n,r){
  return !ctx.time.paused&&!ctx.time.hold&&!ctx.catchingUp&&ctx.time.worldSeconds<r.until&&
    ctx.npcs.get(n.id)===n&&!n.despawned&&!n.departed&&!n.life?.dead&&
    ctx.town?.agency?.persistence?.pending(n,r.id)===r;
}
export function workOptions(ctx,n,row){
  if(!current(ctx,n,row))return [];
  return route(ctx,row)?.options(n,row)||[];
}
export function workTry(ctx,n,row,action){
  if(!current(ctx,n,row)||row.state!=='started')return {state:'drop',text:'That plan has ended.'};
  return route(ctx,row)?.attempt(n,row,action)||{state:'drop',text:'That opportunity has ended.'};
}
export function workStop(ctx,n,row){
  route(ctx,row)?.stop?.(n,row);
}
