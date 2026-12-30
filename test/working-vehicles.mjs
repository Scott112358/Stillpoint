import assert from 'node:assert/strict';
import { drawWorkingVehicles } from '../src/pixel/working-vehicles.js';
import { westLane } from '../src/pixel/countryside.js';
import { parked } from '../src/core/countryside.js';

const original=globalThis.OffscreenCanvas;
globalThis.OffscreenCanvas=class {
  getContext(){return {
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:im=>{this.pixels=new Uint32Array(im.data.buffer);},
  };}
};

try{
  const v={id:'a',kind:'tractor',x:-235,z:-20,yaw:0,driver:'dale',moving:true,job:'harvest'};
  const ctx={town:{rural:{vehicles:()=>[v]}},npcs:new Map([['dale',{look:{hair:'short',skin:'#cd9166'}}]])};
  const cache=new Map(), seen=[];
  const S={
    asset(key,fn){
      if(!cache.has(key)){
        const a=fn();
        assert(a.canvas.pixels.some(Boolean),key);
        cache.set(key,a);
      }
      return key;
    },
    draw(key,frame,x,y,z,o){seen.push({key,frame,x,y,z,...o});}
  };
  assert.equal(drawWorkingVehicles({},S,()=>true,0),0);
  assert.equal(drawWorkingVehicles(ctx,S,()=>false,0),0);
  assert.equal(cache.size,0);
  const draw=t=>{
    seen.length=0;
    assert.equal(drawWorkingVehicles(ctx,S,()=>true,t),1);
    return seen[0];
  };
  const has=prefix=>seen.find(p=>p.key.startsWith(prefix));
  assert.equal(draw(0).frame,0);
  assert.equal(draw(.12).frame,1);
  assert(has('west:driver:dale:0:down'));
  assert(has('west:chaff'));
  assert(has('veh:west:tool').z<v.z);
  assert(has('veh:west:tool').key.endsWith('true'));
  v.job='allotments_sow';
  v.yaw=Math.PI/2;
  draw(.12);
  assert(has('veh:west:tool').x<v.x);
  assert(has('veh:west:tool').key.endsWith('false'));
  assert(has('west:driver:dale:0:right'));
  v.z=33;
  draw(.12);
  assert(!has('west:chaff'));
  v.broken=true;
  assert.equal(draw(.12).frame,0);
  assert(has('west:repair'));
  Object.assign(v,{broken:false,moving:false,driver:null});
  assert.equal(draw(.12).glow,0);
  assert(!has('west:driver'));
  assert(!has('west:repair'));

  // Every heading must render both wheel phases and a separate lamp mask.
  for(const kind of ['tractor','van','flatbed']){
    Object.assign(v,{kind,moving:true,driver:'dale'});
    for(let d=0;d<8;d++){
      v.yaw=Math.PI-d*Math.PI/4;
      v.loaded=false;
      const a=cache.get(draw(0).key);
      assert.equal(a.dir,d);
      assert(a.glow.pixels.some(Boolean),kind+d+' lamps');
      const pixels=a.canvas.pixels;
      assert(pixels.some((c,i)=>i%a.w<a.fw&&c!==pixels[i+a.fw]),kind+d+' motion');
      v.loaded=true;
      const b=cache.get(draw(.12).key);
      if(kind==='van'||kind==='flatbed')assert.notDeepEqual(pixels,b.canvas.pixels);
      else assert.equal(a,b);
    }
  }
  const size=cache.size;
  for(let i=0;i<500;i++){
    Object.assign(v,{yaw:Math.sin(i)*Math.PI,id:i,progress:i/500});
    draw(i/12);
  }
  assert.equal(cache.size,size);
  seen.length=0;
  westLane(ctx,S)(0,-220,0,55,170);
  const parkedAt=([x,z])=>seen.some(p=>p.key.startsWith('west:tractor:')&&p.x===x&&p.z===z);
  assert(parkedAt(parked[0])&&parkedAt(parked[1]));
  assert(!parkedAt([-211,33]));
}finally{
  if(original)globalThis.OffscreenCanvas=original;
  else delete globalThis.OffscreenCanvas;
}
console.log('Working vehicles, drivers, headings, cargo, tools, effects and parking passed');
