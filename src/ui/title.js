import { nameVillage } from './name-village.js';
import { setVillageName, villageDraft } from '../core/village-name.js';
import { createBottle } from './bottle.js';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export function createTitle(ctx, ui, root) {
  const t = el('div', 'sp-title sp-hide');
  t.innerHTML = `
    <div class="glass-label"><svg class="dial" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29"/><circle cx="32" cy="32" r="2" style="fill:rgba(243,237,226,.8);stroke:none"/><line class="h" x1="32" y1="32" x2="32" y2="12"/>
      <path d="M32 3v5M61 32h-5M32 61v-5M3 32h5" stroke="rgba(243,237,226,.6)" stroke-width="1.2" fill="none"/></svg><span><bdi>Merrowby</bdi> under glass</span></div>
    <div class="mark">STILLPOINT</div>
    <div class="tag">What if you could stop time?</div>
    <div class="menu"><button class="primary" data-a="new">New Game</button><button data-a="cont" disabled>Continue</button><button data-a="load" disabled>Load game</button><button data-a="set">Settings</button></div>
    <div class="foot"><span>Tap or press a key for sound</span></div>`;
  root.appendChild(t);
  const bottle = createBottle(ctx, ui, root, t);
  const sound=t.querySelector('.foot span');
  function soundHint(){
    if(!ui.titleOpen)return;
    const available=window.AudioContext||window.webkitAudioContext;
    const muted=!ctx.settings.get('volMaster')||!ctx.settings.get('volAmbience');
    const line=!available?'':muted?'Ambience off · Settings':ctx.audio?.running?'Best with headphones':'Tap or press a key for sound';
    if(sound.textContent!==line)sound.textContent=line;
  }
  const btn = (a) => t.querySelector(`[data-a=${a}]`);
  ui.titleOpen = false; ui.gameStarted = false;

  let refresh = 0;
  ui.refreshContinue = async () => {
    const id = ++refresh, latest = await ui.latestSave();
    if (id !== refresh) return;
    const name = villageDraft(latest?.meta?.villageName).name;
    ui.titleVillageName = name;
    t.querySelector('.glass-label bdi').textContent = name;
    btn('cont').disabled = btn('load').disabled = !latest;
    btn('cont').title = latest ? 'Continue in ' + name : '';
  };

  ui.showTitle = () => {
    ui.titleOpen = true; bottle.show(); ui.pushModal('title', true); t.classList.remove('sp-hide'); void t.offsetWidth; t.classList.remove('out');
    ui.setHudVisible(false); ctx.player?.titleMode?.(true); ui.refreshContinue(); ctx.audio?.setScene?.('title');
    ui.closeEverything?.();
    setTimeout(() => { if (ui.titleOpen && !ui.previewVillageName && !ui.openPanelName) btn('new').focus(); }, 600);
  };
  // New games run the character creator first (not with notitle=1 unless creator=1, so tests stay fast).
  let bootWanted = null; // what the page reloaded to do
  ui.startGame = async ({ continued = false } = {}) => {
    ctx.audio?.unlock?.();
    const failedContinue = !continued && bootWanted === 'continue'; bootWanted = null;
    if (failedContinue) { ui.showTitle(); ui.toast('Could not load that save.', { kind: 'warn' }); return; } // never fall through to a New Game, which would archive the memories and start over
    const create = !continued && !ui.gameStarted && ui.openCreator && ctx.player?.setAppearance &&
      (ctx.qp('notitle', '0') !== '1' || ctx.qp('creator', '0') === '1');
    if (create) {
      if (!ui.titleOpen) ui.showTitle();
      const name = await nameVillage(ui, t);
      if (!name) { btn('new').focus(); return; }
      ui.previewVillageName = name;
    }
    ui.titleOpen = false; ui.popModal('title'); t.classList.add('out'); setTimeout(() => { if (!ui.titleOpen) t.classList.add('sp-hide'); }, 1300);
    if (create) {
      const look = await ui.openCreator({ initial: ui.lastLook?.() || ctx.player.appearance, mode: 'new' });
      if (!look) { ui.previewVillageName = null; ui.showTitle(); return; }
      ctx.player.setAppearance(look);
    }
    if (!continued && !ui.gameStarted) {
      setVillageName(ui.previewVillageName);
      ui.previewVillageName = null;
      ui.archiveAutosave?.();
    }
    ui.setHudVisible(true); ctx.player?.titleMode?.(false); ctx.audio?.setScene?.('game');
    const first = !ui.gameStarted; ui.gameStarted = true;
    ctx.bus.emit('game:start', { continued, first });
  };

  const BOOT = 'stillpoint.boot', BOOT_SLOT = 'stillpoint.bootSlot';
  // quit-to-title then New Game / Continue / Load reloads the page for a clean world (the slot to load rides along)
  ui.bootInto = (a, slot) => { try { sessionStorage.setItem(BOOT, a); if (slot) sessionStorage.setItem(BOOT_SLOT, slot); else sessionStorage.removeItem(BOOT_SLOT); } catch {} location.reload(); };
  let choosing = false; // a second click during an async load (or the creator) does nothing
  async function choose(a) {
    ctx.audio?.unlock?.(); ctx.audio?.play('click');
    if (a === 'set') { ui.openPanel('settings'); return; }
    if (a === 'load') { ui.openPanel('saves'); return; }
    if (choosing) return; choosing = true;
    try {
      // The village is already built by the time the title appears. Rebuild
      // only on New Game, never when continuing an existing save.
      if (a === 'new' && ctx.nextVillageSize !== ctx.villageSize) {
        let persisted = false;
        try { persisted = Number(localStorage.getItem('stillpoint.population')) === ctx.nextVillageSize; } catch {}
        if (!persisted) {
          const url = new URL(location.href);
          url.searchParams.delete('npcs');
          url.searchParams.set('population', ctx.nextVillageSize);
          history.replaceState(history.state, '', url);
        }
        ui.bootInto('new');
        return;
      }
      if (ui.gameStarted) { ui.bootInto(a === 'cont' ? 'continue' : a); return; } // the button is 'cont', the boot word is 'continue' (ui/index.js)
      if (a === 'new') await ui.startGame({ continued: false });
      else if (a === 'cont') { const ok = await ui.loadGame(); if (ok) await ui.startGame({ continued: true }); else ui.toast('Could not load that save.', { kind: 'warn' }); }
    } finally { choosing = false; }
  }
  t.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => choose(b.dataset.a)));
  window.addEventListener('keydown', (e) => {
    if (!ui.titleOpen || ui.openPanelName) return;
    if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { choose('new'); e.preventDefault(); }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      const bs = [...t.querySelectorAll('button:not([disabled])')]; const i = bs.indexOf(document.activeElement);
      bs[(i + (e.code === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); e.preventDefault();
    }
  });
  return {
    tick(){bottle.tick();soundHint()},
    consumeBoot() { let v = null; try { v = sessionStorage.getItem(BOOT); sessionStorage.removeItem(BOOT); ui.bootSlot = sessionStorage.getItem(BOOT_SLOT); sessionStorage.removeItem(BOOT_SLOT); } catch {} bootWanted = v; return v; },
  };
}
