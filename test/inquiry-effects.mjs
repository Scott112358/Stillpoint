import test from 'node:test';
import assert from 'node:assert/strict';
import { Knowledge } from '../src/minds/knowledge.js';
import { MindFile } from '../src/minds/store.js';
import { inspected, shelfBias, followUp } from '../src/minds/inquiry-effects.js';
import { curious, inquiryContext } from '../src/npc/inquiry-talk.js';
import { interview, spoken, stillCurrent, streetReport } from '../src/npc/interview.js';
import { Ledger } from '../src/econ/ledger.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { Businesses } from '../src/econ/business.js';
import { Food } from '../src/lives/food.js';
import { inquiryView } from '../src/ui/inquiry-view.js';

function village(){
  const list=['Hannah','Mark','Ollie'].map((id,i)=>({
    id,name:id,first:id,age:29,jobKey:i?'office':'banker',traits:[],rel:new Map(),persona:{},
    relationshipWithPlayer:18,life:{today:{}},home:id+'s house',plan:[]
  }));
  const [n,wealthy,teller]=list;
  const r={log:[]};
  const agency={of:id=>id===n.id?r:undefined,record:(id,text,row)=>r.log.unshift({id,text,...row})};
  const ctx={town:{agency},time:{worldSeconds:43200,hour:12,day:1,clockString:()=>'12:00'},
    npcs:{list,get:id=>list.find(a=>a.id===id)},player:{stats:{money:10},addMoney(x){this.stats.money+=x;}}};
  const files=new Map(list.map(p=>[p.id,new MindFile(p.id,p.name)]));
  const k=new Knowledge({file:id=>files.get(id),npc:ctx.npcs.get,closeness:()=>0,
    relCount:()=>0,now:()=>({t:ctx.time.worldSeconds,day:1})}).api;
  ctx.minds={knowledge:k};
  const check=(extra={})=>{
    const a=k.record(n.id,{event:'check/bakery/bread/43200',kind:'inspection',topic:'shop',mode:'seen',
      investigated:true,everyday:true,place:'bakery',item:'bread',version:'available',available:true,
      price:1.20,previousPrice:1.65,text:'At Rise Bakery, bread was marked £1.20 and in stock.',...extra});
    const j=r.inquiry={event:'claim',started:43100,trigger:teller.id,reason:'It could change my plans.',
      question:'unverified marker',status:'resolved',finished:43200,result:{state:'observed',...a}};
    return {a,j};
  };
  return {list,n,teller,wealthy,r,ctx,k,check};
}

test('only a recent personal inspection can change a matching shopping errand',()=>{
  const {n,r,ctx,check}=village();
  let offset=0;
  const shops=new Map(['bakery','cornershop'].map(id=>[id,{id,def:{errand:true},
    items:new Map([['bread',{id:'bread',stock:5,cap:10,mult:1,price:1.20}]])}]));
  const chooser=new Shoppers({ctx,clock:ctx.time,households:{of:()=>({soldOut:{}})},
    supply:{shops,isOpen:()=>true},distTo:(_,id)=>Math.max(0,id==='bakery'?offset:-offset)});
  n.traits=['careful'];
  const best=(trace={})=>chooser.bestShop(n,['food'],{trace});
  for(offset=-180;offset<=180&&best()==='bakery';offset++){}
  assert.equal(best(),'cornershop');
  const {a}=check(),trace={};
  assert.equal(best(trace),'bakery');
  assert.deepEqual(trace,{event:a.event,previous:'cornershop'});
  assert.equal(r.log.length,0,'searching is not a commitment');
  const item=shops.get('bakery').items.get('bread');
  item.price=2;
  assert.equal(best(),'cornershop','the shop has changed its price');
  item.price=1.2;
  assert.equal(shelfBias(n,a,shops.get('bakery'),()=>false),0);
  assert.ok(shelfBias(n,a,shops.get('bakery'),()=>true)>
    shelfBias({traits:[]},a,shops.get('bakery'),()=>true));
  const food=new Food({ctx,day:()=>1,now:()=>ctx.time.worldSeconds,blockNow:()=>null,log(){},
    econ:()=>({errandFor:()=>({placeId:best(trace),list:[{cat:'food'}],trace})}),placeName:id=>id,
    replan:(p,s,e,kind,place,obj)=>p.plan.push({s,e,kind,place,...obj})});
  assert.equal(food.needShop(n,true,12,true),true);
  assert.equal(n.plan[0].place,'bakery');
  assert.equal(r.log[0].link,a.event);
  assert.match(r.log[0].text,/bakery over cornershop/);
  ctx.time.hold=true;assert.equal(best(),'cornershop');
  ctx.time.hold=false;ctx.time.worldSeconds+=43200;
  assert.equal(best(),'cornershop');
});

test('unsupported, contradicted, private and second-hand claims cannot steer backers or shoppers',()=>{
  for(const extra of [{mode:'heard',source:'Ollie'},{private:true},{partial:true},{confidence:.41}]){
    const {n,ctx,check}=village();
    check(extra);
    assert.deepEqual(inspected(ctx,n),[]);
  }
  const {n,k,ctx,check}=village(),{a}=check();
  k.record(n.id,{...a,version:'soldout',text:'Someone said it was sold out.',mode:'heard',source:'Ollie'});
  assert.deepEqual(inspected(ctx,n),[]);
  assert.equal(followUp(ctx,n,{id:'Ollie'}),undefined);
});

test('a relevant visit can influence an eligible banker’s investment and preserves both sides of £600',()=>{
  const {list,n,wealthy,r,ctx,check}=village();
  const ledger=new Ledger(ctx),arrears=new Set();
  ledger.open(n.id,'npc',n.name,2000);ledger.open(wealthy.id,'npc',wealthy.name,2500);
  ledger.open('bakery','business','Rise',100);ledger.seal(149);
  const outside=ledger.balance('outside');
  const firms=new Businesses({ledger,ctx,npcList:()=>list,clock:ctx.time,orgName:()=> 'Rise Bakery',
    households:{of:id=>({arrears:arrears.has(id)})},emit(){}});
  assert.equal(firms.backer('bakery',600,{}),wealthy);
  const {a}=check();
  assert.equal(firms.backer('bakery',600,{}),n);
  assert.equal(firms.backer('cafe',600,{}),wealthy);
  assert.equal(firms.backer('bakery',600),wealthy,'no change to a takeover');
  arrears.add(n.id);assert.equal(firms.backer('bakery',600,{}),wealthy);arrears.clear();
  n.traits=['frugal'];assert.equal(firms.backer('bakery',600,{}),wealthy);n.traits=[];
  n.jobKey='office';assert.equal(firms.backer('bakery',600,{}),wealthy);
  ctx.econ={ventures:{localFirms:()=>[{owner:n.id,kind:'investor'}]}};
  assert.equal(firms.backer('bakery',600,{}),n);
  delete ctx.econ;
  n.jobKey='banker';
  firms.invest('bakery',firms.firms.bakery);firms.invest('bakery',firms.firms.bakery);
  assert.equal(firms.firms.bakery.investor,n.id);
  assert.equal(ledger.balance(n.id),1400);assert.equal(ledger.balance('bakery'),700);
  assert.equal(ledger.balance('outside'),outside);assert.equal(ledger.balance(wealthy.id),2500);
  assert.equal(ledger.audit().drift,0);assert.equal(ledger.audit().grand,1192000);
  assert.equal(r.log.length,1);assert.equal(r.log[0].link,a.event);
});

test('a reporter and a resident following up with a source prioritise a checked observation during actual conversation',()=>{
  const {ctx,n,teller,wealthy,check,k}=village(),{a}=check();
  k.record(n.id,{event:'other',kind:'event',mode:'seen',version:'news',text:'A kite flew over.'});
  const casual=streetReport(ctx,n,wealthy,false);
  assert.match(casual[1],/kite/);
  const news=streetReport(ctx,n,teller,false);
  assert.match(news[1],/marked £1.20/);
  n.jobKey='newsagent';
  assert.match(streetReport(ctx,n,wealthy,false)[1],/marked £1.20/);
  n.jobKey='office';
  ctx.econ={ventures:{localFirms:()=>[{owner:n.id,kind:'paper'}]}};
  const send=streetReport(ctx,n,wealthy,false);
  assert.match(send[1],/marked £1.20/);
  assert.equal(k.list(wealthy.id).length,0);
  spoken(ctx,send[2].report);
  assert.equal(k.list(wealthy.id)[0].event,a.event);
  assert.equal(k.list(wealthy.id)[0].mode,'heard');
  assert.equal(k.list(teller.id).length,0);
  assert.equal(inspected(ctx,wealthy).length,0);
});

test('curiosity and its result are separate choices and a refusal survives follow-up only after delivery',async()=>{
  const {ctx,n,wealthy,check,k}=village(),{j}=check();
  const line='What did you find out?';
  const mood=inquiryContext(ctx,n,curious);
  assert.match(mood,/change my plans/);
  assert.doesNotMatch(mood,/Ollie|marker|bakery|£/i);
  assert.equal(inquiryContext(ctx,wealthy,curious),'');
  const outcome=await interview(ctx,n,line);
  assert.match(outcome.say,/£1.20/);
  ctx.brain={online:true,ask:async()=>({json:{choice:'decline'}})};
  const quiet=await interview(ctx,n,curious);
  assert.equal(j.keptPrivate,undefined);
  assert.ok(stillCurrent(ctx,outcome));
  spoken(ctx,quiet);
  assert.equal(j.keptPrivate,true);
  assert.equal(stillCurrent(ctx,outcome),false);
  assert.equal(inquiryContext(ctx,n,curious),'');
  assert.equal((await interview(ctx,n,line)).say,quiet.say);
  assert.equal(k.list('player').length,0);
  ctx.brain.online=false;
  const general='What have you noticed lately?';
  assert.doesNotMatch((await interview(ctx,n,general)).say,/bread|bakery|£/i);
  k.record(n.id,{event:'other',kind:'event',topic:'weather',mode:'seen',version:'clear',text:'The sky was clear.'});
  const unrelated=await interview(ctx,n,general);
  assert.match(unrelated.say,/clear/);
  assert.equal(stillCurrent(ctx,unrelated),true);
  spoken(ctx,unrelated);
  assert.deepEqual(k.list('player').map(a=>a.event),['other']);
});

test('a price account is only transferred when actually spoken and a correction prevents stale delivery',async()=>{
  const {ctx,n,check,k}=village(),{a}=check();
  const process=await interview(ctx,n,curious);
  assert.ok(process.suggestions.includes('What did you find out?'));
  spoken(ctx,process);
  assert.equal(k.list('player').length,0);
  const info=await interview(ctx,n,'What did you find out?');
  assert.ok(stillCurrent(ctx,info));spoken(ctx,info);
  assert.equal(k.list('player')[0].text,a.text);
  const queued=await interview(ctx,n,'What did you find out?','text');
  ctx.time.worldSeconds++;
  k.record(n.id,{...a,version:'soldout',corrects:a.version,text:'That was wrong.'});
  assert.equal(stillCurrent(ctx,queued),false);
  assert.deepEqual(inspected(ctx,n),[]);
  assert.doesNotMatch((await interview(ctx,n,'What did you find out?')).say,/£1.20/);
});

test('a shelf check and a later correction stay distinct in Observer, personal choices and conversation',async()=>{
  const {ctx,n,teller,list,check,k,r}=village(),{a,j}=check();
  const correction=k.record(n.id,{event:'claim',kind:'rumour',topic:'rumour',version:'correction',
    mode:'heard',source:teller.id,place:'bakery',corrects:'claim',text:'The shop is being decorated.'});
  Object.assign(j,{initial:{...j.result,t:43200,question:'What is the price of bread?'},
    result:{...correction,state:'conflict'},method:'ask',attempts:2,
    kind:'rumour',question:'What can a member of staff tell me?'});
  assert.equal(inspected(ctx,n)[0].event,a.event);
  const out=await interview(ctx,n,'What did you find out?');
  assert.match(out.say,/Ollie told me/);
  assert.match(out.say,/decorated/);
  assert.doesNotMatch(out.say,/bread|£1.20/);
  const evidence=structuredClone(r);
  class TextTree {
    constructor(){this.dataset={};this.children=[];}
    append(el){this.children.push(el);}
    read(){return [this.textContent,...this.children.map(el=>el.read())].join(' ');}
  }
  const doc=globalThis.document;
  try{
    globalThis.document={createElement:()=>new TextTree(),createDocumentFragment:()=>new TextTree()};
    const page=inquiryView(ctx,n,list).read();
    assert.match(page,/2 attempts/);
    assert.match(page,/price of bread.*Seen first-hand.*£1.20.*Correction.*Ollie.*decorated/);
    assert.deepEqual(r,evidence);
    assert.equal(k.list('player').length,0);
  }finally{
    if(doc)globalThis.document=doc;else delete globalThis.document;
  }
});
