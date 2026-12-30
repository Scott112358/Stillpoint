// Every seat in the world, for "E: Sit". The list comes from the world's furniture registry (ctx.furniture.seats:
// chairs, stools, armchairs, sofas, benches, pews, school desks, picnic and café tables, interior seat spots and
// the outdoor benches / bus stops / shelters), falling back to the scanned benches when there is no registry.
// A seat an NPC is using (sitting on it, or has claimed it as their spot or bench seat) offers nothing.
// Each seat also gets a stand-up point that is not inside a table or a wall.

import { splitBench } from '../core/bench.js';
import { giftAction } from '../npc/handover.js';
import { visible } from './desk-talk.js';
import { beside, free } from './clearance.js';

export function canReachSeat(ctx, s) {
  const {world,player:{position:p}} = ctx;
  if (Math.abs((s.y ?? p.y) - p.y) > 1.2) return false;
  if (!world?.isIndoors || s.place === 'home') return true;
  return world.isIndoors(p.x,p.z,p.y) === world.isIndoors(s.x,s.z,s.y) &&
    visible(world,p,s,undefined,s.furn);
}

export function collectSeats(ctx, benches) {
  const F = ctx.furniture;
  if (!F?.seats?.length) return benches.flatMap(b => splitBench({ ...b, kind: b.busStop ? 'busstop' : 'parkbench' }));
  const out = [];
  for (const s of F.seats) {
    if (s.kind === 'parkbench' || s.kind === 'busstop') out.push(...splitBench(s));
    else out.push({ ...s });
  }
  return out;
}

// Match a real piece of furniture on the same floor after everyone
// has loaded. Retain the safe standing position if the chair is taken.
export function loadedSeat(ctx,saved) {
  if(!saved)return;
  const seats=ctx.player.seats||collectSeats(ctx,[]);
  return seats.find(b=>b.kind===saved.kind&&b.place===saved.place&&
    Math.abs(b.x-saved.x)<.05&&Math.abs(b.z-saved.z)<.05&&
    Math.abs((b.y??0)-(saved.y??0))<.1&&!seatTaker(ctx,b));
}

// The NPC sitting on (or heading for) this seat, or null.
export function seatTaker(ctx, s) {
  const list = ctx.npcs?.list; if (!list) return null;
  for (let i = 0; i < list.length; i++) {
    const n = list[i]; if (!n.position || n.despawned || n.life?.dead) continue;
    const t = n.spot || n.bench;
    if (t && Number.isFinite(t.x) && Math.abs(t.x - s.x) < 0.45 && Math.abs(t.z - s.z) < 0.45) return n;
    if (!n.hidden && !n.carried && !n.onBus && !n.driving &&
        Math.abs((n.position.y??0)-(s.y??0))<1.2 &&
        Math.abs(n.position.x - s.x) < 0.45 && Math.abs(n.position.z - s.z) < 0.45) return n;
  }
  return null;
}

// Where to stand when you get up: in front if that is clear, else behind, else to a side (a chair at a table
// faces the table, so "in front" is usually the table).
export function standSpot(ctx, s) {
  // Return to the walkable side of the chair. An empty gap behind a desk
  // can fit a player without offering any route back into the room.
  const from = ctx.player?._sitFrom;
  const distance = from && Math.hypot(from.x-s.x,from.z-s.z);
  if (distance > 0.4 && distance <= 1.91 && ctx.world?.collide) {
    const p = beside(ctx,s,from);
    if (p) return p;
  }
  const W = ctx.world, fx = Math.sin(s.rotY || 0), fz = Math.cos(s.rotY || 0), rx = fz, rz = -fx;
  const tries = [[fx, fz, 0.85], [-fx, -fz, 0.75], [rx, rz, 0.75], [-rx, -rz, 0.75], [fx + rx, fz + rz, 0.65], [fx - rx, fz - rz, 0.65], [-fx + rx, -fz + rz, 0.65], [-fx - rx, -fz - rz, 0.65], [-fx, -fz, 1.2], [fx, fz, 1.3], [rx, rz, 1.1], [-rx, -rz, 1.1], [fx + rx, fz + rz, 1.15], [fx - rx, fz - rz, 1.15]]; // armchairs have a wide footprint
  // Narrow gaps between pews and rows of chairs.
  tries.unshift([fx,fz,0.75], [fx,fz,0.7], [-fx,-fz,0.7]);
  let fallback;
  for (const [dx, dz, d] of tries) {
    const l = Math.hypot(dx, dz), x = s.x + (dx / l) * d, z = s.z + (dz / l) * d;
    if(W?.blocked?.(x,z,.4)||W?.isIndoors?.(x,z,s.y)!==W?.isIndoors?.(s.x,s.z,s.y))continue;
    if(W&&!visible(W,s,{x,z},d,s.furn))continue;
    if(free(ctx,x,z,s.y??0))return {x,z};
    fallback??={x,z};
  }
  return fallback || (from&&distance<=1.91? {x:from.x,z:from.z}:{x:s.x,z:s.z});
}

// Chairs lock the player's facing, so a companion beside them on a bench
// is just as reachable as one directly across a café table.
function nearbyTalk(ctx) {
  if (ctx.time.paused || !ctx.player.sitting) return null;
  const p = ctx.player.position;
  let best = null, score = Infinity;
  for (const item of ctx.interact.items.values()) {
    const n = item.npc;
    if (!n || n.hidden || n.noInteract || n.carried || n.talkingToPlayer || n.despawned ||
        n.life?.dead || n.life?.collapsed || n._hzHold || n.animMode === 'lie') continue;
    const q = n.position;
    if (!q || Math.abs(q.y - p.y) > 1.2) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > Math.min(2.4, item.radius ?? 2)) continue;
    if (ctx.world.isIndoors(q.x, q.z, q.y) !== ctx.world.playerIndoors) continue;
    if (!visible(ctx.world,p,q,d)) continue;
    const companion = n.override?.type === 'follow' && n.override.target === 'player' ||
      n.override?.plan && ctx.phones?.plans?.openFor?.(n.id)?.some(r=>r.id===n.override.plan&&r.state==='met');
    const rank = d - (companion ? 6 : n.animMode === 'sit' ? 3 : 0);
    if (rank > score || (rank === score && item.priority <= best.item.priority)) continue;
    const action = item.actions(ctx).find(a => a.talk);
    if (action) { best = { item, action }; score = rank; }
  }
  return best;
}

export function seatedActions(ctx) {
  const actions = [{ key: 'E', label: 'Stand up', run: () => ctx.player.stand() }];
  const talk = nearbyTalk(ctx);
  if (talk) actions.push({ key: 'F', label: talk.action.label, deskSpeaker:talk.item.npc, run: () => {
    // A key press can land between prompt updates. Never switch speakers.
    const now = nearbyTalk(ctx);
    if (now?.item === talk.item) return now.action.run(ctx);
  } });
  // Sitting replaces the standing prompts. Keep the desk usable from its
  // chair, and let a reader browse the shelves from a reading chair.
  if (ctx.ui?.openBookReader && ctx.library?.loans?.here?.()) {
    const computer=ctx.library.loans.atComputer();
    if (computer || !talk) {
      actions.push({key:talk?'G':'F', label:computer?'Use the library computer':'Browse library books', run:()=>{
        if (!ctx.player.sitting || !ctx.library.loans.here()) return;
        ctx.ui.openBookReader(computer?{view:'write'}:{});
      }});
      return actions;
    }
  }
  const gift=talk&&giftAction(ctx,talk.item.npc);
  if(gift)actions.push({...gift,deskSpeaker:talk.item.npc,run:()=>{
    if(nearbyTalk(ctx)?.item===talk.item)return gift.run();
  }});
  return actions;
}
