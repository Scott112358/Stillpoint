import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {frameCamera,initial} from '../src/ui/terrarium/view.js';
import {orbit,constrain} from '../src/ui/terrarium/orbit.js';
import {buildings,landscape} from '../src/ui/terrarium/streets.js';
import {setClock} from '../src/ui/terrarium/controls.js';
import {parcels} from '../src/core/woodland.js';
import * as layout from '../src/core/layout.js';

test('full globe and overhead fit a phone or desktop, including the rim',()=>{
 for(const [w,h] of [[1920,1080],[390,844],[790,510],[1280,1024]]){
   const cam=new PerspectiveCamera(27,1,.02,60);
   for(const pose of [{...initial(),centred:1},{...initial(),centred:1,tilt:1.378,zoom:1.035}]){
     const {open}=frameCamera(cam,pose,w,h);
     assert.equal(open,pose.tilt>1?1:0);
     for(let i=0;i<36;i++)for(const [y,r] of [[.03,.995],[.78,.965],...open?[]:[[1.65,.455]]]){
       const p=new Vector3(Math.sin(i)*r,y,Math.cos(i)*r).project(cam);
       assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1 && p.z<1 && p.z>-1);
     }
   }
 }
});

test('only the terrarium hold can be released, paused and other owners remain in control',()=>{
 const t={paused:true,holders:new Set(['bottle']),holdBy(name,on){if(on)this.holders.add(name);else this.holders.delete(name)}};
 assert.equal(setClock(t,true),false);assert.equal(t.paused,true);assert.equal(t.holders.size,1);
 t.paused=false;t.holders.add('away');
 assert.equal(setClock(t,true),false);assert.deepEqual([...t.holders],['bottle','away']);
 t.holders.delete('away');assert.ok(setClock(t,true));assert.equal(t.holders.size,0);
 assert.ok(setClock(t,false));assert.deepEqual([...t.holders],['bottle']);
});

test('the camera accepts a deliberate tap but never pins a drag, cancelled gesture or pinch',()=>{
 const area={classList:{add(){},remove(){}},setPointerCapture(){},addEventListener(){}};
 let pins=0;
 const driver=orbit(area,{change(){},mark(){pins++},pick:()=>({}),hover(){},reduce:{matches:true}});
 const point=(id,x,extra={})=>({pointerId:id,button:0,type:'pointerup',clientX:x,clientY:75,stopPropagation(){},preventDefault(){},...extra});
 area.onpointerdown(point(1,12));area.onpointermove(point(1,46));area.onpointerup(point(1,12));
 area.onpointerdown(point(1,12));area.onpointerup(point(1,90));
 area.onpointerdown(point(1,12));area.onpointerup(point(1,12,{type:'pointercancel'}));
 area.onpointerdown(point(1,12));area.onpointerdown(point(2,60));
 area.onpointerup(point(2,60));area.onpointerup(point(1,12));
 area.onpointerdown(point(1,12,{shiftKey:true}));area.onpointerup(point(1,12));
 assert.equal(pins,0);
 area.onpointerdown(point(1,12));area.onpointerup(point(1,12));
 assert.equal(pins,1);
 driver.command('bird');assert.equal(driver.update(30,false,false).pose.centred,1);
 const near=constrain({...initial(),x:56,z:-2,zoom:40,tilt:0,yaw:1.78});
 assert.ok(Math.hypot(near.x,near.z)<=.85001&&near.tilt>.5&&near.zoom===6);
});

test('changes in council housing, woodland use and rural developments update the miniature',()=>{
 const p=parcels[0],lot={stage:'wild',cuts:{}},plot={stage:'wild'};
 const site=layout.HOUSING_SITES.find(s=>s.kind==='cottage');
 let stage=1;
 const ctx={layout,time:{day:18},town:{land:{get:id=>id===p.id?lot:undefined},rural:{s:{plots:{plot1:plot}}},council:{stage:id=>site.id===id?stage:0}},
   pixel:{buildings:[{id:site.address.id,site:site.id,w:12,d:8,h:6,minX:0,maxX:12,minZ:0,maxZ:8}]}};
 const has=id=>buildings(ctx).some(b=>b.id===id);
 const initialStamp=landscape(ctx);
 assert.ok(!has(p.id)&&!has('plot1')&&!has(site.address.id));
 lot.cuts[1]={planted:null};
 assert.notEqual(landscape(ctx),initialStamp);
 lot.stage='building';lot.use='house';assert.ok(!has(p.id));
 lot.stage='open';plot.stage='open';plot.type='bakery';stage=4;
 assert.ok(has(p.id)&&has('plot1')&&has(site.address.id));
 const developed=landscape(ctx);
 stage=0;assert.notEqual(landscape(ctx),developed);assert.ok(!has(site.address.id));
});
