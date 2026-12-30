// Who is holding the clock? Three different things, three different looks:
//   'power' — YOU stopped time (time.paused): the frosted pause frame in hud.js, "TIME IS STOPPED".
//   'held'  — a menu, the phone or a dialog holds the game (time.hold, no drift): a small neutral "Paused" chip.
//   'away'  — the window lost focus: the game holds itself and says "Paused · click to carry on".
// ui.pauseKind → 'power' | 'held' | 'away' | null. The away hold is skipped under automation (navigator.webdriver)
// unless ?autopause=1, and off with settings `autoPause: false`. Test hook: ctx.debug.hud.away(true|false).
const PAUSE_ICO = '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>';

export function createTimeStop(ctx, ui, root) {
  const T = ctx.time;
  const chip = document.createElement('div'); chip.className = 'sp-heldchip';
  chip.innerHTML = `${PAUSE_ICO}<span>PAUSED</span><small data-f="why"></small>`; root.appendChild(chip);
  const whyEl = chip.querySelector('[data-f=why]');
  const away = document.createElement('div'); away.className = 'sp-away';
  away.innerHTML = '<div class="bx"><div class="k">PAUSED</div><div class="h">Click to <em>carry on</em></div><div class="s">The town waits while you are away. This is not the stillness: no drift.</div></div>';
  root.appendChild(away);
  let A = null, chipOn = false, whyTxt = '';

  const allowed = () => ctx.settings?.get?.('autoPause') !== false && (!navigator.webdriver || ctx.qp?.('autopause', '0') === '1');
  function goAway(force) {
    if (A || !ui.gameStarted || ui.titleOpen || ui.creatorOpen) return false;
    if (!force && !allowed()) return false;
    if (ui.waiting) ui.stopWait?.('away');
    A = true; T.holdBy('away', true); away.classList.add('on'); ctx.bus.emit('ui:away', { on: true });
    return true;
  }
  function comeBack() {
    if (!A) return false; T.holdBy('away', false); A = null; away.classList.remove('on'); ctx.bus.emit('ui:away', { on: false }); return true;
  }
  window.addEventListener('blur', () => goAway(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) goAway(false); });
  const eat = (e) => { if (!A) return; e.preventDefault(); e.stopPropagation(); comeBack(); ctx.audio?.play('click'); };
  window.addEventListener('pointerdown', eat, true);
  window.addEventListener('keydown', eat, true);

  Object.defineProperty(ui, 'pauseKind', { get: () => (A ? 'away' : T.paused ? 'power' : T.hold ? 'held' : null) });
  ctx.debug.hud = Object.assign(ctx.debug.hud || {}, { away: (on = true) => (on ? goAway(true) : comeBack()) });

  let acc = 1;
  function update(dt) {
    acc += dt; if (acc < 0.15) return; acc = 0;
    // nothing may stay frozen after everything is closed: a holder whose modal is gone is let go (and reported)
    for (const o of T.holders) if (o !== 'away' && !ui.hasModal(o)) { console.warn(`[time] released a stuck hold: ${o}`); T.holdBy(o, false); }
    const on = !A && T.hold && !T.paused && !!ui.gameStarted && !ui.titleOpen && !ui.creatorOpen && !ui.hasModal('observer');
    if (on !== chipOn) { chipOn = on; chip.classList.toggle('on', on); }
    if (on) {
      const w = ui.waitDialogOpen ? 'choosing a time' : ui.dialogueOpen ? 'talking' : document.body.classList.contains('ph-open') ? 'on your phone' : 'menu open';
      if (w !== whyTxt) { whyTxt = w; whyEl.textContent = `· ${w}`; }
    }
  }
  return { update };
}
