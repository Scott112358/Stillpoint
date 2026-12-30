import { villageText } from '../core/village-name.js';
// The Merrowby Diary panel. openDiary(ctx, dayIndex?) is exported; createDiaryUI(ctx, D) also puts the opener on
// ctx.diary.open and ctx.ui.openDiary. Self-contained overlay (its own modal and time hold) because panels.js is not ours.
import { DIARY_CSS } from './diary-css.js';
import { icon, wxIcon } from './diary-icons.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WX = { clear: 'Clear', rain: 'Rain', fog: 'Sea fog', storm: 'Stormy' };

export function createDiaryUI(ctx, D) {
  if (typeof document === 'undefined') return null;
  if (!document.getElementById('sp-diary-css')) { const st = document.createElement('style'); st.id = 'sp-diary-css'; st.textContent = DIARY_CSS; document.head.appendChild(st); }
  const root = document.getElementById('ui-root') || document.body;
  const V = { open: false, day: null, timer: 0 };
  const scrim = document.createElement('div'); scrim.className = 'dy-scrim'; scrim.setAttribute('role', 'dialog'); scrim.setAttribute('aria-label', 'The Merrowby Diary');
  scrim.innerHTML = `<div class="dy"><aside class="dy-side"><div class="dy-mast"><small>Merrowby</small><h2><i>The</i> Diary</h2></div><div class="dy-days" data-days></div></aside>
    <main class="dy-main"><button class="dy-x" title="Close (Esc)" aria-label="Close">×</button><div class="dy-scroll" data-scroll></div>
    <div class="dy-nav"><button data-prev title="Earlier day (←)" aria-label="Earlier day">${icon('prev').replace('<svg ', '<svg width="16" height="16" style="vertical-align:middle;fill:none;stroke:currentColor;stroke-width:2" ')}</button><button data-next title="Later day (→)" aria-label="Later day">${icon('next').replace('<svg ', '<svg width="16" height="16" style="vertical-align:middle;fill:none;stroke:currentColor;stroke-width:2" ')}</button></div></main></div>`;
  root.appendChild(scrim);
  const $ = (s) => scrim.querySelector(s), box = $('.dy');
  const today = () => ctx.time.day;
  const rowDays = () => [today(), ...D.days().filter((d) => d !== today())];

  const entryFor = (day) => (day === today() ? D.liveEntry(day) : D.entry(day));
  const chip = (id, it, full) => {
    const known = D.known(id), nm = full ? D.npcName(id) : D.firstName(id); if (!nm) return '';
    return `<button class="dy-chip${known ? '' : ' dim'}" data-npc="${esc(id)}" data-item="${it?.id ?? ''}" title="${known ? `Mark ${esc(nm)} on your map` : `You don’t know where ${esc(nm)} is yet`}">${icon('pin')}${esc(nm)}</button>`;
  };
  const placeChip = (it) => (it?.at ? `<button class="dy-chip" data-at="${it.id}" title="Mark where it happened">${icon('pin')}${esc(it.place || 'Where it happened')}</button>` : '');

  function paintDays() {
    $('.dy-mast small').textContent = villageText('Merrowby');
    scrim.setAttribute('aria-label', villageText('The Merrowby Diary'));
    const wrap = $('[data-days]'), days = rowDays();
    wrap.innerHTML = days.map((d) => {
      const e = entryFor(d); if (!e) return '';
      const isT = d === today();
      return `<button class="dy-day${d === V.day ? ' on' : ''}" data-day="${d}"><b>${d}<small>${esc(e.weekday.slice(0, 3))}</small></b><div><em>${isT ? '<i class="dy-live"></i>Today so far' : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${wxIcon(e.weather).replace(/<\/?svg[^>]*>/g, '')}</svg>${esc(WX[e.weather] || '')}`}</em><span>${esc(e.headline)}</span></div></button>`;
    }).join('') || '<div class="dy-empty">No days written yet.</div>';
    wrap.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => { ctx.audio?.play('click'); show(+b.dataset.day); }));
  }
  function paintEntry(keep) {
    const sc = $('[data-scroll]'), top = sc.scrollTop, e = V.day != null ? entryFor(V.day) : null;
    if (!e) { sc.innerHTML = `<div class="dy-empty">The clerk has not written anything yet.<br>The first entry goes in the book when the day turns.</div>`; return; }
    const byId = new Map(e.items.map((i) => [i.id, i]));
    const isT = e.day === today();
    const facts = [...e.items].sort((a, b) => a.hour - b.hour);
    sc.innerHTML = `<div class="dy-date"><span>${esc(e.weekday)} · Day ${e.day}</span><span class="wx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${wxIcon(e.weather).replace(/<\/?svg[^>]*>/g, '')}</svg>${esc(WX[e.weather] || '')}</span>${isT ? `<span>So far, to ${esc(ctx.time.clockString())}</span>` : ''}${ctx.time.paused ? '<span class="held">Time held</span>' : ''}</div>
      <h1 class="dy-head">${esc(e.headline)}</h1><div class="dy-rule"></div>
      ${e.paras.map((p) => {
        const its = (p.items || []).map((id) => byId.get(id)).filter(Boolean);
        const ppl = [...new Set(p.people || [])].slice(0, 4), firsts = ppl.map((id) => D.firstName(id)), chips = ppl.map((id) => chip(id, its.find((i) => i.npcs?.includes(id)), firsts.filter((f) => f === D.firstName(id)).length > 1)).join('') + (its.find((i) => i.at) ? placeChip(its.find((i) => i.at)) : '');
        return `<div class="dy-p"><div class="dy-ico ${esc(p.kind)}">${icon(p.kind)}</div><div><p>${esc(p.text)}</p>${chips ? `<div class="dy-chips">${chips}</div>` : ''}</div></div>`;
      }).join('')}
      <details class="dy-foot"><summary>The facts behind this entry (${facts.length})</summary>${facts.map((f) => `<div class="dy-fact"><div class="dy-ico ${esc(f.kind)}">${icon(f.kind)}</div><time>${esc(f.clock || '')}</time><div>${esc(f.text)}${f.npcs?.length || f.at ? `<div class="dy-chips">${(f.npcs || []).slice(0, 3).map((id) => chip(id, f)).join('')}${placeChip(f)}</div>` : ''}</div></div>`).join('') || '<div class="dy-note">Nothing in the book yet.</div>'}
        <p class="dy-note">${e.ai ? 'Written up by the clerk from these facts.' : isT ? 'The clerk is still writing: this is today so far.' : 'Jotted down by the clerk from these facts.'} Nothing is put in that did not happen.</p></details>`;
    sc.scrollTop = keep ? top : 0;
    sc.querySelectorAll('[data-npc]').forEach((b) => b.addEventListener('click', () => { const it = e.items.find((i) => i.id === +b.dataset.item); if (D.jumpTo(b.dataset.npc, it)) close(); }));
    sc.querySelectorAll('[data-at]').forEach((b) => b.addEventListener('click', () => { const it = byId.get(+b.dataset.at); if (it?.at && ctx.ui?.setWaypoint) { ctx.ui.setWaypoint({ x: it.at.x, z: it.at.z, name: it.place || 'Where it happened', id: 'diary:at' }); ctx.ui.toast?.('Marked on your map.', { kind: 'info', secs: 3 }); close(); } }));
    const days = rowDays(), i = days.indexOf(V.day);
    $('[data-prev]').disabled = i >= days.length - 1; $('[data-next]').disabled = i <= 0;
  }
  function show(day, keep) { V.day = day; box.classList.toggle('frozen', !!ctx.time.paused); paintDays(); paintEntry(keep); const on = scrim.querySelector('.dy-day.on'); on?.scrollIntoView?.({ block: 'nearest' }); }
  function step(dir) { const days = rowDays(), i = days.indexOf(V.day); const n = days[i - dir]; if (n != null) { ctx.audio?.play('click'); show(n); } }

  function open(dayIndex) {
    const days = rowDays();
    const day = dayIndex != null && days.includes(dayIndex) ? dayIndex : (days.find((d) => d !== today()) ?? today());
    if (!V.open) {
      V.open = true; ctx.time.holdBy('diary', true); ctx.ui?.pushModal?.('diary', false);
      scrim.classList.add('on'); ctx.audio?.play('open'); ctx.bus.emit('ui:panel', { name: 'diary' });
    }
    show(dayIndex == null && D.days().length === 0 ? today() : day);
    $('.dy-x').focus?.({ preventScroll: true });
    return day;
  }
  function close() {
    if (!V.open) return; V.open = false; scrim.classList.remove('on'); ctx.time.holdBy('diary', false); ctx.ui?.popModal?.('diary'); ctx.audio?.play('close');
    if (scrim.contains(document.activeElement)) document.activeElement.blur(); // Enter during play must not press a hidden button
  }
  $('.dy-x').addEventListener('click', close);
  $('[data-prev]').addEventListener('click', () => step(-1)); $('[data-next]').addEventListener('click', () => step(1));
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  window.addEventListener('keydown', (e) => {
    if (!V.open) return;
    if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); step(-1); } else if (e.code === 'ArrowRight') { e.preventDefault(); step(1); }
  }, true);
  // today's page and the Today row follow the book while it is open
  D.onChange((what) => { if (!V.open || what === 'load' || V.timer) return; V.timer = setTimeout(() => { V.timer = 0; if (V.open) show(V.day, true); }, 400); });

  const api = { open, close, get isOpen() { return V.open; }, V };
  D.open = open; D.close = close;
  if (ctx.ui) ctx.ui.openDiary = open;
  return api;
}

export function openDiary(ctx, dayIndex) { return ctx.diary?.open?.(dayIndex); }
