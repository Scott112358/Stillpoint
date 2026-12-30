import test from 'node:test';
import assert from 'node:assert/strict';
import { capabilities, graphicsPass, makeGraphics, modeOf } from '../src/core/graphics.js';
import { graphicsSettings, bindGraphics } from '../src/ui/graphics-settings.js';
import { makeWorldPass } from '../src/pixel/fx/world.js';
import { PixelView } from '../src/pixel/view.js';

function gl(name) {
  return {getExtension(){return {}},getParameter(){return name}};
}
function setup({name='Intel UHD Graphics', preference, query}={}) {
  const saved = new Map([['stillpoint.quality', preference]]);
  const storage = { getItem:k=>saved.get(k), setItem:(k,v)=>saved.set(k,v) };
  let now=performance.now();
  const g=makeGraphics(gl(name), {}, storage, query);
  const changes=[];
  const off=g.onChange(q=>changes.push(q));
  function run(sec, gap, work=5, limit=0, view='street'){
    const end=now+sec*1000;
    while(now<end) g.sample(now+=gap,work,limit,view);
  }
  return {g,saved,storage,run,changes,off,pause(){g.interrupt(now+=60000)}};
}

test('Auto starts conservatively on integrated, mobile, software and unknown devices',()=>{
  for(const [name,quality] of [
    ['Intel UHD','med'],['Mali-G','med'],['Apple GPU','med'],['Qualcomm Adreno','med'],
    ['SwiftShader Device','low'],['Mesa llvmpipe','low'],['NVIDIA RTX','high'],['','med']
  ]) assert.equal(setup({name}).g.quality,quality);
  assert.equal(capabilities(gl('NVIDIA'),{deviceMemory:4}).initial,1);
  assert.equal(makeGraphics(null,{}).quality,'med');
});

test('all stored choices and links survive startup, explicit settings persist without writing frame limits',()=>{
  for(const preference of ['low','med','high','ultra','auto']) {
    const {g,run,storage,saved}=setup({preference});
    assert.equal(g.mode,preference);run(35,62);
    assert.equal(g.mode,preference);
    if(preference!=='auto')assert.equal(g.quality,preference);
    assert(g.setMode('ultra'));
    assert.equal(makeGraphics(gl('SwiftShader'),{},storage).quality,'ultra');
    assert.deepEqual([...saved.keys()],['stillpoint.quality']);
    assert(!g.setMode('wrong'));assert.equal(g.mode,'ultra');
    assert(g.setMode('auto'));assert.equal(g.quality,'med');
  }
  assert.equal(modeOf('medium'),'med');
  assert.equal(setup({query:'high',preference:'low'}).g.mode,'high');
  assert.equal(setup({query:'nonsense',preference:'low'}).g.mode,'low');
  const g=makeGraphics(gl('Intel'),{}, {getItem(){throw 1}, setItem(){throw 2}});
  assert.equal(g.setMode('high'),false);
  assert.equal(g.quality,'high');
});

test('isolated spikes and interrupted samples do not lower quality, sustained pressure does',()=>{
  const {g,run,pause,changes}=setup();
  for(let i=0;i<10;i++){run(3,60);pause()}
  run(2,16);run(.4,390);run(1,18);
  assert.deepEqual(changes,[]);
  run(10,50);
  assert.deepEqual(changes,[0]);
  run(6,16);assert.equal(g.level,0);
  run(14,16);assert.equal(g.level,1);
  run(7,50);assert.equal(g.level,1,'no changes during the cooldown');
  run(7,50);assert.equal(g.level,0);
  run(52,16);assert.equal(g.level,0);
  run(46,16);assert.equal(g.level,1,'retry after 90 seconds');
  run(20,16);assert.equal(g.level,2,'a further promotion needs sustained headroom');
});

test('isolated loading stalls reset evidence but successive sub-2 fps draws can recover',()=>{
  const graphics=setup({name:'NVIDIA'});
  for(let i=0;i<6;i++){
    graphics.run(3,17);
    graphics.run(1,590);
  }
  assert.deepEqual(graphics.changes,[]);
  graphics.run(13,760);
  assert.deepEqual(graphics.changes,[1]);
  graphics.run(15,970);
  assert.deepEqual(graphics.changes,[1,0]);
  graphics.run(21,1000/60);
  assert.equal(graphics.g.level,1);
});

test('30 fps frame cap and the display-rate override are respected',()=>{
  const {g,run,changes,off}=setup();
  run(30,1000/30,22,30);
  assert.deepEqual(changes,[]);
  run(19,1000/30,4,30);
  assert.equal(g.level,2);
  run(60,1000/30,4,30);
  assert.deepEqual(changes,[2]);
  off();run(13,57,22,30);
  assert.equal(g.level,1);assert.deepEqual(changes,[2]);
  const gpu=setup({name:'NVIDIA'});
  gpu.run(18,1000/60,7,60);
  assert.equal(gpu.g.level,3);
});

test('Auto changes active detail without recompiling between Medium, High and Ultra',()=>{
  const world=makeWorldPass({addPass:pass=>pass},1,{});
  const flags={SUN:true,SEA:true,WET:true};
  world.use(flags,true,1,true);
  const adaptive=world.pass;
  for(const level of [2,3,2,1]){
    world.use(flags,true,level,true);
    assert.equal(world.count,1);
    assert.equal(world.pass,adaptive);
    assert.equal(world.pass.uniforms.uDetail.value,level);
    assert.equal(world.pass.enabled,true);
  }
  world.use(flags,true,0,true);
  assert.equal(world.count,2);
  assert.equal(adaptive.enabled,false);
  assert.match(world.pass.fragment,/#define FX_Q 0/);
  world.use(flags,true,1,true);
  assert.equal(world.pass,adaptive);
});

test('the display-colour world shader is independent of the canvas and zoom target',()=>{
  const view=Object.assign(Object.create(PixelView.prototype),{passes:[],U:{}});
  const pass=makeWorldPass({addPass:o=>view.addPass(o)},1,{});
  for(const level of [0,1,2,3]) {
    pass.use({SEA:true,RAIN:true},true,level);
    const m=pass.pass.mat;
    assert.equal(m.isRawShaderMaterial,true);
    assert.match(m.vertexShader,/in vec3 position/);
    assert.match(m.fragmentShader,/precision highp sampler2D/);
  }
  assert(!view.addPass({name:'ordinary',fragment:'',direct:true}).mat.isRawShaderMaterial);
});

test('suspended pages and real clock holds never count as slow frames',()=>{
  const {g}=setup();
  const old=globalThis.document;
  const ctx={graphics:g,ready:true,stats:{renders:20},ui:{gameStarted:true},voyage:{},
    renderer:{},time:{},observer:{},presentation:{limit:0}};
  let t=0;
  const samples=()=>{for(let i=0;i<205;i++)graphicsPass(ctx,t+=69,19,55)};
  try {
    globalThis.document={hidden:false,hasFocus:()=>true};
    for(const [object,key] of [[ctx.ui,'modalOpen'],[ctx.ui,'titleOpen'],[ctx.time,'hold'],
        [ctx.time,'paused'],[ctx.observer,'active'],[ctx.voyage,'moving'],[document,'hidden']]) {
      object[key]=true;samples();object[key]=false;
      assert.equal(g.level,1,key);
    }
    document.hasFocus=()=>false;samples();document.hasFocus=()=>true;
    ctx.stats.renders=19;samples();
    assert.equal(g.level,1);
    ctx.stats.renders=20;samples();
    assert.equal(g.level,0);
  } finally {
    if(old===undefined)delete globalThis.document;else globalThis.document=old;
  }
});

test('settings identify the active level, preserve unrelated URL options and remember explicit choices',()=>{
  const {g,storage}=setup({query:'high'});
  const choice=new EventTarget();
  const status={
    replaceChildren(node){this.text=node.textContent},
    append(text){this.text+=text}
  };
  const controls={querySelector(key){
    if(key==='[data-q]')return choice;
    assert.equal(key,'[data-quality-status]');return status;
  }};
  const held={document:globalThis.document,location:globalThis.location,history:globalThis.history};
  try {
    const state={scene:'street'};
    const page=globalThis.location=new URL('file:///demo/index.html?q=high&seed=42#menu');
    globalThis.document={createElement:()=>({})};
    globalThis.history={state,replaceState(s,title,url){assert.equal(s,state);page.href=url.href}};
    const options=Array.from(graphicsSettings().matchAll(/<option value="(\w+)">/g),m=>m[1]);
    assert.deepEqual(options,['auto','low','med','high','ultra']);
    bindGraphics(controls,g);
    assert.equal(choice.value,'high');
    for (const value of ['auto','ultra','low','med','high']) {
      choice.value=value;
      choice.dispatchEvent(new Event('change'));
      assert.equal(page.href,'file:///demo/index.html?seed=42#menu');
      const reload=makeGraphics(gl('Intel'),{},storage,page.searchParams.get('q'));
      assert.equal(reload.mode,value);
      assert.equal(reload.quality,g.quality);
      const label=({auto:'Medium',med:'Medium',ultra:'Ultra',low:'Low',high:'High'})[value];
      assert(status.text.includes(label));
      assert.match(status.text,/water highlights|simplified reflections|Live water reflections|Sharper reflections/);
      assert.equal(status.text.includes('Auto adjusts'),value==='auto');
    }
  } finally {
    for (const [key,value] of Object.entries(held)) {
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  }
});
