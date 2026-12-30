// A quest marker can be streets away from where the action finished.
// Pass only the physical evidence at the end. Keep quest flags, scores,
// wallet details and anything done during the pause out of witness accounts.
export function evidence({id,data:d,state,at}){
  if(state!=='done'&&state!=='failed')return {};
  const done=state==='done';
  const focus={
    pram:d.pram,flowerpot:d.victim,football:d.ball,quiz:d.derek,
    flight:d.dad,pickpocket:d.v,bank:done?d.bag:null,proposal:d.pr,
    biscuit:d.dog,roofcat:d.cat,busker:d.b,wedding:d.bride,comeback:d.dr
  }[id]?.position||at;
  const version=id==='quiz'?(d.score>=4?'won':'table') :
    id==='football'?(Math.abs(d.to.z-d.goal.z)<1.5?'goal':'wide') :state;
  return {focus:{x:focus.x,y:focus.y,z:focus.z},version,
    ...(id==='fire'?{outside:d.people.filter(a=>a.saved).map(a=>({
      x:a.position.x,y:a.position.y,z:a.position.z
    }))}:{}),
    ...(id==='football'&&version==='goal'&&d.kicker?{shout:{x:d.kicker.position.x,y:d.kicker.position.y,z:d.kicker.position.z}}:{}),
    ...(id==='flowerpot'?{smashed:!d.taken}:{}),
  };
}

// Both local papers report public results without naming a rescuer.
export function headline(e){
  if(e?.state!=='done'&&e?.state!=='failed')return;
  const done=e.state==='done';
  if(e.id==='quiz')return e.version==='won'?'Newcomer wins the Stopped Clock quiz':
    e.version==='table'?'Table four wins the Stopped Clock quiz':null;
  if(e.id==='flowerpot')return done?'Pensioner unharmed after flowerpot scare':'Flowerpot smashes beside pensioner';
  if(e.id==='pram')return done?'Runaway pram safely off the road':'Runaway pram reaches the road';
  return {fire:'Blaze at Rise Bakery',bank:'Daylight raid at Savings Bank',
    roofcat:done?'Cat safely down from a roof':null,biscuit:done?'Lost dog home safe':null}[e.id];
}
