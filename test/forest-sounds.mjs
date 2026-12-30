import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { parcels } from '../src/core/woodland.js';
import { createLandscape } from '../src/ui/audio/landscape.js';

const p=parcels[0],tree=p.trees[0];
const lot={stage:'open',use:'forestry',cuts:{}};
let work=null;
const ctx={bus,time:{hour:10,day:1,daylight:1},world:{weatherState:{wind:.8}},
  town:{land:new Map([[p.id,lot]]),rural:{forestWork:id=>id===p.id?work:null}}};
const scan=createLandscape(ctx);
function hear(){
  const sounds={};
  scan(tree,(_key,clip,x,z,opts)=>{
    assert.ok(!sounds[clip]);
    sounds[clip]={x,z,...opts};
  });
  return sounds;
}
assert.equal(hear().birds.x,tree.x);
assert.equal(hear().leaves.z,tree.z);
assert.ok(!hear().saw);
work={job:'fell',tree,progress:.2};
assert.ok(!hear().saw);
work.progress=.5;
assert.equal(hear().saw.x,tree.x);
work.job='replant';
lot.cuts[0]={planted:1};
assert.ok(!hear().saw);
assert.notEqual(hear().birds.x,tree.x);
ctx.time.daylight=0;
assert.notEqual(hear().crickets.x,tree.x);
lot.use='sawmill';
work={job:'saw',progress:.6};
assert.equal(hear().saw.room,p.id);
work=null;
assert.ok(!hear().saw);
