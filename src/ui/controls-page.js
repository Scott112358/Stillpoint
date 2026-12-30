import { villageText } from '../core/village-name.js';
// Controls page (Esc > Settings > Controls): every action and its key. Click a row's key, press the new key.
// Conflicts are warned about (swap or cancel); fixed keys are shown but cannot be changed; Reset restores the defaults.
import { ACTIONS, codeName } from './keybinds.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function registerControls(ctx, ui, reg, panels) {
  const K = ctx.keys; let waiting = null, off = null, warn = null; // waiting: action id; warn: { id, code, other }
  const name = (id) => ACTIONS.find((a) => a.id === id)?.label || id;
  function stop() { waiting = null; ui.keyCapture = false; if (off) { window.removeEventListener('keydown', off, true); off = null; } }
  function begin(id) {
    stop(); waiting = id; warn = null; ui.keyCapture = true;
    off = (e) => {
      if (e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === 'Escape') { stop(); panels.controls.render(); return; }
      const code = e.code;
      if (!K.canTake(code)) { warn = { id, text: `${codeName(code)} can't be used for this. It is kept for something else (menus, interaction, typing).` }; stop(); panels.controls.render(); return; }
      const other = K.holder(code, id);
      if (other) { stop(); warn = { id, code, other }; panels.controls.render(); return; }
      K.set(id, code); stop(); panels.controls.render();
    };
    window.addEventListener('keydown', off, true); panels.controls.render();
  }
  reg('controls', {
    title: 'Controls', narrow: true, hard: true,
    render() {
      const d = panels.controls; d.body.className = 'sp-pb sp-keys';
      let html = '<div class="sp-hint" style="margin:0 0 6px">Click a key, then press the one you want. Esc cancels.</div>', g = '';
      for (const a of ACTIONS) {
        if (a.group !== g) { g = a.group; html += `<h4>${esc(g)}</h4>`; }
        const alt = (a.alt || []).map(codeName).join(' ');
        html += `<div class="kb-row"><span>${esc(villageText(a.label))}${alt ? ` <small>also ${esc(alt)}</small>` : ''}</span>` + (a.fixed
          ? `<span class="kb-key fixed" title="This key is fixed">${esc(K.label(a.id))}</span>`
          : `<button class="kb-key${waiting === a.id ? ' wait' : ''}${K.isCustom(a.id) ? ' custom' : ''}" data-id="${a.id}">${waiting === a.id ? 'Press a key…' : esc(K.label(a.id))}</button>`) + '</div>';
      }
      if (warn) {
        html = html.replace('</div><h4>', `</div><div class="kb-warn" data-warn>${warn.other
          ? `<span><b>${esc(codeName(warn.code))}</b> is already ${esc(villageText(name(warn.other)))}.</span>${ACTIONS.find((a) => a.id === warn.other)?.fixed ? '' : `<button class="sp-btn gold" data-swap>Swap them</button>`}<button class="sp-btn" data-cancel>Cancel</button>`
          : `<span>${esc(warn.text)}</span><button class="sp-btn" data-cancel>OK</button>`}</div><h4>`);
      }
      html += '<div style="margin-top:16px;display:flex;gap:9px"><button class="sp-btn" data-reset>Reset to defaults</button></div>';
      d.body.innerHTML = html;
      d.body.querySelectorAll('button.kb-key').forEach((b) => b.addEventListener('click', () => { ctx.audio?.play('click'); begin(b.dataset.id); }));
      d.body.querySelector('[data-reset]').addEventListener('click', () => { ctx.audio?.play('click'); stop(); warn = null; K.reset(); d.render(); });
      d.body.querySelector('[data-cancel]')?.addEventListener('click', () => { warn = null; d.render(); });
      d.body.querySelector('[data-swap]')?.addEventListener('click', () => { K.swap(warn.id, warn.code); warn = null; d.render(); });
    },
    onClose() { stop(); warn = null; },
  });
}
