// Run after node build.mjs. Real standalone WebGL, fresh offline profile.
// Optional positional parameter selects another local build in this checkout.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');

async function run(){
 const folder=process.argv[2]||'dist';
 assert(/^dist[\w-]*$/.test(folder));
 const pageURL=pathToFileURL(path.join(__dirname,'..',folder,'index.html'));
 pageURL.search=new URLSearchParams({notitle:1,skipprologue:1,seed:1987,brain:'offline',
   jev:0,q:'low',touch:1,population:84,npcs:24,paintworker:0,time:'11:50',weather:'clear'});
 const enough=()=>os.freemem()/2**30;
 assert(enough()>1.85,'Not enough free memory for the WebGL exercise');
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking',
   '--disable-extensions','--js-flags=--optimize-for-size --max-semi-space-size=3 --max-old-space-size=208']});
 const guard=setInterval(()=>{if(enough()<1.45){console.error('Insufficient free memory');browser.close()}},650);
 try{
   const p=await browser.newPage({offline:true,viewport:{width:722,height:482},serviceWorkers:'block'});
   const errors=[];
   p.on('pageerror',error=>errors.push(error.message));
   p.on('console',line=>{if(/shader error|WebGL.*(error|failed)/i.test(line.text()))errors.push(line.text().slice(0,120))});
   await p.route('**/*',route=>{
     const url=new URL(route.request().url());
     if(['blob:','data:','file:'].includes(url.protocol))return route.continue();
     if(url.host==='fonts.googleapis.com')return route.fulfill({contentType:'text/css',body:''});
     return route.abort();
   });
   const until=fn=>p.waitForFunction(fn,null,{timeout:30000,polling:110});
   await p.goto(pageURL.href,{waitUntil:'domcontentloaded',timeout:60000});
   await until(()=>window.__game?.ready&&__game.ui.gameStarted&&__game.voyage);
   await p.evaluate(()=>{window.g=__game});
   const state=()=>p.evaluate(()=>({
     on:g.voyage.active,n:g.voyage.level,target:g.voyage.target,yaw:g.voyage.fit?.yaw,
     time:g.time.worldSeconds,drift:g.time.extraLived,held:[...g.time.holders],frozen:g.time.paused,
     player:g.player.position.toArray(),bag:g.ui.openPanelName,zoom:g.pixel.zoom,
     waypoint:g.ui.waypoint?.id,control:g.player.controlsEnabled,frames:g.stats.renders,xray:g.pixel.xray
   }));
   const settle=async()=>{
     await until(()=>!g.voyage.moving&&Math.abs(g.voyage.level-g.voyage.target)<.006);
     const frames=await p.evaluate(()=>g.stats.renders);
     await p.waitForFunction(n=>g.stats.renders>n,frames,{timeout:20000,polling:120});
     return state()
   };
   const press=k=>p.keyboard.press(k);
   const first=await state();
   assert(first.control);assert.equal(first.zoom,1);
   // Fractional trackpad input must accumulate. Reverse while the eye is still climbing.
   await p.mouse.move(352,202);await p.mouse.wheel(0,9);
   await until(()=>g.voyage.active);
   const fraction=await settle();assert(fraction.n>0&&fraction.n<.1);
   await p.evaluate(()=>{
     const surface=document.querySelector('.voyage');
     for(const deltaY of [85,120,-100,-60])surface.dispatchEvent(new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true}));
   });
   const near=await settle();
   assert(near.n>fraction.n&&near.n<.5);
   assert.deepEqual(near.held,[]);assert(near.time>first.time);
   // Ordinary controls behind the flight are inert. Overlay wheel cannot
   // change the zoom. A deliberate pinch starts the journey on touch.
   for(const k of ['w','e','f','g','Space','x'])await press(k);
   assert.equal((await state()).xray,first.xray);
   await p.evaluate(()=>document.querySelector('.voyage nav').dispatchEvent(new WheelEvent('wheel',{deltaY:245,bubbles:true})));
   assert.equal((await state()).target,near.n);
   await press('Escape');assert(!(await settle()).on);
   const session=await p.context().newCDPSession(p);
   const pinch=(type,r)=>session.send('Input.dispatchTouchEvent',{type,
      touchPoints:r?[{id:1,x:358-r,y:196},{id:2,x:358+r,y:198}]:[]});
   await pinch('touchStart',153);
   for(const r of [114,76,51,36,27])await pinch('touchMove',r);
   await pinch('touchEnd');
   const lifted=await settle();
   assert(lifted.on&&lifted.n>1.5);
   assert.equal(lifted.waypoint,first.waypoint);
   assert.deepEqual(lifted.player,first.player);
   // Frozen world, normal time-stop drift. Only V contributes a menu hold.
   await press('q');await until(()=>g.time.paused);
   await p.mouse.move(330,203);await p.mouse.down();await p.mouse.move(423,166,{steps:3});await p.mouse.up();
   const orbit=await settle();assert(Math.abs(orbit.yaw-lifted.yaw)>.01);
   await press('v');await until(()=>g.ui.hasModal('bottle'));
   const jar=await state();assert.deepEqual(jar.held,['bottle']);
   await press('v');const back=await settle();
   assert(back.on&&back.frozen);assert.deepEqual(back.held,[]);
   assert.equal(back.time,orbit.time);assert(Math.abs(back.yaw-orbit.yaw)<.02);
   await press('q');await press('Home');await settle();
   await press('i');await until(()=>g.ui.openPanelName==='bag');
   const bag=await state();assert(!bag.on);assert.deepEqual(bag.held,['panel:bag']);
   await p.mouse.wheel(0,112);assert.equal((await state()).zoom,first.zoom);
   await press('Escape');await until(()=>g.player.controlsEnabled);
   await press('-');await until(()=>g.voyage.active);
   await press('m');await until(()=>g.ui.openPanelName==='map');
   assert(!(await state()).on);
   await press('Escape');await until(()=>g.player.controlsEnabled);
   await press('-');await until(()=>g.voyage.active);
   await p.mouse.move(334,205);await p.locator('.voyage [data-to=far]').click();
   const far=await settle();assert(far.on&&far.n>=6&&!far.frozen&&far.time>bag.time);
   await p.evaluate(()=>g.debug.hud.away(true));
   await until(()=>g.ui.pauseKind==='away'&&document.elementFromPoint(360,240)?.closest('.sp-away.on'));
   const away=await state();assert.deepEqual(away.held,['away']);
   await p.mouse.wheel(0,-120);await p.waitForTimeout(250);
   const waiting=await state();assert.equal(waiting.time,away.time);assert.equal(waiting.target,far.target);
   await p.mouse.click(360,240);await p.waitForFunction(t=>g.time.worldSeconds>t,away.time,{timeout:12000});
   const awake=await state();assert(awake.on);assert.deepEqual(awake.held,[]);assert.equal(awake.target,far.target);
   await press('Escape');
   const street=await settle();assert(street.control&&!street.on);
   assert.equal(street.zoom,first.zoom);assert.deepEqual(street.player,first.player);
   assert.deepEqual(street.held,[]);assert.equal(street.waypoint,first.waypoint);
   const zoom=async(key,expected)=>{
     await press(key);const next=await settle();
     if(expected)assert.equal(next.zoom,expected);else assert(next.on);
   };
   // Successive street steps can each finish before the next key press.
   await zoom('=',2);await zoom('=',3);
   await zoom('-',2);await zoom('-',1);await zoom('-');
   await zoom('Escape',3);
   await zoom('-',2);await zoom('-',1);await zoom('-');
   await press('o');await until(()=>g.observer.active);
   await press('Escape');await until(()=>!g.observer.active);
   assert.equal((await settle()).zoom,3);
   await zoom('-',2);await zoom('-',1);await p.waitForTimeout(2350);
   await zoom('-');await zoom('Escape',1);
   assert.deepEqual(await p.evaluate(()=>g.systems.filter(s=>s.sys.failed).map(s=>s.name)),[]);
   assert.deepEqual(errors,[]);
   console.log('Live zoom, reversal, pinch, frozen orbit, Jar, away, Observer and 3× return passed.');
 }finally{clearInterval(guard);await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
