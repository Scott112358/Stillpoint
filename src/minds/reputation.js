// Fame and reputation, read straight off the memory files: how many people carry a memory about someone
// (high counts fully, low a third, idle sightings barely), and how those memories feel (valence),
// blended with how people who've actually met them feel. Cached; recomputed at most every 2 real seconds.
const TRIVIAL = new Set(['seen', 'routine', 'work', 'chat']);

export class Reputation {
  constructor(M) { this.M = M; this.cache = new Map(); this.dirty = true; this.t = 0; }
  get(subject) {
    const now = performance.now();
    if (this.dirty || now - this.t > 2000) { this.cache.clear(); this.dirty = false; this.t = now; }
    let r = this.cache.get(subject); if (!r) { r = this.compute(subject); this.cache.set(subject, r); }
    return r;
  }
  compute(subject) {
    const M = this.M; let W = 0, V = 0, VW = 0; const known = [];
    let pop = 0;
    for (const f of M.files.values()) {
      pop++; if (f.id === subject) continue;
      let w = 0, v = 0, vw = 0;
      for (const m of f.mems) {
        if (!m.about.includes(subject)) continue;
        const mw = TRIVIAL.has(m.kind) ? 0.08 : m.priority === 'high' ? 1 : 0.35;
        if (mw > w) w = mw; v += m.valence * mw; vw += mw;
      }
      for (const g of f.gists) if (g.about.includes(subject)) { const gw = g.priority === 'high' ? 0.8 : 0.25; if (gw > w) w = gw; v += g.valence * gw; vw += gw; }
      if (subject === 'player') { const n = M.npc(f.id); if (n?.metPlayer) { const rw = 0.5; v += (n.relationshipWithPlayer / 100) * rw; vw += rw; if (w < 0.3) w = 0.3; } }
      if (w > 0) { W += w; known.push(f.id); V += (vw ? v / vw : 0) * w; VW += w; }
    }
    const fame = 1 - Math.exp(-W / Math.max(6, 0.25 * pop));
    const warmth = VW ? Math.max(-1, Math.min(1, V / VW)) : 0;
    return { fame: +fame.toFixed(3), warmth: +warmth.toFixed(3), known, weight: +W.toFixed(2) };
  }
}
