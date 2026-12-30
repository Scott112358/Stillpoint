// Where memory files live: saves/minds/<npcId>.json through the local server (batched), else localStorage
// (one compact blob, best effort), and always inside the normal save via serialize().
// Disk writes are off in automated browsers (navigator.webdriver) unless ?mindsio=1, so other agents' test
// runs never touch the user's saves/minds folder.
const LS = 'stillpoint.village.minds.v1';
const served = () => typeof location !== 'undefined' && /^https?:$/.test(location.protocol);

export class Persist {
  constructor(ctx) {
    this.ctx = ctx; const q = ctx.qp('mindsio', '');
    this.enabled = q === '1' || (q !== '0' && !(typeof navigator !== 'undefined' && navigator.webdriver));
    this.server = null; this.stats = { flushes: 0, files: 0, bytes: 0, errors: 0, lastMs: 0, mode: 'none' };
    this.busy = false;
  }
  probe() { return (this._probe ||= this._doProbe()); }
  async _doProbe() {
    if (!this.enabled || !served()) { this.server = false; this.stats.mode = this.enabled ? 'localStorage' : 'off'; return false; }
    try { const r = await fetch('/api/minds', { cache: 'no-store' }); this.server = r.ok; } catch { this.server = false; }
    this.stats.mode = this.server ? 'server' : 'localStorage';
    return this.server;
  }
  // files: {id: diskObj}. Sent in chunks so one request stays small.
  async write(files) {
    if (!this.enabled) return 0; await this.probe();
    const ids = Object.keys(files); if (!ids.length) return 0;
    const t0 = performance.now(); let n = 0;
    if (this.server) {
      for (let i = 0; i < ids.length; i += 40) {
        const chunk = {}; for (const id of ids.slice(i, i + 40)) chunk[id] = files[id];
        const body = JSON.stringify({ files: chunk }); this.stats.bytes += body.length;
        try { const r = await fetch('/api/minds/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body }); if (r.ok) n += (await r.json()).written || 0; else this.stats.errors++; } catch { this.stats.errors++; }
      }
    } else {
      try { const all = JSON.parse(localStorage.getItem(LS) || '{}'); Object.assign(all, files); localStorage.setItem(LS, JSON.stringify(all)); n = ids.length; } catch { this.stats.errors++; }
    }
    this.stats.flushes++; this.stats.files += n; this.stats.lastMs = Math.round(performance.now() - t0);
    return n;
  }
  // parts: ['"id":{...json...}', ...] already stringified a few per frame by the caller; one POST per call
  async writeParts(parts) {
    if (!this.enabled || !parts.length) return 0; await this.probe();
    if (!this.server) { const files = {}; for (const p of parts) Object.assign(files, JSON.parse(`{${p}}`)); return this.write(files); }
    const body = `{"files":{${parts.join(',')}}}`; this.stats.bytes += body.length; const t0 = performance.now();
    try { const r = await fetch('/api/minds/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body }); this.stats.flushes++; this.stats.lastMs = Math.round(performance.now() - t0); if (r.ok) { const n = (await r.json()).written || 0; this.stats.files += n; return n; } } catch {}
    this.stats.errors++; return 0;
  }
  async readAll() {
    if (!this.enabled) return {}; await this.probe();
    if (this.server) {
      try {
        const { ids } = await (await fetch('/api/minds', { cache: 'no-store' })).json(); const out = {};
        for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map(async (id) => { try { const r = await fetch(`/api/minds/${id}`, { cache: 'no-store' }); if (r.ok) out[id] = await r.json(); } catch {} }));
        return out;
      } catch { return {}; }
    }
    try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; }
  }
  async readOne(id) {
    if (this.server) { try { const r = await fetch(`/api/minds/${id}`, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } }
    try { return JSON.parse(localStorage.getItem(LS) || '{}')[id] || null; } catch { return null; }
  }
  async reset() {
    if (!this.enabled) return; await this.probe();
    if (this.server) { try { await fetch('/api/minds/reset', { method: 'POST' }); } catch {} }
    else { try { localStorage.removeItem(LS); } catch {} }
  }
}
