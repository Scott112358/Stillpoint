import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InteractRegistry } from '../src/core/interact.js';
import { seatedActions, loadedSeat } from '../src/player/seats.js';
import { Actions } from '../src/npc/actions.js';
import { PlayerPhone } from '../src/phones/player.js';
import { Arc } from '../src/story/arc.js';
import { locationPrompt } from '../src/npc/conversation.js';
import * as layout from '../src/core/layout.js';

function seated() {
  const chair = { x: -65, z: 115.75, y: 0 };
  const player = { position: chair, sitting: chair, stand() { this.sitting = null; } };
  const ctx = { layout, player, time: { paused: false, hour: 12 }, interact: new InteractRegistry(),
    world: { playerIndoors: 'cafe', isIndoors: (x,z) => z < 115 ? null : 'cafe' } };
  const calls = [];
  const actions = new Actions({ ctx, mind: { talk(n) { calls.push(n.id); } } });
  const person = (id, z) => {
    const n = { id, first: id, look: {}, position: { ...chair, z }, metPlayer: 1, animMode: 'sit',
      at: 'cafe', inside: true, settled: true, spot: { table: true } };
    actions.register(n);
    return n;
  };
  const nell = person('nell', 117.25);
  nell.override = { type: 'follow', target: 'player' };
  const arc = new Arc({ ctx, nell: { handle: nell, position: nell.position, isReal: true },
    carry: {}, quests: { isActive: id => id === 'nell_cafe' } });
  arc.openNell = key => calls.push(key);
  return { ctx, arc, nell, calls, person };
}

test('a seated companion gets their story action before generic chat or a nearer passer-by', () => {
  const { ctx, nell, person, calls, arc } = seated();
  person('jen', 116.5);
  const acts = seatedActions(ctx);
  assert.deepEqual(acts.map(a => a.key + ' ' + a.label), ['E Stand up','F Talk to Nell']);
  acts[1].run();
  assert.deepEqual(calls, ['cafe']);
  assert.ok(ctx.player.sitting);
  assert.match(locationPrompt(ctx,nell,'Hello'), /both sitting at a table/);
  arc.pendingScene = () => null;
  seatedActions(ctx)[1].run();
  assert.deepEqual(calls, ['cafe','nell']);
  acts[0].run();
  assert.equal(ctx.player.sitting, null);
});

test('seated talk cannot act across floors, through a wall, after departure or in stopped time', () => {
  const { ctx, nell, calls, person } = seated();
  const stale = seatedActions(ctx)[1];
  nell.position.z += 4;
  const jen = person('jen',116.65);
  stale.run();
  assert.deepEqual(calls, []);
  seatedActions(ctx)[1].run();
  assert.deepEqual(calls, ['jen']);
  for(const pos of [{z:114.9,y:0},{z:116,y:3}]){
    Object.assign(jen.position,pos);
    assert.equal(seatedActions(ctx).length,1);
  }
  jen.position.y=0;
  ctx.time.paused=true;
  assert.equal(seatedActions(ctx).length,1);
  ctx.time.paused=false;
  jen.hidden=true;
  assert.equal(seatedActions(ctx).length,1);
});

test('seated talk and gifts keep the displayed person through the keypress refresh',async()=>{
  const {ctx,nell,person,calls}=seated();
  const jen=person('jen',116.5);
  nell.name='Nell';jen.name='Jen';
  ctx.player.inventory={list:()=>[{id:'bread',name:'Bread',qty:1}]};
  ctx.ui={showChoice:async({title})=>{calls.push(title);return null;}};
  const shown=seatedActions(ctx);
  assert.deepEqual(shown.map(a=>a.key),['E','F','G']);
  nell.hidden=true;
  const refreshed=seatedActions(ctx);
  for(const i of [1,2]){
    // pressAction compares these identities before it runs the refreshed action.
    assert.notEqual(shown[i].deskSpeaker,refreshed[i].deskSpeaker);
    assert.equal(shown[i].deskSpeaker,nell);
    assert.equal(refreshed[i].deskSpeaker,jen);
    await shown[i].run();
  }
  assert.deepEqual(calls,[]);
  await refreshed[1].run();
  await refreshed[2].run();
  assert.deepEqual(calls,['jen','Give one item to Jen']);
});

test('reloading a visit restores only an available chair in the same room and on the same floor',()=>{
  const {ctx,nell}=seated();
  const chair={x:-65,z:115.75,y:0,kind:'chair',place:'cafe'};
  ctx.player.seats=[chair];
  ctx.npcs={list:[nell]};
  assert.equal(loadedSeat(ctx,{...chair}),chair);
  for(const saved of [null,undefined,{...chair,place:'pub'},{...chair,y:3},{...chair,x:0}]){
    assert.equal(loadedSeat(ctx,saved),undefined);
  }
  nell.spot=chair;
  assert.equal(loadedSeat(ctx,chair),undefined);
});

test('seated conversation favours the meeting over someone closer at the next table',()=>{
  const {ctx,nell,person,calls,arc}=seated();
  nell.override={type:'sit',plan:'pl1'};
  ctx.phones={plans:{openFor:()=>[{id:'pl1',state:'met'}]}};
  person('jen',116.5);
  assert.equal(seatedActions(ctx)[1].label,'Talk to Nell');
  arc.pendingScene=()=>null;
  seatedActions(ctx)[1].run();
  assert.deepEqual(calls,['nell']);
  arc.pendingScene=()=> 'cafe';
  seatedActions(ctx)[1].run();
  assert.deepEqual(calls,['nell','cafe']);
});

test('a kept appointment cannot trigger a rescue text or use up the real thank you',()=>{
  const {ctx,nell}=seated();
  const memory={kind:'promise',priority:'high',source:'self',valence:.6,text:'Met the stranger at The Stopped Clock like we said.'};
  ctx.minds={recall:()=>[memory]};
  ctx.time.day=1;
  const phone=new PlayerPhone(ctx,{list:[]},{text:(_,to,text,o)=>o.kind},()=>{});
  phone.candidates=()=>[nell];
  for(const fields of [{},{kind:'gift'},{kind:'rescue',source:'joe'},{source:'saw it',heardFrom:['joe']}]){
    Object.assign(memory,fields);
    assert.equal(phone.generate(),null);
    assert.equal(phone.sentKinds.has('thanks:nell'),false);
  }
  Object.assign(memory,{kind:'rescue',source:'saw it',text:'Saw the stranger save someone on the High Street.',heardFrom:[]});
  assert.equal(phone.generate(),'thanks');
  assert.equal(phone.generate(),null);
});
