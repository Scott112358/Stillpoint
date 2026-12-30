// HUD: AGE / LIVED / drift, clock + weather, needs rings, money, pause button, quest tracker, pause frame.
import { drawFrost } from './frost.js';
import { CSS_HUD } from './css-hud.js';
import { createPlanChips } from './planchips.js';
import { createWaitUntil } from './waituntil.js';
import { createTimeStop } from './timestop.js';
import { needs, needLevel } from './needs.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const pad = (n, l = 2) => String(Math.floor(n)).padStart(l, '0');
const YEAR = 86400 * 365, DAY = 86400;

const W = (inner) => `<svg viewBox="0 0 24 24">${inner}</svg>`;
const ICONS = {
  sun: W('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>'),
  moon: W('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M17 4v2M16 5h2" />'),
  cloud: W('<path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 .5 9z"/>'),
  rain: W('<path d="M7 15a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 6a4.5 4.5 0 0 1 .5 9z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>'),
  fog: W('<path d="M4 9h13M3 13h18M6 17h13"/>'),
  storm: W('<path d="M7 14a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 5a4.5 4.5 0 0 1 .5 9z"/><path d="M12.5 13l-2.5 4h3l-2 4"/>'),
};
const IDLE_S = 8; // the top clocks rest after this many real seconds without a change
const C = 2 * Math.PI * 13;

export function createHud(ctx, ui, root) {
  const hud = el('div', 'sp-layer sp-hud off');
  hud.innerHTML = `
    <div class="sp-topscrim"></div>
    <div class="sp-clocks">
      <div class="sp-age"><span>AGE</span><b data-f="age">24</b></div>
      <div class="sp-lived"><span class="lab">LIVED</span><span class="num" data-f="lived">24.000</span><span class="yrs">YEARS</span></div>
      <div class="sp-lived-detail" data-f="detail"></div>
      <div class="sp-drift"><span>DRIFT</span><div class="trk"><div class="fill" data-f="dfill"></div><div class="dot" data-f="ddot"></div></div><span class="val" data-f="dval">0m</span></div>
    </div>
    <div class="sp-tl">
      <div class="sp-clockcard"><span data-f="wx"></span><div><div class="t" data-f="clock">07:38</div><div class="d" data-f="day">MON</div><div class="wt">WAIT A WHILE…</div></div></div>
      <div class="sp-quest none" data-f="quest"><div class="k">NOW</div><div class="q" data-f="qt"></div><div class="s" data-f="qs"></div></div>
    </div>
    <div class="sp-tr">
      <div class="sp-trrow"><div class="sp-money"><i>£</i><span data-f="money">0.00</span></div>
        <div class="sp-pausebtn" data-f="pbtn"><span data-f="pico"></span></div></div>
      <button data-f="life" class="sp-village" type="button">
        <span data-f="lifeTitle">Village life</span>
        <span class="sp-rings" data-f="rings"></span>
      </button>
    </div>
    <div class="sp-hints" data-f="hints"></div>`;
  root.appendChild(hud);
  const F = {}; hud.querySelectorAll('[data-f]').forEach((n) => { F[n.dataset.f] = n; });

  // rings
  const rings = needs.map(need => {
    const r = el('span', 'sp-ring', `
      <svg class="r" viewBox="0 0 36 36"><circle class="bg" cx="18" cy="18" r="13"/><circle class="fg" cx="18" cy="18" r="13" stroke-dasharray="${C}"/></svg>
      <svg class="g" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${need.path}"/></svg>
      <span class="label" aria-hidden="true">${need.short || need.name}</span>
      <span class="lo">${need.low}</span>
      <span class="tip">${need.name}<b></b></span>`);
    r.style.setProperty('--c', need.colour);
    F.rings.appendChild(r);
    return { need, r, fg: r.querySelector('.fg'), val: r.querySelector('.tip b') };
  });
  if (!document.getElementById('sp-hud-css')) { const s = document.createElement('style'); s.id = 'sp-hud-css'; s.textContent = CSS_HUD; document.head.appendChild(s); }
  // HUD round: plan chips (under the quest tracker), "wait until…", who holds the clock
  const chips = createPlanChips(ctx, ui, hud.querySelector('.sp-tl'));
  const waits = createWaitUntil(ctx, ui, root);
  const stops = createTimeStop(ctx, ui, root);
  const card = hud.querySelector('.sp-clockcard'); card.title = 'Wait a while (let time pass)';
  card.addEventListener('click', (e) => { e.stopPropagation(); ctx.audio?.play('click'); ui.openWait?.(); });
  if (ui.storyQuests) {
    F.quest.title = 'See your quests and choose which to follow'; F.quest.addEventListener('click', (e) => { e.stopPropagation(); ui.openQuests?.(); });
  } else F.quest.style.pointerEvents = 'none';
  const clocksEl = hud.querySelector('.sp-clocks');
  let clockSig = '', clockT = 0, clockIdle = false;
  ctx.bus.on('game:start', () => { clockSig = ''; }); // show them fully for the first few seconds of play
  F.life.addEventListener('click',()=>{if(ui.gameStarted && !ui.modalOpen)ui.openPanel('village');});
  F.pbtn.addEventListener('click', () => { if (!ctx.ui.hardModal) (ctx.player?.togglePause ? ctx.player.togglePause() : ctx.time.toggle('player')); });
  const PAUSE_ICO = '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>';
  const PLAY_ICO = '<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z"/></svg>';

  // pause frame
  const pf = el('div', 'sp-layer sp-pause', `<div class="sp-pf-vig"></div><canvas></canvas><div class="sp-pf-line"></div><div class="sp-pf-cap" data-f="cap"></div><div class="sp-pf-word">STILL</div>`);
  root.insertBefore(pf, hud);
  const capEl = pf.querySelector('[data-f=cap]'), frostCv = pf.querySelector('canvas');
  const paintFrost = () => drawFrost(frostCv, Math.min(window.innerWidth, 1600), Math.min(window.innerHeight, 900), { seed: 5, scale: 1, count: 1 });
  paintFrost(); ctx.onResize.push(() => paintFrost());

  const drift = { level: 0 };
  Object.defineProperty(ui, 'driftLevel', { get: () => drift.level });
  let acc = 0, lastQuest = '', lastWx = '', lastPaused = null, lastHints = null;

  function setText(n, t) { if (n._t !== t) { n._t = t; n.textContent = t; } }
  // perf: DOM writes only on change (each write costs a style recalc/layout on the target hardware)
  function setHtml(n, h) { if (n._h !== h) { n._h = h; n.innerHTML = h; } }
  function setStyle(n, k, v) { const c = n._s || (n._s = {}); if (c[k] !== v) { c[k] = v; n.style[k] = v; } }
  let lastDrift = null;
  let minute,day,dialogue,modal;
  // key hints follow rebinding (ctx.keys is made after the HUD, so the first paint waits for the first frame)
  let keysStale = true; ctx.bus.on('keys:changed', () => { keysStale = true; });
  const keyLabel = (id, def) => ctx.keys?.label(id) ?? def;
  function paintKeys() {
    F.hints.innerHTML = `<span><b>${keyLabel('pause', 'Q')}</b>Pause</span><span><b>E</b><b>F</b><b>G</b>Act</span><span><b>${keyLabel('journal', 'J')}</b>Journal</span><button type="button" class="sp-phone-hint"><b></b>Phone</button><span><b>${keyLabel('map', 'M')}</b>Map</span><span><b>${keyLabel('bottle', 'V')}</b>Jar</span><span><b>${keyLabel('bag', 'I')}</b>Bag</span><span><b>Esc</b>Menu</span>`;
    const phone = F.hints.querySelector('.sp-phone-hint');
    const key = keyLabel('phone', 'P');
    phone.querySelector('b').textContent = key;
    phone.title = 'Open phone (' + key + ')';
    phone.setAttribute('aria-label', phone.title);
    phone.hidden = !ctx.phones?.openPhone;
    phone.addEventListener('keydown', e => { if (e.code === 'Space') e.stopPropagation(); });
    phone.addEventListener('click', () => {
      if (!ui.gameStarted || ui.modalOpen || ui.dialogueOpen || ui.keyCapture || ctx.time.paused || hud.classList.contains('off')) return;
      ctx.phones?.openPhone?.();
    });
    F.lifeTitle.textContent='Village life · '+keyLabel('village','U');
    F.pbtn.title = `Pause / play time (${keyLabel('pause', 'Q')})`;
  }

  function update(dt) {
    const t = ctx.time;
    if (keysStale && ctx.keys) { keysStale = false; paintKeys(); }
    if (t.paused !== lastPaused) { lastPaused = t.paused; document.body.classList.toggle('sp-paused', t.paused); F.pico.innerHTML = t.paused ? PLAY_ICO : PAUSE_ICO; acc = 1; }
    const h = ctx.settings.get('hints') && !t.travelRun && !ctx.player?.resting; if (h !== lastHints) { lastHints = h; F.hints.style.display = h ? '' : 'none'; }
    if(dialogue!==!!ui.dialogueOpen){dialogue=!!ui.dialogueOpen;document.body.classList.toggle('sp-in-dialogue',dialogue)}
    if(modal!==!!ui.modalOpen){modal=!!ui.modalOpen;document.body.classList.toggle('sp-modal',modal)}
    chips.update(dt); waits.update(dt); stops.update(dt);
    const nowMinute=Math.floor(t.minuteOfDay);
    if(minute!==nowMinute){minute=nowMinute;setText(F.clock,t.clockString())}
    if(day!==t.day){day=t.day;setText(F.day,`${t.weekday.toUpperCase()}  ·  DAY ${day}`)}
    acc += dt; if (acc < 0.09) return; acc = 0;
    const lived = t.livedSeconds;
    setText(F.age, String(Math.floor(t.ageYears)));
    // Keep the fractional display in the year actually lived. Drift may
    // still legitimately put lived years ahead of the player's calendar age.
    const livedYears=t.livedYears,digits=t.paused?5:3;
    const reading=Math.min(livedYears,Math.floor(livedYears)+1-10**-digits).toFixed(digits);
    setText(F.lived,reading);
    if (t.paused) {
      const y = Math.floor(lived / YEAR), d = Math.floor((lived % YEAR) / DAY), hh = Math.floor((lived % DAY) / 3600), mm = Math.floor((lived % 3600) / 60);
      setHtml(F.detail, `<span><b>${y}</b> Y</span> · <span><b>${pad(d, 3)}</b> D</span> · <span><b>${pad(hh)}</b> H</span> · <span><b>${pad(mm)}</b> M</span>`);
      const s = Math.floor(t.currentPauseReal);
      const compact=innerHeight<=520;
      const resume=root.querySelector('.sp-touch.on')?'TAP PLAY':keyLabel('pause','Q').toUpperCase()+' RESUMES';
      const next = ctx.story?.rescueHint || (compact?'':"YOU CAN WALK AMONG THE FROZEN  ·  ") + resume;
      setText(capEl, (compact?'STILL  ':'TIME IS STOPPED  ·  ') + pad(s / 60) + ':' + pad(s % 60) + '  ·  ' + next);
    }
    // the top clocks rest (fade right down) when nothing on them has changed for a while; back on change or hover
    const cs = `${Math.floor(t.ageYears)}|${reading}|${Math.floor(t.driftSeconds / 60)}`;
    const nowR = performance.now() / 1000; if (cs !== clockSig) { clockSig = cs; clockT = nowR; }
    const idle = !t.paused && nowR - clockT > IDLE_S; if (idle !== clockIdle) { clockIdle = idle; clocksEl.classList.toggle('idle', idle); }
    // drift
    const dd = t.driftSeconds / DAY; drift.level = 1 - Math.exp(-Math.sqrt(dd) / 2.5);
    const dpc = `${(drift.level * 100).toFixed(1)}%`; setStyle(F.dfill, 'width', dpc); setStyle(F.ddot, 'left', dpc);
    setText(F.dval, t.driftSeconds < 60 ? '0m' : t.constructor.formatDuration(t.driftSeconds));
    const dl = drift.level.toFixed(3); if (dl !== lastDrift) { lastDrift = dl; document.documentElement.style.setProperty('--drift', dl); }
    // clock

    const w = ctx.world?.weather || 'clear';
    const wx = w === 'rain' ? 'rain' : w === 'storm' ? 'storm' : w === 'fog' ? 'fog' : (t.hour >= 20 || t.hour < 5.5) ? 'moon' : w === 'cloudy' || w === 'overcast' ? 'cloud' : 'sun';
    if (wx !== lastWx) { lastWx = wx; F.wx.innerHTML = ICONS[wx]; }
    // needs
    const st = ctx.player?.stats;
    if (st) {
      setText(F.money, st.money.toFixed(2));
      const status = ctx.wellbeing?.status?.(ctx.player);
      for (const ring of rings) {
        const v = needLevel(ring.need, st, status);
        if (v === ring.last) continue;
        ring.last = v;
        ring.r.hidden = v == null;
        if (v == null) continue;
        setStyle(ring.fg, 'strokeDashoffset', (C * (1 - v / 100)).toFixed(1));
        setText(ring.val, Math.round(v) + '%');
        ring.r.classList.toggle('low', v < 20);
      }
    }
    // quest tracker
    const q = ui.activeQuest();
    const active=q ? (ui.quests?.() || []).filter(x=>x.state==='active') : [];
    const qn=active.length, which=active.findIndex(x=>x.id===q?.quest?.id)+1;
    const qNew=q ? ui.questUnseen?.() || 0 : 0;
    const sig = q ? which + '|' + q.title + '|' + (q.step || '') + '|' + qn + '|' + qNew : '';
    if (sig !== lastQuest) { lastQuest = sig; F.quest.classList.toggle('none', !q); if (q) { F.qt.textContent = q.title; F.qs.textContent = q.step || ''; F.qs.style.display = q.step ? '' : 'none'; F.quest.querySelector('.k').textContent = `NOW${qn > 1 && which ? ` · ${which} OF ${qn} QUESTS` : ''}${qNew ? ` · ${qNew} NEW` : ''}`; } }
  }
  ui.setHudVisible = (v) => hud.classList.toggle('off', !v);
  return { update, hud };
}
