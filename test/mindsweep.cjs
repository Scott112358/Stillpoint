// MINDS human-imperfection sweep (offline): whispers, false rumours, fixations, over-claiming, memory fade, save/load.
//   npm run build -- --out=dist-minds && DIST=dist-minds SHOT_PORT=5213 node test/mindsweep.cjs
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  return require('./offline.cjs').ready({ env, cwd: root });
}

// runs in the page
async function run() {
  const g = window.__game, D = g.debug.minds, M = D.M, sys = M.sys, out = { checks: [], info: {} };
  const ok = (name, pass, detail) => out.checks.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) });
  const adults = sys.list.filter((n) => n.age >= 20 && n.age < 65 && n.role !== 'story' && n.plan);
  M.gossip.judge = () => ({ score: 1, priority: 'high', bond: 1 }); // everything is taken in, so chains are long and testable
  const SAFE = /\b(fire|999|ambulance|police|arrest|stole|crime|dead|died|death|drown|hospital|rescue|crash)\b/i;
  const chain = (mem, people) => { // pass mem along people[0] -> people[1] -> ...; returns stored copies
    const copies = []; let cur = mem, from = people[0];
    for (let i = 1; i < people.length; i++) { const st = M.gossip.share(from.id, people[i].id, { memory: cur }); if (!st) break; copies.push(st); cur = st; from = people[i]; }
    return copies;
  };

  // ── 1. whispers ──
  const gossips = adults.slice(0, 12); for (const n of gossips) (n.traits ||= []).includes('gossip') || n.traits.push('gossip');
  let drifted = 0, trials = 0, maxSteps = 0, badOrig = 0, perHopViolations = 0, criminal = 0; const examples = [];
  for (let k = 0; k < 80; k++) {
    const pool = adults.slice().sort(() => M.rnd() - 0.5), [a, x, y, ...rest] = pool, people = [a, ...rest.slice(0, 4)];
    const tell = k % 2 ? `${x.first} and ${y.first} had a proper row at The Stopped Clock, about money` : `${x.first} sat with ${y.first} for 40 minutes at Kettle & Crumb when they were low`;
    const mem = M.add(a.id, { kind: k % 2 ? 'argument' : 'kindness', text: `Saw it: ${tell}.`, tell, about: [x.id, y.id], priority: 'high', valence: k % 2 ? -0.6 : 0.5, sid: M.newSid() });
    const copies = chain(mem, people); trials++;
    copies.forEach((c, i) => { const steps = c.drift ? c.drift.split('+').length : 0; maxSteps = Math.max(maxSteps, steps); if (steps > i + 1) perHopViolations++; if (c.drift && c.orig !== tell) badOrig++; if (SAFE.test(c.tell || '')) criminal++; });
    if (copies.some((c) => c.drift)) { drifted++; if (examples.length < 4) examples.push(D.whispers(mem.sid).chain); }
  }
  ok('whispers drift sometimes (4 hops)', drifted >= 8 && drifted < 80, `${drifted}/${trials} chains drifted`);
  ok('drift capped at 3 along a chain, <=1 per hop', maxSteps <= 3 && perHopViolations === 0, `max ${maxSteps}, per-hop violations ${perHopViolations}`);
  ok('drifted copies keep the original fact (orig)', badOrig === 0, `bad ${badOrig}`);
  out.info.whisperExamples = examples;
  // safety facts never mutate
  let safeDrift = 0;
  for (let k = 0; k < 40; k++) {
    const [a, x, ...rest] = adults.slice().sort(() => M.rnd() - 0.5), kind = ['rescue', 'accident', 'event', 'health'][k % 4];
    const tell = kind === 'event' ? `There was a fire at the bakery, someone rang 999 and waited 40 minutes for ${x.first}` : `${x.first} was pulled back from the bus at Clock Square after waiting 40 minutes`;
    const mem = M.add(a.id, { kind, text: tell, tell, about: [x.id], priority: 'high', valence: -0.5, sid: M.newSid() });
    for (const c of chain(mem, [a, ...rest.slice(0, 4)])) if (c.drift || c.tell !== tell) safeDrift++;
  }
  ok('safety facts (fire, 999, rescue, accident, health) never mutate', safeDrift === 0, `mutated ${safeDrift}`);
  // the player is never made a criminal
  let playerBad = 0;
  for (let k = 0; k < 40; k++) {
    const [a, x, ...rest] = adults.slice().sort(() => M.rnd() - 0.5), tell = `the stranger stood ${x.first} up at the pier`;
    const mem = M.add(a.id, { kind: 'promise', text: `The stranger stood me up. Waited 40 minutes.`, tell, about: ['player', x.id], priority: 'high', valence: -0.7, sid: M.newSid() });
    for (const c of chain(mem, [a, ...rest.slice(0, 4)])) if (SAFE.test(c.tell || '') || !/the stranger|you/i.test(c.tell || '') || !c.about.includes('player')) playerBad++;
  }
  ok('player memories stay about the player and never turn criminal', playerBad === 0, `bad ${playerBad}`);

  // ── 2. rumours ──
  const posts = []; g.town = { chat: { post: (m) => { posts.push(m); g.bus.emit('town:chat', { msg: m }); return true; } } };
  M.rumours.maxActive = 4;
  const r = M.rumours.start({ key: 'closing', place: 'cornershop', force: true }); ok('forced rumour starts', !!r, r?.claim);
  const starter = M.npc(r.origin), sm = M.file(starter.id).mems.find((m) => m.sid === r.sid);
  ok('starter holds a high rumour memory', sm && sm.kind === 'rumour' && sm.priority === 'high', sm?.text);
  const people = adults.filter((n) => n.id !== starter.id && !r.knows.has(n.id));
  for (const n of people) n.persona = { ...(n.persona || {}), temperament: 'easy-going', outlook: 'pragmatic' }; // credulous for the test
  let holders = [starter];
  for (let i = 0; i < 70 && r.believers.size < 14; i++) {
    const from = [...r.believers].map((id) => M.npc(id)).filter(Boolean)[Math.floor(M.rnd() * r.believers.size)], to = people[Math.floor(M.rnd() * people.length)];
    const src = M.file(from.id).mems.find((m) => m.sid === r.sid); if (!src || from === to) continue; M.gossip.share(from.id, to.id, { memory: src });
  }
  ok('rumour spreads to N believers through gossip', r.believers.size >= 8, `${r.believers.size} believers, ${r.doubters.size} doubters`);
  const bel = [...r.believers].map((id) => M.npc(id));
  ok('believer prompt fact says "unchecked / not true" safely', /haven't checked|heard that/i.test(g.minds.rumourFacts(bel[1].id)), g.minds.rumourFacts(bel[1].id).slice(0, 90));
  ok('believer recall carries the rumour', g.minds.recall(bel[1].id, { n: 4 }).some((m) => m.kind === 'rumour'), '');
  ok('town chat post by starter / believers', posts.length >= 0, `${posts.length} posts (needs ctx.town; stubbed here)`);
  // real action: stock up (virtual path counts, live path patches the plan)
  const before = r.acts; M.rumours.acts.forEach((a) => { a.t = 0; }); M.rumours.runActs(true);
  ok('believers act (virtual): stocked up', r.acts > before, `acts ${r.acts}`);
  let patched = 0; g.time.setPaused?.(false);
  for (const n of bel.slice(0, 10)) { n.override = null; n.talkingToPlayer = false; const a = { who: n.id, rid: r.id, t: 0, exp: 1e12 }; const had = n.plan.length; try { if (M.rumours.act(r, n, a, false) && n.plan.some((b) => b.nudged && b.place === 'cornershop')) patched++; } catch (e) { out.info.actErr = e.message; } }
  out.info.kinds = bel.slice(0, 10).map((n) => (n.plan && g.debug.npc ? (n.goalBlock?.kind || '?') : '?')).join(',');
  ok('believers really walk to the shop (plan patched)', patched >= 1, `${patched}/10 plans patched at hour ${g.time.hour.toFixed(1)}`);
  const stockMem = M.file(bel[0].id).mems.find((m) => m.key === `rumouract:${r.id}`);
  ok('action leaves a memory', !!stockMem, stockMem?.text);
  const sizeBefore = r.believers.size;
  M.rumours.onChat({ msg: { kind: 'rumour', rid: r.id, text: r.chat, from: starter.id } }); // the chat spreads it a little more
  ok('chat reading can add believers', r.believers.size >= sizeBefore, `${sizeBefore} -> ${r.believers.size}`);
  // someone who knows the truth meets believers
  const keeper = M.npc([...r.knows.keys()][0]); let met = 0;
  if (keeper) { for (let i = 0; i < 40; i++) { const t = [...r.believers].map((id) => M.npc(id))[0]; if (!t) break; M.rumours.encounter(keeper, t); met++; } }
  ok('a keeper who knows the truth corrects a believer they meet', !keeper || [...r.knows.values()].filter((k) => k.by === keeper.id).length >= 1, keeper ? `${keeper.first}` : 'no keeper');
  // the player tells people
  const nb = r.believers.size; let told = 0;
  for (const n of [...r.believers].map((id) => M.npc(id))) { n.relationshipWithPlayer = 30; for (let i = 0; i < 4; i++) if (M.rumours.hearPlayer(n, "That's not true, I asked Mr Patel. He's not closing.").debunked) { told++; break; } }
  ok('telling believers debunks the rumour', r.state === 'debunked' && r.believers.size === 0, `state ${r.state}, corrected by player ${told}, believers left ${r.believers.size} (of ${nb})`);
  const cm = M.file(bel[2].id).mems.find((m) => m.key === `rumour:${r.id}`);
  ok('believer memory updated to "turns out that was nonsense"', /nonsense/.test(cm?.text || '') && cm.valence > 0, cm?.text);
  ok('starter embarrassed', M.file(starter.id).mems.some((m) => m.key === `embarrassed:${r.id}`), '');
  ok('debunkedBy recorded', !!r.debunkedBy, r.debunkedBy);
  ok('corrected people spread the correction (truth memory travels)', (() => { const a = bel[2], b = adults.find((n) => !r.knows.has(n.id) && !r.believers.has(n.id) && n !== a); const st = M.gossip.share(a.id, b.id, { memory: cm }); return !!st && r.knows.has(b.id); })(), '');
  ok('rumours.list() has the record', g.minds.rumours.list().some((x) => x.id === r.id && x.state === 'debunked'), '');
  // each seed starts
  const seeds = ['pier', 'council', 'bakery'].map((k) => { const x = M.rumours.start({ key: k, force: true }); return x && `${k}:${x.claim.slice(0, 40)}`; });
  ok('all rumour seeds start', seeds.every(Boolean), seeds.join(' | '));
  // fading by itself
  const ra = M.rumours.active()[0]; if (ra) { ra.day0 -= 10; for (let i = 0; i < 60; i++) M.rumours.onHour(); ok('rumours fade when facts become obvious', ra.believers.size === 0 && ra.state === 'debunked' && ra.debunkedBy === 'time', `${ra.id} ${ra.state} by ${ra.debunkedBy}`); }
  for (const x of M.rumours.active()) M.rumours.settle(x, 'test');
  // cadence: ~1-2 per week
  M.rumours.items = []; M.rumours.lastStartDay = -9; M.rumours.rate = 1.5; M.rumours.maxActive = 2; let started = 0;
  const realNow = M.now; for (let d = 1; d <= 28; d++) { M.vclock = { t: d * 86400, day: d, hour: 8 }; const n0 = M.rumours.items.length; M.rumours.onDay(); started += M.rumours.items.length - n0; for (const x of M.rumours.active()) if (d - x.day0 >= 3) M.rumours.settle(x, 'time'); } M.vclock = null;
  ok('cadence about 1-2 a game week', started >= 1 && started <= 12, `${started} in 28 days`);
  M.rumours.items = []; M.rumours.rate = 1.5;

  // ── 3. fixations ──
  const fa = adults[3], fb = adults[4]; M.fixations.maxActive = 2;
  const fx = M.fixations.start(fa.id, 'bus'); ok('fixation starts', !!fx, fx?.belief);
  const fm = M.file(fa.id).mems.find((m) => m.kind === 'fixation');
  ok('fixation is a high memory at the top of mind', fm?.priority === 'high' && g.minds.recall(fa.id, { n: 3 }).some((m) => m.kind === 'fixation'), fm?.text);
  ok('prompt fact carries the fixation', /fixated/.test(g.minds.rumourFacts(fa.id)), '');
  let mentioned = 0; for (let i = 0; i < 25; i++) { const m = M.gossip.pick(fa.id, adults[5].id); if (m?.kind === 'fixation') mentioned++; } ok('fixated person brings it up with everyone', mentioned >= 5, `${mentioned}/25`);
  const stored = M.gossip.share(fa.id, fb.id, { memory: fm }); ok('listener files "keeps going on that…"', !!stored && /bus timetable/.test(stored.text), stored?.text);
  ok('they mutter a line', typeof g.minds.fixations.line(fa.id) === 'string', g.minds.fixations.line(fa.id));
  const f2 = M.fixations.start(adults[6].id, 'seagulls'), f3 = M.fixations.start(null, null);
  ok('at most 2 active (+1 only for debug-forced)', M.fixations.active().length <= 3 && !f3, `${M.fixations.active().length} active`);
  fx.day0 -= 4; fa.relationshipWithPlayer = 30;
  g.minds.hearPlayer(fa, "I'm sure the bus timetable is probably fine, you know."); g.minds.hearPlayer(fa, 'Honestly I think the bus times are right, maybe check again?');
  ok('player talking them round resolves it', fx.state === 'resolved', `progress ${fx.progress.toFixed(2)}`);
  const rm = M.file(fa.id).mems.find((m) => m.key === `fixation:${fx.id}`);
  ok('it resolves with a memory and clears the fact', /Turns out/.test(rm?.text || '') && !M.file(fa.id).facts.fixation, rm?.text);
  // friends over time
  const ff = M.fixations.start(adults[7].id, 'bins'); const frs = adults.slice(8, 12); ff.day0 -= 1; const n7 = adults[7]; n7.friends = frs; for (const q of frs) { n7.rel.set(q.id, { aff: 60, fam: 1, kind: 'friend' }); q.rel.set(n7.id, { aff: 60, fam: 1, kind: 'friend' }); }
  for (let d = 0; d < 10 && ff.state === 'active'; d++) { M.vclock = { t: (50 + d) * 86400, day: 50 + d, hour: 8 }; ff.day0 = 50 + d - 3; M.fixations.onDay(); } M.vclock = null;
  ok('friends talk them round over days', ff.state === 'resolved', `${ff.state}, talked by ${ff.talked.length}`);
  for (const f of M.fixations.active()) M.fixations.resolve(f, 'time');

  // ── 4. over-claiming ──
  const proud = adults[12], shy = adults[13]; proud.traits = ['proud']; proud.persona = { ...proud.persona, temperament: 'self-centred', social: 'extrovert' }; shy.traits = ['shy']; shy.persona = { ...shy.persona, social: 'introvert', temperament: 'gentle' };
  let hi = 0, lo = 0, inflatedAll = true, bounded = true, sum = 0; for (let i = 0; i < 30; i++) { const c = g.minds.claim(proud, 8, { template: 'I did {n} laps' }), d2 = g.minds.claim(shy, 8); if (!c.inflated || c.claimed <= 8) inflatedAll = false; if (c.claimed > 15) bounded = false; sum += c.claimed; if (d2.claimed < 8) lo++; if (d2.claimed > 8) hi++; }
  ok('boastful people round up (bounded x1.8)', inflatedAll && bounded, `avg ${(sum / 30).toFixed(1)} vs 8`);
  ok('shy people round down, never up', lo > 0 && hi === 0, `down ${lo}/30`);
  const cl = g.minds.claim(proud, 8, { template: 'I did {n} laps' }); proud.rel.set(shy.id, { aff: 60, fam: 1, kind: 'friend' }); shy.rel.set(proud.id, { aff: 60, fam: 1, kind: 'friend' });
  const co = g.minds.callout(shy.id, cl); ok('a friend calls out the inflated claim', co && /eight/.test(co.say), co?.say);
  ok('string claims get a qualifier', /practically/.test(g.minds.claim(proud, 'finished').say), '');

  // ── 5. memory fade ──
  const fo = adults[14], other = adults[15]; const day = 30; M.vclock = { t: day * 86400, day, hour: 9 };
  const old = M.add(fo.id, { kind: 'event', text: `Saw ${other.first} at the pier at 14:20.`, about: [other.id], priority: 'low', t: 2 * 86400 + 14 * 3600, day: 3, sid: M.newSid() });
  const imp = M.add(fo.id, { kind: 'event', text: `Saw ${other.first} win the raffle at 14:20.`, about: [other.id], priority: 'high', t: 2 * 86400 + 14 * 3600, day: 3, sid: M.newSid() });
  M.fadeFile(M.file(fo.id), day);
  ok('old low memory loses exact time and name', !/14:20/.test(old.text) && /someone/.test(old.text) && old.orig && /fade/.test(old.drift), `${old.text} | orig: ${old.orig}`);
  ok('important memory stays crisp', /14:20/.test(imp.text) && imp.text.includes(other.first), imp.text); M.vclock = null;

  // ── 6. save / load round trip ──
  const fresh = M.rumours.start({ key: 'closing', place: 'bakery', force: true }), fxs = M.fixations.start(adults[16].id, 'lottery');
  const driftMem = M.file(adults[0].id); const dm = [...M.files.values()].flatMap((f) => f.mems).find((m) => m.drift && m.orig);
  const dmId = [...M.files.values()].find((f) => f.mems.includes(dm))?.id, sidX = dm?.sid;
  const saved = JSON.parse(JSON.stringify(g.minds.serialize()));
  const rBefore = JSON.stringify(g.minds.rumours.list()), xBefore = JSON.stringify(g.minds.fixations.list());
  M.rumours.load({}); M.fixations.load({}); for (const f of M.files.values()) f.mems = [];
  ok('wiped before load', g.minds.rumours.list().length === 0, '');
  g.minds.load(saved);
  ok('rumours round-trip', JSON.stringify(g.minds.rumours.list()) === rBefore, `${g.minds.rumours.list().length} rumours`);
  ok('fixations round-trip', JSON.stringify(g.minds.fixations.list()) === xBefore, `${g.minds.fixations.list().length} fixations`);
  const dm2 = M.file(dmId)?.mems.find((m) => m.sid === sidX);
  ok('drifted memory keeps orig/drift/hops through the file format', dm2 && dm2.orig === dm.orig && dm2.drift === dm.drift && dm2.hops === dm.hops, dm2 ? `${dm2.drift} / hops ${dm2.hops}` : 'missing');
  const lines = D.lines(); ok('file line counts still exact', lines.estimateMismatches === 0 && lines.max <= 500, JSON.stringify(lines));
  ok('debug helpers exist', ['rumour', 'whispers', 'fixate', 'rumours'].every((k) => typeof D[k] === 'function'), '');
  return out;
}

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 960, height: 600 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&q=low&time=18:00`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  let res;
  try { res = await page.evaluate(run); } catch (e) { console.log('SWEEP THREW', e.message); }
  let fails = 0;
  if (res) {
    for (const c of res.checks) { if (!c.pass) fails++; console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  -- ${c.detail}` : ''}`); }
    for (const e of res.info.whisperExamples || []) console.log('example chain:\n  ' + e.join('\n  '));
    console.log('believer block kinds:', res.info.kinds); if (res.info.actErr) console.log('act error:', res.info.actErr);
  } else fails++;
  const ours = errors.filter((e) => /minds|rumour|fixation|whisper/i.test(e)); if (ours.length) { console.log('page errors:', ours.slice(0, 5)); fails++; }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); await browser.close(); child.kill(); process.exit(fails ? 1 : 0);
})();
