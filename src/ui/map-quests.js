// The big map's Quests tab: every quest you have, what to do next and how far away it is. Click one to follow it: it
// turns gold on the map and a marker leads you there (ui/quests.js holds the choice). Finished ones are listed below.
import { QUEST_KINDS } from './quests.js';
import { pal } from './mapicons.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export const QUEST_CSS = `
.sp-maptabs{display:flex;gap:4px;padding:3px;border-radius:10px;background:rgba(255,255,255,.05)}
#ui-root .sp-maptabs button{flex:1;padding:6px 0;border:0;border-radius:8px;background:none;color:rgba(243,237,226,.62);font:600 11.5px var(--sans);letter-spacing:.05em;cursor:pointer;position:relative}
#ui-root .sp-maptabs button:hover{color:#f3ede2}
#ui-root .sp-maptabs button.on{background:rgba(233,201,143,.16);color:var(--gold)}
.sp-maptabs .n{display:inline-block;min-width:15px;margin-left:5px;padding:0 4px;border-radius:999px;background:#c2593b;color:#fff;font:700 10px/15px var(--sans)}
.sp-qhint{margin:2px 2px 8px;font:400 11.5px/1.4 var(--sans);color:rgba(243,237,226,.6)}
#ui-root .sp-qrow{display:flex;gap:9px;width:100%;box-sizing:border-box;margin-bottom:6px;padding:9px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.04);color:#f3ede2;text-align:left;cursor:pointer}
#ui-root .sp-qrow:hover,#ui-root .sp-qrow.hot{background:rgba(255,255,255,.08)}
#ui-root .sp-qrow.on{border-color:var(--qon);background:rgba(255,201,60,.1)}
.sp-qrow .qi{flex:none;width:16px;text-align:center;font:400 15px/18px var(--sans);color:var(--qoff)}
.sp-qrow.on .qi{color:var(--qon)}
.sp-qrow .tx{min-width:0;flex:1}
.sp-qrow b{display:block;font:400 14.5px/1.25 var(--serif)}
.sp-qrow .k{display:block;margin-top:2px;font:600 9.5px/1.3 var(--sans);letter-spacing:.08em;text-transform:uppercase;color:rgba(243,237,226,.5)}
.sp-qrow.on .k{color:var(--qon)}
.sp-qrow .st{display:block;margin-top:4px;font:400 11.5px/1.35 var(--sans);color:rgba(243,237,226,.74)}
.sp-qrow .nowhere{display:block;margin-top:3px;font:italic 400 11px/1.3 var(--sans);color:rgba(243,237,226,.45)}
.sp-qdone{display:flex;justify-content:space-between;gap:8px;padding:5px 4px;font:400 12px/1.3 var(--sans);color:rgba(243,237,226,.5)}
.sp-qdone small{flex:none;font:600 9px/1.5 var(--sans);letter-spacing:.1em;text-transform:uppercase}
.sp-qdone.failed small{color:#e0705f}
.sp-qempty{padding:14px 4px;font:400 12.5px/1.45 var(--sans);color:rgba(243,237,226,.55)}
`;

// a change in any of these redraws the list (it runs a few times a second while the tab is open)
export const questSig = (ui) => `${ui.trackedQuest?.()?.id}|${(ui.quests?.() || []).map((q) => `${q.id}${q.state}${q.step}${ui.questStep?.(q)||''}${ui.questWhere?.(q) || ''}`).join(',')}`;

export function renderQuestList(listEl, ui, { onPick, onHot }) {
  listEl.innerHTML = '';
  const p = pal(); listEl.style.setProperty('--qon', p.questOn); listEl.style.setProperty('--qoff', p.quest);
  const qs = ui.quests?.() || [], active = qs.filter((q) => q.state === 'active'), past = qs.filter((q) => q.state !== 'active'), cur = ui.trackedQuest?.();
  if (!active.length) listEl.appendChild(el('div', 'sp-qempty', 'Nothing is asking anything of you right now. Walk. Look. Listen.'));
  else listEl.appendChild(el('div', 'sp-qhint', 'Click a quest to follow it. It turns gold, and a marker leads you there.'));
  for (const q of active) {
    const on = q.id === cur?.id, where = ui.questWhere?.(q);
    const b = el('button', 'sp-qrow' + (on ? ' on' : '')); b.dataset.q = q.id;
    b.innerHTML = `<span class="qi">${on ? '★' : '◆'}</span><span class="tx"><b>${esc(q.title)}</b><span class="k">${on ? 'Following' : esc(QUEST_KINDS[q.kind] || 'Quest')}${where ? ` · ${esc(where)}` : ''}</span><span class="st">${esc(ui.questStep?.(q) || '')}</span>${where ? '' : '<span class="nowhere">No place marked. The next step is your only clue.</span>'}</span>`;
    b.addEventListener('click', () => onPick(q));
    b.addEventListener('mouseenter', () => onHot(q.id)); b.addEventListener('mouseleave', () => onHot(null));
    listEl.appendChild(b);
  }
  if (past.length) {
    listEl.appendChild(el('h5', null, 'Finished'));
    for (const q of past.slice(0, 10)) listEl.appendChild(el('div', 'sp-qdone ' + q.state, `<span>${esc(q.title)}</span><small>${q.state === 'done' ? 'Done' : q.state==='interrupted' ? 'Interrupted' : 'Missed'}</small>`));
  }
}
