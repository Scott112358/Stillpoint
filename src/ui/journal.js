import { villageName, villageText } from '../core/village-name.js';
import { entry, selectRows, output, journalMeta, relatedRows } from './journal-data.js';
import { BOOK_CSS, COAST } from './journal-style.js';

const perPage = 5;
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const date = day => day ? days[(day - 1) % 7] + ' · Day ' + day : 'Undated';
const titleCase = s => s[0].toUpperCase() + s.slice(1);
function add(parent, tag, value, cls = '') {
  const el = document.createElement(tag);
  el.textContent = value;
  el.className = cls;
  parent.append(el);
  return el;
}
function options(select, rows, label) {
  const before = select.value;
  select.replaceChildren(new Option(label, ''));
  for (const s of [...new Set(rows)].sort((a,b) => a.localeCompare(b, 'en-GB'))) select.add(new Option(titleCase(s), s));
  select.value = before;
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}
function download(scope, rows, meta, day, format, filters, total) {
  const type = format === 'json' ? 'application/json' : 'text/plain';
  const url = URL.createObjectURL(new Blob([output(scope, rows, meta, day, format, filters, total)], {type:type + ';charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'stillpoint-' + scope + '-day-' + day + '.' + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function journalPanel(ctx, ui, store, quests) {
  let panel, scope, fields, rows, matches, meta, page, returnTo;
  const get = sel => panel.body.querySelector(sel);
  const def = {title:'Journal', init, render, onOpen, onClose};
  function init(d) {
    panel = d;
    d.el.classList.remove('sp-glass');
    d.el.classList.add('sp-journal');
    d.el.setAttribute('role', 'dialog');
    d.el.setAttribute('aria-modal', 'true');
    d.el.setAttribute('aria-label', 'Journal');
    d.el.tabIndex = -1;
    d.el.querySelector('.sp-ph').remove();
    d.body.innerHTML = `<style>${BOOK_CSS}</style>
      <header><nav aria-label="Journal sections"><button data-s="player">My notes</button>
        <button data-s="village">Village</button>${ui.storyQuests ? '<button data-s="quests">Quests</button>' : ''}</nav>
        <button class="jb-close" aria-label="Close journal" title="Close (Esc)">×</button></header>
      <div class="jb-spread">
        <section class="jb-index" aria-label="Index">
          <div class="jb-name"></div><h2>Journal</h2>${COAST}
          <form autocomplete="off" role="search">
            <input name="search" aria-label="Search entries" type="search" maxlength="160" placeholder="Search the pages…">
            <select name="kind" aria-label="Entry type"></select><select name="person" aria-label="Person"></select>
            <label>From day<input name="from" type="number" min="1" max="99999999" placeholder="First"></label>
            <label>To day<input name="to" type="number" min="1" max="99999999" placeholder="Last"></label>
            <select name="order" aria-label="Order"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
            <button type="button" class="jb-clear">Clear filters</button>
            <label class="jb-stars"><input name="starred" type="checkbox"> Starred only</label>
          </form>
          <details class="jb-export"><summary>Download</summary><div></div>
            <button data-file="txt">Text</button><button data-file="json">JSON</button>
          </details>
          <button class="jb-ledger"></button>
        </section>
        <section class="jb-page" aria-label="Entries">
          <div class="jb-top"><h3></h3><span role="status"></span></div>
          <div class="jb-list" tabindex="0" aria-label="Journal entries"></div>
          <footer><button class="jb-prev" aria-label="Previous page">‹</button><span></span><button class="jb-next" aria-label="Next page">›</button></footer>
        </section>
      </div>`;
    fields = get('form').elements;
    get('form').onsubmit = e => e.preventDefault();
    get('form').oninput = () => { returnTo = null; page = 0; draw(); };
    get('.jb-close').onclick = () => ui.closePanel();
    get('.jb-ledger').onclick = () => ui.openPanel('ledger');
    get('.jb-clear').onclick = () => { reset(); draw(); fields.namedItem('search').focus(); };
    get('.jb-prev').onclick = () => turn(-1);
    get('.jb-next').onclick = () => turn(1);
    for (const b of d.body.querySelectorAll('[data-s]')) b.onclick = () => {
      scope = b.dataset.s; reset(); render(); ctx.audio?.play('click');
    };
    for (const b of d.body.querySelectorAll('[data-file]')) b.onclick = () => {
      if (matches.length) download(scope, matches, meta, ctx.time.day, b.dataset.file,
        Object.fromEntries(new FormData(get('form'))), rows.length);
    };
    d.el.addEventListener('keydown', keydown);
  }
  function keydown(e) {
    if (e.isComposing) return;
    if (e.code === 'Escape' && e.target.tagName === 'INPUT') {
      e.preventDefault(); e.stopPropagation(); ui.closePanel(); return;
    }
    if (e.key === 'Tab') {
      const stops = [...panel.el.querySelectorAll('button:enabled,select,input,summary,[tabindex="0"]')]
        .filter(n => n.getClientRects().length);
      if (e.shiftKey && (e.target === stops[0] || e.target === panel.el) || !e.shiftKey && e.target === stops.at(-1)) {
        e.preventDefault(); stops[e.shiftKey ? stops.length-1 : 0].focus();
      }
    }
    if (e.target.matches('input,select')) return;
    if (scope !== 'quests' && e.key === '/') { e.preventDefault(); fields.namedItem('search').focus(); }
  }
  function reset() {
    get('form').reset(); get('.jb-export').open = false;
    page = 0; returnTo = null;
  }
  function onOpen() {
    panel.el.focus({preventScroll:true});
    get('.jb-index').scrollTop = 0;
    get('.jb-spread').scrollTop = 0;
  }
  function onClose() {
    scope = 'player'; reset();
    rows = matches = [];
    get('.jb-list').replaceChildren();
  }
  function render() {
    scope ||= 'player';
    page ||= 0;
    const village = scope === 'village', tasks = scope === 'quests';
    for (const b of panel.body.querySelectorAll('[data-s]')) b.setAttribute('aria-pressed', String(b.dataset.s === scope));
    get('.jb-name').textContent = villageName();
    get('.jb-ledger').textContent = villageText('The Merrowby Ledger') + ' ›';
    get('.jb-ledger').hidden = !ctx.econ?.monitor;
    get('form').hidden = get('.jb-export').hidden = get('footer').hidden = tasks;
    get('.jb-stars').hidden = village;
    get('h3').textContent = tasks ? 'Quests' : village ? 'Village chronicle' : 'My notes';
    if (tasks) {
      get('[role=status]').textContent = '';
      quests(get('.jb-list'), render);
      return;
    }
    rows = village ? (ctx.chronicle?.list() || []).map(r => entry(r, true)).filter(Boolean) : ui.notes;
    const m = village ? ctx.chronicle?.meta() : store.meta();
    meta = journalMeta(m);
    options(fields.kind, rows.map(r => r.kind), 'All types');
    options(fields.person, rows.flatMap(r => r.people || []), 'Everyone');
    draw();
  }
  function turn(delta) {
    page += delta; draw(); ctx.audio?.play('click');
    get('.jb-list').focus();
  }
  function jump(id) {
    const saved = {filters:Object.fromEntries(new FormData(get('form'))), page};
    reset(); returnTo = saved;
    page = Math.floor(selectRows(rows, {}).findIndex(r => r.id === id) / perPage);
    draw(id);
    get('.jb-target')?.focus();
  }
  function draw(target) {
    const f = Object.fromEntries(new FormData(get('form')));
    const village = scope === 'village';
    const problem = !get('form').matches(':valid') ? 'Use whole day numbers from 1 to 99,999,999.'
      : f.from && f.to && +f.from > +f.to ? 'The last day must be on or after the first.' : '';
    matches = problem ? [] : selectRows(rows, f);
    const list = get('.jb-list'), count = matches.length, pages = Math.max(1, Math.ceil(count / perPage));
    page = Math.max(0, Math.min(page, pages - 1));
    get('[role=status]').textContent = count + ' of ' + rows.length;
    get('.jb-prev').disabled = !page;
    get('.jb-next').disabled = page >= pages - 1;
    get('footer span').textContent = 'Page ' + (page + 1) + ' of ' + pages;
    get('.jb-export summary').textContent = 'Download ' + count + (count === 1 ? ' match' : ' matches');
    get('.jb-export div').textContent = (village ? 'Village only. ' : 'My notes only. May contain personal details. ') +
      'All matching pages. Keeps the latest ' + (meta.limit || 1000).toLocaleString('en-GB') + ' entries. ' +
      ((meta.dropped || meta.discarded) ? (meta.dropped || meta.discarded) + ' older entries omitted. ' : '') +
      (village && meta.selection || '');
    for (const b of panel.body.querySelectorAll('[data-file]')) b.disabled = !count;
    list.replaceChildren();
    if (returnTo) add(list,'button','‹ Back to results','jb-link').onclick = () => {
      for (const [k,v] of Object.entries(returnTo.filters)) fields.namedItem(k).value = v;
      page = returnTo.page; returnTo = null; draw(); list.focus();
    };
    if (!count) add(list,'p', problem || (rows.length ? 'No entries match. Try fewer words or clear the filters.'
      : village ? 'No stories yet. The village keeps a record of notable events and reviews the day’s accounts. Quiet days can pass without an entry.'
      : 'The first page is yours. Speak to someone, buy something or stop for a meal.'), 'jb-empty');
    let last;
    for (const r of matches.slice(page * perPage, (page + 1) * perPage)) {
      if (r.day !== last) add(list,'h4',date(r.day));
      last = r.day;
      const article = add(list,'article','');
      if (target && target === r.id) { article.className = 'jb-target'; article.tabIndex = -1; }
      if (!village) {
        const star = add(article,'button',r.starred ? '★' : '☆','jb-star');
        star.title = 'Star this entry';
        star.setAttribute('aria-label', 'Star entry · ' + r.text.slice(0,60));
        star.setAttribute('aria-pressed', String(!!r.starred));
        star.onclick = () => {
          r.starred = !r.starred;
          if (f.starred) { draw(); list.focus(); return; }
          star.textContent = r.starred ? '★' : '☆';
          star.setAttribute('aria-pressed', String(r.starred));
        };
      }
      add(article,'small',[r.clock, r.kind, r.paused && 'in the stillness'].filter(Boolean).join(' · '));
      add(article,'p',r.text);
      if (!village) continue;
      const detail = add(article,'details','');
      add(detail,'summary','Why recorded?');
      if (r.reason) add(detail,'p',r.reason);
      add(detail,'p',[r.source,r.selection,r.origin !== 'unknown' && r.origin,r.evidenceCount && 'Evidence count ' + r.evidenceCount,
        r.directCount != null && 'Direct ' + r.directCount, r.otherCount != null && 'Other ' + r.otherCount,
        r.place,r.observedDay && 'Observed day ' + r.observedDay].filter(Boolean).join(' · '));
      if (r.people?.length) add(detail, 'p', r.people.join(', '));
      for (const link of relatedRows(rows, r)) {
        const direction = link.related?.includes(r.id) ? 'Follow-up' : 'Earlier';
        add(detail,'button',direction + ' · Day ' + link.day + ' · ' + link.text,'jb-link').onclick = () => jump(link.id);
      }
    }
    list.scrollTop = 0;
  }
  return def;
}
