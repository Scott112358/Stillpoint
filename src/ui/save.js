// Save / load with slots. The slots are 'auto' (the file the game always saved to, so an old single save is simply the
// autosave) and manual 1-3. Served by server.mjs (/api/save?slot=, /api/load?slot=, /api/slots, /api/save-delete);
// opened as a plain file the same slots live in IndexedDB or legacy localStorage. A small "Saving..." indicator shows for every save.
// NPC memories and library books are files on the server, so a save names a snapshot of them (d.snap) and a load restores it:
// see "Save slots and snapshots" in NOTES-ui.md.
// ui.save(slot='auto') -> label|false · ui.loadGame(slot='latest') -> bool · ui.listSlots() · ui.deleteSlot(n) · ui.autosave(why)
import { clearRescue, readRescue, rescueEntry, writeRescue } from './rescue-slot.js';
import { upgradeJourneys } from '../life/lane-upgrade.js';
import { setVillageName, villageName } from '../core/village-name.js';
import { browserSlots } from './browser-slots.js';
import { absence, awayLimit, catchUp } from './away-simulation.js';
const fallbackStorage = () => { try { return localStorage; } catch { return null; } };
const LS = 'stillpoint.village.save'; // the autosave; manual slots are stillpoint.village.save.1 .. .3
export const SLOT_IDS = ['auto', '1', '2', '3'];
const lsKey = (slot) => (slot === 'auto' ? LS : `${LS}.${slot}`);
const AUTO_EVERY = 150000, AUTO_MIN_GAP = 20000;
const stampOf = (d) => Date.parse(d?.savedAt || '') || 0; // a save with no date loses to one with

export function createSave(ctx, ui, root) {
  const safe = (fn, fallback = undefined) => { try { return fn(); } catch (e) { console.warn('save: module serialize failed', e); return fallback; } };
  const served = () => location.protocol === 'http:' || location.protocol === 'https:';
  const place = () => document.querySelector('.sp-mm-lab')?.textContent || '';

  // ── the indicator ────────────────────────────────────────────────────────
  const ind = document.createElement('div'); ind.className = 'sp-saving'; root.appendChild(ind); let indT = null, indAt = 0;
  function indicate(state, text) {
    clearTimeout(indT);
    const paint = () => { ind.className = `sp-saving on ${state}`; ind.innerHTML = `<i></i><span>${text}</span>`; };
    if (state === 'saving') { indAt = performance.now(); paint(); return; }
    indT = setTimeout(() => { paint(); indT = setTimeout(() => ind.classList.remove('on'), state === 'bad' ? 3500 : 1700); }, Math.max(0, 700 - (performance.now() - indAt))); // let the spinner be seen
  }
  ui.savingIndicator = indicate;

  // which folders the server should snapshot with this save (with no server, or disk IO off, the save carries the files itself)
  function snapParts() {
    if (!served()) return undefined;
    const minds = !!ctx.minds?.onServer?.(), library = !!ctx.library?.onServer?.();
    return minds || library ? { id: Date.now().toString(36), minds, library } : undefined;
  }
  function gather(slot) {
    if (ctx.systems?.some(s => s.sys?.failed)) throw new Error('A game system failed to start.');
    const t = ctx.time;
    return {
      v: 1, lanePlan: 1, savedAt: new Date().toISOString(), quality: ctx.quality, snap: snapParts(),
      awayHours: awayLimit(ctx.settings.get('awayHours')),
      meta: { slot, villageName: villageName(), day: t.day, weekday: t.weekday, clock: t.clockString(), place: place(), savedAt: new Date().toISOString() },
      // Never replace a complete slot with a partial save. A thrown serializer
      // fails the whole write before either persistence layer is touched.
      time: ctx.time.serialize(), player: ctx.player?.serialize?.(),
      story: ctx.story?.serialize?.(), npcs: ctx.npcs?.serialize?.(),
      world: ctx.world?.serialize?.(), life: ctx.life?.serialize?.(),
      glass: ctx.glass?.serialize(),
      ui: ui.serializeUi?.({ separateTown: true }),
      econ: ctx.econ?.serialize?.(), minds: ctx.minds?.serialize?.(),
      lives: ctx.lives?.serialize?.(), phones: ctx.phones?.serialize?.(),
      library: ctx.library?.serialize?.(),
      activities: ctx.activities?.serialize?.(),
      town: ctx.town?.serialize?.(),
      trade: ctx.trade?.serialize(),
      generations: ctx.generations?.serialize?.(),
      wellbeing: ctx.wellbeing?.serialize(),
      justice: ctx.justice?.serialize(),
      pursuits: ctx.pursuits?.serialize(),
    };
  }
  // Wait for the memory and book writes, including the last chunk of a large
  // new village. A deadline cannot authorise a partial snapshot or slot change.
  async function settle(snapshot=false) {
    const minds=snapshot&&ctx.minds?.snapshotReady ? ctx.minds.snapshotReady() : ctx.minds?.settled?.();
    let timer;
    try {
      const pending=Promise.all([minds,ctx.library?.settled?.()]).then(values=>!values.includes(false));
      return await Promise.race([pending,new Promise(r=>{ timer=setTimeout(()=>r(false),30000); })]);
    } finally { clearTimeout(timer); }
  }

  async function clearLocal(slot) {
    try { localStorage.removeItem(lsKey(slot)); } catch {}
    clearRescue(fallbackStorage(), lsKey(slot));
    await browserSlots.remove(slot).catch(() => {});
  }
  async function writeLocal(slot, data, shelf, files) {
    const g=JSON.parse(data);
    // A browser copy cannot depend on the server's current memories or shelf.
    if (g.snap || (g.minds && !g.minds.files)) {
      delete g.snap;
      if (g.library && shelf) g.library.shelf = shelf;
      if (g.minds && !g.minds.files) {
        if (!files) throw Error('No complete copy of the saved memories');
        g.minds.files = files;
      }
      data = JSON.stringify(g);
    }
    try {
      await browserSlots.write(slot, entry(slot, true, g), data);
      try { localStorage.removeItem(lsKey(slot)); } catch {}
    } catch {
      try { localStorage.setItem(lsKey(slot), data); }
      catch {
        await writeRescue(localStorage, lsKey(slot), entry(slot, true, g), data);
        return 'this browser';
      }
    }
    clearRescue(fallbackStorage(), lsKey(slot));
    return 'this browser';
  }

  let busy = false, loading = false, lastAuto = 0, interrupted = false;
  const lock = async () => { while (busy) await new Promise((r) => setTimeout(r, 60)); busy = true; };
  async function write(slot) {
    slot = String(slot ?? 'auto'); if (!SLOT_IDS.includes(slot)) return false;
    await lock(); indicate('saving', 'Saving…');
    let result = false;
    ctx.minds?.ioHold?.(true); // no memory writes between the save's moment and the server's snapshot
    try {
      const g = gather(slot), data = JSON.stringify(g); // a throw here must not leave "Saving..." stuck, or Quit to title (which awaits this) doing nothing
      // Keep the browser fallback at the same instant as balances, promises and
      // books, even while the server takes several seconds to write a batch.
      const shelf = g.snap?.library ? ctx.library.snapshotShelf?.() : undefined;
      const files = g.minds && !g.minds.files ? structuredClone(ctx.minds.allFiles()) : undefined;
      if (served()) {
        try {
          if (!await settle(g.snap?.minds)) throw Error('Snapshot writes incomplete');
          const endpoint=g.snap?'save-checked':'save';
          const r = await fetch(`/api/${endpoint}?slot=${slot}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: data, signal: AbortSignal.timeout(30000) });
          if(g.snap&&r.status===404)ui.toast?.('Using a browser save. Restart Stillpoint with start.bat and refresh the page to save to the server.',{kind:'warn',secs:12});
          if (r.ok&&(!g.snap||(await r.json()).snapshot===true)) { result = 'server'; await clearLocal(slot); } // any older fallback copy is now out of date
        } catch {}
      }
      if (!result) result = await writeLocal(slot, data, shelf, files);
    } catch (e) { console.warn('save failed', e); result = false; }
    finally { ctx.minds?.ioHold?.(false); busy = false; }
    const where=served()&&result==='this browser'?' in this browser':'';
    indicate(result ? 'ok' : 'bad', result ? (slot === 'auto' ? 'Autosaved' : 'Saved')+where : 'Could not save');
    if (result) ctx.bus.emit('game:saved', { slot, where: result });
    return result;
  }
  ui.save = (slot = 'auto') => write(slot);
  ui.autosave = async (why = 'timer', force = false) => {
    if (!ui.gameStarted || ui.titleOpen || !ctx.ready || ui.autosaveOff || loading || interrupted ||
        ui.pendingReturn || ui.openPanelName === 'returnNews') return false;
    const n = performance.now(); if (!force && n - lastAuto < AUTO_MIN_GAP) return false; lastAuto = n;
    return write('auto');
  };
  // not while a test harness drives the game (notitle=1) unless asked: tests must never overwrite a real save
  ui.autosaveOff = ctx.qp('notitle', '0') === '1' && ctx.qp('autosave', '0') !== '1';
  setInterval(() => { if (!document.hidden && !ui.hardModal) ui.autosave('timer'); }, AUTO_EVERY);
  ctx.bus.on('player:rested', (e) => { if (e?.sleep) setTimeout(() => ui.autosave('sleep'), 1500); });

  // ── reading ──────────────────────────────────────────────────────────────
  function fromLocal(slot) { try { const s = localStorage.getItem(lsKey(slot)); return s ? JSON.parse(s) : null; } catch { return null; } }
  // A copy in this browser only exists because the server refused or was down when it was made, so the newer of the two wins.
  async function readSlot(slot) {
    let s = null;
    if (served()) { try { const r = await fetch(`/api/load?slot=${slot}&checked=1`, { cache: 'no-store' }); if (r.ok) s = await r.json(); } catch {} }
    const l = fromLocal(slot);
    const best = s && l ? (stampOf(l) > stampOf(s) ? l : s) : s || l;
    const m = (await browserSlots.list().catch(() => [])).find(row => row.slot === slot);
    const compressed = rescueEntry(fallbackStorage(), lsKey(slot));
    if (compressed && stampOf(compressed) > Math.max(stampOf(best), stampOf(m))) {
      try { return await readRescue(fallbackStorage(), lsKey(slot)); }
      catch {
        if (!best && !m) return null;
        ui.toast?.('The latest browser copy could not be read. Opening your previous save.', {kind:'warn', secs:10});
      }
    }
    if (m && (!best || stampOf(m) > stampOf(best))) {
      const data = await browserSlots.read(slot);
      if (data) return JSON.parse(data);
    }
    return best;
  }
  const entry = (slot, exists, d) => ({ slot, exists, savedAt: d?.savedAt || null, meta: d?.meta || null, worldSeconds: d?.time?.worldSeconds ?? null });
  ui.listSlots = async () => {
    let out = null;
    if (served()) { try { const r = await fetch('/api/slots', { cache: 'no-store' }); if (r.ok) out = (await r.json()).slots.map((s) => ({ slot: s.slot, exists: s.exists, savedAt: s.savedAt || (s.mtime ? new Date(s.mtime).toISOString() : null), meta: s.meta, worldSeconds: s.time?.worldSeconds ?? null })); } catch {} }
    // anything only in this browser's storage (a file:// session, a failed server save, or saved before the server was used)
    const cached = await browserSlots.list().catch(() => []);
    return SLOT_IDS.map((id) => {
      const s = out?.find((x) => x.slot === id), d = fromLocal(id), m = cached.find(x => x.slot === id);
      const compressed = rescueEntry(fallbackStorage(), lsKey(id));
      if (compressed && stampOf(compressed) > Math.max(stampOf(m),stampOf(s),stampOf(d))) return compressed;
      const l = d && (!m || stampOf(d) > stampOf(m)) ? entry(id, true, d) : m;
      if (s?.exists) return l && stampOf(l) > stampOf(s) ? l : s;
      return l || { slot: id, exists: false };
    });
  };
  async function newest() {
    const l = (await ui.listSlots()).filter((s) => s.exists); if (!l.length) return null;
    l.sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || ''))); return l[0];
  }
  ui.latestSave = newest;
  ui.hasSave = async () => !!(await newest());

  async function restoreSnapshot(slot,d){
    const {snap}=d;
    const parts=['minds','library'].filter(k=>snap?.[k]&&!(k==='minds'?d.minds?.files:d.library?.shelf));
    const unavailable='Could not load the saved memories and books. Your current village is unchanged.';
    if(snap&&((d.minds&&!d.minds.files&&!snap.minds)||(d.library&&!d.library.shelf&&!snap.library)))throw Error(unavailable);
    if(!parts.length)return null; // legacy slot or self-contained browser save
    const restart='This save needs the updated server. Restart Stillpoint with start.bat and refresh the page.';
    if(!served())throw Error(restart);
    // Use a distinct route. An older server could start writing and then
    // report a partial success, which would leave the two villages mixed.
    const r=await fetch(`/api/restore-checked?slot=${slot}&snap=${encodeURIComponent(snap.id)}&parts=${parts.join(',')}`,
      {method:'POST',signal:AbortSignal.timeout(60000)});
    if(r.status===404)throw Error(restart);
    const data=r.ok?await r.json():null;
    for(const part of parts){
      const records=data?.records?.[part];
      if(data?.ok!==true||data[part]!==true||!records||typeof records!=='object'||(part==='library')!==Array.isArray(records))throw Error(unavailable);
    }
    return data.records;
  }
  ui.loadGame = async (slot) => {
    slot = String(slot ?? ui.bootSlot ?? 'latest'); ui.bootSlot = null; // bootSlot: set when the page reloaded to load a chosen slot
    await lock();
    loading = true;
    const M = ctx.minds, L = ctx.library, previousVillage = villageName();
    let d = null;
    M?.ioHold?.(true);
    try {
      if (slot === 'latest') slot = (await newest())?.slot || 'auto';
      if (!SLOT_IDS.includes(slot)) return false;
      d = await readSlot(slot); if (!d) return false;
      indicate('saving', 'Loading…');
      L?.beginLoad?.(); // a book still being written belongs to the session being left: it must not land on the loaded shelf
      await M?.ioReady?.();
      if (!await settle()) {
        indicate('bad','Could not load');ui.toast?.('Still saving memories. Try loading again in a moment.',{kind:'warn'});return false;
      }
      let restored;
      try{restored=await restoreSnapshot(slot,d);}
      catch(e){
        const message=/^(This save needs|Could not load the saved)/.test(e.message)?e.message:'The server could not restore this save. Please try again.';
        indicate('bad','Could not load');ui.toast?.(message,{kind:'warn',secs:12});return false;
      }
      M?.dropPending?.();L?.dropPending?.();
      await M?.prepareLoad?.(d.minds,restored?.minds);
      await L?.prepareLoad?.(d.library,!!restored?.library,restored?.library);
      // Restoring the roster already rebuilds plans. Keep those decisions local too.
      const now = Date.now();
      ctx.brain.loadingAway = !!absence(d, ctx.settings.get('awayHours'), now);
      // from here to game:loaded is one synchronous stretch, so no frame ever sees half a load
      safe(() => ctx.activities?.stop?.('load')); // before the player is placed: stopping one walks them to its exit
      setVillageName(d.meta?.villageName);
      safe(() => { if (d.time) ctx.time.load(d.time); });
      ctx.life?.dispatch?.fx?.reset?.(); // Clear the previous slot's fire closures before rebuilding plans.
      ctx.generations?.load?.(d.generations, d.econ?.ledger?.capacity); // Rebuild the census before any id-based records.
      upgradeJourneys(ctx,d);
      safe(() => ctx.player?.load?.(d.player));
      for (const k of ['story', 'npcs', 'world', 'life', 'econ', 'minds', 'lives', 'phones', 'library', 'activities', 'town']) safe(() => { if (d[k] != null) ctx[k]?.load?.(d[k]); });
      for (const k of ['trade','wellbeing','justice','pursuits']) safe(() => ctx[k]?.load?.(d[k] ?? null));
      safe(() => ctx.glass?.load(d.glass || {}));
      safe(() => ui.loadUi?.(d.ui));
      ctx.bus.emit('game:loaded', { data: d, slot });
      // The roster, diary and town have finished restoring and the load menu has released its hold.
      interrupted = false;
      ui.pendingReturn = null;
      try {
        ui.pendingReturn = catchUp(ctx, d, now);
        const r = ui.pendingReturn;
        if (r) {
          ui.addNote([r.summary, ...r.news].join(' '), 'While you were away');
          // Phone and Hall replies queued by the catch-up resolve in
          // microtasks. Keep provider access off through that turn too.
          await new Promise(resolve => queueMicrotask(resolve));
        }
      } catch (e) {
        interrupted = true;
        console.warn('Village catch-up interrupted', e);
      }
      lastAuto = performance.now();
    } catch (e) { setVillageName(previousVillage); console.warn('load failed', e); d = null; }
    finally { ctx.brain.loadingAway = false; M?.ioHold?.(false); L?.endLoad?.(); loading = busy = false; }
    if (!d) { indicate('bad', 'Could not load'); return false; }
    indicate('ok', 'Loaded');
    if (interrupted) ui.toast('Catch-up stopped. Autosave is off. Turn catch-up off and reload your original save.', { kind: 'warn', secs: 12 });
    else if (!ui.pendingReturn) ui.toast('Game loaded.', { kind: 'good' });
    return true;
  };
  ui.deleteSlot = async (slot) => {
    slot = String(slot);
    if (!['1', '2', '3'].includes(slot)) return false;
    let ok = !served();
    if (served()) { try { ok = (await fetch(`/api/save-delete?slot=${slot}`, { method: 'POST' })).ok; } catch {} if (!ok) return false; } // the save is still there: say so
    // If an older copy is unavailable, don't report a successful deletion
    // or erase the fallback while IndexedDB may bring back a stale slot.
    try {
      if ('indexedDB' in globalThis) await browserSlots.remove(String(slot));
      const storage = fallbackStorage();
      if (!storage) return false;
      storage.removeItem(lsKey(String(slot)));
      return clearRescue(storage,lsKey(String(slot)));
    } catch { return false; }
  };
  // a New Game keeps the old autosave: the server copies it to saves/backup/ before the first new autosave replaces it
  ui.archiveAutosave = async () => { if (!ui.autosaveOff && served()) { try { await fetch('/api/save-archive', { method: 'POST' }); } catch {} } };
}
