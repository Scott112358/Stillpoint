// Daily observer. Read only existing files, never recall(), rank(), create a
// mind or ask a resident about it. No dialogue or memory prose leaves here.
import { salience } from './store.js';

const topics = new Map(Object.entries({
  rescue:'a rescue', accident:'an accident', crime:'a possible offence',
  emergency:'an emergency', uncanny:'something out of the ordinary',
  argument:'an argument', rumour:'a rumour', kindness:'an act of kindness',
  fire:'a fire', wildlife:'wildlife', birds:'bird life', protest:'a protest'
}));

export function dayAccounts(files, day) {
  const groups = new Map();
  function observe(id, m, typed) {
    if ((m.lastDay ?? m.day) !== day || m.private || m.everyday || m.withheld ||
        m.corrected || m.doubted || m.legacy || m.source === 'player') return;
    const event = typed ? m.event : m.sid;
    if (!event || typeof event !== 'string' || event.length > 160 || event.startsWith('confidence/')) return;
    const topic = m.topic==='traffic' && m.version==='danger' ? 'a person in danger on the road' :
      m.topic==='traffic' && m.version==='safe' ? 'a near miss on the road' :
      m.topic==='fire' && m.version==='smoke' ? 'smoke' :
      m.kind==='crime' && ['assault','theft'].includes(m.topic)
      ? (m.topic==='theft'?'a possible theft':'a possible assault') : topics.get(m.kind) || topics.get(m.topic);
    if (!topic) return;
    const seen = typed ? m.mode === 'seen' && !m.partial : m.source === 'saw it';
    const score = Math.max(salience(m), Math.abs(m.valence || 0), seen ? .55 : 0);
    const g = groups.get(event) || {ids:new Set(), seen:new Set(), modes:new Set(), topics:new Set(), places:new Set(), versions:new Set(), score:0};
    groups.set(event, g);
    g.ids.add(id);
    if (seen) g.seen.add(id);
    if (seen && m.place) g.places.add(m.place);
    g.topics.add(topic);
    if (typed && m.version) g.versions.add(m.version);
    g.modes.add(seen ? 'direct' : m.mode === 'inferred' ? 'inference' : 'indirect');
    g.score = Math.max(g.score, score);
  }
  for (const f of files) {
    if (f.id === 'player') continue;
    for (const m of f.mems) observe(f.id, m, false);
    for (const m of f.accounts) observe(f.id, m, true);
  }
  const out = [];
  for (const [event,g] of groups) {
    const count = g.ids.size;
    if (count < 2 || g.score < .5) continue;
    // Different versions can be a correction, a partial view or a dispute.
    // A count cannot establish agreement on any particular version.
    const differs = g.versions.size>1 || g.topics.size>1 || g.places.size>1;
    const topic = differs ? 'the same incident' : [...g.topics][0];
    const direct = g.seen.size;
    const text = count+' residents recorded accounts of '+topic+'. '+
      (differs ? 'Their accounts differ in detail. ' : '')+
      (direct===count ? 'All '+count+' recorded a direct sighting.' :
        direct ? direct+' recorded a direct sighting. The other '+(count-direct)+' did not.' :
        'None recorded a direct sighting that day.');
    const place=g.places.size===1 ? [...g.places][0] : undefined;
    out.push({event, text, count, direct, place, score:g.score + Math.min(5, count)*.1 + (g.modes.size > 1 ? .3 : 0)});
  }
  return out.sort((a,b)=>b.score-a.score);
}
