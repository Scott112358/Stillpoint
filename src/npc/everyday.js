import { patchPlan } from './schedule.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wet = ctx => ['rain', 'storm'].includes(ctx.world?.weather);
const dog = n => !!(n.dogOwner || n.__dog);

// Take the walk out of a free morning, keeping breakfast, commitments and time to get to work.
function windowFor(n) {
  if (n.schedule || n.override || !n.home || n.age < 18 || n.life?.today?.caring) return;
  const m = n.plan?.find(b => b.act === 'morning' && b.kind === 'home' && b.s < 10);
  if (!m) return;
  const next = n.plan[n.plan.indexOf(m) + 1];
  const free = next && !next.act && !next.nudged && ['home', 'leisure', 'stroll', 'browse'].includes(next.kind);
  const start = m.s + 0.42;
  const end = Math.min(11, free ? next.e - 0.2 : m.e - (next?.kind === 'work' ? 1.1 : 0.1));
  if (end - start >= 0.5) return { start, end };
}

export function morningWalks(sys) {
  const windows = new Map(sys.list.map(n => [n, windowFor(n)]));
  for (const n of sys.list) {
    const w = windows.get(n);
    if (!w) continue;
    const mate = sys.byId.get(n.kin?.partner);
    const v = mate?.home === n.home && windows.get(mate);
    const start = v ? Math.max(w.start, v.start) : w.start;
    const end = v ? Math.min(w.end, v.end) : w.end;
    const together = v && end - start >= 0.5 && !sys.ctx.minds?.avoids?.(n.id, mate.id);
    const walkingDog = dog(n) || (together && dog(mate));
    if (!walkingDog && (!together || wet(sys.ctx) || (Math.floor(n.rngSeed) + sys.ctx.time.day) % 3 === 0)) continue;
    const s = together ? start : w.start, e = Math.min(s + 0.95, together ? end : w.end);
    for (const walker of together ? [n, mate] : [n]) {
      windows.delete(walker);
      walker.plan = patchPlan(walker.plan, s, e, 'stroll', walker.home, {
        act: walkingDog ? 'walking the dog' : 'morning walk', circuit: true,
        with: together ? (walker === n ? mate : n).id : null,
      });
    }
  }
}

// The same local pavement landmarks each day, even if the dog changes hands.
export function circuit(L, home) {
  const p = L.place(home)?.entrance;
  if (!p) return [];
  const nodes = L.NAV.nodes.filter(q => (!q.tag || q.tag === 'footpath' || q.tag === 'corner') &&
    distance(p, q) < 65 && distance(p, q) > 12);
  nodes.sort((a, b) => Math.abs(distance(a, p) - 34) - Math.abs(distance(b, p) - 34));
  const first = nodes[0];
  if (!first) return [];
  const second = nodes.find(q => distance(first, q) > 14 && distance(first, q) < 42);
  return [first, second, p].filter(Boolean);
}

export function setCompanion(sys, n) {
  n.walkWith = null;
  const g = n.goal;
  if (!g || n.settled || n.override || n.inside || !['place', 'roam'].includes(g.kind)) return;
  const partner = n.kin?.partner || n.life?.sweetheart;
  const m = sys.byId.get(partner);
  const views=sys.ctx?.town?.society?.thoughts;
  if (views && g.kind==='place' && !(m?.goal?.place===g.place && distance(n.position,m.position)<=8)) {
    // Friends already heading the same way can keep each other company.
    const worried=views.strength(n.id,'safety')>=.42;
    for(const friend of n.friends||[]){
      if(!friend?.position || friend.goal?.kind!=='place' || friend.goal.place!==g.place ||
        friend.hidden || friend.settled || friend.inside || friend.override || distance(n.position,friend.position)>8)continue;
      if(worried || views.strength(friend.id,'safety')>=.42){n.walkWith=friend;return;}
    }
  }
  if (!m || m.goal?.kind !== g.kind || distance(n.position, m.position) > 8) return;
  if (g.kind === 'place' ? g.place === m.goal.place : g.block?.with === m.id && m.goal.block?.with === n.id) n.walkWith = m;
}

export function companionPace(n) {
  const m = n.walkWith;
  if (!m || m.walkWith !== n || m.settled || m.chatWith || m.hidden || m.override || m.carried ||
      m.nav.run || n.nav.run || m.hurry || n.hurry || !m.nav.path || m.nav.arrived) return;
  const a = n.nav.dest, b = m.nav.dest;
  if (!a || !b || distance(a, b) > 8 || distance(n.position, m.position) > 8) return;
  const pace = Math.min(n.walkSpeed, m.walkSpeed);
  const lead = distance(m.position, a) - distance(n.position, a);
  return lead > 1.2 && !n.nav.crossing ? pace * 0.6 : pace;
}

// Step under a nearby shop awning. Keep the original waypoint for when the shower passes.
export function rainBreak(R, n) {
  const ctx = R.ctx, now = ctx.time.worldSeconds;
  if (n.goal?.resume) {
    const reached = n.settled && n.frontSpot && distance(n.frontSpot, n.position) < 1.5;
    if (reached && !n.sheltering) {
      n.sheltering = true;
      n.shelterUntil = now + 240 + R.rng() * 420;
    }
    if (wet(ctx) && (!n.settled || (reached && now < n.shelterUntil))) return true;
    const { resume, dest } = n.goal;
    R.releaseFront(n);
    n.sheltering = false; n.settled = false; n.goal = resume; n.animMode = 'walk';
    R.sys.walker.go(n, dest.x, dest.z);
    return true;
  }
  if (!wet(ctx) || n.hidden || n.inside || n.settled || n.chatWith || n.walkWith || n.look.umbrella ||
      n.nav.crossing || !n.nav.dest || n.exitVia || n.goalBlock?.act === 'town:outing' || n.goalBlock?.act === 'town:circle' ||
      !['browse', 'stroll', 'leisure', 'shop'].includes(n.goalBlock?.kind) ||
      !['place', 'roam'].includes(n.goal?.kind) || now < n.nextShelter || R.L.isOnRoad(n.position.x, n.position.z)) return false;
  for (const id of ['cafe', 'bakery', 'newsagent', 'chippy']) {
    const d = R.doorOf(id);
    if (!d || distance(d, n.position) > 11 || R.sys.hazard?.closed?.(id)) continue;
    const spot = R.frontage(id).find(s => !s.taken && distance(s, d) < 4.5 &&
      R.sys.walker.fix.clear(n.position.x, n.position.z, s.x, s.z));
    if (!spot) continue;
    n.nextShelter = now + 3600;
    spot.taken = n; n.frontSpot = spot;
    n.goal = { kind: 'front', resume: n.goal, dest: n.nav.dest, block: n.goalBlock };
    R.sys.walker.go(n, spot.x, spot.z, { direct: true });
    return true;
  }
  return false;
}

export function watchShopping(sys) {
  sys.ctx.bus.on('econ:sale', ({ buyer, qty, sim, placeId }) => {
    const payer = sys.byId.get(buyer), visitor = sys.currentVisitor;
    const n = visitor?.home && visitor.home === payer?.home ? visitor : payer;
    if (!sim && qty > 0 && n && n.at === placeId &&
      (n.override?.econErrand || ['shop', 'browse', 'errand'].includes(n.goalBlock?.kind))) n.shopping = true;
  });
}

// ECON handles the visit synchronously. The household member paying can be at home.
export function announceArrival(sys, npc, place) {
  const previous = sys.currentVisitor;
  sys.currentVisitor = npc;
  try { sys.ctx.bus.emit('npc:arrived', { npc, place }); }
  finally { sys.currentVisitor = previous; }
}
