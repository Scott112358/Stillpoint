// "Read the moment" card + the frozen-mind deep read. npc/mind.js calls ctx.ui.showThought({npc, name, text, deep()}):
// the first call shows the quick thought; calling again for the same person (E again, or the button) opens the
// deeper view (thought, on their mind, today, wants, what they think of you). Installed by the diary installer
// because ui/index.js is not ours; it never overwrites a ui.showThought someone else provides.
import { THOUGHT_CSS } from './thought-css.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function installThoughtUI(ctx) {
  if (typeof document === 'undefined' || !ctx.ui || ctx.ui.showThought) return null;
  if (!document.getElementById('sp-thought-css')) { const st = document.createElement('style'); st.id = 'sp-thought-css'; st.textContent = THOUGHT_CSS; document.head.appendChild(st); }
  const root = document.getElementById('ui-root') || document.body;
  const quick = document.createElement('div'); quick.className = 'th-quick'; quick.setAttribute('role', 'status');
  const deepEl = document.createElement('div'); deepEl.className = 'th-deep'; deepEl.setAttribute('role', 'dialog'); deepEl.setAttribute('aria-label', 'A frozen mind');
  root.appendChild(quick); root.appendChild(deepEl);
  const V = { p: null, hide: 0, deep: false };

  const list = (items, f, none) => (items?.length ? `<ul>${items.map(f).join('')}</ul>` : `<div class="th-none">${none}</div>`);
  function paintDeep() {
    const d = V.p?.deep?.(); if (!d) return false;
    deepEl.innerHTML = `<div class="th-card"><div class="th-head"><h2>${esc(d.name)}</h2><span>${esc([d.job, d.age && `${d.age}`, d.mood].filter(Boolean).join(' · '))}</span>${ctx.time.paused ? '<span class="held">This instant, held</span>' : ''}</div>
      <div class="th-quote">${esc(d.thought || V.p.text)}</div>
      <div class="th-grid">
        <section class="th-sec"><h3>On their mind</h3>${list(d.mind, (m) => `<li>${esc(m.text)}${m.mark ? `<span class="mk ${m.cls || ''}">(${esc(m.mark)})</span>` : ''}</li>`, 'Nothing is weighing on them just now.')}</section>
        <section class="th-sec"><h3>Today</h3>${list(d.today, (t) => `<li class="${t.now ? 'now' : ''}"><span class="tm">${esc(t.time)}</span>${esc(t.text)}</li>`, 'No plans on record.')}</section>
        <section class="th-sec"><h3>Wants</h3>${list(d.wants, (w) => `<li><b>${esc(w.label)}</b>${esc(w.text)}${w.progress != null ? `<div class="th-bar"><i style="width:${Math.round(w.progress * 100)}%"></i>${w.claimedProgress != null ? `<u style="left:${Math.round(w.claimedProgress * 100)}%"></u>` : ''}</div><div class="th-pc">Really ${Math.round(w.progress * 100)}%</div>` : ''}${w.tells ? `<span class="mk drift">Tells everyone: “${esc(w.tells)}”</span>` : ''}</li>`, 'Nothing they would say aloud.')}</section>
        <section class="th-sec th-you"><h3>Thinks of you</h3><div class="w">${esc(d.you.word)}</div>${d.you.memory ? `<ul><li>${esc(d.you.memory)}</li></ul>` : '<div class="th-none">No memory of you worth keeping.</div>'}${d.you.met ? `<div class="th-none" style="margin-top:6px">You have spoken ${d.you.met} time${d.you.met > 1 ? 's' : ''}.</div>` : ''}</section>
      </div><div class="th-foot">E or Esc to let go</div></div>`;
    return true;
  }
  function openDeep() {
    if (V.deep || !paintDeep()) return;
    V.deep = true; V.t0 = performance.now(); clearTimeout(V.hide); quick.classList.remove('on'); deepEl.classList.add('on'); ctx.ui.pushModal?.('thought', false); ctx.audio?.play('open');
  }
  function closeDeep() {
    if (!V.deep) return; V.deep = false; deepEl.classList.remove('on'); ctx.ui.popModal?.('thought'); ctx.audio?.play('close'); V.p = null;
  }
  deepEl.addEventListener('pointerdown', (e) => { if (e.target === deepEl) closeDeep(); });
  window.addEventListener('keydown', (e) => {
    if (!V.deep) return;
    if (e.code === 'KeyE' && (e.repeat || performance.now() - V.t0 < 350)) return; // the same key press that opened it
    if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); closeDeep(); }
  }, true);
  ctx.bus.on('time:play', () => { closeDeep(); quick.classList.remove('on'); });

  ctx.ui.showThought = (p) => {
    if (!p) return;
    if (V.deep) { if (V.p?.npc === p.npc) closeDeep(); return; }
    if (V.p?.npc === p.npc && quick.classList.contains('on') && p.deep) { V.p = p; openDeep(); return; } // E again: look deeper
    V.p = p;
    quick.innerHTML = `<small>${esc(p.name || 'Someone')}, this instant</small><q>${esc(p.text)}</q>${p.deep ? '<button type="button">E · Look deeper</button>' : ''}`;
    quick.querySelector('button')?.addEventListener('click', () => openDeep());
    quick.classList.add('on'); clearTimeout(V.hide); V.hide = setTimeout(() => quick.classList.remove('on'), 14000);
  };
  ctx.ui.thoughtApi = { open: openDeep, close: closeDeep, V };
  return ctx.ui.thoughtApi;
}
