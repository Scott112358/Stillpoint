import { wireDevelopment } from './development-events.js';

// Keep the work visible at the field, and the delivery paperwork in the cab.
// The tractor has returned to the barn by the time the crop is booked in.
const work={
  sow:'The fields were sown.',harvest:'The harvest came in.',
  allotments_sow:'The beds were planted.',allotments_harvest:'Fruit and vegetables were picked.',
  greenhouse_sow:'New plants went in under glass.',greenhouse_harvest:'The greenhouse crop was picked.',
  wheat_sow:'Wheat was sown.',wheat_harvest:'Wheat was threshed.',
  orchard_sow:'The fruit trees were tended.',orchard_harvest:'Orchard fruit was picked.',
  vegetables_sow:'Vegetables were planted.',vegetables_harvest:'Vegetables were lifted.',
  wool:'The sheep were shorn.',sheep_wool:'The flock was shorn.',
  milk:'The cows were milked.',dairy_milk:'The cows were milked.',eggs:'Eggs were collected.',
  dairy_feed:'The cows were fed.',pasture_feed:'The sheep and cattle were fed.',
  coop_feed:'The hens were fed.',sheep_feed:'The sheep were fed.',
  honey:'Honey was taken from the hives.',candles:'Beeswax candles were dipped.',
  fish:'A catch was landed.',land_fish:'A catch was landed.',
  flour:'Wheat was milled.',repair:'Equipment was serviced.',
  timber:'The wood was coppiced.',saw:'Boards were cut at the mill.',
  fell:'A tree was felled.',replant:'A sapling went in beside a stump.',
  lost:'A crop had gone to waste.'
};
const green=n=>n.traits?.some(t=>['gentle','nature-loving','kind'].includes(t))||
  n.life?.hobbies?.includes('birds');
const cautious=n=>n?.traits?.some(t=>['anxious','careful','cautious'].includes(t));
function reaction(n,job){
  if(job==='lost')return 'Someone needs to get fresh seed in the ground.';
  if(job==='fell'||job==='timber')return green(n)?'I worry about nesting birds.':'That wood could go a long way.';
  if(job==='replant')return green(n)?'Glad to see a tree going back in.':'It’ll take time to grow.';
  if(job.endsWith('_feed'))return green(n)?'I’m glad they’ve been looked after.':'That’s a job that can’t wait.';
  if(job==='repair')return 'I hope it keeps running.';
  return n.jobKey==='jobless'?'I wonder if there’s another shift going.':
    green(n)?'I’d like to help out there.':'There’s a lot of work behind what we buy.';
}

function field(M,O,{site,actor,job,tree,point}){
  if(!Object.hasOwn(work,job))return;
  const topic=['fell','replant','timber','saw'].includes(job)?'forestry':'farming';
  const event=tree?'tree/'+site+'/'+tree.index+'/'+tree.day:M.newSid();
  const text=work[job];
  const card=n=>({event,topic,kind:'rural',version:job,text,place:site,
    corrects:job==='replant'?'fell':undefined,reaction:reaction(n,job),
    valence:job==='lost'?-.55:job==='fell'&&green(n)?-.38:.31,
    everyday:!tree&&job!=='lost'});
  const worker=actor&&M.npc(actor);
  if(worker)O.record(worker,card(worker),{key:'work/'+topic,limit:2});
  const noise=job==='fell'||job==='saw'||job==='timber';
  const sound=noise?M.newSid():null;
  O.near(point,{sight:10,detail:7,hearing:noise?14:0,exclude:[actor],key:'field/'+topic,limit:2},(n,sense)=>{
    if(sense==='seen')return card(n);
    if(sense==='heard')return {event:sound,topic,kind:'rural',version:'noise',text:'There was a sawing noise.',
      everyday:true,reaction:cautious(n)?'I’d keep my distance.':'I wonder where that came from.'};
  });
}

function fleet(M,O){
  O.on('rural:tractor',({actor,point})=>{
    const event=M.newSid(),sound=M.newSid();
    O.near(point,{sight:12,detail:8,hearing:14,exclude:[actor],key:'tractor',limit:1},(n,sense)=>{
      if(sense==='glimpse')return;
      const seen=sense==='seen';
      return {event:seen?event:sound,topic:'farming',kind:'rural',version:seen?'tractor':'engine',everyday:true,
        text:seen?'A tractor went past.':'There was a loud engine nearby.',
        reaction:cautious(n)?'I’d give it a wide berth.':'That sounded like hard work.'};
    });
  });
  O.on('rural:drop',({actor,point,site,success,late})=>{
    const event=M.newSid(),topic='deliveries',kind='rural',negative=!success||late;
    O.record(actor,{event,topic,kind,private:true,version:success?late?'late':'delivered':'refused',place:site,
      text:success?late?'A delivery arrived late.':'A delivery was accepted.':'A delivery fell through.',
      summary:'I’ve been on a van round.',everyday:!negative,valence:negative?-.42:.3,
      reaction:negative?'I’ll need to allow more time.':'I could take another round.'},{key:negative?'setback':'drop',limit:2});
    // A van unloading does not establish that the customer accepted the order.
    const stop=M.newSid();
    O.near(point,{sight:9,detail:6,exclude:[actor],key:'van',limit:1},(n,sense)=>sense==='seen'&&
      {event:stop,topic,kind,version:'unloading',text:'A delivery van stopped to unload.',everyday:true,
        reaction:n.life?.drives?'I’d leave room for the driver.':'I wonder what they brought.'});
  });
  O.on('rural:van',({actor,point,load,broken})=>{
    const event='van/'+load;
    const card=n=>({event,topic:'deliveries',kind:'rural',version:broken?'broken':'fixed',
      corrects:broken?undefined:'broken',text:broken?'A delivery van broke down.':'A delivery van was back in service.',
      reaction:broken?cautious(n)?'I’d think twice before taking a round.':'I wonder who’s waiting for that van.':
        'Glad to see it running again.',valence:broken?-.52:.38});
    O.record(actor,card(M.npc(actor)),{key:'roadside',limit:2});
    O.near(point,{sight:10,detail:6,exclude:[actor],key:'roadside',limit:2},(n,sense)=>sense==='seen'&&card(n));
  });
}

export function wireRural(M,O){
  O.on('rural:made',e=>field(M,O,e));
  O.on('rural:lost',e=>field(M,O,{...e,job:'lost'}));
  fleet(M,O);
  wireDevelopment(M,O);
}
