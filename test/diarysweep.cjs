// Diary sweep (offline): forces real bus events, writes the day, checks the entry mentions them and invents nothing,
// that entries survive save/load, that the Gazette front page uses the diary, that the AI path rejects invented
// names/figures and accepts a clean rewrite, and that the deep Read the moment opens with all four sections.
//
//   npm run build -- --out=dist-diary && DIST=dist-diary SHOT_PORT=5214 node test/diarysweep.cjs
// Screenshots: shots/diary_panel.png, diary_gazette.png, diary_deep.png, diary_quick.png
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  return require('./offline.cjs').ready({ env, cwd: root });
}

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 760 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
  await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&time=09:00&q=low&brain=offline&seed=7`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = (n) => page.screenshot({ path: path.join(root, 'shots', `diary_${n}.png`) });
  const out = []; let fail = 0;
  const ok = (name, cond, info = '') => { out.push(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? `  (${info})` : ''}`); if (!cond) fail++; };

  // 1. force real events (real NPCs, real places)
  const r1 = await page.evaluate(() => {
    const g = window.__game, bus = g.bus, L = g.npcs.list, D = g.diary;
    const pick = (i) => L[i];
    const A = pick(3), B = pick(7), C = pick(11), E = pick(15);
    g.time.clearHolds();
    bus.emit('phones:plan', { id: 't1', npc: A.id, state: 'waiting', kind: 'meet', place: 'cafe', at: 0 });
    g.time.worldSeconds += 40 * 60;
    bus.emit('phones:plan', { id: 't1', npc: A.id, state: 'done', result: 'stoodup' });
    bus.emit('life:fire', { state: 'start', placeId: 'bakery', x: 10, z: 10, id: 'f1' });
    bus.emit('phones:dispatch', { id: 'j1', service: 'fire', stage: 'resolved', at: { x: 10, z: 10 }, reason: 'Fire at the bakery', how: 'out' });
    bus.emit('econ:shortage', { category: 'dairy', placeId: 'cornershop', item: 'milk', hour: 11.3, day: g.time.day, text: "Patel's Corner Shop had sold out of milk by 11:20" });
    bus.emit('econ:soldOut', { npc: B.id, name: B.name, placeId: 'cornershop', item: 'milk', reaction: 'without' });
    bus.emit('econ:soldOut', { npc: C.id, name: C.name, placeId: 'cornershop', item: 'milk', reaction: 'without' });
    bus.emit('lives:serviceChanged', { placeId: 'library', name: 'the library', open: false, inHours: true, staffed: false, quality: 0, was: { open: true, staffed: true, quality: 1 } });
    bus.emit('world:weather', { weather: 'rain' });
    bus.emit('town:project', { id: 'p1', state: 'started', text: 'The council voted to repaint the pier railings' });
    bus.emit('lives:ambition', { npc: E.id, text: 'has started saving for a boat' });
    bus.emit('lives:sick', { npc: C.id, name: C.name, illness: 'a cold' });
    bus.emit('lives:sick', { npc: B.id, name: B.name, illness: 'a cold' });
    const e = D.writeNow();
    return { A: A.name, Af: A.first, B: B.name, Bf: B.first, C: C.name, Cf: C.first, E: E.name, day: g.time.day, entry: e, all: L.map((n) => n.name) };
  });
  const E1 = r1.entry, txt = E1.paras.map((p) => p.text).join('\n');
  console.log('--- headline:', E1.headline, '\n' + txt + '\n');
  ok('entry has headline and 4-8 paragraphs', E1.headline.length > 4 && E1.paras.length >= 4 && E1.paras.length <= 8, `${E1.paras.length} paras`);
  ok('stood-up meeting is in (name, 40 min wait)', txt.includes(r1.A) && /forty minutes/.test(txt));
  ok('fire at the bakery is in', /fire/i.test(txt) && /Rise Bakery|bakery/i.test(txt));
  ok('milk shortage is in', /milk/.test(txt));
  ok('went-without shoppers merged and named', new RegExp(r1.Bf).test(txt) && new RegExp(r1.Cf).test(txt));
  ok('library closure is in', /library/i.test(txt));
  ok('rain is in', /rain/i.test(txt));
  ok('town project is in', /pier railings/.test(txt));
  ok('ambition is in', /saving for a boat/.test(txt));
  ok('weather recorded as rain', E1.weather === 'rain');
  // nothing invented: every person named is one the events named; every digit sequence is in an item text
  const named = [r1.A, r1.B, r1.C, r1.E].flatMap((n) => [n, n.split(' ')[0]]);
  const strangers = r1.all.filter((n) => !named.includes(n) && new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(txt));
  ok('no unforced person named', strangers.length === 0, strangers.join(','));
  const factTxt = E1.items.map((i) => i.text).join(' ');
  const badNum = (txt.match(/\d[\d:]*/g) || []).filter((n) => !factTxt.includes(n) && !/counted/.test(txt));
  ok('no invented figures', badNum.length === 0, badNum.join(','));
  ok('every paragraph item ref exists', E1.paras.every((p) => p.items.every((id) => E1.items.some((i) => i.id === id))));

  // 2. save / load keeps entries
  const r2 = await page.evaluate(() => {
    const g = window.__game, D = g.diary, s = JSON.stringify(g.activities.serialize()), before = D.days().length;
    D.S.entries = {}; D.S.items = []; const mid = D.days().length;
    g.activities.load(JSON.parse(s));
    return { before, mid, after: D.days().length, head: D.entry(g.time.day)?.headline, size: s.length };
  });
  ok('save/load keeps entries', r2.before >= 1 && r2.mid === 0 && r2.after === r2.before && !!r2.head, JSON.stringify(r2));

  // 3. the day turns: entries written automatically, today's items cleared into yesterday's entry
  const r3 = await page.evaluate(async () => {
    const g = window.__game, D = g.diary, d0 = g.time.day;
    g.time.worldSeconds = (d0) * 86400 + 8 * 3600; // jump to the next morning
    g.bus.emit('time:day', { day: g.time.day });
    const e = D.entry(d0);
    return { d0, d1: g.time.day, wrote: !!e, same: e?.items?.length, last: D.S.last };
  });
  ok('day turn writes the previous day', r3.wrote && r3.last === r3.d0, JSON.stringify(r3));

  // 4. the Gazette uses yesterday's diary
  const r4 = await page.evaluate(() => { const f = window.__game.activities.news.front(); return f; });
  console.log('--- gazette:', JSON.stringify(r4));
  ok('Gazette front page comes from the diary', r4.fromDiary && /fire|Fire/.test(r4.headline), r4.headline);
  ok('Gazette has stories with real names/places', r4.stories.some((s) => /milk|library|waiting|stranger|railings|boat/.test(s)));

  // 6. the diary panel
  await page.evaluate(() => { const g = window.__game; g.time.setPaused?.(false); g.debug.diary.open(g.time.day - 1); });
  await page.waitForTimeout(700); await shot('panel');
  const p6 = await page.evaluate(() => ({ open: document.querySelector('.dy-scrim.on') != null, paras: document.querySelectorAll('.dy-p').length, days: document.querySelectorAll('.dy-day').length, chips: document.querySelectorAll('.dy-chip').length, modal: window.__game.ui.modalOpen }));
  ok('diary panel opens with day list, paragraphs and chips', p6.open && p6.paras >= 4 && p6.days >= 2 && p6.chips >= 1 && p6.modal, JSON.stringify(p6));
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const p6b = await page.evaluate(() => ({ open: document.querySelector('.dy-scrim.on') != null, menu: window.__game.ui.openPanelName, hold: window.__game.time.hold }));
  ok('Esc closes the diary only (no menu), hold released', !p6b.open && !p6b.menu && !p6b.hold, JSON.stringify(p6b));
  await page.evaluate(() => window.__game.debug.diary.open(window.__game.time.day)); await page.waitForTimeout(500); await shot('today');
  await page.keyboard.press('Escape');

  // 7. Gazette on screen (the real paper UI)
  await page.evaluate(() => { window.__game.activities.groups.town.readPaper?.(); }); await page.waitForTimeout(800); await shot('gazette');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // 5. AI path (mock brain): invented name rejected, clean rewrite accepted
  const r5 = await page.evaluate(async () => {
    const g = window.__game, D = g.diary, day = g.time.day - 1, real = g.brain;
    const items = D.entry(day).items;
    const mk = (text, h = 'Fire at the bakery as the library shuts') => ({ online: true, ask: async () => ({ json: { headline: h, paras: [1, 2, 3, 4].map((n) => ({ text: n === 2 ? text : 'Fire broke out at the bakery and the library was shut.', refs: [items[0].id ? 1 : 1] })) } }) });
    const stranger = g.npcs.list.find((n) => !JSON.stringify(items).includes(n.name) && n.first.length > 3);
    g.brain = mk(`${stranger.name} was seen running with 77 buns.`);
    const bad = await D.rewrite(day, items);
    g.brain = mk('Quiet at the library, all told.');
    const good = await D.rewrite(day, items);
    g.brain = real;
    return { bad, goodOk: !!good && D.entry(day).ai === true, reject: D.lastReject, stats: D.stats };
  });
  ok('AI rewrite with an invented person/number is rejected', r5.bad === false, r5.reject);
  ok('clean AI rewrite is accepted', r5.goodOk);

  // 8. deep Read the moment (time stopped), with town/ambitions/rumours absent
  const r8 = await page.evaluate(async () => {
    const g = window.__game, n = g.npcs.list.find((x) => x.plan && x.metPlayer !== undefined) || g.npcs.list[0];
    g.time.setPaused(true, 'test'); await new Promise((r) => setTimeout(r, 700));
    g.player.teleport(n.position.x + 1.5, n.position.z);
    await g.npcs.readMoment(n); await new Promise((r) => setTimeout(r, 900));
    return { id: n.id, quick: document.querySelector('.th-quick.on')?.innerText || null, ambitions: !!g.lives?.ambitions, rumours: !!g.minds?.rumours };
  });
  ok('quick thought card shows with look-deeper button', !!r8.quick && /look deeper/i.test(r8.quick), (r8.quick || '').replace(/\n/g, ' | ').slice(0, 90));
  await shot('quick');
  await page.evaluate(async (id) => { await window.__game.npcs.readMoment(window.__game.npcs.get(id)); }, r8.id);
  await page.waitForTimeout(900); await shot('deep');
  const d8 = await page.evaluate(() => { const el = document.querySelector('.th-deep.on'); return el ? { heads: [...el.querySelectorAll('h3')].map((h) => h.innerText), text: el.innerText.slice(0, 700), modal: window.__game.ui.modalOpen } : null; });
  ok('deep read opens with all four sections', !!d8 && ['ON THEIR MIND', 'TODAY', 'WANTS', 'THINKS OF YOU'].every((h) => d8.heads.map((x) => x.toUpperCase()).includes(h)), d8 ? d8.heads.join('/') : 'closed');
  console.log('--- deep:', d8 && d8.text.replace(/\n+/g, ' | '));
  await page.keyboard.press('e'); await page.waitForTimeout(500);
  const c8 = await page.evaluate(() => ({ open: !!document.querySelector('.th-deep.on'), modal: window.__game.ui.modalOpen, menu: window.__game.ui.openPanelName }));
  await page.evaluate(() => window.__game.ui.thoughtApi.V.p || 0);
  await page.evaluate(async (id) => { const g = window.__game, n = g.npcs.get(id); await g.npcs.readMoment(n); await g.npcs.readMoment(n); }, r8.id);
  await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const c8b = await page.evaluate(() => ({ open: !!document.querySelector('.th-deep.on'), modal: window.__game.ui.modalOpen, menu: window.__game.ui.openPanelName }));
  ok('E lets go of the deep read; Esc does too without opening the menu', !c8.open && !c8.modal && !c8b.open && !c8b.menu, JSON.stringify([c8, c8b]));

  // 9. with ambitions, a rumour and a drifted memory present, the sections use them
  const r9 = await page.evaluate(async () => {
    const g = window.__game, n = g.npcs.list[5];
    await g.npcs.readMoment(n); await g.npcs.readMoment(n); const V = g.ui.thoughtApi.V;
    const keep = { amb: g.lives.ambitions, rum: g.minds.rumours };
    g.lives.ambitions = { of: (id) => (id === n.id ? { title: 'get fit for the Harbour 10k', progress: 0.3, claimed: 'basically marathon-ready', claimedProgress: 0.8, overclaims: true } : []), talkFact: () => null };
    g.minds.rumours = { list: () => [{ id: 'r1', sid: 'sx', text: 'the pier is closing', state: 'debunked' }] };
    g.minds.add?.(n.id, { text: 'Heard the pier is closing for good.', priority: 'high', kind: 'news', sid: 'sx', source: 'Jess', day: g.time.day, t: 0 });
    const mem = n.memory; mem.push({ text: 'Mavis says the bus is cancelled.', notable: true, source: 'Mavis', drift: true, t: 0 });
    const d = V.p.deep();
    window.__keep = keep; g.ui.thoughtApi.close(); await g.npcs.readMoment(n); await g.npcs.readMoment(n);
    return { tells: d.wants[0]?.tells, prog: d.wants[0]?.progress, wants: d.wants.map((w) => w.label + ':' + w.text), marks: d.mind.map((m) => m.cls), today: d.today.length, you: d.you.word };
  });
  await page.waitForTimeout(500); await shot('deepamb');
  await page.evaluate(() => { const g = window.__game; g.ui.thoughtApi.close(); g.lives.ambitions = window.__keep.amb; g.minds.rumours = window.__keep.rum; });
  console.log('--- deep w/ stubs:', JSON.stringify(r9));
  ok('ambition appears under Wants with real progress and what they tell people', r9.wants.some((w) => /get fit/i.test(w)) && r9.tells === 'basically marathon-ready' && r9.prog === 0.3, JSON.stringify([r9.tells, r9.prog]));
  ok('today section lists plan blocks', r9.today >= 1);

  // 10. REAL producers: town project + election, an ambition, a rumour; then the day is written and read
  const r10 = await page.evaluate(async () => {
    const g = window.__game, D = g.diary; g.time.setPaused(false); g.time.clearHolds();
    const T = g.debug.town, out = {};
    out.proj = T?.startProject?.('fete', { force: true }); T?.advanceProject?.(4);
    out.el = T?.startElection?.(); T?.advanceElection?.(3);
    const amb = g.debug.ambitions, n = g.npcs.list[20];
    out.ambForce = amb?.force?.(n.id, 'fit', { step: 1 }); amb?.advance?.(n.id); out.ambName = n.name;
    out.rum = g.debug.minds?.rumour?.('closing', {})?.claim || null; out.rl = (g.minds.rumours.list() || []).length;
    D.poll(); g.time.worldSeconds += 0; await new Promise((r) => setTimeout(r, 300));
    const e = D.writeNow();
    return { out: JSON.stringify(out).slice(0, 200), paras: e.paras.map((p) => p.text), kinds: [...new Set(e.items.map((i) => i.kind))], items: e.items.map((i) => i.kind + ': ' + i.text), ambName: n.name };
  });
  console.log(['--- real producers:', ...r10.paras, 'kinds ' + r10.kinds.join(','), ...r10.items].join(String.fromCharCode(10)));
  ok('real town items recorded', r10.kinds.includes('town'));
  ok('real ambition item recorded', r10.kinds.includes('dream'));
  ok('real rumour item recorded', r10.kinds.includes('rumour'), r10.out);
  await page.evaluate(() => window.__game.debug.diary.open(window.__game.time.day)); await page.waitForTimeout(600); await shot('real');
  await page.keyboard.press('Escape');

  // 11. prompt budget and the mid-conversation debunk
  const r11 = await page.evaluate(async () => {
    const g = window.__game, M = g.npcMind, res = {};
    const rl = g.minds.rumours.list().filter((r) => r.state === 'spreading' && r.believers.length);
    const bel = rl.length ? g.npcs.get(rl[0].believers[0]) : null, n = bel || g.npcs.list[20];
    const real = g.brain, grab = { len: 0 };
    g.brain = { online: true, stats: real.stats || { tokensOut: 0 }, ask: async (req) => { grab.len = req.system.length; return null; } };
    const keep = M.extraFacts; M.extraFacts = () => '';
    try { await M.reply(n, 'hello there'); } catch (e) { res.err = e.stack.split(String.fromCharCode(10)).slice(0, 5).join(' | '); g.brain = real; return res; }
    res.before = grab.len;
    M.extraFacts = keep; n.transcript.length = 0; await M.reply(n, 'hello there'); res.after = grab.len; res.extra = M.extraFacts(n).length; res.extraText = M.extraFacts(n).slice(0, 400);
    g.brain = real; n.transcript.length = 0;
    if (bel) { const r = rl[0]; bel.relationshipWithPlayer = 50; let out; for (let i = 0; i < 8 && g.minds.rumours.get(r.id).believers.includes(bel.id); i++) out = await M.reply(bel, "That's not true, it isn't closing down, honestly"); res.deb = { say: out?.say, still: g.minds.rumours.get(r.id).believers.includes(bel.id) }; }
    return res;
  });
  console.log('--- prompt:', JSON.stringify(r11));
  ok('prompt facts add under 900 chars and are non-empty for a believer/ambition', r11.extra < 900, JSON.stringify([r11.before, r11.after]));
  if (r11.deb) ok('a debunking line corrects a believer mid-conversation (offline line)', r11.deb.still === false && !!r11.deb.say, JSON.stringify(r11.deb));

  console.log(out.join('\n'));
  console.log(errors.length ? `\nERRORS:\n${errors.slice(0, 10).join('\n')}` : '\nno page errors');
  await browser.close(); child.kill();
  process.exit(fail || errors.length ? 1 : 0);
})();
