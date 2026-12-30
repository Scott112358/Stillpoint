import { errandOptions } from './commitment-route.js';
import { inviteAgain, meetingOptions } from './persistence-meet.js';

export function socialOptions(ctx,n,row){
  if(row.domain==='social')return meetingOptions(ctx,n,row);
  if(row.domain==='promise')return errandOptions(ctx,n,row);
  if(row.domain==='groceries')return ctx.lives?.groceryOptions?.(n,row)||[];
  return [];
}
export function socialTry(ctx,n,row,action){
  if(row.domain==='social')return inviteAgain(ctx,n,row,action);
  if(row.domain==='promise'){
    const option=errandOptions(ctx,n,row).find(o=>o.action===action);
    if(!option)return {state:'blocked',text:'I couldn’t fit the shopping in after all.'};
    const r=ctx.commitments.active(n);
    r.chosen=option.key;
    r.retry=ctx.time.worldSeconds;
    return {state:'started',text:action==='adapt'?'I picked another shop to try.':'I’ll set out in this break.'};
  }
  if(row.domain==='groceries'&&ctx.lives?.groceryTry)return ctx.lives.groceryTry(n,row,action);
  return {state:'blocked',text:'There is no opening at the moment.'};
}
export function socialStop(ctx,n,row){
  if(row.domain==='promise'){
    const r=ctx.commitments?.active(n);
    if(r&&r.id===row.data.promise&&r.status==='blocked'&&!r.trip&&r.deadline>ctx.time.worldSeconds)
      ctx.commitments.finish(r,'failed','I couldn’t keep this shopping promise.');
  }
  if(n?.life&&row.domain==='groceries')delete n.life.foodRequest;
}
