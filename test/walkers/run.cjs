const {html,open}=require('./world.cjs');
const {tester,snapshot,problem}=require('./tester.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {help,options,directory,schedule,exitCode,evidence,summaries}=require('./report.cjs');
const free=()=>Math.round(os.freemem()/1048576);
async function perform(source,r,dir,v,signals){
 const t=tester(r);let browser,monitor,timer;
 let fail;
 const stop=new Promise((_,reject)=>{fail=reject});
 stop.catch(()=>{});
 signals.abort=()=>fail(problem('interrupt','User stopped the run',null,'error'));
 const floor=1485;
 const fault=()=>fail(problem('memory','Keep at least '+floor+' MiB free',free(),'error'));
 try{
   if(free()<1895)throw problem('memory','Start above 1895 MiB free',free(),'error');
   browser=await require('playwright').chromium.launch({
    headless:true,handleSIGINT:false,handleSIGTERM:false,timeout:Math.min(30000,v.timeout*1000),args:[
    '--disable-background-networking','--renderer-process-limit=1','--disable-extensions',
    ...(v.pixels?['--enable-unsafe-swiftshader','--num-raster-threads=1']:['--disable-gpu','--disable-software-rasterizer']),
   ]});
   timer=setTimeout(()=>fail(problem('deadline','Finish before '+v.timeout+'s',null,'error')),Math.max(1,v.timeout*1000-(Date.now()-r.start)));
   monitor=setInterval(()=>{r.lowMiB=Math.min(r.lowMiB,free());if(r.lowMiB<floor)fault()},650);
   const play=async()=>{
     await open(browser,source,t,r);
     const mod=r.adversarial||r.scenario==='controls'?require('./probes.cjs')
       :r.scenario==='bus'?require('./bus.cjs')
       :r.scenario==='explore'?require('./explore.cjs')
       :r.scenario==='bakery'?require('./bakery.cjs'):require('./day.cjs');
     t.nav=require('./navigation.cjs').createNavigation(t);
     if(v.capture)t.capture=async number=>{
       if(number>20)return;
       const image=r.id+'-'+String(number).padStart(2,'0')+'.png';
       await t.page.screenshot({path:path.join(dir,image),timeout:5000});
       return image;
     };
     if(mod.setup)r.fixture=(await mod.setup(t))||'Scenario setup';
     r.friend=t.friend?.name;
     if(t.capture){await t.wait(900);r.startImage=await t.capture(0)}
     r.initial=await t.read(snapshot);
     await mod[r.scenario](t);
     if(r.adversarial)throw problem('missed-probe','Detect '+r.scenario+' inconsistency',null);
     t.check(r.steps.length&&r.steps.every(s=>s.done),'Complete all steps',r.steps.length,'plan');
     t.check(!r.faults.length,'Clean game console',r.faults,'system');
     r.end=await t.read(snapshot);
     t.check(r.end.ledger.drift===0,'Ledger conserved',r.end.ledger,'money');
   };
   await Promise.race([play(),stop]);
   r.status='passed';
 }catch(e){
   r.status=e.status||'error';r.issue={code:e.code||'runner',expected:String(e.message).slice(0,800),actual:e.actual};
   if(t.page&&!signals.exit&&!['deadline','memory'].includes(r.issue.code)){
     try{r.end=await Promise.race([t.read(snapshot),t.wait(1800)])}catch{}
     if(v.pixels)try{
       const f=r.id+'.png';
       await t.page.screenshot({path:path.join(dir,f),timeout:3500});r.image=f;
     }catch{}
   }
 }finally{
   clearInterval(monitor);clearTimeout(timer);signals.abort=null;
   if(browser&&!signals.exit&&!['memory','deadline'].includes(r.issue?.code)){
     let limit;
     try{
       const measure=async()=>{
         const cdp=await browser.newBrowserCDPSession();
         const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
         return Math.round(processInfo.reduce((sum,p)=>sum+p.cpuTime,0)*10)/10;
       };
       r.cpuSeconds=await Promise.race([measure(),new Promise(done=>{limit=setTimeout(done,1000)})]);
     }catch{}finally{clearTimeout(limit)}
   }
   await browser?.close().catch(()=>{});
   r.elapsedMs=Date.now()-r.start;
 }
}
async function main(args){
 const v=options(args);
 if(v.help){console.log(help);return}
 const dir=directory(v.out),signals={};
 console.log(dir);
 const run={mode:v.pixels?'pixel':'simulation',planned:v.plans.length*v.repeat,results:[],exit:2};
 const cancel=()=>{signals.exit=true;signals.abort?.()};
 process.on('SIGINT',cancel);process.on('SIGTERM',cancel);
 try{
   const source=await html(v.pixels);
   // The single simulation bundle is complete. Don't keep the compiler
   // and its graph resident alongside each successive browser.
   if(!v.pixels)await require('esbuild').stop();
   for(const task of schedule(v)){
     if(signals.exit)break;
     const r={...task,lowMiB:free(),start:Date.now(),steps:[],events:[],outcomes:[],faults:[],maxRate:1};
     console.log(r.id,r.seed);
     await perform(source,r,dir,v,signals);
     require('./probes.cjs').classify(r);
     fs.writeFileSync(path.join(dir,r.id+'.json'),JSON.stringify(r,null,2));
     run.results.push(evidence(r,v.timeout));
     run.exit=exitCode(run.results,signals.exit);
     if(run.results.length<run.planned&&[0,4].includes(run.exit))run.exit=3;
     summaries(dir,run);
     console.log(r.status,r.issue?.code||'',r.issue?.expected||'',r.elapsedMs+'ms',r.lowMiB+' MiB low');
     if(r.issue?.code==='memory')break;
   }
 }catch(e){
   run.error='Could not finish playtests. '+String(e.message).slice(0,420);
   run.exit=2;summaries(dir,run);throw e;
 }finally{process.off('SIGINT',cancel);process.off('SIGTERM',cancel)}
 process.exitCode=exitCode(run.results,signals.exit);
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=2});
module.exports={options};
