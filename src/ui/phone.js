import { villageHTML } from '../core/village-name.js';
// The player's phone (PHONES, round 4): P (or Esc menu > Phone) slides it up. Home screen with the game
// clock and recent texts, Messages (threads: type your own text, or tap a quick-reply chip), Phone (keypad; 999 asks
// which service and what's happening, then shows the dispatched unit live), Contacts, and ringing someone (a live
// call you type into). Typing never reaches the game keys (the input swallows its keys, like the dialogue box).
// Browsing holds the game clock like any menu (time.hold). A live call does not: calls happen in real time,
// so the call screen lets the world run, and a call made in the stillness (paused) only rings; it connects
// the moment time moves again. That is the same rule the townsfolk live by.
import { PHONE_CSS } from '../phones/phonecss.js';
import { spark } from './ledger-charts.js'; // Money app (ECONOMY): a pocket edition of The Merrowby Ledger
import { PHONE_CSS2 } from './phone-css2.js';
import { esc, avCol, initials, face } from './phone-kit.js';
import { createPlansApp, waitingCount } from './phone-plans.js';   // Plans app: meet-ups, running late, cancel, wait
import { createPeopleApp, workText } from './phone-people.js';    // People app: everyone you've met
import { createCompose } from './phone-compose.js';                // quick replies, place autocomplete, share location
import { createQuestsApp } from './phone-quests.js';               // Quests app: choose which quest to follow
import { createCommunityApp } from './phone-community.js';         // the town group chat (ui/phone-group.js) + the Diary

import { createExchange } from './exchange.js';
import { EXCHANGE_CSS } from './exchange-css.js';
import { glyph } from './exchange-art.js';

const ICON = {
  quests: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z"/></svg>',
  community: '<svg viewBox="0 0 24 24"><path d="M3.5 5h11v8h-6l-3.5 3v-3H3.5z"/><path d="M14.5 9h6v8h-1.5v3l-3.5-3h-5v-4"/></svg>',
  diary: '<svg viewBox="0 0 24 24"><path d="M6 3.5h11.5v17H6a1.5 1.5 0 01-1.5-1.5V5A1.5 1.5 0 016 3.5z"/><path d="M8.5 3.5v17M11 8h4M11 11h4"/></svg>',
  plans: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="15.5" cy="15" r="1.6"/></svg>',
  face: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4"/><path d="M4.5 20c.9-4 3.8-6 7.5-6s6.6 2 7.5 6"/></svg>',
  msg: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  call: '<svg viewBox="0 0 24 24"><path d="M6.6 3.5l3 3.2-1.8 2.3a12 12 0 006.2 6.2l2.3-1.8 3.2 3-1.5 3.1C10.8 19.8 4.2 13.2 3.5 6.1z"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16.5 14c2.4.2 4 1.6 4.5 4.3"/></svg>',
  money: '<svg viewBox="0 0 24 24"><path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/></svg>',
  phoneFill: '<svg viewBox="0 0 24 24"><path d="M6.6 3.5l3 3.2-1.8 2.3a12 12 0 006.2 6.2l2.3-1.8 3.2 3-1.5 3.1C10.8 19.8 4.2 13.2 3.5 6.1z"/></svg>',
};
const SVC = { ambulance: { label: 'Ambulance', c: '#2f8a52', i: '✚', why: ["Someone's collapsed", "Someone's hurt", 'Someone is very unwell'] }, fire: { label: 'Fire', c: '#c4161c', i: '🔥', why: ["Something's on fire", 'I can smell smoke'] }, police: { label: 'Police', c: '#2e5fd0', i: '◆', why: ['Someone was robbed', "There's trouble", 'A crash'] } };
const LIVE = new Set(['incall', 'npccall', 'thread', 'plans', 'community']); // these let the world run: a text conversation, a call, and the Plans app (its ETAs are live)
const KIND = { "Someone's collapsed": 'collapse', "Someone's hurt": 'injury', 'Someone is very unwell': 'medical', "Something's on fire": 'fire', 'I can smell smoke': 'fire', 'Someone was robbed': 'theft', "There's trouble": 'fight', 'A crash': 'crash' };

export function createPhoneUI(ctx, api) {
  if (typeof document === 'undefined') return null;
  const st = document.createElement('style'); st.id = 'sp-phone-css'; st.textContent = PHONE_CSS + PHONE_CSS2 + EXCHANGE_CSS; document.head.appendChild(st);
  const root = document.getElementById('ui-root') || document.body;
  const wrap = document.createElement('div'); wrap.className = 'ph-wrap'; wrap.innerHTML = '<div class="ph-body"><div class="ph-screen"><div class="ph-island"></div><div class="ph-status"></div><div class="ph-view"></div><div class="ph-hint">P · ESC TO PUT AWAY</div></div></div>';
  root.appendChild(wrap);
  const statusEl = wrap.querySelector('.ph-status'), view = wrap.querySelector('.ph-view');
  const me = api.player, em = api.emergency;
  const S = { open: false, screen: 'home', thread: null, num: '', svc: null, call: null, held: false, refreshT: 0, drafts: {}, focus: false, sig: '' };
  const chat = api.chat;
  const stats = { opens: 0, calls999: 0, replies: 0 };
  // the apps in their own files share these (phone-plans.js, phone-people.js, phone-compose.js)
  const K = { S, view, stats, bar: (...a) => bar(...a), go: (s) => go(s), close: () => close(), render: () => render(), openThread: (id) => { S.thread = id; if (!me.threads.get(id)) me.thread(id); usePrefill(id); go('thread'); } };
  const plans = K.plans = createPlansApp(ctx, api, K), people = createPeopleApp(ctx, api, K), compose = createCompose(ctx, api, K), community = createCommunityApp(ctx, K), questsApp = createQuestsApp(ctx, K);
  const exchange = createExchange(ctx, K);
  const threadSig = () => `${me.threads.get(S.thread)?.msgs.length}|${chat?.typing(S.thread)}|${ctx.time.paused}|${compose.sig(S.thread)}`;

  function status() {
    const t = ctx.time, paused = t.paused;
    statusEl.innerHTML = `<span style="font-family:var(--mono)">${esc(t.clockString?.() || '')}</span><span class="r"><span class="sig ${paused ? 'off' : ''}">${[4, 6, 8, 11].map((h) => `<i style="height:${h}px"></i>`).join('')}</span><span class="bat"></span></span>`;
  }
  const prefill = () => (S.prefill ? `<div class="ph-prefill"><span>Pick someone to send <b>${esc(S.prefill)}</b> to</span><button data-act="noprefill" title="Don't send">✕</button></div>` : '');
  // a draft handed over from elsewhere (the map's "Text it…"): goes into the box of the thread you open next
  function usePrefill(id) { if (!S.prefill) return; const k = 't:' + id; S.drafts[k] = `${S.drafts[k] ? S.drafts[k] + ' ' : ''}${S.prefill}`; S.prefill = null; S.focus = true; }
  const bar = (title, back = 'home', right = '') => `<div class="ph-bar"><button data-go="${back}">‹ Back</button><h3>${esc(title)}</h3>${right || '<span class="sp"></span>'}</div>`;
  const inputBox = (ph, ok = true, note = '', loc = false) => `${note ? `<div class="ph-inp-note">${esc(note)}</div>` : ''}<form class="ph-inp">${loc ? `<button type="button" class="ph-loc" data-act="loc" title="Share my location (a map code)"${ok ? '' : ' disabled'}>📍</button>` : ''}<input type="text" maxlength="300" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="${esc(ph)}"${ok ? '' : ' disabled'}><button type="submit"${ok ? '' : ' disabled'}>Send</button></form>`;
  const typingRow = (first) => `<div class="ph-typingrow"><div class="ph-b them ph-typing"><i></i><i></i><i></i></div><small>${esc(first)} is typing…</small></div>`;
  const contactsList = () => new Set(me.contacts().map((c) => c.id));
  function keepInput(key) { // re-rendering keeps what you were typing, and the focus
    const inp = view.querySelector('.ph-inp input'); if (!inp) return;
    inp.value = S.drafts[key] || ''; inp.dataset.key = key; if (S.focus) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  // re-rendering swaps the DOM: a typed-in box keeps its focus (the swap fires focusout, which must not clear it) and a list keeps its scroll
  let swapping = false, shown = '';
  function render() {
    const sc = view.querySelector('.ph-list,.ph-person'), keep = sc && shown === `${S.screen}|${S.person || ''}` ? sc.scrollTop : 0;
    swapping = true; try { renderScreen(); } finally { swapping = false; }
    shown = `${S.screen}|${S.person || ''}`; const nl = keep && view.querySelector('.ph-list,.ph-person'); if (nl) nl.scrollTop = keep;
  }
  function renderScreen() {
    status(); const t = ctx.time; if (S.screen !== 'community') community.leave(); // unmount the group chat when you leave it
    if (S.screen === 'home') {
      const notes = me.list().flatMap((th) => th.msgs.filter((m) => m.who === 'them').slice(-1).map((m) => ({ th, m }))).slice(0, 3);
      const un = me.unread, tn = community.note(); // the newest unread group-chat post, as a note
      view.innerHTML = `<div class="ph-home"><div class="ph-clock">${esc(t.clockString?.() || '')}</div><div class="ph-date">${esc(t.weekday || '')} · Day ${t.day ?? ''}</div>
        <div class="ph-still">The world is holding its breath. Messages wait; calls ring until time moves.</div>
        <div class="ph-notes">${tn}${notes.map(({ th, m }) => `<div class="ph-note" data-th="${esc(th.id)}"><small>${esc(m.clock)}</small><b>${esc(th.name)}</b><span>${esc(m.text)}</span></div>`).join('') || (tn ? '' : `<div class="ph-empty">No messages. ${villageHTML()} hasn’t got your number yet.</div>`)}</div>
        <div class="ph-apps">${ctx.ui?.storyQuests ? app('quests', 'Quests', ICON.quests, '#b8892f', ctx.ui?.questUnseen?.()) : ''}${app('plans', 'Plans', ICON.plans, '#c2593b', waitingCount(ctx))}${app('people', 'People', ICON.face, '#3f7f8c')}${community.hasTown() ? app('community', 'Community', ICON.community, '#6b7fb0', community.unread()) : ''}${community.hasDiary() ? app('diary', 'Diary', ICON.diary, '#8a6a4a') : ''}${ctx.econ?.ventures ? app('exchange', 'Exchange', glyph('exchange'), '#308574') : ''}</div>
        <div class="ph-dock">${app('msgs', 'Messages', ICON.msg, '#3fae5d', un)}${app('dial', 'Phone', ICON.call, '#2f8f5b')}${app('contacts', 'Contacts', ICON.people, '#7d8da3')}${ctx.econ?.monitor ? app('money', 'Money', ICON.money, '#b8862f') : ''}</div></div>`;
    } else if (S.screen === 'msgs') {
      const ths = me.list();
      view.innerHTML = bar('Messages') + prefill() + `<div class="ph-list">${ths.map((th) => { const last = th.msgs[th.msgs.length - 1], n = ctx.npcs?.get?.(th.id); return `<div class="ph-row" data-th="${esc(th.id)}">${n ? face(n) : `<div class="ph-av" style="background:${avCol(th.id)}">${esc(initials(th.name))}</div>`}<div class="tx"><b>${esc(th.name)}</b><span>${chat?.typing(th.id) ? '<em class="ph-tyl">typing…</em>' : esc(last?.who === 'me' ? 'You: ' + last.text : last?.text || '')}</span></div>${th.unread ? '<span class="dot"></span>' : `<small>${esc(last?.clock || '')}</small>`}</div>`; }).join('') || '<div class="ph-empty">Nothing yet.</div>'}</div>`;
    } else if (S.screen === 'thread') {
      const th = me.threads.get(S.thread); if (!th) { S.screen = 'msgs'; return render(); }
      me.markRead(th.id);
      let lastDay = null; const rows = [];
      for (const m of th.msgs) { if (m.day !== lastDay) { rows.push(`<div class="ph-day">DAY ${m.day}</div>`); lastDay = m.day; } rows.push(`<div class="ph-b ${m.kind === 'dispatcher' ? 'ctl' : m.who}">${esc(m.text)}<small>${esc(m.clock || '')}</small></div>`); }
      const lastThem = [...th.msgs].reverse().find((m) => m.who === 'them'), lastMsg = th.msgs[th.msgs.length - 1];
      const chips = lastThem?.replies && !lastThem.chosen && lastMsg === lastThem ? `<div class="ph-chips"><small>Quick replies</small>${lastThem.replies.map((r) => `<button class="ph-chip" data-reply="${esc(r.id)}" data-mid="${esc(lastThem.id)}">${esc(r.text)}</button>`).join('')}</div>` : '';
      const can = chat?.canText(th.id), first = th.name.split(' ')[0];
      if (chat?.typing(th.id)) rows.push(typingRow(first));
      const call = can ? `<button class="ph-callmini" data-callnpc="${esc(th.id)}" title="Ring ${esc(first)}">${ICON.phoneFill}</button>` : '';
      const quick = chips ? '' : compose.chipsHtml(th.id, !!(S.drafts['t:' + th.id] || '').trim()); // context chips when there are no reply chips
      view.innerHTML = bar(th.name, 'msgs', call) + `<div class="ph-chat">${rows.join('') || '<div class="ph-empty">Say hello.</div>'}</div>${chips}${quick}<div class="ph-ac"></div>${inputBox(can ? `Text ${first}…` : "You can't reply to this number", can, ctx.time.paused ? "Time is stopped. They'll read it when it moves." : '', can)}`;
      const ch = view.querySelector('.ph-chat'); ch.scrollTop = ch.scrollHeight; keepInput('t:' + th.id);
      const inp = view.querySelector('.ph-inp input'); if (inp && inp.value) compose.onInput(inp);
      S.sig = threadSig();
    } else if (S.screen === 'contacts') {
      const cs = me.contacts(), met = people.list().length;
      view.innerHTML = bar('Contacts') + prefill() + `${S.prefill ? '' : `<div class="ph-allpeople" data-go="people"><span>Everyone you've met</span><b>${met} ›</b></div>`}<div class="ph-list"><div class="ph-row" data-dial="999"><div class="ph-av" style="background:#d64545;color:#fff">999</div><div class="tx"><b>Emergency</b><span>Police · Fire · Ambulance</span></div></div>${cs.map((c) => { const n = ctx.npcs?.get?.(c.id); return `<div class="ph-row" data-th="${esc(c.id)}">${n ? face(n) : `<div class="ph-av" style="background:${avCol(c.id)}">${esc(initials(c.name))}</div>`}<div class="tx"><b>${esc(c.name)}</b><span>${chat?.typing(c.id) ? '<em class="ph-tyl">typing…</em>' : esc(n ? workText(ctx, n).short || ctx.villageName : ctx.villageName)}</span></div><button class="ph-callmini" data-callnpc="${esc(c.id)}" title="Ring">${ICON.phoneFill}</button></div>`; }).join('')}</div>`;
    } else if (S.screen === 'exchange') { exchange.render();
    } else if (S.screen === 'quests') { questsApp.render();
    } else if (S.screen === 'plans') { plans.render();
    } else if (S.screen === 'community') { community.render();
    } else if (S.screen === 'people' || S.screen === 'person') { people.render();
    } else if (S.screen === 'dial') {
      view.innerHTML = bar('Phone') + `<div class="ph-dial"><div class="ph-num">${esc(S.num)}</div><div class="ph-keys">${['1', '2 ABC', '3 DEF', '4 GHI', '5 JKL', '6 MNO', '7 PQRS', '8 TUV', '9 WXYZ', '*', '0 +', '#'].map((k) => { const [d, l] = k.split(' '); return `<button class="ph-key" data-k="${d}">${d}${l ? `<small>${l}</small>` : ''}</button>`; }).join('')}</div>
        <button class="ph-callbtn" data-act="dial">${ICON.phoneFill}</button><button class="ph-sos" data-dial="999">EMERGENCY 999</button></div>`;
    } else if (S.screen === 'svc') {
      view.innerHTML = bar('999', 'dial') + `<div class="ph-call"><div class="big">999</div><div class="who">Emergency</div><div class="st">Which service do you need?</div><div class="ph-opts">${Object.entries(SVC).map(([k, s]) => `<button class="ph-opt" data-svc="${k}"><i style="background:${s.c}">${s.i}</i>${s.label}</button>`).join('')}</div></div>`;
    } else if (S.screen === 'why') {
      const s = SVC[S.svc];
      view.innerHTML = bar(s.label, 'svc') + `<div class="ph-call"><div class="big" style="background:${s.c}33;border-color:${s.c}">${s.i}</div><div class="who">${s.label}</div><div class="st">What's happening?</div><div class="ph-opts">${s.why.map((w) => `<button class="ph-opt" data-why="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>`;
    } else if (S.screen === 'npccall') {
      const c = chat?.call; if (!c) { S.screen = 'home'; return render(); }
      const st = { queued: 'Ringing… (the line is still: it will ring through when time moves)', ringing: 'Ringing…', dialling: 'Ringing…', live: `On the call · ${fmtT((performance.now() - (c.liveT || performance.now())) / 1000)}`, noanswer: 'No answer.' }[c.state] || '';
      const log = c.lines.map((l) => `<div class="ph-b ${l.who}">${esc(l.text)}</div>`).join('') + (c.busy ? '<div class="ph-b them ph-typing"><i></i><i></i><i></i></div>' : '');
      view.innerHTML = `<div class="ph-call ph-npc"><div class="big av" style="background:${avCol(c.id)}55;border-color:${avCol(c.id)}">${esc(initials(c.name))}</div><div class="who">${esc(c.name)}</div><div class="st">${esc(st)}</div>
        ${c.state === 'live' ? `<div class="ph-chat ph-calllog">${log}</div>${inputBox(`Say something to ${c.first}…`, !c.busy)}` : c.state === 'noanswer' ? `<button class="ph-opt" data-th="${esc(c.id)}" style="margin-top:18px">Send ${esc(c.first)} a text instead</button>` : ''}
        <button class="ph-callbtn ph-hang" data-act="hangnpc" style="margin-top:auto">${ICON.phoneFill}</button></div>`;
      const lg = view.querySelector('.ph-calllog'); if (lg) lg.scrollTop = lg.scrollHeight; keepInput('c:' + c.id);
      S.sig = `${c.state}|${c.lines.length}|${c.busy}`;
    } else if (S.screen === 'money') { money();
    } else if (S.screen === 'incall') {
      const c = S.call || {}; const job = c.job ? (api.dispatch()?.jobs.find((j) => j.id === c.job) || api.dispatch()?.done.find((j) => j.id === c.job)) : null;
      const stillNote = c.queued ? `<div class="ph-note-still">You're calling from inside a stopped moment. The line is open but nobody can answer yet. It will ring through the instant time moves.</div>` : '';
      const live = job ? `<div class="ph-live">${esc(SVC[job.service]?.label || job.service)} <b>${esc(job.v ? job.v.id.replace('veh_', '#') : '')}</b> · ${esc(job.stage)}${job.v ? ` · ${Math.round(Math.hypot(job.v.x - c.at.x, job.v.z - c.at.z))} m away` : ''}<br>Crew on shift: ${job.crew}${job.mutual ? ' (none: unit from Bryncoed)' : ''}${job.response ? `<br>On scene after ${job.response.toFixed(0)} s` : ''}</div>` : '';
      view.innerHTML = `<div class="ph-call"><div class="big">${c.queued ? '···' : '999'}</div><div class="who">${esc(c.label || 'Emergency')}</div><div class="st">${esc(c.state || '')}</div>${stillNote}${live}<button class="ph-callbtn ph-hang" data-act="hang" style="margin-top:auto">${ICON.phoneFill}</button></div>`;
    }
  }
  // Money: the town's pulse in your pocket (ctx.econ.monitor(), the same numbers as The Merrowby Ledger)
  function money() {
    let M = null; try { M = ctx.econ?.monitor?.(); } catch {} if (!M) { view.innerHTML = bar('Money') + '<div class="ph-empty">No signal from the shops.</div>'; return; }
    const g = (v) => `£${Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: Math.abs(v) < 100 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`, c = M.cpi, P = M.player;
    const exact=v=>v.toLocaleString('en-GB',{style:'currency',currency:'GBP'});
    view.innerHTML = bar('Money') + `<div class="ph-money"><div class="pm-paper"><div class="k">${esc(M.headline.kicker)} · The Ledger</div><h4>${esc(M.headline.h)}</h4></div>
      <div class="pm-h">Cost of living</div><div class="pm-big">${c.now.toFixed(1)} <small style="color:${c.change > 0.05 ? '#f2ab83' : c.change < -0.05 ? '#b3c6ac' : '#cfd6df'}">${c.change > 0.05 ? '▲' : c.change < -0.05 ? '▼' : '·'} ${Math.abs(c.change).toFixed(1)}</small></div><canvas data-sk></canvas>
      <div class="pm-row"><span>Shops' takings today</span><b>${g(M.takings.today)}</b></div><div class="pm-row"><span>The high street</span><b>${esc(M.mood.word)}</b></div>
      <div class="pm-row"><span>In your pocket</span><b>${g(P.balance)}</b></div><div class="pm-row"><span>You've spent in town</span><b>${g(P.total)}</b></div>
      <div class="pm-h">Fixed pot · ${g(M.cash.expected)}</div>
      <div class="pm-row"><span>In ${villageHTML()}</span><b>${exact(M.cash.town)}</b></div><div class="pm-row"><span>Trade reserve</span><b>${exact(M.cash.outside)}</b></div>
      ${M.shops.filter(s=>s.business&&s.business.stage!=='open').map(s=>'<div class="pm-w">'+esc(s.title)+' · '+(s.business.hours?'Reduced hours '+s.business.hours:'For sale')+'</div>').join('')}
      <div class="pm-h">The wire</div>${M.wire.slice(0, 4).map((w) => `<div class="pm-w"><small>${esc(w.t || '')}</small>${esc(w.text)}</div>`).join('') || '<div class="pm-w">Quiet so far.</div>'}
      <button class="pm-open" data-act="ledger">Open The ${villageHTML()} Ledger · L</button></div>`;
    const cv = view.querySelector('[data-sk]'); if (cv) { const st = getComputedStyle(cv); void st; spark(cv, c.series.map((p) => p.v), { color: '#e9c98f' }); }
  }
  const app = (go, label, svg, c, badge) => `<button class="ph-app" data-go="${go}"><span class="ic" style="background:linear-gradient(160deg,${c},${c}cc)">${svg}</span>${label}${badge ? `<span class="badge">${badge}</span>` : ''}</button>`;
  function go(screen) { if (S.screen === 'incall' && screen !== 'incall') api.audio?.ring(false); S.screen = screen; ctx.audio?.play('click'); hold(!LIVE.has(screen)); render(); }
  const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function sendTyped(inp) {
    const text = inp.value.trim(); if (!text) return; const key = inp.dataset.key || '';
    S.drafts[key] = ''; inp.value = ''; ctx.audio?.play('send');
    if (key.startsWith('t:')) { chat?.send(S.thread, text); plans.typedLate(S.thread, text); stats.typed = (stats.typed || 0) + 1; render(); }
    else if (key.startsWith('c:')) { chat?.sayOnCall(text).then(() => { if (S.screen === 'npccall') render(); }); render(); }
  }
  function callNpc(id) { if (!chat) return; const r = chat.startCall(id); if (r.state === 'nophone') return; S.screen = 'npccall'; hold(false); api.audio?.ring(true); ctx.audio?.play('click'); render(); }
  // browsing holds the clock; a live call lets the world run (see the header)
  function hold(on) { ctx.time.holdBy('phone', on); S.held = !!on; }
  function placeCall(service, why) {
    const pp = ctx.player?.position; const at = pp ? { x: pp.x, z: pp.z } : { x: 0, z: 0 };
    stats.calls999++; S.svc = service;
    S.call = { service, label: SVC[service].label, at, queued: ctx.time.paused, state: ctx.time.paused ? 'Ringing…' : 'Connecting…' };
    S.screen = 'incall'; hold(false); // the call is real time
    api.audio?.ring(true);
    const r = em.call999('player', { service, at, kind: KIND[why] || undefined });
    if (r?.queued) { S.call.queued = true; S.call.state = 'Ringing… (waiting for time to move)'; S.call.inc = r.incident; }
    else connected(r);
    render();
  }
  function connected(r) {
    api.audio?.ring(false); const c = S.call; if (!c) return; c.queued = false;
    const inc = em.incidents.find((i) => i.id === (r?.incident || c.inc));
    const jobId = inc?.jobs?.[inc.jobs.length - 1]; c.job = jobId || null;
    c.state = r?.duplicate ? 'Control: "We already have crews on the way to that."' : jobId ? `Control: "${SVC[c.service].label} dispatched to you."` : 'Control: "Noted. We’ll send someone when we can."';
    api.audio?.beep(2);
  }
  function hang() { api.audio?.ring(false); S.call = null; go('home'); }
  function hangNpc(show = true) { api.audio?.ring(false); const id = chat?.call?.id; chat?.hangUp(); if (!show) return; S.thread = id; if (id && me.threads.get(id)) go('thread'); else go('home'); }
  function onClick(e) {
    const b = e.target.closest('[data-go],[data-callnpc],[data-th],[data-reply],[data-k],[data-act],[data-dial],[data-svc],[data-why],[data-pa],[data-pp],[data-pp-act],[data-qr],[data-ac],[data-pq],[data-ex]'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.callnpc) { e.stopPropagation(); callNpc(d.callnpc); return; }
    if (exchange.click(d) || plans.click(d) || people.click(d) || compose.click(d) || questsApp.click(d)) return;
    if (d.go === 'diary') { community.openDiary(); return; }
    if (d.go) go(d.go);
    else if (d.reply) { me.reply(S.thread, d.mid, d.reply); stats.replies++; ctx.audio?.play('send'); render(); }
    else if (d.th) { S.thread = d.th; if (!me.threads.get(d.th)) me.thread(d.th); usePrefill(d.th); go('thread'); }
    else if (d.act === 'noprefill') { S.prefill = null; render(); }
    else if (d.k) { if (S.num.length < 14) S.num += d.k; ctx.audio?.play('type'); render(); }
    else if (d.dial === '999') { S.num = '999'; go('svc'); }
    else if (d.svc) { S.svc = d.svc; go('why'); }
    else if (d.why) placeCall(S.svc, d.why);
    else if (d.act === 'dial') dialNumber();
    else if (d.act === 'hang') hang();
    else if (d.act === 'hangnpc') hangNpc();
    else if (d.act === 'ledger') { close(); ctx.ui?.openLedger?.(); }
  }
  function dialNumber() {
    const n = S.num.replace(/\D/g, ''); if (!n) return;
    if (n === '999' || n === '112') { S.num = '999'; go('svc'); return; }
    S.call = { label: n, state: 'Number not recognised. (Try 999, or a contact.)' }; S.screen = 'incall'; render(); S.num = '';
  }
  wrap.addEventListener('click', onClick);
  // the text box: Enter sends, Esc leaves the box; every key stays in the box (WASD, Q, E, P… never reach the game)
  wrap.addEventListener('submit', (e) => { e.preventDefault(); const inp = e.target.querySelector('input'); if (inp) sendTyped(inp); });
  wrap.addEventListener('input', (e) => {
    const k = e.target.dataset?.key; if (k) S.drafts[k] = e.target.value;
    if (k === 'search') people.renderList(); else if (k?.startsWith('t:')) compose.onInput(e.target); // the chips hide, places are suggested
  });
  wrap.addEventListener('keydown', (e) => { if (!e.target.matches?.('input')) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); e.target.blur(); } else if (e.target.dataset.key?.startsWith('t:')) compose.onKey(e, e.target); });
  wrap.addEventListener('keyup', (e) => { if (e.target.matches?.('input')) e.stopPropagation(); });
  wrap.addEventListener('focusin', (e) => { if (e.target.matches?.('.ph-inp input')) S.focus = true; if (e.target.matches?.('.ph-search input')) S.focusSearch = true; });
  wrap.addEventListener('focusout', (e) => { if (swapping) return; if (e.target.matches?.('.ph-inp input')) S.focus = false; if (e.target.matches?.('.ph-search input')) S.focusSearch = false; });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const tg = e.target; if (tg?.matches?.('input,textarea,select') || tg?.isContentEditable) return;
    const ui = ctx.ui; if (!ui || ui.keyCapture || ui.titleOpen || ui.creatorOpen || ui.choiceOpen || ui.dialogueOpen) return;
    if (ctx.keys?.match?.('phone', e) ?? e.code === 'KeyP') { if (S.open) close(); else if (!ui.modalOpen) open(); e.preventDefault(); e.stopPropagation(); return; }
    if (!S.open) return;
    if (e.code === 'Escape' && S.screen === 'exchange' && exchange.back()) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.code === 'Escape') { if (S.screen === 'home') close(); else if (S.screen === 'npccall') hangNpc(); else go(S.screen === 'thread' ? 'msgs' : S.screen === 'why' ? 'svc' : S.screen === 'person' ? 'people' : 'home'); e.preventDefault(); e.stopPropagation(); }
    else if ((S.screen === 'thread' || S.screen === 'npccall') && (e.code === 'Enter' || e.code === 'KeyT') && !e.repeat) { const inp = view.querySelector('.ph-inp input'); if (inp && !inp.disabled) { inp.focus(); e.preventDefault(); e.stopPropagation(); } }
    else if (S.screen === 'dial' && /^Digit\d$/.test(e.code)) { S.num += e.code.slice(5); render(); e.stopPropagation(); }
    else if (S.screen === 'dial' && e.code === 'Backspace') { S.num = S.num.slice(0, -1); render(); }
    else if (S.screen === 'dial' && e.code === 'Enter') dialNumber();
  }, { capture: true });
  function open(screen = 'home') {
    if (screen === 'exchange') exchange.reset();
    if (S.open) { go(screen); return; }
    S.open = true; stats.opens++; wrap.classList.add('on'); document.body.classList.add('ph-open'); ctx.ui?.pushModal?.('phone', false); ctx.audio?.play('open');
    S.screen = screen; hold(!LIVE.has(screen)); render();
    ctx.bus.emit('phones:ui', { open: true });
  }
  function close() {
    if (!S.open) return; if (chat?.call) hangNpc(false); api.audio?.ring(false); community.leave(); S.open = false; wrap.classList.remove('on'); document.body.classList.remove('ph-open'); hold(false); ctx.ui?.popModal?.('phone'); ctx.audio?.play('close');
    ctx.bus.emit('phones:ui', { open: false });
  }
  return {
    open, close, get isOpen() { return S.open; }, stats, state: S,
    hangUpAll() { hangNpc(false); S.call = null; api.audio?.ring(false); if (S.open && (S.screen === 'npccall' || S.screen === 'incall')) go('home'); }, // a save was loaded
    openThread(id) { S.thread = id; if (!me.threads.get(id)) me.thread(id); usePrefill(id); open('thread'); },
    // compose(text): put text in the typing box — the open thread's, or the next one you pick from Contacts
    compose(text) {
      text = String(text || '').trim(); if (!text) return;
      if (S.open && S.screen === 'thread' && S.thread) { S.prefill = text; usePrefill(S.thread); render(); return; }
      S.prefill = text; if (S.open) go('contacts'); else open('contacts');
    },
    openPlans() { open('plans'); }, openPeople(id) { if (id) { S.person = id; open('person'); } else open('people'); },
    apps: { plans, people, compose, community },
    serialize: () => people.serialize(), load: (d) => people.load(d),
    update(dt) {
      people.track(dt);
      if (!S.open) return;
      hold(!LIVE.has(S.screen));
      if (S.screen === 'npccall') { const c = chat?.call; if (!c) { go('home'); return; } if (c.state !== 'ringing' && c.state !== 'queued' && c.state !== 'dialling') api.audio?.ring(false); if (`${c.state}|${c.lines.length}|${c.busy}` !== S.sig) render(); if (c.ending && performance.now() - c.ending > 1800) hangNpc(); }
      if (S.screen === 'thread' && threadSig() !== S.sig) render();
      if (S.call?.queued && !em.pausedCalls?.length && !ctx.time.paused) connected({ incident: S.call.inc });
      S.refreshT -= dt; if (S.refreshT <= 0) { S.refreshT = S.screen === 'incall' ? 0.5 : 1.0; if (!['dial', 'thread', 'npccall', 'people', 'community', 'quests', 'exchange'].includes(S.screen)) render(); else status(); }
    },
    rerender: render,
  };
}
