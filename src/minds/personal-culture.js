const enjoys=(n,interest)=>n.life?.hobbies?.includes(interest);
const quiet=n=>n.needs?.stress>.6||n.traits?.some(t=>['shy','anxious','grumpy'].includes(t));

export function wireCulture(M,O,note){
  const {ctx}=M;
  for(const [name,key,version,text] of [
    ['card','member','member','I sorted out my library card.'],
    ['borrowed','borrower','borrowed','I borrowed a book.'],
    ['returned','borrower','returned','I handed a library book back.'],
    ['studied','reader','studied','I finished studying a book.'],
    ['published','author','published','My book reached the library shelves.']
  ])O.on('library:'+name,e=>{
    const n=M.npc(e?.[key]);
    if(!n||e.sim||e.book?.seed)return;
    // An officer can recover a loan without a visit by its borrower.
    if(version==='returned'&&(e.caseId||!n.inside||n.at!=='library'))return;
    const read=version==='studied',author=version==='published';
    const reaction=author?'I wonder what readers will make of it.':read?
      (enjoys(n,'writing')?'I’d like to try writing something myself.':'I want to think about what I read.'):
      version==='borrowed'?'I’ll need to remember when it’s due.':'It’s good to have that sorted.';
    note(n,'culture','library',version,text,reaction,read?'I’ve finished a book.':
      author?'Something I wrote is on the shelves.':'I’ve been to the library.',
      {intent:read?'reflect':'notice',valence:author?.74:.3,key:read||author?version:'loan',
        interval:0,limit:read||author?1:3,everyday:!author});
  });
  O.on('town:outingEncounter',e=>{
    const a=M.npc(e?.a),b=M.npc(e?.b);
    if(!a||!b||e.sim)return;
    const event='outing/'+M.newSid();
    for(const [n,other] of [[a,b],[b,a]]){
      // The encounter itself establishes a weak acquaintance before this
      // event fires. It takes an existing bond for company to be familiar.
      const introvert=quiet(n)&&!(n.rel?.get(other.id)?.aff>=20);
      note(n,'culture','outing','met','I met someone at a get-together.',
        introvert?'A smaller group might suit me better.':'I’d be glad of their company another time.',
        introvert?'I fancy a quieter day.':'It was nice getting out and meeting people.',
        {event,peer:other.id,place:e.place,intent:introvert?'space':'welcome',key:'outing',limit:2,interval:0});
    }
  });
  O.on('town:outingMissed',e=>{
    if(e&&!e.sim)note(e.npc,'culture','outing','missed','I couldn’t find the organiser where I went.',
      'I should check the arrangements next time.','I went out but things didn’t go to plan.',
      {place:e.place,intent:'reconsider',valence:-.36});
  });
  O.on('activity:piano',e=>{
    if(!e||e.sim||ctx.awareness?.room?.(ctx.player)!=='pub')return;
    const event='piano/'+M.newSid();
    O.near(ctx.player,{sight:13,detail:7,hearing:18,key:'piano',limit:1},(n,sense)=>{
      const keen=enjoys(n,'music')||n.jobKey==='musician';
      const like=keen||e.good&&!quiet(n);
      const text=sense==='seen'?'The visitor played the piano at the pub.':'There was piano music at the pub.';
      return {event,kind:'culture',topic:'music',version:'piano',place:'pub',text,everyday:true,
        about:sense==='seen'?['player']:[],valence:like?.47:-.21,intent:keen?'music':like?'notice':'quiet',
        reaction:keen?'That made me want to practise.':like?'I enjoyed the change.':'I’d rather have a quiet chat.'};
    });
  });
  O.on('activity:bell',e=>{
    if(!e||e.sim)return;
    const at=ctx.layout?.place?.('church')?.entrance;
    if(!at)return;
    const event='bells/'+M.newSid();
    // The sound carries outside. A listener cannot identify the ringer.
    O.near(at,{sight:0,hearing:90,key:'bells',limit:1},n=>{
      const liked=!e.night&&(enjoys(n,'music')||n.persona?.outlook==='devout');
      return {event,kind:'culture',topic:'bells',version:'ring',everyday:true,about:[],
        text:e.night?'Bells rang late at night.':'Bells rang out nearby.',
        reaction:liked?'I like the way the notes carry.':e.night?'I could have done without that.':'I wonder what the occasion was.',
        intent:liked?'music':'notice',valence:liked?.32:e.night?-.23:0};
    });
  });
}
