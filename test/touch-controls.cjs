// Isolated native controls, without a game, network, save or simulation.
const { chromium } = require('playwright');
const { buildSync } = require('esbuild');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const src = path.resolve(__dirname, '../src');
const style = fs.readFileSync(path.join(src, 'index.template.html'), 'utf8').match(/<style>[\s\S]*?<\/style>/)[0];
const script = buildSync({bundle:true, write:false, stdin:{resolveDir:path.join(src,'ui'), contents:`
  import { CSS } from './css.js';
  import { CSS2 } from './css-r2.js';
  import { CSS_SETTINGS } from './css-settings.js';
  import { createOverlays } from './overlays.js';
  import { createMinimap } from './minimap.js';
  import { createHud } from './hud.js';
  import { createTips } from './tips.js';
  import { TOUCH_CSS, createInput } from '../player/input.js';
  document.head.appendChild(document.createElement('style')).textContent = TOUCH_CSS + CSS + CSS2 + CSS_SETTINGS;
  const root = document.querySelector('#ui-root');
  const log = window.actions = [];
  const ui = {gameStarted:true, activeQuest:()=>null, openPanel:id=>log.push(id)};
  const player = {pressAction:key=>log.push(key), stats:{energy:90, hunger:60, mood:70, money:33.5}};
  const ctx = {player, layout:{}, ready:true, debug:{}, onResize:[], bus:{on(){},emit(){}},
    settings:{get:k=>k==='tips'||k==='hints'||k==='subtitles', set(){}}, keys:{codes:()=>[], match:()=>false, label:id=>id==='pause'?'Q':undefined},
    renderer:{domElement:document.createElement('canvas')}, params:new URLSearchParams(),
    wellbeing:{status:()=>({health:100,water:65,cleanliness:90,nutrition:60})},
    time:{paused:false, hold:false, holders:[], clockString:()=>'11:52', weekday:'Monday', day:1,
      ageYears:24, livedYears:24, livedSeconds:757000000, driftSeconds:0, hour:11}};
  const input = window.input = createInput(ctx,player);
  root.querySelector('.sp-stick')?.addEventListener('pointerdown',()=>window.stickX=input.axes().x);
  const hud = createHud(ctx,ui,root);
  window.tickHud=()=>hud.update(1);
  ui.setHudVisible(true);
  hud.update(1);
  const overlays = createOverlays(ctx,ui,root);
  window.stopClock = () => {
    Object.assign(ctx.time,{paused:true,currentPauseReal:2});
    hud.update(1);
    ui.subtitle('The world holds its breath for you.',60);
  };
  const mm = window.mm = createMinimap(ctx,ui,root);
  mm.api.el.classList.remove('off');
  createTips(ctx,ui,root);
  window.show = dock => {
    const actions = ['Stand up','Talk to Olwen','Give Olwen an item'].map((label,i)=>({key:'EFG'[i],label}));
    ctx.pixel = {project:()=>({visible:true,x:0,y:innerHeight-110})};
    ui.prompt(actions,{x:1,y:0,z:1},{dock});
    input.setTouchActions(actions);
    overlays.update();
    ctx.debug.tips.show('stop');
  };
`}}).outputFiles[0].text;

function centres() {
  const controls = '.sp-stick,.sp-tbtn,.sp-act,.sp-mm-btn,.sp-mm canvas,.sp-pausebtn,.sp-village,.sp-clockcard';
  return Array.from(document.querySelectorAll(controls), el => {
    const r = el.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
    const hit = document.elementFromPoint(x,y);
    const key = el.dataset.b || el.querySelector('kbd')?.textContent || el.className || 'map';
    return { key,x,y, blocked:el.contains(hit) ? null : hit?.closest(controls)?.textContent || hit?.tagName || 'outside' };
  });
}

async function run() {
  const browser = await chromium.launch({headless:true});
  try {
    for (const hasTouch of [true,false]) {
      const page = await browser.newPage({hasTouch});
      await page.setContent(style+'<div id="ui-root"></div>');
      await page.addScriptTag({content:script});
      assert.equal(await page.evaluate(()=>input.touchOn),hasTouch);
      assert.deepEqual(await page.evaluate(()=>{
        const holder=document.querySelector('#ui-root');
        const bubbles=document.createElement('div'),dialogue=document.createElement('div');
        bubbles.className='npcb-root';dialogue.className='sp-dlg';holder.append(bubbles,dialogue);
        const sequence=[false,true,false].map(active=>{
          dialogue.classList.toggle('on',active);
          return getComputedStyle(bubbles).display==='none';
        });
        bubbles.remove();dialogue.remove();return sequence;
      }),[false,true,false]);
      if(hasTouch){
        const stick=page.locator('.sp-stick');
        await stick.evaluate(el=>el.addEventListener('pointerdown',e=>window.stickId=e.pointerId));
        const box=await stick.boundingBox();
        const x=box.x+box.width/2,y=box.y+box.height/2;
        await page.mouse.move(x+32,y);await page.mouse.down();
        await page.mouse.move(x+36,y);
        assert.ok(await page.evaluate(()=>input.axes().x>.5));
        await stick.evaluate(el=>el.releasePointerCapture(stickId));
        await page.mouse.move(x+38,y);
        assert.equal(await page.evaluate(()=>input.axes().x),0);
        await page.mouse.up();
        await page.mouse.move(x,y);await page.mouse.down();
        await page.evaluate(()=>input.clear());
        await page.mouse.move(x+34,y);
        assert.equal(await page.evaluate(()=>input.axes().x),0);
        await page.mouse.up();
        await page.mouse.down();
        await page.keyboard.down('Space');
        assert.ok(await page.evaluate(()=>input.axes().x>.5));
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
        assert.deepEqual(await page.evaluate(()=>[input.axes().x,input.consumeJump()]),[0,false]);
        await page.mouse.up();await page.keyboard.up('Space');
      }
      if (!hasTouch) {
        await page.evaluate(()=>show(true));
        assert.equal(await page.locator('.sp-touch').count(),0);
        for (const key of 'EFG') await page.keyboard.press(key);
        assert.deepEqual(await page.evaluate(()=>actions),['E','F','G']);
        assert.ok(await page.locator('.sp-hints').isVisible());
        await checkPause(page,hasTouch);
        await page.close();
        continue;
      }
      for (const [width,height] of [[832,554],[790,510],[1280,720],[640,360],[390,844],[360,640]]) {
        await page.setViewportSize({width,height});
        for (const dock of [true,false]) {
          await page.evaluate(showDock=>window.show(showDock),dock);
          await page.evaluate(()=>document.getAnimations().forEach(a=>{ if (a.effect.getTiming().iterations===1) a.finish(); }));
          const points = await page.evaluate(centres);
          assert.equal(points.length,14);
          assert.deepEqual(points.filter(p=>p.blocked),[],JSON.stringify({width,height,dock,points}));
          assert.ok(!await page.locator('.sp-hints').isVisible());
          if (!dock) continue;
          const tap = key => {
            const {x,y} = points.find(p=>p.key===key);
            return page.touchscreen.tap(x,y);
          };
          const before = await page.evaluate(()=>{actions.length=0; return {run:input.st.sprintToggle,zoom:mm.api.zoomIndex}});
          const stick = points.find(p=>p.key==='sp-stick');
          await page.touchscreen.tap(stick.x+42,stick.y);
          assert.ok(await page.evaluate(()=>window.stickX>.7 && input.axes().x===0));
          for (const key of ['sprint','jump','E','F','G','map','sp-mm-btn']) await tap(key);
          assert.deepEqual(await page.evaluate(()=>({actions,run:input.st.sprintToggle,jump:input.consumeJump(),zoom:mm.api.zoomIndex})),
            {actions:['E','F','G','map'],run:!before.run,jump:true,zoom:(before.zoom+1)%3});
        }
      }
      await checkPause(page,hasTouch);
      await page.close();
    }
    console.log('Touch controls, prompts, map and keyboard passed');
  } finally { await browser.close(); }
}
async function checkPause(page,hasTouch){
  await page.evaluate(()=>stopClock());
  const failures=[];
  for(const [width,height] of [[640,360],[560,374],[424,300],[360,300],[790,510]]){
    await page.setViewportSize({width,height});
    const clashes=await page.evaluate(()=>{
      tickHud();
      document.getAnimations().forEach(a=>{if(a.effect.getTiming().iterations===1)a.finish()});
      const read=sel=>Array.from(document.querySelectorAll(sel),el=>[el.className,el.getBoundingClientRect()]);
      const controls=read('.sp-village,.sp-mm,.sp-tbtn,.sp-stick');
      const labels=read('.sp-prompt.on .sp-act,.sp-sub.on,.sp-pf-cap');
      if(labels.length!==5)return ['missing prompt or clock'];
      const issues=[];
      for(const [name,r] of labels){
        if(r.x<0||r.y<0||r.bottom>innerHeight||r.right>innerWidth)issues.push(name+' clipped');
        for(const [what,q] of controls)if(Math.min(r.bottom,q.bottom)>Math.max(r.top,q.top)&&
          Math.min(r.right,q.right)>Math.max(r.left,q.left))issues.push(name+' over '+what+' '+[r.x,r.y,r.width,r.height,q.x,q.y,q.width,q.height].map(Math.round));
        controls.push([name,r]);
      }
      return issues;
    });
    if(clashes.length)failures.push({hasTouch,width,height,clashes});
  }
  assert.deepEqual(failures,[],JSON.stringify(failures));
}
run().catch(e=>{console.error(e);process.exitCode=1});
