import { villageText } from '../core/village-name.js';
// One-off contextual tips. A small dark-glass card, bottom-left above the minimap, shown once each, the first time the
// thing is relevant: at most one per 45 real seconds, never during dialogue, menus, panels, the title or a cutscene.
// Triggers are bus events (waiting up to 90 s for a quiet moment) and a 1 Hz poll. Seen tips are stored in
// ctx.settings 'tipsSeen'; 'tips' (false = off) is the "Don't show tips" setting. Test hook: ctx.debug.tips.
import { TIPS } from './tips-data.js';
import { fmtKeys } from './tryit.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GAP = 45000, SHOW = 16000, WAIT = 90000;
const touchHint={
  stop:'Tap pause at the top right to freeze the village. You can still walk, look and act. Tap play to let time move again.',
  map:'Tap the small button on the minimap. Tap a spot on the full map to set a waypoint and follow the marker.',
  mapcode:'Every 3 m square has a three-word map code. Tap a spot on the map, then Text it to share the location.',
  ledger:'Tap E at the paper rack to read about prices, wages and how the village is doing.',
  bell:'Tap E to ring the bell. Someone will come through from the back.'
};

export function createTips(ctx, ui, root) {
  const S = ctx.settings; const now = () => performance.now();
  const card = document.createElement('div'); card.className = 'sp-tip'; root.appendChild(card);
  let fake = null; // test hook: pretend you are standing at something
  let lastShown = -1e9, startedAt = null, hideT = null, cur = null; const pending = new Map(); // id -> time the event happened
  const seen = (id) => !!S.get('tipsSeen')?.[id];
  const sec = () => (startedAt == null ? 0 : (now() - startedAt) / 1000);

  function hide() { clearTimeout(hideT); card.classList.remove('on'); cur = null; }
  // A panel can open between polls. Remove the tip immediately, including its click target.
  ui.suspendTip = () => {
    if (!cur) return;
    clearTimeout(hideT);
    card.style.display = 'none';
  };
  function reveal() {
    card.style.display = '';
    card.classList.add('on');
    clearTimeout(hideT); hideT = setTimeout(hide, SHOW);
  }
  function show(t) {
    S.set('tipsSeen', { ...S.get('tipsSeen'), [t.id]: Date.now() }); pending.delete(t.id);
    const k = t.key ? ctx.keys?.label?.(t.key) : null;
    card.innerHTML = `${k ? `<kbd>${esc(k)}</kbd>` : ''}<div><b>${esc(villageText(t.title))}</b><p>${esc(villageText(fmtKeys(ctx, t.text)))}</p><button class="off">Don't show tips</button></div><button class="x" title="Dismiss">×</button>`;
    card.querySelector('.x').onclick = hide;
    card.querySelector('.off').onclick = () => { S.set('tips', false); hide(); };
    cur = t; lastShown = now(); reveal(); ctx.audio?.play?.('toast');
    ctx.bus.emit('tip:shown', { id: t.id });
  }
  card.addEventListener('pointerenter', () => clearTimeout(hideT));
  card.addEventListener('pointerleave', () => { if (cur && !card.style.display) { clearTimeout(hideT); hideT = setTimeout(hide, 5000); } });

  const quiet = () => ui.gameStarted && !ctx.story?.prologueRunning && !ui.titleOpen && !ui.modalOpen && !ui.dialogueOpen && !ui.creatorOpen && !ui.openPanelName && !ui.shopOpen && !ui.pickOpen
    && ctx.player?.controlsEnabled !== false && !ctx.activities?.runner?.busy && !ctx.player?.driving && ctx.ready;

  function tick(force = false) {
    if (cur && (S.get('tips') === false || ui.titleOpen || !ui.gameStarted)) hide();
    if (cur && !quiet()) ui.suspendTip();
    else if (cur && card.style.display === 'none') reveal();
    if (S.get('tips') === false || cur) return null;
    if (!force && (!quiet() || now() - lastShown < GAP || root.querySelector('.sp-card.on'))) return null;
    const F = { sec: sec(), near: fake ? fake.near : ctx.player?.promptTarget, acts: fake ? fake.acts : ctx.player?.acts, tried: (id) => ui.tried(id) };
    for (const [id, at] of pending) if (now() - at > WAIT) pending.delete(id);
    const touch=!!root.querySelector('.sp-touch.on');
    for (const t of TIPS) {
      if (seen(t.id)) continue;
      if(touch && (t.id==='map'||t.id==='mapcode') && S.get('minimap')===false)continue;
      if(touch && !touchHint[t.id] && /\{\w+\}/.test(t.text))continue;
      let ok = false;
      if (t.poll) { try { ok = !!t.poll(ctx, F); } catch {} } else ok = pending.has(t.id) && F.sec >= 35; // event tips never jump ahead of the first-minute stop-time tip
      if (ok) { show(touch?{...t,key:null,text:touchHint[t.id]||t.text}:t); return t.id; }
    }
    return null;
  }
  for (const t of TIPS) if (t.on) ctx.bus.on(t.on, (e) => { if (!seen(t.id) && ui.gameStarted) { try { if (t.test(e)) pending.set(t.id, now()); } catch {} } });
  ctx.bus.on('game:start', () => { startedAt = now(); });
  setInterval(() => tick(false), 1000);

  ctx.debug.tips = {
    tick, hide, setNear: (near, acts) => { fake = near ? { near, acts: acts || [] } : null; }, show: (id) => { const t = TIPS.find((x) => x.id === id); if (t) show(t); return !!t; },
    seen, reset: () => { S.set('tipsSeen', {}); lastShown = -1e9; }, get current() { return cur?.id || null; },
    setSeconds: (s) => { startedAt = now() - s * 1000; }, ids: () => TIPS.map((t) => t.id),
    ready: () => now() - lastShown >= GAP,
  };
  return { tick, hide };
}
