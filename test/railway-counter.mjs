import test from 'node:test';
import assert from 'node:assert/strict';
import {createInventory} from '../src/player/needs.js';
import {stationPost} from '../src/activities/station-post.js';
import {installRailway} from '../src/activities/railway.js';

function fixture() {
  const doors = { parcels:{x:20,z:5}, stores:{x:40,z:8}, cottage:{x:72,z:98} };
  const gates = new Map(), choices=[], events=[], updates=[], actions = {};
  const recipient = { id:'neighbour', name:'Eira', home:'cottage', age:30, pocket:[], life:{} };
  const carrier = { id:'postie', name:'Anwen', jobKey:'postie', plan:[{s:7,e:13,kind:'rounds'}],
    goalBlock:{kind:'rounds'}, position:{x:0,z:0}, life:{}, setOverride(o){this.override=o;} };
  let room='parcels';
  const player={position:doors.parcels}, list=[recipient,carrier];
  const interiors={station:{center:{x:3,z:2}},parcels:{},stores:{furniture:[{kind:'lockers',id:1,...doors.stores}]},mess:{},signals:{}};
  const ctx={ player, npcs:{list,get:id=>list.find(n=>n.id===id)},time:{worldSeconds:36000,hour:10,day:1},
    bus:{on:(k,f)=>gates.set(k,f),emit:(...a)=>events.push(a)},ui:{showChoice:async opt=>{
      const v=choices.shift(); assert.ok(opt.options.some(o=>o.value===v),JSON.stringify(opt));return v;
    }},layout:{place:()=>({name:'The cottage'})}, world:{interiors,doorOf:id=>doors[id],isIndoors:()=>room}};
  const inv=player.inventory=createInventory(ctx,player);
  inv.add('water');inv.add('keys');inv.add('phone');
  const A={ctx,say(){},state:{},known:()=>[recipient],onUpdate:f=>updates.push(f),reg:o=>actions[o.id]=o,free:()=>true};
  const tick=()=>{ctx.time.worldSeconds+=10;updates.forEach(f=>f());};
  return {ctx,A,inv,carrier,recipient,doors,tick,events,choices,actions,
    visit(id){room=id;player.position=doors[id];},
    restore(){
      const snapshot=JSON.parse(JSON.stringify(A.state));
      carrier.override=null;
      Object.assign(A.state,snapshot);
      gates.get('game:loaded')();
    }};
}

test('left luggage uses actual stock, survives save data and protects keys and phone',async()=>{
  const f=fixture();installRailway(f.A);f.visit('stores');
  const open=()=>f.actions.rail_stores_1.acts()[0].run();
  f.choices.push('leave','water');await open();
  assert.equal(f.inv.count('water'),0);assert.deepEqual(f.A.state.luggage,['water']);
  f.restore();f.choices.push(0);await open();
  assert.equal(f.inv.count('water'),1);assert.deepEqual(f.A.state.luggage,[]);
  assert.equal(f.inv.count('keys'),1);assert.equal(f.inv.count('phone'),1);
});

test('no parcel transfer until the postie reaches both doors and the named resident opens their post',async()=>{
  const f=fixture(), post=stationPost(f.A,()=>true);
  f.choices.push('water','neighbour');await post.open();
  assert.equal(f.inv.count('water'),0);
  f.ctx.time.paused=true;f.tick();assert.ok(!f.carrier.override);
  f.ctx.time.paused=false;f.tick();assert.equal(f.carrier.override.x,f.doors.parcels.x);
  f.tick();assert.equal(f.recipient.pocket.length,0);
  f.carrier.position=f.doors.parcels;f.tick();assert.equal(f.carrier.override.x,f.doors.cottage.x);
  f.restore();assert.equal(f.carrier.override.x,f.doors.cottage.x);
  f.carrier.position=f.doors.cottage;f.tick();assert.equal(f.carrier.override,null);
  assert.equal(f.recipient.pocket.length,0);assert.ok(f.A.state.parcel.delivered);
  f.restore();
  Object.assign(f.recipient,{inside:true,at:'pub',hidden:true});f.tick();
  assert.equal(f.recipient.pocket.length,0);assert.equal(f.carrier.override,null);
  Object.assign(f.recipient,{at:'cottage',goalBlock:{kind:'sleep'}});f.tick();
  assert.equal(f.recipient.pocket.length,0);
  f.recipient.goalBlock={kind:'home'};
  Object.assign(f.recipient,{inside:true,at:'cottage',hidden:true});f.tick();f.tick();
  assert.equal(f.A.state.parcel,null);assert.equal(f.recipient.pocket.length,1);
  assert.equal(f.recipient.pocket[0].owner,f.recipient.id);assert.equal(f.recipient.pocket[0].id,'water');
  assert.equal(f.events.filter(([k])=>k==='npc:received').length,1);
});

test('withdraw before pickup or recover undelivered post without cancelling an unrelated override',async()=>{
  const f=fixture(), post=stationPost(f.A,()=>true);
  f.choices.push('water','neighbour','take');await post.open();f.tick();await post.open();
  assert.equal(f.inv.count('water'),1);assert.equal(f.carrier.override,null);
  f.choices.push('water','neighbour','take');await post.open();f.tick();
  f.carrier.position=f.doors.parcels;f.tick();f.carrier.override={hazard:true};
  f.tick();assert.ok(f.A.state.parcel.returned);await post.open();
  assert.equal(f.inv.count('water'),1);assert.equal(f.recipient.pocket.length,0);
  assert.deepEqual(f.carrier.override,{hazard:true});
});

for (const reason of ['moved','died','departed']) test('recover the sole parcel after the recipient '+reason,async()=>{
  const f=fixture(), post=stationPost(f.A,()=>true);
  f.choices.push('water','neighbour','take');await post.open();f.tick();
  f.carrier.position=f.doors.parcels;f.tick();
  f.carrier.position=f.doors.cottage;f.tick();
  assert.ok(f.A.state.parcel.delivered);assert.equal(f.inv.count('water'),0);
  if(reason==='moved')f.recipient.home='flat';
  if(reason==='died')f.recipient.life.dead=true;
  if(reason==='departed')f.recipient.departed=true;
  f.restore();f.tick();f.tick();
  assert.ok(f.A.state.parcel.returned);assert.equal(f.recipient.pocket.length,0);
  assert.equal(f.events.filter(([k])=>k==='npc:received').length,0);
  await post.open();f.tick();assert.equal(f.A.state.parcel,null);
  assert.equal(f.inv.count('water'),1);assert.equal(f.carrier.override,null);
});

test('reserved goods cannot be sent, stored or consumed in the rest room',async()=>{
  const f=fixture();
  f.doors.mess={x:60,z:4};
  f.ctx.world.interiors.mess.furniture=[{kind:'cabinet',id:2,...f.doors.mess}];
  f.ctx.life={train:{timetable:()=>''}};
  const {post}=installRailway(f.A);
  f.inv.get('water').commitment='promise';
  f.visit('stores');f.choices.push('leave');await f.actions.rail_stores_1.acts()[0].run();
  assert.deepEqual(f.A.state.luggage,[]);
  f.visit('parcels');
  f.choices.push(null);await post.open();f.tick();
  f.visit('mess');let opened=false;
  f.ctx.ui.showChoice=async ({options})=>{
    opened=true;assert.ok(!options.some(o=>o.value==='water'));return null;
  };
  await f.actions.rail_mess_2.acts()[0].run();assert.ok(opened);
  assert.equal(f.A.state.parcel,null);assert.equal(f.inv.count('water'),1);
  assert.equal(f.inv.get('water').commitment,'promise');
});

test('a closed station cannot dispatch and an interrupted parcel can be reclaimed after reload',async()=>{
  const f=fixture(), post=stationPost(f.A,()=>true);
  let shut=true;
  f.choices.push('water','neighbour','take');await post.open();
  f.ctx.life={dispatch:{fx:{closed:()=>shut}}};f.tick();assert.ok(!f.carrier.override);
  shut=false;f.tick();assert.equal(f.carrier.override.x,f.doors.parcels.x);
  f.carrier.position=f.doors.parcels;f.tick();assert.ok(f.A.state.parcel.picked);
  f.restore();shut=true;f.tick();assert.ok(!f.carrier.override);
  shut=false;f.tick();assert.ok(f.A.state.parcel.returned);
  await post.open();assert.equal(f.inv.count('water'),1);assert.equal(f.recipient.pocket.length,0);
});
