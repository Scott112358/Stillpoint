import assert from 'node:assert/strict';
import { makeFire } from '../src/pixel/fire.js';
import { FireFx } from '../src/life/firefx.js';

const b = {id:'rise', placeId:'bakery', minX:0, minZ:0, maxX:14, maxZ:14, w:14,d:14,h:9,landmark:{}};
const handle = x => ({o:{x,z:8}, writes:0, set(opts){ this.writes++; Object.assign(this.o, opts); }});
const room = () => ({hs:[handle(0),handle(5),handle(11)], a:1, floor:0});
const r = {b, x:7, z:14, mode:'open', h:{}, int:room(), alpha:0};
const fire = {x:5, z:14, placeId:'bakery', age:40, intensity:1};
const closures = new Map([['bakery',{fire}]]);
const fx = {fires:[fire], closures, closed:id=>closures.has(id)};
const listeners = {}, calls = [];
const ctx = {
  life:{dispatch:{fx}}, bus:{on:(name,fn)=>listeners[name]=fn},
  time:{simDt:0}, pixel:{uniforms:{uSimTime:{value:0}, uGlowK:{value:0}}}
};
const sprites = {asset:key=>key, draw:(key,frame,x)=>calls.push({key,x})};
const view = makeFire(ctx, sprites, {recs:[r]});
function draw(dt=0) {
  ctx.time.simDt = dt;
  calls.length = 0;
  view.update(dt,{W:640,H:640,zoom:1,cam:{x:7,z:7}});
}
const count = prefix => calls.filter(c=>c.key.startsWith('fire:'+prefix)).length;
draw();
assert.ok(count('f:') && count('ash:') && count('sc:'));
assert.ok(r.int.hs.every(h=>h.o.tint < 0xffffff && h.o.glow === 0));
draw();
assert.ok(r.int.hs.every(h=>h.writes===1), 'paused view must not rewrite the room');

Object.assign(fire,{intensity:0, out:true, outT:15});
fx.fires = [];
draw(5);
draw(700);
assert.equal(count('f:'),0);
assert.equal(count('ash:'),5,'closure outlasts the old visual timeout');
r.alpha = 1; r.int = null;
draw();
assert.equal(count('ash:'),0);
assert.ok(count('char'));
r.alpha = 0; r.int = room();
draw();
assert.equal(count('ash:'),5,'re-entering a charred room');
listeners['game:loaded']();
assert.ok(r.int.hs.every(h=>h.o.tint===0xffffff && h.o.glow===1));
draw();
assert.equal(count('ash:'),5,'loading a closed building');
assert.equal(count('puffs'),0);
closures.clear();
draw();
assert.equal(view.list().length,0);
assert.ok(r.int.hs.every(h=>h.o.tint===0xffffff && h.o.glow===1));

b.units = [{x0:0,x1:7},{x0:7,x1:14}];
closures.set('bakery',{fire});
draw();
assert.ok(calls.filter(c=>c.key.includes('ash:')).every(c=>c.x<7));
assert.ok(r.int.hs[1].o.tint < 0xffffff && r.int.hs[2].o.tint===0xffffff);
r.int = {...room(), floor:2};
draw();
assert.equal(count('ash:'),0,'separate upstairs flat');
assert.ok(r.int.hs.every(h=>!h.writes));

// Exercise a real dispatch save/load entirely in memory.
delete b.units;
r.int = room();
ctx.layout = {place:()=>({id:'bakery', x:7,z:7,w:14,d:14})};
ctx.rng = {fork:()=>()=>.5};
ctx.bus.emit = ()=>{};
ctx.time.worldSeconds = 100;
const dispatch = ctx.life.dispatch.fx = new FireFx(ctx);
listeners['game:loaded']();
const incident = dispatch.start(5,14,{placeId:'bakery'});
dispatch.update(20);
draw();
incident.intensity = 0;
dispatch.update(1);
dispatch.update(16);
const slot = JSON.parse(JSON.stringify(dispatch.serialize()));
dispatch.reset();
dispatch.restore(slot);
listeners['game:loaded']();
draw();
assert.equal(count('ash:'),5);
assert.equal(count('f:'),0);
ctx.time.worldSeconds += 4*3600;
dispatch.update(0);
draw();
assert.equal(view.list().length,0);
assert.ok(r.int.hs.every(h=>h.o.tint===0xffffff));
console.log('Fire cutaway, restore, reopening and adjoining homes passed');
