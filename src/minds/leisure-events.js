import { wireStory } from './story-observers.js';

// The observer decides what matters. Sound alone never identifies an actor.
const activities={
  sketching:['sketching','sketch','I’d like to try drawing that view.'],
  music:['playing music','music','I feel like practising a tune.'],
  exercise:['exercising','exercise','I could do with stretching my legs.'],
  reading:['reading','reading','I fancy getting back to my book.'],
  writing:['writing','writing','I’ve got a few lines of my own in mind.'],
  study:['studying','study','I should set aside some time to learn.'],
  gardening:['gardening','gardening','I’d like to do some gardening.'],
  fishing:['fishing','sketch','The line in the water would make a lovely sketch.'],
  football:['playing football','exercise','I fancy a kickabout.'],
  birds:['watching birds','sketch','I’d like to draw the birds.'],
  arcade:['at the arcade','notice','I’d like a go at that machine.'],
  seaside:['at the seaside','sketch','The seafront would make a lovely sketch.'],
  darts:['playing darts','exercise','That’s put me in the mood for a game.'],
  quiz:['at a quiz','study','There’s a lot I could brush up on.'],
  wedding:['at a wedding','sketch','I’d love to capture that moment on paper.']
};
const results={
  won:'A newcomer won the pub quiz.',table:'Table four won the pub quiz.',
  goal:'The football went in between the jumpers.',wide:'The football went wide.',
  confetti:'Confetti fell around a wedding party.',performer:'A busker played in the street.',
  cycling:'The visitor cycled past.',walk:'The visitor was out walking with a dog.',
  boot:'The visitor fished out a boot.',crab:'The visitor caught a crab.',
  mackerel:'The visitor landed a mackerel.',none:'Something got off the line.',
  board:'Three darts were in the treble twenty. It wasn’t clear who put them there.',
  claw:'The claw machine dropped a prize down the chute.',stone:'A stone skipped across the water.',
  gull:'A gull snatched an ice cream.',busking:'The visitor was busking.'
};
const creative=['sketching','writing','reading','music','study'];
const likes=(n,topic)=>n.life?.hobbies?.includes(topic)||
  n.traits?.includes('sporty')&&['exercise','football','darts'].includes(topic)||
  n.traits?.includes('bookish')&&creative.includes(topic)||
  topic==='fishing'&&n.jobKey==='fisher';
function interest(n,topic,peer,noise){
  const quiet=noise&&(n.needs?.stress>.65||n.traits?.includes('grumpy'));
  if(quiet)return {valence:-.2,intent:'avoid',reaction:'I’d like some peace and quiet.'};
  const keen=likes(n,topic),[,,reaction]=activities[topic];
  if(keen)return {valence:.44,intent:activities[topic][1],reaction};
  if(peer)return {valence:.31,intent:'notice',reaction:'It’s good to see a familiar face out enjoying themselves.'};
  return {valence:.09,intent:'notice',reaction:'That caught my attention.'};
}
export function wireLeisure(M,O){
  const ctx=M.ctx;
  function play(topic,version,target=ctx.player,event=M.newSid(),practising=false,shout){
    if(!Object.hasOwn(activities,topic)||!target)return;
    const music=topic==='music',isPlayer=target===ctx.player||version==='walk';
    const sound=music?'There was music nearby.':version==='goal'?'Someone shouted “Goal!”':null;
    const opts={includeNell:!!ctx.story?.flags?.prologueDone,sight:music?14:10,detail:topic==='darts'?4:7,
      hearing:music?17:sound&&!shout?11:0,key:'pastime/'+topic,limit:2};
    O.near(target,opts,(n,sense)=>{
      const full=sense==='seen',heard=sense==='heard';
      if(!full&&!sound)return;
      if(!full&&!heard&&!music)return;
      if(version==='walk'&&(!target.dog?.position||ctx.awareness.sense(n,target.dog,opts)!=='seen'))return;
      const familiar=full&&(isPlayer?n.relationshipWithPlayer>20:n.rel?.get(target.id)?.aff>=20);
      if(practising&&!music&&!familiar&&!likes(n,topic))return;
      const text=!full?sound:results[version]||
        (isPlayer?'The visitor':'Someone')+' was '+activities[topic][0]+'.';
      return {event,topic,kind:'culture',version:full?version:'sound',text,everyday:true,
        about:full&&isPlayer?['player']:[],...interest(n,topic,familiar,!!sound)};
    });
    // The shout comes from the kicker. Only those who missed the goal
    // itself can gain a new sound-only account from this second pass.
    if(shout&&sound)O.near(shout,{...opts,sight:0,hearing:20},n=>({
      event,topic,kind:'culture',version:'sound',text:sound,everyday:true,...interest(n,topic,false,true)
    }));
  }
  wireStory(M,O,play);
  O.on('town:practice',e=>{
    const n=e?.npc,topic=e?.subject;
    if(!n?.id||e.sim||ctx.time.hold||M.vclock||!Object.hasOwn(activities,topic)||n.life?.collapsed||n.life?.hospital||
      n.carried||n.animMode==='sleep'||n.at!==e.place||n!==M.npc(n.id))return;
    const event=M.newSid(),action=activities[topic][0];
    O.record(n,{event,topic,kind:'culture',version:'practised',private:true,everyday:true,
      text:'Spent twenty minutes '+action+'.',summary:'I spent a little time '+action+'.',
      reaction:'It felt good to make the time.',valence:.35},{key:'ownPractice',limit:2});
    if(!(n.age>=18)||n.hidden||n.extHidden||n.home===e.place||
      !['library','park','promenade','pier','marina','square','gym','townhall'].includes(e.place))return;
    play(topic,'practised',n,event,true);
  });
  // The meetings system credits only the residents who actually overlap
  // for ten minutes. A passer-by sees an activity, never a membership list.
  O.on('town:clubMet',e=>{
    const club={park:['gardening','planting bulbs'],pier:['fishing','fishing'],
      promenade:['sketching','drawing the coast'],marina:['birds','watching birds'],
      square:['reading','swapping books'],pub:['darts','playing darts']}[e?.place];
    if(!club||e.sim||ctx.time.hold||M.vclock)return;
    const [topic,action]=club,event=M.newSid();
    const people=e.people.map(id=>M.npc(id)).filter(n=>n&&n.at===e.place&&!n.hidden&&!n.extHidden&&
      !n.carried&&!n.driving&&!n.onBus&&n.animMode!=='sleep'&&!n.life?.hospital&&!n.life?.collapsed&&M.knowledge.active(n.id));
    if(people.length<2)return;
    for(const n of people){
      const close=people.some(other=>other!==n&&n.rel?.get(other.id)?.aff>=20);
      O.record(n,{event,topic,kind:'culture',version:'club',private:true,everyday:true,
        text:'Spent time '+action+' with the club.',summary:'I’ve been '+action+' with others.',
        ...interest(n,topic,close,false)},{key:'club',limit:2});
    }
    for(const actor of people){
      if(!(actor.age>=18))continue;
      O.near(actor,{exclude:e.people,sight:6,detail:5,key:'clubSeen',limit:1},(n,sense)=>{
        if(sense!=='seen'||!likes(n,topic))return;
        return {event,topic,kind:'culture',version:'club',everyday:true,text:'Someone was '+action+'.',
          ...interest(n,topic,false,false)};
      });
    }
  });
  O.on('activity:tipped',e=>{
    if(e?.npc&&!e.sim)O.record(e.npc,{event:M.newSid(),topic:'music',kind:'culture',
      private:true,version:'tip',text:'Left a coin for a busker.',summary:'I stopped for some music.',
      everyday:true,reaction:'It felt good to encourage someone.',valence:.24},{key:'tip',limit:1});
  });
  O.on('activity:leisure',e=>{
    if(!e||e.sim||!Object.hasOwn(activities,e.topic))return;
    if(e.version==='board'&&!e.at)return;
    if(e.version==='walk'){
      const target={position:ctx.player.position,dog:{position:e.dog}};
      play('exercise','walk',target);
      return;
    }
    play(e.topic,e.version,e.at);
  });
}
