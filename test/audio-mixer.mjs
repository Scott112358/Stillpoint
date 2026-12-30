import test from 'node:test';
import assert from 'node:assert/strict';
import { spatial, listenerAt } from '../src/ui/audio/acoustics.js';
import { villageMixer } from '../src/ui/audio/village-mixer.js';
import { soundBank } from '../src/ui/audio/sound-bank.js';
import { createDetails } from '../src/ui/audio/details.js';
import { createMotion } from '../src/ui/audio/motion.js';
import { motor, reversing, revs } from '../src/ui/audio/motors.js';

const p={x:0,z:0,room:null};
const opts={level:.5,radius:20};
test('distance, stereo placement, depth, building shadows and adjoining flats',()=>{
  const q={x:6,z:0,...opts},b={minX:2,maxX:4,minZ:-3,maxZ:3};
  const right=spatial(p,q),left=spatial(p,{...q,x:-6},[b]);
  assert.equal(right.pan,-left.pan);assert.ok(right.pan>0);
  assert.ok(spatial(p,{...q,x:3}).gain>right.gain);
  assert.ok(spatial(p,{...q,z:3}).cutoff<spatial(p,{...q,z:-3}).cutoff);
  assert.equal(spatial(p,{...q,x:20}),null);
  const hidden=spatial(p,q,[b]);
  assert.equal(hidden.walls,1);assert.ok(hidden.cutoff<right.cutoff&&hidden.gain<right.gain);
  const home={...p,room:'home'},flat={...q,room:'flat'};
  assert.equal(spatial(home,flat).walls,2);
  assert.equal(spatial(home,{...flat,room:'home'},[b]).walls,0);
  assert.equal(spatial(p,{...q,wide:true},[b]).pan,0);
});

test('listener follows residents inside a cutaway, a pinned loft, or the player',()=>{
  const o={active:true,target:{position:p}},ctx={observer:o,rooms:{position:()=>({x:4,z:6,unit:{id:'flat'}})},
    player:{position:p},world:{playerIndoors:'home'}};
  assert.deepEqual(listenerAt(ctx),{x:4,z:6,room:'flat'});
  o.site={x:12,z:14,loft:'loft'};
  assert.deepEqual(listenerAt(ctx),{x:12,z:14,room:'loft'});
  o.active=false;
  assert.deepEqual(listenerAt(ctx),{...p,room:'home'});
});

function fakeMixer(){
  const param=()=>({setTargetAtTime(n){this.value=n;}});
  const node=()=>({connect(){},disconnect(){},pan:param(),frequency:param(),Q:param(),gain:param()});
  const started=[],settings={};
  const ac={currentTime:0,createGain:node,createBiquadFilter:node,createStereoPanner:node,
    createBufferSource:()=>({...node(),playbackRate:param(),start(){started.push(this);},stop(){this.stopped=true;}})};
  const bank={get:()=>ac.decoding?null:({duration:1}),stats:()=>({})};
  const mixer=villageMixer({ac},{quality:'low',settings:{get:k=>settings[k]}},bank);
  return {started,ac,settings,mixer};
}

test('driver has one centred engine, even at idle in a borrowed parked van',()=>{
  const {mixer,settings,started}=fakeMixer();
  const van={id:'parked_7',model:'van',x:5,z:7,parked:true,active:true,driven:true,speed:0};
  const ctx={player:{driving:van,position:p},world:{playerIndoors:'home'},
    life:{traffic:{vehicles:[van,...Array.from({length:8},(_,id)=>({...van,id,parked:false,driven:false,speed:12}))]}}};
  const motion=createMotion(ctx);
  const scan=(busy=false)=>{
    mixer.scan(listenerAt(ctx),[motion,(_,emit)=>{
      if(busy)for(let i=0;i<12;i++)emit('event'+i,'clip'+i,5,7,{level:1,radius:10});
    }],.13);
    return mixer.inspect().sources;
  };
  const idle=scan(),engine=idle.find(q=>q.driver);
  assert.equal(engine.clip,'diesel');
  assert.equal(engine.pan,0);
  assert.equal(engine.walls,0);
  assert.equal(idle.length,4);
  assert.ok(idle.every(q=>q===engine||q.gain<engine.gain));
  assert.ok(!idle.some(q=>q.key==='road-parked_7'));
  van.speed=4;
  const loaded=scan(true).find(q=>q.driver);
  assert.ok(loaded.rate>engine.rate&&loaded.gain>engine.gain);
  assert.ok(!started[0].stopped);
  settings.volRoad=0;
  assert.equal(scan().length,0);
  settings.volRoad=1;
  van.model='hatch';
  assert.equal(scan().find(q=>q.driver).clip,'petrol');
  ctx.player.driving=null;
  van.driven=false;
  assert.ok(!scan().some(q=>q.driver||q.key==='road-parked_7'));
});

test('model and stable vehicle ID affect timbre, reverse stays in one gear',()=>{
  const identifiers=['hatch','estate','van','taxi','police','ambulance','fire','bus','tractor'];
  const tones=identifiers.map(model=>motor({model,id:'same'}).tone);
  assert.equal(new Set(tones).size,identifiers.length);
  assert.deepEqual(motor({model:'van',id:7}),motor({model:'van',id:7}));
  assert.notEqual(motor({model:'van',id:7}).pitch,motor({model:'van',id:8}).pitch);
  const v={vx:0,vz:-4.5,yaw:0,speed:4.5};
  assert.ok(reversing(v));
  assert.ok(!reversing({...v,yaw:Math.PI}));
  assert.ok(revs(4.5,false,1)<revs(4,false,1));
  assert.ok(revs(4.5,true,-1)>revs(4,true,-1));
  assert.ok(revs(4.5,true,-1)>revs(4.5,true,1));
  assert.equal(revs(4,false,-1),revs(4,false,0));
});

test('moving sounds keep playing across the stereo field and stop when muted',()=>{
  const {mixer,settings,started}=fakeMixer();
  let x=4;
  const scan=()=>mixer.scan(p,[(_,emit)=>emit('motor','car',x,0,opts)],.13);
  scan();assert.ok(mixer.inspect().sources[0].pan>0);
  x=-2;scan();assert.ok(mixer.inspect().sources[0].pan<0);
  assert.equal(started.length,1);
  settings.volRoad=0;scan();assert.equal(mixer.inspect().sources.length,0);
  assert.ok(started[0].stopped);
  settings.volRoad=1;scan();started[0].onended();
  assert.equal(mixer.inspect().sources.length,1);
  mixer.stop();assert.ok(started[1].stopped);assert.equal(mixer.inspect().listener,null);
});

test('busy areas prioritise nearby sounds, cap car layers and obey the low spec limit',()=>{
  const {mixer}=fakeMixer();
  mixer.scan(p,[(_,emit)=>{
    for(let i=9;i>=0;i--)emit('v'+i,'car',i/2,0,opts);
    for(const name of ['water','wind','steps','door','train','typing','bus','tractor','crowd','birds'])
      emit(name,name,10,0,opts);
  }],.13);
  const {sources}=mixer.inspect();
  assert.equal(sources.length,10);
  assert.deepEqual(sources.filter(q=>q.clip==='car').map(q=>q.key),['v0','v1','v2']);
});

test('brief events wait for decoding, end once and cannot follow a teleport',()=>{
  const {mixer,ac,started}=fakeMixer();
  const event=(_,emit)=>emit('near','dog',3,0,{...opts,once:true});
  ac.decoding=true;mixer.scan(p,[event],.13);assert.equal(started.length,0);
  ac.decoding=false;ac.currentTime=.2;mixer.scan(p,[],.13);assert.equal(started[0].loop,false);
  mixer.scan(p,[],.13);assert.equal(started.length,1);
  started[0].onended();mixer.scan(p,[],.13);assert.equal(mixer.inspect().sources.length,0);
  ac.currentTime=1;mixer.scan(p,[event],.13);
  mixer.scan({...p,x:40},[],.13);assert.ok(started[1].stopped);
});

test('rain only hits an open umbrella, glass indoors, one flutter per flock',()=>{
  const handlers={},n={position:p,id:'n',look:{umbrella:true},rainDecision:{key:'umbrella'}};
  const scan=createDetails({bus:{on:(k,f)=>handlers[k]=f},npcs:{list:[n]},world:{weatherState:{rain:1},weather:'rain'}});
  const hear=(room=null)=>{const clips=[];scan({...p,room},(_,c)=>clips.push(c),.13);return clips;};
  handlers['life:scatter'](p);handlers['life:scatter'](p);
  assert.deepEqual(hear(),['wings','umbrella']);
  n.inside=true;assert.deepEqual(hear('flat'),['window']);
  n.inside=false;n.rainDecision.key='shelter';assert.deepEqual(hear(),[]);
});

test('engine bank picks distinct recordings and keeps the existing car as fallback',async()=>{
  const bank=soundBank({ac:{decodeAudioData:b=>({id:new Uint8Array(b)[0],length:1,numberOfChannels:1})}},
    true,{diesel:'ZA==',car:'Yw=='});
  bank.get('diesel');bank.get('petrol');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(bank.get('diesel').id,100);
  assert.equal(bank.get('petrol'),bank.get('car'));
  assert.equal(bank.get('car').id,99);
});

test('decoding is demand-driven and bounded, reused clips survive eviction',async()=>{
  const files={a:'YQ==',b:'Yg==',c:'Yw==',d:'ZA=='},seen=[];
  const bank=soundBank({ac:{decodeAudioData:b=>{
    seen.push(new Uint8Array(b)[0]);return {length:1024*1024,numberOfChannels:1};
  }}},true,files);
  for(const k of 'aabcd')assert.equal(bank.get(k),null);
  assert.equal(bank.stats().pending,3);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(seen.length,3);assert.ok(bank.get('a'));
  bank.get('d');await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(bank.stats().decoded,['c','a','d']);assert.equal(bank.stats().bytes,bank.stats().limit);
});

test('pasture calls take turns and the dawn chorus varies between phrases',()=>{
  const {mixer,ac,started}=fakeMixer();
  const scan=()=>mixer.scan(p,[(_,emit)=>{
    emit('cow','cow',3,0,opts);emit('sheep','sheep',1,0,opts);
    emit('tree','birds',-1,0,opts);
  }],.13);
  scan();const clips=()=>mixer.inspect().sources.map(q=>q.clip).sort();
  assert.deepEqual(clips(),['birds','sheep']);
  assert.ok(started.every(s=>!s.loop));
  for(const s of started)s.onended();
  ac.currentTime=1.1;scan();assert.deepEqual(clips(),[]);
  ac.currentTime=11;scan();assert.deepEqual(clips(),['cow','sparrows']);
});
