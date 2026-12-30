import assert from 'node:assert/strict';
import test from 'node:test';
import { Choices } from '../src/npc/choices.js';
import { Reactions } from '../src/npc/reactions.js';
import { chooseGesture } from '../src/npc/needs.js';
import { umbrellaOpen, aboveUmbrella } from '../src/npc/umbrella.js';
import { normLook } from '../src/pixel/art/people.js';
import { Px, C } from '../src/pixel/art/people-px.js';
import { dims, drawFigure } from '../src/pixel/art/people-body.js';

function scene() {
  const events={}, pending=[], record=[];
  const ctx={time:{hour:11},world:{weather:'clear'},bus:{on:(k,fn)=>events[k]=fn}};
  const n={age:45,traits:[],speed:1.2,look:{umbrella:'#234760',H:1.8},position:{x:0,z:0},
    rig:{setProp(hand,key){this[hand]=key;}}};
  const sys={ctx,list:[n],thinkDt:.5,rnd:()=>.4,distToPlayer:()=>12,placeName:id=>id,
    routine:{doorOf:()=>null},decisions:{record:(...args)=>record.push(args)},
    choices:{ask:(p,kind,q)=>new Promise(resolve=>pending.push({q,pick:key=>resolve({key,src:'jev'})}))}};
  sys.reactions=new Reactions(sys);
  const weather=w=>{ctx.world.weather=w;events['world:weather']({weather:w});};
  return {n,sys,pending,record,weather,tick:()=>chooseGesture(sys,n)};
}

test('an umbrella needs a decision, stays with the hand in a storm and closes when dry',async()=>{
  const {n,weather,pending,tick,record}=scene();
  weather('rain');tick();tick();
  assert.equal(pending.length,1);
  assert.ok(pending[0].q.options.umbrella);
  assert.equal(umbrellaOpen(n,'rain'),false);
  pending[0].pick('umbrella');await Promise.resolve();tick();
  assert.equal(n.rig.R,'umbrella');
  assert.equal(n.baseGesture,'umbrella');
  assert.equal(record[0][2],'umbrella');
  assert.equal(record[0][5].think,false);
  assert.ok(aboveUmbrella(n,'rain',2.15)>2.15);
  weather('storm');tick();
  assert.ok(umbrellaOpen(n,'storm'));
  assert.equal(pending.length,1);
  for (const flag of ['inside','sheltering','onBus','carried','driving','hidden','extHidden']) {
    n[flag]=true;tick();
    assert.equal(umbrellaOpen(n,'rain'),false,flag);
    assert.notEqual(n.rig.R,'umbrella',flag);
    n[flag]=false;
  }
  n.animMode='lie';tick();assert.equal(umbrellaOpen(n,'storm'),false);
  n.animMode='walk';tick();assert.equal(n.rig.R,'umbrella');
  weather('clear');tick();
  assert.equal(n.rig.R,null);
  assert.equal(n.rainDecision,undefined);
  assert.equal(aboveUmbrella(n,'clear',2.15),2.15);
});

test('two owners in the same rain batch can make opposite choices',async()=>{
  const {n,sys,weather,record}=scene();
  n.id='a';
  const other={...n,id:'b',rig:{...n.rig}};
  sys.list.push(other);
  sys.ctx.qp=(_,v)=>v;
  sys.ctx.time.worldSeconds=3600;
  sys.ctx.time.clockString=()=>'11:00';
  const requests=[];
  sys.ctx.life={jev:{available:true,ask:async(kind,id,state,query)=>{
    requests.push({kind,state,query});
    return {pick:{choice:id.startsWith('a_')?'umbrella':'carry_on'}};
  }}};
  sys.choices=new Choices(sys);
  sys.choices.lastSend=-2000;
  weather('rain');
  sys.choices.pump();
  await new Promise(resolve=>setImmediate(resolve));
  for(const p of sys.list)chooseGesture(sys,p);
  assert.equal(requests.length,2);
  for(const {kind,state,query} of requests) {
    assert.equal(kind,'npc_rain');
    assert.ok(state.has_umbrella);
    assert.ok(query.pick.criteria.umbrella && query.pick.criteria.carry_on);
  }
  assert.equal(sys.choices.stats.jev,2);
  assert.equal(record.length,2);
  assert.equal(n.rig.R,'umbrella');
  assert.equal(other.rig.R,null);
  assert.equal(umbrellaOpen(n,'rain'),true);
  assert.equal(umbrellaOpen(other,'rain'),false);
});

test('leaving it folded is respected across changes in intensity and trips indoors',async()=>{
  const {n,weather,pending,tick}=scene();
  weather('storm');pending[0].pick('carry_on');await Promise.resolve();
  tick();assert.equal(n.baseGesture,'hunch');
  n.inside=true;tick();n.inside=false;weather('rain');tick();
  assert.equal(pending.length,1);
  assert.equal(n.rig.R,null);
  assert.equal(umbrellaOpen(n,'rain'),false);
  weather('fog');assert.equal(n.gestureTemp,null);
  weather('rain');assert.equal(pending.length,2);
});

test('a new purchase or a wet load gives an owner a choice on stepping outside',async()=>{
  const {n,sys,weather,pending,tick}=scene();
  n.look.umbrella=null;weather('rain');
  assert.equal(pending[0].q.options.umbrella,undefined);
  pending[0].pick('carry_on');await Promise.resolve();
  n.inside=true;n.look.umbrella='#234760';tick();
  assert.equal(pending.length,1);
  n.inside=false;tick();tick();
  assert.equal(pending.length,2);
  pending[1].pick('umbrella');await Promise.resolve();tick();
  assert.equal(n.rig.R,'umbrella');
  assert.equal(n.gestureTemp,null);
  sys.reactions.resetRain();tick();
  assert.equal(pending.length,3);
  assert.notEqual(n.rig.R,'umbrella');
});

test('a late reply cannot reopen an umbrella or rewrite a later choice',async()=>{
  const {n,weather,pending,tick,record}=scene();
  weather('rain');weather('clear');weather('rain');
  pending[1].pick('carry_on');pending[0].pick('umbrella');
  await Promise.resolve();tick();
  assert.equal(record.length,1);
  assert.equal(n.rainDecision.key,'carry_on');
  assert.equal(umbrellaOpen(n,'rain'),false);
});

test('the pixel sheet paints a coloured dome above the head in every direction only when open',()=>{
  for(const H of [1.2,1.75,2])for(const view of ['down','up','left','right']) {
    const look=normLook({H,age:H<1.4?10:44,umbrella:'#e85d4a'}), d=dims(look);
    for(const umbrella of [true,false]){
      const px=new Px(32,42);
      drawFigure(px,look,d,view,{cx:16,gy:38,bob:2,lean:1,umbrella});
      const canopy=px.d.slice(0,32*(39-d.T));
      assert.equal(canopy.includes(C(look.umbrella)),umbrella);
      assert.equal(px.d.slice(0,32).some(Boolean),false);
    }
  }
});
