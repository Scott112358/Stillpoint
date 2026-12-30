// Isolated game with browser-only saves. Omit the world renderer and the
// character sprite only. Input, title, creator, save/load and menu code are real.
const { chromium } = require('playwright');
const { html } = require('./walkers/world.cjs');
const assert = require('node:assert/strict');

async function run() {
  const source = await html(false);
  const browser = await chromium.launch({headless:true});
  try {
    const p = await browser.newPage({viewport:{width:1280,height:720},hasTouch:true,offline:true,serviceWorkers:'block'});
    const url = 'https://village.invalid/?population=84&brain=offline&jev=0&mindsio=0&skipprologue=1&q=low';
    const errors = [];
    p.on('pageerror', e=>{errors.push(e.message); console.error(e.message)});
    p.setDefaultTimeout(15000);
    await p.route('**/*',r=>r.request().url()===url ? r.fulfill({contentType:'text/html',body:source})
      : r.fulfill({status:404,body:''}));
    const ready = async () => {
      await p.waitForFunction(()=>window.__game?.ready);
      await p.evaluate(()=>{
        window.g=window.__game;
        g.pixel.creatorPreview=()=>({focus(){},setLook(){},tick(){},dispose(){}});
      });
    };
    const field = p.locator('#vn-input'), start = p.locator('.sp-title [data-a=new]');
    const enter = async name => {
      await field.fill(name);
      await field.press('Enter');
      const kick = p.locator('.cr-root.on .cr-kick bdi');
      await kick.waitFor();
      assert.equal(await kick.textContent(),name.trim()||'Merrowby');
      await p.locator('.cr-root.on .cr-go').click();
      await p.waitForFunction(()=>g.ui.gameStarted);
      assert.equal(await p.evaluate(()=>g.villageName),name.trim()||'Merrowby');
      assert.equal(await p.locator('#ui-root img[onerror]').count(),0);
    };
    await p.goto(url);
    await ready();
    await start.click();
    await field.fill('🏞️'.repeat(33));
    await field.press('Enter');
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    await field.press('Escape');
    await start.tap();
    assert.equal(await field.inputValue(),'');
    await field.fill('Abandoned village');
    await field.press('Enter');
    await p.locator('.cr-root.on [data-a=cancel]').click();
    await start.tap();
    assert.equal(await field.inputValue(),'');
    const first = '梅の森 🌱 & Cwm Dŵr';
    for(const [width,height] of [[1280,720],[832,554],[390,844],[360,640],[640,360]]) {
      await p.setViewportSize({width,height});
      await field.fill(first);
      assert.equal(await p.locator('.sp-touch').isVisible(),false);
      const r = await p.locator('.vn-actions [type=submit]').boundingBox();
      assert.ok(r.y>=0 && r.y+r.height<=height && r.x+r.width<=width,JSON.stringify({width,height,r}));
      for(const b of await p.locator('.vn-actions button').all()) await b.tap({trial:true});
      if (process.argv[2]) await p.screenshot({path:process.argv[2]+'/'+width+'.png'});
    }
    await p.setViewportSize({width:1280,height:720});
    await enter(first);
    const index = await p.evaluate(()=>g.library.get(g.library.index).title);
    assert.equal(index,'The '+first+' Index');
    assert.ok(await p.evaluate(()=>g.ui.save('1')));
    console.log('Name, creator, first save passed');
    await p.reload();
    await ready();
    const cont = p.locator('.sp-title [data-a=cont]');
    await p.waitForFunction(()=>!document.querySelector('.sp-title [data-a=cont]').disabled);
    assert.equal(await p.locator('.sp-title .glass-label bdi').textContent(),first);
    await cont.click();
    await p.waitForFunction(()=>g.ui.gameStarted);
    assert.equal(await p.evaluate(()=>g.villageName),first);
    await p.evaluate(()=>g.ui.showTitle());
    await Promise.all([p.waitForNavigation(),start.click()]);
    await ready();
    assert.equal(await field.inputValue(),'');
    const second = 'New Merrowby <img onerror="x">$&';
    await enter(second);
    assert.equal(await p.evaluate(()=>g.library.get(g.library.index).title),'The '+second+' Index');
    assert.equal(await p.evaluate(()=>g.econ.shops.newsagent.title),second+' News');
    for (const panel of ['menu','map','ledger']) {
      const visible = await p.evaluate(name=>{
        g.ui.openPanel(name);
        const text = document.querySelector('.sp-scrim.on .sp-panel')?.textContent;
        const injected = !!document.querySelector('#ui-root img[onerror]');
        g.ui.closePanel();
        return {text,injected};
      },panel);
      assert.equal(visible.injected,false);
      assert.ok(visible.text?.includes(second),panel);
      assert.ok(!visible.text.includes('New New Merrowby'),panel);
    }
    assert.ok(await p.evaluate(()=>g.ui.save('2')));
    await p.evaluate(()=>g.ui.openPanel('saves'));
    await p.locator('.sv-row').first().waitFor();
    const rows = await p.locator('.sv-row').allTextContents();
    assert.ok(rows[1].includes(first) && rows[2].includes(second));
    assert.equal(await p.locator('.sp-saves img').count(),0);
    await p.locator('[data-do="load"][data-s="1"]').click();
    await p.waitForFunction(name=>g.villageName===name,first);
    const old = await p.evaluate(async()=>{
      localStorage.setItem('stillpoint.village.save.3',JSON.stringify({v:1,savedAt:new Date().toISOString(),time:g.time.serialize()}));
      return await g.ui.loadGame('3');
    });
    assert.ok(old);
    assert.equal(await p.evaluate(()=>g.villageName),'Merrowby');
    assert.deepEqual(errors,[]);
    console.log('Reload, Continue, fresh draft, literal HTML, slot switching and legacy default passed');
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
