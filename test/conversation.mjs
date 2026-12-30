import assert from 'node:assert/strict';
import { NpcSystem } from '../src/npc/index.js';
import { Walker } from '../src/npc/walker.js';
import { Routine } from '../src/npc/routine.js';
import { BusRides } from '../src/npc/bus.js';
import { talk, workplaceReply } from '../src/npc/dialogue.js';
import { init as trade } from '../src/npc/trade.js';

const events = [];
const ctx = {
  time: { hour: 10, worldSeconds: 36000 }, bus: { emit: (k,e) => events.push([k,e.why]), on() {} },
  layout: { XS: [0,1,2,3], ZS:[0,1,2], ROAD_W: 6, SIDEWALK_W: 2, place: () => ({ name: 'Hill Bakery' }) },
  ui: {
    openDialogue(opts) { this.dialogueNpc = opts.npc; this.finish = opts.onClose; },
    closeDialogue() { this.dialogueNpc = null; this.finish(); }
  }
};
const n = { id: 'test', name: 'Test', position: {x:0,y:0,z:0}, look: {}, nav: {}, walkSpeed: 1.3,
  metPlayer: 0, relationshipWithPlayer: 0, yaw: 0, pocket:[{id:'sausage_roll'}] };
const sys = Object.assign(Object.create(NpcSystem.prototype), {
  ctx, rnd: () => .5, list: [n], say() {}, social: { endChat() {}, remember() {} },
  walker: new Walker(ctx), hazard: { closed: () => true }
});
sys.routine = new Routine(sys);
ctx.npcs = sys._api();
const mind = { sys, ctx, enrich() {} };
const chat = () => talk(mind,n,{greeting:'Hello'});
function held() {
  const start = {...n.position};
  sys.walker.processQueue();
  for (let i=0;i<50;i++) assert.equal(sys.walker.step(n,.1,0),false);
  assert.deepEqual(n.position,start);
  assert.equal(n.speed,0);
}

// Stop mid-route, then receive a queued replacement while waiting for a reply.
sys.walker.go(n,12,0,{direct:true});
sys.walker.step(n,.1,0);
const first = chat();
let reply;
mind.reply = () => new Promise(resolve => { reply = resolve; });
const pending = first.onPlayerSay('Come with me');
held();
sys.walker.go(n,14,0);
sys.resyncAll();
held();
first.close();
sys.walker.step(n,.1,0);
assert.ok(n.speed > 0);
assert.equal(n.nav.dest.x,14);
const next = chat();
reply({say:'Yes', action:'follow_player', rel:4});
await pending;
first.close();
assert.equal(n.talkingToPlayer,true);
assert.equal(n.relationshipWithPlayer,0);
assert.ok(!n.override);

// A goTo requested during dialogue supersedes the earlier route on close.
const cancelled = sys.goTo(n,4,0,{direct:true});
const arrived = sys.goTo(n,6,0,{direct:true});
assert.equal(await cancelled,false);
held();
next.close();
const again = chat();
held();
again.close();
for (let i=0;i<80;i++) if (sys.walker.step(n,.1,0)) { sys._arrived(n); break; }
assert.equal(await arrived,true);
assert.ok(Math.abs(n.position.x-6)<.31);

// A delayed bus callback cannot hide the speaker. Evacuation must close first.
sys.setOverride(n,null);
const stop = { id:'stop' };
ctx.layout.BUS_STOPS=[stop];
const bus = new BusRides(sys);
sys.routine.queues.set(stop.id,[n]);
n.queueStop=stop;
n.goal={kind:'bus'};
let board;
sys.later = (_,fn) => { board=fn; };
bus.onArrived({stopId:stop.id,bus:{dwellT:3}});
chat();
board();
assert.ok(!n.onBus && !n.hidden);
sys.setOverride(n,{type:'goTo',x:12,z:0,hazard:true,direct:true});
assert.equal(ctx.ui.dialogueNpc,null);
assert.deepEqual(events.at(-1),['npc:dialogueEnd','interrupted']);
assert.equal(chat(),false);
sys.walker.step(n,.1,0);
assert.ok(n.speed>0);

// Cross a timetable boundary during a chat and leave for the new block on close.
sys.setOverride(n,null);
const previous = {kind:'leisure',place:'park',s:0,e:11};
const shift = {kind:'work',place:'bakery',s:11,e:24};
n.plan=[previous,shift];
n.goalBlock=previous;
n.goal={kind:'place',place:'park',block:previous};
sys.walker.go(n,24,0,{direct:true});
const shiftChat=chat();
ctx.time.hour=12;
sys.resyncAll();
held();
assert.equal(n.goalBlock,previous);
shiftChat.close();
assert.equal(n.goalBlock,shift);
assert.equal(n.goal.place,'bakery');

ctx.trade = trade(ctx);
n.workFire={place:'bakery',at:100,outAt:null};
assert.match(workplaceReply(sys,n,'Was there a fire here?').say,/keep back/);
assert.equal(workplaceReply(sys,n,'Call the fire brigade'),null);
n.workFire.outAt=120;
assert.match(workplaceReply(sys,n,'Was there a fire here?').say,/out now.*closed/);
const offer={say:'Sure',action:'sell_item:sausage_roll',ai:true};
ctx.trade.resolve(n,'Can I buy a sausage roll?',offer);
assert.match(offer.say,/closed/);
assert.equal(ctx.trade.answer(n,'Yes please'),undefined);
sys.hazard.closed=()=>false;
assert.equal(workplaceReply(sys,n,'Can I buy a sausage roll?'),null);
assert.equal(n.pocket.length,1);
console.log('Conversation routes, stale replies, bus, evacuation and workplace fire passed');
