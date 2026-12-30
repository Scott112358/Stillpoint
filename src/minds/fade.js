// Memory drift for the person themselves: old, unimportant memories lose detail. After ~3 days exact times blur
// ("at half six" becomes "one evening"); after ~8 days other people's names blur to "someone". Important (high)
// memories, anything keyed, and safety/promise kinds stay crisp. Each change is recorded: `orig` keeps the
// sharp wording (for the game's own bookkeeping), `drift` gets fade1 / fade2.
const KINDS = new Set(['event', 'seen', 'kindness', 'argument', 'talk', 'witness', 'gift', 'comp', 'favour', 'town', 'news']);
const SAFE = /\b(fire|999|ambulance|police|dead|died|death|hospital|rescue|crash|accident)\b/i;
const TIME = /\b(?:at |around |about )?(?:\d{1,2}[:.]\d{2}(?:\s?[ap]m)?|(?:half|quarter (?:past|to)) (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|\d+ minutes)\b/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function fadeFile(M, f, day) {
  let n = 0;
  for (const m of f.mems) {
    if (m.priority !== 'low' || m.key || !KINDS.has(m.kind) || SAFE.test(m.text)) continue;
    const important=m.about?.some(id=>id!==f.id && (id===M.npc(f.id)?.workPlace || M.closeness(f.id,id)>=.55));
    const age = (day - (m.lastDay ?? m.day))/(important?2:1), stage = (m.drift || '').includes('fade2') ? 2 : (m.drift || '').includes('fade1') ? 1 : 0;
    const want = age >= 8 ? 2 : age >= 3 ? 1 : 0; if (want <= stage) continue;
    let text = m.text, tell = m.tell;
    if (stage < 1) { const h = ((m.t % 86400) / 3600) | 0, part = h < 12 ? 'one morning' : h < 17 ? 'one afternoon' : 'one evening'; const sub = (s) => (s ? s.replace(TIME, part) : s); text = sub(text); tell = sub(tell); }
    if (want >= 2) for (const id of m.about || []) {
      if (id === 'player' || id === f.id) continue; const o = M.npc(id); if (!o?.first) continue;
      const re = new RegExp(`\\b${esc(o.first)}\\b`); if (re.test(text)) { text = text.replace(re, 'someone'); if (tell) tell = tell.replace(re, 'someone'); break; }
    }
    if (text === m.text && tell === m.tell) { m.drift = `${m.drift || ''}${m.drift ? '+' : ''}fade${want}`; continue; }
    m.orig ||= m.text; m.text = text; if (tell) m.tell = tell; m.drift = `${m.drift || ''}${m.drift ? '+' : ''}fade${want}`; n++;
  }
  if (n) f.dirty = true; return n;
}
