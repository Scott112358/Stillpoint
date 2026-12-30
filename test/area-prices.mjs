import assert from 'node:assert/strict';
import test from 'node:test';
import { Ledger } from '../src/econ/ledger.js';
import { Market } from '../src/econ/market.js';
import { Households } from '../src/econ/households.js';
import { createMoves } from '../src/generations/moves.js';
import { createImmigration } from '../src/generations/immigration.js';
import { emptyKin } from '../src/generations/roster.js';

function village(){
  const people=['Pier','Bay','Green'].map((home,i)=>({home,id:'n'+i,name:home,jobKey:'office',age:35,
    life:{},kin:emptyKin(),rel:new Map()}));
  const areas={Pier:{priceFactor:1.3,rentFactor:1.2},Bay:{priceFactor:.8,rentFactor:.9},Green:{}};
  const impacts=[],policies={};
  const ctx={time:{day:1,clockString:()=>''},town:{policy:{get:k=>policies[k]},
    districts:{forHome:id=>areas[id],preference:()=>0}}};
  const L=new Ledger(ctx);
  const E={ctx,clock:ctx.time,ledger:L,npc:id=>people.find(n=>n.id===id),npcList:()=>people,
    powerTariff:1,shockActive:()=>false,earns:()=>true,homeName:id=>id,stats:{arrears:0},
    emit:(k,e)=>{if(k==='econ:impact')impacts.push(e);},trade:{report(){}}};
  const H=E.households=new Households(E);
  for(const n of people){L.open(n.id,'npc',n.name,n.home==='Green'?4000:490);H.join(n);}
  L.open('bank','org','Bank',10000);L.open('power','org','Power');L.open('council','org','Council');L.seal(8);
  const U=(E.market=new Market(E)).living;
  return {E,H,L,U,M:U.mortgages,areas,policies,impacts,people};
}

test('same income and savings qualify in the cheaper area, revaluation never changes the loan or compounds',()=>{
  const {E,M,L,people,areas}=village();
  assert.equal(M.quote('Pier').deposit,388.7);
  assert.equal(M.quote('Bay').deposit,239.2);
  assert.equal(M.eligible('Pier',people[0]),false);
  assert.ok(M.buy('Bay','n1'));
  assert.equal(L.bal('bank'),1023920);
  assert.equal(L.bal('n1'),25080);
  const loan=structuredClone(M.state.homes.Bay.mortgage);
  areas.Bay.priceFactor=1.2;
  E.market.load(E.market.save());
  assert.equal(M.price('Bay'),1794);
  assert.deepEqual(M.state.homes.Bay.mortgage,loan);
  assert.equal(L.bal('bank'),1023920);
  assert.ok(M.sell('Bay','n1'));
  assert.equal(L.bal('bank'),1023920-(179400-loan.principal));
  assert.equal(L.bal('n1'),25080+179400-loan.principal);
  assert.equal(M.price('Bay'),1794);
  assert.ok(M.buy('Bay','n1'));
  assert.equal(M.price('Bay'),1794);
  areas.Bay.priceFactor=.8;
  assert.equal(M.sell('Bay','n1'),false);
  assert.equal(M.quote('Bay').debt,1435.2);
  assert.equal(L.audit().drift,0);
});

test('old deeds keep their base price through inheritance, reversion and resale',()=>{
  const {M,U,people,L}=village();
  U.state.homes.Pier={owner:'n0',price:1200};
  assert.equal(M.price('Pier'),1560);
  U.inherit(people[0],people[1]);
  U.inherit(people[1],null);
  assert.equal(M.price('Pier'),1560);
  assert.equal(L.audit().drift,0);
});

test('bank relief and caps reduce real bills once, keeping occupied discounted flats out of listings',async()=>{
  const {E,H,L,M,U,areas,policies,impacts}=village();
  const h=H.get('Bay');
  areas.Bay.bankRentFactor=.9*.85;
  policies.rent='cap';
  assert.equal(M.rents('Bay').bank,17.6);
  assert.equal(M.rents('Bay').private,20.7);
  const bank=L.bal('bank'),reserve=L.outside,bill=H.bill(h);
  H.charge(h);
  assert.equal(49000-L.bal('n1'),Math.round(bill.total*100));
  assert.equal(L.bal('bank')-bank,616);
  assert.equal(L.outside-reserve,1144);
  assert.deepEqual(impacts,[{ids:['n1'],pid:'affordable',home:'Bay',amount:3.1}]);
  E.ctx.brain={online:true,ask:async()=>({json:{choices:[{row:0,pick:'buy',reason:'income'}]}})};
  await U.listing();
  assert.equal(M.quote('Bay').owner,'bank');
  assert.equal(M.quote('Pier').owner,'n2');
  assert.equal(L.bal('n2'),400000-194350);
  assert.equal(L.bal('bank'),bank+616+194350);
  H.charge(H.get('Pier'));
  assert.equal(L.bal('n2'),400000-194350+724);
  assert.equal(L.audit().drift,0);
});

test('with equal commutes and rent, residents choose different areas and can veto a move',()=>{
  for(const favourite of ['Pier','Bay','neither']){
    const n={home:'Green',age:30,id:'worker',name:'Liz',kin:emptyKin(),life:{}};
    const ctx={layout:{},npcs:{replan(){}},town:{districts:{
      preference:(_,id)=>id===favourite ? .7:0,describe:id=>id,forHome:id=>({id})}},
      econ:{account:()=>({balance:1000}),bill:()=>({rent:23,total:30}),rent:()=>23,
        mortgages:{quote:()=>({owner:'bank'})}}};
    const G={ctx,s:{people:{worker:{}},young:[],expecting:[]},day:1,hour:11,people:()=>[n],
      get:id=>id===n.id?n:null,availableHomes:()=>['Green','Bay','Pier'],beds:()=>3,
      seed:()=>0,sync(){},record(){},person:()=>G.s.people.worker};
    G.moves=createMoves(G);
    ctx.econ.decide=cases=>cases.forEach(c=>c.apply('decline','ai'));
    G.moves.update();assert.equal(n.home,'Green');
    delete ctx.econ.decide;G.day++;
    G.moves.update();
    assert.equal(n.home,favourite==='neither'?'Green':favourite);
    if(favourite!=='neither')assert.equal(G.moves.view().history[0].reason,'neighbourhood');
  }
});

test('a rent squeeze can prompt a cheaper move, while a withdrawal of that offer invalidates consent',()=>{
  const n={home:'Pier',age:32,id:'resident',name:'Jan',kin:emptyKin(),life:{}};
  const rents={Pier:32,Bay:20,Green:24};
  const ctx={layout:{},npcs:{replan(){}},town:{districts:{
    preference:(person,id)=>person.jobKey==='writer'&&id==='Green'?1:0}},
    econ:{account:()=>({balance:80}),bill:()=>({rent:32,total:40}),rent:id=>rents[id],
      mortgages:{quote:()=>({owner:'bank'})}}};
  const G={ctx,s:{people:{resident:{}},young:[],expecting:[]},day:1,hour:11,people:()=>[n],
    get:id=>id===n.id?n:null,availableHomes:()=>['Pier','Bay','Green'],beds:()=>3,
    seed:()=>1,sync(){},record(){},person:()=>G.s.people.resident};
  G.moves=createMoves(G);
  const I=createImmigration(G);
  assert.equal(I.room({jobKey:'writer'}).home,'Green');
  ctx.econ.decide=cases=>{
    assert.equal(cases[0].details.to,'Bay');
    rents.Bay=31;
    cases[0].apply('agree','ai');
  };
  G.moves.update();
  assert.equal(n.home,'Pier');
  delete ctx.econ.decide;G.day++;
  G.moves.update();
  const row=G.moves.view().history[0];
  assert.deepEqual([row.from,row.to,row.reason,row.previousRent,row.rentAfter],['Pier','Green','bills',32,24]);
});
