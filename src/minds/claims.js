// Over-claiming: people round themselves up (the proud, the self-centred, the show-offs) or down (the shy).
// `claim(npc, actual)` → what they'd SAY, plus a fact so people who know better can call it out.
//   claim(npc, 8, { template: 'I did {n} laps' })  → { say: 'I did 12 laps', claimed: 12, actual: 8, inflated: true, fact: {...} }
//   callout(byId, claim)                           → { say: 'Twelve? You managed eight, Dennis.' } or null (they don't know better)
// Bounded: never more than x1.8 or less than x0.8; strings only get a qualifier; nothing is ever stored as true.
const has = (n, t) => n?.traits?.includes(t);
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n) => (Number.isInteger(n) && n >= 0 && n < WORDS.length ? WORDS[n] : String(n));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// how boastful (+) or modest (-) this person is, about -0.6 .. 1
export function boast(n) {
  const p = n?.persona || {}; let s = 0;
  if (has(n, 'proud')) s += 0.5; if (has(n, 'gossip')) s += 0.05; if (has(n, 'funny')) s += 0.05; if (has(n, 'blunt')) s += 0.05;
  if (p.temperament === 'self-centred') s += 0.3; if (p.temperament === 'hot-headed') s += 0.1; if (p.social === 'extrovert') s += 0.15; else if (p.social === 'introvert') s -= 0.15;
  if (has(n, 'shy')) s -= 0.5; if (p.temperament === 'gentle' || p.temperament === 'anxious') s -= 0.15; if (has(n, 'careful') || has(n, 'sceptical') || p.outlook === 'logical') s -= 0.2;
  return Math.max(-0.6, Math.min(1, s));
}

export class Claims {
  constructor(M) { this.M = M; this.recent = []; this.n = 1; }
  claim(npcOrId, actual, o = {}) {
    const M = this.M, n = M.npc(npcOrId); if (!n) return null;
    const b = boast(n), r = M.rnd(); let factor = 1;
    if (b >= 0.45) factor = 1.3 + 0.5 * r; else if (b >= 0.25) factor = 1.1 + 0.2 * r; else if (b <= -0.3) factor = 0.8 + 0.1 * r;
    factor = Math.max(0.8, Math.min(1.8, factor));
    let claimed = actual, say;
    if (typeof actual === 'number' && Number.isFinite(actual)) {
      if (factor > 1) { claimed = actual * factor; claimed = claimed >= 20 ? Math.round(claimed / 5) * 5 : Math.round(claimed); if (claimed <= actual) claimed = actual + 1; }
      else if (factor < 1) { claimed = Math.round(actual * factor); if (claimed >= actual) claimed = actual - 1; claimed = Math.max(0, claimed); }
      const num = o.words !== false && Number.isInteger(claimed) && claimed <= 12 ? word(claimed) : String(claimed);
      say = o.template ? o.template.replace(/\{n\}/g, num) : num;
    } else { // text: boasters add a qualifier, the modest hedge
      const s = String(actual); say = b >= 0.25 ? (/^(almost|nearly|just about)\b/i.test(s) ? s.replace(/^(almost|nearly|just about)/i, 'all but') : `practically ${s}`) : b <= -0.3 ? `sort of ${s}` : s; claimed = say; factor = b >= 0.25 ? 1.2 : b <= -0.3 ? 0.9 : 1;
    }
    const inflated = factor > 1, deflated = factor < 1;
    const fact = { id: `c${this.n++}`, who: n.id, claimed, actual, inflated, deflated, what: o.what || null, text: `${n.first} said ${typeof claimed === 'number' ? word(claimed) : claimed} but it's really ${typeof actual === 'number' ? word(actual) : actual}` };
    this.recent.push(fact); if (this.recent.length > 40) this.recent.shift();
    if (inflated || deflated) M.ctx.bus.emit('minds:claim', { npc: n.id, claimed, actual, inflated });
    return { say, claimed, actual, inflated, deflated, factor: +factor.toFixed(2), boast: +b.toFixed(2), fact };
  }
  // someone who knows better (closer than an acquaintance) calls an inflated claim out; the boaster is a little embarrassed
  callout(byId, claim, { memory = true } = {}) {
    const M = this.M, f = claim?.fact || claim, by = M.npc(byId), who = f && M.npc(f.who); if (!by || !who || !f.inflated || by === who) return null;
    if (M.closeness(by, who) < 0.2) return null;
    const a = typeof f.actual === 'number' ? word(f.actual) : f.actual, c = typeof f.claimed === 'number' ? word(f.claimed) : f.claimed;
    const say = by.persona?.temperament === 'gentle' || by.persona?.temperament === 'good-natured' ? `${cap(String(c))}? I thought it was more like ${a}, ${who.first}.` : `${cap(String(c))}? You managed ${a}, ${who.first}.`;
    if (memory) { M.add(who.id, { kind: 'talk', text: `${by.first} called me out on rounding things up. Fair enough.`, about: [by.id], valence: -0.2, priority: 'low' }, { quiet: true }); M.sys?.social?.bond(who, by, -0.5); }
    return { say, by: by.id, who: who.id, fact: f };
  }
}
