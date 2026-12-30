// Adversarial checks use the same walk and purchase functions as a normal day.
// Only their starting positions / deliberately bad expectations differ.
function classify(r){
 const expected={blocked:'obstructed',prompt:'prompt',receipt:'receipt'}[r.scenario];
 if(r.adversarial&&expected&&r.outcomes.some(e=>e.label==='injected'&&e.data===expected)){
   r.injected=expected;
   if(r.status==='failed'&&r.issue.code===expected)r.status='detected';
 }
 if(r.faults.length&&['detected','inconclusive','passed'].includes(r.status)){
   r.status='failed';r.issue={code:'system',expected:'No runtime faults',actual:r.faults};
 }
}
async function setup(t){
 if(t.scenario==='controls')return 'Unmodified starting location';
 const start=await t.read(()=>{
   const {x,z}=g.world.interiors.cornershop.till;
   g.player.teleport(x,z,Math.PI);
   return {x,z};
 });
 await t.wait(520);
 t.note('Adversarial start',start);
 t.startPoint=start;
 return 'Detector check at Patel’s till.';
}
async function controls(t){
 await t.step('Freeze and resume with Q',async()=>{
   await t.press('q');await t.until(()=>g.time.paused);
   await t.press('q');await t.until(()=>!g.time.paused);
 });
 await t.step('Walk a clear stretch of pavement',async()=>{
   const path=await t.read(seed=>{
     const {x,z}=g.player.position;
     for(const side of [1,-1]){
       const dx=side*(seed%2?1:-1);
       if([.5,1,1.5,2,2.5,3].every(i=>!g.world.blocked(x+i*dx,z,.42)&&
         !g.life.solid.overlaps(x+i*dx,z,.42)&&!g.layout.isOnRoad(x+i*dx,z))){
         return {start:{x,z},goal:{x:x+3*dx,z}};
       }
     }
   },t.seed);
   if(!path)t.defer('No clear pavement next to the starting point');
   await t.nav.walk(path.goal,{radius:.65,label:'Pavement'});
   const end=await t.read(()=>{const {x,z}=g.player.position;return {x,z,clear:!g.world.blocked(x,z,.35)}});
   t.check(end.clear&&Math.hypot(end.x-path.goal.x,end.z-path.goal.z)<=.7,'Walk 3 m and stop on clear pavement',{path,end},'movement');
 });
}
async function blocked(t){
 await t.step('Probe an intentionally solid destination',async()=>{
   const goal=await t.read(({x,z})=>{
     for(let r=1;r<6;r+=.25)for(const [i,j] of [[0,-1],[-1,0],[1,0],[0,1]]){
       const a=x+i*r,b=z+j*r;
       if(g.world.blocked(a,b,0))return {x:a,z:b};
     }
   },t.startPoint);
   if(!goal)t.defer('No obstacle for this detector test',t.startPoint);
   t.note('injected','obstructed');
   await t.nav.walk(goal,{radius:.13,label:'Solid fixture'});
 });
}
async function prompt(t){
 await t.step('Expect the café till inside Patel’s',async()=>{
   await t.nav.walk(t.startPoint,{radius:.6,target:'shop_cornershop',label:'Real counter'});
   t.note('injected','prompt');
   await t.nav.walk(t.startPoint,{radius:.6,target:'shop_cafe',label:'Wrong counter'});
 });
}
async function receipt(t){
 await t.step('Feed a stale till reading to the receipt check',async()=>{
   let first,price;
   const probe={...t,async read(fn,arg){
     const observation=await t.read(fn,arg);
     if(observation?.lines)price=require('./purchases.cjs').choose(observation.lines,['bread','apple','milk'],1,observation.money)?.price;
     if(observation?.till===undefined||observation.wallet===undefined)return observation;
     if(!first){first=observation;return observation}
     t.note('Real receipt before injecting stale observation',observation);
     t.check(require('./purchases.cjs').matches(first,observation,price),'Accurate real receipt before injection',{first,observation,price},'receipt');
     t.note('injected','receipt');
     return {...observation,till:first.till};
   }};
   await require('./purchases.cjs').buy(probe,'cornershop',['bread','apple','milk']);
 });
}
module.exports={setup,controls,blocked,prompt,receipt,classify};
