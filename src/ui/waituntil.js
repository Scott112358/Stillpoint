// Wait until a target on the world clock. Speed up the actual village
// so a worker, meeting or bus is still making the same journey.
// Stop early for an event such as a fire or emergency
// near you, someone talking to you, a plan's person coming into view or arriving, a plan text, a menu, time stopped.
// ui.openWait(opts) is the small dialog (ten minutes before a plan, +30 min, +1 h, +2 h, a custom HH:MM).
import { beginRun, endRun } from '../core/travel-clock.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DAY = 86400, MAXSPAN = DAY;
const clk = (ws) => { const m = Math.floor((ws % DAY) / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const short = (n) => String(n || '').replace(/^(in|outside|on|at|near) (the )?/i, (m, a, b) => (b ? 'the ' : ''));

export function createWaitUntil(ctx, ui, root) {
  const T = ctx.time;
  ui.waitBaseScale = 0; // read by phones/plans.js (walk times at the normal rate while the clock races)
  const ov = document.createElement('div'); ov.className = 'sp-wait';
  ov.innerHTML = '<div class="bx"><div class="k">Time passes…</div><div class="clk" data-f="c">00:00</div><div class="to" data-f="to"></div><div class="bar"><i data-f="b"></i></div><button data-f="stop">STOP · ESC</button></div>';
  root.appendChild(ov);
  const O = {}; ov.querySelectorAll('[data-f]').forEach((n) => { O[n.dataset.f] = n; });
  let W = null, last = { reason: null, result: null };

  // why waiting isn't possible right now (null = fine)
  function blocked() {
    const p = ctx.player;
    if (!ui.gameStarted || ui.titleOpen || ui.creatorOpen) return 'Not yet.';
    if (T.paused) return `Time is stopped. Waiting only works while the world moves: press ${ctx.keys?.label('pause') ?? 'Q'} to let it run, then wait.`;
    if (W) return 'You are already waiting.';
    if (ui.dialogueOpen) return 'Not while you are talking to someone.';
    if (p?.driving) return 'Not while you are driving.';
    if (p?.riding) return 'Get out of the vehicle before waiting.';
    if (p?.resting || p?.state === 'down') return 'You are resting already.';
    if (p && p.cameraMode && p.cameraMode !== 'follow') return 'Not now.';
    if (ctx.story?.prologueRunning) return 'Not now. Something is holding this moment.'; // not canPause: an ending can take the power away for good
    return null;
  }
  ui.waitBlocked = blocked;

  ui.waitUntil = (ws, opts = {}) => new Promise((resolve) => {
    const why = blocked(); const now = T.worldSeconds;
    const fail = (w) => { ui.toast?.(w, { kind: 'warn', secs: 3.2 }); ctx.audio?.play('deny'); resolve({ ok: false, why: w }); };
    if (why) return fail(why);
    if (T.hold && !opts._fromDialog) return fail('Close the menu first.');
    if (!(ws > now + 30)) return fail('That time is already here.');
    if (ws - now > MAXSPAN) return fail('You can wait up to a day at most.');
    const span = ws - now, hours = span / 3600, real = Math.max(2, Math.min(9, 1.6 + hours * 1.3));
    W = { from: now, target: ws, base: T.timeScale || 20, run:beginRun(ctx,'wait',ws,real), reason: opts.reason || '', resolve, near: new Set(), lastPct: -1, lastClk: '' };
    for (const r of ctx.phones?.plans?.recs || []) { const n = ctx.npcs?.get?.(r.npc), pp = ctx.player?.position; if (n && pp && Math.hypot(n.position.x - pp.x, n.position.z - pp.z) < 75) W.near.add(r.id); }
    ui.waitBaseScale = W.base; ctx.player?.lockControls?.('wait');
    O.to.textContent = `until ${clk(ws)}${W.reason ? ` · ${W.reason}` : ''}`; O.c.textContent = clk(now); O.b.style.transform = 'scaleX(0)';
    ov.classList.add('on'); ctx.audio?.play('chime');
    ctx.bus.emit('ui:wait', { state: 'start', target: ws, reason: W.reason });
  });

  function stop(result, msg) {
    if (!W) return; const w = W; W = null;
    endRun(ctx,w.run); ui.waitBaseScale = 0; ctx.player?.unlockControls?.('wait'); ov.classList.remove('on');
    last = { reason: w.reason, result, at: T.worldSeconds, target: w.target };
    if (msg) ui.toast?.(msg, { kind: result === 'reached' ? 'info' : 'warn', icon: '◷', secs: 3.4 });
    ctx.bus.emit('ui:wait', { state: 'end', result, at: T.worldSeconds, target: w.target });
    w.resolve({ ok: true, result, reached: result === 'reached', at: T.worldSeconds, clock: clk(T.worldSeconds), target: w.target });
  }
  ui.stopWait = (why = 'you') => stop(why, why === 'you' ? `You stop waiting. It's ${clk(T.worldSeconds)}.` : null);
  Object.defineProperty(ui, 'waiting', { get: () => !!W });
  ui.lastWait = () => last;
  O.stop.addEventListener('click', (e) => { e.stopPropagation(); ui.stopWait('you'); });
  window.addEventListener('keydown', (e) => {
    if (!W || e.target?.tagName === 'INPUT') return;
    if (e.code === 'Escape' || ['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'pause'].some((a) => ctx.keys?.match(a, e))) { e.preventDefault(); e.stopPropagation(); ui.stopWait('you'); }
  }, true);

  // things that need you
  const bus = ctx.bus;
  bus.on('phones:plan', (p) => {
    if (!W || !p) return; const r = ctx.phones?.plans?.recs?.find((x) => x.id === p.id), first = ctx.npcs?.get?.(p.npc)?.first || r?.name?.split(' ')[0] || 'They';
    if (p.state === 'waiting') stop('plan', `${first} is there now${r ? `, at ${short(r.place.name)}` : ''}.`);
    else if (p.state === 'met') stop('plan', `${first} is here.`);
    else if (p.state === 'done' && p.result !== 'replaced') stop('plan', p.result === 'cancelled' || p.result === 'npcFailed' ? `${first} can't make it.` : null);
  });
  bus.on('phones:text', (p) => { if (W && p?.to === 'player' && (p.meta?.kind === 'plan' || p.meta?.urgent)) stop('text', 'A text interrupts your wait.'); });
  bus.on('phones:emergency', (p) => {
    if (!W) return; const pp = ctx.player?.position, a = p?.at;
    if (p?.kind === 'fire' || (a && pp && Math.hypot(a.x - pp.x, a.z - pp.z) < 150)) stop('emergency', p?.kind === 'fire' ? 'Something is burning. You stop waiting.' : 'Something has happened nearby.');
  });
  bus.on('ui:dialogueOpen', () => { if (W) stop('talk', null); });
  bus.on('time:pause', () => { if (W) stop('paused', null); });

  function update(dt) {
    if (!W) return;
    const p = ctx.player, now = T.worldSeconds;
    if (T.paused) return stop('paused', null);
    if (ui.dialogueOpen) return stop('talk', null);
    if (T.hold || ui.hardModal) return stop('menu', null);
    if (p?.resting || p?.driving || p?.riding || (p?.cameraMode && p.cameraMode !== 'follow')) return stop('busy', null);
    // a plan's person coming into view
    const pp = p?.position;
    if (pp) for (const r of ctx.phones?.plans?.recs || []) {
      if (r.state !== 'travel') continue; const n = ctx.npcs?.get?.(r.npc); if (!n) continue;
      const d = Math.hypot(n.position.x - pp.x, n.position.z - pp.z);
      if (d < 70 && !W.near.has(r.id)) return stop('arriving', `${n.first} is nearly here.`);
      if (d > 80) W.near.delete(r.id);
    }
    const rem = W.target - now;
    if (rem <= 1e-6) { return stop('reached', `${clk(W.target)}.${W.reason ? ` ${W.reason[0].toUpperCase()}${W.reason.slice(1)}.` : ''}`); }

    const c = clk(now); if (c !== W.lastClk) { W.lastClk = c; O.c.textContent = c; }
    const pct = Math.round(((now - W.from) / (W.target - W.from)) * 200) / 200; if (pct !== W.lastPct) { W.lastPct = pct; O.b.style.transform = `scaleX(${pct})`; }
  }

  // ── the dialog ──
  const dlg = document.createElement('div'); dlg.className = 'sp-waitdlg'; root.appendChild(dlg);
  let D = null; // { opts, sel, ops }
  function options(o) {
    const now = T.worldSeconds, out = [];
    const view = ctx.phones?.plans?.view?.() || [];
    const pl = view.filter((v) => (v.state === 'agreed' || v.state === 'travel') && v.at - 600 > now + 120 && v.at - 600 - now < MAXSPAN);
    if (o.plan) pl.sort((a, b) => (a.id === o.plan ? -1 : b.id === o.plan ? 1 : a.at - b.at));
    for (const v of pl.slice(0, 3)) out.push({ ws: v.at - 600, label: clk(v.at - 600), hint: `10 min before ${v.first} · ${short(v.placeName)}${v.dayLabel !== 'today' ? ` (${v.dayLabel})` : ''}`, reason: `${v.first} at ${v.atClock}` });
    if (o.target > now + 30) out.unshift({ ws: o.target, label: clk(o.target), hint: o.reason || 'the time you chose', reason: o.reason || '' });
    out.push({ ws: now + 1800, label: '+30 min', hint: `until ${clk(now + 1800)}` }, { ws: now + 3600, label: '+1 hour', hint: `until ${clk(now + 3600)}` }, { ws: now + 7200, label: '+2 hours', hint: `until ${clk(now + 7200)}` });
    return out;
  }
  function paint() {
    const why = blocked(), now = T.worldSeconds, ops = D.ops;
    dlg.innerHTML = `<div class="card sp-glass"><div class="kick">WAIT A WHILE</div><h3>Let the town get on</h3><div class="now">NOW ${clk(now)} · ${esc(T.weekday?.toUpperCase?.() || '')}</div>`
      + (why ? `<div class="msg">${esc(why)}</div>` : '')
      + `<div class="opts">${ops.map((o, i) => `<button class="op${i === D.sel ? ' sel' : ''}" data-i="${i}"${why ? ' disabled' : ''}><kbd>${i + 1}</kbd><b>${esc(o.label)}</b><span>${esc(o.hint)}</span></button>`).join('')}</div>`
      + `<div class="cust"><label>UNTIL</label><input data-f="hm" placeholder="HH:MM" maxlength="5"${why ? ' disabled' : ''}><button class="sp-btn gold" data-f="go"${why ? ' disabled' : ''}>Wait</button></div>`
      + `<div class="foot"><span>Esc / move to stop waiting</span><button class="sp-btn" data-f="x">Cancel</button></div></div>`;
    const inp = dlg.querySelector('[data-f=hm]');
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter') custom(); if (e.code === 'Escape') closeDlg(); });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
  }
  function custom() {
    const v = dlg.querySelector('[data-f=hm]')?.value || '', m = v.trim().match(/^(\d{1,2})[:.h ]?(\d{2})?$/);
    if (!m || +m[1] > 23 || +(m[2] || 0) > 59) { ui.toast?.('Type a time like 14:30.', { kind: 'warn', secs: 2.4 }); return; }
    const now = T.worldSeconds; let ws = now - (now % DAY) + (+m[1]) * 3600 + (+(m[2] || 0)) * 60; if (ws <= now + 30) ws += DAY;
    choose({ ws, reason: '' });
  }
  function choose(o) { closeDlg(); ui.waitUntil(o.ws, { reason: o.reason || '', _fromDialog: true }); }
  function closeDlg() {
    if (!D) return; D = null; dlg.classList.remove('on'); ui.popModal?.('waitdlg'); T.holdBy('waitdlg', false); ctx.audio?.play('close');
    if (dlg.contains(document.activeElement)) document.activeElement.blur(); // it only fades: keys must not type into it, Enter must not press it
  }
  ui.openWait = (opts = {}) => {
    if (D) closeDlg(); if (W) { ui.toast?.('You are already waiting.', { kind: 'warn', secs: 2 }); return false; }
    if (ui.modalOpen || ui.inCutscene?.()) return false; // one modal at a time
    D = { opts, sel: 0, ops: options(opts) }; paint();
    T.holdBy('waitdlg', true); ui.pushModal?.('waitdlg', true); dlg.classList.add('on'); ctx.audio?.play('open'); return true;
  };
  ui.closeWait = closeDlg;
  Object.defineProperty(ui, 'waitDialogOpen', { get: () => !!D });
  dlg.addEventListener('click', (e) => {
    if (!D) return; if (e.target === dlg) return closeDlg();
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.f === 'x') return closeDlg(); if (b.dataset.f === 'go') return custom();
    const o = D.ops[+b.dataset.i]; if (o) choose(o);
  });
  window.addEventListener('keydown', (e) => {
    if (!D || e.target?.tagName === 'INPUT') return;
    const n = D.ops.length, ok = !blocked();
    if (e.code === 'Escape') { closeDlg(); e.preventDefault(); e.stopPropagation(); return; }
    if (/^Digit[1-9]$/.test(e.code) && ok) { const i = +e.code.slice(5) - 1; if (i < n) choose(D.ops[i]); }
    else if (ctx.keys?.match('moveDown', e) && ok) { D.sel = (D.sel + 1) % n; paint(); }
    else if (ctx.keys?.match('moveUp', e) && ok) { D.sel = (D.sel + n - 1) % n; paint(); }
    else if (e.code === 'Enter' && ok) choose(D.ops[D.sel]);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  return { update };
}
