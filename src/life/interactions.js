// Everything the player can do with life: pet / feed / pick up animals, look inside stopped cars.
import { momentFor, pickMoment, ANIMAL } from './moments.js';

export function registerInteractions(ctx, life) {
  const { traffic, birds, pets } = life;
  const off = [];
  const reg = (it) => { off.push(ctx.interact.register(it)); };
  const paused = () => !!ctx.time.paused;
  const say = (text, kind, extra = {}) => {
    const ui = ctx.ui;
    if (ui?.subtitle) ui.subtitle(text, 6); else if (ui?.toast) ui.toast(text, { duration: 6 });
    ctx.bus.emit('life:moment', { text, kind, ...extra });
  };
  const toast = (text) => { if (ctx.ui?.toast) ctx.ui.toast(text); else if (ctx.ui?.subtitle) ctx.ui.subtitle(text, 3); };
  const hasBread = () => !!(ctx.player?.inventory?.has?.('bread'));

  // vehicles: while paused, E = look inside
  const vehItem = (v) => ({
    id: `life_${v.id}`, kind: 'vehicle', radius: v.half + 1.4, height: 1.7, priority: 0,
    getPosition: (o) => o.set(v.x, 0, v.z),
    actions: () => {
      const pl = ctx.player;
      if (!v.active || v.driven || pl?.driving || pl?.riding) return [];
      const acts = [];
      if (paused() && !v.own) {
        const label = v.parked ? 'Look inside' : v.model === 'bus' ? 'Look through the window' : 'Look inside';
        acts.push({ key: 'E', label, run: () => { say(v.moment || (v.moment = momentFor(v, ctx.time.day)), 'vehicle', { vehicle: v }); } });
      }
      const key = acts.length ? 'F' : 'E';
      if (v.parked && pl?.enterVehicle && !pl.carrying) acts.push({ key, label: v.own ? 'Get in your car' : 'Get in', run: () => { pl.enterVehicle(v); } });
      else if (life.bus?.canBoard?.(v)) acts.push({ key, label: 'Get on the bus', run: () => { life.bus.board(v); } });
      return acts;
    },
  });
  for (const v of traffic.pool) reg(vehItem(v));
  for (const v of traffic.parked) reg(vehItem(v));

  // cats and dogs
  for (const a of pets.all) reg(animalItem(a));
  function animalItem(a) {
    return {
      id: `life_${a.id}`, kind: 'animal', radius: a.kind === 'dog' ? 2.7 : 2.3, height: a.kind === 'dog' ? 0.9 : 0.5, priority: 1,
      getPosition: (o) => o.set(a.x, a.y, a.z),
      actions: () => {
        if (a.carried) return [];
        if (paused()) {
          const acts = [{ key: 'E', label: `Look at ${a.name}`, run: () => say(pickMoment(ANIMAL[a.kind], a.id + ctx.time.day), 'animal', { animal: a }) }];
          if (a.small) acts.push({ key: 'F', label: `Pick up ${a.name}`, run: () => pets.pickUp(a) });
          return acts;
        }
        if (a.jump) return [];
        const actor=ctx.animalCare?.find(a);
        if(actor)return ctx.animalCare.actions(actor);
        return [{ key: 'E', label: a.kind === 'dog' && a.owner ? `Pet ${a.name}` : `Pet ${a.name}`, run: () => pets.pet(a) }];
      },
    };
  }

  // birds: pigeons, perched gulls and ducks can be picked up while the world is still
  const birdItem = (b) => ({
    id: `life_${b.id}`, kind: 'animal', radius: 1.9, height: 0.4, priority: 1,
    getPosition: (o) => o.set(b.x, b.y, b.z),
    actions: () => {
      if (b.carried) return [];
      if (!paused()) return [];
      const reachable = b.mode !== 'fly' && b.mode !== 'land' && b.mode !== 'startle' || b.y < 2.6;
      if (!reachable) return [{ key: 'E', label: `Look at the ${b.kind}`, run: () => say(pickMoment(ANIMAL[b.kind], b.id + ctx.time.day), 'animal', { animal: b }) }];
      return [
        { key: 'E', label: `Look at the ${b.kind}`, run: () => say(pickMoment(ANIMAL[b.kind], b.id + ctx.time.day), 'animal', { animal: b }) },
        { key: 'F', label: `Pick up the ${b.kind}`, run: () => birds.pickUp(b) },
      ];
    },
  });
  for (const b of birds.pigeons) reg(birdItem(b));
  for (const b of birds.flocks[3]) reg(birdItem(b));
  for (const b of birds.ducks) reg(birdItem(b));
  // flying gulls overhead, frozen: the look is the whole point
  for (const b of birds.gulls) if (b.flock !== 3) reg({
    id: `life_${b.id}`, kind: 'animal', radius: 2.2, height: 0.4, priority: 1, getPosition: (o) => o.set(b.x, b.y, b.z),
    actions: () => (paused() ? [{ key: 'E', label: 'Look at the gull', run: () => say(pickMoment(ANIMAL.gull, b.id + ctx.time.day), 'animal', { animal: b }) }] : []),
  });

  // feeding spots: the pond and the square (bread from the player inventory)
  const P = birds.pond;
  reg({
    id: 'life_pond_feed', kind: 'animal', radius: Math.max(P.rx, P.rz) + 3.2, height: 1.0, priority: 0,
    getPosition: (o) => o.set(P.x, 0, P.z),
    actions: () => {
      if (paused()) return [];
      const pl = ctx.player; if (!pl) return [];
      if (!hasBread()) return [{ key: 'E', label: 'Watch the ducks', run: () => toast('You have nothing for them. They know.') }];
      return [{ key: 'E', label: 'Feed the ducks', run: () => {
        if(paused()||!hasBread()||!pl.inventory.remove('bread',1))return;
        const dx = pl.position.x - P.x, dz = pl.position.z - P.z, d = Math.hypot(dx, dz) || 1; const k = Math.min(0.75, (Math.max(P.rx, P.rz) - 1.5) / d);
        birds.dropCrumbs(P.x + dx * Math.min(k, 0.8 * Math.min(P.rx, P.rz) / d), P.z + dz * Math.min(k, 0.8 * Math.min(P.rx, P.rz) / d), true);
        ctx.bus.emit('life:feed', { kind: 'duck' });
      } }];
    },
  });
  const pc = birds.pigeonC;
  reg({
    id: 'life_pigeon_feed', kind: 'animal', radius: pc.r + 3, height: 1.0, priority: 0,
    getPosition: (o) => o.set(pc.x, 0, pc.z),
    actions: () => {
      if (paused() || !hasBread()) return [];
      const pl = ctx.player; const f = pl.forward || { x: 0, z: -1 };
      return [{ key: 'E', label: 'Scatter crumbs for the pigeons', run: () => {
        if(paused()||!hasBread()||!pl.inventory.remove('bread',1))return;
        birds.dropCrumbs(pl.position.x + f.x * 2.2, pl.position.z + f.z * 2.2, false);
        ctx.bus.emit('life:feed', { kind: 'pigeon' });
      } }];
    },
  });

  return () => { for (const f of off) f(); };
}
