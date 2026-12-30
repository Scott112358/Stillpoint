// Rescues: the falling flowerpot, the runaway pram (and, re-exported, the fire at Rise Bakery: fire.js).
import { CAST, TEXT } from '../data/events.js';
import { flowerpot, pram } from '../props.js';
import { frontage, groundY, playerPos, door, distXZ } from '../util.js';

const T = TEXT;
const shortName = (n) => (/^(Mr|Mrs|Ms|Dr)\b/.test(n) ? n : n.split(' ')[0]);
// outward normal of a place's frontage
function normalOf(facing) { return { x: Math.round(Math.sin(facing || 0)), z: Math.round(Math.cos(facing || 0)) }; }

// A frontage 20–70 m from the player (a building whose front faces the pavement).
export function frontageNear(ctx, rMin = 18, rMax = 70, force = false) {
  const L = ctx.layout, p = playerPos(ctx); const c = [];
  for (const pl of [...L.RESIDENCES, ...L.PLACES]) { const d = Math.hypot(pl.entrance.x - p.x, pl.entrance.z - p.z); if ((d > rMin && d < rMax) || force) c.push([d, pl]); }
  if (!c.length) return null;
  c.sort((a, b) => a[0] - b[0]);
  const pl = c[Math.floor(Math.random() * Math.min(4, c.length))][1];
  const f = frontage(ctx, pl.id, 0, 0); return { ...f, placeId: pl.id, h: pl.h };
}

export const flowerpotEvent = {
  id: 'flowerpot', kind: 'bad', window: [8, 19], cooldownH: 10, weight: 1.2, minAct: 1,
  near: (ctx, s, o) => frontageNear(ctx, 16, 60, o?.force),
  setup(ev, at) {
    const ctx = ev.ctx, n = normalOf(at.facing); ev.data.n = n;
    const wall = { x: at.x - n.x * 0.95, z: at.z - n.z * 0.95 }; // door is 1.2 m out from the facade
    const sill = Math.min(5.6, (at.h || 9) * 0.6);
    ev.data.pot = ev.prop(flowerpot(), wall.x, sill, wall.z); ev.data.sill = sill;
    ev.data.under = { x: wall.x + n.x * 0.35, z: wall.z + n.z * 0.35 };
    const along = { x: n.z, z: -n.x };
    const start = { x: ev.data.under.x + along.x * 9, z: ev.data.under.z + along.z * 9 };
    ev.data.victim = ev.actor(CAST.doreen, start.x, start.z);
    ev.data.phase = 'wait'; ev.data.vy = 0;
    const pot = ev.data.pot;
    ev.data.potC = ev.carryObj(pot, 'the flowerpot', { carryY: 1.0, onPick: () => { ev.data.taken = true; } });
    ev.data.carryables = [ev.data.potC,ev.data.victim.carryable('her','Put her down')];
    ev.interact({ getPosition: (o) => o.set(pot.position.x, Math.min(pot.position.y, playerPos(ctx).y + 2), pot.position.z), radius: 3, height: 0.5, priority: 5,
      actions: (c) => (c.time.paused && !ev.data.taken && (ev.data.phase === 'wobble' || ev.data.phase === 'fall') ? [{ key: 'F', label: 'Take the flowerpot', run: () => { ev.carry.pick(ev.data.potC); ev.say(T.flowerpot.paused[1]); } }] : []) });
    ev.interactOn(ev.data.victim, (c) => (c.time.paused && ev.data.phase !== 'wait' && !ev.carry.held ? [{ key: 'G', label: 'Move her', run: () => ev.carry.pick(ev.data.carryables[1]) }] : []));
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt; const v = d.victim;
    if (d.phase === 'wait') { ev.t += dt; if (ev.near(48)) { d.phase = 'walk'; ev.quest(0, d.under); ev.notify(T.flowerpot.notify); v.walkTo(d.under.x, d.under.z, { direct: true, speed: 1.2 }); } else if (ev.t > 120) ev.cancel(); return; }
    // Arrival remains observable when a save resumes midway through this walk.
    if(d.phase==='walk' && !v.moving && !v.carried && !ev.paused){
      d.phase='wobble'; d.wt=0; v.say(T.flowerpot.victimSay[0],3); ev.sfx('creak');
    }
    if (ev.paused && d.phase !== 'wait' && !d.saidPaused) { d.saidPaused = true; ev.say(T.flowerpot.paused[0]); }
    if (d.taken) { if (!ev.paused && !ev.carry.isHolding('the flowerpot')) return finishPot(ev, true); return; }
    if (d.phase === 'wobble') { d.wt += sim; d.pot.rotation.z = Math.sin(d.wt * 18) * 0.12 * Math.min(1, d.wt); if (d.wt > 2.6) { d.phase = 'fall'; d.pot.rotation.z = 0.4; } }
    else if (d.phase === 'fall') {
      d.vy -= 9.8 * sim; d.pot.position.y += d.vy * sim; d.pot.rotation.x += sim * 4;
      const g = groundY(ev.ctx, d.pot.position.x, d.pot.position.z);
      const vp = v.position; const hd = Math.hypot(vp.x - d.pot.position.x, vp.z - d.pot.position.z);
      if (d.pot.position.y <= g + 0.05) { d.pot.position.y = g; d.pot.scale.set(1.3, 0.25, 1.3); ev.sfx('smash'); return finishPot(ev, hd > 0.9); }
    }
  },
};
function finishPot(ev, ok) {
  const v = ev.data.victim; v.lookAt = playerPos(ev.ctx);
  if (ok) { v.say(T.flowerpot.victimSuccess, 4); ev.succeed(T.flowerpot.successLines); } else { v.pose('panic'); v.say(T.flowerpot.victimFail, 3); ev.fail(T.flowerpot.failLines); }
}

export const pramEvent = {
  id: 'pram', kind: 'bad', window: [9, 18], cooldownH: 14, weight: 1, minAct: 1,
  near(ctx, s, o) {
    const L = ctx.layout, p = playerPos(ctx); let best = null, bd = Infinity;
    for (const I of L.INTERSECTIONS) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (!I.arms[sz < 0 ? 'north' : 'south']) continue;
      const c = { x: I.x + sx * 8.5, z: I.z + sz * 8.5 }; const d = Math.hypot(c.x - p.x, c.z - p.z);
      if ((o?.force || (d > 25 && d < 75)) && d < bd) { bd = d; best = { ...c, ix: I.x, iz: I.z, sx, sz }; }
    }
    return best;
  },
  setup(ev, at) {
    const start = { x: at.x + at.sx * 22, z: at.z }; const end = { x: at.ix + at.sx * 1.5, z: at.z };
    ev.data.start = start; ev.data.end = end; ev.data.speed = 1.2; ev.data.phase = 'roll';
    ev.data.pram = ev.prop(pram(), start.x, undefined, start.z); ev.data.pram.rotation.y = at.sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    ev.data.mum = ev.actor(CAST.mum, start.x + at.sx * 6, start.z);
    ev.data.mum.pose('panic'); ev.data.mum.say(T.pram.mum, 4);
    ev.data.mum.walkTo(end.x, end.z, { direct: true, speed: 1.3 });
    ev.data.pc = ev.carryObj(ev.data.pram, 'the pram', { carryY: 0.15, onPick: () => { ev.data.phase = 'held'; }, onDrop: () => { ev.data.phase = 'parked'; } });
    ev.data.carryables = [ev.data.pc];
    ev.quest(0, start); ev.notify(T.pram.notify); ev.track(() => ev.data.pram.position);
    ev.interactAt(ev.data.pram, (c) => (c.time.paused && ev.data.phase === 'roll' ? [{ key: 'F', label: 'Grab the pram', run: () => { ev.carry.pick(ev.data.pc); ev.say(T.pram.paused); } }] : []), { priority: 5 });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt, p = d.pram.position;
    if (d.phase === 'roll') {
      d.speed = Math.min(4.2, d.speed + sim * 0.45);
      const dx = d.end.x - p.x; const step = d.speed * sim;
      if (Math.abs(dx) <= step) { p.x = d.end.x; p.y = 0; ev.sfx('skid'); d.mum.stop(); return ev.fail(T.pram.failLines); }
      p.x += Math.sign(dx) * step; p.y = groundY(ev.ctx, p.x, p.z);
    } else if (d.phase === 'parked' && !ev.paused) {
      if (ev.ctx.layout.isOnRoad(p.x, p.z)) return;
      ev.quest(1, p);
      if (distXZ(d.mum.position, p) > 1.6) { if (!d.mum.target) d.mum.walkTo(p.x + 0.8, p.z + 0.8, { direct: true, speed: 2.2 }); }
      else { d.mum.pose('idle'); d.mum.say(T.pram.mumAfter, 4); ev.succeed(T.pram.returned); }
    }
  },
};

// the fire at Rise Bakery lives in fire.js (a real fire, evacuations, the hazard)
export { fireEvent } from './fire.js';
