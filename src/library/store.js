// Shelf persistence. Books live in memory (a Map of full books); the local server keeps them on disk
// (/api/library: list, GET id, POST save/<id> (409 when 100 are shelved), POST archive/<id>, POST reset).
// With no server (file:// or artifact) they fall back to localStorage. Never more than MAX_BOOKS shelved.
import { MAX_BOOKS, MAX_PAGES } from './categories.js';

const LS_IDX = 'stillpoint.village.library.index', LS_BOOK = 'stillpoint.village.library.book.', LS_ARC = 'stillpoint.village.library.archive';
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } };

export class Store {
  constructor() { this.version=0; this.books = new Map(); this.archived = []; this.server = false; this.ready = false; this.dirty = new Set(); this._timer = 0; this.inflight = new Set(); }

  // Every write to the shelf is tracked, so a save or a load can wait for them: one landing after a load's restore would put
  // a book from the session being left onto the loaded shelf. idle() also waits for any write started while it waits.
  _track(p) { this.inflight.add(p); const done = () => this.inflight.delete(p); p.then(done, done); return p; }
  async idle() { while (this.inflight.size) await Promise.allSettled([...this.inflight]); }

  async init() {
    this.embedded = false;
    try {
      if (location.protocol === 'file:') throw new Error('file');
      const r = await fetch('/api/library', { cache: 'no-store' });
      if (!r.ok) throw new Error('no server');
      const { books } = await r.json(); this.server = true;
      const ids = (books || []).map((b) => b.id), q = [...ids];
      await Promise.all(Array.from({ length: 6 }, async () => { for (let id = q.shift(); id; id = q.shift()) { try { const rr = await fetch(`/api/library/${id}`, { cache: 'no-store' }); if (rr.ok) this._put(await rr.json()); } catch {} } }));
    } catch {
      this.server = false;
      try { for (const id of JSON.parse(lsGet(LS_IDX) || '[]')) { const b = JSON.parse(lsGet(LS_BOOK + id) || 'null'); if (b) this._put(b); } this.archived = JSON.parse(lsGet(LS_ARC) || '[]'); } catch {}
    }
    this.ready = true; return this;
  }
  _put(b) {
    if (!b?.id || !Array.isArray(b.pages)) return null;
    b.pages = b.pages.filter((p) => typeof p === 'string' && p.trim()).slice(0, MAX_PAGES);
    if (!b.pages.length) return null;
    b.reads = b.reads || 0; b.readers = b.readers || {}; this.books.set(b.id, b); this.version++; return b;
  }
  get count() { return this.books.size; }
  // Browser slots carry their own circulating books. Permanent editions
  // come from the catalogue. Never overwrite another world's loose files
  // when loading one of these slots, even if the server is back online.
  snapshot() { return structuredClone({ books: this.list(), archived: this.archived }); }
  restore(snapshot) {
    if (!Array.isArray(snapshot?.books)) return; // legacy slot uses its existing shelf
    clearTimeout(this._timer); this._timer = 0; this.dirty.clear();
    this.embedded = true;
    this.books.clear(); this.version++;
    const { books, archived } = structuredClone(snapshot);
    for (const b of books.slice(0, MAX_BOOKS)) this._put(b);
    this.archived = Array.isArray(archived) ? archived : [];
  }
  get full() { return this.books.size + (this.archiving||0) >= MAX_BOOKS; }
  get(id) { return this.books.get(id) || null; }
  list() { return [...this.books.values()]; }

  // Shelve a finished book. Resolves { ok, full }. Refuses empty text and anything past 50 pages (truncates).
  save(book) { return this._track(this._save(book)); }
  async _save(book) {
    if (!book?.id || !book.title || !Array.isArray(book.pages)) return { ok: false, why: 'bad book' };
    const pages = book.pages.map((p) => String(p || '').trim()).filter(Boolean).slice(0, MAX_PAGES);
    if (!pages.length) return { ok: false, why: 'no text' };
    const isNew = !this.books.has(book.id);
    if (isNew && this.full) return { ok: false, full: true };
    const b = this._put({ ...book, pages }); if (!b) return { ok: false, why: 'bad book' };
    if (this.embedded) return { ok: true, book: b };
    if (this.server) {
      try {
        const r = await fetch(`/api/library/save/${book.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
        if (r.status === 409) { this.books.delete(book.id); return { ok: false, full: true }; }
        if (!r.ok) { this.books.delete(book.id); return { ok: false, why: `server ${r.status}` }; }
      } catch { this.server = false; this._lsWrite(b); }
    } else this._lsWrite(b);
    return { ok: true, book: b };
  }
  _lsWrite(b) { lsSet(LS_BOOK + b.id, JSON.stringify(b)); lsSet(LS_IDX, JSON.stringify([...this.books.keys()])); }
  // Reads change often; persist them in batches, not on every page turn.
  touch(id) { this.dirty.add(id); if (!this._timer) this._timer = setTimeout(() => { this._timer = 0; this.flush(); }, 8000); }
  flush() { return this._track(this._flush()); }
  async _flush() {
    const ids = [...this.dirty]; this.dirty.clear();
    if (this.embedded) return;
    for (const id of ids) { const b = this.books.get(id); if (!b) continue; if (this.server) { try { await fetch(`/api/library/save/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); } catch {} } else this._lsWrite(b); }
  }
  archive(id, reason = '') { return this._track(this._archive(id, reason)); }
  async _archive(id, reason) {
    const b = this.books.get(id); if (!b) return false;
    this.books.delete(id); this.version++;
    if (!this.embedded && this.server) {
      this.archiving=(this.archiving||0)+1;
      const response=await fetch(`/api/library/archive/${id}`, { method: 'POST' }).catch(()=>null);
      this.archiving--;
      if (!response?.ok) { this._put(b); return false; }
    }
    this.archived.push({ id, title: b.title, author: b.author, authorId:b.authorId, category: b.category, reads: b.reads, reason });
    if (this.archived.length > 400) this.archived.shift();
    if (this.embedded) return true;
    if (!this.server) { lsSet(LS_BOOK + id, null); lsSet(LS_IDX, JSON.stringify([...this.books.keys()])); lsSet(LS_ARC, JSON.stringify(this.archived)); }
    return true;
  }
  // New game: the old shelf is moved aside on the server (never deleted); locally it is cleared.
  reset() { return this._track(this._reset()); }
  async _reset() {
    this.embedded = false;
    this.books.clear(); this.version++; this.archived = []; this.dirty.clear();
    if (this.server) { // a shelf with anything real on it (a book by a townsperson, or any read) is moved aside whole; an untouched seed shelf is only archived book by book (no pile of folders from repeated new games)
      try {
        const j = await (await fetch('/api/library', { cache: 'no-store' })).json(), bs = j.books || [];
        if (bs.some((b) => !String(b.id).startsWith('seed_') || b.reads > 0)) await fetch('/api/library/reset', { method: 'POST' });
        else await Promise.all(bs.map((b) => fetch(`/api/library/archive/${b.id}`, { method: 'POST' }).catch(() => null)));
      } catch {} }
    else { for (const k of Object.keys(localStorage || {})) if (k.startsWith(LS_BOOK)) lsSet(k, null); lsSet(LS_IDX, '[]'); lsSet(LS_ARC, '[]'); }
  }
}
