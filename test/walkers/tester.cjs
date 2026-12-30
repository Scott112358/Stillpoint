function problem(code,expected,actual,status='failed'){
 return Object.assign(new Error(expected),{code,actual,status});
}
function snapshot(game=globalThis.g){
 const p=game.player,pos=p.position;
 // Ledger.audit() can reconcile the wallet. Report even transient drift
 // without writing to cash, history, the reserve or the player's journal.
 const wallet=game.debug.econ.E.ledger,town=wallet.townTotal(),total=town+wallet.outside;
 const ledger={town:town/100,outside:wallet.outside/100,grand:total/100,
   expected:wallet.grand/100,drift:(total-wallet.grand)/100};
 return {frame:game.stats.frame,gameSeconds:Math.round(game.time.worldSeconds),paused:game.time.paused,
  at:[pos.x,pos.y,pos.z].map(x=>Math.round(x*100)/100),indoors:game.world.playerIndoors,
  prompts:p.acts.map(a=>a.key+' '+a.label),target:p.promptTarget?.id,
  sitting:!!p.sitting,riding:p.riding?.to,activity:game.activities?.current,
  money:p.stats.money,ledger};
}
function touchCentres(){
 if(g.ui.modalOpen)return {modal:true,buttons:[]};
 const buttons=[];
 for(const el of document.querySelectorAll('.sp-touch.on :is(.sp-tbtn,.sp-stick)')){
   const rect=el.getBoundingClientRect();
   if(!rect.width||!rect.height||getComputedStyle(el).visibility==='hidden')continue;
   const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
   const hit=document.elementFromPoint(x,y);
   buttons.push({name:el.dataset.b||el.textContent.trim()||'stick',x,y,
     clear:!!hit&&el.contains(hit),over:hit?.className||hit?.tagName||'outside screen'});
 }
 return {buttons};
}
function tester(report){
 const t={
  ...report,
  read(fn,arg){return t.page.evaluate(fn,arg)},
  wait(ms){return t.page.waitForTimeout(ms)},
  async until(fn,arg,timeout=5000){
   let h;
   try{h=await t.page.waitForFunction(fn,arg,{timeout})}
   catch(e){
     if(e.name!=='TimeoutError')throw e;
     const a=report.steps.at(-1);
     throw problem('timeout','Response within '+timeout+' ms during '+(a?.label||'setup'),await t.read(snapshot),'error');
   }
   try{return await h.jsonValue()}finally{await h.dispose()}
  },
  note(label,data){
   const event={atMs:Date.now()-report.start,label,data};
   report.events.push(event);
   if(!['keys','stick','starting','clock'].includes(label)&&report.outcomes?.length<80)report.outcomes.push(event);
   if(report.events.length>120)report.events.shift();
  },
  check(ok,expected,actual,code='outcome'){if(!ok)throw problem(code,expected,actual)},
  defer(reason,observed){throw problem('unavailable',reason,observed,'inconclusive')},
  async rate(n){
   if(!Number.isInteger(n)||n<1||n>8)throw Error('Clock rate must be 1..8');
   if(t.pixels)return 1;
   t.note('clock',n);report.maxRate=Math.max(report.maxRate,n);
   return t.read(v=>window.testRate=v,n);
  },
  async hold(input,ms=0){
   const keys=Array.isArray(input)?input:[input];
   const at=await t.read(()=>[g.player.position.x,g.player.position.z,g.time.worldSeconds].map(x=>Math.round(x*100)/100));
   t.note('keys',{keys,ms,at});
   
   try{
    for(const k of keys)await t.page.keyboard.down(k);
    await t.read(ms=>new Promise(done=>{
     const until=performance.now()+ms;
     function poll(){if(performance.now()>=until)done();else requestAnimationFrame(poll)}
     requestAnimationFrame(poll);
    }),ms);
   }finally{for(const k of [...keys].reverse())await t.page.keyboard.up(k)}
  },
  press(key){return t.hold(key,0)},
  async step(label,fn){
   const row={label,from:await t.read(snapshot)};
   report.steps.push(row);t.note('starting',label);
   console.log('  '+label);
   const result=await fn();
   row.to=await t.read(snapshot);
   t.check(row.to.ledger.drift===0,'Ledger conserved',row.to.ledger,'money');
   if(row.to.sitting&&!t.keysOnly){
     await t.wait(200);
     const state=await t.read(touchCentres);
     if(!state.modal){
       t.note('Touch controls',state);
       const blocked=state.buttons.filter(b=>!b.clear);
       t.check(!blocked.length,'Each visible touch control should receive taps at its centre',{blocked},'touch');
     }
   }
   row.done=true;
   if(t.capture)row.image=await t.capture(report.steps.length);
   return result;
  },
  bus(){return require('./bus.cjs').bus(t)}
 };
 return t;
}
module.exports={problem,tester,snapshot};
