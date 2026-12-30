import { playerNotes } from './journal-data.js';
import { journalPanel } from './journal.js';
import { villageText } from '../core/village-name.js';
import { graphicsSettings, bindGraphics } from './graphics-settings.js';
import { modelRows, bindModels } from './model-settings.js';
// Journal (J), Bag (I), Esc menu, Settings; plus the panel manager and quest/note stores.
import { keepsakePanel } from './keepsakes.js';
import { marketPanel,marketBag } from './market-hall.js';
import { VILLAGE_SIZES, DEFAULT_SIZE, villageSize } from '../npc/population.js';
import { createMap } from './map.js';
import { registerVillage } from './village.js';
import { registerLedger } from './ledger.js'; // The Merrowby Ledger (ECONOMY)
import { registerControls } from './controls-page.js'; // settings & onboarding round
import { registerSaves } from './saves-page.js';
import { registerTry } from './tryit.js';
import { TRY } from './tips-data.js';
import { AWAY_LIMITS, awayLimit } from './away-simulation.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NOT_TYPING = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file']);
const isTyping = (t) => !!t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !NOT_TYPING.has(t.type)));

export function createPanels(ctx, ui, root) {
  // ── quests & notes ──────────────────────────────────────────────────────
  let pushed = null; let notesDirty = true, questsDirty = true;
  ui.setQuests = (list) => { pushed = Array.isArray(list) ? list : []; questsDirty = true; };
  const getQuests = () => (pushed ?? ctx.story?.quests ?? []).filter((q) => q && q.state !== 'hidden');
  ui.quests = getQuests;
  const stepText = (s) => (typeof s === 'string' ? s : s?.text || s?.label || '');
  const stepDone = (s) => (typeof s === 'string' ? false : !!(s?.done || s?.state === 'done'));
  ui.activeQuest = () => {
    const q = ui.trackedQuest?.() ?? getQuests().find((x) => x.state === 'active'); if (!q) return null;
    const steps = q.steps || []; const cur = steps.find((s) => !stepDone(s));
    return { title: villageText(q.title), step: q.id==='nell_pub'&&ui.questStep ? ui.questStep(q) : cur ? villageText(stepText(cur)) : (q.desc || ''), quest: q };
  };
  const store = playerNotes(ctx, ui, () => { notesDirty = true; });
  ctx.bus.on('story:note', (p) => ui.addNote(p?.text || String(p), p?.kind || 'note'));
  ctx.bus.on('inventory:add', ({ item, qty }) => { if (ctx.ui && ctx.ready && item) { ui.toast(`${item.name}${qty > 1 ? ' ×' + qty : ''} added to your bag.`, { kind: 'good', icon: item.icon || '✓', secs: 2.6 }); ctx.audio?.play('pickup'); } });

  // ── manager ─────────────────────────────────────────────────────────────
  const scr = el('div', 'sp-scrim'); root.appendChild(scr);
  scr.style.zIndex = 8;
  const panels = {}; let openName = null; let openOpts = null;
  const reg = (name, def) => { panels[name] = def; };
  function build(name) {
    const d = panels[name];
    if (d.el) {
      if (name === 'map' || name === 'ledger') d.el.querySelector('h2').textContent = villageText(d.title);
      return d;
    }
    d.el = el('div', `sp-panel sp-glass${d.narrow ? ' narrow' : ''}${d.wide ? ' mapwide' : ''}`);
    d.el.innerHTML = `<div class="sp-ph"><h2>${esc(villageText(d.title))}</h2>${d.tabs ? `<div class="sp-tabs">${d.tabs.map((t, i) => `<button data-t="${t.id}" class="${i ? '' : 'on'}">${t.label}</button>`).join('')}</div>` : ''}<span class="sp"></span><button class="x" title="Close (Esc)">×</button></div><div class="sp-pb"></div>`;
    d.body = d.el.querySelector('.sp-pb');
    d.el.querySelector('.x').addEventListener('click', () => ui.closePanel());
    d.el.querySelectorAll('.sp-tabs button').forEach((b) => b.addEventListener('click', () => { d.tab = b.dataset.t; d.el.querySelectorAll('.sp-tabs button').forEach((x) => x.classList.toggle('on', x === b)); ctx.audio?.play('click'); d.render?.(); }));
    d.tab = d.tabs?.[0]?.id; d.init?.(d);
    return d;
  }
  ui.openPanel = (name, opts = {}) => {
    const d = panels[name]; if (!d) return;
    if (openName) closeNow(true);
    build(name); scr.innerHTML = ''; scr.appendChild(d.el);
    scr.inert = false; scr.removeAttribute('aria-hidden'); scr.classList.add('on');
    openName = name; openOpts = opts; ui.pushModal('panel:' + name, d.hard ?? false);
    if (!d.live) ctx.time.holdBy('panel:' + name, true); // menus freeze the world without counting as a pause (no drift); live panels (the Ledger) let it run
    d.render?.(); d.onOpen?.(); ctx.audio?.play('open'); ctx.bus.emit('ui:panel', { name });
  };
  function closeNow(silent) {
    if (!openName) return; const d = panels[openName], n = openName, o = openOpts;
    if (d.el.contains(document.activeElement)) document.activeElement.blur(); // Enter during play must not press a hidden button
    // The panel stays mounted during the fade. Don't let Tab, Enter or
    // a screen reader reach hidden options once play resumes.
    d.onClose?.(); scr.inert = true; scr.setAttribute('aria-hidden','true'); scr.classList.remove('on');
    ui.popModal('panel:' + n); openName = null; openOpts = null;
    ctx.time.holdBy('panel:' + n, false);
    if (!silent) ctx.audio?.play('close');
    // `back` is where Esc goes: a panel's name, or {name, opts} so that panel keeps its own way back
    if (!silent && o?.back) { if (typeof o.back === 'string') ui.openPanel(o.back); else ui.openPanel(o.back.name, o.back.opts); }
  }
  ui.closePanel = () => closeNow(false);
  // Everything shut and every hold let go, for a load or the title: nothing below may keep the world frozen, and no
  // panel goes back to another. Stepping away from the window isn't a modal, so it survives.
  ui.closeEverything = () => {
    closeNow(true); ui.closeDialogue?.(); ctx.phones?.ui?.close?.(); ctx.diary?.close?.(); ui.thoughtApi?.close?.();
    ui.closeWait?.(); ui.closeShop?.(); ui.closeWardrobe?.(); ui.closePick?.(); ui.closeBookReader?.();
    const away = ui.pauseKind === 'away'; ctx.time.clearHolds(); if (away) ctx.time.holdBy('away', true);
  };
  ctx.bus.on('game:loaded', () => ui.closeEverything());
  // a story scene, the prologue, an ending or a camera shot: click-to-open things (tracker, toasts, the clock) wait
  ui.inCutscene = () => { const s = ctx.story; return !!(s?.inScene || s?.prologueRunning || s?.pauseDenied?.() || ctx.player?.cameraMode === 'cinematic'); };
  const openDiary = () => { if (ctx.diary?.open) ctx.diary.open(); else ctx.ui?.openDiary?.(); };
  Object.defineProperty(ui, 'openPanelName', { get: () => openName });
  scr.addEventListener('pointerdown', (e) => { if (e.target === scr && openName !== 'map') ui.closePanel(); });

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    // keys belong to what you're typing in; a slider or checkbox leaves them free; a select only eats letters
    const t = e.target; if (isTyping(t) || (t?.tagName === 'SELECT' && e.code !== 'Escape')) return;
    if (ui.keyCapture) return; // keyCapture: the Controls page is waiting for a key
    if (ui.titleOpen && !(e.code === 'Escape' && openName)) return;
    if (ui.overlayOpen()) return; // the phone, diary, wait dialog, a dialogue, a choice...: one at a time, and they handle their own Esc
    const toggle = (n) => { if (openName === n) ui.closePanel(); else if (!openName || !panels[openName].hard) ui.openPanel(n); e.preventDefault(); };
    const K = ctx.keys; // rebindable (ui/keybinds.js)
    if (K.match('journal', e)) toggle('journal');
    else if (K.match('map', e)) toggle('map');
    else if (K.match('bag', e)) toggle('bag');
    else if (K.match('village', e)) toggle('village');
    else if (K.match('ledger', e)) toggle('ledger');
    else if (K.match('diary', e)) { if (!ui.modalOpen && !openName && ui.gameStarted) { openDiary(); e.preventDefault(); } }
    else if (e.code === 'Escape') {
      if (openName) ui.closePanel(); else ui.openPanel('menu');
      e.preventDefault();
    }
  });

  // ── Journal ─────────────────────────────────────────────────────────────
  reg('journal', journalPanel(ctx, ui, store, (body, refresh) => {
    const qs = getQuests(); const act = qs.filter((q) => q.state === 'active'), rest = qs.filter((q) => q.state !== 'active');
    const card = (q) => `<div class="sp-quest-card ${esc(q.state)}"><h3>${esc(villageText(q.title))}<span class="st">${esc((q.state || 'active').toUpperCase())}</span>${q.state === 'active' ? (q.id === ui.trackedQuest?.()?.id ? '<span class="st" style="margin-left:auto;border-color:#ffc93c;color:#ffc93c">★ FOLLOWING</span>' : `<button class="sp-btn" data-follow="${esc(q.id)}" style="margin-left:auto;padding:4px 12px;font-size:11px">Follow</button>`) : ''}</h3>${q.desc ? `<p>${esc(q.desc)}</p>` : ''}${(q.steps || []).length ? `<ul class="sp-steps">${q.steps.map((s) => `<li class="${stepDone(s) ? 'done' : ''}">${esc(villageText(stepText(s)))}</li>`).join('')}</ul>` : ''}</div>`;
    body.innerHTML = qs.length ? [...act, ...rest].map(card).join('') : '<div class="sp-empty">Nothing is asking anything of you yet.<br>Walk. Look. Listen.</div>';
    body.querySelectorAll('[data-follow]').forEach((b) => b.addEventListener('click', () => { ctx.audio?.play('click'); ui.setTrackedQuest?.(b.dataset.follow); refresh(); }));
  }));

  // ── Bag ─────────────────────────────────────────────────────────────────
  reg('keepsakes', keepsakePanel(ctx, () => openOpts));
  reg('coveredMarket',marketPanel(ctx,()=>openOpts));
  reg('bag', {
    title: 'Bag',
    render() {
      const d = panels.bag; const inv = ctx.player?.inventory; const items = inv?.list() || [];
      const m = ctx.player?.stats?.money ?? 0;
      d.body.innerHTML = `<div class="sp-hint" style="margin:0 0 12px">Money <b style="color:var(--gold);font-family:var(--mono)">£${m.toFixed(2)}</b></div><div class="sp-bag"></div>`;
      const grid = d.body.querySelector('.sp-bag');
      marketBag(ctx,grid);
      if (ui.openKeepsakes) {
        const link = el('button','sp-btn','Possessions &amp; keepsakes  ›');
        link.style.marginBottom='12px';
        link.onclick = () => ui.openKeepsakes(null,'bag');
        grid.before(link);
      }
      if (!items.length) grid.innerHTML = '<div class="sp-empty" style="grid-column:1/-1">Your pockets are empty. Unusual.</div>';
      for (const it of items) {
        const food = it.food != null || it.energy != null;
        const c = el('div', 'sp-item', `${it.qty > 1 ? `<span class="n">×${it.qty}</span>` : ''}<div class="ic">${esc(it.icon || '◆')}</div><b>${esc(it.name)}</b><p>${esc(it.desc || '')}</p>`);
        const b = el('button', 'sp-btn', it.id === 'umbrella' ? (it.packed ? 'Use in rain' : 'Pack away') : it.id === 'newspaper' ? 'Read' : ['water','tea','coffee','pint','milk'].includes(it.id) ? 'Drink' : ['plasters','paracetamol'].includes(it.id) ? 'Use' : food ? 'Eat' : it.wear ? 'Wear' : 'Look'); // (shops round: clothes go on)
        b.addEventListener('click', () => { inv.use(it.id); d.render(); });
        c.appendChild(b); grid.appendChild(c);
      }
    },
  });
  ctx.bus.on('inventory:change', () => { if (openName === 'bag') panels.bag.render(); });

  // ── Map ─────────────────────────────────────────────────────────────────
  const map = createMap(ctx, ui); ui.mapView = map;
  reg('map', {
    title: 'Merrowby', hard: false, wide: true,
    init(d) { d.body.innerHTML = ''; map.mount(d.body); },
    render() { map.draw(); }, onOpen() { map.open(openOpts || {}); }, onClose() { map.close(); },
  });

  // ── The Merrowby Ledger (ui/ledger.js): L, Esc menu, journal, phone ──
  registerVillage(ctx, ui, reg);
  registerLedger(ctx, ui, reg, panels);
  registerControls(ctx, ui, reg, panels); registerSaves(ctx, ui, reg, panels); registerTry(ctx, ui, reg, panels);

  // ── Esc menu ────────────────────────────────────────────────────────────
  reg('menu', {
    title: 'Menu', narrow: true, hard: true,
    render() {
      const d = panels.menu; const hasPlayer = !!ctx.player;
      d.body.className = 'sp-pb sp-menu';
      d.body.innerHTML = '';
      const add = (label, small, fn, cls = '') => { const b = el('button', 'sp-btn ' + cls, `<span>${esc(label)}</span><small>${esc(small || '')}</small>`); b.addEventListener('click', () => { ctx.audio?.play('click'); fn(); }); d.body.appendChild(b); return b; };
      const kl = (id) => ctx.keys.label(id);
      add('Resume', 'Esc', () => ui.closePanel(), 'gold');
      if (ui.openBottle && !ui.inCutscene?.()) add('Terrarium view', kl('bottle'), () => { ui.closePanel(); ui.openBottle(); });
      add('Map', kl('map'), () => ui.openPanel('map'));
      add('Journal', kl('journal'), () => ui.openPanel('journal'));
      add('Village life', kl('village'), () => ui.openPanel('village'));
      add(villageText('The Merrowby Ledger'), kl('ledger'), () => ui.openPanel('ledger'));
      if (ctx.phones?.openPhone) add('Phone', kl('phone'), () => { ui.closePanel(); ctx.phones.openPhone(); }); // PHONES (round 4)
      if (ctx.diary?.open || ui.openDiary) add(villageText('The Merrowby Diary'), kl('diary'), () => { ui.closePanel(); openDiary(); });
      add('Things to try', `${TRY.filter((t) => ui.tried(t.id)).length} / ${TRY.length}`, () => ui.openPanel('tryit', { back: 'menu' }));
      add('Settings', '', () => ui.openPanel('settings', { back: 'menu' }));
      add('Save & load', 'Autosave + 3 slots', () => ui.openPanel('saves', { back: 'menu' }));
      add('Quit to title', '', async () => { await ui.autosave?.('quit', true); ui.closePanel(); ui.showTitle(); });
      const h = el('div', 'sp-hint', 'The town waits while this menu is open. This isn\u2019t a pause: your lived clock waits too.'); h.style.marginTop = '8px'; d.body.appendChild(h);
    },
  });

  // ── Settings ────────────────────────────────────────────────────────────
  const S = ctx.settings;
  reg('returnNews', {
    title: 'While you were away', hard: true,
    render() {
      const { summary, news, reason } = openOpts, body = panels.returnNews.body;
      body.innerHTML = `<div class="sp-note"><small>${esc(villageText("MERROWBY"))}</small>${esc(summary)} ${esc(reason)}</div>
        ${news.map(line => `<div class="sp-note">${esc(line)}</div>`).join('')}
        <div class="sp-hint">Filed in your journal under Notes. Your needs and your dog’s care stayed as you left them.</div>
        <button class="sp-btn gold" data-resume>Back to the village</button>`;
      const resume = body.querySelector('[data-resume]');
      resume.addEventListener('click', ui.closePanel);
      resume.focus();
    },
  });
  reg('settings', {
    title: 'Settings', hard: true,
    render() {
      const d = panels.settings; d.body.className = 'sp-pb sp-set';
      const b = ctx.brain;
      const slider = (label, key, min, max, step, fmt = (v) => v.toFixed(2)) => `<div class="sp-row"><label>${label}</label><div class="ctl"><input type="range" aria-label="${label}" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${S.get(key)}"><output>${fmt(S.get(key))}</output></div></div>`;
      const toggle = (label, key) => `<div class="sp-row"><label>${label}</label><div class="ctl"><button class="sp-sw ${S.get(key) ? 'on' : ''}" data-t="${key}"></button></div></div>`;
      const mode = b.mode || 'auto';
      d.body.innerHTML = `
        <h4>New games</h4>
        <div class="sp-row"><label for="sp-population">Village population</label><div class="ctl"><select id="sp-population" data-population>${VILLAGE_SIZES.map(n=>`<option value="${n}" ${ctx.nextVillageSize===n?'selected':''}>${n}${n===DEFAULT_SIZE?' (default)':''}</option>`).join('')}</select></div></div>
        <div class="sp-hint">Includes Nell. Larger villages need more processing power. This applies to your next New Game. Existing saves keep their own residents and money supply.</div>
        <h4>While you’re away</h4>
        <div class="sp-row"><label for="sp-away-hours">Village catch-up</label><div class="ctl"><select id="sp-away-hours" data-away-hours>${AWAY_LIMITS.map(h => `<option value="${h}" ${awayLimit(S.get('awayHours')) === h ? 'selected' : ''}>${h ? 'Up to ' + h + ' hours' : 'Off'}</option>`).join('')}</select></div></div>
        <div class="sp-hint">Turn this on before saving. Loading advances the village by one minute per real minute since that save, using local routines. The lower of the saved and current limits applies. Time stays stopped in paused saves. Turn this off before loading to return to the exact save.</div>
        ${graphicsSettings()}
        <div class="sp-row"><label for="sp-frame-limit">Frame limit</label><div class="ctl"><select id="sp-frame-limit" data-frames>${[0, 60, 30].map((hz) => `<option value="${hz}" ${hz === ctx.presentation.limit ? 'selected' : ''}>${hz ? hz + ' fps' : 'Display rate'}</option>`).join('')}</select></div></div>
        <div class="sp-hint">Try 30 fps to save power. The village clock, controls and people keep their usual pace. Changes apply immediately.</div>
        <h4>Audio</h4>
        ${slider('Master', 'volMaster', 0, 1, 0.01, (v) => Math.round(v * 100) + '%')}${slider('Music', 'volMusic', 0, 1, 0.01, (v) => Math.round(v * 100) + '%')}${slider('Effects', 'volSfx', 0, 1, 0.01, (v) => Math.round(v * 100) + '%')}${slider('Ambience', 'volAmbience', 0, 1, 0.01, (v) => Math.round(v * 100) + '%')}
        <div class="sp-hint">Ambience follows you or the person you’re watching. Adjust the mix below.</div>
        ${[['Nature & weather','volNature'],['Traffic','volRoad'],['Village life','volVillage']].map(([name,k])=>slider(name,k,0,1,.01,v=>Math.round(v*100)+'%')).join('')}
        <h4>Controls &amp; display</h4>
        ${toggle('Show minimap', 'minimap')}${toggle('Narration subtitles', 'subtitles')}${toggle('Key hints', 'hints')}
        <div class="sp-row"><label>Text size</label><div class="ctl"><div class="sp-seg" data-seg="textSize">${[['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']].map(([v, l]) => `<button data-v="${v}" class="${(S.get('textSize') || 'normal') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div></div>
        ${toggle('Colour-blind friendly map pins', 'colourblind')}${toggle('Show tips', 'tips')}${toggle('Pause when the game window loses focus', 'autoPause')}
        <div style="margin-top:8px;display:flex;gap:9px;flex-wrap:wrap"><button class="sp-btn" data-controls>Controls &amp; keys…</button><button class="sp-btn" data-resettips>Show all tips again</button></div>
        <h4>NPC brains</h4>
        <div class="sp-row"><label>Status</label><div class="ctl"><span class="sp-dot" data-dot></span><span data-status style="font-size:13px"></span></div></div>
        <div class="sp-stat" data-stats></div>
        <div class="sp-row"><label>Provider mode</label><div class="ctl"><select data-mode>${[['auto', 'Automatic'], ['server', 'Local server'], ['sample', 'Claude (artifact)'], ['openrouter', 'OpenRouter key'], ['offline', 'Offline only']].map(([v, l]) => `<option value="${v}" ${v === mode ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        ${modelRows()}
        <datalist id="sp-models"><option value="anthropic/claude-haiku-5.5"><option value="anthropic/claude-sonnet-5.5"><option value="openai/gpt-5-mini"><option value="google/gemini-2.5-flash"></datalist>
        <div class="sp-row"><label>OpenRouter key</label><div class="ctl"><input type="password" data-key placeholder="${b.hasKey?.() ? '•••••••• (saved in this browser)' : 'sk-or-…'}" autocomplete="off"><button class="sp-btn" data-savekey>Save &amp; connect</button></div></div>
        <div class="sp-hint">Only needed when you play the standalone HTML file <b>without</b> the local Stillpoint server (the server keeps its own key and never sends it to the browser). Your key stays in this browser's local storage and is sent only to OpenRouter. Leave it empty to let the townsfolk use their built-in routines.</div>
        <div style="margin-top:8px;display:flex;gap:9px"><button class="sp-btn" data-forget>Forget key</button><button class="sp-btn" data-reconnect>Reconnect</button></div>`;
      const q = (s) => d.body.querySelector(s);
      d.body.querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => { const k = r.dataset.k; S.set(k, +r.value); const o = r.parentElement.querySelector('output'); o.textContent = Math.round(+r.value * 100) + '%'; }));
      d.body.querySelectorAll('[data-t]').forEach((s) => s.addEventListener('click', () => { const k = s.dataset.t; S.set(k, !S.get(k)); s.classList.toggle('on', S.get(k)); ctx.audio?.play('click'); }));
      d.body.querySelectorAll('[data-seg=textSize] button').forEach((b) => b.addEventListener('click', () => { S.set('textSize', b.dataset.v); d.body.querySelectorAll('[data-seg=textSize] button').forEach((x) => x.classList.toggle('on', x === b)); ctx.audio?.play('click'); }));
      q('[data-controls]').addEventListener('click', () => { ctx.audio?.play('click'); ui.openPanel('controls', { back: { name: 'settings', opts: openOpts } }); });
      q('[data-resettips]').addEventListener('click', () => { S.set('tipsSeen', {}); S.set('tips', true); ctx.audio?.play('click'); ui.toast('Tips will show again.', { kind: 'good', secs: 2 }); d.render(); });
      q('[data-population]').addEventListener('change', (e) => {
        ctx.nextVillageSize = villageSize(e.target.value);
        try {
          localStorage.setItem('stillpoint.population', String(ctx.nextVillageSize));
          // An earlier size in the URL must not win after a graphics reload.
          const url = new URL(location.href);
          if (url.searchParams.has('population') || url.searchParams.has('npcs')) {
            url.searchParams.delete('npcs');
            url.searchParams.delete('population');
            history.replaceState(history.state, '', url);
          }
        } catch {}
      });
      q('[data-frames]').addEventListener('change', (e) => ctx.presentation.setLimit(e.target.value));
      q('[data-away-hours]').addEventListener('change', e => S.set('awayHours', awayLimit(+e.target.value)));
      bindGraphics(d.body, ctx.graphics);
      q('[data-mode]').addEventListener('change', async (e) => { b.saveConfig({ mode: e.target.value }); await b.reconnect(); paintBrain(); });
      const paintModels = bindModels(d.body, ctx);
      q('[data-savekey]').addEventListener('click', async () => { const k = q('[data-key]').value.trim(); if (!k) return; b.setKey(k); b.saveConfig({ mode: 'auto' }); await b.reconnect(); q('[data-key]').value = ''; q('[data-key]').placeholder = '•••••••• (saved in this browser)'; paintBrain(); ui.toast(b.online ? 'The townsfolk are awake.' : 'Could not connect with that key.', { kind: b.online ? 'good' : 'warn' }); });
      q('[data-forget]').addEventListener('click', async () => { b.setKey(null); await b.reconnect(); q('[data-key]').placeholder = 'sk-or-…'; paintBrain(); });
      q('[data-reconnect]').addEventListener('click', async () => { await b.reconnect(); paintBrain(); });
      const paintBrain = () => {
        paintModels();
        q('[data-dot]')?.classList.toggle('ok', !!b.online); const st = q('[data-status]'); if (st) st.textContent = b.status;
        const s = b.stats || {}; const box = q('[data-stats]'); if (!box) return;
        box.innerHTML = `<span>provider</span><span>${esc(b.provider)}</span><span>requests</span><span>${s.requests ?? 0} (${s.failures ?? 0} failed, ${s.dropped ?? 0} dropped)</span><span>last reply</span><span>${Math.round(s.lastMs || 0)} ms</span><span>tokens</span><span>${s.tokensIn ?? 0} in / ${s.tokensOut ?? 0} out</span><span>spend</span><span>$${(s.cost || 0).toFixed(4)}</span>`;
      };
      d._paint = paintBrain; paintBrain();
    },
    onOpen() { const d = panels.settings; d._t = setInterval(() => d._paint?.(), 700); },
    onClose() { clearInterval(panels.settings._t); },
  });

  return {
    update(dt) { const p = openName && panels[openName]; if (p?.tick) p.tick(dt); if (openName === 'map') map.tick(dt); if (openName === 'journal' && (questsDirty || notesDirty)) { questsDirty = notesDirty = false; p.render(); } else if (!openName) { questsDirty = notesDirty = false; } },
    serialize: () => ({ ...store.save(), chronicle: ctx.chronicle?.save?.() }),
    load(s) { store.load(s); ctx.chronicle?.load?.(s?.chronicle); },
  };
}
