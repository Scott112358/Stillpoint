// ui.pickOnMap({title, subtitle, points:[{id,label,x,z,icon?}], current}) -> Promise<id|null>.
// A modal map that highlights the given points (e.g. bus stops), with hover labels, click to choose, Esc to cancel.
import { createMapView } from './map.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createPickMap(ctx, ui, root) {
  ui.pickOpen = false; let S = null;
  function finish(v) {
    if (!S) return; const s = S; S = null;
    window.removeEventListener('keydown', s.onKey, true); s.view.dispose();
    s.el.classList.remove('on'); ctx.time.holdBy('pickmap', false); ui.popModal('pickmap'); ui.pickOpen = false; ctx.audio?.play(v ? 'chime' : 'close');
    setTimeout(() => s.el.remove(), 350); s.resolve(v ?? null);
  }
  ui.closePick = () => finish(null);
  ui.pickOnMap = ({ title = 'Choose a place', subtitle = '', points = [], current = null } = {}) => {
    if (S) finish(null);
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'mp-scrim';
      el.innerHTML = `<div class="mp-box sp-glass"><div class="sp-ph"><h2>${esc(title)}</h2><span class="sp"></span><button class="x" title="Cancel (Esc)">×</button></div>${subtitle ? `<p class="mp-sub">${esc(subtitle)}</p>` : ''}<div class="mp-body"></div><div class="mp-foot" style="padding:0 24px 16px"><span>Hover a stop to see its name · click to choose</span><span class="sp"></span><button class="sp-btn" data-c>Cancel</button></div></div>`;
      root.appendChild(el);
      const view = createMapView(ctx, ui, { mode: 'pick', points, current, onPick: (id) => finish(id) });
      view.mount(el.querySelector('.mp-body'));
      S = { el, view, resolve };
      S.onKey = (e) => { if (e.code === 'Escape') { finish(null); e.preventDefault(); e.stopPropagation(); } else if (!(e.target?.tagName === 'INPUT')) e.stopPropagation(); };
      window.addEventListener('keydown', S.onKey, true);
      el.querySelector('.x').addEventListener('click', () => finish(null)); el.querySelector('[data-c]').addEventListener('click', () => finish(null));
      el.addEventListener('pointerdown', (e) => { if (e.target === el) finish(null); });
      ctx.time.holdBy('pickmap', true); ui.pushModal('pickmap', true); ui.pickOpen = true; ctx.audio?.play('open');
      void el.offsetWidth; el.classList.add('on'); view.open();
      ctx.debug.pickView = view;
    });
  };
  ui.pickTick = (dt) => { if (S) S.view.tick(dt); };
}
