import { villageText } from '../core/village-name.js';
// Who has a phone, who they would text, what state they are in (asleep, at work, free), how helpful their
// persona makes them, and a small, contract-first way to change someone's plans. Reads ctx.lives and
// ctx.minds when they are real (both may be stubs) and falls back to the npc module's own data:
// households = people sharing a home, friends = npc.friends / npc.rel, shifts = the npc's day plan.
export const PHONE_AGE = 14; // adults and older teens (14+) carry phones; younger children do not

const HELPFUL = ['kind', 'gentle', 'generous', 'cheerful', 'careful', 'good-natured', 'goodnatured', 'warm', 'caring', 'altruistic', 'extrovert', 'dutiful', 'nosy'];
const UNHELPFUL = ['grumpy', 'self-centred', 'selfcentred', 'selfish', 'impatient', 'shy', 'introvert', 'aloof', 'cold'];
// institutions that can send texts and ring people (they have a phone, not a body)
export const INSTITUTIONS = { get school() { return villageText('Merrowby Academy office'); }, hospital: 'St Agnes Hospital', get control() { return villageText('Merrowby Control (999)'); } };
const CRITICAL = new Set(['nurse', 'nurseNight', 'doctor', 'police', 'policeNight', 'firefighter', 'paramedic']);

export function hash(s) { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
export const roll = (key) => (hash(key) % 100000) / 100000; // deterministic 0..1 per key

export function blockAt(plan, hour) { if (!plan || !plan.length) return null; const h = ((hour % 24) + 24) % 24; for (const b of plan) if (h >= b.s && h < b.e) return b; return plan[plan.length - 1]; }

export class People {
  constructor(ctx) { this.ctx = ctx; this._fam = new Map(); }
  get list() { return this.ctx.npcs?.list || []; }
  npc(id) { if (!id) return null; if (typeof id === 'object') { if (id.position || !id.id) return id; id = id.id; } return this.ctx.npcs?.get?.(id) || null; } // accepts handles, ids, or LIVES kin records {id, rel}
  name(id) { if (id === 'player') return this.ctx.player?.name || 'you'; if (INSTITUTIONS[id]) return INSTITUTIONS[id]; const n = this.npc(id); return n?.name || String(id); }
  first(id) { if (id === 'player') return 'you'; const n = this.npc(id); return n?.first || n?.name?.split(' ')[0] || String(id); }
  has(id) { if (id === 'player' || INSTITUTIONS[id]) return true; const n = this.npc(id); return !!n && (n.role !== 'story'||n.id==='nell') && !n.life?.dead && !n.despawned && (n.age ?? 30) >= PHONE_AGE; }
  adult(n) { return n && (n.age ?? 30) >= 18; }
  // ── family: lives first, then a shared home ──────────────────────────────
  household(id) {
    const lv = this.ctx.lives, n = this.npc(id); if (!n) return [];
    try { if (lv && !lv.stub && lv.household) { const h = lv.household(n.id); const m = Array.isArray(h) ? h : h?.members; if (Array.isArray(m) && m.length) return m.map((x) => this.npc(x)).filter(Boolean); } } catch {}
    if (!n.home) return [n];
    let fam = this._fam.get(n.home); if (!fam) { fam = this.list.filter((p) => p.home === n.home && p.role !== 'story'); this._fam.set(n.home, fam); }
    return fam;
  }
  family(id) {
    const lv = this.ctx.lives, n = this.npc(id); if (!n) return [];
    try { if (lv && !lv.stub && lv.family) { const f = lv.family(n.id); if (Array.isArray(f) && f.length) return f.map((x) => this.npc(x)).filter((p) => p && p !== n); } } catch {}
    const sur = n.name?.split(' ').slice(1).join(' ');
    return this.household(n).filter((p) => p !== n && (!sur || p.name.endsWith(sur) || this.adult(p)));
  }
  // grown-ups who look after this child (parents first)
  carers(childId) {
    const c = this.npc(childId); if (!c) return [];
    return this.household(c).filter((p) => p !== c && this.adult(p) && (p.age ?? 30) - (c.age ?? 8) >= 16).sort((a, b) => (a.age ?? 0) - (b.age ?? 0));
  }
  dependants(id) {
    const lv = this.ctx.lives, n = this.npc(id);
    try { if (lv && !lv.stub && lv.dependants) { const d = lv.dependants(n?.id ?? id); if (Array.isArray(d)) return d.map((x) => this.npc(x)).filter(Boolean); } } catch {}
    return this.household(n).filter((p) => p !== n && (p.age ?? 30) < 16);
  }
  // ── friends: minds relationships, then the npc module's own ────────────────
  closeness(a, b) {
    const m = this.ctx.minds; try { if (m && !m.stub && m.closeness) { const c = m.closeness(a, b); if (Number.isFinite(c)) return c; } } catch {}
    const A = this.npc(a), B = this.npc(b); if (!A || !B) return 0;
    if (A.home && A.home === B.home) return 0.9;
    const r = A.rel?.get?.(B.id); const v = typeof r === 'number' ? r : r?.score ?? r?.affinity ?? null;
    if (v != null) return Math.max(0, Math.min(1, v > 1 ? v / 100 : v));
    return A.friends?.some((f) => (f.id ?? f) === B.id) ? 0.6 : 0;
  }
  friends(id) {
    const n = this.npc(id); if (!n) return [];
    const m = this.ctx.minds; const out = new Map();
    try {
      const rel = m && !m.stub && m.fact ? m.fact(n.id, 'relationships') : null;
      if (rel && typeof rel === 'object') for (const [k, r] of Object.entries(rel)) { const p = this.npc(k); if (p) out.set(p, r?.closeness ?? 0.5); }
    } catch {}
    for (const f of n.friends || []) { const p = this.npc(f.id ?? f); if (p && !out.has(p)) out.set(p, this.closeness(n, p)); }
    if (n.rel?.forEach) n.rel.forEach((r, k) => { const p = this.npc(k); if (p && !out.has(p)) { const c = this.closeness(n, p); if (c > 0.35) out.set(p, c); } });
    return [...out.entries()].filter(([p]) => p !== n && this.has(p)).sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }
  contacts(id) {
    if (id === 'player') return null; // the player's contacts live in the phones module
    const seen = new Set(), out = [];
    for (const p of [...this.family(id), ...this.friends(id)]) if (p && !seen.has(p.id) && this.has(p)) { seen.add(p.id); out.push(p); }
    return out;
  }
  // Next of kin for a hospital call: an adult in the household, then family, then the closest friend.
  nextOfKin(id) {
    const n = this.npc(id); if (!n) return [];
    const lv = this.ctx.lives; let rels = null;
    try { if (lv && !lv.stub && lv.family) { const f = lv.family(n.id); if (Array.isArray(f)) rels = new Map(f.map((r) => [r.id ?? r, r.rel || ''])); } } catch {}
    const rank = (p) => { const r = rels?.get(p.id) || ''; return r === 'partner' ? 0 : r === 'parent' ? 1 : r === 'child' ? 2 : r ? 3 : 4; };
    const hh = this.household(n).filter((p) => p !== n && this.adult(p) && this.has(p)).sort((a, b) => rank(a) - rank(b));
    const fam = this.family(n).filter((p) => this.adult(p) && this.has(p) && !hh.includes(p));
    return [...hh, ...fam, ...this.friends(n).filter((p) => this.adult(p) && !hh.includes(p) && !fam.includes(p))].slice(0, 3);
  }
  // ── state ─────────────────────────────────────────────────────────────────
  block(id, hour) { const n = this.npc(id); return n ? blockAt(n.plan, hour ?? this.ctx.time.hour) : null; }
  status(id) {
    const n = this.npc(id); if (!n) return { activity: 'unknown' };
    const lv = this.ctx.lives; try { if (lv && !lv.stub && lv.status) { const s = lv.status(n.id); if (s) return s; } } catch {}
    const b = this.block(n); return { activity: b?.kind || 'idle', place: b?.place || null, onShift: b?.kind === 'work' };
  }
  asleep(id) {
    const n=this.npc(id),h=this.ctx.time.hour;
    if(n?.id==='nell'&&!n.plan&&!n.talkingToPlayer&&!n._promise&&(h<7||h>=23))return true;
    const s = this.status(id); return s.activity === 'sleep' || s.activity === 'asleep' || s.activity === 'bed';
  }
  atWork(id) { const s = this.status(id); return !!s.onShift || s.activity === 'work'; }
  critical(id) { const n = this.npc(id); return !!n && CRITICAL.has(n.jobKey); }
  // when this person's shift (or current block) ends, in game hours from now (Infinity if not working)
  shiftLeft(id) {
    const n = this.npc(id); if (!n?.plan || !this.atWork(n)) return 0;
    const h = this.ctx.time.hour; let end = h, i = n.plan.findIndex((b) => h >= b.s && h < b.e);
    while (i >= 0 && i < n.plan.length && n.plan[i].kind === 'work') { end = n.plan[i].e; i++; }
    return Math.max(0, end - h);
  }
  traits(id) {
    const n = this.npc(id); if (!n) return [];
    const m = this.ctx.minds; try { if (m && !m.stub && m.file) { const p = m.file(n.id)?.persona; const t = p?.traits || p?.temperament; if (Array.isArray(t) && t.length) return t.map((x) => String(x).toLowerCase()); } } catch {}
    return (n.traits || []).map((x) => String(x).toLowerCase());
  }
  // -0.35..+0.35: how much this person's persona leans towards helping / stepping in
  helpfulness(id) { const t = this.traits(id); let s = 0; for (const x of t) { if (HELPFUL.some((k) => x.includes(k))) s += 0.15; if (UNHELPFUL.some((k) => x.includes(k))) s -= 0.15; } return Math.max(-0.35, Math.min(0.35, s)); }
  pos(id) { if (id === 'player') return this.ctx.player?.position || null; const n = this.npc(id); return n?.position || null; }
  dist(a, b) { const p = this.pos(a), q = b?.x != null ? b : this.pos(b); return p && q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity; }
  visible(n) { return n && !n.hidden && !n.inside && !n.onBus && n.object3D?.visible !== false; }
  // ── changing plans (LIVES owns routines: use its API when present, else patch the npc's day plan) ──
  divert(id, kind, place, hours, why) {
    const n = this.npc(id); if (!n) return false; const h = this.ctx.time.hour, h1 = Math.min(23.9, h + hours);
    const lv = this.ctx.lives;
    try { if (lv && !lv.stub && typeof lv.divert === 'function') { const r = lv.divert(n.id, { kind, place, until: h1, reason: why }); if (r !== false) return true; } } catch {}
    if (!n.plan || h1 <= h + 0.05) return false;
    n.plan = patch(n.plan, h + 0.02, h1, kind, place, why);
    if (n.override && !n.override.hidden) { /* a story/override task keeps them; the plan applies after */ }
    return true;
  }
  // several blocks back to back from now: [[kind, place, hours], ...]
  divertSeq(id, seq, why) {
    const n = this.npc(id); if (!n) return false; let h = this.ctx.time.hour + 0.02;
    const lv = this.ctx.lives;
    try { if (lv && !lv.stub && typeof lv.divert === 'function') { let ok = true; for (const [kind, place, hrs] of seq) { const r = lv.divert(n.id, { kind, place, from: h, until: Math.min(23.9, h + hrs), reason: why }); if (r === false) ok = false; h += hrs; } if (ok) return true; h = this.ctx.time.hour + 0.02; } } catch {}
    if (!n.plan) return false;
    for (const [kind, place, hrs] of seq) { const h1 = Math.min(23.9, h + hrs); if (h1 > h + 0.05) n.plan = patch(n.plan, h, h1, kind, place, why); h = h1; }
    return true;
  }
  remember(id, text, o = {}) {
    if (!id || id === 'player') return; const m = this.ctx.minds;
    try { if (m && !m.stub && m.add) { m.add(id, { text, priority: o.priority || 'low', kind: o.kind || 'phone', about: o.about || [], valence: o.valence ?? 0, source: 'phone' }); return; } } catch {}
    try { this.ctx.npcs?.remember?.(id, text); } catch {}
  }
  // show it: phone in hand (text) or at the ear (call), for a few sim seconds; a bubble when near the player
  show(id, call = false, line = null) {
    const n = this.npc(id); if (!n || !this.visible(n)) return;
    n.onPhone = true; n.phoneCall = call; n.phoneT = call ? 7 : 4.5;
    if (line && this.dist('player', n) < 32) { try { n.say?.(line, call ? 4 : 3); } catch {} }
  }
}

// Same shape as npc/schedule.js patchPlan (kept local: modules talk through ctx, not each other's files).
function patch(plan, h0, h1, kind, place, why) {
  const out = [];
  for (const b of plan) { if (b.e <= h0 || b.s >= h1) { out.push(b); continue; } if (b.s < h0) out.push({ ...b, e: h0 }); if (b.e > h1) out.push({ ...b, s: h1 }); }
  out.push({ s: h0, e: h1, kind, place, nudged: true, phone: why || true });
  out.sort((a, b) => a.s - b.s); return out;
}
