// Animals: Biscuit the lost dog, and Pumpkin the cat on the corner-shop roof.
import { CAST, TEXT } from '../data/events.js';
import { dog, cat } from '../props.js';
import { call, distXZ, frontage, groundY, playerPos, playerFwd, door, HOUR } from '../util.js';

const T = TEXT;

// Prefer a real animal from life when it offers enough control; else a story-owned prop.
function makeAnimal(ev, kind, x, y, z, name) {
  // (life.spawnAnimal adds a permanent stray without follow(); until it can return a
  //  controllable handle the story always uses its own prop animal)
  void name; void call;
  return ev.prop(kind === 'dog' ? dog() : cat(), x, y, z);
}

// Where Biscuit can be (all on the walkable promenade / pavement: the dog wanders a 3 m circle round the spot).
export const biscuitSpots = (L) => [{ x: -120, z: L.PROMENADE.z0 + 15 }, { x: 44, z: L.PROMENADE.z0 + 11 }, { x: L.place('marina').center.x - 20.8, z: L.ZS[L.NZ - 1] + 7.4 }];

export const biscuitEvent = {
  id: 'biscuit', kind: 'good', window: [9, 19], cooldownH: 72, weight: 0.9, minAct: 1,
  near(ctx, s, o) { const c = ctx.layout.OUTDOOR_PLACES.find((p) => p.id === 'park').center; return o?.force || distXZ(playerPos(ctx), c) < 130 ? { x: c.x - 10, z: c.z - 14 } : null; },
  setup(ev, at) {
    const ctx = ev.ctx; const L = ctx.layout;
    ev.data.maisie = ev.actor(CAST.maisie, at.x, at.z); ev.data.maisie.say(T.biscuit.maisie[0], 5);
    // Biscuit is somewhere along the promenade, or by the marina
    const spots = biscuitSpots(L);
    const sp = ev.restoring?.home || spots[Math.floor(Math.random() * spots.length)];
    ev.data.home = sp; ev.data.dog = makeAnimal(ev, 'dog', sp.x, undefined, sp.z, 'Biscuit');
    ev.data.dc = ev.carryObj(ev.data.dog, 'Biscuit', { carryY: 0.7, onPick: () => { ev.data.mode = 'held'; }, onDrop: () => { ev.data.mode = 'follow'; } });
    ev.data.carryables = [ev.data.dc]; ev.data.mode = 'wander'; ev.data.wt = 0;
    ev.quest(0, sp); ev.notify(T.biscuit.notify);
    ev.interactAt(ev.data.dog, (c) => {
      const d = ev.data; if (d.mode === 'held') return [];
      const a = [];
      if (d.mode==='wander'&&!c.time.paused){
        const follow=()=>{ d.mode='follow'; ev.say(T.biscuit.follow); ev.quest(1,d.maisie.position); call(d.lifeAnimal,'follow',ctx.player); };
        a.push({key:'E',label:'Call Biscuit by name',run:()=>{if(!ctx.time.paused)follow();}});
        const inv=ctx.player?.inventory;
        if(inv?.has?.('eggs'))a.push({key:'G',label:'Offer Biscuit your boiled eggs',run:()=>{
          if(ctx.time.paused||d.mode!=='wander'||!inv.remove('eggs',1))return;
          follow();
        }});
      }
      a.push({ key: 'F', label: 'Pick him up', run: () => { ev.carry.pick(d.dc); ev.quest(1, d.maisie.position); } });
      return a;
    }, { priority: 4 });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt, g = d.dog;
    if (d.lifeAnimal) { if (!ev.paused && distXZ(g.position, d.maisie.position) < 3) reunite(ev); return; }
    const tail = g.userData.tail; if (tail) tail.rotation.z = Math.sin((d.wt += sim * 14)) * 0.5;
    if (d.mode === 'wander') {
      const a = d.wt * 0.08; const tx = d.home.x + Math.cos(a) * 3, tz = d.home.z + Math.sin(a) * 3;
      if (sim > 0) { g.rotation.y = Math.atan2(tx - g.position.x, tz - g.position.z); g.position.set(tx, groundY(ev.ctx, tx, tz), tz); }
      if (!d.foundSaid && distXZ(playerPos(ev.ctx), g.position) < 8) { d.foundSaid = true; ev.say(T.biscuit.found); }
    } else if (d.mode === 'follow' && sim > 0) {
      const p = playerPos(ev.ctx), f = playerFwd(ev.ctx); const tx = p.x - f.x * 1.6, tz = p.z - f.z * 1.6;
      const dx = tx - g.position.x, dz = tz - g.position.z, dd = Math.hypot(dx, dz);
      if (dd > 0.4) { const st = Math.min(dd, (dd > 6 ? 6 : 3.2) * sim); g.position.x += (dx / dd) * st; g.position.z += (dz / dd) * st; g.position.y = groundY(ev.ctx, g.position.x, g.position.z); g.rotation.y = Math.atan2(dx, dz); }
    }
    if (d.mode !== 'held' && distXZ(g.position, d.maisie.position) < 3 && !ev.paused) reunite(ev);
  },
};
function reunite(ev) { const d = ev.data; d.mode = 'home'; d.maisie.pose('cheer'); d.maisie.say(T.biscuit.reunion, 4); ev.succeed(T.biscuit.successLines); }

export const roofcatEvent = {
  id: 'roofcat', kind: 'good', window: [8, 20], cooldownH: 60, weight: 0.8, minAct: 1,
  near: (ctx, s, o) => (o?.force || distXZ(playerPos(ctx), door(ctx, 'cornershop')) < 90 ? frontage(ctx, 'cornershop', 0, 0) : null),
  setup(ev, at) {
    const pl = ev.ctx.layout.place('cornershop'); const n = { x: Math.round(Math.sin(at.facing || 0)), z: Math.round(Math.cos(at.facing || 0)) };
    const roof = { x: at.x - n.x * 1.9, z: at.z - n.z * 1.9 }; const h = (pl?.h || 9) + 0.05;
    const pf = frontage(ev.ctx, 'cornershop', 3, 1.6);
    ev.data.patel = ev.actor(CAST.patel, pf.x, pf.z); ev.data.patel.lookAt = roof; ev.data.patel.say(T.roofcat.patel[0], 5);
    ev.data.cat = makeAnimal(ev, 'cat', roof.x, h, roof.z, 'Pumpkin'); ev.data.cat.rotation.y = at.facing || 0; ev.data.roof = roof; ev.data.h = h;
    ev.data.cc = ev.carryObj(ev.data.cat, 'Pumpkin', { carryY: 1.0, onPick: () => { ev.data.mode = 'held'; }, onDrop: () => { ev.data.mode = 'down'; } });
    ev.data.carryables = [ev.data.cc]; ev.data.mode = 'roof';
    ev.quest(0, at); ev.notify(T.roofcat.notify);
    ev.interact({ getPosition: (o) => { const c = ev.data.cat.position; return o.set(c.x, ev.data.mode === 'roof' ? playerPos(ev.ctx).y : c.y, c.z); }, radius: 4.2, priority: 4,
      actions: (c) => {
        const d = ev.data;
        if (d.mode === 'roof') return c.time.paused
          ? [{ key: 'F', label: 'Climb up (it will take a while)', run: () => climb(ev) }]
          : [{ key: 'E', label: 'Call her down', run: () => { d.patel.say('She never listens. Never!', 3); ev.say(T.roofcat.cantReach); } }];
        if (d.mode === 'down') return [{ key: 'F', label: 'Pick up Pumpkin', run: () => ev.carry.pick(d.cc) }];
        return [];
      } });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt;
    if (d.cat.userData.tail) d.cat.userData.tail.rotation.z = Math.sin((d.tt = (d.tt || 0) + sim * 3)) * 0.4;
    if (d.mode === 'roof') d.cat.position.set(d.roof.x, d.h, d.roof.z);
    if (d.mode === 'down' && !ev.paused && distXZ(d.cat.position, d.patel.position) < 4) { d.mode = 'home'; d.patel.say(T.roofcat.reunion, 5); ev.succeed(T.roofcat.successLines); }
  },
};
async function climb(ev) {
  const s = ev.story; if (!ev.paused || s.stillness.busy) return;
  await s.stillness.spend(2 * HOUR, T.roofcat.climb);
  if (ev.state !== 'live') return;
  ev.carry.pick(ev.data.cc); ev.quest(1, ev.data.patel.position);
}
