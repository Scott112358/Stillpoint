import test from 'node:test';
import assert from 'node:assert/strict';
import { selection,installKeepsakes } from '../src/ui/keepsakes.js';
import { position,byTill,stamp } from '../src/ui/keepsake-kit.js';
import { searchPlaces } from '../src/ui/map-search.js';
import { itemArt,drawKeepsakes,displayPlaces } from '../src/pixel/art/keepsakes.js';
import { paintDwelling } from '../src/pixel/art/dwellings.js';
import { makeCutaway } from '../src/pixel/cutaway.js';
import { GOODS } from '../src/town/heirloom-goods.js';
import { clothingLayer } from '../src/pixel/characters.js';
import { Household } from '../src/town/heirloom-effects.js';

function shop() {
  const spots=[{x:1,z:1,kind:'counter',trade:'junk'},{x:2,z:1,kind:'stand',trade:'junk'}];
  let current='market',it,opened;
  const ctx={player:{position:{x:2,z:1}},town:{possessions:{}},ui:{
    openPanel:(key,options)=>{opened=[key,options.place];}
  },world:{isIndoors:()=>current,interiors:{market:{spots,till:{x:24,z:10}},lifeboatshop:{till:{x:2,z:1}}}},
    interact:{register:item=>{it=item;}}};
  installKeepsakes(ctx);
  return {ctx,it,move:id=>current=id,opened:()=>opened};
}

test('The antiques counter is separate from fruit and keeps checking physical access when an old action is clicked',()=>{
  const {ctx,it,move,opened}=shop();
  assert.equal(position(ctx,'market').kind,'stand');
  const action=it.actions()[0];
  ctx.player.position.x=5.1;
  action.run();
  assert.equal(opened(),undefined);
  assert.deepEqual(it.actions(),[]);
  ctx.player.position.x=2;
  move('lifeboatshop');
  assert.equal(byTill(ctx,'lifeboatshop'),true);
  assert.deepEqual(it.actions(),[]);
  move('market');it.actions()[0].run();
  assert.deepEqual(opened(),['keepsakes','market']);
});

test('Map aliases take players to the correct dealers and charities',()=>{
  const sites=['market','hospiceshop','lifeboatshop','supermarket'].map(id=>({id,name:id}));
  const find=q=>searchPlaces(sites,q,()=>null).map(i=>i.id);
  assert.deepEqual(find('keepsake exchange'),['market']);
  assert.deepEqual(find('antique shop'),['market']);
  assert.deepEqual(find('donate'),['hospiceshop','lifeboatshop']);
});

test('Item search uses public catalogue fields only, including condition-independent purpose',()=>{
  const rows=[{kind:'teapot',notes:[{text:'A secret name'}]},{kind:'washer',history:[{text:'A secret name'}]}];
  assert.deepEqual(selection(rows,'','secret'),[]);
  assert.deepEqual(selection(rows,'Kitchen',' BROWN '),[rows[0]]);
  assert.deepEqual(selection(rows,'','laundry'),[rows[1]]);
  assert.equal(stamp(null),'Family history');
});

function canvas(t) {
  const before=globalThis.OffscreenCanvas;
  t.after(()=>{if(before)globalThis.OffscreenCanvas=before;else delete globalThis.OffscreenCanvas;});
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:im=>this.data=im.data};}
  };
}
test('Distinct silhouettes for key possessions and a bounded pixel illustration for every catalogue entry',t=>{
  canvas(t);
  const masks=new Set(),distinct=['teapot','mug','flask','recipebook','mixer','teddy','vacuum','washer','clock','album','brush'];
  for(const [id,g] of Object.entries(GOODS)){
    const art=itemArt(id,g.category);
    assert.equal(art.canvas.data.length,18*18*4);
    const mask=art.canvas.data.filter((_,i)=>i%4===3);
    assert.ok(mask.some(Boolean));
    if(distinct.includes(id))masks.add(mask.join(''));
  }
  assert.equal(masks.size,distinct.length);
});

test('No bulky appliances or furniture on the player’s shelf, even when treasured',()=>{
  const items=['washer','chair'].map(kind=>({kind,place:'home',heirloom:true}));
  const ctx={town:{possessions:{list:()=>items}},world:{playerIndoors:'home',
    home:{view:{inside:true,level:0},house:{F:{p:()=>[1,0,2]}}}}};
  const seen=[],S={asset:k=>k,draw:a=>seen.push(a)};
  drawKeepsakes(ctx,S,()=>true);
  assert.deepEqual(seen,[]);
  items.push({kind:'album',place:'home'},{kind:'teapot',place:'home',heirloom:true});
  drawKeepsakes(ctx,S,()=>true);
  assert.deepEqual(seen,['keepsake:teapot']);
});

test('A small family piece rests on actual furniture in the correct open home and leaves when carried or given away',t=>{
  canvas(t);
  const units=['first','second'].map((id,i)=>({id,x0:i*9,x1:i*9+9,z0:0,z1:14,doorX:i*9+6,beds:2,facing:'s'}));
  const room={...paintDwelling({w:18,d:14},units),x0:31,z0:80,d:14};
  const surfaces=displayPlaces(room,units);
  assert.equal(surfaces.length,2);
  assert.equal(displayPlaces({...room,furniture:room.furniture.filter(f=>f.kind==='table')},units).length,0);
  const people=units.map(u=>({home:u.id,id:'person-'+u.id}));
  const bracelet={kind:'locket',place:'first',owner:people[0].id,heirloom:true,
    get notes(){throw Error('Display cannot read private notes.');}};
  const bulky={kind:'washer',place:'first',owner:people[0].id,heirloom:true};
  const O={list:n=>[bulky,bracelet].filter(i=>i.owner===n.id)};
  const ctx={town:{possessions:O},rooms:{position:()=>null},npcs:{list:people},player:{position:{x:0,z:99,y:0}}};
  const draws=[],handle={remove(){},set(){}};
  const S={asset:k=>k,draw:(key,frame,x,y,z)=>draws.push([key,x,y,z]),add:()=>handle};
  const cut=makeCutaway(ctx,S,{interior:()=>room});
  const rec={b:{id:'terrace',minX:31,maxX:49,minZ:80,maxZ:94,h:6,units},h:handle,chunk:{key:'here'}};
  const step=()=>{draws.length=0;cut.update(.5,[rec]);return draws.slice();};
  const expected=({x,y,z})=>[['keepsake:locket',x,y,z]];
  assert.deepEqual(step(),[]);
  cut.xray=true;
  assert.deepEqual(step(),expected(surfaces[0]));
  bracelet.place='carried';
  assert.deepEqual(step(),[]);
  bracelet.place='second';
  assert.deepEqual(step(),[]);
  bracelet.owner=people[1].id;
  assert.deepEqual(step(),expected(surfaces[1]));
  cut.xray=false;
  assert.deepEqual(step(),[]);
  ctx.player.position={x:43,z:84,y:0};
  assert.deepEqual(step(),expected(surfaces[1]));
  people[1].despawned=true;
  assert.deepEqual(step(),[]);
});

test('The player and neighbours can put on and remove a real protective layer without restyling',()=>{
  for(const who of ['player',{id:'alice',age:32}]){
    const me=who==='player', key=me?who:who.id;
    const item={id:'one',owner:key,kind:'raincoat',place:'carried',condition:86,uses:0};
    const ctx={town:{},world:{playerIndoors:'home'}};
    const O=ctx.town.possessions={ctx,commerce:{trips:{available:()=>true}},get:id=>id===item.id?item:null,
      list:()=>[item],owns:(i,a)=>i===item&&a===who,atHome:()=>true,accessible:()=>true,identity:()=>key,
      note(){},touch(){},U:{now:()=>100,day:()=>1}};
    const house=O.commerce.house=new Household(O);
    house.load();
    const person=me?{appearance:{coat:'none'}}:who;
    const original=structuredClone(person);
    const layer=()=>clothingLayer(ctx,person,me);
    assert.equal(layer(),undefined);
    for(const [kind,g] of Object.entries(GOODS)){
      if(g.effect!=='wear')continue;
      item.kind=kind;
      assert.ok(house.use(who,item.id,null,true).ok);
      const styled=layer();
      assert.ok(styled,kind);
      assert.equal(layer(),styled);
      if(kind==='raincoat')assert.equal(styled.coat.color,'#efb82b');
      if(!me){
        person.goalBlock={kind:'work'};
        assert.equal(layer(),undefined);
        delete person.goalBlock;
      }
      assert.ok(house.use(who,item.id,null,true).ok);
      assert.equal(layer(),undefined);
      assert.deepEqual(person,original);
    }
  }
});
