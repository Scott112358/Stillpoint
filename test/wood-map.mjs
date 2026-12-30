import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import {railStops} from '../src/core/rail-line.js';
import {parcels,paths} from '../src/core/woodland.js';
import {mapPlaces,WORLD_RECT} from '../src/ui/mapart.js';
import {visiblePin} from '../src/ui/map-country.js';
import {searchPlaces} from '../src/ui/map-search.js';
import {paintWoods} from '../src/ui/map-woods.js';
import {markWood,landPage} from '../src/ui/land-register.js';
import {Land} from '../src/town/land.js';
import {esc} from '../src/ui/phone-kit.js';

function village(){
  const rural={s:{loads:[],plots:{},tasks:{}},name:()=>'',stock:()=>2};
  const ctx={layout,time:{day:1},town:{rural},ui:{setWaypoint(p){this.waypoint=p;}}};
  const land=ctx.town.land=new Land({U:{ctx,name:id=>id==='council'?'Council':'<Alice>'},rural});
  return {ctx,land};
}

test('all three trails are searchable and every pin takes you to its accessible gate',()=>{
  const {ctx,land}=village(),p=parcels[0];
  ctx.world={enterables:[{id:'farmshop'},{id:p.id,door:p.gate}]};
  const all=mapPlaces(ctx),woods=all.filter(a=>a.cat==='woods');
  assert.equal(woods.length,parcels.length);
  for(const {x,z,id} of railStops){
    const stop=searchPlaces(all,'train station',()=>'').find(s=>s.id===id);
    assert.equal(stop.cat,'tram');assert.deepEqual(stop.door,{x,z});
  }
  assert.equal(all.length,new Set(all.map(a=>a.id)).size);
  const world=WORLD_RECT(layout);
  for(const pin of woods){
    assert.deepEqual(pin.door,layout.placePos(pin.id));
    assert.ok(pin.x>world.x0&&pin.x<world.x1&&pin.z>world.z0&&pin.z<world.z1);
    assert.ok(visiblePin(pin,.5,true));
    assert.equal(visiblePin(pin,1,false),pin.major);
    assert.ok(visiblePin(pin,2,false));
  }
  for(const q of ['north trail','east trail','sanctuary'])assert.ok(searchPlaces(all,q,()=>'').length);
  for(const [name,count] of [['north',16],['east',18],['west',5]]){
    const trail=searchPlaces(woods,name+' trail',()=>'');
    assert.equal(trail.length,count);
    assert.ok(trail.every(pin=>pin.trail.toLowerCase()===name));
  }
  const west=searchPlaces(woods,'West Lane',()=>'');
  assert.deepEqual(west.map(pin=>pin.id),['wood_35','wood_36','wood_37','wood_38','wood_39']);
  Object.assign(land.get(p.id),{use:'dairy',stage:'open'});land.revision++;
  assert.equal(searchPlaces(mapPlaces(ctx),'cows',()=>'').find(it=>it.cat==='woods').id,p.id);
  assert.ok(markWood(ctx,p.id));assert.equal(ctx.ui.waypoint.z,p.gate.z);
  const edges=[];
  const g={lineTo:(x,z)=>edges.push([x,z]),beginPath(){},arc(){},roundRect(){},stroke(){},fill(){},moveTo(){}};
  for(const mini of [true,false]){
    edges.length=0;
    paintWoods(g,ctx,{left:-300,right:300,top:-200,bottom:200,mini});
    assert.deepEqual(edges,paths.flatMap(path=>path.slice(1).map(q=>[q.x,q.z])));
    edges.length=0;
    paintWoods(g,ctx,{left:-245,right:-229,top:127,bottom:150,mini});
    assert.ok(edges.some(([x,z])=>x===-236&&z===146));
  }
});

test('fresh land register counts mature trees and updates for applications, construction and felling',()=>{
  const {land}=village();
  assert.equal(parcels.length,39);
  assert.equal(parcels.filter(p=>p.protected).length,9);
  assert.equal(parcels.flatMap(p=>p.trees).length,368);
  assert.equal(parcels.filter(p=>p.protected).flatMap(p=>p.trees).length,107);
  const register=()=>{
    const lines={};
    landPage(land,{line:(k,v)=>{lines[k]=v;return '';},note:()=>'',money:String});
    return lines;
  };
  const fresh=register();
  assert.equal(fresh['Total plots'],39);
  assert.equal(fresh['Protected woods'],9);
  assert.equal(fresh['Available for proposals'],30);
  assert.equal(fresh['Mature woodland trees'],368);
  land.s.pending={id:'wood_3',by:'a',owner:'a',use:'house',day:1};
  Object.assign(land.get('wood_1'),{stage:'building',use:'workshop',shifts:4});
  Object.assign(land.get('wood_4'),{stage:'open',use:'forestry',cuts:{0:{planted:2},1:{planted:null}}});
  const changed=register();
  assert.equal(changed['Available for proposals'],27);
  assert.equal(changed['Mature woodland trees'],368-parcels[0].trees.length-2);
});

test('land register shows recorded owner, construction, payment and individual votes',()=>{
  const {land}=village(),p=parcels[0];
  Object.assign(land.get(p.id),{use:'sawmill',stage:'building',work:1,shifts:4,price:110,
    owner:'a',capital:220,materials:{planks:4}});
  land.s.history.unshift({id:p.id,day:2,text:'Approved 2–0',votes:[{id:'a',pick:'yes',reason:'jobs',source:'ai'},
    {id:'b',pick:'yes',reason:'family',source:'local'}]});
  const page=landPage(land,{line:(l,v)=>esc(l)+' '+esc(String(v)),note:t=>esc(t||''),money:n=>'£'+n});
  for(const s of ['£110','£220','1 / 4','2 / 4 delivered','Yes · jobs · AI','Yes · family · Local','Permanent sanctuary','&lt;Alice&gt;'])assert.ok(page.includes(s),s);
  assert.ok(!page.includes('<Alice>'));
});
