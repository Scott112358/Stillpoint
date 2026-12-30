// A bill, a payslip or a rental statement is private evidence. An estimate
// of the effect of the cap isn't a cash transfer, or proof of who caused it.
const effects={
  'tax:levy':'A levy reduced rental income.',
  'rent:cap':'The rent cap kept the household bill below the market rate.',
  'tax:cut':'The council tax cut reduced the household bill.',
  affordable:'Affordable housing reduced the rent due.',
  'publicPay:raise':'A council supplement increased pay.',
  'publicPay:cut':'Council pay restraint reduced pay.',
  'pay:floor':'The wage floor increased pay.'
};
const loss=n=>n.traits?.includes('frugal')?'I’ll have to redo the sums.':'I want to know what the council will do next.';

export function wireCivic(M,O){
  O.on('econ:impact',e=>{
    if(!Object.hasOwn(effects,e.pid)||!Number.isFinite(e.amount)||!e.amount)return;
    const good=e.amount>0;
    const text=e.pid==='rent:cap'&&!good?'Under the cap, rental income looked lower than the market estimate.':effects[e.pid];
    for(const id of e.ids||[]){
      const n=M.npc(id);
      if(!n||n.age<18||n.role==='story')continue;
      O.record(n,{event:M.newSid(),topic:'policy',version:e.pid,kind:'civic',text,private:true,
        reaction:good?(n.needs?.money<.35?'That leaves a little more for food.':'I’d like that to continue.'):loss(n),
        confidence:.99,valence:good?.4:-.4},
        {key:'policy/'+e.pid+'/'+good,interval:6*86400,limit:1});
    }
  });
  O.on('town:attended',({id,version,place,title,organiser})=>{
    const n=M.npc(id);
    if(!n||n.at!==place||!n.position||!M.ctx.awareness?.sense(n,{position:n.position,inside:n.inside,at:place}))return;
    const hustings=version==='hustings',meeting=version==='meeting';
    const event=title?version+'/'+title+'/'+M.now().day:'hustings/'+M.now().day;
    const venue=M.sys?.placeName?.(place)||'the venue';
    const text=hustings?'There was a speech at the Town Hall hustings.':meeting?
      'There was a planning meeting for '+title+' at '+venue+'.':title+' took place at '+venue+'.';
    const friend=organiser&&n.rel?.has(organiser)&&M.closeness(id,organiser)>.5;
    const personal=hustings&&M.knowledge.list(id,{topic:'policy'}).some(a=>a.source==='self'&&M.now().t-a.t<14*86400);
    O.record(n,{event,version,topic:hustings?'election':'project',kind:'civic',place,text,confidence:hustings?.68:.95,
      mode:hustings?'heard':'seen',source:'self',
      reaction:hustings?(personal?'I want to see what their promises mean for my budget.':
        n.traits?.includes('careful')?'I’ll compare the pledges before I vote.':'I wonder which promises they’ll keep.'):
        friend?'I’m glad I came to support a friend.':n.traits?.includes('shy')?'I prefer to listen from the back.':
          n.age<16?'I liked seeing everyone together.':meeting?'I might be able to help on the day.':'I’d go again.',
      valence:friend?.45:.15},{key:version,limit:2});
  });
  O.on('town:ballot',({id})=>{
    O.record(id,{event:M.newSid(),topic:'election',version:'voted',kind:'civic',private:true,
      text:'A ballot was cast in the mayoral election.',reaction:'My vote is my own business.',confidence:1});
  });
}
