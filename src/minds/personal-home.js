const tired=n=>n.needs?.energy<.3||n.needs?.stress>.67||n.traits?.includes('anxious');
const supportive=n=>n.traits?.some(t=>['gentle','generous','kind'].includes(t));

export function wireHome(M,O,note){
  const {ctx}=M;
  for(const [event,version,text] of [
    ['sick','ill','I wasn’t well enough for my usual day.'],
    ['admitted','ward','I was admitted to St Agnes.'],
    ['surgery','treated','I had an operation.'],
    ['discharged','left','I left hospital.'],
    ['recovered','recovered','I felt better again.']
  ])O.on('lives:'+event,e=>{
    const n=M.npc(e?.npc);
    if(!n||e.sim)return;
    const relief=event==='recovered'||event==='discharged';
    note(n,'health','health',version,text,relief&&!tired(n)?'I’d like to ease back into my routine.':
      'I could do with a quiet spell.',relief?'Things are looking a bit brighter.':'I’m taking things slowly.',
      {everyday:event==='sick',key:'health/'+version,limit:1,valence:relief?.46:-.45,intent:relief?'ease':'rest'});
    if(event==='surgery')for(const id of [e.doctor,e.nurse]){
      const staff=M.npc(id);
      if(staff)note(staff,'health','care','team','I helped with an operation.',
        tired(staff)?'That took a lot out of me.':'It was good to work as a team.',
        'It’s been a busy shift.',{key:'team',limit:1});
    }
  });
  O.on('lives:childcare',e=>{
    const n=M.npc(e?.carer);
    if(!n||!e.child||e.sim||n.life?.today?.caring!==e.child)return;
    note(n,'family','care','arranged','I rearranged my day to look after someone.',
      tired(n)?'I hope I can manage it all.':'I want to be there when I’m needed.',
      'I had to change my plans.',{key:'care-plan',limit:1,intent:'reserve'});
  });
  function care(helper,recipient,version,visit=false){
    const a=M.npc(helper),b=M.npc(recipient);
    if(!a||!b||a===b)return;
    const event='care/'+M.newSid();
    note(a,'family','care',version,visit?'I spent time with someone on the ward.':'I helped someone at home.',
      tired(a)?'I need some time to myself now.':'I’m glad I made time for them.',
      'I managed to spend some time with someone.',{event,peer:b.id,intent:tired(a)?'rest':'notice'});
    note(b,'family','care','supported',visit?'Someone sat beside me on the ward.':'Someone helped me at home.',
      supportive(b)?'I’d like to do something for them in return.':'It helped to have someone there.',
      'I appreciated a bit of company.',{event,peer:a.id,intent:'reciprocate',valence:.58});
  }
  // An arrival at the hospital entrance doesn't establish a bedside visit.
  O.on('lives:bedside',e=>{if(e&&!e.sim)care(e.visitor,e.patient,'visited',true);});
  O.on('generations:care',e=>{if(e?.ids&&!e.sim)care(e.ids[0],e.ids[1],'helped');});
  O.on('lives:wentWithout',e=>{
    const n=M.npc(e?.npc);if(!n||e.sim)return;
    note(n,'family','home','missedMeal','I missed a meal.',supportive(n)?
      'I want to make sure there’s enough to go round.':'I should keep something aside for later.',
      'I’ve had a difficult day.',{valence:-.57,intent:'reserve',key:'meal',limit:1});
  });
  O.on('lives:bigClean',e=>{
    const n=M.npc(e?.npc);
    if(!n||e.sim||!n.inside||n.home!==e.home||n.at!==n.home)return;
    note(n,'family','home','clean','I worked on the cleaning at home.',
      tired(n)?'It felt like a lot to do alone.':'I like getting the place straight.',
      'I’ve been busy at home.',{limit:1});
  });
  for(const kind of ['home','school','birth','family'])O.on('generations:'+kind,e=>{
    if(!e?.ids||e.sim||kind==='home'&&e.move)return;
    const event='family/'+M.newSid();
    for(const id of e.ids){
      const n=M.npc(id);
      if(!n)continue;
      // Birth notifications can include clinical staff and distant relatives.
      if(kind==='birth'&&!n.kin?.children?.includes(e.ids[0]))continue;
      if(kind==='school'&&n.id!==e.ids[0])continue;
      const text={home:'Things changed at home.',family:'We made plans to grow our family.',
        birth:'We welcomed a new member of the family.',school:'I started school.'}[kind];
      note(n,'family',kind==='school'?'school':'family',kind,text,
        tired(n)?'I’ll need time to get used to this.':'I’m looking forward to the change.',
        'There’s been quite a change in my life.',{event,key:'milestone/'+kind,everyday:false,valence:.6});
    }
  });
  O.on('school:lesson',e=>{
    const n=M.npc(e?.pupil),teacher=M.npc(e?.teacher);
    if(!n||!teacher||e.sim)return;
    const event='lesson/'+M.newSid();
    note(n,'family','school','lesson','I took part in a class project.',e.enjoyed?
      'I’d like to try more of that.':tired(n)?'I found it hard to concentrate.':'I wonder how I could do it differently.',
      'I’ve tried something at school.',{event,limit:1,peer:teacher.id,key:'lesson'});
    note(teacher,'service','school','taught','I worked on a class project with a pupil.',
      tired(teacher)?'I could use a quieter lesson next time.':'I’d like to try a different example next time.',
      'I’ve been teaching today.',{event,limit:1,key:'lesson'});
  });
  O.on('social:bond',e=>{
    const a=M.npc(e?.a),b=M.npc(e?.b);
    if(!a||!b||e.sim)return;
    const lines={
      play:['We played together at break.'],best:['We became best friends.'],
      apology:['I apologised.','I heard an apology.'],peace:['We made peace.'],
      rivalry:['We argued over teams.'],bullying:['I left someone out again.','I was left out again.'],
      protection:['I stood up for someone.','Someone stood up for me.'],
      comfort:['We spent time together after a loss.']
    }[e.kind];
    if(!lines)return;
    const event='bond/'+M.newSid();
    for(const [n,other,index] of [[a,b,0],[b,a,1]]){
      const uneasy=['rivalry','bullying','apology'].includes(e.kind);
      const reaction=uneasy?(index?'I need a bit of space.':'I need to think about what happened.'):
        supportive(n)?'I want to look out for them.':'I’d like to see them again.';
      note(n,'friendship','friends',e.kind,lines[index]||lines[0],reaction,uneasy?
        'Things have been awkward.':'It helped to spend time together.',
        {event,peer:other.id,interval:0,key:'bond/'+e.kind,limit:1,everyday:e.kind==='play',
          intent:uneasy?'space':'welcome',valence:uneasy?-.42:.53});
    }
  });
}
