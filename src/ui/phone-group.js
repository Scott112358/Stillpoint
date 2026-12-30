import { villageHTML, villageInitial } from '../core/village-name.js';
// "Merrowby Community": the town group chat screen for the player's phone. Self-contained renderer (its own CSS,
// ui/town-css.js): mountGroupChat(container, ctx, { onClose }) -> { destroy, refresh, el }. Reads ctx.town (null-safe);
// a pinned card shows the current town project (progress, your task, chip in / volunteer / sign) and the election
// (candidates, back one, where to stand or vote); the list is the chat; the box posts as you (ctx.town.chat.say).
// Live: new messages append as they're posted on game time; the screen marks the chat read while it is open.
import { mountOversight } from './oversight.js';
import { councilCard } from './council.js';
import { TOWN_CSS } from './town-css.js';

const COLS = ['#e9c98f', '#8fa58a', '#cfe3ff', '#f0b59f', '#c9b8e8', '#9fd3c7', '#f3d27a', '#e8a0a0'];
const CCOLS = ['#7a2430', '#2a7f86', '#c98a2b', '#2f6d4f', '#5a4e8c'];
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const clock = (t) => { const m = Math.floor((t % 86400) / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const gbp = (v) => (Math.abs(v - Math.round(v)) < 0.005 ? `£${Math.round(v)}` : `£${(+v).toFixed(2)}`);

function css() { if (document.getElementById('pg-css')) return; const s = document.createElement('style'); s.id = 'pg-css'; s.textContent = TOWN_CSS; document.head.appendChild(s); }

export function mountGroupChat(container, ctx, { onClose } = {}) {
  css();
  const town = () => ctx.town && !ctx.town.stub ? ctx.town : null;
  let host = container;
  if (container.classList.contains('pg-float')) { // standalone (debug): a phone frame of our own
    container.innerHTML = '<div class="pg-scr"><div class="pg-isl"></div><div class="pg-stat"><span class="pg-clk"></span><span>●●●</span></div></div>';
    host = container.querySelector('.pg-scr');
  } else if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const root = document.createElement('div'); root.className = 'pg';
  root.innerHTML = `<div class="pg-bar"><button class="pg-back">‹ Back</button><div class="pg-ttl"><b>${villageHTML()} Community</b><span class="pg-mem"></span></div><div class="pg-crest"></div></div>
    <div class="pg-card"></div><div class="pg-list"></div><div class="pg-still">The town is still. Nobody types in a stopped moment.</div>
    <div class="pg-inp"><input type="text" maxlength="300" placeholder="Message ${villageHTML()} Community"><button>Send</button></div>`;
  host.appendChild(root);
  const $ = (q) => root.querySelector(q), list = $('.pg-list'), card = $('.pg-card'), input = $('.pg-inp input');
  $('.pg-crest').textContent = villageInitial().toUpperCase();
  let lastDay = null, lastFrom = null, shown = 0, alive = true, cardKey = '', council=false, collapsed = true; // the card starts as a one-line bar; tap it for the details

  const color = (id) => COLS[hash(id) % COLS.length];
  const initial = (name) => (String(name || '?').trim()[0] || '?').toUpperCase();
  function addMsg(m, scroll = true) {
    if (!m) return;
    if (m.day !== lastDay) { lastDay = m.day; const d = document.createElement('div'); d.className = 'pg-day'; d.textContent = `${DAYS[(m.day - 1) % 7]} · DAY ${m.day}`; list.appendChild(d); lastFrom = null; }
    if (m.from === 'council') {
      const d = document.createElement('div'); d.className = 'pg-sys'; d.innerHTML = `<b>${villageHTML()} Town Council</b><small>${clock(m.t)}</small>${esc(m.text)}`; list.appendChild(d); lastFrom = null;
    } else {
      const me = m.from === 'player', cont = lastFrom === m.from;
      const row = document.createElement('div'); row.className = `pg-m${me ? ' me' : ''}${cont ? ' cont' : ' first'}`;
      const av = me ? '' : `<div class="av${cont ? ' blank' : ''}" style="background:${color(m.from)}">${esc(initial(m.name))}</div>`;
      row.innerHTML = `${av}<div class="pg-b ${m.kind || ''}">${!me && !cont ? `<span class="who" style="color:${color(m.from)}">${esc(m.name)}</span>` : ''}${esc(m.text)}<small>${clock(m.t)}</small></div>`;
      list.appendChild(row); lastFrom = m.from;
    }
    shown++;
    if (scroll) list.scrollTop = list.scrollHeight;
  }
  function renderAll() {
    list.innerHTML = ''; lastDay = null; lastFrom = null; shown = 0;
    const T = town(); const msgs = T?.chat.list(120) || [];
    if (!msgs.length) { const d = document.createElement('div'); d.className = 'pg-day'; d.textContent = T ? 'NO MESSAGES YET' : 'GROUP CHAT UNAVAILABLE'; list.appendChild(d); }
    for (const m of msgs) addMsg(m, false);
    list.scrollTop = list.scrollHeight; T?.chat.markRead();
    const mem = T?.chat.members() || []; $('.pg-mem').textContent = `${mem.length} members`;
  }
  // ── the pinned card ──
  function projectHtml(p) {
    if (!p) return '';
    const kind = p.kind, tgt = kind === 'people' ? p.target.people : p.target.money;
    const val = kind === 'people' ? (p.stage === 'day' || p.stage === 'aftermath' ? p.present : p.invited || 0) : p.raised;
    const frac = Math.max(0, Math.min(1, tgt ? val / tgt : 0));
    const st = p.stage === 'day' ? 'Today' : p.stage === 'aftermath' ? (p.result?.good ? 'Done ✓' : 'Over') : p.stage === 'idea' ? 'Idea' : p.stage === 'roles' ? 'Volunteers' : 'Planning';
    const nums = kind === 'people' ? `<span>${val} of ${tgt} people</span><span>${gbp(p.raised)} raised</span>` : `<span>${gbp(p.raised)} of ${gbp(tgt)}</span><span>${kind === 'petition' ? `${p.signatures}/${p.target.sigs} signatures` : `${p.present || 0} came`}</span>`;
    const open = !['aftermath', 'done'].includes(p.stage);
    const tasks = (p.player?.tasks || []).map((t) => `${t.kind === 'posters' ? 'Posters' : t.kind === 'tins' ? 'Collection tins' : 'Stall'}: ${t.done ? 'done ✓' : t.spots?.length ? `${t.spots.filter((s) => (t.kind === 'tins' ? s.collected : s.done)).length}/${t.spots.length} (${t.spots.filter((s) => !(t.kind === 'tins' ? s.collected : s.done)).map((s) => esc(s.name)).join(', ')})` : esc(p.venueName)}`).join(' · ');
    const acts = open ? `<div class="pg-acts"><button data-a="give" data-v="2">Chip in £2</button><button data-a="give" data-v="5">£5</button><button data-a="give" data-v="10">£10</button>${p.kind === 'petition' && !(p.player?.did || []).includes('signed') ? '<button data-a="sign" class="alt">Sign</button>' : ''}${['idea', 'roles', 'planning'].includes(p.stage) && (p.player?.tasks || []).length < 3 ? '<button data-a="help" class="alt">Volunteer</button>' : ''}</div>` : '';
    return `<div class="pg-sec"><div class="pg-h" data-a="min"><small>Town project</small><span class="st ${p.stage === 'day' ? 'day' : p.stage === 'aftermath' ? 'done' : ''}">${st}</span></div>
      <div class="pg-name">${esc(p.title)}</div><div class="pg-sub">${esc(p.venueName)} · ${esc(p.when)} · ${esc(p.organiser?.name || '')} organising</div>
      <div class="pg-prog"><i style="width:${(frac * 100).toFixed(0)}%"></i></div><div class="pg-nums">${nums}</div>${tasks ? `<div class="pg-task">Your job: ${tasks}</div>` : ''}${acts}</div>`;
  }
  function electionHtml(e) {
    if (!e) return '';
    if (e.phase === 'none' || e.phase === 'done') { const m = e.mayor; return m ? `<div class="pg-sec"><div class="pg-h"><small>Mayor of ${villageHTML()}</small></div><div class="pg-sub" style="margin-top:3px">${esc(m.npcId === 'player' ? 'You' : m.name)}${m.applied?.length ? ` · ${esc(m.applied.map((x) => ctx.town?.T?.policy?.label?.(x) || x).join(', '))}` : ''}</div></div>` : ''; }
    const ph = { nominations: 'Nominations', campaign: 'Campaign', polling: 'Polling day', result: 'Result' }[e.phase] || e.phase;
    const votes = e.votes || {};
    const rows = e.candidates.map((k, i) => `<div class="pg-cand"><i style="background:${CCOLS[i % CCOLS.length]}">${esc(initial(k.npcId === 'player' ? 'You' : k.name))}</i><span><b>${esc(k.npcId === 'player' ? 'You' : k.name)}</b>${k.incumbent ? ' · mayor' : ''}${e.endorsed === k.npcId ? ' · you back them' : ''}<em>“${esc(k.slogan)}” ${esc((k.platformText || []).join(', '))}</em>${k.reason?'<div class="pg-reason">'+esc(k.reason)+'</div>':''}</span>${e.phase === 'result' ? `<span class="v">${votes[k.npcId] || 0}</span>` : ''}</div>`).join('');
    const mine = e.candidates.some((k) => k.npcId === 'player');
    const act = e.phase === 'nominations' ? `<div class="pg-task">${mine ? 'You\'re on the ballot. Talk to people and post here.' : 'To stand, sign the papers at the Town Hall.'}</div>`
      : e.phase === 'polling' ? `<div class="pg-task">${e.playerVoted ? 'You\'ve voted.' : 'Vote at the Town Hall by 10pm.'}</div>`
        : e.phase === 'result' && e.winner ? `<div class="pg-task">${esc(e.winner === 'player' ? 'You' : e.candidates.find((k) => k.npcId === e.winner)?.name || '')} won the mayoral vote · turnout ${e.turnout}%</div>`
        : e.phase === 'result' ? '<div class="pg-task">No eligible candidate received a vote. The council stays as it is.</div>' : '';
    const backs = e.phase === 'campaign' || e.phase === 'nominations' ? `<div class="pg-acts">${e.candidates.filter((k) => k.npcId !== 'player' && e.endorsed !== k.npcId).slice(0, 3).map((k) => `<button data-a="back" data-v="${esc(k.npcId)}" class="alt">Back ${esc(k.name.split(' ')[0])}</button>`).join('')}</div>` : '';
    return `<div class="pg-sec"><div class="pg-h" data-a="min"><small>Council election</small><span class="st">${ph}</span></div><div class="pg-sub" style="margin-top:3px">Polling ${esc(e.when || '')} · Town Hall</div><div class="pg-sub">One vote each. The winner becomes mayor. The next two candidates with votes become councillors. Ties are drawn by lot.</div>${rows || '<div class="pg-sub">No candidates yet.</div>'}${act}${backs}</div>`;
  }
  // the compact bar: one line per thing going on (title, progress, your job); tap to open the full card
  function miniHtml(p, e) {
    let h = '';
    if (p) {
      const tgt = p.kind === 'people' ? p.target.people : p.target.money, val = p.kind === 'people' ? (p.present || p.invited || 0) : p.raised, frac = Math.max(0, Math.min(1, tgt ? val / tgt : 0));
      const job = (p.player?.tasks || []).find((t) => !t.done); const jt = job ? (job.kind === 'posters' ? `Posters ${job.spots.filter((s) => s.done).length}/${job.spots.length}` : job.kind === 'tins' ? `Tins ${job.spots.filter((s) => s.collected).length}/${job.spots.length}` : 'Stall on the day') : '';
      h += `<div class="pg-mini"><b>${esc(p.title)}</b><span class="bar"><i style="width:${(frac * 100).toFixed(0)}%"></i></span><span class="n">${p.kind === 'people' ? `${val}/${tgt}` : `${gbp(p.raised)}`}</span></div>${jt ? `<div class="pg-mini-sub">Your job: ${esc(jt)}</div>` : ''}`;
    }
    if (e && !['none', 'done'].includes(e.phase)) h += `<div class="pg-mini"><b>Council election</b><span class="n">${esc({ nominations: 'Nominations', campaign: 'Campaign', polling: 'Polling today', result: 'Result' }[e.phase] || e.phase)} · ${e.candidates.length} standing</span></div>`;
    else if (e?.mayor) h += `<div class="pg-mini"><b>Mayor</b><span class="n">${esc(e.mayor.npcId === 'player' ? 'You' : e.mayor.name)}</span></div>`;
    return h ? `<div class="pg-minis" data-a="min">${h}<i class="pg-chev">▾</i></div>` : '';
  }
  let oversight=null;
  function renderCard() {
    if(oversight){oversight();return;}
    const T = town(); if (!T) { card.style.display = 'none'; return; }
    const p = T.projects.current(), e = T.election.current();
    const civic=T.council?.view();
    const r=civic?.review;
    const key = JSON.stringify([council,council?civic:r,p && [p.stage, p.raised, p.present, p.invited, p.signatures, p.player?.tasks, p.player?.did?.length], e && [e.phase, e.candidates.length, e.endorsed, e.playerVoted, e.winner], e?.mayor?.applied, collapsed]);
    if (key === cardKey) return; cardKey = key;
    const bottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    const link=civic?'<button class="pg-civic" data-a="council">Town Council<span>'+esc(r?(r.stage==='vote'?'Residents’ vote':'Petition · '+r.count+(r.count===1?' signature':' signatures')):civic.active.length?civic.active.length+' in force':'View policies')+' ›</span></button>':'';
    const full = electionHtml(e) + projectHtml(p);
    const html=council&&civic?councilCard(civic,e,esc,!!T.council.oversight):collapsed?miniHtml(p,e)+link:link+full+'<div class="pg-less" data-a="min">▴ less</div>';
    card.style.display = html ? '' : 'none'; card.innerHTML = html; card.classList.toggle('mini', collapsed);
    card.classList.toggle('council', council);
    if (bottom) list.scrollTop = list.scrollHeight;
  }
  card.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a]'); if (!b) return; const T = town(); if (!T) return; const a = b.dataset.a;
    if(a==='oversight'){
      oversight=mountOversight(card,ctx,true);card.scrollTop=0;return;
    }
    if(['council','council-back','manifestos'].includes(a)){
      oversight=null;
      council=a==='council';collapsed=a==='council-back';cardKey='';renderCard();card.scrollTop=0;return;
    }
    if(a==='sign-review')T.council.sign();
    if(a==='review'&&T.council.challenge(b.dataset.v))card.scrollTop=0;
    if (a === 'min') { collapsed = !collapsed; cardKey = ''; renderCard(); return; }
    if (a === 'give') { const got = T.projects.chipIn ? T.projects.chipIn(+b.dataset.v) : T.projects.donate(+b.dataset.v); if (!got) ctx.ui?.toast?.('Not enough money on you.', { kind: 'warn' }); }
    if (a === 'help') T.chat.say?.('I\'d like to help. Count me in!');
    if (a === 'sign') T.chat.say?.('I have signed the petition');
    if (a === 'back') { const k = T.election.current().candidates.find((x) => x.npcId === b.dataset.v); if (k) T.chat.say?.(`I'm backing ${k.name.split(' ')[0]} for mayor. ${k.slogan}`); }
    cardKey = ''; setTimeout(renderCard, 30);
  });
  // ── sending ──
  function send() { const v = input.value.trim(); if (!v) return; input.value = ''; town()?.chat.say?.(v); }
  $('.pg-inp button').addEventListener('click', send);
  const stop = (ev) => { ev.stopPropagation(); if (ev.type === 'keydown') { if (ev.key === 'Enter') { ev.preventDefault(); send(); } if (ev.key === 'Escape') input.blur(); } };
  input.addEventListener('keydown', stop); input.addEventListener('keyup', stop); input.addEventListener('keypress', stop);
  $('.pg-back').addEventListener('click', () => onClose?.());
  // ── live ──
  renderAll(); renderCard(); list.scrollTop = list.scrollHeight;
  const T0 = town(); const off = T0?.chat.on((m) => { if (!alive) return; addMsg(m); T0.chat.markRead(); renderCard(); });
  const offs = ['town:project', 'town:election', 'town:policy','town:council'].map((ev) => ctx.bus.on(ev, () => { cardKey = ''; renderCard(); }));
  const clk = container.querySelector('.pg-clk');
  const iv = setInterval(() => { if (!alive) return; renderCard(); if (clk) clk.textContent = ctx.time?.clockString?.() || ''; }, 1500);
  if (clk) clk.textContent = ctx.time?.clockString?.() || '';
  return {
    el: root, refresh: () => { renderAll(); cardKey = ''; renderCard(); },
    destroy() { alive = false; clearInterval(iv); try { off?.(); } catch {} for (const o of offs) { try { o?.(); } catch {} } root.remove(); },
  };
}
