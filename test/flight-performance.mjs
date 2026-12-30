import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { streetBand } from '../src/ui/terrarium/voyage.js';
import { batch } from '../src/ui/terrarium/craft.js';
import { InteractRegistry } from '../src/core/interact.js';
import { Atlas } from '../src/pixel/atlas.js';

test('buildings retain their pivot, shadow and illuminated window after trimming empty borders',()=>{
  const atlas=new Atlas();
  const pixels=(points)=>{
    const d=new ArrayBuffer(48*56*4),bytes=new Uint8Array(d);
    for(const [x,y] of points)bytes[4*(y*48+x)+3]=255;
    return {__cv:true,w:48,h:56,d};
  };
  const a=atlas.asset('bld:inn',{canvas:pixels([[3,7],[34,39],[22,19]]),glow:pixels([[22,19]]),ax:24,ay:41},'inn');
  const p=a.frames[0].parts[0];
  assert.deepEqual([a.w,a.h,p.w,p.h,p.ax,p.ay],[48,56,32,33,21,34]);
  assert.deepEqual([p.originalH,p.originalAy,p.gox,p.goy,p.gw,p.gh],[56,41,19,12,1,1]);
});

test('the street crop covers the requested view at each zoom, including the first wheel notch',()=>{
  for(const [W,H] of [[390,844],[832,554],[1280,720],[1920,1080],[2560,1440]]){
    const view={W,H},targets=new Set();
    const {span}=streetBand(view,0);
    assert.ok(span>0);
    for(let i=0;i<=500;i++){
      const n=i*span/500;
      const {native}=streetBand(view,n);
      assert.ok(native<=2**-n+1e-9);
      targets.add(native);
    }
    assert.ok(targets.size<=3);
    if(W===832)assert.ok(W/streetBand(view,.55).native<1240);
  }
});

test('dense woodland batches keep all faces, indices, normals and detail ordering',()=>{
  const s=batch(),root=new Group();
  s.detail(true);
  s.face('#ffffff',[0,0,0],[1,0,0],[0,1,0]);
  s.detail(false);
  for(let i=0;i<2800;i++)s.box('#df9ade',i,0,0,1,1,1);
  const {geometry:g}=s.finish(root);
  assert.equal(g.userData.coarse,2800*36);
  assert.equal(g.attributes.position.count,2800*24+3);
  assert.equal(g.attributes.normal.count,g.attributes.position.count);
  assert.equal(g.attributes.color.count,g.attributes.position.count);
  assert.equal(g.index.array.at(-5),g.attributes.position.count-2);
  assert.deepEqual([...g.index.array.slice(-3)],[0,1,2]);
});

test('interaction culling keeps the exact radius boundary and priority order',()=>{
  const a=new InteractRegistry();
  for(const [id,x,z,priority] of [['far',5.001,0,50],['near',1,0,0],['edge',3,4,4]]){
    a.register({id,radius:5,priority,getPosition:v=>v.set(x,0,z),actions:()=>[{}]});
  }
  const result=a.nearest({}, {x:0,y:0,z:0});
  assert.equal(result.item.id,'edge');
  assert.equal(result.distance,5);
});
