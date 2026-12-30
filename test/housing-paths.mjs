import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/generations/index.js';
import { emptyKin } from '../src/generations/roster.js';

function village(kind,age=28){
  const list=[],get=id=>list.find(x=>x.id===id);
  function spawn(id,home,age){
    const n={id,name:id,first:id,home,age,role:'townsfolk',jobKey:'office',life:{today:{}},
      look:{},persona:{name:id,first:id,traits:[]},kin:emptyKin(),friends:[],rel:new Map()};
    list.push(n);return n;
  }
  const a=spawn('Ada','old',age);
  const time={day:1,hour:10},state={balance:5,arrears:100,complete:!!kind};
  const ctx={time,npcs:{get,list,replan(){}},bus:{on(){},emit(){}},lives:{refreshRoster(){}},
    layout:{place:id=>({name:id}),HOUSING_SITES:[{id:'site',home:'new',beds:2}],
      HOME_ALTERATIONS:[{id:'split',kind:'split',parent:'old',home:'flat',beds:3},
        {id:'ext',kind:'extension',parent:'other',home:'other',beds:6}]},
    town:{council:{stage:id=>id==='site'?state.complete?4:0:state.stage,
      tenure:h=>h==='new'?{kind,day:1,applicant:'Ada'}:undefined}},
    econ:{refreshRoster(){},account:()=>({balance:state.balance}),payRate:()=>12,
      rent:h=>h==='new'?12:23,bill:()=>({arrears:state.arrears,total:30,rent:23}),
      mortgages:{quote:()=>({owner:'bank',deposit:299})}}};
  const G=ctx.generations=init(ctx);
  G.seed=()=>1;
  const tick=day=>{time.day=day;return G.moves.update();};
  return {a,G,spawn,state,tick,ctx};
}

test('a commissioner can leave unrelated flatmates without moving them or surrendering her new home',()=>{
  const {a,spawn,state,tick,ctx}=village('self');
  const flatmate=spawn('other','old',24);
  state.arrears=0;
  ctx.town.council.tenure=h=>h==='new'?{kind:'self',day:1,owner:a.id,applicant:a.id}:undefined;
  ctx.econ.mortgages.quote=h=>({owner:h==='new'?a.id:'bank'});
  ctx.econ.decide=cases=>{assert.deepEqual(cases.map(c=>c.n.id),[a.id]);cases[0].apply('agree','ai');};
  tick(1);
  assert.equal(a.home,'new');
  assert.equal(flatmate.home,'old');
});

test('partners leave their parents together for an independent home after everyone agrees',()=>{
  for(const kind of ['self','private']){
    const {G,a,tick,spawn,state,ctx}=village(kind);
    const b=spawn('Ben','old',29),parent=spawn('Pat','old',65);
    a.kin.partner=b.id;b.kin.partner=a.id;a.kin.parents=[parent.id];
    state.arrears=0;state.balance=700;
    G.seed=()=>4;
    ctx.econ.decide=cases=>cases.forEach(c=>c.apply(c.n===parent?'decline':'agree','ai'));
    tick(1);assert.equal(a.home,'old');
    ctx.econ.decide=cases=>cases.forEach(c=>c.apply('agree','ai'));
    tick(2);
    assert.equal(a.home,'new');assert.equal(b.home,'new');assert.equal(parent.home,'old');
    assert.equal(G.moves.view().history[0].kind,kind==='self'?'commission':'couple');
  }
});

test('unresolved arrears lead to a temporary room, followed by an affordable letting',()=>{
  const {a,G,state,tick}=village();
  for(let i=1;i<=6;i++)tick(i);
  assert.equal(a.home,'old');
  assert.equal(G.moves.view().housing[0].days,6);
  tick(7);
  assert.equal(a.home,'townhall');
  assert.equal(G.moves.view().housing[0].status,'temporary');
  G.load(G.serialize());
  state.complete=true;
  tick(8);
  assert.equal(getHome(),'townhall');
  state.balance=200;
  tick(9);
  assert.equal(getHome(),'new');
  assert.equal(G.moves.view().history[0].kind,'rehouse');
  function getHome(){return G.get('Ada').home;}
});

test('rough sleeping only after both rooms fill, never with dependants, and recovery gets priority',()=>{
  for(const child of [true,false]){
    const {a,G,spawn,tick}=village();
    const host=spawn('Ben','townhall',40);
    spawn('Cal','church',41);
    if(child)G.s.expecting.push({mother:a.id,parents:[a.id]});
    for(let i=1;i<=14;i++)tick(i);
    assert.equal(a.home,child?'old':'park');
    if(!child)assert.match(G.moves.fact(a.id),/homeless/);
    host.home='elsewhere';
    tick(15);
    assert.equal(a.home,'townhall');
    assert.equal(G.occupancy('townhall'),child?2:1);
  }
});

test('retirement releases a larger home, excludes younger residents and respects a veto',()=>{
  const {a,G,spawn,state,ctx,tick}=village('retirement',72);
  state.balance=400;state.arrears=0;
  const b=spawn('Ben','old',55);
  assert.equal(G.immigration.room(),undefined);
  tick(1);assert.equal(a.home,'old');
  b.age=61;
  ctx.econ.decide=cases=>{for(const c of cases)c.apply(c.n===b?'decline':'agree','ai');};
  tick(2);assert.equal(a.home,'old');
  delete ctx.econ.decide;
  tick(3);assert.equal(a.home,'new');assert.equal(b.home,'new');
  assert.equal(G.immigration.room().home,'old');
});

test('social lets prioritise homeless households, commissioner gets first refusal',()=>{
  const {G,a,tick,spawn}=village('social');
  const destitute=spawn('Ben','park',34);
  tick(1);assert.equal(destitute.home,'new');assert.equal(a.home,'old');
  const self=village('self');
  assert.equal(self.G.immigration.room().home,'old');
  self.tick(1);assert.equal(self.a.home,'new');
});

test('alterations open only when built, saving uses the real deposit and ends in distress',()=>{
  const {G,a,state}=village();
  assert.equal(G.beds('old'),5);assert.ok(!G.availableHomes().includes('flat'));
  state.stage=4;
  assert.equal(G.beds('old'),3);assert.equal(G.beds('other'),6);
  assert.equal(G.beds('flat'),3);assert.ok(G.availableHomes().includes('flat'));
  state.arrears=0;
  assert.equal(G.moves.saving(a.id),299);
  assert.equal(G.moves.view().housing[0].saved,5);
  state.arrears=1;
  assert.equal(G.moves.saving(a.id),0);
});
