// Story / player regression sweep (headless). Usage: DIST=dist-x SHOT_PORT=5268 node test/storysweep.cjs
// Covers: every hand-placed spot is walkable+reachable, load after an ending, Nell on the promenade with nell_far
// completable, a carried NPC across a load, "not yours" items, the pause-key guards (rest, stillness, prologue)
// and a menu hold not shortening a sleep.
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
const port = +(process.env.SHOT_PORT || 5268);
const results = [];
const ok = (name, pass, info) => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass ? '' : ' :: ' + JSON.stringify(info)}`); };

(async () => {
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  const { child } = await require('./offline.cjs').ready({ env, cwd: root });
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html?storyquests=1&notitle=1&skipprologue=1&q=low&brain=offline&events=0&time=12:00`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  const ev = (f) => page.evaluate(f); const wait = (ms) => page.waitForTimeout(ms);
  await wait(1500);

  // 1. spot sweep
  const bad = await ev(() => __game.debug.story.sweep());
  ok('spot sweep (nothing in the sea / a collider / unreachable)', bad.length === 0, bad);

  // 2. load after an ending
  await ev(() => { window.__s0 = __game.story.serialize(); __game.story._story.endings.play('stillpoint'); });
  await wait(800);
  await ev(() => { __game.story.load(window.__s0); __game.time.setPaused(false, 'load'); });
  await wait(600);
  await ev(() => __game.time.toggle('player')); await wait(100); await ev(() => __game.time.toggle('player')); await wait(400);
  const r2 = await ev(() => ({ ending: __game.story._story.ending, paused: __game.time.paused, elias: __game.story._story.mystery.elias.livesInPause }));
  ok('load of a no-ending save clears a stillpoint ending (time can run again)', r2.ending === null && r2.paused === false && r2.elias === true, r2);

  // 3. Nell on the promenade, nell_far completable
  await ev(() => { const S = __game.story._story; for (const q of ['nell_cafe', 'nell_pub', 'nell_pier']) S.quests.map.get(q).state = 'done'; S.quests.map.get('nell_far').state = 'active'; S.act = 3; __game.debug.story.tp(300, 30); });
  await wait(3500);
  const r3 = await ev(async () => {
    const g = __game, S = g.story._story, n = S.nell.position;
    g.player.teleport(n.x, Math.min(n.z + 1.2, g.layout.SEA_Z - 0.6)); g.player.lookAt(n);
    await new Promise((r) => setTimeout(r, 1500));
    const near = g.interact.nearest(g, g.player.position, g.player.forward);
    const acts = near ? near.actions.map((a) => a.label) : [];
    const talk = near && near.actions.find((a) => /Talk to Nell/.test(a.label)); if (talk) talk.run(g);
    for (let i = 0; i < 6 && S.quests.state('nell_far') !== 'done'; i++) { await g.debug.story.say('hello there'); await new Promise((r) => setTimeout(r, 150)); }
    return { y: +n.y.toFixed(2), z: +n.z.toFixed(1), acts, state: S.quests.state('nell_far') };
  });
  ok('Nell stands on the promenade (not in the sea) and nell_far completes', r3.y > 0 && r3.z < 262 && r3.state === 'done', r3);
  await ev(() => { __game.story._story.scenes.close(); });

  // 4. carried NPC across a load
  const r4 = await ev(() => {
    const g = __game, S = g.story._story; window.__s1 = g.story.serialize(); g.debug.story.tp(0, 40); g.debug.story.trigger('flowerpot');
    const e = S.events.active.get('flowerpot'); e.data.phase = 'wobble'; g.time.setPaused(true, 'player'); e.carry.pick(e.data.victim.carryable('her', 'Put her down'));
    const before = !!S.carry.held; g.story.load(window.__s1);
    return { before, held: S.carry.held && S.carry.held.name, pc: !!g.player.carrying };
  });
  ok('a carried person is put down by a load', r4.before && !r4.held && !r4.pc, r4);
  await ev(() => __game.time.setPaused(false, 'story'));

  // 5. "not yours" items go when the event ends
  const r5 = await ev(async () => {
    const g = __game, S = g.story._story; g.debug.story.trigger('flight'); const e = S.events.active.get('flight'); const pp = e.data.pp.position;
    g.player.teleport(pp.x + 0.5, pp.z); g.debug.story.act('E'); const had = g.player.inventory.has('okafor_passports');
    e.simT = 80; await new Promise((r) => setTimeout(r, 600));
    return { had, state: e.state, left: g.player.inventory.has('okafor_passports') };
  });
  ok('passports are taken out of the bag when the event fails', r5.had && r5.state === 'failed' && !r5.left, r5);

  // 6. pause-key guards
  const r6 = await ev(async () => {
    const g = __game, S = g.story._story, out = {}; g.time.setPaused(true, 'player'); await new Promise((r) => setTimeout(r, 200));
    S.stillness.busy = true; g.player.togglePause(); out.stillness = g.time.paused; S.stillness.busy = false;
    g.player.resting = true; g.player.togglePause(); out.rest = g.time.paused; g.player.resting = false;
    S.endings.playing = true; g.player.togglePause(); out.ending = g.time.paused; S.endings.playing = false;
    g.player.togglePause(); out.free = g.time.paused; return out;
  });
  ok('Q is ignored during stillness / rest / ending, and works otherwise', r6.stillness && r6.rest && r6.ending && r6.free === false, r6);

  // 7. a menu hold does not shorten a sleep
  const r7 = await ev(async () => {
    const g = __game; if (g.time.paused) g.time.setPaused(false, 'player'); const w0 = g.time.worldSeconds; const p = g.player.rest(1, { sleep: true, noFade: true, message: false });
    await new Promise((r) => setTimeout(r, 400)); g.time.hold = true; await new Promise((r) => setTimeout(r, 2500)); g.time.hold = false; await p;
    return { hours: +((g.time.worldSeconds - w0) / 3600).toFixed(2), scale: g.time.timeScale };
  });
  ok('a sleep interrupted by a menu still lasts its full hour', r7.hours >= 0.98 && r7.scale === 20, r7);

  // 8. prologue: Q with Nell in the road does not restart time at all
  const r8 = await ev(async () => {
    const g = __game, S = g.story._story, P = S.prologue; S.prologueRunning = true; P.phase = 'frozen'; g.time.setPaused(true, 'story');
    const n = S.nell.position; n.z = g.layout.PROLOGUE.crossingPoint.z - g.layout.LANE_OFF; const pc0 = g.time.pauseCount; g.player.togglePause();
    const r = { paused: g.time.paused, pauseCount: g.time.pauseCount - pc0 }; P.phase = 'done'; S.prologueRunning = false; return r;
  });
  ok('Q while Nell is in the road: no play/pause flicker', r8.paused && r8.pauseCount === 0, r8);

  ok('no page errors', errs.length === 0, errs.slice(0, 3));
  await browser.close(); child.kill();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
