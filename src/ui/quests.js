import {deferredPub} from '../phones/meeting-hazards.js';
// Which quest you are following. Every active quest has a marker on the map, but only one is "followed": it turns gold
// (a star, on the big map, the minimap and in the world), and the top-left tracker shows it. You choose it from the map's
// Quests tab, the phone's Quests app or the Journal. Until you choose (or when yours ends) it is the first active quest.
//   ui.trackedQuest()       the quest you're following (or null)
//   ui.setTrackedQuest(id)  follow it (emits ui:questTracked {id})
//   ui.questStep(q)         what to do next, in words
//   ui.questWhere(q)        "120 m away" / "Close by" / null when the quest has no place marked
//   ui.questUnseen()        active quests you haven't looked at yet (the badge); ui.markQuestsSeen()
//   ui.openQuests(opts)     opens the map on its Quests tab ({focus: questId} centres on it); false when another modal or a cutscene is up
import {clock} from '../npc/promises-parse.js';

function pubAppointment(ctx){
  if(deferredPub(ctx))return 'Pub plans cancelled · try another evening';
  const r=ctx.phones?.plans?.openFor?.('nell')?.find(p=>p.kind==='meet'&&p.place?.id==='pub');
  if(!r||!Number.isFinite(r.at))return;
  const h=(r.at%86400)/3600;
  if(h<18||h>=23.5)return;
  if(r.state==='met')return 'Talk to Nell at The Stopped Clock';
  const day=Math.floor(r.at/86400)-Math.floor(ctx.time.worldSeconds/86400);
  const when=day<=0?'':day===1?' tomorrow':' in '+day+' days';
  return 'Meet Nell at The Stopped Clock'+when+' · '+clock(r.at);
}

export const QUEST_KINDS = { main: 'Main story', mystery: 'Mystery', side: 'Side quest', moment: 'A moment' };

export function createQuestTrack(ctx, ui) {
  let chosen = null; const seen = new Set();
  const live = () => (ui.quests?.() || []).filter((q) => q.state === 'active');
  ui.trackedQuest = () => { const a = live(); return a.find((q) => q.id === chosen) || a[0] || null; };
  ui.setTrackedQuest = (id) => { chosen = id || null; ctx.bus.emit('ui:questTracked', { id: chosen }); };
  ui.questStep = (q) => {
    if(q?.id==='nell_pub'&&q.state==='active'){
      const appointment=pubAppointment(ctx);
      if(appointment)return appointment;
    }
    const s = (q?.steps || []).find((x) => !x.done); return s?.text || q?.desc || ''; };
  ui.questWhere = (q) => {
    const p = ctx.player?.position; if (!q?.marker || !p) return null;
    const d = Math.hypot(q.marker.x - p.x, q.marker.z - p.z);
    return d < 8 ? 'Close by' : d >= 1000 ? `${(d / 1000).toFixed(1)} km away` : `${Math.round(d / 10) * 10} m away`;
  };
  ui.questUnseen = () => live().filter((q) => !seen.has(q.id)).length;
  ui.markQuestsSeen = () => { for (const q of live()) seen.add(q.id); };
  ui.openQuests = (opts = {}) => {
    if (ui.storyQuests === false) return false;
    if (ui.openPanelName === 'map') { ctx.audio?.play('click'); ui.mapView?.setTab('quests'); return true; }
    // the tracker and the toasts can be clicked at any moment: not over another modal, a hard panel (menu, settings) or a cutscene
    if (ui.titleOpen || ui.hardModal || ui.overlayOpen?.() || ui.inCutscene?.()) return false;
    ctx.audio?.play('click'); ui.openPanel?.('map', { tab: 'quests', ...opts }); return true;
  };
  ctx.bus.on('story:quest', (e) => { if (e?.id && e.state !== 'active') { seen.delete(e.id); if (chosen === e.id) chosen = null; } });
  function load(id,seenIds) {
    chosen = id || null;
    seen.clear();
    if(Array.isArray(seenIds))for(const key of seenIds)if(typeof key==='string')seen.add(key);
  }
  return { serialize: () => chosen, load, seen };
}
