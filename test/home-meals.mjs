import assert from 'node:assert/strict';
import test from 'node:test';
import { Food } from '../src/lives/food.js';
import { HomeLife } from '../src/lives/homelife.js';
import { saveMeals, restoreMeals, feedAway } from '../src/lives/meals.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { ITEMS } from '../src/player/needs.js';
import { askForGroceries, deliverGroceries } from '../src/lives/grocery-help.js';

function setup() {
  const stock={food:4,drink:4}, served=[],events=[];
  const person=(id,age)=>({
    id,first:id,name:id,home:'flat',age,at:'flat',inside:true,
    needs:{hunger:.85,money:.8},life:{today:{},happy:.6,extro:.2,ate:{},acts:[]},
    plan:[{kind:'home',place:'flat',s:7,e:8.5},{kind:'school',s:8.5,e:15,place:'school'},
      {kind:'home',s:17.9,e:19,place:'flat',act:'dinner'}]
  });
  const a=person('mum',36), b=person('child',7);
  const E={consume(id,need){
    assert.equal(id,'flat');
    for (const [k,v] of Object.entries(need)) {
      if (stock[k]<v) return false;
      stock[k]-=v;
    }
    return true;
  },pantry:()=>stock};
  const S={
    ff:false,ctx:{wellbeing:{meal:(n,f,d)=>served.push([n.id,f,d])},time:{weekday:'Monday'}},
    h:7.9,hour:()=>S.h,day:()=>1,now:()=>S.h*3600,wd:()=>0,econ:()=>E,hash:()=>3,
    rng:()=>.8,homes:new Map([['flat',[a,b]]]),list:[a,b],
    blockNow:n=>n.plan.find(x=>x.s<=S.h&&x.e>S.h),log(){},placeName:id=>id,remember(){},
    emit:(k,v)=>events.push([k,v])
  };
  S.food=new Food(S); S.home=new HomeLife(S);
  return {a,b,S,E,stock,served,events};
}

test('packed school lunch survives loading and comes out of the cupboard only at home',()=>{
  const {S,b,stock,served}=setup();
  b.life.status={kind:'home',place:'flat',home:true,activity:'eating breakfast'};
  S.food.tick(b,0);
  assert.deepEqual(stock,{food:2,drink:2});
  const saved=JSON.parse(JSON.stringify(saveMeals(b)));
  S.food.newDay(b);
  restoreMeals(b,saved);
  stock.food=stock.drink=0;
  S.h=12.3;
  b.life.status={kind:'school',place:'school',activity:'lunch'};
  S.food.tick(b,0); S.food.tick(b,0);
  assert.equal(served.length,2);
  assert.equal(b.life.ate.l,true);
  assert.deepEqual(b.life.packed,{});
});

test('an empty lunchbox cannot draw on a later delivery from the school playground',()=>{
  const {b,S,stock,served,events}=setup();
  S.h=12.3;
  b.life.status={kind:'school',place:'school',activity:'lunch'};
  S.food.tick(b,0); S.food.tick(b,0);
  assert.deepEqual(stock,{food:4,drink:4});
  assert.equal(served.length,0);
  assert.equal(events.filter(([k])=>k==='lives:wentWithout').length,1);
});

test('nobody can take a cooked dinner on the way home, twice or after its last plate',()=>{
  const {a,b,S,stock,served}=setup();
  S.h=18.5;
  for(const n of [a,b]) n.life.acts=[{s:18.3,e:19,eat:'dinner',act:'having dinner'}];
  S.home.cook(a,{s:17.9,cook:'dinner'});
  assert.equal(stock.food,2);
  b.life.status={kind:'home',place:null,activity:'heading home'};
  S.home.tick(b);
  assert.equal(served.length,0);
  for(const n of [a,b]){
    n.life.status={kind:'home',place:'flat',home:true,activity:'having dinner'};
    S.home.tick(n); S.home.tick(n);
  }
  assert.equal(S.food.stats.familyDinners,1);
  assert.deepEqual(stock,{food:2,drink:2});
  const saved=JSON.parse(JSON.stringify(S.home.serialize()));
  S.home.load(saved);
  S.home.eat(b,'dinner','flat',{m:{},hold:{}},{});
  S.home.cook(a,{s:17.9,cook:'dinner'});
  assert.equal(served.length,2);
  assert.equal(stock.food,2);
  assert.equal(S.home.st('flat').portions.dinner.left,0);
});

test('school escort and infant supervision take precedence over shopping trips',()=>{
  const {S,a}=setup();
  a.plan[0].escort={leader:'mum',children:['child']};
  assert.equal(S.food.free(a,7.1),false);
  delete a.plan[0].escort;
  assert.equal(S.food.free(a,7.1),true);
  a.life.today.youngCare={home:a.home};
  assert.equal(S.food.free(a,7.1),false);
});

test('food at the counter requires a completed sale and drinks do not count as lunch',()=>{
  const {S,a,E,served}=setup();
  const shop=new Shoppers(Object.assign(E,{
    ctx:S.ctx,clock:{hour:12.5},supply:{item:()=>({stock:1})}
  }),()=>0);
  shop.buy=()=>({ok:false,reason:'cannot afford'});
  shop.pickFrom(a,'cafe',['sandwich']);
  assert.equal(served.length,0);
  shop.buy=()=>({ok:true});
  shop.pickFrom(a,'cafe',['tea']);
  assert.equal(a.life.ate.l,undefined);
  shop.pickFrom(a,'cafe',['sandwich']);
  assert.equal(a.life.ate.l,true);
  assert.deepEqual(served,[['mum',ITEMS.tea.food/100,true],['mum',ITEMS.sandwich.food/100,false]]);
});

test('a day out debits an accompanying adult for a child, with no meal on failed payment',()=>{
  const {S,a,b,E,served}=setup();
  S.blockNow=()=>({kind:'away'});
  const paid=[];
  E.pay=(from,to,price)=>{paid.push([from,to,price]);return price;};
  feedAway(S,b,12.5,b.life.ate); feedAway(S,b,12.5,b.life.ate);
  assert.deepEqual(paid,[['mum','outside',7]]);
  E.pay=()=>0;
  feedAway(S,a,18.4,a.life.ate);
  assert.equal(served.length,1);
  assert.equal(a.life.wentWithout,1);
});

function visit() {
  const {a,b,S,stock,E}=setup();
  stock.food=0;
  S.h=10;
  const donor={...a,id:'gran',name:'Gran',first:'Gran',home:'next',at:'next',
    plan:[{kind:'home',place:'next',s:9,e:13}],life:{today:{},health:1},
    needs:{energy:1,hunger:.1},rel:new Map()};
  a.life.today.sick=true;
  a.kin={parents:['gran']};
  a.plan=[{kind:'home',act:'sick',place:'flat',s:9,e:13}];
  S.list.push(donor);
  S.homes.set('next',[donor]);
  S.byId=new Map(S.list.map(n=>[n.id,n]));
  S.door=h=>({x:h==='flat'?0:15,z:35});
  const spare={food:6};
  E.pantry=id=>id==='flat'?stock:spare;
  E.consume=(id,{food})=>{
    assert.equal(id,'next');
    if (spare.food<food) return false;
    spare.food-=food;
    return true;
  };
  S.text=()=>{};
  S.replan=(n,s,e,kind,place,extra)=>{n.plan=[{s,e,kind,place,...extra}];};
  const ask=()=>askForGroceries(S,'flat',[a,b],10);
  return {S,a,donor,stock,spare,ask};
}

test('a volunteer keeps three portions and carries the surplus until both people meet',()=>{
  const {S,a,donor,stock,spare,ask}=visit();
  assert.equal(ask(),true);
  assert.equal(spare.food,3);
  assert.equal(donor.life.foodDrop.qty,3);
  assert.equal(stock.food,0);
  deliverGroceries(S,donor);
  assert.equal(stock.food,0);
  donor.at='flat';
  a.inside=false;
  deliverGroceries(S,donor);
  assert.equal(stock.food,0);
  a.inside=true;
  deliverGroceries(S,donor);deliverGroceries(S,donor);
  assert.equal(stock.food,3);
  assert.equal(donor.life.foodDrop,undefined);
  assert.equal(ask(),false);
});

test('visits respect work, the school run, serious illness, distance and willingness',()=>{
  for (const prevent of [
    n=>n.plan[0].kind='work',n=>n.plan[0].escort={},n=>n.life.today.pickup=[{s:10.5}],
    n=>n.life.dead=true,n=>n.life.hospital={},n=>n.life.today.caring='child',
    n=>n.life.acts=[{s:10,e:10.4,cook:'dinner'}],n=>n.life.acts=[{s:9.9,e:10.2,act:'in the shower'}],
    n=>n.rel.set('mum',{aff:-1}), (n,S)=>S.door=id=>({x:id==='flat'?0:450,z:0})
  ]) {
    const {S,donor,ask,stock,spare}=visit();
    prevent(donor,S);
    assert.equal(ask(),false);
    assert.equal(spare.food,6);
    assert.equal(stock.food,0);
  }
});

test('an interrupted visit takes the food back to the donor’s own home',()=>{
  const {S,donor,stock,spare,ask}=visit();
  assert.equal(ask(),true);
  donor.plan=[{kind:'home',place:'next',s:9,e:13}];
  deliverGroceries(S,donor);
  assert.equal(stock.food,0);
  assert.equal(spare.food,6);
  assert.equal(ask(),false);
});

test('a family waits while dinner is on the hob and a collapsed resident cannot eat',()=>{
  const {a,b,S,stock,served}=setup();
  S.h=18.2;
  const cook={cook:'dinner',s:17.95,e:18.4};
  a.life.acts=[cook,{s:18.4,e:18.9,eat:'dinner',act:'having dinner'}];
  b.life.acts=[{s:18.1,e:18.7,eat:'dinner',act:'having dinner'}];
  b.life.status={kind:'home',place:'flat',home:true,activity:'having dinner'};
  S.home.cook(a,cook);
  S.home.tick(b);S.food.tick(b,0);
  assert.equal(b.life.served.hold.d,true);
  assert.equal(served.length,0);
  b.life.collapsed=true;
  S.h=18.45;
  S.home.tick(b);S.food.tick(b,0);
  assert.equal(served.length,0);
  b.life.collapsed=false;
  S.home.tick(b);S.food.tick(b,0);
  assert.equal(served.length,1);
  assert.equal(stock.food,2);
  assert.equal(stock.drink,3);
});
