// Tiny global event bus. Modules talk through this instead of importing each other.
// Known events are listed in ARCHITECTURE.md. Handlers must not throw (errors are caught and logged).
class Bus {
  constructor() { this.h = new Map(); }
  on(evt, fn) { if (!this.h.has(evt)) this.h.set(evt, new Set()); this.h.get(evt).add(fn); return () => this.off(evt, fn); }
  once(evt, fn) { const off = this.on(evt, (p) => { off(); fn(p); }); return off; }
  off(evt, fn) { this.h.get(evt)?.delete(fn); }
  emit(evt, payload) {
    const s = this.h.get(evt);
    if (s) for (const fn of [...s]) { try { fn(payload); } catch (e) { console.error(`[bus] handler for ${evt} failed`, e); } }
    const any = this.h.get('*'); if (any) for (const fn of any) { try { fn(evt, payload); } catch {} }
  }
}
export const bus = new Bus();
