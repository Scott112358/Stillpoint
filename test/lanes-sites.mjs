import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/core/layout.js';
import { paintBase } from '../src/ui/mapart.js';

test('proposed east cottages stay plots until built and actual station offices have roofs',()=>{
  const {id,address:a}=L.HOUSING_SITES.find(p=>p.kind==='cottage');
  const office={x:-71,z:-116,w:16,d:16};
  const site={minX:a.x-6,maxX:a.x+6,minZ:a.z-6,maxZ:a.z+6,w:12,d:12,site:id};
  const colours=(stage,p)=>{
    const seen=[];
    const g=new Proxy({roundRect(x,z,w,d){
      if(Math.abs(x+w/2-p.x)<.1&&Math.abs(z+d/2-p.z)<.1)seen.push(this.fillStyle);
    }},{get(o,k){return o[k]??(()=>({addColorStop(){}}));}});
    const ctx={layout:L,world:{W:{stationRooms:[office]}},pixel:{buildings:[site]},town:{council:{stage:()=>stage}}};
    paintBase(g,L,{X:x=>270+x,Z:z=>210+z,s:1},540,520,{ctx});
    return seen;
  };
  assert.deepEqual(colours(0,a),['#4a6848']);
  assert.deepEqual(colours(2,a),['#82735a']);
  assert.deepEqual(colours(4,a),['#bb9170']);
  assert.ok(colours(0,office).includes('#8b999c'));
});
