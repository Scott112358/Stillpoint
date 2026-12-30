// A reader's own completed editions, never display names, circulation or a
// lookup of today's catalogue. The notebook already travels with a save.
export function learning(ctx,n){
  const id=typeof n==='string'?n:n?.id;
  const skills=ctx.library?.marketSkills?.(id)||[];
  return {
    feedback:skills.includes('feedback'), experiment:skills.includes('experiment'),
    pricing:skills.includes('pricing'), design:skills.includes('design'), ads:skills.includes('ads')
  };
}
