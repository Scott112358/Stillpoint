// Fleet: per-model body slots and the shared wheel / lamp / glow budgets for every road vehicle.
// These are pure counters (the pixel view paints vehicles from x/z/yaw), but the caps still decide how many
// parked cars the town gets: an alloc returns -1 when its budget is full and the caller skips that car.
import { SPEC } from './vehspec.js';

const CAP = { hatch: 84, estate: 44, van: 26, taxi: 9, police: 3, ambulance: 3, bus: 4, fire: 2 };
const LAMPS_PER = 13, WHEELS = 540, LAMPS = 760, GLOW = 140;

export class Fleet {
  constructor() {
    this.spec = {}; this.used = {};
    for (const k of Object.keys(SPEC)) { this.spec[k] = { ...SPEC[k], wheelsN: 4 }; this.used[k] = 0; }
    this.wUsed = 0; this.lUsed = 0; this.gUsed = 0;
  }
  // slots are handed out contiguously and never returned
  allocBody(model) { const i = this.used[model]++; if (i >= CAP[model]) { this.used[model]--; return -1; } return i; }
  allocWheels(n) { const i = this.wUsed; if (i + n > WHEELS) return -1; this.wUsed += n; return i; }
  allocLamps(n) { const i = this.lUsed; if (i + n > LAMPS) return -1; this.lUsed += n; return i; }
  allocGlow(n) { const i = this.gUsed; if (i + n > GLOW) return -1; this.gUsed += n; return i; }
}
export { LAMPS_PER };
