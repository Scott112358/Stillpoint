// Run the built game in a blank browser profile on a private loopback port.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { ready } = require('./offline.cjs');

async function main() {
  const { child, port } = await ready({
    cwd: path.join(__dirname, '..'), env: { PORT: '0', DIST: 'dist' }
  });
  const origin = 'http://127.0.0.1:' + port;
  let browser;
  try {
    const health = await (await fetch(origin + '/api/health')).json();
    assert.equal(health.hasKey, false);
    assert.equal(health.spentToday, 0);
    browser = await chromium.launch({
      channel: process.env.STILLPOINT_BROWSER || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    });
    const page = await browser.newPage({ viewport: {width: 900, height: 600}, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && !['/api/brain', '/api/decide'].includes(url.pathname)) return route.continue();
      errors.push('Unexpected request to ' + url.origin + url.pathname);
      return route.abort();
    });
    const response = await page.goto(origin + '/?notitle=1&skipprologue=1&brain=offline&q=low&seed=barley');
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => window.__game?.ready && !__game.time.hold, null, { timeout: 120000 });
    assert.ok(await page.evaluate(() => document.querySelector('#game canvas')?.width > 0));
    const phone = page.locator('.sp-phone-hint');
    const phoneOpen = () => page.evaluate(() => __game.ui.hasModal('phone'));
    await phone.waitFor({state:'visible'});
    assert.equal(await phone.textContent(), 'PPhone');
    await phone.click();
    assert.ok(await phoneOpen());
    await phone.waitFor({state:'hidden'});
    await page.keyboard.press('p');
    assert.equal(await phoneOpen(), false);
    await page.keyboard.press('p');
    assert.ok(await phoneOpen());
    await page.keyboard.press('Escape');
    assert.equal(await phoneOpen(), false);
    await page.evaluate(() => __game.keys.set('phone', 'KeyH'));
    await page.getByRole('button', {name:'Open phone (H)', exact:true}).waitFor();
    await page.keyboard.press('p');
    assert.equal(await phoneOpen(), false);
    await page.keyboard.press('h');
    assert.ok(await phoneOpen());
    await page.keyboard.press('h');
    await page.evaluate(() => __game.keys.set('phone', 'KeyP'));
    await page.keyboard.press('j');
    await page.locator('.jb-index input[type=search]').focus();
    await page.keyboard.press('p');
    assert.equal(await page.locator('.jb-index input[type=search]').inputValue(), 'p');
    assert.equal(await phoneOpen(), false);
    await page.keyboard.press('Escape');
    await page.keyboard.press('q');
    await page.waitForFunction(() => __game.time.paused);
    await phone.waitFor({state:'hidden'});
    const start = await page.evaluate(() => ({
      x: __game.player.position.x, z: __game.player.position.z,
      world: __game.time.worldSeconds, extra: __game.time.extraLived
    }));
    await page.keyboard.down('w');
    await page.waitForFunction(({x,z,extra}) =>
      Math.hypot(__game.player.position.x-x, __game.player.position.z-z) > 0.1 &&
      __game.time.extraLived > extra, start);
    await page.keyboard.up('w');
    assert.equal(await page.evaluate(() => __game.time.worldSeconds), start.world);
    await page.keyboard.press('q');
    await page.waitForFunction(t => !__game.time.paused && __game.time.worldSeconds > t, start.world);
    assert.deepEqual(errors, []);
    console.log('Offline game loaded, stopped time, walked while the world was frozen and resumed.');
  } finally {
    child.kill();
    await browser?.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
