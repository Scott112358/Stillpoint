import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as layout from '../src/core/layout.js';
import { Mind } from '../src/npc/mind.js';
import { SceneRunner } from '../src/story/scenes.js';
import { Commitments } from '../src/town/commitments.js';
import { remoteReply } from '../src/npc/promises-talk.js';
import { favourInput, resolveFavour, reportFavour, checkPromise } from '../src/npc/favours.js';

const milk='Could you pick up some milk on your way home?';
function village(){
  const n={id:'alan',name:'Alan',age:46,position:{x:1,z:2},plan:[],look:{top:'#eeeeee'},
    persona:{traits:[]},nav:{},metPlayer:1,relationshipWithPlayer:32,pocket:[],
    setOverride(task){n.override=task;}};
  const wallet={balance:26},bag={},calls=[],answers=[];
  const ctx={layout,world:{},time:{worldSeconds:43980,hour:12.22,day:0,clockString:()=>'12:13'},
    npcs:{get:id=>id===n.id?n:null},econ:{shops:{cornershop:{items:[['milk'],['bread'],['eggs'],['water']]}},
      price:()=>1.25,isOpen:()=>true,stock:()=>4,account:()=>wallet},
    player:{position:{x:2,z:2},inventory:{add(id,qty){bag[id]=(bag[id]||0)+qty;return true;}}},
    awareness:{snapshot:()=>({carrying:[{id:'bread',qty:2,reserved:1}],cash:wallet.balance,place:'The Pier',
      next:{act:'work',place:'Rise'},nearby:[{name:'Hut',actions:['Buy']}]}),describe:()=>'Beside the pier'},
    bus:new EventEmitter(),brain:{online:false,async ask(opts){calls.push(opts);return {json:answers.shift()};}},
    ui:{openDialogue(opts){this.opts=opts;this.dialogueNpc=opts.npc;},closeDialogue(){this.opts.onClose();}}};
  const sys={ctx,list:[n],rnd:()=>.5,say(){},social:{remember(){},endChat(){}},
    setOverride:(_,task)=>n.setOverride(task),resumeConversationRoute(){}};
  const mind=new Mind(sys);
  mind.enrich=()=>{};mind.worldState=()=>'';mind.ask=(_,opts)=>ctx.brain.ask(opts);
  const C=ctx.commitments=new Commitments(ctx);
  const input=text=>favourInput(ctx,n,text);
  const ask=async text=>{const parsed=input(text);assert.ok(parsed,text);return (await resolveFavour(ctx,n,text,parsed,()=>true)).say;};
  return {n,ctx,C,wallet,bag,input,ask,mind,calls,answers};
}

test('everyday requests preserve all quantities, timing, venue and item identity',()=>{
  const {input}=village();
  for(const words of [milk,'Could you grab me a pint of milk?', 'Grab some milk please',
    'Would you mind picking up a carton of milk after work?', 'Could you get some milk?']){
    assert.deepEqual(input(words)?.spec.items,[{id:'milk',qty:1}],words);
  }
  assert.equal(input(milk).spec.when,'home');
  assert.equal(input('Get me some milk from the supermarket please').spec.place,'supermarket');
  assert.deepEqual(input('Grab two loaves of bread and a bottle of milk on your way home').spec.items
    .sort((a,b)=>a.id.localeCompare(b.id)),[{id:'bread',qty:2},{id:'milk',qty:1}]);
  assert.equal(input('Can you pick up milk and some eggs?').spec.items.length,2);
  assert.equal(input('Could you save a bottle of water for me?').spec.kind,'give');
});

test('a negative, earlier conversation, incomplete basket or hypothetical never spends or reserves anything',()=>{
  const {n,input}=village();
  for(const words of ["Don't get me milk please.",'Could you not pick up milk?', 'I asked you to buy some milk',
    'Would you grab a pint of milk for me if you had the time?', 'What if I asked you to buy milk?',
    'Can you pick up some milk and sardines?', 'Can you pick up sardines and milk?', 'Can you pick up milk or bread?',
    'Would you get me half a pint of milk?', 'Can you buy 1.5 milks?', 'Please pick up zero milk.',
    'Please buy some milk tomorrow','Can you get milk for me? I will pay you back.',
    'Could you pick me up from the station?', "Let's get tea inside.",'What did you actually buy earlier?'])
    assert.notEqual(input(words)?.op,'request',words);
  n.inside=true;n.spot={kind:'counter'};
  assert.equal(input('Could you grab me two teas?'),undefined);
});

test('a real chat creates one errand, remembers it on reload and supports deliberate change and cancellation',async()=>{
  const {n,ctx,C,mind}=village();
  const talk=mind.talk(n);
  const ask=async words=>(await talk.onPlayerSay(words)).text;
  assert.match(await ask(milk),/way home.*pay.*gift/i);
  const r=C.active(n);
  assert.match(await ask(milk),/agreed/i);
  C.load(C.serialize());
  assert.equal(C.active(n).id,r.id);
  assert.match(await ask('How is the milk coming along?'),/not|haven't/);
  assert.match(await ask('Make it two please'),/2 × milk/);
  assert.match(await ask('And a loaf of bread too'),/bread/);
  assert.match(await ask('Actually, bread instead'),/bread/);
  assert.equal(C.active(n).items.length,1);
  assert.equal(C.active(n).items[0].id,'bread');
  assert.match(await ask('Can you swap the bread for milk?'),/milk/);
  assert.equal(C.active(n).items.length,1);
  assert.match(await ask('Bread instead of milk please.'),/bread/);
  assert.match(await ask("Don't forget the bread"),/agreed/);
  assert.match(await ask('Are you going to cancel the errand?'),/agreed/);
  assert.match(await ask('Did you cancel the bread?'),/agreed/);
  assert.match(await ask('Cancel the errand.'),/called that off/);
  assert.equal(C.active(n),null);
  assert.match(await ask('What happened to that bread?'),/called that off/);
  assert.ok(n.conversation.turns.at(-1).reply.includes('called that off'));
  talk.close();
});

test('voluntary gift caps, personal funds, trust, and a model refusal are honoured',async()=>{
  const {ctx,n,C,ask,wallet,calls,answers}=village();
  wallet.balance=.12;
  assert.match(await ask(milk),/afford/);
  wallet.balance=4;
  assert.match(await ask(milk),/my own shopping/);
  wallet.balance=80;
  n.relationshipWithPlayer=-2;
  assert.match(await ask(milk),/comfortable/);
  n.relationshipWithPlayer=40;
  assert.match(await ask('Please get me seven milks'),/bit much/);
  ctx.brain.online=true;
  answers.push({choice:'decline',items:[{id:'tea'}]});
  assert.match(await ask(milk),/rather not/);
  assert.match(calls[0].system,/Beside the pier/);
  assert.equal(C.active(n),null);
  assert.equal(C.history(n)[0].status,'declined');
  ctx.brain.online=false;
  assert.match(await ask('Could you pick me up some milk?'),/still rather not/);
  assert.equal(C.active(n),null);
  assert.equal(wallet.balance,80);
});

test('remote requests reserve only owned goods, then delivery on greeting is final and cannot be repeated',async()=>{
  const {ctx,mind,n,C,bag}=village();
  const text=content=>remoteReply(mind,n,[{role:'user',content}]);
  const words='Could you save a bottle of water for me?';
  assert.match((await text(words)).say,/spare/);
  n.pocket.push({id:'water'});
  assert.match((await text(words)).say,/set aside/);
  assert.equal(n.pocket[0].commitment,C.active(n).id);
  assert.match((await text('Pass it to me please')).say,/when we meet/);
  assert.equal(bag.water,undefined);
  const chat=mind.talk(n);
  assert.match(ctx.ui.opts.greeting,/gave you/);
  assert.equal(n.pocket.length,0);
  assert.equal(bag.water,1);
  assert.match((await chat.onPlayerSay('Did you get it?')).text,/gave you/);
  assert.match((await chat.onPlayerSay(words)).text,/already helped/);
  assert.equal(bag.water,1);
  chat.close();
});

test('Nell does not leave mid-visit and stale model choices cannot change her plans',async()=>{
  const {n,ctx,C,answers}=village();
  n.id='nell';n.role='story';n.plan=null;n.override={type:'follow',target:'player'};
  ctx.brain.online=true;
  const scenes=new SceneRunner({ctx,flags:{},bus:ctx.bus,uiReal:true,log(){}});
  const open=()=>scenes.open({id:'nell_cafe',actor:{handle:n},script:{opening:'Hello!',beats:[]},minExchanges:4});
  open();
  answers.push({choice:'accept'},{choice:'accept',tone:'warm',item:'bread',qty:20});
  const stale=scenes.say(milk);scenes.close();await stale;
  assert.equal(C.active(n),null);
  open();
  assert.match((await scenes.say(milk)).text,/goodbye/);
  assert.equal(C.active(n).items[0].id,'milk');
  assert.equal(C.active(n).items[0].qty,1);
  assert.equal(n.override.type,'follow');
  assert.match((await scenes.say('Any news about my errand?')).text,/goodbye/);
  assert.match((await scenes.say('Cancel the errand.')).text,/called that off/);
  assert.equal(n.override.type,'follow');
  scenes.close();
});

test('answers use actual location, carried reserves, checkout evidence and reasons',async()=>{
  const {n,ctx,C,ask}=village();
  assert.match(await ask('What are you carrying?'),/2 × loaf of bread.*1 set aside/i);
  assert.match(await ask('What can we do here?'),/Pier.*Hut.*Buy/i);
  assert.match(await ask('What are your plans for today?'),/work at Rise/i);
  assert.match(await ask('How much money do you have?'),/£26.00/);
  const fake={say:"I'll grab the milk for you.",plan:{do:'go_home'}};
  assert.match(checkPromise(ctx,n,'Milk?',fake),/haven't agreed/);
  assert.equal(fake.plan,null);
  await ask('Can you get me milk and bread?');
  const r=C.active(n);
  C.change(r,'blocked','The shop is closed.');
  r.items.find(i=>i.id==='milk').collected=1;r.spent=1.25;
  assert.match(await ask('Any news?'),/closed.*still need loaf of bread.*£1.25/);
  assert.match(await ask('Who paid for the milk?'),/£1.25 of my own money/);
  assert.match(await ask('How much did you spend?'),/£1.25/);
  C.cancel(n,r.id);
  assert.match(reportFavour(ctx,r),/kept what I bought/);
});

test('only confirmed errands enter recall, including a blocked route and a later paid gift',async()=>{
  const {ctx,n,C,ask}=village();
  await ask(milk);
  const fake={say:"I'll swing by Tidemark, where should I drop it?",remember:'Deliver to the house',plan:{do:'go_home'}};
  assert.match(checkPromise(ctx,n,'What will you do about the milk then?',fake),/haven't picked/);
  assert.equal(fake.remember,null);assert.equal(fake.plan,null);
  const r=C.active(n);
  C.change(r,'blocked','Nobody is serving.');
  assert.match(await ask('Did you get it?'),/Nobody is serving/);
  ctx.econ.shops.cornershop.title='Corner Shop';
  ctx.econ.buy=()=>({ok:true,price:1.25});
  r.retry=0;
  n.inside=true;n.at='cornershop';
  C.tick();C.tick();
  assert.equal(r.status,'collected');
  ctx.world.playerIndoors='cornershop';
  C.tick();
  assert.equal(r.status,'done');
  C.load(C.serialize());
  ctx.time.worldSeconds+=7200;
  for(const words of ['Did you get it?','What do I owe you for the milk?', 'Was it me who gave you the milk?'])
    assert.match(await ask(words),/gave you.*£1\.25.*Corner Shop.*don’t owe/,words);
});

test('asking at the wrong shop cannot buy milk, and a willing resident can then try elsewhere once',async()=>{
  const {ctx,n,C,ask,answers,calls,wallet,bag}=village();
  ctx.econ.shops.bakery={items:[['bread']],title:'Rise Bakery'};
  ctx.econ.shops.cornershop.title='Corner Shop';
  ctx.brain.online=true;
  answers.push({choice:'accept'});
  let sales=0;
  ctx.econ.buy=(buyer,shop,item,qty)=>{
    assert.deepEqual([buyer,shop,item,qty],[n.id,'cornershop','milk',1]);
    sales++;
    return {ok:true,price:1.25};
  };
  assert.match(await ask('Could you pick up milk for me from Rise Bakery?'),/Rise Bakery doesn’t sell milk.*Corner Shop/);
  assert.equal(calls.length,0);
  assert.equal(C.active(n),null);assert.equal(sales,0);assert.equal(bag.milk,undefined);
  assert.equal(wallet.balance,26);
  assert.match(await ask('Could you pick up milk from the corner shop for me?'),/gift/);
  assert.equal(calls.length,1);
  n.at=ctx.world.playerIndoors='cornershop';n.inside=true;
  C.tick();C.tick();C.load(C.serialize());C.tick();
  assert.equal(sales,1);assert.equal(bag.milk,1);
  assert.match(await ask('Did you get it?'),/gave you.*£1\.25.*Corner Shop/);
  assert.equal(C.history(n).filter(x=>x.status==='done').length,1);
});
