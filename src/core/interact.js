// Interaction registry. Anything the player can act on registers here.
// The player module queries `nearest()` each frame and shows the prompt.
//
// ctx.interact.register({
//   id: 'npc_12',
//   kind: 'npc' | 'animal' | 'vehicle' | 'item' | 'door' | 'seat' | 'story' | ...,
//   getPosition: (out:THREE.Vector3) => out,      // world position (feet/base)
//   radius: 2.2,                                   // how close the player must be (metres)
//   height: 1.7,                                   // for the floating prompt
//   actions: (ctx) => [                            // evaluated live; return [] to hide
//      { key: 'E', label: 'Talk', run: (ctx) => {...} },
//      { key: 'F', label: 'Move her', run: (ctx) => {...} },
//   ],
//   priority: 0,                                   // higher wins ties (story items > npcs)
// })  -> returns an unregister function
//
// Actions decide for themselves whether they're available while paused.
// Convention: check ctx.time.paused inside actions().
import * as THREE from 'three';

export class InteractRegistry {
  constructor() { this.items = new Map(); this._v = new THREE.Vector3(); }
  register(item) {
    if (!item.id) item.id = `int_${Math.random().toString(36).slice(2)}`;
    this.items.set(item.id, item);
    return () => this.items.delete(item.id);
  }
  unregister(id) { this.items.delete(id); }
  // Nearest item with at least one action, within its radius, roughly in front of `forward`.
  nearest(ctx, pos, forward) {
    let best = null, bestScore = Infinity;
    for (const it of this.items.values()) {
      const p = it.getPosition(this._v);
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const r = it.radius ?? 2;
      // Most registered counters and residents are streets away. Preserve
      // the exact radius and tie-break calculation for nearby candidates.
      if (Math.abs(dx) > r || Math.abs(dz) > r || Math.abs(p.y - pos.y) > 4) continue;
      const d = Math.hypot(dx, dz);
      if (d > r) continue;
      // In the two-storey house a chair can be directly below the bed.
      // Keep actions on the player's side of partitions and the stair rail.
      const house=ctx.world?.home?.house;
      if (house?.roomAt && (it.kind==='seat' || /^home_/.test(it.id)) &&
          house.roomAt(pos)!==house.roomAt(p)) continue;
      let facing = 1;
      if (forward && d > 0.3) facing = (dx * forward.x + dz * forward.z) / d; // -1..1
      if (facing < -0.2) continue;
      const score = d - facing * 0.8 - (it.priority || 0) * 1.5;
      if (score >= bestScore) continue;
      let acts; try { acts = it.actions(ctx); } catch (e) { console.warn('interact actions failed', it.id, e); continue; }
      if (!acts || !acts.length) continue;
      best = { item: it, actions: acts, distance: d }; bestScore = score;
    }
    return best;
  }
}
