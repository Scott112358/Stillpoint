// node build.mjs --out=dist-journal && node test/journal-browser.cjs
// Isolated file build. No server, real profiles, saves or live provider.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const dist = path.join(__dirname,'..','dist-journal');
(async () => {
  const browser = await chromium.launch({executablePath:process.env.JOURNAL_CHROME,args:['--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1366,height:768}});
    const errors = [];
    await page.route(/^https?:/,route => route.abort());
    page.on('pageerror', err => { errors.push(err.message); console.error(err.message); });
    // The prologue queues two wall-clock subtitles. The second can arrive
    // after loading the six-note fixture, even while the journal holds time.
    await page.goto(pathToFileURL(path.join(dist,'index.html')).href+'?notitle=1&q=low&brain=off&storyquests=1&skipprologue=1&time=10:15');
    await page.waitForFunction(() => window.__game?.ready && window.__game.ui.gameStarted, null, {timeout:90000});
    await page.waitForTimeout(1600);
    const purchases = await page.evaluate(() => {
      const {ui,world,player} = window.__game;
      const bought = [];
      for (const shop of ['bakery','cafe','cornershop','newsagent']) {
        const till = ui.tillAt?.(shop), point = world.interiors[shop]?.till;
        if (!point || !till) continue;
        player.teleport(point.x,point.z);
        if (!till.ready()) continue;
        const item = till.items().find(it=>!it.soldOut);
        if (!item) continue;
        const result = till.buy(item);
        if (result === true || result?.ok) {
          bought.push(item.name);
          if (player.inventory.get(item.id)?.food) player.eat(item.id);
        }
      }
      return bought;
    });
    console.log('Checkout', purchases);
    if (purchases.length) {
      await page.waitForTimeout(800);
      await page.keyboard.press('j');
      await page.waitForTimeout(700);
      await page.locator('.jb-index select[name=kind]').selectOption('shopping');
      assert.equal(await page.locator('.jb-list article').count(),purchases.length);
      await page.locator('.jb-star').first().click();
      await page.locator('.sp-journal').focus();
      await page.screenshot({path:path.join(dist,'real-notes.png')});
      await page.keyboard.press('j');
    }
    await page.evaluate(() => {
      const {ui,bus,npcs} = window.__game;
      __game.time.holdBy('journal-fixture',true);
      const residents = npcs.list.filter(n=>n.name && !n.hidden).slice(0,3);
      ui.loadUi({notes:[{day:1,clock:'06:45',kind:'narration',text:'The sea is still.'}]});
      ui.loadUi(JSON.parse(JSON.stringify(ui.serializeUi())));
      for (const npc of residents) bus.emit('npc:dialogueEnd',{npc,transcript:[{text:'private text'}]});
      bus.emit('shop:bought',{id:'bread',placeId:'bakery',price:1.60});
      bus.emit('player:eat',{item:{name:'Tea'}});
      bus.emit('society:event',{kind:'wedding',text:residents[0].name+' and '+residents[1].name+' married in Clock Square.',npcs:residents.slice(0,2).map(n=>n.id)});
      bus.emit('diary:changed',{what:'add',item:{kind:'fire',w:5,text:'A fire broke out at the bakery.',key:'fire:23',clock:'15:55'}});
      bus.emit('diary:changed',{what:'add',item:{kind:'fire',w:5,text:'The bakery fire is out.',key:'fire:23',clock:'16:25'}});
      const copy = JSON.parse(JSON.stringify(ui.serializeUi()));
      ui.loadUi({}); 
      if (ui.notes.length || __game.chronicle.list().length) throw Error('Missing save fields did not reset');
      ui.loadUi(copy); ui.loadUi(copy);
      if (ui.notes.length !== 6 || __game.chronicle.list().length !== copy.chronicle.rows.length) throw Error('Round trip');
    });
    const shot = async name => page.screenshot({path:path.join(dist,name+'.png')});
    const open = async () => {
      await page.keyboard.press('j');
      await page.locator('.sp-scrim.on .sp-journal').waitFor({timeout:5000});
      await page.waitForTimeout(500);
    };
    await open();
    await page.evaluate(()=>__game.time.holdBy('journal-fixture',false));
    await shot('player');
    await page.locator('.jb-next').click();
    assert.match(await page.locator('.jb-list').innerText(),/sea is still/);
    await page.locator('.jb-prev').click();
    const search = page.locator('.jb-index input[type=search]');
    await search.click();
    await page.keyboard.type('jimql');
    assert.equal(await search.inputValue(),'jimql');
    await search.fill('spoke');
    await page.locator('.jb-export summary').click();
    async function download(scope,count) {
      const transfer = page.waitForEvent('download');
      await page.locator('[data-file=json]').click();
      const result = JSON.parse(fs.readFileSync(await (await transfer).path(),'utf8'));
      assert.equal(result.scope,scope);
      assert.equal(result.entries.length,count);
      assert.doesNotMatch(JSON.stringify(result),/private text/);
    }
    await download('player',3);
    await page.locator('[data-s=village]').click();
    console.log(await page.locator('.jb-list').innerText());
    await page.locator('.jb-list article summary').first().click({timeout:4000});
    await shot('village');
    await page.locator('.jb-export summary').click();
    await download('village',3);
    await search.fill('broke out');
    await page.locator('.jb-list article summary').click();
    await page.getByRole('button',{name:/^Follow-up/}).click();
    assert.match(await page.locator('.jb-target').innerText(),/bakery fire is out/);
    await page.getByRole('button',{name:/Back to results/}).click();
    assert.equal(await search.inputValue(),'broke out');
    await page.locator('[data-s=quests]').click();
    await page.locator('[data-s=player]').click();
    await page.locator('.jb-star').first().click();
    await page.locator('[name=starred]').check();
    assert.equal(await page.locator('.jb-list article').count(),1);
    await page.locator('[name=starred]').uncheck();
    for (const [width,height,name] of [[1280,720,'desktop'],[1024,600,'netbook'],[390,844,'phone']]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(400);
      await shot(name);
      await page.locator('.jb-export summary').click();
      await download('player',6);
      await page.locator('.jb-export summary').click();
    }
    await page.setViewportSize({width:1024,height:650});
    await page.evaluate(()=>document.documentElement.style.setProperty('--sp-z','1.25'));
    await shot('large');
    await search.focus();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>__game.ui.openPanelName),null);
    await open();
    assert.equal(await search.inputValue(),'');
    await page.keyboard.press('j');
    assert.equal(await page.evaluate(()=>__game.ui.openPanelName),null);
    assert.deepEqual(errors,[]);
    console.log('Journal browser checks passed.');
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
