import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHomeLife } from '../src/world/homelife.js';
import { installHomeRooms } from '../src/activities/home-rooms.js';

function flat(){
  const controls={},messages=[],events=[];
  const player={position:{y:0},stats:{energy:30,mood:30},rest:async()=>false};
  const ctx={player,time:{},debug:{},interact:{register:d=>controls[d.id]=d},
    bus:{emit:name=>events.push(name)},ui:{toast:t=>messages.push(t)}};
  const house={F:{p:(x,y,z)=>[x,y,z],rot:0},sofa:{x:1,z:4,rotY:0},level:y=>y>1?1:0};
  const life=makeHomeLife(ctx,{house},{inside:true});
  ctx.world={home:{life}};
  const point={x:0,y:2.8,z:0};
  installHomeRooms({ctx,spots:{home:{bath:point,bathAt:point,showerHead:point}},
    fx:{prop(){},emit(){}},reg:d=>controls[d.id]=d});
  return {player,life,messages,events,controls};
}

test('leaving the bath early skips the full soak and clean event',async()=>{
  const {controls,player,life,events,messages}=flat();
  const bath=controls.home_bath.acts()[1].run;
  await bath();
  assert.deepEqual(player.stats,{energy:30,mood:30});
  assert.equal(life.state.busy,false);
  assert.deepEqual(events,[]);
  assert.deepEqual(messages,[]);
  player.rest=async()=>true;
  await bath();
  assert.deepEqual(player.stats,{energy:34,mood:42});
  assert.deepEqual(events,['activity:shower']);
  assert.equal(messages.length,1);
});

test('an interrupted read keeps the current book and skips the completion reward',async()=>{
  const {controls,player,life,messages}=flat();
  const read=controls.home_books.actions()[0].run;
  assert.equal(await read(),false);
  assert.equal(life.state.bookI,0);
  assert.equal(player.stats.mood,30);
  assert.equal(messages.length,0);
  player.rest=async()=>true;
  assert.equal(await read(),true);
  assert.equal(life.state.bookI,1);
  assert.equal(player.stats.mood,38);
  assert.equal(messages.length,1);
});
