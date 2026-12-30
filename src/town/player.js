import { villageText } from '../core/village-name.js';
// The player in town life: posting in the group chat (parsed: donations, offers to help, mockery, rumours, questions,
// election talk; replies by the brain or offline), donating for real, volunteering for a task (posters at three
// spots, collection tins in two shops, a stall on the day), turning up, undermining it (taking posters down), and
// the election: standing (papers at the Town Hall), canvassing (any conversation that mentions the vote), endorsing,
// voting at the Town Hall on polling day.
import { REPLY } from './lines-chat.js';
import { canServe } from './election-seats.js';
import { fill, money, OUTDOOR } from './util.js';

const POSTER_SPOTS = ['cornershop', 'bakery', 'station', 'cafe', 'pub', 'library', 'supermarket'];
const TIN_SHOPS = ['cornershop', 'bakery', 'cafe', 'pub', 'chippy', 'newsagent'];
const PLATFORMS = [
  { label:'Homes we can afford', value:['rent:cap','tax:levy'], slogan:'Homes we can afford.' },
  { label:'A fair wage for every shift', value:['pay:floor','tax:cut'], slogan:'Make work pay.' },
  { label: 'Buses and the library', value: ['bus:more', 'library:extended'], slogan: 'A town that works for everyone.' },
  { label: 'Back the high street', value: ['rates:cut', 'sunday:open'], slogan: 'Open for business.' },
  { get label() { return villageText('Put the fun back in Merrowby'); }, value: ['festival:big', 'market:sunday'], get slogan() { return villageText('Put the fun back in Merrowby.'); } },
  { label: 'Look after the vulnerable', value: ['charity:relief', 'bus:more'], slogan: 'Nobody left behind.' },
];
const pick = (R, a) => a[Math.floor(R() * a.length)];

// A shared first name is not enough to identify a subject in a group post.
function subjectOf(text,people){
  const norm=s=>' '+s.toLowerCase().replaceAll('’',"'").replace(/[^\p{L}'-]+/gu,' ').trim()+' ';
  const words=norm(text);
  const full=people.filter(n=>n.name&&words.includes(norm(n.name)));
  const matches=full.length?full:people.filter(n=>n.first?.length>2&&words.includes(norm(n.first)));
  return matches.length===1?matches[0]:null;
}

export class TownPlayer {
  constructor(T) { this.T = T; this.U = T.U; this.R = T.R; this.regs = []; this.stats = { posts: 0, intents: {} }; }
  init() {
    const ctx = this.U.ctx, I = ctx.interact; if (!I?.register) return;
    const pos = (fn) => (o) => { const p = fn() || { x: 1e5, z: 1e5 }; return o.set ? o.set(p.x, 0.2, p.z) : Object.assign(o, { x: p.x, y: 0.2, z: p.z }); }; // nothing to do there: far away
    // the Town Hall door: stand for mayor, vote
    const th = () => this.U.placePos('townhall');
    this.regs.push(I.register({ id: 'town_hall_election', kind: 'civic', radius: 3.2, height: 1.4, priority: 2, getPosition: pos(th), actions: (c) => this.hallActions(c) }));
    // project task spots and posters on the noticeboards (registered once; they offer nothing when there's nothing to do)
    for (let i = 0; i < 6; i++) this.regs.push(I.register({ id: `town_task_${i}`, kind: 'task', radius: 2.2, height: 1.4, priority: 2, getPosition: pos(() => this.taskSpot(i)), actions: () => this.taskActions(i) }));
    const boards = ctx.activities?.spots?.boards || [];
    boards.forEach((b, i) => this.regs.push(I.register({ id: `town_board_${i}`, kind: 'noticeboard', radius: 1.8, height: 1.4, priority: 0, getPosition: pos(() => b), actions: () => this.boardActions(i) })));
    // canvassing: a conversation in which the player brings up the vote
    ctx.bus.on('npc:dialogueEnd', (e) => {
      if (!e?.npc?.id) return; const said = (e.transcript || []).filter((m) => m.role === 'player').map((m) => m.text).join(' ');
      if (said) this.canvass(e.npc.id, said, 'talk');
    });
  }
  // campaigning: words from the player (face to face, a text, a call) that bring up the vote. If the player is
  // standing, that voter counts as canvassed (once); backing a candidate by name leaves that person a memory of it.
  canvass(npcId, text, via = 'talk') {
    const E = this.T.election, c = E.cur, U = this.U; if (!c || !['campaign', 'nominations'].includes(c.phase) || !npcId || !text || !U.npc(npcId)) return false;
    const VOTE = /\b(vote|votes|voting|mayor|election|elect|ballot|hustings|standing|stand for)\b/i; if (!VOTE.test(text)) return false;
    const ASK = /\b(vote|votes|voting|ballot)\b|\b(stand|standing) for\b/i, NO = /\b(not|don'?t|never|won'?t|against|nobody)\b/i;
    if ((U.npc(npcId).age ?? 30) < 18) return false;
    const how = via === 'call' ? 'rang me' : via === 'text' ? 'texted me' : 'asked me';
    if (c.candidates.some((k) => k.npcId === 'player')) {
      if (!ASK.test(text) || NO.test(text) || E.canvassed.includes(npcId)) return false; E.canvassed.push(npcId);
      U.remember(npcId, `The newcomer ${how} asking for my vote. They're standing for mayor.`, { about: ['player'], valence: 0.2 }); return true;
    }
    if (NO.test(text)) return false;
    const named = c.candidates.find((k) => k.npcId !== 'player' && new RegExp(`\\b${U.first(k.npcId)}\\b`, 'i').test(text));
    if (named) { U.remember(npcId, `The newcomer ${via === 'talk' ? 'told me' : how.replace(' me', ' me to say')} they're backing ${named.name} for mayor.`, { about: ['player', named.npcId], valence: 0.1, key: `canv:${c.id}` }); return true; }
    return false;
  }
  // ── where the player is ──
  near(place) {
    const P = this.U.ctx.player?.position, pos = this.U.placePos(place); if (!P || !pos) return false;
    const b = this.U.ctx.world?.interiors?.[place]?.bounds; if (b && P.x > b.minX && P.x < b.maxX && P.z > b.minZ && P.z < b.maxZ) return true;
    return Math.hypot(P.x - pos.x, P.z - pos.z) < (OUTDOOR.has(place) ? (place === 'promenade' ? 100 : 50) : 12);
  }
  playerNear(place) { return this.near(place); }
  // ── tasks ──
  offerTasks(p) { p.player.offered = ['posters', 'tins', 'stall']; }
  task(p, kind) { return p?.player.tasks.find((t) => t.kind === kind) || null; }
  spotsAll(p) { return p ? p.player.tasks.filter((x) => x.kind === 'posters' || x.kind === 'tins').flatMap((t) => (t.spots || []).map((s) => [t, s])) : []; }
  taskSpot(i) {
    const p = this.T.projects.cur; const e = this.spotsAll(p)[i]; if (!e || p.stage === 'done' || p.stage === 'aftermath') return null; const [t, s] = e;
    return !s.done ? s : t.kind === 'tins' && !s.collected ? s : null;
  }
  volunteer(kind = null) {
    const p = this.T.projects.cur, U = this.U; if (!p || !['roles', 'planning', 'idea'].includes(p.stage)) return { ok: false, why: 'none' };
    kind = kind || (p.player.tasks.some((t) => t.kind === 'posters') ? (p.player.tasks.some((t) => t.kind === 'tins') ? 'stall' : 'tins') : 'posters');
    if (this.task(p, kind)) return { ok: false, why: 'already', task: this.task(p, kind) };
    const t = { kind, done: false, spots: [] };
    if (kind === 'posters') {
      const ens = (U.ctx.pixel?.entrances?.list || []).filter((e) => e.facing === 's' && e.r?.b && e.wall && e.id !== 'home' && !/^res_|^flat|home/.test(e.id) && e.kind !== 'home'); const pref = ens.filter((e) => POSTER_SPOTS.includes(e.id));
      for (const e of [...pref.sort(() => this.R() - 0.5), ...ens.sort(() => this.R() - 0.5)].filter((e, i, a) => a.indexOf(e) === i).slice(0, 3)) {
        const wx = Math.max(e.r.b.minX + 0.6, Math.min(e.r.b.maxX - 0.6, e.door.x + 1.6)); t.spots.push({ place: e.id, name: U.placeName(e.id) === e.id ? (e.name || e.id) : U.placeName(e.id), x: wx, z: e.wall.z + 1.3, wx, wz: e.wall.z + 0.05, done: false });
      }
    }
    if (kind === 'tins') for (const id of TIN_SHOPS.slice().sort(() => this.R() - 0.5).slice(0, 2)) { const f = this.T.props.front(id, 1.0, 0); if (f) t.spots.push({ place: id, name: U.placeName(id), x: f.x, z: f.z, done: false, collected: false, amount: 0 }); }
    if (kind === 'stall') t.text = `run a stall at ${U.placeName(p.venue)} ${U.when(U.at(p.dayOf, p.start))}`;
    p.player.tasks.push(t); if (!p.player.role) p.player.role = kind; // (p.player.did is only added to when it's done)
    U.bond('player', p.lead, 2); U.remember(p.lead, `The newcomer volunteered to help with the ${p.title}`, { about: ['player'], valence: 0.4 });
    this.waypoint(t);
    return { ok: true, task: t, text: this.taskText(t, p) };
  }
  taskText(t, p) { if (t.kind === 'posters') return `put posters up at ${t.spots.map((s) => s.name).join(', ')}`; if (t.kind === 'tins') return `leave collection tins at ${t.spots.map((s) => s.name).join(' and ')}, and collect them before the day`; return t.text || `run a stall at ${this.U.placeName(p.venue)}`; }
  waypoint(t) { const s = t.spots?.find((x) => !x.done) || (t.kind === 'tins' ? t.spots?.find((x) => !x.collected) : null); if (s) { try { this.U.ctx.ui?.setWaypoint?.({ x: s.x, z: s.z, name: `${t.kind === 'tins' ? (s.done ? 'Collect tin' : 'Tin') : 'Poster'}: ${s.name}`, id: 'town:task' }); } catch {} } else { try { if (this.U.ctx.ui?.waypoint?.id === 'town:task') this.U.ctx.ui.setWaypoint(null); } catch {} } }
  remindTask(p) { const t = this.task(p, 'posters'); if (t && !t.done) this.T.chat.later(p.lead, `@you how are the posters going? ${t.spots.filter((s) => !s.done).map((s) => s.name).join(', ')} still to do`, 'project', 300, { project: p.id }); }
  taskActions(i) {
    const p = this.T.projects.cur; if (!p) return []; const s = this.taskSpot(i); if (!s) return [];
    const t = this.spotsAll(p)[i][0];
    if (t.kind === 'posters') return [{ key: 'E', label: `Put up a poster for the ${p.title}`, run: () => { s.done = true; this.T.props.syncProject(p); this.checkDone(p, t); this.U.ctx.audio?.play?.('pickup'); this.U.toast(`Poster up at ${s.name}`); this.waypoint(t); } }];
    if (t.kind === 'tins' && !s.done) return [{ key: 'E', label: `Leave a collection tin at ${s.name}`, run: () => { s.done = true; s.at = this.U.now(); this.U.toast(`Tin left at ${s.name}. Come back for it before the day.`); this.waypoint(t); } }];
    if (t.kind === 'tins' && s.done && !s.collected) return [{ key: 'E', label: `Collect the tin (${money(s.amount)})`, run: () => { s.collected = true; this.U.toast(`Collected ${money(s.amount)} from ${s.name}`); this.checkDone(p, t); } }];
    return [];
  }
  checkDone(p, t) {
    const all = t.kind === 'tins' ? t.spots.every((s) => s.collected) : t.spots.every((s) => s.done);
    if (!all || t.done) return; t.done = true; p.awareness += t.kind === 'posters' ? 0.2 : 0.08;
    p.player.did.push(t.kind === 'posters' ? 'posters' : 'tins');
    this.T.chat.later(p.lead, t.kind === 'posters' ? 'Posters are up everywhere thanks to our newest member!' : `Tins are in! Thank you, that's ${money(t.spots.reduce((a, s) => a + s.amount, 0))}`, 'project', 200, { project: p.id });
    this.U.bond('player', p.lead, 4);
  }
  // shoppers drop coins in the player's tins (real money from real people, on arrival at that shop)
  tinArrival(npc, place) {
    const p = this.T.projects.cur; const t = p && ['roles', 'planning', 'day'].includes(p.stage) && this.task(p, 'tins'); if (!t || !npc?.id || (npc.age ?? 30) < 16) return;
    const s = t.spots.find((x) => x.place === place && x.done && !x.collected); if (!s || this.R() > 0.45 || this.U.comfort(npc.id) < 0.2) return;
    const amt = Math.round((0.5 + this.R() * 2.5) * 20) / 20; const got = this.T.projects.give(p, npc.id, amt, 'collection tin'); if (got) s.amount = Math.round((s.amount + got) * 100) / 100;
  }
  stallCheck(p) { const t = this.task(p, 'stall'); if (!t || t.done || !this.near(p.venue) || this.U.hour() < p.start || !p.present.length) return; t.mins = (t.mins || 0) + 5; if (t.mins >= 30) { t.done = true; p.player.did.push('stall'); const n = Math.min(12, p.present.length); let sum = 0; for (const id of p.present.slice(0, n)) sum += this.T.projects.give(p, id, 1 + Math.round(this.R() * 3), 'stall'); this.U.toast(`Your stall took ${money(sum)} for the ${p.title}`); } }
  boardActions(i) {
    const p = this.T.projects.cur; if (!p || !(p.postersUp || p.stage === 'day') || p.torn?.includes(`b${i}`)) return [];
    return [{ key: 'G', label: `Take the ${p.title} poster down`, run: () => this.tear(p, `b${i}`) }];
  }
  tear(p, key) {
    const U = this.U; (p.torn = p.torn || []).push(key); p.awareness -= 0.08; p.player.undermined++; this.T.props.syncProject(p);
    if (U.ctx.time.paused) return; // nobody sees it happen in the stillness: the poster is simply gone
    const P = U.ctx.player?.position; const w = P && U.list().find((n) => !n.hidden && Math.hypot(n.position.x - P.x, n.position.z - P.z) < 14);
    if (w) { U.remember(w.id, `Saw the newcomer tearing down a ${p.title} poster`, { about: ['player'], valence: -0.5, priority: 'high', tell: `the newcomer was seen tearing down the ${p.title} posters` }); U.bond('player', w.id, -4); }
  }
  hallActions(c) {
    const E = this.T.election, e = E.cur; if (!e) return [];
    if (e.phase === 'nominations' && !e.candidates.some((k) => k.npcId === 'player')) return [{ key: 'E', label: 'Stand for mayor or councillor', run: () => this.stand() }];
    if (['nominations', 'campaign'].includes(e.phase) && e.candidates.some((k) => k.npcId === 'player')) return [{ key: 'E', label: 'Withdraw from the council election', run: () => this.withdrawUi() }];
    if (e.phase === 'polling' && !e.playerVoted) return [{ key: 'E', label: c.time.paused ? 'Vote (the ballot box is frozen mid-slot)' : 'Vote for mayor and council', run: () => this.voteUi() }];
    return [];
  }
  async stand() {
    const ui = this.U.ctx.ui; const opts = PLATFORMS.map((p, i) => ({ label: p.label, value: i, hint: p.value.map((x) => this.T.policy.label(x)).join(' + ') }));
    const v = ui?.showChoice ? await ui.showChoice({ title: 'Standing for election', text: 'Choose your platform. Win the most votes to put it into effect as mayor. Finish second or third with at least one vote to oversee the economy as a councillor.', options: opts, cancelable: true }) : 0;
    if (v == null || !PLATFORMS[v]) return false;
    const ok = this.T.election.declareCandidate('player', { slogan: PLATFORMS[v].slogan, platform: PLATFORMS[v].value, via: 'player' });
    if (ok) { this.U.toast('Your name is on the ballot. Talk to people, post in the chat: every vote is a person.'); this.T.chat.later(this.T.chat.speaker() || 'council', pick(this.R, REPLY.stand), 'election', 400); }
    return ok;
  }
  async withdrawUi() {
    const ui = this.U.ctx.ui; const v = ui?.showChoice ? await ui.showChoice({ title: 'Withdraw?', text: 'Take your name off the council ballot?', options: [{ label: 'Yes, withdraw', value: 1 }, { label: 'No, stay in', value: 0 }], cancelable: true }) : 0;
    if (!v) return false; const ok = this.T.election.withdraw('player'); if (ok) { this.U.toast('You have withdrawn from the election.'); this.T.chat.later(this.T.chat.speaker() || 'council', 'Sorry to hear the newcomer has pulled out of the council election.', 'election', 400); } return ok;
  }
  async voteUi() {
    const e = this.T.election.cur, ui = this.U.ctx.ui; if (!e) return false;
    const field = e.candidates.filter(k => canServe(this.U, k.npcId));
    if (!field.length) { this.U.toast('No eligible candidates remain.'); return false; }
    const v = ui?.showChoice ? await ui.showChoice({
      title: 'Ballot paper',
      text: 'Vote for one candidate. The winner becomes mayor. The next two with votes become councillors. Ties are settled by drawing lots.',
      options: field.map(k => ({ label: k.npcId === 'player' ? 'Yourself' : k.name, value: k.npcId, hint: k.slogan })),
      cancelable: true
    }) : field[0]?.npcId;
    if (!v || e !== this.T.election.cur) return false; const ok = this.T.election.playerVote(v); if (ok) this.U.toast('You fold the paper and post it in the box.'); return ok;
  }
  donate(amount) {
    const p = this.T.projects.cur; if (!p || p.stage === 'done' || p.stage === 'aftermath') return 0;
    if (!(amount > 0) || amount > this.U.balance('player')) return 0;
    const got = this.T.projects.give(p, 'player', amount, 'donation'); if (!got) return 0;
    this.U.toast(`You gave ${money(got)} to the ${p.title}`); this.U.bond('player', p.lead, Math.min(6, 1 + got / 5));
    this.U.remember(p.lead, `The newcomer gave ${money(got)} to the ${p.title}`, { about: ['player'], valence: 0.5 });
    if (p.kind === 'petition' && !p.signed.includes('player')) { p.sigs++; p.signed.push('player'); }
    return got;
  }
  // the card's "Chip in" button: a real payment, a line from you in the chat, thanks from the treasurer
  chipIn(amount) {
    const p = this.T.projects.cur, got = this.donate(amount); if (!got || !p) return 0;
    this.T.chat.post({ from: 'player', text: `Put ${money(got)} in for the ${p.title}`, kind: 'project' });
    this.T.chat.later(p.roles.treasurer || p.lead, fill(pick(this.R, REPLY.donate), { amount: money(got), title: p.title, raised: money(p.raised) }), 'project', 90 + this.R() * 300, { reply: 1 });
    return got;
  }
  sign() { const p = this.T.projects.cur; if (!p || p.kind !== 'petition' || p.signed.includes('player')) return false; p.sigs++; p.signed.push('player'); p.player.did.push('signed'); return true; }
  // ── a post from the player ──
  async post(text) {
    text = String(text || '').trim().slice(0, 400); if (!text) return null;
    const C = this.T.chat, U = this.U, p = this.T.projects.cur, e0 = this.T.election.cur, e = e0 && !['done', 'none'].includes(e0.phase) ? e0 : null; this.stats.posts++;
    const epoch=C.epoch,post=C.post({ from: 'player', text, kind: 'chat' });
    const low = text.toLowerCase(); let intent = 'chat', fact = '', repliers = [], offline = null, vars = {};
    const cand = e && e.candidates.find((k) => k.npcId !== 'player' && new RegExp(`\\b${U.first(k.npcId).toLowerCase()}\\b`).test(low));
    const NEG = /\b(not|won'?t|wouldn'?t|can'?t|cannot|couldn'?t|don'?t|never|no|nope|isn'?t|aren'?t|shan'?t|nothing)\b/;
    const amt = (() => { const m = low.match(/£\s?(\d+(?:\.\d\d)?)/) || low.match(/\b(\d+)\s?(quid|pounds?)\b/); if (m) return Math.min(+m[1], 1e6); if (/\bfiver\b/.test(low)) return 5; if (/\btenner\b/.test(low)) return 10; if (/\btwenty (quid|pounds?)\b/.test(low)) return 20; return 0; })();
    const org = p ? p.lead : null;
    if (/\b(stand(ing)?|run(ning)?)\b.*\bmayor\b|\bi'?ll stand\b/.test(low)) { intent = 'stand'; const ok = e?.phase === 'nominations'; fact = ok ? 'the newcomer says they are standing for mayor (they still need to sign the papers at the Town Hall)' : 'the newcomer says they want to stand for mayor, but nominations are not open'; offline = ok ? REPLY.stand : ['Nominations aren\'t open at the minute. Watch this space']; repliers = [C.speaker()]; }
    else if (p && !['aftermath', 'done'].includes(p.stage) && amt > 0 && !NEG.test(low) && /(donat|chip in|give|giving|put in|sponsor|pledge|towards)/.test(low)) { intent = 'donate'; if (amt > 20 && U.ctx.ui?.showChoice) { const yes = await U.ctx.ui.showChoice({ title: 'Chip in?', text: `Give ${money(amt)} to the ${p.title}? It comes out of your pocket.`, options: [{ label: `Yes, give ${money(amt)}`, value: 1 }, { label: 'No, I was just chatting', value: 0 }], cancelable: true }); if (!yes||C.epoch!==epoch) return { intent: 'chat', fact: '' }; } const got = amt <= U.balance('player') ? this.donate(amt) : 0; fact = got ? `the newcomer just gave ${money(got)} to the ${p.title} (it's real: the total is now ${money(p.raised)})` : 'the newcomer offered money they do not have'; offline = got ? REPLY.donate : REPLY.cantAfford; vars = { amount: money(got || amt), title: p.title, raised: money(p.raised) }; repliers = [p.roles.treasurer || org, org]; }
    else if (p && (/\b(volunteer|count me in|i'?m in|sign me up)\b/.test(low) || /\b(i'?ll|i can|i could|happy to|let me|want to|like to|can i)\b.*\b(help|posters?|tins?|stall)\b/.test(low)) && !NEG.test(low)) { intent = 'volunteer'; const r = this.volunteer(/\btins?\b/.test(low) ? 'tins' : /\bstall\b/.test(low) ? 'stall' : /\bposters?\b/.test(low) ? 'posters' : null); fact = r.ok ? `the newcomer volunteered; their job: ${r.text}` : r.why === 'already' ? 'the newcomer is already helping' : 'there is nothing to help with right now'; offline = r.ok ? REPLY.volunteer : REPLY.volunteerNone; vars = { task: r.text || '' }; repliers = [org]; }
    else if (p && /\b(sign|petition)\b/.test(low) && p.kind === 'petition') { intent = 'sign'; this.sign(); fact = `the newcomer signed the petition (${p.sigs} signatures now)`; offline = [`Signed! That's ${p.sigs} now`, 'Thank you for signing!']; repliers = [org]; }
    else if (cand && /\b(vote|voting|back(ing)?|support(ing)?|endorse)\b/.test(low) && !/\bnot\b|\bnever\b|\bdon'?t\b/.test(low)) { intent = 'endorse'; this.T.election.endorse(cand.npcId); fact = `the newcomer publicly backs ${cand.name} for mayor`; offline = REPLY.endorse; repliers = [cand.npcId, C.speaker([cand.npcId])]; }
    else if (/\b(waste of (time|money)|pointless|rubbish|lame|stupid|who cares|boring|joke|pathetic|nobody cares)\b/.test(low) && !/\b(not|isn'?t|never|no|don'?t)\b/.test(low)) { intent = 'mock'; fact = 'the newcomer was rude about it'; offline = REPLY.mock; repliers = [org || C.speaker(), p?.roles.grumbler].filter(Boolean); if (org&&C.available(org)) { U.bond('player', org, -6); U.remember(org, `The newcomer mocked the ${p.title} in the community chat`, { about: ['player'], valence: -0.6, priority: 'high', tell: `the newcomer mocked the ${p.title} in the chat` }); } if (p) p.momentum -= 0.15; }
    else if (/\b(heard|apparently|rumou?r|word is|someone said|i saw|reckon)\b/.test(low)) {
      intent = 'rumour'; const named=subjectOf(text,U.list());
      fact = named ? `the newcomer is spreading a rumour about ${named.name}` : 'the newcomer passed on some gossip'; offline = REPLY.rumour;
      const seen=C.ids.filter(id=>C.available(id)&&this.R()<.35).slice(0,6);
      for(const id of seen)U.ctx.minds?.add?.(id,{
        text:'The newcomer wrote in the community chat: “'+text.slice(0,120)+'” I haven’t checked.',
        about:named?[named.id,'player']:['player'],kind:'rumour',valence:named?-.3:0,
        priority:'low',heardFrom:['player'],source:'player'
      });
      repliers=seen.slice(0,2);
      post.kind = 'rumour';
    }
    else if (/\?|\b(when|where|what time|how much)\b/.test(low) && (p || e)) { intent = 'question'; const info = p ? `${p.title}: ${U.placeName(p.venue)}, ${U.when(U.at(p.dayOf, p.start))}. ${money(p.raised)} raised so far` : `polling day ${U.when(U.at(e.pollDay, 7))} at the Town Hall`; fact = `the newcomer asked; the answer is: ${info}`; offline = REPLY.question; vars = { info }; repliers = [org || C.speaker()]; }
    else if (/^(hi|hello|hiya|hey|morning|evening|alright)\b/.test(low)) { intent = 'hello'; offline = REPLY.hello; repliers = [C.speaker()]; }
    else { offline = REPLY.generic; repliers = [C.speaker()]; if (this.R() < 0.5) repliers = []; }
    if (e && e.candidates.some((k) => k.npcId === 'player') && /\b(vote|mayor|election|elect)\b/.test(low)) { const k = e.candidates.find((x) => x.npcId === 'player'); k.support = (k.support || 0) + 0.3; }
    this.stats.intents[intent] = (this.stats.intents[intent] || 0) + 1;
    repliers = [...new Set(repliers.filter(id=>id&&C.available(id)))];
    if (!repliers.length) return { intent, fact };
    let replies = null; try { replies = await this.T.ai.reply(text, repliers, fact, intent); } catch {}
    if(C.epoch!==epoch)return;
    const delay0 = 50 + this.R() * 250;
    if (replies) replies.forEach((r, i) => C.later(r.from, r.text, intent === 'rumour' ? 'rumour' : 'chat', delay0 + i * (120 + this.R() * 300), { reply: 1 }, true));
    else repliers.slice(0, intent === 'mock' || intent === 'rumour' ? 2 : 1).forEach((id, i) => { const pool = i === 1 && intent === 'mock' ? REPLY.mockAgree : offline; C.later(id, fill(pick(this.R, pool), vars), 'chat', delay0 + i * 260, { reply: 1 }); });
    return { intent, fact, ai: !!replies };
  }
}
