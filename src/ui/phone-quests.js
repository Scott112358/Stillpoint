// The phone's Quests app: the same list as the map's Quests tab. Follow picks the quest you're after (it turns gold on the
// map and a marker leads you there, see ui/quests.js); Map closes the phone and shows it on the big map.
import { esc } from './phone-kit.js';
import { QUEST_KINDS } from './quests.js';

export function createQuestsApp(ctx, K) {
  const ui = ctx.ui;
  function card(q, cur) {
    const on = q.id === cur?.id, where = ui.questWhere?.(q);
    return `<div class="pq-card${on ? ' on' : ''}"><div class="pq-top"><span class="qi">${on ? '★' : '◆'}</span><div class="tx"><b>${esc(q.title)}</b><span>${on ? 'Following' : esc(QUEST_KINDS[q.kind] || 'Quest')}${where ? ` · ${esc(where)}` : ''}</span></div></div>
      <p>${esc(ui.questStep?.(q) || '')}</p>${where ? '' : '<em>No place marked. The next step is your only clue.</em>'}
      <div class="pl-btns">${on ? '<button disabled>Following</button>' : `<button data-pq="follow" data-qid="${esc(q.id)}">Follow</button>`}${q.marker ? `<button data-pq="map" data-qid="${esc(q.id)}">Map</button>` : ''}</div></div>`;
  }
  function render() {
    ui.markQuestsSeen?.();
    const qs = ui.quests?.() || [], active = qs.filter((q) => q.state === 'active'), past = qs.filter((q) => q.state !== 'active'), cur = ui.trackedQuest?.();
    K.view.innerHTML = K.bar('Quests') + `<div class="ph-list ph-plans">${active.map((q) => card(q, cur)).join('') || '<div class="ph-empty">Nothing is asking anything of you right now. Walk. Look. Listen.</div>'}
      ${past.length ? `<div class="pl-h">Finished</div>${past.slice(0, 8).map((q) => `<div class="pl-past ${q.state === 'done' ? 'ok' : 'bad'}"><b>${esc(q.title)}</b><span></span><em>${q.state === 'done' ? 'Done' : q.state==='interrupted' ? 'Interrupted' : 'Missed'}</em></div>`).join('')}` : ''}</div>`;
  }
  function click(d) {
    if (!d.pq) return false;
    if (d.pq === 'follow') { ui.setTrackedQuest?.(d.qid); ctx.audio?.play('click'); render(); }
    else if (d.pq === 'map') { K.close(); ui.openQuests?.({ focus: d.qid }); }
    return true;
  }
  return { render, click };
}
