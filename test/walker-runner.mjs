import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {Ledger} from '../src/econ/ledger.js';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {options,directory,schedule,exitCode,evidence}=require('./walkers/report.cjs');
const {tester}=require('./walkers/tester.cjs');
const {markdown}=require('./walkers/summary.cjs');

test('the draw-free camera supplies room mode, fade and floor to visibility checks',()=>{
 const {cutaway}=require('./walkers/visibility.cjs');
 const ctx={player:{position:{x:4,y:0,z:5}},world:{playerIndoors:'cafe'}};
 const cafe={b:{placeId:'cafe'}},shop={b:{placeId:'shop'}};
 const tick=()=>cutaway(ctx,[cafe,shop],.05,()=>false);
 tick();tick();
 assert.equal(cafe.mode,'open');
 assert.equal(cafe.int.floor,0);
 assert.ok(cafe.int.a>.35&&cafe.int.a<1);
 assert.equal(shop.int,null);
 ctx.player.position.y=3;
 tick();assert.equal(cafe.int.floor,1);
 ctx.world.playerIndoors=null;
 tick();assert.equal(cafe.mode,'full');assert.equal(cafe.int,null);
});

test('a ledger discrepancy remains visible and untouched after a snapshot',()=>{
 const {snapshot}=require('./walkers/tester.cjs');
 const game={player:{acts:[],position:{x:2,y:0,z:3},stats:{money:42.5}},stats:{frame:1},time:{worldSeconds:210},world:{}};
 const ledger=new Ledger(game);
 ledger.seal(83);
 game.debug={econ:{E:{ledger}}};
 const old=ledger.outside;
 game.player.stats.money+=5;
 const result=snapshot(game);
 assert.equal(result.ledger.drift,5);
 assert.equal(ledger.playerP,4250);
 assert.equal(ledger.outside,old);
 assert.equal(game.player.stats.money,47.5);
 assert.equal(ledger.playerTx.length,0);
 assert.equal(ledger.flows.size,0);
});

test('bounded schedules reproduce the same seeds and different shopping priorities',()=>{
 const args=options(['--scenario','groceries,bus','--repeat','2','--seed','45','--pixels']);
 const plans=[...schedule(args)];
 assert.deepEqual(plans,[...schedule(args)]);
 assert.deepEqual(plans.map(p=>p.seed),[45,45,46,46]);
 assert.deepEqual(plans.map(p=>p.scenario),['groceries','bus','groceries','bus']);
 assert.notEqual(plans[0].persona,plans[2].persona);
 assert.ok(plans.every(v=>v.pixels));
 assert.ok([...schedule(options(['--scenario','negative']))].every(t=>t.adversarial));
 assert.ok([...schedule(options(['--scenario','all']))].every(t=>!t.adversarial));
});

test('unsafe output and invalid flags are rejected before opening a browser',()=>{
 assert.throws(()=>directory(fileURLToPath(new URL('.',import.meta.url))),/outside/);
 for(const args of [['--seed','NaN'],['--repeat','0'],['--repeat','26'],['--scenario','unknown'],['--timeout','3601'],['--command','x']]){
   assert.throws(()=>options(args));
 }
});

test('incomplete plans and infrastructure failure cannot give a clean result',()=>{
 const result=(...states)=>exitCode(states.map(status=>({status})));
 assert.equal(result(),2);
 assert.equal(result('passed'),0);
 assert.equal(result('inconclusive','passed'),3);
 assert.equal(result('failed','inconclusive','passed'),1);
 assert.equal(result('error','failed','passed'),2);
 assert.equal(exitCode([],true),130);
});

test('last inputs are bounded and compact reports preserve observed discrepancies',()=>{
 const r={id:'001-prompt',scenario:'prompt',status:'failed',adversarial:true,start:0,elapsedMs:5500,
   seed:41,maxRate:1,events:[],outcomes:[],steps:[{label:'Ask at counter'}],keysOnly:true,
   end:{at:[1,0,2],prompts:['Buy bread']},lowMiB:2000};
 const t=tester(r);
 for(let i=0;i<180;i++)t.note('keys',i);
 assert.equal(r.events.length,120);assert.equal(r.events[0].data,60);
 assert.throws(()=>t.defer('No seats',0),{status:'inconclusive'});
 assert.throws(()=>t.check(false,'Coffee',{labels:['Buy bread']},'prompt'),e=>{
   r.issue={code:e.code,expected:e.message,actual:e.actual};
   return e.status==='failed';
 });
 const line=evidence(r,120);
 const text=markdown({mode:'simulation',results:[line],exit:1,planned:1});
 for(const term of ['Buy bread','Coffee','001-prompt.json','--keys-only','--seed 41','Ask at counter'])assert.ok(text.includes(term));
 assert.ok(!text.includes('{"labels"'));
});
