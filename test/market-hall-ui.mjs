import test from 'node:test';
import assert from 'node:assert/strict';
import { pitch } from '../src/town/market-leases.js';
import { BUSINESSES } from '../src/town/market-goods.js';
import { installMarketHall } from '../src/ui/market-hall.js';
import { dressMarket, marketSlots, displayLots, stallView } from '../src/pixel/market-hall.js';
import { stallArt, arcadeArt } from '../src/pixel/art/market-stall.js';
import * as L from '../src/core/layout.js';
import { finishFurniture } from '../src/world/furniture.js';
import { arcade, market } from '../src/world/fit-market.js';
import { paintInterior } from '../src/pixel/art/interiors.js';
import { specFromPlace } from '../src/pixel/art/buildings.js';

function fixture(){
  const rows=Array.from({length:17},(_,i)=>pitch(i));
  const M={get:id=>rows[id],list:()=>rows,isOpen:r=>!!r.owner,seller:()=>null,
    spot:(r,side)=>({x:10*r.id,z:side==='stand'?2.8:.1})};
  return {rows,M,ctx:{time:{worldSeconds:20},town:{market:M}}};
}
function canvas(t){
  const before=globalThis.OffscreenCanvas;
  t.after(()=>{if(before)globalThis.OffscreenCanvas=before;else delete globalThis.OffscreenCanvas;});
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};}
  };
}
const batch=(id,qty,fields)=>({id,qty,counter:true,...fields});

test('Painted arcade and market use the collision registry for all 17 counters',t=>{
  canvas(t);
  const W={L,interiors:{},surfaces:{},reserved:[],colliders:[],furniture:[]};
  market(W,L.place('market'),Object.assign(()=>.4,{pick:a=>a[0]}));
  for(const id of ['arcade1','arcade2'])arcade(W,L.place(id));
  finishFurniture(W);
  const {ctx,M}=fixture();
  M.spot=r=>W.interiors[r.premises||'market'].spots.filter(s=>s.tag==='customer')[r.premises?0:r.id];
  const painted=[];
  for(const id of ['market','arcade1','arcade2']){
    const spec=specFromPlace(L.place(id)),data=W.interiors[id];
    const room=paintInterior(spec,data);
    const matched=marketSlots(ctx,{...room,x0:spec.x-spec.w/2,z0:spec.z-spec.d/2});
    for(const s of matched){
      assert.equal(W.furniture[s.f.furn].place,id);
      painted.push(s.id);
    }
  }
  assert.deepEqual(painted,Array.from({length:17},(_,i)=>i));
});

test('The 15 hall pitches and two separate shop counters match by real position, independent of furniture order',()=>{
  const {rows,ctx}=fixture();
  const furniture=rows.slice(0,15).reverse().map(r=>({kind:'stall',x:r.id*10+5,z:5}));
  const slots=marketSlots(ctx,{x0:-5,z0:-3,furniture:[{kind:'chest',x:5,z:5},...furniture]});
  assert.equal(slots.length,15);
  for(const s of slots)assert.equal(s.f,furniture[14-s.id]);
  for(const shop of [15,16]){
    const [slot]=marketSlots(ctx,{x0:10*shop-6,z0:-5,furniture:[{kind:'stall',x:6,z:7}]});
    assert.equal(slot.id,shop);
  }
});

test('Hall and shop counters stay in their own rooms, fruit and antiques keep their existing keys',()=>{
  const {ctx,rows}=fixture(),items=new Map();
  let inside='market';
  Object.assign(ctx,{world:{isIndoors:()=>inside},player:{position:{}},ui:{},interact:{register:i=>items.set(i.id,i)}});
  installMarketHall(ctx);
  assert.equal(items.has('hall_stand_5'),false);
  assert.equal(items.has('hall_stand_8'),false);
  assert.equal(items.get('hall_stand_15').actions().length,0);
  assert.equal(items.get('hall_stand_4').actions()[0].key,'E');
  assert.equal(items.get('hall_counter_4').actions().length,0);
  rows[4].owner='player';
  assert.equal(items.get('hall_counter_4').actions().length,1);
  inside='arcade1';
  assert.equal(items.get('hall_stand_4').actions().length,0);
  assert.equal(items.get('hall_stand_15').actions().length,1);
  assert.equal(items.get('hall_stand_16').actions().length,0);
});

test('Signs change with attendance. Only live counter goods are shown and one piece is drawn once',()=>{
  const {M,rows,ctx}=fixture(),row=rows[4];
  assert.equal(stallView(ctx,row).empty,true);
  Object.assign(row,{owner:'player',business:'jewellery',trade:{lots:[
    batch('thimble',1),batch('locket',2,{counter:false}),batch('ring',2,{expires:20})]}});
  const snapshot=structuredClone(row);
  assert.deepEqual(displayLots(ctx,row),['thimble']);
  assert.equal(stallView(ctx,row).away,true);
  M.seller=()=>'player';
  assert.equal(stallView(ctx,row).away,false);
  assert.deepEqual(row,snapshot);
  row.trade.lots.push(batch('ring',1));
  assert.deepEqual(displayLots(ctx,row),['thimble','ring']);
  row.trade.lots.push(batch('locket',5));
  assert.deepEqual(displayLots(ctx,row),['thimble','locket','ring']);
  M.isOpen=()=>false;
  assert.deepEqual(stallView(ctx,row).products,[]);
});

test('A sale, vacancy and a new tenant update the same physical atlas tile and never append a duplicate asset',t=>{
  canvas(t);
  const {ctx,M,rows}=fixture(),rects=[],assets=[],draws=[],slots=[{id:4,x:8,z:3}];
  const S={atlas:{pages:[{rects}]},asset(k,make){
    assets.push(make());return {frames:[{parts:[{page:0,x:4,y:1}]}]};
  },draw:(...args)=>draws.push(args)};
  Object.assign(rows[4],{owner:'player',name:'Silver Tide',serial:1,business:'jewellery',
    trade:{lots:[batch('thimble',1)],revision:0}});
  dressMarket(ctx,S,slots,1,0);
  M.seller=()=>'player';
  dressMarket(ctx,S,slots,.8,351);
  assert.notDeepEqual(rects[0][4],assets[0].pixels);
  rows[4].trade.lots[0].qty=0;
  rows[4].trade.revision++;
  dressMarket(ctx,S,slots,1,352);
  rows[4]=pitch(4);
  dressMarket(ctx,S,slots,1,353);
  rows[4]={...pitch(4),owner:'next',serial:2,name:'Orchard Lane',business:'preserves',
    trade:{lots:[batch('jamjar',2)],revision:0}};
  dressMarket(ctx,S,slots,1,354);
  dressMarket(ctx,S,slots,1,1000);
  assert.equal(rects.length,4);
  assert.equal(draws.length,6);
  assert.equal(assets.length,1);
  assert.deepEqual(rects.at(-1)[4],stallArt(stallView(ctx,rows[4])).pixels);
  assert.deepEqual(draws[1].slice(2,5),[8,0,3]);
  assert.equal(draws[1][5].alpha,.8);
});

test('Every trade has distinct counter art and shop windows, with no render-time ledger mutation',t=>{
  canvas(t);
  const {rows,ctx}=fixture(),row=rows[15];
  const art=new Set(),fronts=new Set();
  for(const [business,spec] of Object.entries(BUSINESSES)){
    Object.assign(row,{business,owner:'owner',trade:{lots:spec.products.filter(p=>!p.used).map(p=>batch(p.id,1))}});
    const view=stallView(ctx,row);
    art.add(Buffer.from(stallArt(view).pixels).toString('base64'));
    fronts.add(Buffer.from(arcadeArt(view).pixels).toString('base64'));
  }
  assert.equal(art.size,Object.keys(BUSINESSES).length);
  assert.equal(fronts.size,art.size);
  assert.deepEqual(Object.keys(row.trade),['lots']);
});
