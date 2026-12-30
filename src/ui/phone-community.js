import { villageHTML } from '../core/village-name.js';
// The phone's Community app (the "Merrowby Community" group chat, TOWN builder's ui/phone-group.js mounted into the
// phone's view) and the Diary app (ctx.diary.open: the full journal panel). Community is a LIVE screen (the town keeps
// talking; the group chat marks itself read while open); its badge is ctx.town.chat.unread(), refreshed on town:chat.
import { mountGroupChat } from './phone-group.js';
import { esc } from './phone-kit.js';

export function createCommunityApp(ctx, K) {
  let mounted = null;
  const town = () => (ctx.town && !ctx.town.stub ? ctx.town : null);
  const unread = () => { try { return town()?.chat?.unread?.() || 0; } catch { return 0; } };
  ctx.bus?.on?.('town:chat', () => { if (K.S.open && K.S.screen === 'home') K.render(); }); // the badge and the notification line
  function render() {
    if (mounted && K.view.contains(mounted.el)) return; // already there: it updates itself
    leave(); K.view.innerHTML = '';
    if (!town()) { K.view.innerHTML = K.bar('Community') + '<div class="ph-empty">No signal from the town chat.</div>'; return; }
    try { mounted = mountGroupChat(K.view, ctx, { onClose: () => K.go('home') }); K.stats.community = (K.stats.community || 0) + 1; }
    catch (e) { console.warn('[phone] community', e); mounted = null; K.view.innerHTML = K.bar('Community') + '<div class="ph-empty">The town chat won\'t load.</div>'; }
  }
  function leave() { if (!mounted) return; try { mounted.destroy(); } catch (e) { console.warn('[phone] community destroy', e); } mounted = null; }
  // the newest unread post, as a home-screen note
  function note() {
    const n = unread(); if (!n) return '';
    let m = null; try { m = town()?.chat?.list?.(5)?.filter((x) => x.from !== 'player').pop(); } catch {} if (!m) return '';
    const who = m.from === 'council' ? 'Town Council' : (m.name || '').split(' ')[0];
    return `<div class="ph-note ph-note-town" data-go="community"><small>${n > 1 ? `${n} new` : 'new'}</small><b>${villageHTML()} Community</b><span>${esc(who ? `${who}: ` : '')}${esc(m.text)}</span></div>`;
  }
  function openDiary() {
    if (!ctx.diary?.open) { ctx.ui?.toast?.('The diary isn\'t here yet.', { secs: 2.5 }); return; }
    K.close(); // one modal at a time
    try { ctx.diary.open(); } catch (e) { console.warn('[phone] diary', e); }
  }
  return { render, leave, unread, note, openDiary, get mounted() { return mounted; }, hasTown: () => !!town(), hasDiary: () => !!ctx.diary?.open };
}
