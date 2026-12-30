// Crime: the Merrowby Savings Bank robbery and the station pickpocket.
import { CAST, TEXT } from '../data/events.js';
import { holdall, smallItem } from '../props.js';
import { call, door, distXZ, frontage, playerPos } from '../util.js';

const T = TEXT;
const normalOf = (f) => ({ x: Math.round(Math.sin(f || 0)), z: Math.round(Math.cos(f || 0)) });

export const bankEvent = {
  restoreOfficers,
  id: 'bank', kind: 'bad', window: [9.5, 16.5], cooldownH: 48, weight: 1, minAct: 1,
  near: (ctx, s, o) => (o?.force || distXZ(playerPos(ctx), door(ctx, 'bank')) < 110 ? frontage(ctx, 'bank', 0, 0.5) : null),
  setup(ev, at) {
    const n = normalOf(at.facing), along = { x: n.z, z: -n.x }; ev.data.along = along;
    const r1 = ev.data.r1 = ev.actor(CAST.robber1, at.x, at.z);
    const r2 = ev.data.r2 = ev.actor(CAST.robber2, at.x - along.x * 1.2 + n.x * 0.8, at.z - along.z * 1.2 + n.z * 0.8);
    ev.data.escape = { x: at.x + along.x * 44 + n.x * 1.5, z: at.z + along.z * 44 + n.z * 1.5 };
    for (const r of [r1, r2]) r.walkTo(ev.data.escape.x + (r === r2 ? -1 : 0), ev.data.escape.z, { direct: true, run: true, speed: 2.6 });
    r1.say(T.bank.shout[0], 2.5);
    const bag = ev.data.bag = ev.prop(holdall(), at.x, 0.6, at.z); ev.data.bagWith = 'r1';
    ev.data.bagC = ev.carryObj(bag, 'the bag', { tag: 'loot', carryY: 0.55, onPick: () => { ev.data.bagWith = 'player'; }, onDrop: () => { ev.data.bagWith = 'ground'; } });
    ev.data.carryables = [ev.data.bagC];
    ev.quest(0, at); ev.notify(T.bank.notify); ev.sfx('alarm', { loop: true });
    ev.track(() => (ev.data.bagWith === 'player' ? ev.data.police : ev.data.bagWith === 'r1' ? r1.position : bag.position));
    // take the bag (from the robber, or off the ground if you put it down)
    ev.interactOn(r1, (c) => {
      const a = [];
      if (c.time.paused && ev.data.bagWith === 'r1' && !ev.carry.held) a.push({ key: 'F', label: 'Take the bag', run: () => { ev.carry.pick(ev.data.bagC); ev.say(T.bank.tookBag); ev.quest(1, ev.data.police); } });
      if (c.time.paused && !r1.laced) a.push({ key: 'G', label: 'Tie his laces together', run: () => { r1.laced = true; ev.say(T.bank.laces); } });
      return a;
    }, { priority: 5 });
    ev.interactOn(r2, (c) => (c.time.paused && !r2.laced ? [{ key: 'G', label: 'Tie his laces together', run: () => { r2.laced = true; ev.say(T.bank.laces); } }] : []), { priority: 5 });
    ev.interactAt(bag, (c) => (ev.data.bagWith === 'ground' && !ev.carry.held ? [{ key: 'F', label: 'Pick up the bag', run: () => ev.carry.pick(ev.data.bagC) }] : []));
    // the police front desk
    const pf = ev.data.police = frontage(ev.ctx, 'police', 0, 0.4);
    ev.interact({ getPosition: (o) => o.set(pf.x, 0.2, pf.z), radius: 3.4, priority: 12,
      actions: () => (ev.carry.isHolding('the bag') ? [{ key: 'E', label: 'Leave the bag on the front desk', run: () => leaveBag(ev) }] : []) });
    ev.data.phase = 'run'; ev.data.policeT = 0;
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt;
    if (ev.paused && !d.saidPaused) { d.saidPaused = true; ev.say(T.bank.paused); }
    if (d.bagWith === 'r1') { const p = d.r1.position; d.bag.position.set(p.x + d.along.x * 0.35, p.y + 0.55, p.z + d.along.z * 0.35); }
    for (const r of [d.r1, d.r2]) if (r.laced && !r.fell && !ev.paused) { r.lacedT = (r.lacedT || 0) + sim; if (r.lacedT > 0.6) { r.fell = true; r.stop(); r.pose('fallen'); r.say(T.bank.fell, 2); } }
    if (d.bagWith !== 'r1' && !ev.paused && !d.noBagSaid) { d.noBagSaid = true; d.r1.say(T.bank.robbersNoBag[0], 2.5); setTimeout(() => ev.state==='live' && d.r2.say(T.bank.robbersNoBag[1], 2.5), 1500); setTimeout(() => ev.state==='live' && d.r1.say(T.bank.robbersNoBag[2], 2.5), 3000); }
    if (d.phase === 'run' && d.bagWith === 'r1' && !d.r1.fell && distXZ(d.r1.position, d.escape) < 1.5) { d.phase = 'gone'; d.r1.setVisible(false); d.r2.setVisible(false); call(ev.ctx.audio, 'stop', 'alarm'); return ev.fail(T.bank.failLines); }
    if (d.bagWith !== 'r1' && !d.r1.fell && d.r1.object3D?.visible && distXZ(d.r1.position, d.escape) < 1.5) { d.r1.setVisible(false); d.r2.setVisible(false); }
    if (d.phase === 'run' && d.bagWith === 'r1' && d.r1.fell && !ev.paused) { ev.quest(1, d.police); d.bagWith = 'ground'; d.bag.position.set(d.r1.position.x, 0.2, d.r1.position.z); }
    if (d.phase === 'desk' && !ev.paused) policeScene(ev, dt);
  },
};
function leaveBag(ev) {
  const d = ev.data; const e = ev.carry.take(); void e;
  d.bagWith = 'desk'; d.bag.position.set(d.police.x, 0.95, d.police.z);
  ev.say(T.bank.leftBag); d.phase = 'desk';
}
function restoreOfficers(ev) {
  const d=ev.data;
  if (!d.cops) {
    const pf = d.police, nn = normalOf(ev.ctx.layout.place('police')?.facing);
    d.cops = [ev.actor(CAST.sarge, pf.x + nn.z * 1.2 + nn.x * 0.8, pf.z - nn.x * 1.2 + nn.z * 0.8), ev.actor(CAST.pc, pf.x - nn.z * 1.2 + nn.x * 0.8, pf.z + nn.x * 1.2 + nn.z * 0.8)];
    d.cops.forEach((c) => (c.lookAt = d.bag.position)); d.line ??= 0;
  }
}
function policeScene(ev,dt){
  const d=ev.data;d.policeT+=dt;
  restoreOfficers(ev);
  const L = T.bank.police;
  if (d.line < L.length && d.policeT > 1 + d.line * 3.4) {
    const [who, text] = L[d.line++]; (who.startsWith('Serg') ? d.cops[0] : d.cops[1]).say(text, 3.4);
  }
  if (d.line >= L.length && d.policeT > 1 + L.length * 3.4 + 1) { call(ev.ctx.audio, 'stop', 'alarm'); ev.succeed(T.bank.successLines); }
}

export const pickpocketEvent = {
  id: 'pickpocket', kind: 'bad', window: [7, 19.5], cooldownH: 20, weight: 1, minAct: 1,
  near: (ctx, s, o) => (o?.force || distXZ(playerPos(ctx), door(ctx, 'station')) < 100 ? frontage(ctx, 'station', 0, 1.5) : null),
  setup(ev, at) {
    const n = normalOf(at.facing), along = { x: n.z, z: -n.x };
    const v = ev.data.v = ev.actor(CAST.victim, at.x - along.x * 3, at.z - along.z * 3);
    const th = ev.data.th = ev.actor(CAST.pickpocket, at.x + along.x * 9, at.z + along.z * 9);
    v.walkTo(at.x + along.x * 14, at.z + along.z * 14, { direct: true, speed: 1.1 });
    th.walkTo(at.x - along.x * 2, at.z - along.z * 2 + n.z * 0.0, { direct: true, speed: 1.3 });
    ev.data.away = { x: at.x - along.x * 40 + n.x * 2, z: at.z - along.z * 40 + n.z * 2 };
    ev.data.purse = smallItem('#8e3b58', 0.16, 0.09, 0.05); ev.data.purse.visible = false; ev.prop(ev.data.purse, at.x, 1, at.z);
    ev.data.phase = 'approach';
    ev.quest(0, at); ev.notify(T.pickpocket.notify); ev.track(() => (ev.data.has ? ev.data.v.position : ev.data.th.position));
    ev.interactOn(th, (c) => {
      const d = ev.data;
      if (d.phase === 'approach' && c.time.paused) return [{ key: 'E', label: 'Read the moment', run: () => ev.say('His hand is already halfway to her bag.') }];
      if (d.phase !== 'lifted' || d.has) return [];
      if (c.time.paused) return [{ key: 'F', label: 'Take the purse back', run: () => { d.has = true; ev.give({ id: 'anwar_purse', name: 'A purse (not yours)' }); ev.say(T.pickpocket.took); ev.quest(1, d.v.position); } }];
      return [{ key: 'E', label: 'Oi! Give it back.', run: () => { d.has = true; d.loud = true; th.say('Alright! Alright! Take it!', 3); th.walkTo(d.away.x, d.away.z, { direct: true, run: true, speed: 4 }); ev.quest(1, d.v.position); } }];
    }, { priority: 5 });
    ev.interactOn(v, (c) => (ev.data.has && !ev.data.returned ? [c.time.paused
      ? { key: 'F', label: 'Slip it back into her bag', run: () => { ev.data.returned = 'quiet'; ev.takeBack(); } }
      : { key: 'E', label: 'I think you dropped this', run: () => { ev.data.returned = 'loud'; ev.takeBack(); } }] : []), { priority: 5 });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt;
    ev.simT += sim;
    if (!ev.paused && d.phase === 'approach' && distXZ(d.th.position, d.v.position) < 1.0) {
      ev.ctx.bus.emit('story:snatch',{at:d.v.position,other:d.th.position});
      d.phase = 'lifted'; d.th.say(T.pickpocket.bump, 2.5); d.th.walkTo(d.away.x, d.away.z, { direct: true, speed: 1.9 });
    }
    if (ev.paused && d.phase === 'lifted' && !d.saidPaused) { d.saidPaused = true; ev.say(T.pickpocket.paused); }
    if (d.returned && !ev.paused) {
      if (d.returned === 'quiet') { d.th.say(T.pickpocket.thiefConfused, 3); return ev.succeed(T.pickpocket.returned); }
      d.v.say('Oh! Oh, thank you, love. I’d lose my head.', 3.5); return ev.succeed(['She thanks you.', 'It is nice, being thanked. You had forgotten.']);
    }
    if (d.phase === 'lifted' && !d.has && distXZ(d.th.position, d.away) < 1.5) { d.th.setVisible(false); ev.fail(T.pickpocket.failLines); }
    if (ev.simT > 70 && d.phase === 'approach') ev.cancel();
  },
};
