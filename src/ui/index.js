// STILLPOINT — ui module: HUD, title, dialogue, journal, map, menus, settings, save/load, and ctx.audio.
import { createSettings } from '../player/settings.js';
import { OVERSIGHT_CSS } from './oversight-css.js';
import { GLASS_CSS } from './glass-css.js';
import { OBSERVER_CSS } from './observer-css.js';
import { createObserver } from './observer.js';
import { CSS } from './css.js';
import { CSS2 } from './css-r2.js';
import { createCreator } from './creator.js';
import { createMinimap } from './minimap.js';
import { createWaypoint } from './waypoint.js';
import { createPickMap } from './pickmap.js';
import { createShop } from './shop.js';
import { frostDataURL } from './frost.js';
import { createHud } from './hud.js';
import { createOverlays } from './overlays.js';
import { createDialogue } from './dialogue.js';
import { createPanels } from './panels.js';
import { createQuestTrack } from './quests.js'; // which quest you're following
import { createTitle } from './title.js';
import { createSave } from './save.js';
import { setupOnboarding } from './onboarding.js'; // tips, Things to try, keys, text size (settings round)
import { createAudio } from './audio/index.js';

export async function init(ctx) {
  ctx.settings = ctx.settings || createSettings();
  const root = document.getElementById('ui-root');
  const style = document.createElement('style'); style.id = 'sp-ui-css'; style.textContent = CSS + CSS2 + GLASS_CSS + OBSERVER_CSS + OVERSIGHT_CSS; document.head.appendChild(style);

  const ui = { storyQuests: ctx.qp('storyquests', '0') === '1' };
  const modals = new Map();
  ui.pushModal = (n, hard = false) => { ctx.voyage?.cancel(); modals.set(n, hard); ui.suspendTip?.(); };
  ui.popModal = (n) => { modals.delete(n); ctx.time.holdBy(n, false); }; // a modal's time hold (owner = its name) can't outlive it
  ui.hasModal = (n) => modals.has(n);
  ui.overlayOpen = () => { for (const n of modals.keys()) if (n !== 'title' && !n.startsWith('panel:')) return n; return null; }; // any modal that isn't the title or a panels.js panel
  Object.defineProperty(ui, 'modalOpen', { get: () => modals.size > 0 });
  Object.defineProperty(ui, 'hardModal', { get: () => { for (const h of modals.values()) if (h) return true; return false; } });
  Object.defineProperty(ui, 'choiceOpen', { get: () => modals.has('choice') });
  ui.dialogueOpen = false; ui.dialogueNpc = null;

  ctx.audio = createAudio(ctx, ui);
  const frost = frostDataURL(640, 260);
  const hud = createHud(ctx, ui, root);
  const overlays = createOverlays(ctx, ui, root);
  const dialogue = createDialogue(ctx, ui, root, frost);
  setupOnboarding(ctx, ui, root); // ctx.keys, tips, Things to try (before the panels, which read ctx.keys)
  const panels = createPanels(ctx, ui, root);
  const questTrack = createQuestTrack(ctx, ui);
  createCreator(ctx, ui, root);
  createPickMap(ctx, ui, root); createShop(ctx, ui, root);
  const wpt = createWaypoint(ctx, ui, root);
  const mm = createMinimap(ctx, ui, root); ui.minimap = mm.api;
  const title = createTitle(ctx, ui, root);
  ctx.observer = createObserver(ctx,ui,root);
  createSave(ctx, ui, root);
  ui.serializeUi = () => ({ ...panels.serialize(), xray: !!ctx.pixel?.xray, upper: !!ctx.rooms?.upper, waypoint: ui.waypoint, questFollowed: questTrack.serialize(), questSeen: [...questTrack.seen] });
  ui.loadUi = (s) => {
    panels.load(s);
    if (ctx.pixel && typeof s?.xray==='boolean') {
      ctx.pixel.xray=s.xray;
      if(ctx.rooms)ctx.rooms.upper=s.xray && !!s.upper;
    }
    ui.setWaypoint(s?.waypoint);
    if (ui.storyQuests) questTrack.load(s?.questFollowed,s?.questSeen);
    else questTrack.load(null, []);
  };

  // global event wiring
  ctx.bus.on('time:pauseDenied', () => { ui.toast('Not now. Something is holding this moment shut.', { kind: 'warn', secs: 3 }); ctx.audio?.play('deny'); });
  const unlock = () => { ctx.audio?.unlock?.(); };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });

  // boot: title, or straight in
  const notitle = ctx.qp('notitle', '0') === '1';
  const boot = title.consumeBoot();
  let pendingStart = null;
  if (notitle || boot) pendingStart = boot === 'continue' ? 'continue' : 'new';
  else ui.showTitle();
  ui.refreshContinue?.();

  ui.update = (dt) => {
    if (pendingStart) {
      const how = pendingStart; pendingStart = null;
      ui.setHudVisible(true);
      (async () => { let cont = false; if (how === 'continue') cont = await ui.loadGame(); ui.startGame({ continued: cont }); })();
    }
    // The load panel closes and Continue may still be hiding the title when the save returns.
    if (ui.pendingReturn && ui.gameStarted && !ui.titleOpen && !ui.modalOpen && !ui.inCutscene()) {
      ui.openPanel('returnNews', ui.pendingReturn);
      ui.pendingReturn = null;
    }
    title.tick(); hud.update(dt); overlays.update(dt); dialogue.update(dt); panels.update(dt); ui.creatorTick?.(dt); ui.pickTick?.(dt); mm.update(dt); wpt.update(dt);
    ctx.observer.tick();
    ctx.audio?.update?.(dt, ctx);
  };
  ctx.debug.ui = ui;
  return ui;
}
