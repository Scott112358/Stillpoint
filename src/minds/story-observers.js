// The public marker is only a starting point. A purse, pram or bank bag
// can finish far away. There is no general "the player did it" fallback.
const nervous=n=>n.persona?.temperament==='anxious'||n.traits?.includes('anxious');
function response(n){
  return nervous(n)?{intent:'avoid',reaction:'I need to get away from the commotion.'}:
    {intent:'verify',reaction:'Did anyone get a better look than me?'};
}
const detail={sight:17,detail:10};
export function wireStory(M,O,play){
  const {ctx}=M;
  const busEvent='story/crossing';
  O.on('story:crossing',e=>{
    O.near(e,{...detail,key:'crossing'},(n,sense)=>sense==='seen'&&
      (!e.bus||ctx.awareness.sense(n,{position:e.bus},detail))?{
      event:busEvent,kind:'rescue',topic:'traffic',version:'danger',
      text:'Someone was in the road in front of a bus.',valence:-.8,...response(n)
    }:null);
  });
  M.observeMove=(n,from,exclude)=>{
    if(ctx.time.paused||ctx.time.hold||n.carried||n.life?.collapsed||n.life?.hospital||n.animMode==='sleep')return;
    const event=M.newSid();
    O.record(n,{event,kind:'uncanny',topic:'rescue',version:'moved',private:true,
      text:'Suddenly somewhere else, with no idea why.',summary:'I had a strange turn. I’m a bit unsettled.',
      valence:-.2},{key:'moved'});
    O.near(n,{...detail,exclude,key:'jump'},(w,sense)=>{
      if(sense!=='seen'||ctx.awareness.sense(w,{position:from},detail)!=='seen')return;
      const curious=['spiritual','conspiracy','superstitious'].includes(w.persona?.outlook);
      if(M.rnd()>(curious?.7:.28))return;
      return {event,kind:'uncanny',topic:'rescue',version:'moved',text:'Someone seemed to change position in a blink.',
        valence:-.1,intent:'verify',reaction:curious?'That gave me shivers.':'I must have looked away.'};
    });
  };
  M.observeRescue=(victim,what,from,exclude=[])=>{
    if(ctx.time.paused||ctx.time.hold||victim.carried||victim.life?.collapsed||victim.life?.hospital||
      victim.animMode==='sleep'||!M.knowledge.active(victim.id))return;
    const opening=victim.id==='nell'&&!from,event=opening?busEvent:M.newSid();
    const type=opening?'the bus':what;
    O.record(victim,{event,topic:'traffic',kind:'rescue',version:'safe',private:true,
      text:'One moment in the road, then suddenly clear of '+type+'.',
      summary:'I had a near miss. I’m safe, but I can’t say how I got clear.',
      reaction:'That was close. I was lucky.',valence:.75},{key:'rescued'});
    O.near(victim,{...detail,key:'rescue',interval:0,exclude},(n,sense)=>{
      if(sense!=='seen')return;
      // Only an observer of both moments can connect the near miss.
      const before=opening?M.knowledge.list(n.id,{event}).some(a=>a.source==='self'&&a.version==='danger'):
        from&&ctx.awareness.sense(n,{position:from},detail)==='seen';
      if(!before)return;
      return {event,topic:'traffic',kind:'rescue',version:'safe',corrects:'danger',valence:.62,
        text:'Someone was suddenly clear of '+type+'. It wasn’t clear how.',...response(n)};
    });
    return event;
  };
  O.on('story:snatch',e=>{
    if(!e?.at||!e.other||e.sim)return;
    const event=M.newSid(),close={sight:5,detail:4};
    O.near(e.at,close,(n,sense)=>{
      if(sense!=='seen'||ctx.awareness.sense(n,{position:e.other},close)!=='seen')return;
      return {event,kind:'crime',topic:'theft',version:'lifted',valence:-.51,
        text:'Someone took a purse as two people brushed past each other.',...response(n)};
    });
  });
  O.on('story:event',e=>{
    if(e?.id==='bank'&&e.state==='live'&&!e.sim){
      const event=M.newSid();
      O.near(e.at,{sight:14,detail:9,hearing:27,key:'bankAlarm'},(n,sense)=>({
        event,kind:'crime',topic:sense==='seen'?'crime':'commotion',
        version:sense==='seen'?'running':'alarm',valence:-.48,...response(n),
        text:sense==='seen'?'Someone was running from the bank with a bag.':'An alarm sounded.'
      }));
      return;
    }
    if(e?.sim||!['done','failed'].includes(e?.state)||!e.focus)return;
    const done=e.state==='done',id=e.id,event=M.newSid();
    const nearby={includeNell:!!ctx.story?.flags?.prologueDone,key:'story/'+id,...detail};
    const playHere=(topic,version)=>play(topic,version,e.focus,event);
    switch(id){
      case 'football':return play('football',e.version,e.focus,event,false,e.shout);
      case 'quiz':return playHere('quiz',e.version);
      case 'busker':return playHere('music','performer');
      case 'wedding':return playHere('wedding','confetti');
      case 'fire':
        // Look at the people, not just the quest point. The three may be
        // on different streets. Only link the smoke if it's also in view.
        for(const p of e.outside||[])O.near(p,nearby,(n,sense)=>{
          if(sense!=='seen'||ctx.awareness.sense(n,{position:e.at},detail)!=='seen')return;
          return {event,kind:'rescue',topic:'fire',version:'outside',place:'bakery',
            text:'Someone was outside the bakery at the scene of the fire. It wasn’t clear how they got out.',
            valence:.3,...response(n)};
        });
        return;
    }
    // A handover, in full view of both people, can identify the giver.
    // No glimpse of documents or a purse reveals what was inside.
    const handover=done&&!e.quiet&&['flight','pickpocket','proposal'].includes(id);
    const result={
      flowerpot:done?'A woman stood clear of the flowerpot.':'A flowerpot smashed beside a woman.',
      pram:done?'A pram was safely off the road.':'A pram rolled into the road.',
      flight:done?'A man had some booklets in his hand.':null,
      pickpocket:done&&!e.quiet?'Someone handed over a purse.':null,
      proposal:done?'A woman cheered.':null,
      biscuit:'A dog was beside someone who was cheering.',roofcat:'A cat was safely down on the ground.',
      bank:done?'A holdall was beside the officers.':null,
      comeback:'A driver called out.'
    }[id];
    if(!result)return;
    const hazard=['pram','flowerpot'].includes(id),sound=id==='pram'&&!done?'There was a skid.':
      id==='flowerpot'&&e.smashed?'Something smashed.':id==='comeback'?'Someone called out.':null;
    O.near(e.focus,{...nearby,hearing:sound?12:0,detail:handover?4:9},(n,sense)=>{
      const full=sense==='seen';
      if(!full&&(!sound||sense!=='heard'))return;
      const giver=full&&handover&&ctx.awareness.sense(n,ctx.player,{sight:6,detail:6})==='seen'&&
        Math.hypot(ctx.player.position.x-e.focus.x,ctx.player.position.z-e.focus.z)<4;
      const text=giver?(id==='pickpocket'?'The visitor handed over a purse.':'The visitor handed something back.'):
        full?result:sound;
      return {event,kind:hazard?'rescue':'event',topic:hazard?'rescue':id==='bank'?'crime':'kindness',
        version:full?id:'sound',text,about:giver?['player']:[],valence:!done?-.52:.24,
        ...(hazard||!full?response(n):{intent:'notice',reaction:giver?'That was kind of them.':'That caught my eye.'})};
    });
  });
}
