// Isolate the actual HUD from rendering, saved games and the simulation.
const { chromium } = require('playwright');
const { buildSync } = require('esbuild');
const assert = require('node:assert/strict');
const path = require('node:path');

async function run() {
  const { outputFiles } = buildSync({ bundle:true, write:false, stdin:{
    resolveDir:path.resolve(__dirname,'../src/ui'), contents:`
      import { CSS } from './css.js';
      import { CSS_SETTINGS } from './css-settings.js';
      import { createHud } from './hud.js';
      import { registerVillage } from './village.js';
      import { createTips } from './tips.js';
      document.head.appendChild(document.createElement('style')).textContent = CSS + CSS_SETTINGS;
      const stats = {energy:93.918552, hunger:57.1, mood:71.51, money:134.02};
      const readings = {health:100, water:37.1, cleanliness:84.9, nutrition:66.7};
      const ctx = {player:{stats}, wellbeing:{status:()=>readings}, debug:{}, onResize:[],
        time:{paused:false,hold:false,holders:[],clockString:()=>'11:33',weekday:'Thursday',day:21,
          ageYears:24,livedYears:24.005,livedSeconds:757000000,driftSeconds:0,hour:11},
        settings:{get:()=>false}, keys:{label:id=>id==='village'?'R':undefined}, bus:{on(){}}};
      const ui = {gameStarted:true,activeQuest:()=>null,openPanel:id=>window.panel=id};
      const hud = createHud(ctx,ui,document.querySelector('#ui-root'));
      ui.setHudVisible(true);
      hud.update(1);
      window.checkAge = paused => {
        const livedSeconds=((123*365+364)*24+23)*3600+59*60;
        Object.assign(ctx.time,{paused,ageYears:104,livedSeconds,livedYears:livedSeconds/(365*86400)});
        hud.update(1);
      };
      window.villageCheck = () => {
        const root = document.querySelector('#ui-root');
        ctx.justice = {status:()=>({cases:[]}), cases:()=>[]};
        ctx.npcs = {list:[]};
        ctx.ready = true;
        const settings = {tips:true};
        ctx.settings = {get:k=>settings[k], set:(k,v)=>settings[k]=v};
        ctx.bus.emit = ()=>{};
        createTips(ctx,ui,root);
        ctx.debug.tips.show('stop');
        const tip = root.querySelector('.sp-tip');
        const visible = () => !!tip.getClientRects().length;
        const before = visible();
        ui.modalOpen = true;
        ui.suspendTip();
        const during = visible();
        ctx.debug.tips.tick();
        registerVillage(ctx,ui,(id,d)=>{
          if(id!=='village') return;
          d.body = root.appendChild(document.createElement('div'));
          d.render();
        });
        ui.modalOpen = false;
        ctx.debug.tips.tick();
        return {before,during,after:visible(),energy:stats.energy,
          labels:[...root.querySelectorAll('.vl-vitals small')].map(e=>e.textContent)};
      };
      window.change = () => { stats.hunger=12; readings.water=9; hud.update(1); };
    `
  }});
  const browser = await chromium.launch({args:['--disable-gpu']});
  try {
    const page = await browser.newPage();
    page.on('pageerror', e=>{throw e;});
    await page.setContent('<body style="background:#486362"><div id="ui-root"></div></body>');
    await page.addScriptTag({content:outputFiles[0].text});
    assert.deepEqual(await page.locator('.sp-village .tip').allTextContents(),
      ['Energy94%','Food57%','Mood72%','Health100%','Water37%','Cleanliness85%']);
    assert.equal(await page.locator('[data-f=lifeTitle]').textContent(),'Village life · R');
    for (const width of [1366,1200,1024,800,761,720,390,360,320]) {
      await page.setViewportSize({width,height:768});
      for (const scale of [1,1.3]) {
        await page.evaluate(z=>document.documentElement.style.setProperty('--sp-zh',z),scale);
        const bounds = await page.evaluate(()=>{
          const boxes = [...document.querySelectorAll('.sp-clockcard,.sp-clocks,.sp-village,.sp-trrow')];
          return boxes.map(e=>e.getBoundingClientRect().toJSON());
        });
        for (const [i,a] of bounds.entries()) {
          assert(a.left>=0 && a.right<=width,JSON.stringify({width,scale,i,a}));
          for (const b of bounds.slice(i+1))
            assert(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top,JSON.stringify({width,scale,i,a,b}));
        }
        if (scale===1 && [1366,390].includes(width)) {
          if (width===390) await page.evaluate(()=>window.change());
          await page.locator('.sp-ring').first().hover();
          await page.waitForTimeout(550);
          assert.equal(await page.locator('.tip').first().evaluate(e=>getComputedStyle(e).opacity),'1');
          if (process.env.SHOTS) await page.screenshot({path:path.join(process.env.SHOTS,'needs-'+width+'.png'),clip:{x:0,y:0,width,height:260}});
        }
      }
    }
    assert.deepEqual(await page.locator('.sp-ring.low .lo').allTextContents(),['HUNGRY','THIRSTY']);
    await page.locator('.sp-ring').last().click({timeout:2000});
    assert.equal(await page.evaluate(()=>window.panel),'village');
    await page.addStyleTag({content:'.sp-lived-detail,.sp-clocks{transition:none!important}'});
    for(const [width,height] of [[790,510],[320,480],[390,844],[880,510],[881,510],[1366,768]]) {
      await page.setViewportSize({width,height});
      for(const scale of [1,1.3]) for(const paused of [true,false]){
        const result=await page.evaluate(({scale,paused})=>{
          document.documentElement.style.setProperty('--sp-zh',scale);
          window.checkAge(paused);
          const detail=document.querySelector('.sp-lived-detail');
          const boxes=[...document.querySelectorAll('.sp-clockcard,.sp-clocks,.sp-village,.sp-trrow')].map(e=>e.getBoundingClientRect());
          const clear=boxes.every((a,i)=>a.left>=0&&a.right<=innerWidth&&a.top>=0&&a.bottom<=innerHeight&&
            boxes.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top));
          return {clear,visible:detail.clientHeight>0,
            fits:detail.scrollWidth<=detail.clientWidth&&detail.scrollHeight<=detail.clientHeight,
            values:[...detail.querySelectorAll('b')].map(e=>e.textContent)};
        },{scale,paused});
        const label=JSON.stringify({width,height,scale,paused,result});
        assert(result.clear&&result.visible===paused,label);
        if(paused){
          assert(result.fits,label);
          assert.deepEqual(result.values,['123','364','23','59']);
          if(process.env.SHOTS&&scale===1.3)await page.screenshot({path:path.join(process.env.SHOTS,'age-'+width+'.png')});
        }
      }
    }
    assert.deepEqual(await page.evaluate(()=>window.villageCheck()),{
      before:true,during:false,after:true,energy:93.918552,
      labels:['94%','12%','72%','100%','9%','85%','67%']
    });
    console.log('PASS six readings, warnings, tooltips, key, opening and HUD bounds');
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
