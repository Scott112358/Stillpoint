// Small good moments: the busker, the wedding, kids' football. Nothing to fail; just be there.
import { CAST, TEXT } from '../data/events.js';
import { confetti, ball } from '../props.js';
import { call, distXZ, frontage, groundY, playerPos, DAY } from '../util.js';

const T = TEXT;

export function tipBusker(ev) {
  if(ev.data.coin)return;
  const E=ev.ctx.econ,performer=ev.data.b;
  const id=performer.handle?.id||performer.id;
  // The usual guest, Fen, earns outside the village. Residents keep their own tips.
  const to=id&&E?.account?.(id)?.kind?id:'outside';
  if(E?.pay?.('player',to,1,'tip for '+performer.name)!==1){
    ev.ctx.ui?.toast?.('You need £1 to leave a coin.');return;
  }
  ev.data.coin=true;
  ev.data.b.say(T.busker.coin,4);
}

export const buskerEvent = {
  id: 'busker', kind: 'moment', window: [10, 19], cooldownH: 20, weight: 1.1, minAct: 1,
  near(ctx, s, o) { const c = ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'square').center; return o?.force || distXZ(playerPos(ctx), c) < 120 ? { x: c.x - 6, z: c.z + 14 } : null; },
  setup(ev, at) {
    const b = ev.data.b = ev.actor(CAST.busker, at.x, at.z); b.setRot(Math.PI * 0.75);
    ev.quest(0, at); ev.notify(T.busker.notify); ev.sfx('busk', { loop: true });
    ev.interactOn(b, (c) => c.time.paused
      ? [{ key: 'G', label: T.busker.stand, run: async () => { await ev.story.stillness.spend(DAY, T.busker.standLines); ev.data.stood = true; } }]
      : [{ key: 'E', label: 'Leave a coin · £1', run: () => tipBusker(ev) }], { priority: 4 });
  },
  update(ev, dt) {
    const d = ev.data; ev.t += dt;
    if (d.b.fig?.arms) { d.b.fig.arms[1].rotation.x = -0.9 + Math.sin((d.st = (d.st || 0) + ev.ctx.time.simDt * 9)) * 0.15; }
    if ((d.stood || d.coin) && !ev.paused && !d.fin) { d.fin = true; ev.finish(d.stood ? T.busker.successLines : null); call(ev.ctx.audio, 'stop', 'busk'); }
    if (ev.t > 240 && !d.fin) { call(ev.ctx.audio, 'stop', 'busk'); ev.cancel(); }
  },
};

export const weddingEvent = {
  id: 'wedding', kind: 'moment', window: [11, 16], cooldownH: 48, weight: 0.8, minAct: 1,
  near: (ctx, s, o) => (o?.force || distXZ(playerPos(ctx), frontage(ctx, 'townhall', -8, 2)) < 120 ? frontage(ctx, 'townhall', -8, 2.4) : null),
  setup(ev, at) {
    const along = { x: Math.round(Math.cos(at.facing || 0)), z: -Math.round(Math.sin(at.facing || 0)) };
    const out = { x: Math.round(Math.sin(at.facing || 0)), z: Math.round(Math.cos(at.facing || 0)) };
    const bride = ev.data.bride = ev.actor(CAST.bride, at.x + along.x * 0.5, at.z + along.z * 0.5);
    const groom = ev.data.groom = ev.actor(CAST.groom, at.x - along.x * 0.5, at.z - along.z * 0.5);
    bride.setRot(at.facing || 0); groom.setRot(at.facing || 0);
    ev.data.guests = [-3, 3, 4.5].map((k, i) => { const g = ev.actor({ ...CAST.guest, appearance: { ...CAST.guest.appearance, top: ['#c06c84', '#6c84c0', '#84c06c'][i] } }, at.x + along.x * k + out.x * 2.5, at.z + along.z * k + out.z * 2.5); g.lookAt = bride.position; return g; });
    ev.data.conf = ev.prop(confetti(), at.x, groundY(ev.ctx, at.x, at.z), at.z); ev.data.ct = 0;
    ev.quest(0, at); ev.notify(T.wedding.notify); ev.sfx('bells');
    bride.pose('cheer');
    ev.interact({ getPosition: (o) => o.set(at.x, groundY(ev.ctx, at.x, at.z) + 0.5, at.z), radius: 4, priority: 3,
      actions: (c) => (c.time.paused && !ev.data.walked ? [{ key: 'G', label: T.wedding.walk, run: () => { ev.data.walked = true; ev.say(T.wedding.walkLines); } }] : []) });
    ev.interactOn(groom, (c) => (c.time.paused && !ev.data.tie ? [{ key: 'F', label: T.wedding.tie, run: () => { ev.data.tie = true; ev.say(T.wedding.tieLines); } }] : []), { priority: 4 });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt; ev.t += dt;
    d.ct += sim; if (d.ct > 14) { d.ct = 0; d.conf.userData.burst(); d.bride.say('Again! AGAIN!', 2); }
    d.conf.userData.update(sim);
    if ((d.walked || d.tie) && !ev.paused && !d.fin) { d.fin = true; ev.finish(T.wedding.successLines); }
    if (ev.t > 200 && !d.fin) ev.cancel();
  },
  always: true,
};

export const footballEvent = {
  id: 'football', kind: 'moment', window: [15, 19.5], cooldownH: 24, weight: 1, minAct: 1,
  near(ctx, s, o) { const c = ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'park').center; return o?.force || distXZ(playerPos(ctx), c) < 110 ? { x: c.x + 12, z: c.z - 16 } : null; },
  setup(ev, at) {
    const d = ev.data;
    d.goal = { x: at.x + 9, z: at.z }; d.kicker = ev.actor(CAST.kidA, at.x - 3, at.z + 1);
    d.keeper = ev.actor(CAST.kidB, d.goal.x - 0.5, d.goal.z); d.mate = ev.actor(CAST.kidC, at.x - 1, at.z - 3);
    d.kicker.lookAt = d.goal; d.keeper.lookAt = d.kicker.position; d.mate.lookAt = d.goal;
    for (const dz of [-1.6, 1.6]) { const j = new ev.ctx.THREE.Object3D(); j.name = 'jumper'; /* a jumper for a goalpost */ ev.prop(j, d.goal.x + 0.6, undefined, d.goal.z + dz); j.position.y += 0.06; }
    d.ball = ev.prop(ball(), at.x - 2.4, undefined, at.z + 1); d.ball.position.y += 0.11; d.bt = 0; d.kicks = 0; d.flying = false;
    ev.quest(0, at); ev.notify(T.football.notify);
    ev.interact({ getPosition: (o) => o.set(d.ball.position.x, Math.max(0.2, d.ball.position.y - 1), d.ball.position.z), radius: 3.2, priority: 5,
      actions: (c) => (c.time.paused && d.flying && d.choice == null ? [{ key: 'F', label: T.football.nudge, run: () => { d.choice = 'nudge'; d.to = { x: d.goal.x + 0.6, z: d.goal.z }; } }, { key: 'G', label: T.football.leave, run: () => { d.choice = 'leave'; } }] : []) });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt; ev.t += dt;
    if (ev.paused && d.flying && !d.saidPaused) { d.saidPaused = true; ev.say(T.football.paused); }
    if (!d.flying) {
      d.bt += sim;
      if (d.bt > 6 && d.choice == null) {
        d.flying = true; d.ft = 0; d.from = d.ball.position.clone(); d.kicker.say(d.kicks === 0 ? T.football.shout : 'Again!', 2); d.kicks++;
        d.to = { x: d.goal.x + 0.6, z: d.goal.z + (d.kicks % 2 ? 2.6 : -2.6) }; // just wide
      }
    } else {
      d.ft += sim; const u = Math.min(1, d.ft / 1.5);
      d.ball.position.set(d.from.x + (d.to.x - d.from.x) * u, d.from.y + Math.sin(u * Math.PI) * 2.2, d.from.z + (d.to.z - d.from.z) * u);
      d.ball.rotation.x += sim * 12;
      if (u >= 1) {
        d.flying = false; d.bt = 0;
        const scored = Math.abs(d.to.z - d.goal.z) < 1.5;
        if (scored) { d.kicker.pose('cheer'); d.mate.pose('cheer'); d.kicker.say('GOOOAL!', 3); }
        if (d.choice) { ev.finish(d.choice === 'nudge' ? T.football.scored.slice(1) : T.football.missed); return; }
        d.ball.position.set(d.from.x, d.from.y, d.from.z);
      }
    }
    if (ev.t > 200 && ev.state === 'live') ev.cancel();
  },
};
