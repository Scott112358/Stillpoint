// "Save & load" panel: the autosave plus three manual slots, each with its in-game day and time, where you were and the
// real date. Save (asks before overwriting), Load, Delete (asks first; the server moves the file to saves/deleted/).
import { villageDraft } from '../core/village-name.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400, WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function slotLine(s) {
  let m = s.meta;
  if (!m && s.worldSeconds != null) { const day = Math.floor(s.worldSeconds / DAY) + 1, mins = Math.floor((s.worldSeconds % DAY) / 60); m = { day, weekday: WD[(day - 1) % 7], clock: `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, place: '' }; }
  const game = m ? `Day ${m.day} · ${m.weekday} ${m.clock}${m.place ? ' · ' + m.place : ''}` : 'An older save';
  let real = ''; if (s.savedAt) { const d = new Date(s.savedAt); if (!isNaN(d)) real = `Saved ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; }
  return { game: villageDraft(m?.villageName).name + ' · ' + game, real };
}

export function registerSaves(ctx, ui, reg, panels) {
  let confirm = null, msg = null; // confirm: 'del:2' | 'over:2'
  const render = async () => {
    const d = panels.saves; d.body.className = 'sp-pb sp-saves';
    const slots = await ui.listSlots(); if (ui.openPanelName !== 'saves') return;
    const inGame = !!ui.gameStarted;
    d.body.innerHTML = `<div class="sv-msg${msg?.bad ? ' bad' : ''}">${esc(msg?.text || '')}</div>` + slots.map((s) => {
      const auto = s.slot === 'auto', L = s.exists ? slotLine(s) : null;
      const title = auto ? 'Autosave' : `Slot ${s.slot}`;
      let btns = '';
      if (confirm === `del:${s.slot}`) btns = `<span style="font-size:12px">Delete this save?</span><button class="sp-btn warn" data-do="delete" data-s="${s.slot}">Delete</button><button class="sp-btn" data-do="no">Keep</button>`;
      else if (confirm === `over:${s.slot}`) btns = `<span style="font-size:12px">Replace it?</span><button class="sp-btn gold" data-do="save" data-s="${s.slot}">Replace</button><button class="sp-btn" data-do="no">Cancel</button>`;
      else {
        if (!auto && inGame) btns += `<button class="sp-btn gold" data-do="${s.exists ? 'over' : 'save'}" data-s="${s.slot}">Save</button>`;
        if (s.exists) btns += `<button class="sp-btn" data-do="load" data-s="${s.slot}">Load</button>`;
        if (!auto && s.exists) btns += `<button class="sp-btn warn" data-do="del" data-s="${s.slot}">Delete</button>`;
      }
      return `<div class="sv-row${s.exists ? '' : ' empty'}"><div class="nm"><b>${title}${auto ? '<em>AUTOMATIC</em>' : ''}</b><small>${s.exists ? `${esc(L.game)}<br>${esc(L.real)}` : 'Empty'}</small></div>${btns}</div>`;
    }).join('') + `<div class="sp-hint">${inGame ? 'The game saves itself every couple of minutes, when you sleep and when you quit to the title. Manual slots only change when you save to them.' : 'Pick a save to load.'}</div>`;
    d.body.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => act(b.dataset.do, b.dataset.s)));
  };
  let acting = false; // a second click during a save or load does nothing
  async function act(what, slot) {
    if (acting) return;
    ctx.audio?.play('click');
    if (what === 'no') { confirm = null; return render(); }
    if (what === 'over' || what === 'del') { confirm = `${what === 'del' ? 'del' : 'over'}:${slot}`; msg = null; return render(); }
    confirm = null; acting = true;
    try { if (await run(what, slot)) return; } finally { acting = false; }
    render();
  }
  // true when the panel is gone and there is nothing to repaint
  async function run(what, slot) {
    if (what === 'save') { const ok = await ui.save(slot); msg = { text: ok ? `Saved to slot ${slot}.` : 'Could not save.', bad: !ok }; }
    else if (what === 'delete') { const ok = await ui.deleteSlot(slot); msg = { text: ok ? `Slot ${slot} deleted.` : 'Could not delete that.', bad: !ok }; }
    else if (what === 'load' && ui.titleOpen && ui.gameStarted) { ui.bootInto('continue', slot); return true; } // came back to the title mid-game: reload for a clean world
    else if (what === 'load') {
      const ok = await ui.loadGame(slot);
      if (!ok) msg = { text: 'Could not load that save.', bad: true };
      else {
        msg = null; const wasTitle = ui.titleOpen;
        ui.closePanel(); if (ui.openPanelName) ui.closePanel(); // opened from the Esc menu, closing goes back to it: a load resumes the game instead
        if (wasTitle) ui.startGame({ continued: true });
        return true;
      }
    }
    return false;
  }
  reg('saves', { title: 'Save & load', narrow: true, hard: true, render, onOpen() { confirm = null; msg = null; }, onClose() { confirm = null; } });
}
