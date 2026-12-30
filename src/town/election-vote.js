import { villageText } from '../core/village-name.js';
// How Merrowby votes: each person's interests (what a policy would do for them), platforms and slogans built from a
// candidate's own interests, fallback nominations, the vote itself (relationship, platform, gossip, the hustings,
// the player's endorsement, the sitting mayor's record) and the short ELECTION fact for dialogue prompts.
import { POLICIES } from './policy.js';

const OWNER_JOBS = ['shopkeeper', 'cafeowner', 'landlord', 'outfitter', 'smmanager', 'fashmanager', 'trader', 'newsagent', 'fryer', 'icecream', 'vet', 'baker'];
const CHARITY_JOBS = ['hospicemgr', 'hospicevol', 'lifeboatmgr', 'lifeboatvol'];
// what a policy change (k:v) means to this person, -1..1
export function interest(U, n, pid) {
  if (!n || n === 'player') return 0;
  const [k, v] = String(pid).split(':'); const ts = U.traits(n), age = n.age ?? 40, job = n.jobKey || '';
  const has = (...x) => x.some((t) => ts.includes(t)); const kids = (() => { try { return (U.ctx.lives?.dependants?.(n.id) || []).length > 0; } catch { return false; } })();
  const busUser = !n.life?.drives && age >= 16;
  const owner = OWNER_JOBS.includes(job);
  if(['rent','tax','pay','rates','publicPay'].includes(k)) {
    const stake=U.priorities?.profile(n).stakes[pid]||0;
    if(k!=='rates')return Math.max(-1,Math.min(1,stake));
    if(stake)return Math.max(-1,Math.min(1,stake+(v==='cut'?.25:-.3)*(owner?1:0)));
  }
  if (k === 'bus') return v === 'more' ? (busUser ? 0.5 : 0.1) + (age > 66 ? 0.2 : 0) - (has('frugal') ? 0.1 : 0) : v === 'fewer' ? (busUser ? -0.6 : 0.05) + (has('frugal') ? 0.15 : 0) : 0;
  if (k === 'library') return v === 'extended' ? (has('bookish') ? 0.6 : 0.1) + (kids ? 0.2 : 0) + (age > 66 ? 0.15 : 0) : v === 'reduced' ? (has('bookish') ? -0.8 : -0.15) - (kids ? 0.25 : 0) : 0;
  if (k === 'rates') return v === 'cut' ? (owner ? 0.65 : 0.05) - (has('kind', 'generous') ? 0.05 : 0) : v === 'raise' ? (owner ? -0.8 : 0.1) + (has('frugal') ? -0.05 : 0) : 0;
  if (k === 'market') return v === 'sunday' ? (job === 'trader' ? 0.5 : 0.15) : v === 'fewer' ? (job === 'trader' ? -0.7 : -0.15) + (has('frugal') ? 0.1 : 0) : 0;
  if (k === 'sunday') return v === 'open' ? (['outfitter', 'outfitassist', ...CHARITY_JOBS].includes(job) ? 0.4 : 0.12) - (age > 70 ? 0.1 : 0) : 0;
  if (k === 'charity') return v === 'relief' ? (CHARITY_JOBS.includes(job) ? 0.7 : 0) + (has('kind', 'generous') ? 0.25 : 0) - (owner ? 0.1 : 0) : 0;
  if (k === 'festival') return v === 'big' ? (age < 40 ? 0.3 : 0) + (has('cheerful', 'funny', 'chatty') ? 0.25 : 0) - (has('frugal', 'grumpy') ? 0.3 : 0) - (age > 70 ? 0.1 : 0) : v === 'cut' ? (has('frugal', 'grumpy') ? 0.35 : -0.05) - (age < 35 ? 0.2 : 0) : 0;
  return 0;
}
export const ALL_CHANGES = Object.entries(POLICIES).filter(([, d]) => !d.boardOnly).flatMap(([k, d]) => Object.keys(d.values).filter((v) => v !== 'normal').map((v) => `${k}:${v}`));
// a candidate's platform: the 2-3 changes they care most about (never two values of one policy)
export function platformFor(U, n, rng) {
  const sc = ALL_CHANGES.map((pid) => [pid, interest(U, n, pid) + rng() * 0.25]).sort((a, b) => b[1] - a[1]);
  const out = [], keys = new Set(); for (const [pid, s] of sc) { const k = pid.split(':')[0]; if (keys.has(k) || s < 0.1 && out.length >= 2) continue; keys.add(k); out.push(pid); if (out.length >= 3) break; }
  return out;
}
const SLOGAN = { 'rent:cap':'Homes we can afford.', 'tax:cut':'A pound a day back in your pocket.', 'tax:levy':'Let rental income support local services.', 'pay:floor':'A fair wage for every shift.', 'bus:more': 'Buses that turn up.', 'bus:fewer': 'Every penny counts.', 'library:extended': 'A library for working people.', 'library:reduced': 'Spend where it matters.', 'rates:cut': 'Back the high street.', 'rates:raise': 'Make the big shops pay.', 'market:sunday': 'Seven days of Merrowby.', 'market:fewer': 'Sensible spending.', 'sunday:open': 'Open for business.', 'charity:relief': 'Look after the ones who look after us.', 'festival:big': 'Put the fun back in Merrowby.', 'festival:cut': 'No more vanity projects.' };
export function sloganFor(platform) { return villageText(SLOGAN[platform[0]] || 'A fair deal for Merrowby.'); }
// fallback nominations: plausible people who'd stand
export function nominees(U, pool, not, rng, k = 2) {
  const fame = (id) => { try { return U.ctx.minds?.fame?.(id) || 0; } catch { return 0; } };
  const sc = [];
  for (const id of pool) {
    if (not.includes(id)) continue; const n = U.npc(id); if (!n || n.life?.dead || n.despawned || (n.age ?? 0) < 28 || n.age > 78 || U.sick(n)) continue;
    let s = rng() * 0.8 + U.social(n) * 0.9 + fame(id) * 1.2;
    for (const t of U.traits(n)) { if (['proud', 'chatty', 'stubborn', 'blunt', 'generous'].includes(t)) s += 0.45; if (['shy', 'anxious', 'dreamy'].includes(t)) s -= 0.7; }
    if (['shopkeeper', 'landlord', 'cafeowner', 'teacher', 'headteacher', 'retired', 'clerk', 'banker', 'vicar', 'doctor', 'trader'].includes(n.jobKey)) s += 0.6;
    sc.push([id, s]);
  }
  return sc.sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => id);
}
// one person's vote: index into cands (the player never votes through here)
export function scoreVote(U, E, voterId, cands, rng) {
  const n = U.npc(voterId); if (!n) return -1; const out = [];
  for (const c of cands) {
    if (c.npcId === voterId) { out.push(9); continue; }
    let s = U.aff(voterId, c.npcId) / 100 * 1.1;
    for (const pid of c.platform || []) s += interest(U, n, pid) * 0.9;
    s += (c.support || 0) * 0.08 + (E.cur.hustings?.heard?.[voterId]?.includes(c.npcId) ? (c.husk || 0) * 0.35 : 0);
    if (E.endorsed && E.endorsed === c.npcId) s += ((n.relationshipWithPlayer || 0) - 5) / 120;
    if (c.npcId === 'player') s += (E.canvassed.includes(voterId) ? 0.35 : 0) + (n.metPlayer ? 0.05 : -0.25);
    if (c.incumbent) s += E.judge(voterId);
    else s += E.T?.council?.recordScore?.(voterId, c.npcId) || 0;
    try { const mem = U.ctx.minds?.recall?.(voterId, { about: c.npcId, n: 6 }) || []; let v = 0; for (const m of mem) v += (m.valence || 0) * (m.priority === 'high' ? 1 : 0.4); s += Math.max(-0.6, Math.min(0.6, v * 0.3)); } catch {}
    s += rng() * 0.55;
    out.push(s);
  }
  let bi = -1, bs = -1e9; out.forEach((s, i) => { if (s > bs) { bs = s; bi = i; } }); return bi;
}
// "why" words for chat support posts
export function whyFor(U, n, c, neg = false) {
  const stake=U.priorities?.profile(n);
  if(!neg&&stake?.score>=.38&&c.platform?.includes(stake.lead))return stake.why(stake.lead);
  if (neg) { const w = (c.platform || []).map((pid) => [pid, interest(U, n, pid)]).sort((a, b) => a[1] - b[1])[0]; if (w && w[1] < -0.1) { const [k, v] = w[0].split(':'); return `${cap(POLICIES[k].short[v] || 'that')}? No thanks.`; } return U.aff(n.id, c.npcId) < -10 ? 'Never liked them.' : 'Do not see what they would actually change.'; }
  const best = (c.platform || []).map((pid) => [pid, interest(U, n, pid)]).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0.25) { const [k, v] = best[0].split(':'); return `${POLICIES[k].short[v] ? cap(POLICIES[k].short[v]) : 'Their plans'}, finally.`; }
  if (U.aff(n.id, c.npcId) > 30) return 'Known them years.';
  const worst = (c.platform || []).map((pid) => [pid, interest(U, n, pid)]).sort((a, b) => a[1] - b[1])[0];
  if (worst && worst[1] < -0.25) { const [k, v] = worst[0].split(':'); return `${cap(POLICIES[k].short[v] || 'that')}? No thanks.`; }
  return '';
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
