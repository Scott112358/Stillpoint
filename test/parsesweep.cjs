// Parser sweep (no browser): real sentences → the request, place and time the arrangement code reads from them.
//   node test/parsesweep.cjs
// Runs parseReq (npc/promises-talk.js) over the real layout with a stub ctx: now is a Wednesday 14:00. Each row says what
// it must give: do, place id, hour (0..24, or 'ask' = no hour yet, so the NPC asks "when?"), day offset, and now.
const path = require('path');
const { pathToFileURL } = require('url');
const src = (f) => pathToFileURL(path.join(__dirname, '..', 'src', f)).href;
const DAY = 86400;

(async () => {
  const L = await import(src('core/layout.js'));
  const { parseReq, jsonWhen } = await import(src('npc/promises-talk.js'));
  const { whenOf } = await import(src('npc/promises-parse.js'));
  const { encode } = await import(src('core/gridcode.js'));
  const now = 2 * DAY + 14 * 3600; // Wednesday (index 2), 14:00
  const res = L.RESIDENCES.find((r) => /^1\d /.test(r.name) && !/Alma/.test(r.name)) || L.RESIDENCES[0];
  const extra = [{ id: 'supermarket', name: 'Tidemark Supermarket', entrance: { x: 10, z: 10 }, facing: 0, type: 'shop' }];
  const npc = { id: 'n1', name: 'Test Person', first: 'Test', home: 'nowhere', age: 35, position: { x: 0, z: 0 }, traits: [] };
  const other = { id: 'n2', name: 'Jess Moss', first: 'Jess', home: 'x', age: 30 };
  const ctx = { layout: L, time: { worldSeconds: now, hour: 14, day: 3 }, world: { W: { extraPlaces: extra } }, npcs: { list: [npc, other], get: () => null }, player: { position: { x: 5, z: 5 } }, phones: null };
  const mind = { ctx, sys: { list: [npc, other] } };
  const code = encode(L.BOUNDS.x0 + 30, L.BOUNDS.z0 + 30);
  const hr = (at) => +(((at % DAY) / 3600)).toFixed(2), dayOf = (at) => Math.floor(at / DAY) - 2;
  let bad = 0, n = 0;
  const T = (text, want, o = {}) => {
    n++; let r; try { r = parseReq(mind, { ...npc, _arr: null }, text, 'text', { open: !!o.open }); } catch (e) { r = { err: e.message }; }
    const got = r ? { do: r.do, place: r.place?.id ?? null, hour: r.at == null ? 'ask' : hr(r.at), day: r.at == null ? (r.dayAt != null ? dayOf(r.dayAt) : null) : dayOf(r.at), now: !!r.now } : { do: null };
    const ok = Object.entries(want).every(([k, v]) => (typeof v === 'number' && typeof got[k] === 'number' ? Math.abs(got[k] - v) < 0.06 : got[k] === v));
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${JSON.stringify(text)} -> ${JSON.stringify(got)}${ok ? '' : `   wanted ${JSON.stringify(want)}`}`);
  };
  T('fancy a quick pint at seven?', { do: 'meet', place: 'pub', hour: 19, day: 0, now: false });
  T('fancy a quick coffee tomorrow?', { do: 'meet', place: 'cafe', hour: 'ask', day: 1, now: false });
  T("meet you for a pint at half seven, I'm on my way now", { do: 'meet', place: 'pub', hour: 19.5, now: false });
  T('shall we meet at the cafe at quarter to one', { do: 'meet', place: 'cafe', hour: 12.75, day: 1 });
  T('meet me at the pub at 7 p.m.', { do: 'meet', place: 'pub', hour: 19 });
  T("I'm working till 6 so meet me at the pub, say 7", { do: 'meet', place: 'pub', hour: 19 });
  T('meet me at the pub tonight at 12', { do: 'meet', place: 'pub', hour: 23.98, day: 0 });
  T('meet me at the pub later', { do: 'meet', place: 'pub', hour: 'ask', now: false });
  T('meet me at the pub on Friday', { do: 'meet', place: 'pub', hour: 'ask', day: 2, now: false });
  T('meet me at the pub on Friday at 8', { do: 'meet', place: 'pub', hour: 20, day: 2 });
  T('meet me at the pub next week', { do: 'meet', place: 'pub', hour: 'ask', now: false });
  T('meet me at the pub this weekend', { do: 'meet', place: 'pub', hour: 'ask', now: false });
  T('meet me at the pub after dinner', { do: 'meet', place: 'pub', hour: 19.5, now: false });
  T('meet me at the pub after work', { do: 'meet', place: 'pub', hour: 19.5, now: false });
  T('meet me at the pub in an hour', { do: 'meet', place: 'pub', hour: 15, day: 0 });
  T("sorry I can't meet tonight", { do: null });
  T("I can't meet you at 7 after all", { do: 'cancel' }, { open: true });
  T('what time do you get up?', { do: null });
  T('I need to get to work', { do: null });
  T('I walked to the shops this morning', { do: null });
  T('meet me at the park, not the pub, at 3', { do: 'meet', place: 'park', hour: 15 });
  T('come to the pub now', { do: 'meet', place: 'pub', hour: 14, now: true });
  T('meet me at Tidemark', { do: 'meet', place: 'supermarket', hour: 14, now: true });
  T(`meet me at ${code} at 3`, { do: 'meet', hour: 15, day: 0 });
  T(`meet me at ${res.name} at 7`, { do: 'meet', place: res.id, hour: 19, day: 0 });
  T('Did you call Jess about it?', { do: null });
  T('can you tell Jess that I will be late', { do: 'tell' });
  T('get home safe!', { do: null });
  T('go home', { do: 'go_home' });
  T('how was it when you get home?', { do: null });
  T('meet me at the pub at 14:30', { do: 'meet', place: 'pub', hour: 14.5, day: 0 });
  T('meet me at the pub at half 6', { do: 'meet', place: 'pub', hour: 18.5 });
  T('meet me at the cafe at 9', { do: 'meet', place: 'cafe', hour: 21, day: 0 });
  T('meet me at the cafe tomorrow at 9', { do: 'meet', place: 'cafe', hour: 9, day: 1 });
  T('meet me at the cafe tomorrow morning', { do: 'meet', place: 'cafe', hour: 10, day: 1 });

  { // "on Friday" → they ask what time → "8?" finishes it, on the Friday
    n++; const first = parseReq(mind, { ...npc, _arr: null }, 'meet me at the pub on Friday', 'text', { open: false });
    const r = parseReq(mind, { ...npc, _arr: { partial: first, t: now } }, '8?', 'text', { open: false });
    const ok = r?.do === 'meet' && r.place?.id === 'pub' && dayOf(r.at) === 2 && hr(r.at) === 20; if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  partial day kept: "8?" after "on Friday" -> ${r && hr(r.at)} day+${r && dayOf(r.at)}`);
  }
  // the AI's plan time: 24-hour clock + day
  const J = (j, hour, day, nowFlag = false) => { n++; const r = jsonWhen(j, now), ok = Math.abs(hr(r.at) - hour) < 0.06 && dayOf(r.at) === day && r.now === nowFlag; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  AI ${JSON.stringify(j)} -> ${hr(r.at)} day+${dayOf(r.at)} now=${r.now}${ok ? '' : `   wanted ${hour} day+${day}`}`); };
  J({ time: '09:00' }, 9, 1); J({ time: '09:00', day: 'tomorrow' }, 9, 1); J({ time: '19:30' }, 19.5, 0); J({ time: '19:30', day: 'friday' }, 19.5, 2); J({ time: 'now' }, 14, 0, true); J({ time: '07:00', day: 'tomorrow' }, 7, 1);
  // whenOf alone
  const W = (text, f) => { n++; const r = whenOf(text, now), ok = f(r); if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  whenOf ${JSON.stringify(text)} -> ${JSON.stringify(r)}`); };
  W('right now', (r) => r?.now === true); W('not now, at 8', (r) => r && !r.now && hr(r.at) === 20); W('quarter to one', (r) => hr(r.at) === 12.75); W('7 p.m.', (r) => hr(r.at) === 19);
  console.log(`\n${n - bad}/${n} passed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
