// People: the dad at the station, Derek's pub quiz, the proposal on the pier, the comeback.
import { CAST, TEXT } from '../data/events.js';
import { ring, smallItem } from '../props.js';
import { call, distXZ, door, frontage, groundY, playerPos, DAY } from '../util.js';

const T = TEXT;

export const flightEvent = {
  id: 'flight', kind: 'bad', window: [6, 21], cooldownH: 30, weight: 1, minAct: 1,
  near(ctx, s, o) { const c = ctx.layout.placePos('station'); return o?.force || distXZ(playerPos(ctx), c) < 160 ? { x: c.x, z: c.z } : null; },
  setup(ev, at) {
    const dad = ev.data.dad = ev.actor(CAST.dad, at.x, at.z); dad.pose('panic'); dad.say(T.flight.dad[0], 5);
    const kid = ev.data.kid = ev.actor(CAST.kid1, at.x + 1.2, at.z + 0.6); kid.lookAt = dad.position;
    if(!ev.restoring)setTimeout(() => ev.state === 'live' && kid.say(T.flight.kid, 4), 5500);
    const pp = ev.data.pp = ev.prop(smallItem('#5a1f2a', 0.13, 0.03, 0.18), at.x - 14, undefined, at.z + 1.6);
    pp.position.y += 0.03;
    ev.quest(0, { x: at.x - 14, z: at.z + 1.6 }); ev.notify(T.flight.notify);
    ev.interactAt(pp, () => (!ev.data.has ? [{ key: 'E', label: 'Pick up the passports', run: () => { ev.data.has = true; pp.visible = false; ev.say(T.flight.found); ev.quest(1, dad.position); ev.give({ id: 'okafor_passports', name: 'Two passports (not yours)' }); } }] : []), { priority: 4 });
    ev.interactOn(dad, (c) => (ev.data.has && !ev.data.gave ? [c.time.paused
      ? { key: 'F', label: 'Slip them into his hand', run: () => { ev.data.gave = 'quiet'; } }
      : { key: 'E', label: 'Are these yours?', run: () => { ev.data.gave = 'loud'; } }] : []), { priority: 5 });
  },
  update(ev, dt) {
    const d = ev.data; ev.simT += ev.ctx.time.simDt;
    if (d.gave && !ev.paused) {
      ev.takeBack();
      d.dad.pose('idle'); const run = () => { d.dad.walkTo(d.dad.position.x + 30, d.dad.position.z - 20, { direct: true, run: true }); d.kid.walkTo(d.kid.position.x + 30, d.kid.position.z - 20, { direct: true, run: true }); };
      if (d.gave === 'loud') { d.dad.say(T.flight.gaveUnpaused, 4); run(); return ev.succeed(['Some days the world only needs a person, not a miracle.']); }
      d.dad.say('There they are! In my HAND. I’m losing it. Come on, kids!', 4); run(); return ev.succeed(T.flight.gavePaused);
    }
    if (ev.simT > 75) { d.dad.pose('idle'); ev.fail(T.flight.failLines); }
  },
};

export const quizEvent = {
  id: 'quiz', kind: 'good', window: [19, 23], cooldownH: 70, weight: 0.9, minAct: 1,
  near: (ctx, s, o) => (o?.force || distXZ(playerPos(ctx), door(ctx, 'pub')) < 120 ? frontage(ctx, 'pub', -3, 1.6) : null),
  setup(ev, at) {
    ev.data.derek = ev.actor(CAST.quizmaster, at.x, at.z); ev.data.derek.lookAt = playerPos(ev.ctx);
    ev.quest(0, at); ev.notify(T.quiz.notify);
    // Between Derek reading the question and the answer sheet coming round there is a moment.
    // Pause in it, and his answer card is right there. (The choice modal itself blocks Q.)
    ev.interactOn(ev.data.derek, (c) => {
      const d = ev.data;
      if (!d.running && !c.time.paused && !d.done) return [{ key: 'E', label: d.resumeQuiz?'Resume the quiz':'Join the quiz', run: () => runQuiz(ev) }];
      if (d.running && d.window && c.time.paused && d.peeked !== d.cur) return [{ key: 'G', label: "Read Derek's answer card (a week)", run: () => peek(ev) }];
      return [];
    }, { priority: 5 });
  },
  update(ev) { if (!ev.paused && !ev.data.running && ev.data.done) ev.finish(ev.data.lines); },
};
function peek(ev) {
  const d = ev.data; const q = T.quiz.questions[d.cur];
  d.peeked = d.cur; d.cheats = (d.cheats || 0) + 1;
  ev.ctx.time.liveWhilePaused(7 * DAY);
  ev.say(T.quiz.peek(d.cur + 1, q.options[q.a]), 3);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function runQuiz(ev) {
  const d = ev.data; d.running = true;
  const from=d.resumeQuiz?d.cur||0:0;
  if(!d.resumeQuiz){ d.score=0; d.cheats=0; }
  d.resumeQuiz=false;
  ev.quest(1); d.derek.say(T.quiz.derek, 5);
  await sleep(2500);
  for (let i = from; i < T.quiz.questions.length && ev.state==='live'; i++) {
    const q = T.quiz.questions[i]; d.cur = i;
    d.derek.say(q.q, 6); ev.story.narrator.say(q.q, { priority: 3, ttl: 8000 });
    // the moment: ~5 s of unpaused time (pausing stretches it as long as you like)
    d.window = true; let w = 0; while (w < 5 && ev.state === 'live') { await sleep(100); if (!ev.ctx.time.paused) w += 0.1; }
    d.window = false;
    if (ev.state !== 'live') return; // cancelled (load, walked away) while the question window was open: no orphan modal
    const v = await (call(ev.ctx.ui, 'showChoice', { title: q.q, options: q.options.map((label, k) => ({ label, value: k })) }) || Promise.resolve(0));
    if (v === q.a) d.score++;
    if (ev.state !== 'live') return;
  }
  if(ev.state!=='live')return;
  d.cur = null;
  settleQuiz(ev);
}

export function settleQuiz(ev){
  const d=ev.data, flags=ev.story.flags;
  if(d.done)return;
  d.running=false; d.done=true;
  const win=d.score>=4;
  const result=d.score+' out of '+T.quiz.questions.length+'. ';
  const q=ev.story.quests.get(ev.qid);
  if(d.cheats)flags.quizCheated=1;
  if(!win){d.lines=[result,...T.quiz.honestLines];q.desc=result+'Table four won.';return;}
  const voucher={id:'quiz_pie',name:'Derek’s pub quiz voucher',icon:'🎟️',desc:'For one steak and ale pie. Redeem at the staffed bar at The Stopped Clock.'};
  const stored=ev.ctx.player?.inventory?.add(voucher);
  if(!stored)flags.piesAtBar=(flags.piesAtBar||0)+1;
  const message=stored?'Pie voucher awarded. Redeem it at the bar.':'Derek has put your pie voucher behind the bar for you.';
  d.lines=[result+'You win!',message,...(d.cheats?T.quiz.cheatLines:[])];
  q.desc=result+message;
  ev.story.quests.dirty=true;
}

export const proposalEvent = {
  id: 'proposal', kind: 'bad', window: [16.5, 21.5], cooldownH: 60, weight: 0.8, minAct: 1,
  near(ctx, s, o) { const c = s.pierMid(); return o?.force || distXZ(playerPos(ctx), c) < 70 ? c : null; },
  setup(ev, at) {
    const tom = ev.data.tom = ev.actor(CAST.tom, at.x - 0.6, at.z); const pr = ev.data.pr = ev.actor(CAST.priya, at.x - 0.6, at.z + 1.5);
    tom.face(pr.position.x, pr.position.z); pr.face(tom.position.x, tom.position.z); tom.pose('kneel');
    tom.say(T.proposal.tom, 5);
    const r = ev.data.ring = ev.prop(ring(), at.x - 0.3, groundY(ev.ctx, at.x, at.z) + 0.75, at.z + 0.45);
    ev.data.phase = 'kneel'; ev.data.deck = groundY(ev.ctx, at.x, at.z); ev.data.edge = at.x + 5.2;
    ev.quest(0, at); ev.notify(T.proposal.notify); ev.track(() => r.position);
    ev.interact({ getPosition: (o) => o.set(r.position.x, Math.max(r.position.y - 0.8, ev.data.deck), r.position.z), radius: 3, priority: 6,
      actions: (c) => (c.time.paused && (ev.data.phase === 'roll' || ev.data.phase === 'fall') ? [{ key: 'F', label: 'Catch the ring', run: () => { ev.data.phase = 'caught'; r.visible = false; ev.say(T.proposal.caught); ev.quest(1, tom.position); } }] : []) });
    ev.interactOn(tom, (c) => (ev.data.phase === 'caught' ? [c.time.paused
      ? { key: 'F', label: 'Put it back in the box', run: () => { ev.data.phase = 'returned'; ev.say(T.proposal.returned); } }
      : { key: 'E', label: 'You dropped this', run: () => { ev.data.phase = 'returned'; ev.data.loud = true; } }] : []), { priority: 6 });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt, r = d.ring; ev.simT += sim;
    if (ev.paused && (d.phase === 'roll' || d.phase === 'fall') && !d.saidPaused) { d.saidPaused = true; ev.say(T.proposal.paused); }
    if (d.phase === 'kneel' && ev.simT > 4.5) { d.phase = 'roll'; d.tom.say(T.proposal.drop, 3); r.position.y = d.deck + 0.05; d.vx = 1.1; ev.sfx('tink'); }
    else if (d.phase === 'roll') { r.position.x += d.vx * sim; r.rotation.y += sim * 8; if (r.position.x >= d.edge) { d.phase = 'fall'; d.vy = 0.8; } }
    else if (d.phase === 'fall') { d.vy -= 9.8 * sim; r.position.x += d.vx * 0.5 * sim; r.position.y += d.vy * sim; r.rotation.x += sim * 10; if (r.position.y < d.deck - 3.2) { d.phase = 'lost'; r.visible = false; ev.sfx('plop'); ev.fail(T.proposal.failLines); } }
    else if (d.phase === 'returned' && !ev.paused) { d.tom.pose('idle'); d.pr.pose('cheer'); d.pr.say(T.proposal.priya, 4); ev.succeed(d.loud ? ['He thanks you about eleven times.', 'She says yes before he has finished asking.'] : null); }
  },
};

export const comebackEvent = {
  id: 'comeback', kind: 'moment', window: [7, 22], cooldownH: 30, weight: 0.7, minAct: 1,
  near(ctx, s, o) {
    const L = ctx.layout, p = playerPos(ctx);
    // the nearest kerb, a few metres away
    let best = null, bd = Infinity;
    for (const r of L.ROADS) {
      const along = p[r.axis] + 4;
      if (along < r.start || along > r.end) continue;
      const delta = (r.axis === 'x' ? p.z : p.x) - L.centre(r, along), d = Math.abs(delta);
      if (d < bd && d > 5 && d < 30) { bd = d; best = L.point(r, along, Math.sign(delta) * 6.6); }
    }
    return best || (o?.force ? { x: p.x + 5, z: p.z + 3 } : null);
  },
  setup(ev, at) {
    const dr = ev.data.dr = ev.actor(CAST.vandriver, at.x, at.z); dr.lookAt = playerPos(ev.ctx); dr.pose('panic');
    dr.say(T.comeback.shout, 4); ev.sfx('horn');
    ev.data.offPause = ev.story.bus.on('time:pause', (e) => { if (e.reason === 'player' && !ev.data.pausedOnce && ev.state === 'live') { ev.data.pausedOnce = true; ev.quest(0, at); ev.say(T.comeback.paused); } });
    ev.unreg.push(ev.data.offPause);
    ev.interactOn(dr, (c) => (c.time.paused && ev.data.pausedOnce && !ev.data.ready ? [{ key: 'G', label: T.comeback.think, run: () => { ev.ctx.time.liveWhilePaused(3 * DAY); ev.data.ready = true; ev.say(T.comeback.thought); } }] : []), { priority: 5 });
  },
  update(ev, dt) {
    const d = ev.data; ev.t += dt;
    if (d.ready && !ev.paused && !d.spoke) {
      d.spoke = true; ev.story.narrator.say(`You: “${T.comeback.reply}”`, { priority: 3 });
      d.replyIn=4.2;
    }
    if(d.spoke && !ev.paused && (d.replyIn-=dt)<=0){
      d.dr.pose('idle');d.dr.say(T.comeback.driver,4);ev.finish(T.comeback.successLines);
    }
    if (!d.pausedOnce && ev.t > 12) { d.dr.pose('idle'); d.dr.say('...Tch.', 2); ev.cancel(); }
  },
};
