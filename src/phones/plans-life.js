import {meetingHazard} from './meeting-hazards.js';
import { meetingMinutes } from '../minds/personal-choices.js';
// What keeping (or breaking) a commitment looks like and leaves behind: patience by personality, the reminder, the
// "Where are you?" text, the greeting when you turn up, the drink together, being stood up (a memory that spreads as
// gossip, the relationship down, a bad mood), cancelling beforehand when life gets in the way, and what they say
// the next time you talk. Driven by plans.js; memories go to MINDS (kind 'promise', about the player).
import { CLOSED } from '../npc/schedule.js';
const DAY = 86400;
const OPEN_ST = new Set(['agreed', 'travel', 'waiting']);
const has = (n, ...t) => t.some((x) => n.traits?.includes(x));
const hsh = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const pick = (key, a) => a[hsh(key) % a.length];
const WORDS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const say = (at) => { const h = (at % DAY) / 3600; let m = Math.round((h % 1) * 4) * 15, H = Math.floor(h); if (m === 60) { m = 0; H++; } return m === 0 ? WORDS[H % 12] : m === 30 ? `half ${WORDS[H % 12]}` : m === 15 ? `quarter past ${WORDS[H % 12]}` : `quarter to ${WORDS[(H + 1) % 12]}`; };
const at_ = (p) => (/^(in|on|outside|near|where)\b/.test(p.name) ? p.name : `at ${p.name}`);

export class PlanLife {
  constructor(ctx, P, net, log, plans) { this.ctx = ctx; this.P = P; this.net = net; this.log = log; this.plans = plans; }
  get now() { return this.ctx.time.worldSeconds; }
  get stats() { return this.plans.stats; }
  text(n, text) { return this.net.text(n.id, 'player', text, { kind: 'plan' }); }
  rel(n, d) { n.relationshipWithPlayer = Math.max(-100, Math.min(100, (n.relationshipWithPlayer || 0) + d)); }
  mem(n, text, { priority = 'high', valence = 0, tell = null, kind = 'promise' } = {}) {
    const M = this.ctx.minds;
    try { if (M && !M.stub && M.add) { M.add(n.id, { text, priority, kind, about: ['player'], valence, source: 'self', ...(tell ? { tell } : {}) }); return; } } catch {}
    try { this.ctx.npcs?.remember?.(n.id, text, { about: 'player', notable: priority === 'high' }); } catch {}
  }
  mood(n, mood, hours = 3) { n.moodOverride = { mood, until: this.now + hours * 3600 }; n.mood = mood; this.ctx.bus.emit('npc:mood', { npc: n, mood }); }
  line(n, text, secs = 5) { try { this.ctx.npcs.say(n.id, text, secs); } catch {} }
  // minutes they'll wait: kind people longer, the restless and the proud less; longer in the warm with a drink
  patience(n, r) {
    let m = 35 + meetingMinutes(this.ctx,n);
    if (has(n, 'kind', 'gentle', 'romantic', 'careful', 'dreamy')) m += 12;
    if (has(n, 'grumpy', 'restless', 'blunt', 'proud', 'stubborn')) m -= 12;
    const rel = n.relationshipWithPlayer || 0; if (rel > 40) m += 10; else if (rel < 0) m -= 8;
    if (r.place.venue) m += 10; if (r.place.outdoor && ['rain', 'storm'].includes(this.ctx.world?.weather)) m -= 10;
    return Math.max(15, Math.min(70, m)) * 60;
  }
  agreed(r, n) {
    if (r.kind !== 'meet') return;
    this.mem(n, `Said I'd meet the stranger ${at_(r.place)} at ${say(r.at)}${r.by === 'npc' ? ' (I asked them)' : ''}.`, { priority: 'low', valence: 0.3, kind: 'plan' });
  }
  remind(r, n) {
    const left = r.at - this.now;
    if (r.reminded || r.at - r.made < 3 * 3600 || left > 3600 || left < 1200) return; r.reminded = true;
    if ((n.relationshipWithPlayer || 0) < 5 || hsh(r.id) % 10 > 5) return;
    this.text(n, pick(r.id, [`Still on for ${say(r.at)}? ${cap(at_(r.place))}.`, `See you ${at_(r.place)} at ${say(r.at)} x`, `Still ${say(r.at)}?`]));
  }
  // taken ill, collapsed or admitted after they set off: ill → they text to cancel; collapsed or in hospital → no text, it just ends
  down(r, n) {
    const L = n.life || {};
    if (L.hospital || L.collapsed || n.override?.type === 'hide') { this.mem(n, 'Never made it to meet the stranger. Ended up in hospital.', { priority: 'low', valence: -0.2 }); this.stats.npcFailed++; this.plans.finish(r, 'npcFailed'); return true; }
    if (L.today?.sick || n._sick) { this.cancel(r, n, 'sick'); return true; }
    return false;
  }
  // anything stopping them going, checked when they're about to leave
  cantGo(r, n) {
    const L = n.life || {}; if (L.today?.sick || L.hospital || L.collapsed || n._sick) return 'sick';
    const hazard=meetingHazard(this.ctx,r.place,n);
    if(hazard)return hazard;
    if (n.onBus || this.P.block(n)?.kind === 'away') return 'away';
    if(n.driving||n.carried||n._hzHold)return 'unavailable';
    if(CLOSED.has(r.place.id)||this.ctx.econ?.ceased?.(r.place.id)||this.ctx.town?.society?.isClosed?.(r.place.id))return 'closed';
    if (this.workLeft(n) > r.at - this.now + 900) return 'work';
    if (r.place.outdoor && ['rain', 'storm'].includes(this.ctx.world?.weather) && !r.moved && !has(n, 'sporty')) return 'weather';
    return null;
  }
  // game seconds of work still ahead of them right now (their plan as it stands: a kept-on shift shows here)
  workLeft(n) {
    const h = this.ctx.time.hour, plan = n.plan || []; let i = plan.findIndex((b) => h >= b.s && h < b.e); if (i < 0 || plan[i].kind !== 'work') return this.P.atWork(n) ? this.P.shiftLeft(n) * 3600 : 0;
    let end = h; while (i < plan.length && plan[i].kind === 'work') { end = plan[i].e; i++; } return (end - h) * 3600;
  }
  cancel(r, n, why) {
    if (why === 'weather') { // move it indoors rather than call it off
      const h = this.ctx.time.hour, id = h < 16.5 ? 'cafe' : 'pub', p = this.ctx.layout.place(id);
      if (p?.entrance && (n.age ?? 30) >= (id === 'pub' ? 18 : 0)) {
        const o = { x: Math.sin(p.facing), z: Math.cos(p.facing) };
        r.place = { id, name: p.name, kind: 'building', venue: true, outdoor: false, x: p.entrance.x + o.x * 0.9 - o.z * 1.3, z: p.entrance.z + o.z * 0.9 + o.x * 1.3 }; r.moved = true; r.patience += 600;
        this.plans.lead(r, n); this.text(n, pick(r.id, [`It's chucking it down. ${p.name} instead? Same time.`, `Too wet for outside. Meet you at ${p.name} instead x`]));
        this.ctx.ui?.setWaypoint?.({ x: r.place.x, z: r.place.z, name: `${n.first} · ${p.name}`, id: r.id }); this.log(`PLAN ${r.id} moved indoors to ${p.name} (weather)`); return;
      }
      r.moved = true; return;
    }
    r.cancelReason=why;
    const msg = {
      nearby: ["There's a fire near "+r.place.name+". I'd rather keep clear. Another time?"],
      emergency: ["I'm caught up in an emergency. I can't get there. Sorry."],
      sick: [`So sorry, I'm not well. Can't make ${say(r.at)}. Another time?`, `I'm poorly, I'm going to have to cancel. Sorry x`], fire: [`Can't make it, there's a fire ${at_(r.place)}. Another time?`, `Sorry, there's been a fire ${at_(r.place)}. Not going near it. Rain check?`], away: ['Sorry, I\'m stuck in the city. Can\'t make it.'], work: ['Stuck at work, sorry! Can\'t get away.', `They've kept me on. Can't make ${say(r.at)}, sorry.`] }[why] || ['Sorry, can\'t make it after all.'];
    this.text(n, why==='closed'?r.place.name+' is closed. We’ll have to call it off.':pick(r.id, msg));
    this.mem(n, `Had to cancel on the stranger (${why === 'work' ? 'stuck at work' : why === 'sick' ? 'I was poorly' : why === 'fire' ? 'the fire' : why==='nearby'?'a fire nearby':why}). Felt bad about it.`, { priority: 'low', valence: -0.2 });
    this.stats.cancelled++; this.plans.finish(r, 'cancelled');
  }
  // someone else took them over (a fire, a story scene, the player carrying them): wait, or give up
  interrupted(r, n) {
    if (!n.override && !n.carried) { if (r.state === 'travel') this.plans.depart(r, n); else this.plans.hold(r, n, { type: 'idle', plan: r.id }); return true; }
    if (n.hazard || n.override?.type === 'hazard') { this.cancel(r, n, meetingHazard(this.ctx,r.place,n)||'emergency'); return false; }
    if (this.now > r.at + r.patience) this.npcFailed(r, n);
    return false;
  }
  // is the player there? within r metres of them, or inside the place they're meeting at
  present(r, n, R) {
    const pp = this.ctx.player?.position; if (!pp) return false;
    if (n.override?.type === 'hide' || n.carried) return false; // in the back of an ambulance isn't "here"
    if(n.hidden||r.entering||Math.abs((n.position.y||0)-(pp.y||0))>1.6)return false;
    const world=this.ctx.world,room=world?.isIndoors?world.isIndoors(pp.x,pp.z,pp.y):world?.playerIndoors;
    if((room||null)!==(n.inside?n.at:null))return false;
    return Math.hypot(pp.x-n.position.x,pp.z-n.position.z)<R;
  }
  // they've got there and you're nowhere to be seen (arranged by text or phone, or you've wandered off): a text straight away
  arrivedText(r, n) {
    if (r.arrivedText) return; const pp = this.ctx.player?.position;
    if (r.via === 'face' && pp && Math.hypot(pp.x - n.position.x, pp.z - n.position.z) < 35) return; // you can see each other
    r.arrivedText = this.now; n.gestureTemp = { g: 'phone', t: 6 };
    const line = this.arrivalLine(r, n); this.text(n, line); this.stats.arrivalTexts = (this.stats.arrivalTexts || 0) + 1;
    this.log(`PLAN ${r.id} ${n.name} texted: "${line}"`);
  }
  arrivalLine(r, n) {
    const p = r.place, k = r.id + 'a', seat = n.inside && n.at === p.id;
    const tone = has(n, 'grumpy', 'blunt', 'proud') ? 'blunt' : has(n, 'chatty', 'cheerful', 'funny', 'romantic') ? 'warm' : has(n, 'shy', 'anxious', 'careful') ? 'unsure' : 'plain';
    if (seat) {
      const s = n.animMode === 'sit' || r.seat?.kind === 'seat' ? 'I’ve got a table inside '+p.name+'.' : 'I’m standing inside '+p.name+'.';
      return tone === 'blunt' ? s : tone === 'warm' ? `${s} ${p.id === 'pub' ? 'What are you having? x' : 'Where are you? x'}` : `${s} ${p.id === 'pub' ? 'Want one in?' : 'See you in a bit.'}`;
    }
    if (p.kind === 'mine') return pick(k, ['I\'m home now. Come round whenever.', 'Back at mine. Door\'s open.']);
    const where = p.code && p.kind === 'spot' ? `At the spot you sent (${p.code}).` : p.kind === 'theirs' ? 'Outside yours.' : p.kind === 'here' ? `I'm here, ${p.name}.` : p.code ? `Outside ${p.name} (the spot you sent, ${p.code}).` : `I'm here, ${prep(p)}.`;
    if (tone === 'blunt') return `Here. ${where.replace(/^I'm here, /, '').replace(/^./, (c) => c.toUpperCase())}`;
    if (tone === 'warm') return `${where} Where are you? x`;
    if (tone === 'unsure') return `I think I'm in the right place? ${where.replace(/^I'm here, /, '').replace(/^./, (c) => c.toUpperCase())}`;
    return `${where} Where are you?`;
  }
  where(r, n) {
    r.pinged = true; n.gestureTemp = { g: 'phone', t: 6 };
    this.text(n, r.arrivedText ? pick(r.id + 'w', ['Still here. You coming?', `Still waiting ${at_(r.place)}.`, 'Where\'ve you got to?', 'You still coming or what?']) : pick(r.id + 'w', [`I'm ${at_(r.place)}. Where are you?`, 'Where are you?', `Here now. You still coming?`, `Am I in the right place? ${cap(at_(r.place))}.`]));
    this.log(`PLAN ${r.id} ${n.name}: "Where are you?"`);
  }
  stoodUp(r, n, waited = null) {
    const mins = waited ?? Math.round((this.now - Math.min(r.arrivedAt || r.at, r.at)) / 60), close = (n.relationshipWithPlayer || 0) > 30;
    this.text(n, pick(r.id + 's', [`Waited ${mins} minutes. Forget it.`, 'Right. I\'m going home. Thanks for nothing.', 'Guess you\'re not coming then.', `Nice. Stood up ${at_(r.place)}.`]));
    this.line(n, pick(r.id + 'l', ['Unbelievable.', 'Typical.', 'Right, that\'s that then.']), 3);
    const d = -(8 + (close ? 5 : 0)); this.rel(n, d); this.mood(n, close ? 'hurt' : 'fed up');
    this.mem(n, `The stranger stood me up ${at_(r.place)}. Waited ${mins} minutes like an idiot.`, { valence: -0.7, tell: `the stranger stood ${n.first} up ${at_(r.place)}` });
    this.stats.stoodUp++; this.log(`PLAN ${r.id} ${n.name} was stood up (${mins} min, rel ${d})`);
    this.plans.finish(r, 'stoodup');
  }
  npcFailed(r, n) {
    this.text(n, pick(r.id + 'f', ['So sorry, I got held up. Another time?', 'I couldn\'t get there in the end. I\'m really sorry.']));
    this.mem(n, `Never made it to meet the stranger ${at_(r.place)}. Let them down.`, { priority: 'low', valence: -0.3 });
    this.stats.npcFailed++; this.plans.finish(r, 'npcFailed');
  }
  // the clock jumped past it (sleeping through it): if you were there, it happened; if not, you stood them up
  lapsed(r, n) {
    const pp = this.ctx.player?.position, there = pp && r.nearT != null && r.nearT >= r.at - 1800 && Math.hypot(pp.x - r.place.x, pp.z - r.place.z) < 12; // you were at the spot around the time, and still are
    const room=this.ctx.world?.playerIndoors;
    if (there&&(this.plans.indoors(r)?room===r.place.id:!room)) { this.rel(n, 6); this.mem(n, `Met the stranger ${at_(r.place)} like we said.`, { valence: 0.6 }); this.stats.met++; return this.plans.finish(r, 'met'); }
    r.arrivedAt = r.at; return this.stoodUp(r, n, Math.round(r.patience / 60)); // they waited their patience out, not till you woke up
  }
  met(r, n) {
    const pp = this.ctx.player.position, now = this.now;
    const npcLate = (r.arrivedAt || now) > r.at + 600, playerLate = !npcLate && now > r.at + 900;
    n.face?.(pp.x, pp.z);
    if (r.kind === 'meet') {
      const warned = playerLate && r.lateWarned; // you texted to say you'd be late: kinder
      const line = npcLate ? pick(r.id + 'm', ['Sorry I\'m late! Got held up.', 'I know, I know, I\'m late.']) : warned ? pick(r.id + 'm', ['There you are! Thanks for texting.', 'Made it! No harm done.']) : playerLate ? pick(r.id + 'm', ['There you are! Thought you\'d forgotten me.', 'You\'re late! Go on, I forgive you.']) : pick(r.id + 'm', ['There you are!', 'You came! Hiya.', 'Right on time. Hiya.', 'Alright? Good to see you.']);
      this.line(n, line, 5);
      this.rel(n, warned ? 5 : playerLate ? 3 : 8); if (!playerLate) this.mood(n, 'cheerful', 2);
      this.mem(n, `Met the stranger ${at_(r.place)} like we said${playerLate ? ', though they were late' : ''}.`, { valence: playerLate ? 0.3 : 0.6, tell: `${n.first} met up with the stranger ${at_(r.place)}` });
      const seat = n.inside && n.at === r.place.id;
      const where=seat?(n.animMode==='sit'?'at a table in ':'inside ')+r.place.name:'here';
      this.ctx.ui?.toast?.(n.first+' is '+where+'. Talk with E when standing or F when seated nearby.', { icon: '☺', label: 'Plans', secs: 4.5 });
      if (!seat && this.ctx.ui?.waypoint?.id === r.id) this.ctx.ui.setWaypoint?.(null); // seated: the arrow already points at their table
      r.until = now + (r.place.venue ? 1.6 : 0.75) * 3600; r.settleAt = now + 60; this.stats.met++; if (playerLate) this.stats.late++;
      this.log(`PLAN ${r.id} met ${n.name} ${at_(r.place)} ${playerLate ? '(you were late)' : npcLate ? '(they were late)' : '(on time)'}`);
    }
  }
  // after meeting: at the pub or café they go in and sit down for a drink or a bite; elsewhere they hang about with you
  together(r, n) {
    const now = this.now, pp = this.ctx.player?.position;
    if (r.seat && !r.settled) { r.settled = true; n._arrHold = r.until; } // already at a table together: they stay put till done
    if (r.place.venue && !r.settled && now >= r.settleAt && !n.talkingToPlayer) {
      r.settled = true; this.P.divert(n.id, r.place.id === 'pub' ? 'pub' : 'eat', r.place.id, 1.6, 'with the stranger'); n._arrHold = now + 1.6 * 3600;
      this.mem(n, r.place.id === 'pub' ? 'Went in for a drink with the stranger.' : `Went in to ${r.place.name} with the stranger for something to eat.`, { priority: 'low', valence: 0.4, kind: 'promise' });
      if (n.override === r._ov) this.ctx.npcs.setOverride(n.id, null); // the routine takes them in to a seat
    }
    if (!r.place.venue && pp) {
      const far = Math.hypot(pp.x - n.position.x, pp.z - n.position.z) > 35;
      if (!far) r.awaySince = null; else if (r.awaySince == null) r.awaySince = now; else if (now - r.awaySince > 300 && !n.talkingToPlayer) return this.plans.finish(r, 'met');
    }
    if (now > r.until && !n.talkingToPlayer) this.plans.finish(r, 'met');
  }
  // "wait here": they stay put; you come back (or don't)
  waitStep(r, n) {
    const pp = this.ctx.player?.position; if (!pp) return;
    const d = Math.hypot(pp.x - n.position.x, pp.z - n.position.z);
    if (!r.left && d > 15) r.left = true;
    if (r.left && this.present(r,n,8)) {
      this.line(n, pick(r.id, ['There you are. Took your time.', 'Right. Where to now?', 'Oh good, you came back.']), 4);
      this.rel(n, 2); this.mem(n, 'Waited for the stranger like they asked, and they came back.', { priority: 'low', valence: 0.3 }); this.stats.met++;
      return this.plans.finish(r, 'met');
    }
    if (this.now > r.until) {
      if (!r.left) return this.plans.finish(r, 'released'); // you never went away: nothing to be stood up about
      if (d < 30) this.line(n, 'Well, I\'m not waiting all day.', 3);
      this.rel(n, -4); this.mem(n, `Waited for the stranger ${Math.round((r.until - r.made) / 60)} minutes like they asked. They never came back.`, { priority: 'low', valence: -0.4, tell: `the stranger left ${n.first} waiting in the street` });
      this.stats.stoodUp++; this.plans.finish(r, 'stoodup');
    }
  }
  // the player texts "running late" (the phone's Plans app or a quick reply): they wait 15 minutes longer (twice at
  // most), skip the "Where are you?" nag, and remember it; a second heads-up costs a little goodwill. Returns the reply
  runningLate(r, n, mins = 15) {
    if (!r || !n || !OPEN_ST.has(r.state)) return null;
    r.lateWarned = (r.lateWarned || 0) + 1; r.lateAt = this.now;
    if (r.lateWarned <= 2) { r.patience = Math.min(r.patience + mins * 60, 110 * 60); r.lateExtra = (r.lateExtra || 0) + mins; }
    if (r.lateWarned > 1) this.rel(n, -1);
    if (r.state === 'waiting') r.pinged = true;
    this.mem(n, `The stranger texted to say they were running late${r.lateWarned > 1 ? ' (again)' : ''}.`, { priority: 'low', valence: r.lateWarned > 1 ? -0.15 : 0.05, kind: 'plan' });
    this.stats.lateWarned = (this.stats.lateWarned || 0) + 1;
    this.log(`PLAN ${r.id} you told ${n.name} you're running late (patience now ${Math.round(r.patience / 60)} min)`);
    return this.lateLine(r, n);
  }
  lateLine(r, n) {
    const k = r.id + 'late' + r.lateWarned, there = r.state === 'waiting';
    const tone = has(n, 'grumpy', 'blunt', 'proud', 'restless') ? 'blunt' : has(n, 'chatty', 'cheerful', 'funny', 'romantic', 'kind', 'gentle') ? 'warm' : 'plain';
    if (r.lateWarned > 1) return pick(k, ['Again? Go on then. Hurry up.', 'Right. I\'ll give you a bit longer.', 'You\'re pushing it. 15 more minutes.']);
    if (!there) return pick(k, ['No rush, I\'m not there yet either.', 'No worries, see you when you get there.', 'Ha, I\'m not far off myself. See you soon.']);
    if (tone === 'blunt') return pick(k, ['Fine. Don\'t be long.', 'Hurry up then.']);
    if (tone === 'warm') return pick(k, [r.place.venue ? 'No worries! I\'ll get one in x' : 'No worries, I\'ll wait x', 'Aw okay, take your time x']);
    return pick(k, ['No problem, see you in a bit.', 'Okay, I\'ll wait here.']);
  }
  playerCancelled(r) {
    const n = this.plans.npc(r.npc); if (!n) return; const short = r.at - this.now < 3600;
    this.rel(n, short ? -4 : -2); this.mem(n, `The stranger called off meeting ${at_(r.place)}${short ? ' at the last minute' : ''}.`, { priority: 'low', valence: short ? -0.35 : -0.15 });
    this.stats.playerCancelled++;
  }
  // what they say when you walk up to them, if a plan is on their mind
  greetFor(n) {
    const open = this.plans.openFor(n.id)[0];
    if (open?.state === 'waiting' || open?.state === 'travel') return pick(open.id + 'g', ['There you are!', 'Oh, hiya! You found me.']);
    const h = [...this.plans.history].reverse().find((x) => x.npc === n.id); if (!h || this.now - (h.endT || 0) > 2 * DAY) return null;
    if (h.result === 'stoodup' && !h.addressed) { h.addressed = true; return pick(h.id + 'g', [`Oh, NOW you turn up. I waited ${at_(h.place)} for ages.`, `Well, look who it is. I was ${at_(h.place)}, you know. Waiting.`, 'You\'ve got a nerve. You stood me up.']); }
    if (h.result === 'met' && this.now - h.endT < 6 * 3600) return pick(h.id + 'g', ['Hiya again! That was nice, earlier.', 'Oh, hello again, you.']);
    return null;
  }
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
// "outside Tidemark Supermarket", "in Mill Pond Park", "on the pier", "on Rope Walk"
const prep = (p) => (/^(in|on|outside|near|at) /.test(p.name) ? p.name : p.kind === 'street' ? `on ${p.name}` : ['pier', 'promenade'].includes(p.id) ? `on ${p.id === 'pier' ? 'the pier' : 'the prom'}` : p.outdoor ? `in ${p.name}` : `outside ${p.name}`);
