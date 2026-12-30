import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { Ventures } from '../src/econ/ventures.js';
import { Ledger } from '../src/econ/ledger.js';
import { makeU } from '../src/town/util.js';
import { Streets } from '../src/town/streets.js';
import { participation } from '../src/town/street-works-use.js';
import { checkStep, runAction } from '../src/town/agency-actions.js';
import { streetPage } from '../src/ui/street-journal.js';

function fixture(){
  const residents=['A','B','C','D','E','F'].map((id,j)=>({
    id,age:22+j,home:id,at:id,inside:true,name:'Resident '+id,role:'townsfolk',rel:new Map(),needs:{stress:.4},
    life:{hobbies:[['painting','reading','gardening'][j%3]]},traits:['kind'],kin:{parents:[],grandparents:[]}
  }));
  const d={id:'west',name:'West Street',identity:'Arts',pressure:.2,solidarity:.5,quiet:.5,gatherings:1,
    homes:residents.map(n=>n.home),residents:residents.map(n=>n.id)};
  const ctx={bus:new bus.constructor(),time:{day:1,hour:12,clockString:()=>'noon'},world:{weather:'clear'},
    npcs:{list:residents,get:id=>residents.find(n=>n.id===id)}};
  const ledger=new Ledger(ctx);
  for(const n of residents)ledger.open(n.id,'npc',n.name,1000);
  ledger.seal(12);
  ctx.econ={account:id=>({balance:ledger.balance(id)}),pay:(...args)=>ledger.pay(...args)};
  const U=makeU(ctx);
  const T=ctx.town={U,society:{state:{variant:432}},districts:{forHome:h=>d.homes.includes(h)?d:null,
    plots:new Map(d.homes.map((id,index)=>[id,{x:index*42,z:0,quiet:.5}])),list:()=>[d]},
    council:{choose(n,k,q,o,f,details,apply){apply(f,'fallback');}}};
  const S=T.streets=new Streets(T);
  const tick=(day,hour)=>{Object.assign(ctx.time,{day,hour});S.tick();};
  return {ctx,S,ledger,residents,d,tick};
}

test('a model plan buys one fitting at home, never at a distance or by supplying its own price',()=>{
  const {ctx,S,residents:[n],ledger}=fixture();
  const step=checkStep(ctx,n,{kind:'street',choice:'lights',amount:0,source:'model'});
  assert.equal(step.place,'A');
  assert.equal(step.amount,undefined);
  assert.equal(checkStep(ctx,n,{...step,place:'B'}),null);
  n.at='park';
  assert.equal(runAction(ctx,n,step).status,'failed');
  n.at=n.home;
  const reserve=ledger.bal('outside');
  assert.equal(runAction(ctx,n,step,{source:'model'}).status,'done');
  assert.equal(S.items('A')[0].source,'model');
  assert.equal(ledger.bal('outside')-reserve,900);
  assert.equal(ledger.bal('A'),99100);
  assert.equal(runAction(ctx,n,step).status,'failed');
  assert.equal(ledger.audit().drift,0);
});

test('the weather, a damaged frontage and a rain garden change the outcome, paint alone is neutral',()=>{
  const {ctx,S,d,residents:[n]}=fixture();
  S.add('C','graffiti',n,0,'local',{painted:true});
  assert.equal(S.condition(d).neglect,0);
  const initial=S.condition(d).appeal;
  const crack=S.add('A','crack',null,0,'world');
  assert.ok(S.condition(d).appeal<initial);
  S.weather.hour(1,8);
  assert.ok(n.needs.stress>.4);
  S.remove(crack);
  const flowers=S.add('B','flowers',n,3,'local');
  const chalk=S.add('C','chalk',n,1,'local');
  ctx.world.weather='storm';
  S.weather.hour(1,13);
  const save=S.serialize();
  ctx.time.day=2;S.weather.dawn(2);
  const exposed=flowers.condition;
  assert.ok(chalk.condition<40);
  S.load(save);
  S.add('A','rain',n,4,'local');
  S.weather.dawn(2);
  assert.ok(S.get(flowers.id).condition>exposed);
  assert.equal(S.get(crack.id),undefined);
  assert.equal(S.change(crack,{condition:100}),false);
});

test('clean-up carts remove nearby litter only within spare capacity, leaving paintings intact',()=>{
  const {S,residents:[a,b]}=fixture();
  S.U.placePos=()=>({x:0,z:0});
  const near=S.add('A','litter',null,2,'world');
  const far=S.add('B','litter',null,1,'world');
  const art=S.add('A','graffiti',a,2,'local');
  assert.equal(S.weather.clearNear('pier',b,'local',0),0);
  assert.equal(S.weather.clearNear('pier',b,'local',3),1);
  assert.equal(S.get(near.id),undefined);
  assert.equal(S.get(art.id),art);
  assert.equal(S.get(far.id),far);
});

test('co-present relatives can pass on a formative experience, absent children cannot',()=>{
  const {S,d,ctx,residents:[adult,child]}=fixture(),events=[];
  ctx.bus.on('street:lesson',e=>events.push(e));
  const a=S.add('A','mural',adult,1,'local',{keeper:adult.id,keeperName:adult.name});
  child.age=10;child.kin.parents=[adult.id];child.home='A';
  for(let day=2;day<9;day++)participation(S,d,day,17);
  assert.equal(events.length,0);
  child.at='A';
  for(let day=10;day<32;day++)participation(S,d,day,17);
  assert.ok(events.length>0);
  assert.equal(events[0].who,adult.id);
  assert.equal(events[0].child,child.id);
  assert.equal(events[0].interest,'art');
  assert.ok(a.uses>=events.length);
});

test('new households inherit the street, with bounded history and no ledger drift over sixty 28-day years',()=>{
  const {S,ctx,residents,d,ledger,tick}=fixture();
  let high=0,publicCount=0,carried=0;
  for(let day=1;day<=1680;day++){
    if(day===560||day===1120){
      const old=residents.slice();
      for(const person of old){
        const heir={...person,age:19,name:'Heir '+day+' '+person.id,id:person.id+'x',
          kin:{parents:[person.id],grandparents:person.kin.parents},rel:new Map(),life:{hobbies:['painting']}};
        ledger.open(heir.id,'npc',heir.name);
        ledger.pay(person.id,heir.id,ledger.balance(person.id),'inheritance');
        residents[residents.indexOf(person)]=heir;
      }
      d.residents=residents.map(n=>n.id);
      carried+=S.all(d).filter(i=>i.group==='public'&&!ctx.npcs.get(i.by)).length;
    }
    ctx.world.weather=day%17===0?'storm':day%5===0?'rain':'clear';
    for(let h=8;h<=21;h++)tick(day,h);
    if(day%50===0)S.load(JSON.parse(JSON.stringify(S.serialize())));
    assert.equal(ledger.audit().drift,0);
    const count=S.s.items.length;
    high=Math.max(high,count);
    publicCount=Math.max(publicCount,S.condition(d).works);
    assert.equal(S.index.size,count);
    assert.ok(count<=36);
    assert.ok(S.s.decisions.length<=48&&S.s.orders.length<=48);
    assert.ok((S.s.history.west?.length||0)<=32);
    assert.ok(S.s.items.every(i=>i.condition>=0&&i.condition<=100));
  }
  assert.ok(high>5&&publicCount>=1&&carried>0);
  console.log('60 years of street decisions, peak fixtures',high,'peak shared works',publicCount,'carried through succession',carried);
});

test('street journal escapes resident names and instructions stay out of public records',()=>{
  const {S,residents:[n],d}=fixture();
  n.name='<script>test</script>';
  const i=S.add('A','ivy',n,3,'local');
  S.choose(n,'streetDecor','INTERNAL',{pass:'leave it'},'pass',{},()=>{});
  S.record('A',n,'local',n.name+' planted ivy.',i);
  for(const tab of ['places','history','choices']){
    const page=streetPage(S,d,tab);
    assert.ok(page.includes('&lt;script&gt;'));
    assert.doesNotMatch(page,/<script>|INTERNAL/);
  }
});

test('a local studio receives the whole mosaic order and records the sale, with no second reserve payment',()=>{
  const {S,residents:[buyer,owner],ctx,ledger}=fixture();
  const business=new Ventures({ctx,ledger,npc:ctx.npcs.get,clock:ctx.time,trade:{report(){}}});
  const f={id:'venture_1',name:'The kiln',owner:owner.id,kind:'artist',staff:[],sales:0,revenue:0,recent:[]};
  ledger.open(f.id,'venture',f.name,0);
  business.state.firms[f.id]=f;
  ctx.econ.ventures=business.api();
  const outside=ledger.outside;
  assert.ok(S.residents.perform(buyer,'mosaic','model'));
  assert.equal(ledger.outside,outside);
  assert.deepEqual([ledger.balance(buyer.id),ledger.balance(f.id),f.sales,f.revenue],[988,12,1,12]);
  assert.equal(S.s.orders[0].recipient,f.id);
  assert.equal(S.items(buyer.home)[0].purchase.shop,f.name);
  assert.equal(ledger.audit().drift,0);
});

test('an occupant may clear a previous tenant’s work but cannot take down a present housemate’s',()=>{
  const {S,residents:[a,b],d}=fixture();
  b.home='A';
  const item=S.add('A','wreath',b,2,'local');
  assert.equal(S.residents.perform(a,'retire_wreath','model'),false);
  b.home='B';
  assert.equal(S.residents.perform(a,'retire_wreath','model'),true);
  assert.equal(S.get(item.id),undefined);
  assert.equal(S.all(d).length,0);
});

test('a resident who is about to leave is offered a later chance to decorate',()=>{
  const {S,residents:[n,...others],ctx}=fixture();
  ctx.time.hour=8;
  n.plan=[{kind:'leisure',s:8.2,e:9.5,place:'park'}];
  for(const x of others)x.inside=false;
  S.residents.tick(1,8);
  assert.equal(S.s.personal.asked[n.id],undefined);
  ctx.time.hour=11;
  S.residents.tick(1,11);
  assert.equal(S.s.personal.asked[n.id],1);
});
