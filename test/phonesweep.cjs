// Phone sweep (offline brains): the Plans app, running late, cancel, share location, quick replies, place autocomplete,
// the typing indicator (also when the brain resolves null or hangs) and the People app.
//   npm run build -- --out=dist-phone
//   DIST=dist-phone SHOT_PORT=5202 node test/phonesweep.cjs
// Screenshots: shots/phone_plans.png, phone_home.png, phone_thread.png (autocomplete), phone_typing.png,
// phone_people.png, phone_person.png, phone_contacts.png, phone_plans_past.png, phone_home_town.png, phone_community.png.
// Also: the Community app (town group chat) mounts/unmounts with a live badge, the Diary app, canvassing by text.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-phone' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

const HELPERS = () => {
  const g = window.__game; g.debug.setPaused?.(false);
  window.M = {
    g, D: g.debug.promises, U: g.phones.ui, C: g.phones.chat,
    candidates(p, minD = 60) {
      const h = g.time.hour, busy = (n, hh) => { const b = (n.plan || []).find((x) => hh >= x.s && hh < x.e); return b && ['work', 'school', 'sleep', 'away'].includes(b.kind); };
      return g.npcs.list.filter((n) => (n.age ?? 30) >= 20 && (n.age ?? 30) < 70 && g.phones.has(n.id) && n.role !== 'story' && !n.life?.today?.sick && Math.hypot(n.position.x - p.x, n.position.z - p.z) > minD && !busy(n, h) && !busy(n, h + 1) && !busy(n, h + 2))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    },
    prep(n) { n.relationshipWithPlayer = 30; n.metPlayer = 1; n._arr = null; },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    until: async (fn, ms = 20000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { try { if (fn()) return true; } catch {} await new Promise((r) => setTimeout(r, 150)); } return false; },
    $: (s) => document.querySelector(s), $$: (s) => [...document.querySelectorAll(s)],
    lastMsg: (id) => { const t = g.phones.player.threads.get(id); return t?.msgs[t.msgs.length - 1] || null; },
    // let a pending reply land now: read it straight away, then (once it is "typing") send it
    async hurry(id, ms = 25000) {
      const C = g.phones.chat, t0 = performance.now();
      while (performance.now() - t0 < ms) { const j = C.jobs.get(id); if (!j) return true; if (j.state === 'unread') j.readAt = 0; if (j.state === 'typing') j.replyAt = 0; await new Promise((r) => setTimeout(r, 150)); }
      return !C.jobs.get(id);
    },
  };
  return true;
};

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`[requestfailed] ${r.url()}`));
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = (name) => page.screenshot({ path: path.join(root, 'shots', `phone_${name}.png`) });
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=11:00`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await page.waitForTimeout(2500); await page.evaluate(HELPERS);

    // ── 1. Plans app: a forced plan, its state, running late, the badge, cancel ──
    const a = await page.evaluate(async () => {
      const { g, D, U } = M, pp = g.player.position, n = M.candidates(pp, 80)[0]; M.prep(n); D.clear();
      const hh = Math.floor(g.time.hour) + 2, id = D.make(n.id, 'cafe', `${String(hh).padStart(2, '0')}:00`);
      U.openPlans(); await M.sleep(900);
      const card1 = M.$('.pl-card')?.innerText || '';
      D.force(id, 'depart'); await M.sleep(600); U.rerender(); await M.sleep(200);
      const card2 = M.$('.pl-card')?.innerText || '';
      const r = g.phones.plans.recs.find((x) => x.id === id), p0 = r.patience;
      M.$(`.pl-card [data-pa=late]`).click(); await M.sleep(300);
      const sent = M.lastMsg(n.id), job = g.phones.chat.jobs.get(n.id);
      return { who: n.name, id, viewFn: typeof g.phones.plans.view === 'function', card1, card2, p0, p1: r.patience, warned: r.lateWarned, sent: sent && `${sent.who}: ${sent.text}`, hint: job?.hint?.line || null, npcId: n.id };
    });
    console.log(JSON.stringify(a, null, 1));
    check(`plans: the forced plan is listed with its place and "Agreed" (view() ${a.viewFn ? 'from plans.js' : 'missing: fallback from plans.recs'})`, /Kettle & Crumb/.test(a.card1) && /agreed/i.test(a.card1) && a.card1.includes(a.who), a.card1.replace(/\n/g, ' | '));
    check('plans: after setting off the card says "On the way" with an ETA', /on the way/i.test(a.card2) && /~\d+ min/i.test(a.card2), a.card2.replace(/\n/g, ' | '));
    await shot('plans');
    check('running late: a real text is sent and their patience grows by 15 minutes', /^me: Running a bit late/.test(a.sent || '') && a.p1 - a.p0 === 900 && a.warned === 1, `${a.sent} · patience ${a.p0 / 60} → ${a.p1 / 60} min`);
    const a2 = await page.evaluate(async (npcId) => {
      const { g, U } = M; U.openThread(npcId); const ok = await M.hurry(npcId); await M.sleep(500);
      const m = M.lastMsg(npcId); return { ok, reply: m && `${m.who}: ${m.text}` };
    }, a.npcId);
    check('running late: they reply', a2.ok && /^them: /.test(a2.reply || ''), `${a2.reply} (offline line: "${a.hint}")`);
    const b = await page.evaluate(async (id) => {
      const { g, D, U } = M; D.force(id, 'arrive'); await M.sleep(400); U.open('home'); await M.sleep(1300);
      const badge = M.$('.ph-app[data-go=plans] .badge')?.textContent || null;
      return { state: g.phones.plans.recs.find((x) => x.id === id)?.state, badge };
    }, a.id);
    check('badge: the Plans icon shows 1 when they have arrived and are waiting', b.state === 'waiting' && b.badge === '1', b);
    await shot('home');
    const c = await page.evaluate(async ({ id, npcId }) => {
      const { g, U } = M, n = g.npcs.get(npcId), rel0 = n.relationshipWithPlayer; U.openPlans(); await M.sleep(700);
      M.$('.pl-card [data-pa=cancel]').click(); await M.sleep(200); const asked = M.$('.pl-card [data-pa=cancel]')?.textContent;
      M.$('.pl-card [data-pa=cancel]').click(); await M.sleep(400);
      const h = g.phones.plans.history.slice?.(-1)[0] || (typeof g.phones.plans.history === 'function' ? g.phones.plans.history(1)[0] : null);
      const sent = M.lastMsg(npcId);
      return { asked, open: g.phones.plans.recs.filter((r) => r.id === id).length, result: h?.result, sent: sent && `${sent.who}: ${sent.text}`, rel0, rel1: n.relationshipWithPlayer, past: M.$('.pl-past')?.innerText || '' };
    }, { id: a.id, npcId: a.npcId });
    check('cancel: asks "Sure?", then finishes the plan (playerCancelled), sends the text, costs goodwill, shows in Past', c.asked === 'Sure?' && c.open === 0 && c.result === 'playerCancelled' && /^me: Sorry, I can't make it/.test(c.sent || '') && c.rel1 < c.rel0 && /cancelled/i.test(c.past), c);
    await page.evaluate(() => M.U.rerender()); await page.waitForTimeout(300); await shot('plans_past');

    // ── 2. Share location, 3. quick replies, 4. autocomplete ──
    const d = await page.evaluate(async () => {
      const { g, D, U } = M, pp = g.player.position, ns = M.candidates(pp, 50), n = ns[1]; M.prep(n);
      U.openThread(n.id); await M.sleep(600);
      M.$('.ph-inp [data-act=loc]').click(); await M.sleep(300);
      const m = M.lastMsg(n.id), code = /\/\/\/[a-z]+\.[a-z]+\.[a-z]+/.exec(m?.text || '')?.[0], dec = code && D.grid.decode(code);
      return { text: m?.text, mine: m?.who === 'me', code, dist: dec ? +Math.hypot(dec.x - pp.x, dec.z - pp.z).toFixed(1) : null };
    });
    check('share location: sends "I\'m at ///a.b.c (near …)" with a code that decodes to where you stand', d.mine && d.code && d.dist != null && d.dist < 3, d);
    const e = await page.evaluate(async () => {
      const { g, D, U } = M, pp = g.player.position, n = M.candidates(pp, 50)[2]; M.prep(n); D.clear();
      const hh = Math.floor(g.time.hour) + 3; D.make(n.id, 'pub', `${String(hh).padStart(2, '0')}:00`);
      U.openThread(n.id); await M.sleep(800);
      const chips = M.$$('.ph-qr button').map((b) => b.textContent);
      const inp = M.$('.ph-inp input'); inp.focus(); inp.value = 'x'; inp.dispatchEvent(new Event('input', { bubbles: true })); await M.sleep(100);
      const hidden = M.$('.ph-qr')?.classList.contains('hide'); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); await M.sleep(100);
      const shown = !M.$('.ph-qr')?.classList.contains('hide');
      [...M.$$('.ph-qr button')].find((b) => /See you there/.test(b.textContent))?.click(); await M.sleep(300);
      const m = M.lastMsg(n.id);
      // a counter-offer they made: "OK" / "Another time?"
      const o = M.candidates(pp, 50)[3]; M.prep(o); g.phones.text(o.id, 'player', 'Can\'t do 3. Half five?', { kind: 'chat' }); await M.sleep(200);
      o._arr = { offer: { do: 'meet', place: { id: 'cafe', name: 'Kettle & Crumb', kind: 'building', x: 0, z: 0 }, at: g.time.worldSeconds + 5 * 3600 }, t: g.time.worldSeconds };
      U.openThread(o.id); await M.sleep(700); const offerChips = M.$$('.ph-qr button').map((b) => b.textContent);
      M.$$('.ph-qr button').find((b) => b.textContent === 'OK')?.click(); await M.sleep(300); const ok = M.lastMsg(o.id);
      D.clear(); return { chips, hidden, shown, sent: m && `${m.who}: ${m.text}`, offerChips, ok: ok && `${ok.who}: ${ok.text}`, oId: o.id };
    });
    check('quick replies: plan chips, hidden while typing, tap sends', e.chips.includes('See you there') && e.chips.includes('Running late') && e.hidden && e.shown && e.sent === 'me: See you there!', e);
    check('quick replies: a counter-offer gives "OK" / "Another time?" and OK sends', e.offerChips.join() === 'OK,Another time?' && e.ok === 'me: OK', e.offerChips);
    await page.evaluate(() => { const inp = M.$('.ph-inp input'); inp.value = ''; inp.focus(); });
    await page.keyboard.type('meet me at the dri', { delay: 30 }); await page.waitForTimeout(400);
    const ac = await page.evaluate(() => M.$$('.ph-ac button').map((b) => b.textContent));
    await shot('thread');
    await page.keyboard.press('Tab'); await page.waitForTimeout(200);
    const acVal = await page.evaluate(() => M.$('.ph-inp input').value);
    await page.evaluate(() => { const inp = M.$('.ph-inp input'); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); });
    const acMore = await page.evaluate(() => ({ kett: M.U.apps.compose.suggest('see you at kett')?.list.map((p) => p.name), pub: M.U.apps.compose.suggest('fancy the pub? come to the sto')?.list.map((p) => p.name), none: M.U.apps.compose.suggest('i am fine thanks') }));
    check('autocomplete: "meet me at the dri" suggests Driftwood Clothing; Tab completes it', ac[0] === 'Driftwood Clothing' && ac.length <= 3 && acVal === 'meet me at Driftwood Clothing ', { ac, acVal, ...acMore });
    check('autocomplete: other places, and nothing for ordinary words', acMore.kett?.[0] === 'Kettle & Crumb' && /Stopped Clock/.test(acMore.pub?.[0] || '') && !acMore.none, acMore);

    // ── 5. typing indicator: appears, clears; brain resolving null; brain hanging ──
    const f0 = await page.evaluate(async () => {
      const { g, U, C } = M, n = M.candidates(g.player.position, 50)[4], mind = g.npcMind; M.prep(n);
      window.__origRemote = mind.remote; const orig = mind.remote;
      mind.remote = (nn, h, ch, o) => new Promise((res) => setTimeout(() => res(orig.call(mind, nn, h, ch, o)), 4000)); // a slow brain
      U.openThread(n.id); C.send(n.id, 'hello there, how are you doing?'); await M.sleep(200); C.jobs.get(n.id).readAt = 0;
      const appeared = await M.until(() => M.$('.ph-typingrow'), 12000);
      U.open('msgs'); await M.sleep(1100); const rowTyping = M.$$('.ph-row .ph-tyl').length > 0;
      U.openThread(n.id); await M.sleep(400);
      return { id: n.id, appeared: !!appeared, rowTyping, label: M.$('.ph-typingrow')?.innerText || '' };
    });
    await shot('typing');
    const f = await page.evaluate(async (slowId) => {
      const { g, U, C } = M, ns = M.candidates(g.player.position, 50), mind = g.npcMind, orig = window.__origRemote, out = {};
      const finish = async (id, label, extra = {}) => { const landed = await M.hurry(id, 40000); await M.sleep(600); const m = M.lastMsg(id); out[label] = { ...extra, landed, gone: !M.$('.ph-typingrow'), reply: m && `${m.who}: ${m.text}` }; };
      try {
        await finish(slowId, 'slow');
        const run = async (n, remote, label) => {
          M.prep(n); mind.remote = remote; U.openThread(n.id); C.send(n.id, 'hello there, how are you doing?'); await M.sleep(200); C.jobs.get(n.id).readAt = 0;
          const appeared = await M.until(() => M.$('.ph-typingrow'), 12000); await finish(n.id, label, { appeared: !!appeared });
        };
        await run(ns[5], () => new Promise((res) => setTimeout(() => res(null), 2500)), 'nullish');
        C.aiTimeoutMs = 4000; await run(ns[6], () => new Promise(() => {}), 'hang');
      } finally { mind.remote = orig; C.aiTimeoutMs = 25000; }
      out.fallbacks = C.stats.fallbacks || 0; return out;
    }, f0.id);
    console.log(JSON.stringify({ f0, f }, null, 1));
    check('typing: "… is typing" shows in the thread and on the Messages row, then clears when the reply lands', f0.appeared && f0.rowTyping && f.slow?.landed && f.slow.gone && /^them: /.test(f.slow.reply || ''), { ...f0, ...f.slow });
    check('typing: a brain that resolves null still gets a reply and the indicator clears', f.nullish?.appeared && f.nullish.landed && f.nullish.gone && /^them: /.test(f.nullish.reply || ''), f.nullish);
    check('typing: a brain that never answers times out to an offline reply', f.hang?.appeared && f.hang.landed && f.hang.gone && /^them: /.test(f.hang.reply || '') && f.fallbacks >= 2, f.hang);
    // ── 6. People ──
    const p = await page.evaluate(async () => {
      const { g, U } = M, worker = g.npcs.list.find((n) => n.jobKey === 'barista' || n.jobKey === 'baker') || g.npcs.list.find((n) => n.workPlace);
      for (const n of g.npcs.list.filter((x) => x.workPlace).slice(0, 4)) n.metPlayer = n.metPlayer || 1;
      worker.metPlayer = 2; worker.relationshipWithPlayer = 40;
      U.openPeople(); await M.sleep(700);
      const rows = M.$$('.ph-people .ph-row').map((r) => r.innerText.replace(/\n/g, ' | '));
      return { worker: worker.name, wid: worker.id, rows, n: rows.length, met: g.npcs.list.filter((n) => n.metPlayer).length };
    });
    await shot('people');
    const q = await page.evaluate(async ({ wid, name }) => {
      const { g, U } = M; const inp = M.$('.ph-search input'); inp.value = name.split(' ')[0]; inp.dispatchEvent(new Event('input', { bubbles: true })); await M.sleep(200);
      const found = M.$$('.ph-people .ph-row').map((r) => r.querySelector('b').textContent);
      inp.value = 'zzzz'; inp.dispatchEvent(new Event('input', { bubbles: true })); await M.sleep(100); const none = M.$$('.ph-people .ph-row').length;
      inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
      U.openPeople(wid); await M.sleep(600);
      return { found, none, person: M.$('.ph-person')?.innerText.replace(/\n/g, ' | ') || '' };
    }, { wid: p.wid, name: p.worker });
    await shot('person');
    check('people: lists the people you have met, with their job and workplace', p.n >= Math.min(5, p.met) && p.rows.some((r) => r.includes(p.worker) && /·/.test(r)), p.rows.slice(0, 6));
    check('people: search filters', q.found.includes(p.worker) && q.none === 0, { found: q.found, none: q.none });
    check('people: the profile says where they work and when, the street (rel 40), how they feel, buttons', /Works at .+, (mornings|days|long days|evenings|afternoons)/.test(q.person) && /\bOn [A-Z]/.test(q.person) && /Likes you|Fond of you/.test(q.person), q.person);
    await page.evaluate(async () => { M.U.open('contacts'); await M.sleep(600); }); await shot('contacts');
    // ── 7. Community (the town group chat), 8. Diary, 9. canvassing by text ──
    const t1 = await page.evaluate(async () => {
      const { g, U } = M, town = g.town; if (!town || town.stub) return { noTown: true };
      town.chat.markRead(); U.open('home'); await M.sleep(700);
      const icon = !!M.$('.ph-app[data-go=community]'), b0 = M.$('.ph-app[data-go=community] .badge')?.textContent || '0';
      const poster = (town.chat.members?.() || []).map((m) => m.id || m).find((id) => id !== 'player') || g.npcs.list.find((n) => n.age > 25).id;
      town.chat.post({ from: typeof poster === 'object' ? poster.id : poster, text: 'Anyone coming to the quiz at the Stopped Clock tonight?' }); await M.sleep(500);
      const b1 = M.$('.ph-app[data-go=community] .badge')?.textContent || '0', note = M.$('.ph-note-town')?.innerText || '';
      return { icon, b0, b1, unread: town.chat.unread(), note };
    });
    await shot('home_town');
    const t2 = await page.evaluate(async () => {
      const { g, U } = M; M.$('.ph-app[data-go=community]').click(); await M.sleep(900);
      const mounted = !!M.$('.ph-view .pg'), live = !g.time.hold, unread = g.town.chat.unread(), rows = M.$$('.ph-view .pg-list > *').length;
      return { mounted, live, unread, rows, screen: U.state.screen };
    });
    await shot('community');
    const t3 = await page.evaluate(async () => {
      const { g, U } = M; M.$('.ph-view .pg-back').click(); await M.sleep(500);
      const gone = !M.$('.pg'), home = U.state.screen, apps = U.apps.community.mounted;
      U.open('community'); await M.sleep(500); const again = !!M.$('.ph-view .pg'); U.close(); await M.sleep(300); const closedGone = !M.$('.pg');
      // Diary
      U.open('home'); await M.sleep(600); const dIcon = !!M.$('.ph-app[data-go=diary]'); M.$('.ph-app[data-go=diary]')?.click(); await M.sleep(800);
      const diaryOn = !!M.$('.dy-scrim.on'), phoneShut = !U.isOpen; g.diary?.close?.(); await M.sleep(300);
      return { gone, home, apps, again, closedGone, dIcon, diaryOn, phoneShut, holdAfter: g.time.hold };
    });
    console.log(JSON.stringify({ t1, t2, t3 }, null, 1));
    check('community: an app on the home screen whose badge goes up when a post arrives (+ a home note)', t1.icon && +t1.b1 === +t1.b0 + 1 && /Merrowby Community/.test(t1.note), t1);
    check('community: opening it mounts the group chat (live, marks read)', t2.mounted && t2.live && t2.unread === 0 && t2.rows > 0 && t2.screen === 'community', t2);
    check('community: Back and closing the phone unmount it', t3.gone && t3.home === 'home' && t3.apps === null && t3.again && t3.closedGone, t3);
    check('diary: the Diary app closes the phone and opens the journal panel; the clock is free after', t3.dIcon && t3.diaryOn && t3.phoneShut && !t3.holdAfter, t3);
    const cv = await page.evaluate(async () => {
      const { g, U, C } = M, T = g.town?.T; if (!T) return { noTown: true };
      g.debug.town.startElection(); const ph = g.town.election.current()?.phase; const ok = g.town.election.declareCandidate('player', { slogan: 'More buses' });
      const ns = M.candidates(g.player.position, 30), a = ns[7], b = ns[8]; M.prep(a); M.prep(b);
      C.send(a.id, 'Will you vote for me on polling day? I\'m standing for mayor.'); C.send(b.id, 'Lovely weather today');
      return { phase: ph, declared: ok, a: T.election.canvassed.includes(a.id), b: T.election.canvassed.includes(b.id), stat: C.stats.canvassed || 0 };
    });
    check('canvassing: a text about the vote counts as canvassing (an unrelated text does not)', cv.declared && cv.a && !cv.b && cv.stat >= 1, cv);
    const sv = await page.evaluate(() => { const s = M.g.phones.serialize(); return { people: !!s.people, talks: s.people?.talks?.length ?? null }; });
    check('save: the People app data rides along in the phones save', sv.people, sv);
  } catch (e) { console.log('ERROR', e.stack || e.message); results.push({ name: 'harness', ok: false }); }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  if (errors.length) { console.log(`--- ${errors.length} console errors ---`); console.log([...new Set(errors)].slice(0, 20).join('\n')); } else console.log('no console errors');
  child.kill(); await browser.close().catch(() => {}); process.exit(failed ? 1 : 0);
})();
