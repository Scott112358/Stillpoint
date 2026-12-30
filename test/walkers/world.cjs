// This test bundles only the simulation in memory. A fresh context intercepts the
// one HTML request. There is no server, disk profile, AI service or user data.
const fs=require('node:fs'),path=require('node:path');
const {cutaway}=require('./visibility.cjs');
const root=path.resolve(__dirname,'../..');
async function html(pixels) {
 if(pixels) return fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
 const esbuild=require('esbuild');
 const {outputFiles}=await esbuild.build({
   absWorkingDir:root,entryPoints:['src/main.js'],target:'es2022',format:'iife',bundle:true,minify:true,
   write:false,legalComments:'none',loader:{'.glsl':'text','.txt':'text'},
   define:{__SP_CLIPS__:'{}',__SP_PAINT_WORKER__:'""'},
   plugins:[{name:'omit-painting',setup(b){
     b.onLoad({filter:/[\\/]src[\\/]main\.js$/},({path:file})=>({
       resolveDir:path.dirname(file),
       contents:fs.readFileSync(file,'utf8').replace(/new THREE\.WebGLRenderer\([^\n]*?\);/,
         "({domElement:document.createElement('canvas'),getContext:()=>null,setSize(){},setPixelRatio(){},getPixelRatio:()=>1});")
     }));
     b.onLoad({filter:/[\\/]pixel[\\/]index\.js$/},()=>({
       resolveDir:path.join(root,'src','pixel'),
       contents:"import {hospitalArea} from '../core/hospital-plan.js';import {collectBuildings} from './statics.js';import {makeRooms} from './rooms.js';export async function init(ctx){const recs=collectBuildings(ctx).map(b=>({b,h:true}));ctx.rooms=makeRooms(ctx,recs);ctx.renderFrame=()=>{};ctx.pixel={statics:{recs},view:{r:{getPixelRatio:()=>1}},zoom:2,controls:{pinTo(){}},setZoom(){},project:()=>({visible:false})};return {update(dt){ctx.rooms.update();("+cutaway.toString()+")(ctx,recs,dt,hospitalArea)}};}"
     }));
   }}]
 });
 const tpl=fs.readFileSync(path.join(root,'src/index.template.html'),'utf8');

 const js=outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
 return tpl.replace('/*__GAME_JS__*/',()=>js);
}

// Only the simulation fixture supports accelerated waits. Present extra short
// frames to the usual game loop. Timers and Playwright timeouts stay real.
function clock(){
 const native=requestAnimationFrame.bind(window);
 let extra=0,last=performance.now();
 window.testRate=1;
 window.requestAnimationFrame=cb=>native(now=>{
   if(now!==last) {
     const dt=Math.max(0,Math.min(now-last,50));
     last=now;
     const rate=window.testRate;
     if(rate>1){
       const step=dt;
       let next;
       const schedule=window.requestAnimationFrame;
       window.requestAnimationFrame=fn=>{if(fn===cb){next=fn;return 0;}return schedule(fn)};
       try{
         cb(now+extra);
         for(let i=1;i<rate&&next;i++){next=null;extra+=step;cb(now+extra);}
       }finally{window.requestAnimationFrame=schedule;}
       if(next)schedule(next);
       return;
     }
   }
   cb(now+extra);
 });
}
async function open(browser,source,t,report){
 const {pixels,seed}=t;
 const p=t.page=await browser.newPage({viewport:{width:832,height:554},offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(9000);
 const error=text=>{if(report.faults.length<6)report.faults.push(text.slice(0,300));};
 p.on('pageerror',e=>error(e.message));
 p.on('console',m=>{if(m.type()==='error'&&/^\[|Error:|shader|boot failed/i.test(m.text()))error(m.text())});
 const url='https://walkers.invalid/?'+new URLSearchParams({population:t.population,seed,touch:t.keysOnly?0:1,brain:'offline',jev:0,mindsio:0,notitle:1,skipprologue:1,time:t.time||'11:45',weather:t.scenario==='bakery'?'rain':'clear',q:'low'});
 await p.route('**/*',r=>{
   const u=r.request().url();
   if(u===url)return r.fulfill({contentType:'text/html',body:source});
   if(u.startsWith('https://fonts.googleapis.com/'))return r.fulfill({contentType:'text/css',body:''});
   if(/^(blob|data):/.test(u))return r.continue();
   return r.abort();
 });
 if(!pixels)await p.addInitScript(clock);
 await p.goto(url,{timeout:60000});
 await p.waitForFunction(()=>window.__game?.ready,null,{timeout:60000});
 await p.evaluate(()=>{window.g=window.__game});
 // The founding capacity can include vacant places after a day-one loss.
 report.roster=await p.evaluate(()=>({setting:g.villageSize,actors:g.npcs.list.length,
   story:g.npcs.list.filter(n=>n.role==='story').length,capacity:g.debug.econ.E.ledger.capacity,
   young:g.generations?.s?.young?.length,farewells:g.generations?.s?.memorial?.length||0}));
 report.count=report.roster.actors;
 t.check(report.roster.setting===t.population&&report.roster.capacity===t.population-1&&
   report.count>report.roster.story&&report.count+report.roster.farewells===t.population,
   'Load requested village size and founding cash capacity',report.roster,'population');
 const failed=await p.evaluate(()=>g.systems.filter(v=>v.sys.failed).map(v=>v.name));
 t.check(!failed.length,'All game systems ready',failed,'system');
}
module.exports={html,open,root};
