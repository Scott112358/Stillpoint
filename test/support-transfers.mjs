import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Ledger } from '../src/econ/ledger.js';
import { createInventory } from '../src/player/needs.js';
import { init as trade } from '../src/npc/trade.js';
import { give, enjoyGift } from '../src/npc/handover.js';
import { commerceContext } from '../src/npc/service.js';
import { Support } from '../src/town/support.js';
import { exchange } from '../src/town/agency-commerce.js';
import { Commitments } from '../src/town/commitments.js';
import { snack } from '../src/town/favours.js';

function village(){
  const list=['Alex','Bill','Chris','Dee'].map(id=>({id,name:id,role:'townsfolk',age:29,
    position:{x:0,z:0},inside:false,animMode:'sit',settled:true,pocket:[],rel:new Map(),life:{today:{}},
    needs:{hunger:.8,energy:.7},relationshipWithPlayer:10}));
  const meals=[];
  const ctx={time:{worldSeconds:36000,day:1,hour:10},bus:new EventEmitter(),
    town:{agency:{record:(...args)=>meals.push(args)}},world:{isIndoors:()=>null},
    npcs:{list,get:id=>list.find(n=>n.id===id)},player:{position:{x:0,z:0}}};
  const [a,b,c,d]=list;
  ctx.player.inventory=createInventory(ctx,ctx.player);
  const ledger=new Ledger(ctx);
  for(const n of list)ledger.open(n.id,'npc',n.id,20);
  ledger.seal(list.length);
  ctx.econ={shops:{shop:{}},price:()=>1,account:id=>({balance:ledger.balance(id)}),pay:ledger.pay.bind(ledger)};
  const S=ctx.town.support=new Support(ctx);
  const C=ctx.commitments=new Commitments(ctx);
  ctx.trade=trade(ctx);
  const promise=(n,p)=>C.agree(n,{kind:'give',requester:p.id,items:[{id:'apple',qty:1}]}).record;
  function reload(){
    const save=JSON.parse(JSON.stringify([ctx.trade.serialize(),C.serialize(),S.serialize()]));
    ctx.trade.load(save[0]);C.load(save[1]);S.load(save[2]);
  }
  return {a,b,c,d,ctx,S,C,promise,ledger,meals,reload};
}

test('gifts and resales move one portion without attaching the former owner’s receipts or breaching a promise',()=>{
  for(const source of ['player','delivery'])for(const kind of ['give','sell']){
    const {a,b,c,d,ctx,S,C,promise,ledger,meals,reload}=village();
    if(source==='player'){
      ctx.player.inventory.add('apple');
      assert.ok(give(ctx,a,'apple').ok);
      assert.equal(ctx.player.inventory.count('apple'),0);
      assert.match(commerceContext(ctx,a),/from player/);
    }else{
      c.pocket.push({id:'apple',qty:1,owner:c.id});
      assert.ok(C.deliver(c,promise(c,a).id).ok);
      assert.equal(c.pocket.length,0);assert.equal(a.pocket[0].receivedFrom,c.id);
    }
    const receipt=structuredClone(a.receipts),prior=structuredClone(S.list(a)[0]);
    const r=promise(a,d);
    reload();
    const transfer=()=>exchange(S.U,a,b,{kind,item:'apple',amount:1,min:1});
    assert.equal(transfer().status,'failed');
    assert.equal(a.pocket[0].commitment,r.id);assert.equal(b.pocket.length,0);
    assert.equal(ledger.balance(b.id),20);
    assert.ok(C.cancel(a,r.id).ok);
    assert.equal(transfer().status,'done');assert.equal(transfer().status,'failed');
    reload();
    assert.equal(a.pocket.length,0);assert.equal(b.pocket.length,1);
    assert.equal(b.pocket[0].owner,b.id);assert.equal(b.pocket[0].qty,1);
    for(const key of ['fromPlayer','receivedAt','receivedFrom','delivery','commitment'])
      assert.ok(!Object.hasOwn(b.pocket[0],key),key);
    assert.deepEqual(a.receipts,receipt);
    assert.equal(S.list(a).find(x=>x.id===prior.id)?.text,prior.text);
    assert.deepEqual(S.list(b).map(x=>x.from),kind==='give'?[a.id]:[]);
    assert.equal(S.list(d).length,0);
    assert.equal(commerceContext(ctx,b),'');
    ctx.time.worldSeconds+=600;
    enjoyGift(ctx,b);assert.equal(b.pocket.length,1);assert.equal(b.receipts,undefined);
    snack(ctx,b,{});assert.equal(b.pocket.length,0);
    assert.equal(meals.length,1);assert.equal(meals[0][2].person,undefined);
    assert.doesNotMatch(meals[0][1],/player|Chris/i);
    assert.equal(ledger.balance(a.id),kind==='sell'?21:20);
    assert.equal(ledger.balance(b.id),kind==='sell'?19:20);
    assert.equal(ledger.audit().drift,0);
  }
});

test('a new direct promise replaces old delivery details with the actual sender',()=>{
  const {a,b,c,ctx,C,promise,reload}=village();
  c.pocket.push({id:'apple',qty:1,owner:c.id});
  const original=promise(c,a);
  assert.ok(C.deliver(c,original.id).ok);
  ctx.time.worldSeconds+=300;
  const next=promise(a,b);reload();
  assert.ok(C.deliver(a,next.id).ok);
  assert.equal(b.pocket[0].receivedFrom,a.id);assert.equal(b.pocket[0].delivery,next.id);
  assert.equal(b.pocket[0].receivedAt,ctx.time.worldSeconds);
  assert.equal(C.history(a).find(x=>x.id===original.id).status,'done');
  assert.equal(C.history(b).some(x=>x.id===original.id),false);
});
