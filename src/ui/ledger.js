import { villageText } from '../core/village-name.js';
// The Merrowby Ledger: the town's business pages, a local paper you can open any time (L, the Esc menu, the
// journal, the phone's Money app, or the paper rack outside Merrowby News). It is diegetic and live: the town
// keeps trading while you read (the panel doesn't hold the clock), the figures and the wire tape at the bottom
// move on real time, and when you stop time the presses stop too (frost, a STOP PRESS stamp, the tape halts).
// Data comes only from ctx.econ.monitor() (econ/stats-view.js); a missing econ shows an apology, not an error.
import { LEDGER_CSS } from './ledger-css.js';
import { pulse, street, shopPage, homes, mark, esc, gbp } from './ledger-pages.js';

const TABS = [['pulse', 'The Pulse'], ['street', 'High Street'], ['homes', 'Households'], ['mark', 'Your Mark']];
const MAST = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><path d="M20 8v12l7 5"/><path d="M8 33c4-3 8-3 12 0s8 3 12 0" stroke-width="1.6"/></svg>';

export function registerLedger(ctx, ui, reg, panels) {
  if (typeof document !== 'undefined' && !document.getElementById('sp-ledger-css')) { const st = document.createElement('style'); st.id = 'sp-ledger-css'; st.textContent = LEDGER_CSS; document.head.appendChild(st); }
  const V = { tab: 'pulse', shop: null, sig: '', t: 0, tapeSig: '', next: null, page: null, scroll: {} };
  let tipEl = null;
  const tip = {
    show(x, y, html) { if (!tipEl) return; tipEl.innerHTML = html; tipEl.classList.add('on'); const w = tipEl.offsetWidth, h = tipEl.offsetHeight; tipEl.style.left = `${Math.min(innerWidth - w - 8, x + 14)}px`; tipEl.style.top = `${Math.max(8, y - h - 10)}px`; },
    hide() { tipEl?.classList.remove('on'); },
  };
  const snap = () => { try { return ctx.econ?.monitor?.() || null; } catch (e) { console.warn('[ledger] snapshot', e); return null; } };
  function shell(d) {
    d.el.classList.add('ldg');
    d.body.innerHTML = `<div class="ldg-top"><div class="ldg-strip"><span data-vol></span><span class="sp"></span><span data-when></span><span class="sp"></span><span>Price 80p</span><button class="x" title="Close (L or Esc)">×</button></div>
      <div class="ldg-mast">${MAST}<h1><i>The</i> <span data-paper></span></h1>${MAST}</div><div class="ldg-motto">Trade, prices &amp; households of the town, set down as it happens</div>
      <div class="ldg-nav">${TABS.map(([id, l]) => `<button data-tab="${id}">${l}</button>`).join('')}<span class="sp"></span><span class="mood"><small>The high street</small><span data-mood></span></span></div></div>
      <div class="ldg-page" data-page></div><div class="ldg-stamp">Stop press<small>the world holds still</small></div><div class="ldg-tape"><span class="lab">The wire</span><div class="run" data-tape></div></div>`;
    d.body.querySelector('.x').addEventListener('click', () => ui.closePanel());
    d.body.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { V.tab = b.dataset.tab; V.shop = null; ctx.audio?.play('click'); paint(true); }));
    tipEl = document.createElement('div'); tipEl.className = 'ldg-tip'; d.el.appendChild(tipEl);
    V.page = d.body.querySelector('[data-page]');
  }
  function paint(force) {
    const d = panels.ledger; if (!d?.el) return;
    if (force) d.body.querySelector('[data-paper]').textContent = villageText('Merrowby Ledger');
    const S = snap(), page = V.page;
    d.el.classList.toggle('frozen', !!ctx.time.paused);
    if (!S) { page.innerHTML = '<div class="ldg-empty" style="padding:40px;text-align:center">The presses are silent: the town’s books could not be read today.</div>'; return; }
    const m = S.meta;
    d.body.querySelector('[data-vol]').textContent = `Vol. I · No. ${m.day}`;
    d.body.querySelector('[data-when]').textContent = `${villageText("Merrowby")} · ${m.weekday} · ${m.clock}${m.paused ? ' · held' : ''}`;
    d.body.querySelector('[data-mood]').textContent = S.mood.word;
    d.body.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === V.tab));
    const live = page.querySelector('[data-live="tk"]'); if (live) live.textContent = gbp(S.takings.today, 0);
    tape(d, S);
    const sig = [V.tab, V.shop, m.day, S.cash.exchange?.count, S.cash.drift, Math.round(S.takings.today), S.wire[0]?.text, S.wire.length, S.adverts.length, m.paused, S.shops.reduce((a, s) => a + s.decisions.length, 0), S.player.total].join('|');
    if (!force && sig === V.sig) return;
    V.sig = sig; const key = V.tab + (V.shop || ''), keep = page.scrollTop; tip.hide();
    if (V.tab === 'pulse') pulse(S, page, tip);
    else if (V.tab === 'street') { if (V.shop) shopPage(S, page, tip, V.shop, () => { V.shop = null; paint(true); }); else street(S, page, tip, (id) => { V.scroll.street = page.scrollTop; V.shop = id; ctx.audio?.play('click'); paint(true); }); }
    else if (V.tab === 'homes') homes(S, page, tip);
    else mark(S, page, tip);
    page.scrollTop = force ? (V.scroll[key] ?? 0) : keep;
  }
  function tape(d, S) {
    const items = S.wire.slice(0, 18); const sig = items.map((w) => w.text).join('|') + ctx.time.paused; if (sig === V.tapeSig) return; V.tapeSig = sig;
    const run = d.body.querySelector('[data-tape]'); if (!run) return;
    const html = (items.length ? items : [{ t: '', text: villageText('Merrowby wakes up. Shutters, kettles, the first van of the day.'), tone: 'neutral' }]).map((w) => `<span class="${w.tone}"><small>${esc(w.t || '')}</small><b>●</b>${esc(w.text)}</span>`).join('');
    run.innerHTML = html + html; run.style.setProperty('--dur', `${Math.max(40, items.length * 7)}s`);
  }
  reg('ledger', {
    title: 'The Merrowby Ledger', wide: true, live: true,
    init(d) { shell(d); },
    render() { if (V.next) { Object.assign(V, V.next); V.next = null; } paint(true); },
    tick(dt) { V.t -= dt; if (V.t <= 0) { V.t = 1; paint(false); } },
    onClose() { tip.hide(); V.scroll[V.tab + (V.shop || '')] = V.page?.scrollTop || 0; },
  });
  // open on a page: ui.openLedger({ tab: 'street', shop: 'bakery' })
  ui.openLedger = (o = {}) => { V.next = { tab: o.tab || (o.shop ? 'street' : V.tab), shop: o.shop || null }; if (ui.openPanelName === 'ledger') { panels.ledger.render(); return; } ui.openPanel('ledger'); };
  ctx.debug.ledger = { V, paint, snap };
}
