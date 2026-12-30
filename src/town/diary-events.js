// Real bus events -> diary items (each with a plain fact `text`, a newspaper `head` and an interest weight `w`).
// Nothing here invents: every sentence is built only from the event's own payload and names looked up by id.
// Handlers are best-effort and null-safe: other builders' modules (town, ambitions, rumours) may not exist yet.
import { minsWords, joinNames, cap, gbp, clockStr } from './diary-words.js';

import { headline } from '../story/events/evidence.js';
const SERVICE = { fire: 'Fire crews', police: 'Police', ambulance: 'Paramedics' };
const MEAL = { tea: 'for tea', dinner: 'for dinner', sunday: 'for Sunday lunch', kids: 'to play', kidsWk: 'to play', visit: 'for a cuppa' };
const dot = (s) => (/[.!?"]$/.test(s) ? s : `${s}.`);
const low = (s) => (/^(they|the|it|a|an|someone|there|people)/i.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const textOf = (e) => e && (e.text || e.summary || e.headline || e.title || e.label || e.what || null);

export function wireEvents(D, ctx, A) {
  const bus = ctx.bus, S = D.S;
  const nm = (id) => D.npcName(id), fn = (id) => D.firstName(id);
  const on = (ev, f) => bus.on(ev, (e) => { if (e?.sim) return; try { f(e || {}); } catch (err) { console.warn(`[diary] ${ev}`, err); } });
  const shop = (id) => D.placeName(id);
  const scrubT = (t) => t;
  const atPlace = (pl) => (/^(in|at|outside|on|near|by) /i.test(pl) ? pl : `at ${pl}`);

  // ── meetings the player made by phone or in person ──
  on('phones:plan', (e) => {
    const P = (S.plans[e.id] ||= { npc: e.npc, since: null });
    const rec = ctx.phones?.plans?.recs?.find((r) => r.id === e.id);
    if (rec) { P.pname = rec.place?.name || P.pname; P.x = rec.place?.x ?? P.x; P.z = rec.place?.z ?? P.z; }
    if (e.place && !P.pname) P.pname = D.placeName(e.place);
    if (e.state === 'waiting' && P.since == null) P.since = ctx.time.worldSeconds;
    if (e.state !== 'done') return;
    delete S.plans[e.id];
    const who = nm(e.npc); if (!who) return;
    const pl = atPlace(P.pname || 'the meeting place'), mins = P.since != null ? (ctx.time.worldSeconds - P.since) / 60 : 0, at = P.x != null ? { x: P.x, z: P.z } : null;
    const base = { kind: 'meet', npcs: [e.npc], place: P.pname || null, at };
    if (e.result === 'met') D.add({ ...base, w: 1.5, text: `${who} met the stranger ${pl}${mins >= 8 ? ` after waiting ${minsWords(mins)}` : ''}.`, head: `${fn(e.npc)} meets a stranger ${pl}` });
    else if (e.result === 'stoodup') D.add({ ...base, w: 2.4, text: `${who} waited ${mins >= 3 ? `${minsWords(mins)} ` : ''}${pl} for a stranger who never came.`, head: `${fn(e.npc)} left waiting ${pl}`, key: `stood:${e.npc}` });
    else if (e.result === 'npcFailed') D.add({ ...base, w: 1.2, text: `${who} was due to meet the stranger ${pl} but never made it.`, head: `${fn(e.npc)} misses a meeting ${pl}` });
    else if (e.result === 'playerCancelled') D.add({ ...base, w: 0.8, text: `The stranger called off a meeting with ${who}.`, head: `${fn(e.npc)}’s meeting called off`, key: `cx:${e.npc}` });
  });

  // ── fires, 999 and accidents ──
  on('life:fire', (e) => {
    if (e.state !== 'start') return;
    const where = e.placeId ? shop(e.placeId) : D.where(e);
    D.add({ kind: 'fire', w: 5, text: `A fire broke out at ${where}.`, head: `Fire at ${where}`, place: where, at: Number.isFinite(e.x) ? { x: e.x, z: e.z } : null, key: `fire:${e.id || where}` });
  });
  on('phones:dispatch', (e) => {
    if (e.stage !== 'resolved') return;
    const who = SERVICE[e.service] || 'Crews', where = D.where(e.at);
    if (e.service === 'fire') { // the crews belong to the fire already in the book, not a second item
      const fires = D.itemsOf(ctx.time.day).filter((i) => i.kind === 'fire' && /^fire:/.test(i.key || ''));
      const near = e.at ? fires.filter((i) => i.at && Math.hypot(i.at.x - e.at.x, i.at.z - e.at.z) < 70).sort((a, b) => Math.hypot(a.at.x - e.at.x, a.at.z - e.at.z) - Math.hypot(b.at.x - e.at.x, b.at.z - e.at.z))[0] : null;
      const f = near || (fires.length === 1 ? fires[0] : null);
      if (f && !f.crews) { f.crews = true; f.text = `A fire broke out at ${f.place || where}, and the fire brigade turned out.`; f.w += 0.5; return; }
    }
    const why = e.reason ? `, after a report of ${String(e.reason).toLowerCase().replace(/[.]+$/, '')}` : '';
    D.add({ kind: e.service === 'fire' ? 'fire' : 'emergency', w: e.service === 'fire' ? 4 : 2.6, text: `${who} were called to ${where}${why}.`, head: `${who} called to ${where}`, place: where, at: e.at || null, key: `disp:${e.id}` });
  });
  on('lives:incident', (e) => { if (e.text) D.add({ kind: 'health', w: 3.4, text: dot(e.text), head: e.text, npcs: [e.npc], at: e.at || null, key: `inc:${e.npc}:${e.kind}` }); });
  on('lives:admitted', (e) => { const w = nm(e.npc); if (w) D.add({ kind: 'health', w: 2.8, text: `${w} was taken into St Agnes${e.reason ? ` (${String(e.reason).toLowerCase()})` : ''}.`, head: `${fn(e.npc)} taken into St Agnes`, npcs: [e.npc], key: `adm:${e.npc}` }); });
  on('lives:sick', (e) => {
    if (!nm(e.npc) || (e.illness && /^(none|well)$/i.test(e.illness))) return;
    const data = { names: [nm(e.npc)] };
    const build = (it) => { const a = it.data.names; it.text = `${joinNames(a, 5)} ${a.length > 1 ? 'were' : 'was'} laid up with something going round.`; it.head = a.length > 2 ? 'Bug going round town' : `${a[0]} under the weather`; };
    D.add({ kind: 'health', w: 0.9, text: `${data.names[0]} was laid up with something going round.`, head: `${data.names[0]} under the weather`, npcs: [e.npc], key: 'sick', data }, (old) => { for (const n of data.names) if (!old.data.names.includes(n)) old.data.names.push(n); build(old); });
  });

  // ── the high street ──
  const rebuildShort = (it) => {
    const d = it.data, a = d.items.map((x) => x.name);
    it.text = a.length === 1 ? `${cap(d.shopN)} had sold out of ${a[0]} by ${d.items[0].at}${d.names.length ? `, and ${joinNames(d.names, 4)} had to go without or go elsewhere` : ''}.` : `${cap(d.shopN)} ran out of ${joinNames(a, 4)} before the day was done.`;
    it.head = a.length === 1 ? `${cap(d.shopN)} runs out of ${a[0]}` : `${cap(d.shopN)} runs short of ${a.length} things`;
  };
  on('econ:shortage', (e) => {
    const m = String(e.text || '').match(/sold out of (.+?) by (\d\d:\d\d)/); if (!m) { if (e.text) D.add({ kind: 'shop', w: 2.4, text: cap(dot(e.text)), head: cap(e.text), place: shop(e.placeId), key: `short:${e.placeId}:${e.item}` }); return; }
    const shopN = shop(e.placeId), data = { shopN, items: [{ name: m[1], at: m[2], id: e.item }], names: [] };
    const it = D.add({ kind: 'shop', w: 2.4, text: cap(dot(e.text)), head: cap(e.text), place: shopN, key: `short:${shopN}`, data }, (old) => { if (!old.data.items.some((x) => x.id === e.item)) old.data.items.push(data.items[0]); rebuildShort(old); });
    if (it && it.data === data) rebuildShort(it);
  });
  on('econ:soldOut', (e) => {
    if (!nm(e.npc)) return;
    const shopN = shop(e.placeId), item = String(e.item || 'what they wanted').replace(/_/g, ' ');
    const short = D.itemsOf(ctx.time.day).find((i) => i.key === `short:${shop(e.placeId)}` && i.data?.items);
    if (short) { if (!short.data.names.includes(fn(e.npc))) short.data.names.push(fn(e.npc)); rebuildShort(short); short.text = scrubT(short.text); short.w += 0.2; return; }
    const data = { names: [fn(e.npc)], shopN, item };
    const build = (it) => { const d = it.data; it.text = `${cap(d.shopN)} was out of ${d.item}; ${joinNames(d.names, 4)} had to go without or go elsewhere.`; it.head = `${cap(d.shopN)} runs out of ${d.item}`; };
    D.add({ kind: 'shop', w: 1.1, text: `${cap(shopN)} was out of ${item}; ${data.names[0]} had to go without or go elsewhere.`, head: `${cap(shopN)} runs out of ${item}`, npcs: [e.npc], place: shopN, key: `went:${e.placeId}:${e.item}`, data },
      (old) => { if (!old.data.names.includes(fn(e.npc))) old.data.names.push(fn(e.npc)); build(old); });
  });
  on('econ:sale', (e) => {
    if (!(e.price >= 30)) return;
    const who = e.buyer === 'player' ? 'The stranger' : nm(e.buyer) || 'A visitor', item = String(e.item || '').replace(/_/g, ' ');
    D.add({ kind: 'money', w: e.buyer === 'player' ? 1.4 : 1.2, text: `${who} spent ${gbp(e.price)}${item ? ` on ${item}` : ''} at ${shop(e.placeId)}.`, head: `${gbp(e.price)} sale at ${shop(e.placeId)}`, npcs: e.buyer === 'player' ? [] : [e.buyer], place: shop(e.placeId), key: `sale:${e.placeId}:${e.buyer}` });
  });
  on('econ:bigShop', (e) => { const w = nm(e.npc); if (w && e.spent >= 25) D.add({ kind: 'money', w: 0.9, text: `${w} did a big shop (${gbp(e.spent)}) at ${shop(e.placeId)}.`, head: `${fn(e.npc)}’s big shop`, npcs: [e.npc], place: shop(e.placeId), key: `big:${e.npc}` }); });
  on('econ:decision', (e) => {
    if (e.action === 'hold' || e.action === 'player' || !e.wire) return;
    D.add({ kind: 'shop', w: 1.4, text: dot(cap(e.wire)), head: cap(e.wire), npcs: e.npc ? [e.npc] : [], place: shop(e.placeId), key: `dec:${e.placeId}:${e.action}` });
  });
  on('econ:shock', (e) => { if (e.text) D.add({ kind: 'money', w: 3, text: dot(cap(e.text)), head: cap(e.text), key: `shock:${e.kind}` }); });
  on('econ:struggling', (e) => {
    const t = shop(e.placeId); const o = e.npc ? nm(e.npc) : null;
    const text = e.how === 'owner' && o ? `${o} put £${e.amount} of their own savings into ${t} to keep it going.` : e.how === 'loan' ? `${t} had to borrow from the bank to stay open.` : `${t} was in real trouble, with wages and deliveries at risk.`;
    D.add({ kind: 'money', w: 2.6, text, head: e.how === 'none' ? `${t} in trouble` : `${t} fights to stay open`, npcs: e.npc ? [e.npc] : [], place: t, key: `strug:${e.placeId}` });
  });
  on('econ:wagesShort', (e) => { D.add({ kind: 'money', w: 1.8, text: `${cap(shop(e.payer))} could not pay everyone in full today.`, head: `${cap(shop(e.payer))} short on wages`, npcs: e.npc ? [e.npc] : [], key: `wages:${e.payer}` }); });
  on('econ:advert', (e) => { if (e.text && e.channel !== 'internal') D.add({ kind: 'shop', w: 0.8, text: `${cap(shop(e.placeId))} put up an advert: “${String(e.text).replace(/[.!]+$/, '')}”.`, head: `${cap(shop(e.placeId))} advertises`, place: shop(e.placeId), key: `ad:${e.placeId}` }); });
  on('econ:price', (e) => {
    const rel = e.from ? (e.to - e.from) / e.from : 0; if (Math.abs(rel) < (e.item === 'power' ? 0.04 : 0.18)) return;
    const what = e.item === 'power' ? 'the power co-op tariff' : `the price of ${String(e.item).replace(/_/g, ' ')} at ${shop(e.placeId)}`;
    D.add({ kind: 'money', w: e.item === 'power' ? 1.8 : 1.1, text: `${cap(what)} went ${e.to > e.from ? 'up' : 'down'}, from ${e.item === 'power' ? e.from : gbp(e.from)} to ${e.item === 'power' ? e.to : gbp(e.to)}.`, head: `${cap(what)} ${e.to > e.from ? 'rises' : 'falls'}`, key: `price:${e.item}:${e.placeId}` });
  });
  on('lives:serviceChanged', (e) => {
    const name = e.name || shop(e.placeId); if (!e.inHours && !(e.was && e.was.open !== e.open)) return;
    if (e.was?.open && !e.open && e.inHours) D.add({ kind: 'closed', w: 3.2, text: `${cap(name)} stayed shut through its opening hours${e.reason ? ` (${String(e.reason).toLowerCase()})` : ' because nobody could be found to staff it'}.`, head: `${cap(name)} shut for want of staff`, place: name, key: `closed:${e.placeId}` });
    else if (e.open && e.inHours && e.needed && e.quality < 0.75 && (e.was ? e.was.quality >= 0.75 || !e.was.open : true)) D.add({ kind: 'closed', w: 1.8, text: `${cap(name)} ran short-staffed${e.waitMinutes ? `, with a wait of about ${minsWords(e.waitMinutes)}` : ''}.`, head: `${cap(name)} short-staffed`, place: name, key: `shortst:${e.placeId}` });
    else if (e.open && e.was && !e.was.open && e.inHours) D.add({ kind: 'closed', w: 0.8, text: `${cap(name)} opened up again.`, head: `${cap(name)} reopens`, place: name, key: `reopen:${e.placeId}` });
  });
  on('lives:promoted', (e) => { const w = nm(e.npc); if (w && e.title) D.add({ kind: 'work', w: 2, text: `${w} was made ${/^[aeiou]/i.test(e.title) ? 'an' : 'a'} ${e.title}.`, head: `${fn(e.npc)} promoted`, npcs: [e.npc], key: `promo:${e.npc}` }); });
  on('lives:hired', (e) => { const w = nm(e.npc); if (w) D.add({ kind: 'work', w: 1.6, text: `${w} started work at ${shop(e.placeId)}.`, head: `${fn(e.npc)} joins ${shop(e.placeId)}`, npcs: [e.npc], place: shop(e.placeId), key: `hire:${e.npc}` }); });

  // ── weather ──
  const WX = { rain: ['Rain set in', 0.6], fog: ['Sea fog rolled in', 0.7], storm: ['A storm blew in', 1.6], clear: ['The sky cleared', 0.4] };
  on('world:weather', (e) => {
    const k = e.weather; if (!WX[k]) return; D.noteWeather(k);
    D.add({ kind: 'weather', w: WX[k][1], text: `${WX[k][0]} at ${ctx.time.clockString()}.`, head: WX[k][0].replace(/^A /, 'A ') });
  });

  // ── the town itself (TOWN builder: projects, elections, policy, council chat) ──
  const TOWN_W = { 'town:project': (e) => (e.result || /done|result|close|thanks/.test(e.stage || '') ? 3.4 : e.stage === 'idea' ? 2.2 : 2.6), 'town:election': (e) => (e.phase === 'result' || e.winner ? 4.6 : e.phase === 'polling' ? 3.4 : 2.8), 'town:policy': () => 3.6, 'town:chat': () => 0 };
  for (const ev of ['town:project', 'town:election', 'town:policy']) {
    on(ev, (e) => {
      let t = textOf(e); if (!t || typeof t !== 'string') return;
      if (e.title && t === e.title) return; // a bare title is not news
      if (ev === 'town:election' && e.phase === 'campaign' && Array.isArray(e.candidates) && e.candidates.length) { const names = joinNames(e.candidates.map(nm).filter(Boolean), 4); if (names) t = `The race for mayor began, with ${names} standing`; }
      const ids = [e.npc, e.organiser, e.by, e.winner, ...(Array.isArray(e.candidates) ? e.candidates.slice(0, 3) : [])].filter((x) => typeof x === 'string' && ctx.npcs?.get?.(x));
      const stage = e.stage || e.phase || '';
      D.add({ kind: 'town', w: TOWN_W[ev](e), text: dot(cap(t)), head: cap(String(t).replace(/[.!]+$/, '')), npcs: ids, place: e.venue ? shop(e.venue) : null, key: `${ev}:${e.id || e.key || ''}:${stage}` });
    });
  }
  on('lives:ambition', (e) => {
    const id = e.npc || e.npcId, t = textOf(e), w = nm(id); if (!t || !w) return;
    const said = String(t).match(/^[^:]{2,40}: [“"](.+)[”"]$/);
    const wt = e.result === 'done' ? 2.8 : e.result ? 2.2 : e.stage === 'started' ? 1.6 : 0.9;
    const text = said ? `${w} told anyone who'd listen, “${said[1].replace(/[.!]+$/, '')}.”` : (String(t).startsWith(w) ? dot(t) : /^[a-z]/.test(t) ? `${w} ${dot(t)}` : dot(t));
    D.add({ kind: 'dream', w: wt, text, head: said ? `${fn(id)} on the grand plan` : String(t).replace(/[.!]+$/, '').slice(0, 80), npcs: [id], key: `amb:${id}:${e.id || ''}:${e.stage || ''}:${e.result || ''}` });
  });

  // ── things the stranger did, as the town saw them ──
  on('story:event', e => {
    const head=headline(e);
    if(head)D.add({kind:'stranger',w:3.6,text:head+'.',head,key:'story:'+e.id});
  });
  on('shop:tookPaused', (e) => { const p = shop(e?.placeId); D.add({ kind: 'stranger', w: 2.4, text: `Money turned up on the counter at ${p} and no one saw who left it.`, head: `Mystery money at ${p}`, place: p, key: `tookp:${e?.placeId}` }); });
  on('activity:bell', (e) => D.add({ kind: 'stranger', w: 2.2, text: e.night ? 'St Brendan’s bell rang in the dead of night and the vicar had no explanation.' : 'St Brendan’s bell rang with no service on.', head: 'St Brendan’s bell rings unprompted', key: 'bell' }));
  on('activity:piano', (e) => { if (e.good) D.add({ kind: 'stranger', w: 1.6, text: `A stranger played “${e.title}” on the pub piano, and the Stopped Clock went quiet to listen.`, head: 'Stranger silences the Stopped Clock', key: 'piano' }); });

  // ── polled: rumours (MINDS), hosting and holidays (LIVES) ──
  const seen = new Set();
  const poll = () => {
    const hour = ctx.time.hour, day = ctx.time.day;
    try {
      for (const r of ctx.minds?.rumours?.list?.() || []) {
        const claim = r.claim || r.text || r.tell, st = r.state || 'spreading'; if (!claim) continue;
        const k = `${r.id}:${st}`; if (seen.has(k)) continue; seen.add(k);
        const body = String(claim).replace(/[.!]+$/, ''), by = r.debunkedBy && r.debunkedBy !== 'time' && r.debunkedBy !== 'player' ? nm(r.debunkedBy) : null;
        const origin = r.origin && nm(r.origin) ? [r.origin] : [];
        if (st === 'debunked') D.add({ kind: 'rumour', w: 2.4, text: `The rumour that ${low(body)} was put to bed${by ? ` by ${by}` : r.debunkedBy === 'player' ? ' by the stranger' : ''}. ${r.truth ? cap(dot(String(r.truth).replace(/[.]+$/, ''))) : ''}`.trim(), head: 'Rumour put to bed', npcs: origin, key: `rum:${k}` });
        else D.add({ kind: 'rumour', w: 2, text: `A rumour was going round that ${low(body)}.`, head: 'Rumour doing the rounds', npcs: origin, key: `rum:${k}` });
      }
    } catch {}
    if (hour >= 17 && hour < 19 && S.hostDay !== day) {
      S.hostDay = day;
      for (const n of ctx.npcs?.list || []) {
        const H = n.life?.today?.hosting; if (!H?.guests?.length) continue;
        const gs = H.guests.map(fn).filter(Boolean); if (!gs.length) continue;
        D.add({ kind: 'home', w: 1.2, text: `${n.name} had ${joinNames(gs, 3)} round ${MEAL[H.meal] || 'for a cuppa'}.`, head: `${n.first} has company`, npcs: [n.id, ...H.guests], key: `host:${n.id}` });
      }
    }
    if (hour >= 9 && hour < 11 && S.holDay !== day) {
      S.holDay = day;
      const away = (ctx.npcs?.list || []).filter((n) => n.life?.today?.holiday);
      if (away.length) D.add({ kind: 'home', w: 1.1, text: `${joinNames(away.map((n) => n.name), 5)} ${away.length > 1 ? 'were' : 'was'} away on holiday, so ${away.length > 1 ? 'their' : 'the'} streets were a touch quieter.`, head: 'Holidaymakers away', npcs: away.slice(0, 6).map((n) => n.id), key: 'hols' });
    }
  };
  bus.on('time:hour', () => { try { poll(); } catch {} });
  D.poll = poll;
  D.clockStr = clockStr;
}
