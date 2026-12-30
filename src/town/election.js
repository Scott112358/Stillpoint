import { villageName } from '../core/village-name.js';
// "Merrowby Mayor": an election about every 28 game days. nominations (2 days) → campaign (5 days: chat posts, stump
// lines face to face, candidate posters, a hustings evening at the Town Hall) → polling day (people walk to the Town
// Hall and vote, 07:00-22:00) → result (the chat, the Gazette, a moment at Clock Square) → the mayor's term, in which
// their platform becomes real policy (policy.js). Candidates: AMBITIONS calls declareCandidate; the player can stand;
// the sitting mayor usually stands again; fallback nominations fill the slate.
import { inviteCandidates, preferences } from './campaigns.js';
import { eligible } from './priorities.js';
import { hearHustings, interestInDebate } from './civic-experience.js';
import { ELECTION } from './lines-chat.js';
import { platformFor, sloganFor, nominees, scoreVote, interest, whyFor } from './election-vote.js';
import { POLICIES } from './policy.js';
import { fill } from './util.js';
import { board, canServe, countSeats, refreshSeats, resultText, savedSeats } from './election-seats.js';

export const ETUNE = { every: 28, firstDay: 3, nomDays: 2, campaignDays: 5, hustingsOn: 2, pollOpen: 7, pollClose: 22 };
const pick = (R, a) => a[Math.floor(R() * a.length)];
const CHEER = ['Hooray!', 'Well done!', 'Speech!', 'Go on!', '👏👏👏', 'About time!', 'Get in!'];
const GRUMBLE = ['Hmph.', 'We will see.', 'Give it a month.', 'Did not vote for that.', 'Here we go.'];
const TOPICAL = { bus: 'Stood at the stop for twenty minutes again this morning. We deserve better buses.', library: 'Working people cannot get to a library that shuts at five.', rates: 'Every shop on the high street is one bad month from closing. Lower the rates.', market: 'A market is the heart of a town. Let it beat on Sundays too.', sunday: 'Day-trippers come on Sundays and find half the high street shut.', charity: 'The hospice and the lifeboat shops look after all of us. Time we looked after them.', festival: 'Remember the last fete? Imagine that every fortnight.' };

export class Election {
  constructor(T) { this.T = T; this.U = T.U; this.R = T.R; this.cur = null; this.mayorRec = null; this.seats = null; this.hist = []; this.nextAt = 0; this.seq = 0; this.endorsed = null; this.canvassed = []; this.stats = { votes: 0 }; }
  init() {
    const U = this.U; if (!this.nextAt) this.nextAt = U.at(Math.max(U.day() + 1, ETUNE.firstDay), 9);
    if (!this.mayorRec) { const id = nominees(U, this.T.chat.ids, [], this.R, 1)[0]; if (id) this.mayorRec = { npcId: id, name: U.name(id), since: 0, platform: [], applied: [], term: 1 }; }
  }
  // ── contract ──
  current() {
    const c = this.cur, U = this.U; if (!c) return { phase: 'none', closesAt: null, candidates: [], nextAt: this.nextAt, mayor: this.mayor() };
    return { id: c.id, phase: c.phase, opensAt: c.opensAt, closesAt: c.closesAt, pollDay: c.pollDay, when: U.when(U.at(c.pollDay, ETUNE.pollOpen)), hustings: c.hustings ? { day: c.hustings.day, h: c.hustings.h, n: c.hustings.n } : null,
      candidates: c.candidates.map((k) => ({ npcId: k.npcId, name: k.name, slogan: k.slogan, platform: k.platform.slice(), platformText: k.platform.map((p) => this.T.policy.label(p)), via: k.via, reason:k.reason, incumbent: !!k.incumbent })),
      votes: c.phase === 'result' || c.phase === 'done' ? { ...c.votes } : null, turnout: c.turnout ?? null, winner: c.winner || null, voted: c.voted.length, playerVoted: !!c.playerVoted, endorsed: this.endorsed, mayor: this.mayor() };
  }
  nominationsOpen() { return this.cur?.phase === 'nominations'; }
  board() { return board(this); }
  mayor() { refreshSeats(this); const m = this.mayorRec; return m ? { npcId: m.npcId, name: m.name, acting: !!m.acting, since: m.since, platform: m.platform.slice(), applied: m.applied.slice(), reversed:[...(m.reversed||[])], term: m.term } : null; }
  declareCandidate(npcId, o = {}) {
    const c = this.cur, U = this.U; if (!c || c.phase !== 'nominations' || !npcId) return false;
    if (c.candidates.some((k) => k.npcId === npcId) || c.candidates.length >= (npcId === 'player' || c.candidates.some(k => k.npcId === 'player') ? 5 : 4)) return false;
    const n = U.npc(npcId); if (npcId !== 'player' && (!eligible(n)||c.declined?.includes(npcId))) return false;
    let platform = (o.platform || []).filter((p) => { const [k, v] = String(p).split(':'); return !POLICIES[k]?.boardOnly && POLICIES[k]?.values?.[v] && v !== 'normal'; }).slice(0, 3);
    if (!platform.length) platform = npcId === 'player' ? ['bus:more', 'festival:big'] : platformFor(U, n, this.R);
    const k = { npcId, name: npcId === 'player' ? 'You' : U.name(npcId), slogan: String(o.slogan || sloganFor(platform)).slice(0, 80), platform, via: o.via || (npcId === 'player' ? 'player' : 'ambition'), incumbent: npcId === this.mayorRec?.npcId, support: 0, husk: 0, at: U.now() };
    if(o.reason)k.reason=String(o.reason).slice(0,150);
    if(o.src)k.src=o.src;
    c.candidates.push(k);
    if (npcId !== 'player' && !this.T.chat.ids.includes(npcId)) this.T.chat.ids.push(npcId); // they join the chat to campaign
    if (npcId !== 'player') this.T.chat.later(npcId, fill(pick(this.R, ELECTION.declare), { slogan: k.slogan, platform: this.platformWords(k) }), 'election', 300 + this.R() * 1200, { election: c.id });
    U.remember(npcId, `Put my name down to stand for Mayor of ${villageName()}. ${k.slogan}`, { priority: 'high', valence: 0.4, tell: `${k.name} is standing for mayor` });
    this.emit(); this.T.props?.syncElection?.(this.cur);
    return true;
  }
  withdraw(npcId) {
    const c = this.cur; if (!c || !['nominations', 'campaign'].includes(c.phase)) return false;
    const i = c.candidates.findIndex((k) => k.npcId === npcId); if (i < 0) return false;
    c.candidates.splice(i, 1); if (npcId !== 'player') (c.declined ??= []).push(npcId);
    if (npcId !== 'player') this.T.chat.later(npcId, 'I\'ve decided to withdraw from the election. Thanks to everyone who backed me.', 'election', 120, { election: c.id });
    this.emit(); this.T.props?.syncElection?.(c); return true;
  }
  platformWords(k) { const l = k.platform.map((p) => this.T.policy.label(p)); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || 'a fair deal'; }
  endorse(npcId) { if (!this.cur || !['nominations', 'campaign', 'polling'].includes(this.cur.phase) || !this.cur.candidates.some((k) => k.npcId === npcId)) return false; this.endorsed = npcId; this.U.bond('player', npcId, 5); this.U.remember(npcId, 'The newcomer said in the chat they\'re backing me for mayor', { about: ['player'], valence: 0.5 }); return true; }
  // the sitting mayor's record, as this voter sees it (-0.6..0.5)
  judge(voterId) {
    const m = this.mayorRec, n = this.U.npc(voterId); if (!m || !n) return 0;
    let s = 0; for (const pid of m.applied) s += interest(this.U, n, pid) * 0.8;
    const projs = this.T.projects.hist.filter((h) => h.day >= m.since); if (projs.length) s += (projs.filter((h) => h.result === 'success' || h.result === 'triumph').length / projs.length - 0.5) * 0.3;
    for(const pid of m.reversed||[])s+=interest(this.U,n,pid)*.45-.1;
    for(const {value} of this.U.priorities?.record(n)||[])s+=Math.max(-.25,Math.min(.25,value/140));
    if (!m.applied.length && m.term > 1) s -= 0.1; // did nothing
    s += this.T.council?.recordScore?.(voterId, m.npcId) || 0;
    return Math.max(-0.6, Math.min(0.5, s));
  }
  // ── running ──
  start() {
    const U = this.U, d = U.day(); if (this.cur && !['done'].includes(this.cur.phase)) return null;
    const id = `e${++this.seq}`, open = U.hour() < 9 ? U.at(d, 9) : U.now();
    const nomEnd = U.at(d + ETUNE.nomDays, 9), pollDay = d + ETUNE.nomDays + ETUNE.campaignDays;
    this.cur = { id, phase: 'nominations', opensAt: open, closesAt: nomEnd, pollDay, candidates: [], votes: {}, voted: [], invited: [], turnout: null, winner: null, agenda: [], hustings: { day: d + ETUNE.nomDays + ETUNE.hustingsOn, h: 19, ids: [], n: 0 } };
    this.endorsed = null; this.canvassed = [];
    const add = (step, at, x = {}) => this.cur.agenda.push({ step, at: Math.max(U.now(), at), done: false, ...x });
    add('open', open); add('incumbent', open + 3600 * 2); add('nomClose', nomEnd);
    for (let k = 0; k < ETUNE.campaignDays; k++) { add('campaign', U.at(d + ETUNE.nomDays + k, 10 + this.R() * 2)); add('campaign', U.at(d + ETUNE.nomDays + k, 17.5 + this.R() * 3)); add('chatter', U.at(d + ETUNE.nomDays + k, 13 + this.R() * 3)); }
    const hd = this.cur.hustings.day; add('hustingsCall', U.at(hd, 7)); add('hustingsMid', U.at(hd, 19.7)); add('hustingsEnd', U.at(hd, 20.6));
    add('pollOpen', U.at(pollDay, 6)); add('pollClose', U.at(pollDay, ETUNE.pollClose)); add('moment', U.at(pollDay + 1, 7)); add('speech', U.at(pollDay + 1, 11)); add('applyOne', U.at(pollDay + 1, 11.4)); add('momentEnd', U.at(pollDay + 1, 11.8)); add('applyRest', U.at(pollDay + 2, 9)); add('end', U.at(pollDay + 2, 12));
    this.cur.agenda.sort((a, b) => a.at - b.at); this.emit();
    return this.current();
  }
  tick() {
    refreshSeats(this);
    const U = this.U, now = U.now(), c = this.cur;
    if (!c || c.phase === 'done') { if (now >= this.nextAt) this.start(); return; }
    let k = 0; for (const a of c.agenda) { if (a.done || a.at > now) continue; if (k++ > 3) break; a.done = true; try { this[`_${a.step}`]?.(c, a); } catch (e) { console.warn('[town] election step', a.step, e); } if (this.cur !== c) return; }
    if (c.phase === 'polling') this.watchPoll(c);
  }
  advance() { const c = this.cur; if (!c || c.phase === 'done') { this.nextAt = this.U.now(); this.start(); return this.current(); } const a = c.agenda.find((x) => !x.done); if (!a) return this.current(); if (a.step === 'pollOpen' && this.U.day() !== c.pollDay) this.rebasePoll(c); if (a.step === 'hustingsCall' && this.U.day() !== c.hustings.day) this.rebaseHustings(c); a.done = true; this[`_${a.step}`]?.(c, a); return this.current(); }
  rebaseHustings(c) { // debug: the hustings is tonight (or in a few minutes, if it's late)
    const U = this.U, H = c.hustings; H.day = U.day(); H.h = Math.max(19, Math.min(22, U.hour() + 0.4));
    for (const a of c.agenda) if (!a.done && a.step === 'hustingsMid') a.at = U.at(H.day, H.h + 0.7); else if (!a.done && a.step === 'hustingsEnd') a.at = U.at(H.day, H.h + 1.6);
    c.agenda.sort((a, b) => a.at - b.at);
  }
  rebasePoll(c) { // debug: polling day is today, closing in 3 game hours
    const U = this.U, now = U.now(); c.pollDay = U.day(); c.closeH = Math.min(23.5, U.hour() + 3);
    for (const a of c.agenda) { if (a.done) continue; if (a.step === 'pollClose') a.at = U.at(c.pollDay, c.closeH); else if (['moment', 'speech', 'applyOne', 'momentEnd', 'applyRest', 'end'].includes(a.step)) a.at = U.at(c.pollDay + ({ moment: 1, speech: 1, applyOne: 1, momentEnd: 1, applyRest: 2, end: 2 })[a.step], ({ moment: 7, speech: 11, applyOne: 11.4, momentEnd: 11.8, applyRest: 9, end: 12 })[a.step]); else a.at = now; }
    c.agenda.sort((a, b) => a.at - b.at);
  }
  setPhase(c, ph, closesAt) { c.phase = ph; if (closesAt != null) c.closesAt = closesAt; this.emit(); this.T.props?.syncElection?.(c); }
  emit() {
    const c = this.cur, U = this.U, ph = c?.phase || 'none', names = (c?.candidates || []).map((k) => (k.npcId === 'player' ? 'the newcomer' : k.name));
    const text = ph === 'nominations' ? 'Nominations opened for mayor and two councillors' : ph === 'campaign' ? `The council campaign began with ${names.join(', ')}` : ph === 'polling' ? `${villageName()} went to the polls at the Town Hall` : ph === 'result' && c.winner ? `${c.winner === 'player' ? 'The newcomer' : U.name(c.winner)} was elected Mayor of ${villageName()} (turnout ${c.turnout}%)` : null;
    U.ctx.bus.emit('town:election', { id: c?.id, phase: ph, text, npc: c?.winner && c.winner !== 'player' ? c.winner : undefined, candidates: c?.candidates.map((k) => k.npcId) || [], winner: c?.winner || null, closesAt: c?.closesAt });
  }
  post(who, key, v = {}, delay = 0) { const t = fill(pick(this.R, ELECTION[key]), v); this.T.chat.later(who, t, 'election', delay, { election: this.cur?.id }); return t; }
  _open(c) { inviteCandidates(this,c); this.post('council', 'open', { when: this.U.when(this.U.at(c.pollDay, ETUNE.pollOpen)) }); this.U.news('Nominations open for mayor and two councillors', 2); }
  _incumbent(c) { const m = this.mayorRec; if (m?.npcId === 'player') { this.T.chat.later('council', 'Nominations are open and the mayoral seat is up. Our mayor is welcome to sign the papers at the Town Hall again.', 'election', 0, { election: c.id }, true); return; } if (m && this.R() < 0.85 && !this.U.sick(this.U.npc(m.npcId))) this.declareCandidate(m.npcId, { via: 'incumbent', platform: m.platform.length ? m.platform : platformFor(this.U, this.U.npc(m.npcId), this.R) }); }
  _nomClose(c) {
    c.candidates = c.candidates.filter(k => canServe(this.U, k.npcId));
    const pool = this.U.list().filter(eligible).map(n => n.id);
    const want = 4;
    for (const id of nominees(this.U, pool, [...c.candidates.map((k) => k.npcId),...(c.declined||[])], this.R, Math.max(0, want - c.candidates.length))) this.declareCandidate(id, { via: 'fallback' });
    this.setPhase(c, 'campaign', this.U.at(c.pollDay, ETUNE.pollOpen));
    const names = c.candidates.map(k => k.npcId === 'player' ? 'the newcomer' : k.name);
    this.T.chat.later('council', `Nominations have closed. ${names.length ? 'Candidates include ' + names.join(', ') + '.' : 'Nobody is standing.'} Vote for one person at the Town Hall ${this.U.when(this.U.at(c.pollDay, ETUNE.pollOpen))}. The winner becomes mayor and the next two with votes become councillors.`, 'election', 0, { election: c.id }, true);
  }
  _campaign(c) {
    const R = this.R; for (const k of c.candidates) {
      if (k.npcId === 'player' || R() < 0.3) continue;
      const pool = ELECTION.campaign, rec = k.incumbent && this.mayorRec?.applied?.length ? `As mayor I brought in ${this.mayorRec.applied.map((p) => this.T.policy.label(p)).join(' and ')}. ` : '';
      const p0 = k.platform[(k.posts || 0) % Math.max(1, k.platform.length)], topical = p0 && TOPICAL[p0.split(':')[0]] ? TOPICAL[p0.split(':')[0]] : null;
      const t = k.reason && !(k.posts%3) ? k.reason+' '+this.platformWords(k)+'. '+k.slogan : (k.posts || 0) % 3 === 1 && topical ? `${topical} ${k.slogan}` : fill(pool[(k.posts || 0) % pool.length], { first: this.U.first(k.npcId), platform: this.platformWords(k), slogan: k.slogan });
      this.T.chat.later(k.npcId, rec && !(k.posts % 2) ? rec + t : t, 'election', R() * 1800, { election: c.id }); k.posts = (k.posts || 0) + 1; k.support += 0.3 + this.U.social(this.U.npc(k.npcId)) * 0.4;
    }
  }
  _chatter(c) { // ordinary members say who they're backing and why
    const U = this.U; for (let i = 0; i < 2; i++) {
      const who = this.T.chat.speaker(c.candidates.map((k) => k.npcId)); if (!who) return; const n = U.npc(who);
      const vi = scoreVote(U, this, who, c.candidates, this.R); const doubt = this.R() < 0.3 && c.candidates.length > 1;
      const k = doubt ? c.candidates.filter((_, j) => j !== vi)[Math.floor(this.R() * (c.candidates.length - 1))] : c.candidates[vi]; if (!k) return;
      const why = whyFor(U, n, k, doubt); this.post(who, doubt ? 'doubt' : 'support', { c: k.npcId === 'player' ? 'the newcomer' : U.first(k.npcId), why }, 300 + i * 1500);
    }
  }
  _hustingsCall(c) {
    const U = this.U, H = c.hustings; this.post('council', 'hustings', { when: 'tonight at 7' });
    const cands = c.candidates.filter((k) => k.npcId !== 'player').map((k) => [k.npcId, 1]);
    // it's their own hustings: candidates come even off a shift (someone covers; LIVES staffing fills the gap), unless ill or away
    const ids = cands.map(([id]) => id).filter((id) => { const n = U.npc(id); if (!n || U.sick(n) || (n.plan || []).some((b) => b.kind === 'away' && b.e > H.h && b.s < H.h + 1.5)) return false; const wasWork = U.blockAt(n, H.h)?.kind === 'work'; const ok = this.T.attend.divert(id, 'townhall', H.h - 0.1, H.h + 1.5, 'hustings'); if (ok && wasWork) U.remember(id, 'Left work early to speak at the hustings. Someone else covered.', { valence: 0.1 }); return ok; });
    const voters = this.T.chat.ids.filter((id) => !ids.includes(id)).map((id) => [id, 0.22 + Math.max(0, U.social(U.npc(id)) - 0.5) * 0.3]);
    const nonMembers = U.list().filter((n) => (n.age ?? 0) >= 18 && !this.T.chat.ids.includes(n.id)).map((n) => [n.id, 0.06]);
    const invited=[...voters,...nonMembers].map(([id,w])=>[id,w+interestInDebate(U,id,c.candidates)]);
    H.ids = [...ids, ...this.T.attend.gather(invited, 'townhall', H.h, H.h + 1.5, 'hustings', 26, { stagger: 0.25 })];
    U.ctx.bus.emit('town:event', { kind: 'hustings', placeId: 'townhall', startsAt: U.at(H.day, H.h), endsAt: U.at(H.day, H.h + 1.5) });
    this.T.props?.syncElection?.(c);
  }
  _hustingsMid(c) { // speeches: a line from each candidate (bubbles if you're there), scored
    const U = this.U, R = this.R;
    for (const k of c.candidates) {
      if (k.npcId === 'player') { k.husk = this.T.player?.playerNear?.('townhall') ? 0.7 : -0.5; continue; }
      const n = U.npc(k.npcId); k.husk = U.social(n) * 0.6 + (U.has(n, ['funny', 'chatty', 'proud']) ? 0.35 : 0) - (U.has(n, ['shy', 'anxious']) ? 0.4 : 0) + R() * 0.5;
      U.say(k.npcId, `${k.slogan} ${this.platformWords(k).replace(/^./, (x) => x.toUpperCase())}.`, 6);
    }
    hearHustings(U,c);
    // the candidates up on the platform, the audience in the chairs facing it
    const st = this.T.props.hustingsStage(), H = c.hustings, inHall = this.T.attend.present('townhall', H.ids || []);
    const ks = c.candidates.filter((k) => k.npcId !== 'player' && (H.ids || []).includes(k.npcId) && !U.sick(U.npc(k.npcId))), face = st?.face || (st && { x: st.x, z: st.z + 10 });
    const ov = (id, o) => { try { U.ctx.npcs?.setOverride?.(id, { ...o, townMoment: true }); return true; } catch { return false; } };
    if (st) ks.forEach((k, i) => { const x = st.x + (i - (ks.length - 1) / 2) * 1.3, z = st.z + 0.4, n = U.npc(k.npcId); ov(k.npcId, inHall.includes(k.npcId) || (n?.distCam ?? 999) > 70 ? { type: 'idle', at: { x, z }, face } : { type: 'goTo', x, z, face, direct: true }); });
    const seats = st ? (U.ctx.furniture?.seats || []).filter((q) => q.place === 'townhall').sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z)) : [];
    H.seated = []; inHall.filter((id) => !ks.some((k) => k.npcId === id)).forEach((id, i) => { const q = seats[i]; if (q && ov(id, { type: 'sit', at: { x: q.x, z: q.z }, seatY: q.seatH, face: q.rotY })) H.seated.push(id); });
    H.onStage = ks.map((k) => k.npcId);
  }
  _hustingsEnd(c) {
    c.hustings.over = true; this.T.props?.syncElection?.(c);
    for (const id of [...(c.hustings.onStage || []), ...(c.hustings.seated || [])]) { const n = this.U.npc(id); if (n?.override?.townMoment) { try { this.U.ctx.npcs.setOverride(id, null); } catch {} } }
    const U = this.U, H = c.hustings; H.n = Math.max(this.T.attend.present('townhall', H.ids).length, Math.round(H.ids.length * 0.7));
    const best = c.candidates.slice().sort((a, b) => b.husk - a.husk)[0]; const topic = POLICIES[(best?.platform[0] || 'bus:more').split(':')[0]].name.toLowerCase();
    if (best) { this.post(this.T.chat.speaker(c.candidates.map((k) => k.npcId)) || 'council', 'hustingsDone', { c: best.npcId === 'player' ? 'the newcomer' : U.first(best.npcId), topic }, 600); best.support += 0.6; }
  }
  _pollOpen(c) {
    c.candidates = c.candidates.filter(k => canServe(this.U, k.npcId));
    const U = this.U, R = this.R; this.setPhase(c, 'polling', U.at(c.pollDay, c.closeH || ETUNE.pollClose)); this.post('council', 'polling', {});
    const close = c.closeH || ETUNE.pollClose, open = Math.max(ETUNE.pollOpen, U.hour() + 0.1);
    // each voter picks a free half hour in the day; who turns out depends on age, interest and the candidates they know
    const voters = U.list().filter(eligible);
    for (const n of voters) {
      let w = 0.32 + (n.age > 55 ? 0.2 : 0) + (this.T.chat.ids.includes(n.id) ? 0.18 : 0) + (c.hustings?.heard?.[n.id]?.length ? 0.2 : 0) + (c.candidates.some((k) => U.aff(n.id, k.npcId) > 30) ? 0.12 : 0) - (n.age < 25 ? 0.12 : 0);
      const personal=U.priorities?.profile(n);
      if(personal?.score>=.38&&c.candidates.some(k=>k.platform.includes(personal.lead)))w+=.18;
      if (c.candidates.some((k) => k.npcId === n.id)) w = 1; if (R() > w) continue;
      for (let tries = 0; tries < 4; tries++) { const s = open + R() * Math.max(0.5, close - open - 0.6); if (this.T.attend.free(n.id, s - 0.3, s + 0.5)) { if (this.T.attend.divert(n.id, 'townhall', s, s + 0.4, 'vote')) c.invited.push(n.id); break; } }
    }
    preferences(this,c);
    U.ctx.bus.emit('town:event', { kind: 'polling', placeId: 'townhall', startsAt: U.at(c.pollDay, open), endsAt: U.at(c.pollDay, close) });
    this.T.props?.syncElection?.(c);
  }
  watchPoll(c) {
    if ((this._pw || 0) > this.U.now()) return; this._pw = this.U.now() + 180;
    for (const id of this.T.attend.present('townhall', c.invited)) this.vote(id);
  }
  vote(id) {
    const c = this.cur; if (!c || c.phase !== 'polling' || c.voted.includes(id)) return false;
    if(!eligible(this.U.npc(id)))return false;
    const field = c.candidates.filter(k => canServe(this.U, k.npcId));
    const k = field.find(x => x.npcId === c.preferences?.[id]) || field[scoreVote(this.U, this, id, field, this.R)];
    if(!k)return false;
    c.voted.push(id); c.votes[k.npcId] = (c.votes[k.npcId] || 0) + 1; (c.ballots = c.ballots || {})[id] = k.npcId; this.stats.votes++;
    this.U.ctx.bus.emit('town:ballot',{id});
    return true;
  }
  playerVote(npcId) { const c = this.cur; if (!c || c.phase !== 'polling' || c.playerVoted || !canServe(this.U, npcId)) return false; if (!c.candidates.some((k) => k.npcId === npcId)) return false; c.playerVoted = npcId; c.votes[npcId] = (c.votes[npcId] || 0) + 1; return true; }
  _pollClose(c) {
    this._pw = 0; this.watchPoll(c);
    const U = this.U, adults = U.list().filter(eligible).length;
    const ranked = c.candidates.filter(k => canServe(U, k.npcId));
    const seats = countSeats({ ...c, candidates: ranked }, this.R);
    const elected = seats.order.slice(0, 3).map(k => k.id);
    const w = ranked.find(k => k.npcId === elected[0]); c.winner = w?.npcId || null; c.turnout = Math.min(100, Math.round((c.voted.length + (c.playerVoted ? 1 : 0)) / Math.max(1, adults + 1) * 100));
    c.phase = 'result'; c.closesAt = U.at(c.pollDay + 1, 12); this.T.props?.syncElection?.(c);
    if (!w) {
      this.T.council?.publish('No eligible candidate received a vote. The council stays as it is.', 'result');
      this.emit(); return;
    }
    this.seats = seats;
    const name = w.npcId === 'player' ? 'the newcomer' : w.name;
    this.T.chat.later('council', fill(ELECTION.result[0], { winner: name, votes: c.votes[w.npcId] === 1 ? 'one vote' : c.votes[w.npcId] + ' votes', turnout: c.turnout }) + resultText(seats.order), 'election', 300, { election: c.id }, true);
    for (const k of ranked) if (k.npcId !== 'player' && !elected.includes(k.npcId)) this.post(k.npcId, 'loser', { winner: w.npcId === 'player' ? 'the newcomer' : U.first(w.npcId) }, 1200 + this.R() * 2000);

    const was = this.mayorRec;
    this.mayorRec = {
      npcId: w.npcId, name: w.npcId === 'player' ? 'You' : w.name, since: c.pollDay,
      platform: w.platform.slice(), applied: [],
      term: was?.npcId === w.npcId && !was.acting ? (was.term || 1) + 1 : 1,
      prior: was && (was.npcId !== w.npcId || was.acting) ? [...(was.applied || []), ...(was.prior || [])] : []
    };
    U.news(`${w.npcId === 'player' ? 'Newcomer' : w.name} elected Mayor of ${villageName()} on ${c.turnout}% turnout`, 4);
    if (w.npcId !== 'player') U.remember(w.npcId, `Elected Mayor of ${villageName()} with ${c.votes[w.npcId]} votes. Now I have to deliver: ${this.platformWords(w)}.`, { priority: 'high', valence: 0.8, tell: `${w.name} won the election and is the new mayor` });
    for (const k of ranked) if (k.npcId !== 'player' && k !== w) {
      const won = elected.includes(k.npcId);
      U.remember(k.npcId, won ? `Elected to the council with ${c.votes[k.npcId]} votes. I promised ${this.platformWords(k)}.` :
        `Missed out on a council seat with ${c.votes[k.npcId] || 0} votes.`, { priority: 'high', valence: won ? 0.6 : -0.5 });
    }
    this.emit();
  }
  _moment(c) { // the result moment at Clock Square: the winner, the candidates, supporters and anyone free nearby, late morning
    if (!c.winner) return; const U = this.U, h = U.hour(), s = h < 10.3 ? 10.6 : h + 0.3, e = s + 1.2; // (late: a debug advance, so they gather now)
    const sq = U.placePos('square'), near = (n) => sq && Math.hypot(n.position.x - sq.x, n.position.z - sq.z) < 260;
    const core = c.candidates.filter((k) => k.npcId !== 'player').map((k) => [k.npcId, k.npcId === c.winner ? 1 : 0.8]);
    const backers = c.voted.filter((id) => c.ballots?.[id] === c.winner).map((id) => [id, 0.7]);
    const rest = U.list().filter((n) => (n.age ?? 0) >= 8).map((n) => [n.id, (this.T.chat.ids.includes(n.id) ? 0.55 : 0.2) + (near(n) ? 0.3 : 0) + (c.voted.includes(n.id) ? 0.15 : 0)]);
    const seen = new Set(), cands = [...core, ...backers, ...rest].filter(([id]) => !seen.has(id) && seen.add(id));
    c.crowd = this.T.attend.gather(cands, 'square', s, e, 'result', 44, { stagger: 0.25, kids: true });
    U.ctx.bus.emit('town:event', { kind: 'result', placeId: 'square', startsAt: U.at(U.day(), s), endsAt: U.at(U.day(), e) });
    this.T.props?.syncElection?.(c);
  }
  _speech(c) { // the winner speaks from the platform; whoever came gathers round to listen, cheer or grumble
    const w = c.candidates.find((k) => k.npcId === c.winner); if (!w || !canServe(this.U, w.npcId)) return; const U = this.U;
    const st = this.T.props.resultStage(); if (!st) return; const at = { x: st.x - 3.4, z: st.z + 0.4 }; // beside the platform's steps, so the banner stays in view
    const place = (id, x, z, face) => { const n = U.npc(id); if (!n) return false; const far = (n.distCam ?? 999) > 70; try { U.ctx.npcs?.setOverride?.(id, far ? { type: 'idle', at: { x, z }, face, townMoment: true } : { type: 'goTo', x, z, face, townMoment: true }); return true; } catch { return false; } };
    const here = this.T.attend.present('square', c.crowd || []).filter((id) => id !== w.npcId);
    const lines = w.platform.map((pid) => this.T.policy.label(pid));
    c.speechLines = w.npcId === 'player' ? [] : [fill(pick(this.R, ELECTION.winnerSpeech), { first: lines[0] || 'a fair deal for everyone' }), ...(lines[1] ? [`And yes: ${lines.slice(1).join(' and ')}. I said it, I meant it.`] : []), c.candidates.length > 1 ? 'To everyone who did not vote for me: I am your mayor too.' : `Right. Let us get on with it, ${villageName()}!`];
    if (w.npcId !== 'player') { place(w.npcId, at.x, at.z, { x: at.x, z: at.z + 10 }); c.speechText = c.speechLines[0]; this.T.chat.later(w.npcId, c.speechLines.join(' '), 'election', 0, { election: c.id }); U.say(w.npcId, c.speechText, 9); }
    // rows in a half ring in front of the platform, facing it
    here.slice(0, 40).forEach((id, i) => { const row = Math.floor(i / 9), k = i % 9, a = Math.PI * (0.12 + 0.76 * (k / 8)), r = 3.4 + row * 1.5 + (k % 2) * 0.35; place(id, at.x + Math.cos(a) * r * 1.15, at.z + 0.6 + Math.sin(a) * r, at); });
    c.gathered = here.slice(0, 40); c.show = { i: 1, t: performance.now() };
    this.cheer(c, 3);
  }
  // some of the crowd react: the winner's backers cheer, the other side grumbles
  cheer(c, n = 2) {
    const U = this.U, ids = (c.gathered || []).slice().sort(() => this.R() - 0.5).slice(0, n);
    for (const id of ids) { let v = c.ballots?.[id]; if (!v) { const i = scoreVote(U, this, id, c.candidates, () => 0.5); v = c.candidates[i]?.npcId; } U.say(id, pick(this.R, v === c.winner ? CHEER : GRUMBLE), 4); }
  }
  // while the moment (or the hustings) is on and you're there: the next line every few seconds, and the crowd reacting
  perform(P) {
    const c = this.cur, U = this.U, now = performance.now(); if (!c || !P) return;
    if (c.phase === 'result' && c.speechLines?.length && c.show) {
      const n = U.npc(c.winner); if (!n || Math.hypot(n.position.x - P.x, n.position.z - P.z) > 50 || now - c.show.t < 6500) return;
      c.show.t = now; const line = c.speechLines[c.show.i % c.speechLines.length]; c.show.i++; U.say(c.winner, line, 8); this.cheer(c, 2 + (c.show.i % 2));
      return;
    }
    const H = c.hustings; if (c.phase !== 'campaign' || !H || H.day !== U.day() || U.hour() < H.h || U.hour() > H.h + 1.5 || !this.T.player.near('townhall')) return;
    if (now - (H.t || 0) < 7000) return; H.t = now; const ks = c.candidates.filter((k) => k.npcId !== 'player'); if (!ks.length) return;
    H.i = (H.i || 0) + 1; const k = ks[H.i % ks.length];
    const lines = [`${k.slogan} ${this.platformWords(k).replace(/^./, (x) => x.toUpperCase())}.`, k.reason || TOPICAL[k.platform[0]?.split(':')[0]] || k.slogan, k.incumbent ? 'I have kept this town ticking. Let me finish the job.' : `${villageName()} deserves better than more of the same.`];
    U.say(k.npcId, lines[Math.floor(H.i / ks.length) % lines.length], 7);
    const aud = (H.ids || []).filter((id) => !c.candidates.some((x) => x.npcId === id) && U.npc(id)?.at === 'townhall'); const a = aud[Math.floor(this.R() * aud.length)];
    if (a) U.say(a, pick(this.R, ['Hear, hear!', 'What about the buses?', 'And who pays for that?', 'Rubbish!', 'Well said.', 'Answer the question!']), 4);
  }
  _momentEnd(c) { c.momentDone = true; this.T.props?.syncElection?.(c); for (const id of [c.winner, ...(c.gathered || [])]) { const n = this.U.npc(id); if (n?.override?.townMoment) { try { this.U.ctx.npcs.setOverride(id, null); } catch {} } } c.speechText = null; c.speechLines = null; }
  _applyOne(c) { this.applyPlatform(c, 1); }
  _applyRest(c) { this.applyPlatform(c, 3); }
  applyPlatform(c, upto) {
    const m = this.mayorRec; if (!m || m.acting || !canServe(this.U, m.npcId) || m.npcId !== c.winner) return;
    this.repeal(m);
    for (const pid of m.platform) {
      if (m.applied.length >= upto) break; if (m.applied.includes(pid)||m.reversed?.includes(pid)) continue;
      const [k, v] = pid.split(':'); if (POLICIES[k]?.boardOnly) continue;
      if (this.T.policy.set(k, v, m.npcId, 'the mayor\'s platform')) { m.applied.push(pid); this.post(m.npcId === 'player' ? 'council' : m.npcId, 'policy', { text: this.T.policy.describe(k, v) }, 60); this.T.reactPolicy?.(k, v); } else m.applied.push(pid);
    }
  }
  // the new mayor's platform replaces the old one: the predecessor's changes go back to normal unless the new platform sets that policy
  repeal(m) {
    const keep = new Set((m.platform || []).map((p) => p.split(':')[0])), P = this.T.policy;
    for (const pid of m.prior || []) { const [k, v] = pid.split(':'); if (POLICIES[k]?.boardOnly || keep.has(k) || P.get(k) !== v) continue; if (P.set(k, 'normal', m.npcId, 'replaced by the new mayor')) { this.post(m.npcId === 'player' ? 'council' : m.npcId, 'policy', { text: `${P.describe(k, 'normal')} (${P.label(pid)} is repealed)` }, 60); this.T.reactPolicy?.(k, v, true); } }
    m.prior = [];
  }
  _end(c) { this.setPhase(c, 'done'); this.hist.push({ id: c.id, day: c.pollDay, winner: c.winner, votes: { ...c.votes }, turnout: c.turnout, candidates: c.candidates.map((k) => ({ npcId: k.npcId, name: k.name, slogan: k.slogan, reason:k.reason, platform: k.platform })) }); if (this.hist.length > 12) this.hist.shift(); this.nextAt = this.U.at(c.pollDay - ETUNE.nomDays - ETUNE.campaignDays + ETUNE.every, 9); this.T.props?.syncElection?.(null); }
  // short facts for dialogue prompts (and Read the moment): what this person knows and thinks about the election
  linesFor(npc) {
    const U = this.U, n = typeof npc === 'string' ? U.npc(npc) : npc; if (!n) return '';
    const seats = this.board(), c = this.cur, m = this.mayorRec;
    const seated = seats.members.find(k => k.id === n.id);
    if (c?.phase === 'result' && !c.winner) return 'ELECTION: no valid votes. The council stays as it is.';
    if (seated?.role === 'councillor' && (!c || ['result', 'done'].includes(c.phase)))
      return `TOWN: You serve on the council with ${seated.votes} votes. You oversee the economy alongside Mayor ${m.npcId === 'player' ? 'the newcomer' : m.name}.`;
    if (!c || c.phase === 'done' || c.phase === 'none' || c.phase === 'result') return m ? `TOWN: ${m.npcId === n.id ? 'You are' : `${m.npcId === 'player' ? 'The newcomer' : m.name} is`} Mayor of ${villageName()}${m.applied.length ? ` (changes so far: ${m.applied.map((p) => this.T.policy.label(p)).join(', ')})` : ''}.` : '';
    const list = c.candidates.map((k) => `${k.npcId === 'player' ? 'the newcomer (the stranger you are talking to)' : k.name} ("${k.slogan}": ${this.platformWords(k)})`).join('; ');
    const me = c.candidates.find((k) => k.npcId === n.id);
    if (me) return `ELECTION: you are standing for mayor and a seat on the council. Your slogan: "${me.slogan}". You want ${this.platformWords(me)}. ${me.reason||''} Polling day ${U.when(U.at(c.pollDay, 7))} at the Town Hall. Other candidates: ${c.candidates.filter((k) => k !== me).map((k) => k.name).join(', ') || 'none yet'}. Ask for their vote if it fits.`;
    if (c.phase === 'nominations') return `ELECTION: nominations are open for mayor and two councillors (forms at the Town Hall). Standing so far: ${list || 'nobody yet'}.`;
    const voted=c.ballots?.[n.id]||c.preferences?.[n.id];
    const k = c.candidates.find(x=>x.npcId===voted)||c.candidates[scoreVote(U,this,n.id,c.candidates,()=>.5)];
    const why = k ? whyFor(U, n, k) : '';
    return `ELECTION: ${c.phase === 'polling' ? 'polling is today at the Town Hall' : `polling day ${U.when(U.at(c.pollDay, 7))}`}. Candidates: ${list}.${k ? ` You're leaning towards ${k.npcId === 'player' ? 'the newcomer' : k.name}${why ? ` (${why})` : ''}${c.voted.includes(n.id) ? ' and you have voted' : ''}.` : ''}`;
  }
  // an NPC candidate asks a voter for their vote (LIVES ambitions): a little more support, once per voter
  canvass(candId, voterId) { const c = this.cur, k = c?.candidates.find((x) => x.npcId === candId); if (!k || !['nominations', 'campaign'].includes(c.phase)) return false; c.npcCanvassed = c.npcCanvassed || {}; const key = `${candId}:${voterId}`; if (c.npcCanvassed[key]) return false; c.npcCanvassed[key] = 1; k.support = (k.support || 0) + 0.25; return true; }
  stumpLine(npcId) { const k = this.cur?.candidates.find((x) => x.npcId === npcId); if (!k || this.cur.phase !== 'campaign') return null; return pick(this.R, [`Vote ${this.U.first(npcId)}! ${k.slogan}`, `${k.slogan} Polling day's ${this.U.when(this.U.at(this.cur.pollDay, 7)).replace(/ at .*/, '')}.`, `Can I count on your vote? ${this.platformWords(k).replace(/^./, (x) => x.toUpperCase())}.`]); }
  serialize() { return { seats: this.seats, cur: this.cur, mayor: this.mayorRec, hist: this.hist, nextAt: this.nextAt, seq: this.seq, endorsed: this.endorsed, canvassed: this.canvassed }; }
  load(d) { if (!d) return; this.cur = d.cur || null; this.seats = savedSeats(d); this.mayorRec = 'mayor' in d ? d.mayor : this.mayorRec; this.hist = d.hist || []; this.nextAt = d.nextAt || this.nextAt; this.seq = d.seq || 0; this.endorsed = d.endorsed || null; this.canvassed = d.canvassed || []; if (this.cur) { if (this.cur.show) this.cur.show.t = 0; if (this.cur.hustings) this.cur.hustings.t = 0; } this.T.props?.syncElection?.(this.cur); }
}
