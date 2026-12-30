import { villageText } from '../core/village-name.js';
// The phone's People app: everyone you've met (talked to face to face, texted, rung, made plans with), with a face,
// what they do and roughly when ("Works at Kettle & Crumb, mornings"), where they live once you know (you've been
// inside, they told you, you met there; otherwise just the street once they're fond of you, rel > 35), how they feel
// about you, and the last thing said. Contacts (ui/phone.js) is the people you have a number for; People is everyone.
// Tracks the face-to-face talks and calls it shows (saved with the phones save: serialize/load).
import { JOBS } from '../npc/jobs.js'; // read-only job table (shift, days, place), as ECON and LIVES use it
import { findPlace } from '../npc/places-vocab.js';
import { esc, face, relWord, whenText, cap } from './phone-kit.js';

const DAYS = { wk: 'weekdays', all: 'every day', six: 'Monday to Saturday', wkend: 'weekends', rota: 'on a rota' };
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hm = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), m = Math.round((h - H) * 60); return `${H % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${H < 12 ? 'am' : 'pm'}`; };
function shiftWord([s, e]) {
  if (s >= 19 || e > 26) return 'nights';
  if (e - s >= 11) return 'long days';
  if (s < 11 && e <= 15.5) return 'mornings';
  if (s >= 14) return 'evenings';
  if (s >= 10.5) return e > 19 ? 'afternoons and evenings' : 'afternoons';
  return 'days';
}
// → { line: "Works at Kettle & Crumb, mornings", sub: "Barista · 6:45am to 3pm, on a rota", short: "Barista · Kettle & Crumb" }
export function workText(ctx, n) {
  const J = JOBS[n?.jobKey], job = cap(villageText(J?.label) || n?.job || '');
  if (!J) return { line: job, sub: '', short: job };
  const fixed = { retired: 'Retired', jobless: 'Between jobs', parent: 'Stays at home with the kids', carer: 'Looks after family at home', child: 'At Merrowby Academy (juniors)', pupil: 'At Merrowby Academy' }[n.jobKey];
  if (fixed) return { line: villageText(fixed), sub: '', short: villageText(fixed) };
  const p = J.place && J.place[0] !== '@' ? findPlace(ctx, J.place) : null;
  const where = villageText(p?.name || (J.label.match(/ (?:at|of) (.+)$/) || [])[1] || null);
  const title = cap(J.label.replace(/ (?:at|of) .+$/, ''));
  const days = Array.isArray(J.days) ? J.days.map((d) => WD[d]).join(', ') : DAYS[J.days] || '';
  if (!J.shift) return { line: job, sub: '', short: job };
  return { line: where ? `Works at ${where}, ${shiftWord(J.shift)}` : `${title}, ${shiftWord(J.shift)}`, sub: `${title} · ${hm(J.shift[0])} to ${hm(J.shift[1])}${days ? `, ${days}` : ''}`, short: where ? `${title} · ${where}` : title };
}

export function createPeopleApp(ctx, api, K) {
  const me = api.player, chat = api.chat;
  const talks = new Map(), seen = new Set(); // npcId → { t, text, how }; residence ids you've been inside
  let trackT = 0;
  const npcOf = (id) => ctx.npcs?.get?.(id) || null;
  const lastLine = (tr) => { for (let i = (tr?.length || 0) - 1; i >= 0; i--) { const m = tr[i]; if (m.role === 'npc' || m.role === 'assistant') { let t = m.text ?? m.content; try { if (/^\s*\{/.test(t)) t = JSON.parse(t).say; } catch {} if (t) return String(t); } } return null; };
  ctx.bus?.on?.('npc:dialogueEnd', (e) => { const n = e?.npc; if (!n?.id) return; talks.set(n.id, { t: ctx.time.worldSeconds, text: lastLine(e.transcript) || lastLine(n.transcript) || '', how: 'face' }); });
  ctx.bus?.on?.('phones:call', (e) => { if (e?.from === 'player' && e.answered && e.to) talks.set(e.to, { t: ctx.time.worldSeconds, text: `A phone call${e.lines ? ` (you said ${e.lines} thing${e.lines > 1 ? 's' : ''})` : ''}`, how: 'call' }); });
  const plansWith = (id) => { const pl = api.plans; return [...(pl?.recs || []), ...(Array.isArray(pl?.past) ? pl.past : Array.isArray(pl?.history) ? pl.history : [])].filter((r) => r.npc === id); };
  function metYou(n) {
    if (!n || n.id === 'player') return false;
    if (n.metPlayer > 0 || me.threads.has(n.id) || talks.has(n.id) || plansWith(n.id).length) return true;
    try { const m = ctx.minds; if (m && !m.stub && m.recall) return (m.recall(n.id, { about: 'player', n: 4 }) || []).some((x) => ['player', 'promise', 'plan', 'call'].includes(x.kind)); } catch {}
    return false;
  }
  // the last thing said between you: a text, a talk or a call, whichever is newest
  function lastContact(n) {
    const th = me.threads.get(n.id), m = th?.msgs?.[th.msgs.length - 1], tk = talks.get(n.id);
    const a = m ? { t: th.last, text: m.text, who: m.who, how: 'text' } : null;
    if (tk && (!a || tk.t >= a.t)) return { ...tk, who: 'them' };
    if (a) return a;
    const tr = lastLine(n.transcript); return tr ? { t: null, text: tr, who: 'them', how: 'face' } : null;
  }
  function home(n) {
    const h = n?.home && ctx.layout?.place?.(n.home); if (!h || n.home === 'home') return null;
    const street = String(h.name || '').replace(/^(flat\s*\d+[a-z]?,?\s*|\d+[a-z]?\s+)/i, '');
    const told = (me.threads.get(n.id)?.msgs || []).some((m) => m.who === 'them' && h.name && m.text.toLowerCase().includes(h.name.toLowerCase()))
      || plansWith(n.id).some((r) => r.place?.kind === 'mine' || r.place?.id === n.home);
    const known = seen.has(n.home) || told ? 'full' : (n.relationshipWithPlayer || 0) > 35 && street ? 'street' : null;
    const e = h.entrance || h.center || h;
    return { known, name: h.name, street, x: e.x, z: e.z };
  }
  function list() {
    const q = String(K.S.drafts.search || '').trim().toLowerCase(), contacts = new Set(me.contacts().map((c) => c.id));
    const out = [];
    for (const n of ctx.npcs?.list || []) {
      if (!metYou(n)) continue;
      const w = workText(ctx, n);
      if (q && !`${n.name} ${w.line} ${w.short}`.toLowerCase().includes(q)) continue;
      const lc = lastContact(n); out.push({ n, w, lc, t: lc?.t ?? -1e12 + (n.metPlayer || 0), contact: contacts.has(n.id) });
    }
    return out.sort((a, b) => b.t - a.t || a.n.name.localeCompare(b.n.name));
  }
  const rowsHtml = () => { const L = list(); return L.map(({ n, w, lc, contact }) => `<div class="ph-row" data-pp="${esc(n.id)}">${face(n)}<div class="tx"><b>${esc(n.name)}</b><span>${chat?.typing(n.id) ? '<em class="ph-tyl">typing…</em>' : esc(w.short || lc?.text || '')}</span></div><small>${esc(lc?.t != null ? whenText(ctx, lc.t).replace(/^today /, '') : contact ? '' : 'no number')}</small></div>`).join('') || `<div class="ph-empty">${K.S.drafts.search ? 'Nobody by that name.' : 'You haven’t really met anyone yet. Say hello to someone (E).'}</div>`; };
  function renderList() { const el = K.view.querySelector('.ph-people'); if (el) el.innerHTML = rowsHtml(); }
  function render() {
    const S = K.S;
    if (S.screen === 'people') {
      K.view.innerHTML = K.bar('People') + `<div class="ph-search"><input type="text" data-key="search" placeholder="Search people you've met" autocomplete="off" spellcheck="false"></div><div class="ph-list ph-people">${rowsHtml()}</div>`;
      const inp = K.view.querySelector('.ph-search input'); inp.value = S.drafts.search || ''; if (S.focusSearch) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      return;
    }
    const n = npcOf(S.person); if (!n) { S.screen = 'people'; return render(); }
    const w = workText(ctx, n), h = home(n), rw = relWord(n.relationshipWithPlayer || 0), lc = lastContact(n), canText = chat?.canText(n.id), contact = me.contacts().some((c) => c.id === n.id);
    const homeTxt = h?.known === 'full' ? esc(h.name) : h?.known === 'street' ? `On ${esc(h.street)} <i>(you don't know the number)</i>` : '<i>They haven\'t said where they live.</i>';
    const how = { text: 'By text', face: 'Face to face', call: 'On the phone' }[lc?.how] || '';
    K.view.innerHTML = K.bar(n.first || n.name, 'people') + `<div class="ph-person"><div class="pp-head">${face(n, 64)}<div><h4>${esc(n.name)}</h4><small>${n.age ? `${n.age} · ` : ''}${contact ? 'In your contacts' : canText ? 'No number yet' : 'No phone'}</small></div></div>
      <div class="pp-sec"><label>Work</label><p>${esc(w.line || '—')}</p>${w.sub ? `<small>${esc(w.sub)}</small>` : ''}</div>
      <div class="pp-sec"><label>Home</label><p>${homeTxt}</p></div>
      <div class="pp-sec"><label>How they feel about you</label><div class="pp-rel"><b style="color:${rw.col}">${esc(rw.word)}</b><span class="pp-bar"><i style="width:${(rw.pct * 100).toFixed(0)}%;background:${rw.col}"></i></span></div></div>
      <div class="pp-sec"><label>Last time</label>${lc ? `<p class="pp-q">${lc.who === 'me' ? 'You: ' : ''}“${esc(lc.text.length > 120 ? lc.text.slice(0, 118) + '…' : lc.text)}”</p><small>${esc([how, lc.t != null ? whenText(ctx, lc.t) : ''].filter(Boolean).join(' · '))}</small>` : '<p><i>Nothing yet.</i></p>'}</div>
      <div class="pp-btns">${contact && canText ? `<button data-th="${esc(n.id)}">Text</button><button data-callnpc="${esc(n.id)}">Call</button>` : '<button disabled title="You don\'t have their number">Text</button><button disabled>Call</button>'}${h?.known === 'full' ? '<button data-pp-act="home">Home on map</button>' : ''}</div></div>`;
  }
  function click(d) {
    if (d.pp) { K.S.person = d.pp; K.go('person'); return true; }
    if (d.ppAct === 'home') {
      const n = npcOf(K.S.person), h = home(n); if (!h) return true;
      ctx.ui?.setWaypoint?.({ x: h.x, z: h.z, name: `${n.first}'s · ${h.name}`, id: `home:${n.id}` }); ctx.ui?.toast?.(`Marked ${n.first}'s house on your map.`, { icon: '⌂', secs: 3 });
      K.close(); ctx.ui?.openPanel?.('map'); return true;
    }
    return false;
  }
  // you've been inside their house (the world says where you are indoors)
  function track(dt) {
    if ((trackT -= dt) > 0) return; trackT = 0.5;
    const id = ctx.world?.playerIndoors; if (id && !seen.has(id) && (ctx.npcs?.list || []).some((n) => n.home === id)) seen.add(id);
  }
  return {
    render, renderList, click, track, list, home, lastContact, metYou, talks, seen,
    serialize: () => ({ talks: [...talks.entries()].slice(-80), seen: [...seen] }),
    load: (d) => { talks.clear(); seen.clear(); for (const [k, v] of d?.talks || []) talks.set(k, v); for (const s of d?.seen || []) seen.add(s); },
  };
}

