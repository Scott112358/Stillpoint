import { villageText } from '../core/village-name.js';
// The thread's typing box helpers (ui/phone.js): quick-reply chips that fit the moment (an open plan with them, an
// offer they made), place autocomplete from the same vocabulary the townsfolk understand (npc/places-vocab.js), and
// "share my location" (📍: "I'm at ///a.b.c (outside Merrowby News)", a map code the NPC side reads as a place).
import { allPlaces, findPlace } from '../npc/places-vocab.js';
import { encode } from '../core/gridcode.js';
import { esc } from './phone-kit.js';

// a word that comes before a place: "meet me at the dri…", "come to kett…", "outside merr…"
const TRIG = /(?:^|[\s,])(at|to|outside|by|in|near|round|from|meet)\s+((?:the\s+)?[a-z'&]+(?:\s+[a-z'&]+){0,2})$/i;
const TYPEWORDS = { pub: 'pub', cafe: 'cafe café coffee', bakery: 'bakery', chippy: 'chippy chips', supermarket: 'supermarket', park: 'park', pier: 'pier', square: 'square', library: 'library', church: 'church', station: 'station', hospital: 'hospital', school: 'school', market: 'market', gym: 'gym', bank: 'bank', marina: 'marina harbour', promenade: 'prom front' };

export function createCompose(ctx, api, K) {
  const chat = api.chat;
  // ── where you are, in words ──
  function nearName(x, z) {
    const L = ctx.layout, inside = ctx.world?.playerIndoors;
    if (inside) { const p = findPlace(ctx, inside); if (p?.name && inside !== 'home') return p.type === 'residence' ? `at ${p.name}` : `in ${villageText(p.name)}`; if (inside === 'home') return 'at mine'; }
    for (const p of L?.OUTDOOR_PLACES || []) {
      const b = p.block && L.blockRect?.(p.block[0], p.block[1]);
      if (b && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return p.id === 'pier' ? 'on the pier' : `in ${villageText(p.name)}`;
      if (p.id === 'promenade' && L.PROMENADE && z > L.PROMENADE.z0 - 2 && z < L.PROMENADE.z1 + 2) return 'on the prom';
    }
    let best = null, bd = 26;
    for (const p of allPlaces(ctx)) { const e = p.entrance; if (!e || p.id === 'home') continue; const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; best = p; } }
    if (best) return `outside ${villageText(best.name)}`;
    let r = null; bd = 45; for (const p of L?.RESIDENCES || []) { const d = Math.hypot(p.entrance.x - x, p.entrance.z - z); if (d < bd) { bd = d; r = p; } }
    return r ? `on ${r.name.replace(/^(flat\s*\d+[a-z]?,?\s*|\d+[a-z]?\s+)/i, '')}` : null;
  }
  function locationText() {
    const pp = ctx.player?.position; if (!pp) return null;
    const code = encode(pp.x, pp.z); if (!code) return null; const near = nearName(pp.x, pp.z);
    return `I'm at ${code}${near ? ` (${near})` : ''}`;
  }
  function shareLocation(id) {
    const t = locationText(); if (!t || !chat?.canText(id)) return null;
    const inp = K.view.querySelector('.ph-inp input'), draft = inp?.value.trim();
    if (draft) { inp.value = `${draft} ${t}`; K.S.drafts['t:' + id] = inp.value; inp.focus(); onInput(inp); return t; } // something typed: add it to the end
    chat.send(id, t); K.stats.located = (K.stats.located || 0) + 1; ctx.audio?.play('send'); K.render(); return t;
  }
  // ── quick replies ──
  function offerOf(n) { const a = n?._arr; return a?.offer && ctx.time.worldSeconds - (a.t || 0) < 3 * 3600 ? a.offer : null; }
  function chips(id) {
    const n = ctx.npcs?.get?.(id); if (!n || !chat?.canText(id)) return [];
    const th = api.player.threads.get(id), last = th?.msgs?.[th.msgs.length - 1];
    if (offerOf(n) && last?.who === 'them') return [{ k: 'ok', text: 'OK' }, { k: 'another', text: 'Another time?' }];
    const p = K.plans.openFor(id); if (!p) return [];
    const pp = ctx.player?.position, close = pp && Math.hypot(pp.x - p.x, pp.z - p.z) < 60;
    if (p.state === 'agreed') return [{ k: 'see', text: 'See you there' }, { k: 'late', text: 'Running late' }, { k: 'cant', text: 'Can\'t make it' }];
    if (p.state === 'travel') return [close ? { k: 'where', text: 'Where are you?' } : { k: 'omw', text: 'On my way' }, { k: 'late', text: 'Running late' }, { k: 'cant', text: 'Can\'t make it' }];
    if (p.state === 'waiting') return [close ? { k: 'where', text: 'Where are you?' } : { k: 'omw', text: 'On my way' }, { k: 'late', text: 'Running late' }, { k: 'cant', text: 'Can\'t make it' }];
    return [];
  }
  const chipsHtml = (id, hasText) => { const c = chips(id); return c.length ? `<div class="ph-qr${hasText ? ' hide' : ''}">${c.map((q) => `<button data-qr="${esc(q.k)}">${esc(q.text)}</button>`).join('')}</div>` : ''; };
  const TEXT = { ok: 'OK', another: 'Another time?', see: 'See you there!', omw: 'On my way!', where: 'Where are you?' };
  function sendChip(id, k) {
    if (k === 'late') K.plans.late(id);
    else if (k === 'cant') K.plans.cancel(id);
    else if (TEXT[k]) chat?.send(id, TEXT[k]);
    K.stats.quick = (K.stats.quick || 0) + 1; ctx.audio?.play('send'); K.render();
  }
  // ── place autocomplete ──
  function suggest(text) {
    const m = TRIG.exec(String(text || '')); if (!m) return null;
    const part = m[2].toLowerCase().replace(/^the\s+/, ''); if (part.length < 2) return null;
    const out = [];
    for (const p of allPlaces(ctx)) {
      if (!p.name || p.id === 'home' || p.id === 'nell_home' || p.type === 'residence') continue;
      const display = villageText(p.name), nm = display.toLowerCase().replace(/^the\s+/, ''), words = nm.split(/[\s&,'-]+/);
      if (nm === part) return null; // already complete
      let s = nm.startsWith(part) ? 3 : words.some((w) => w.startsWith(part)) ? 2 : (TYPEWORDS[p.type] || TYPEWORDS[p.id] || '').split(' ').some((w) => w && w.startsWith(part)) ? 1.5 : part.length >= 3 && nm.includes(part) ? 1 : 0;
      if (s) out.push({ id: p.id, name: display, s });
    }
    if (!out.length) return null;
    out.sort((a, b) => b.s - a.s || a.name.length - b.name.length);
    return { start: m.index + m[0].length - m[2].length, list: out.slice(0, 3) };
  }
  let cur = null;
  function acHtml(sg) { return sg ? sg.list.map((p, i) => `<button data-ac="${i}"${i === 0 ? ' class="first"' : ''}>${esc(p.name)}</button>`).join('') + '<small>Tab</small>' : ''; }
  function onInput(inp) {
    const wrap = inp.closest('.ph-view'); if (!wrap) return;
    wrap.querySelector('.ph-qr')?.classList.toggle('hide', !!inp.value.trim());
    const ac = wrap.querySelector('.ph-ac'); if (!ac) return;
    const caret = inp.selectionStart ?? inp.value.length;
    cur = inp.value.length === caret ? suggest(inp.value) : null;
    ac.innerHTML = acHtml(cur); ac.classList.toggle('on', !!cur);
  }
  function complete(inp, i = 0) {
    if (!cur || !cur.list[i]) return false;
    const before = inp.value.slice(0, cur.start); inp.value = `${before}${cur.list[i].name} `; inp.setSelectionRange(inp.value.length, inp.value.length);
    const k = inp.dataset.key; if (k) K.S.drafts[k] = inp.value; K.stats.completed = (K.stats.completed || 0) + 1;
    onInput(inp); inp.focus(); return true;
  }
  function onKey(e, inp) { if (e.key === 'Tab' && cur) { e.preventDefault(); complete(inp, 0); return true; } return false; }
  function click(d) {
    if (d.qr) { sendChip(K.S.thread, d.qr); return true; }
    if (d.ac != null) { const inp = K.view.querySelector('.ph-inp input'); if (inp) complete(inp, +d.ac); return true; }
    if (d.act === 'loc') { shareLocation(K.S.thread); return true; }
    return false;
  }
  const sig = (id) => { const n = ctx.npcs?.get?.(id), p = K.plans.openFor(id); return `${p ? p.state : '-'}${offerOf(n) ? 'o' : ''}`; };
  return { chips, chipsHtml, suggest, onInput, onKey, click, complete, locationText, shareLocation, nearName, sig };
}
