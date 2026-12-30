// Stillpoint local server. Zero dependencies: Node 18+ only.
//   node server.mjs            → http://127.0.0.1:5177
// Serves the built game from dist/ and proxies AI requests to OpenRouter so the
// API key stays in .env on this machine and never reaches the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSnapshots } from './server-snapshots.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

// ── .env loader (KEY=value lines, # comments) ────────────────────────────────
const isolated = process.argv.includes('--offline-test');
if (isolated && !process.env.SAVES_DIR) throw Error('An isolated test needs a scratch save directory');
const env = {};
if (!isolated) try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env: game runs with offline NPCs */ }
const KEY = isolated ? '' : process.env.OPENROUTER_API_KEY || env.OPENROUTER_API_KEY || '';
const PORT = +(process.env.PORT || env.PORT || 5177);
const MODELS = {
  chat: env.MODEL_CHAT || 'anthropic/claude-haiku-5.5',
  think: env.MODEL_THINK || env.MODEL_CHAT || 'anthropic/claude-haiku-5.5',
  ambient: env.MODEL_AMBIENT || 'anthropic/claude-haiku-5.5',
};
const DIST = path.join(ROOT, process.env.DIST || 'dist');
const MODEL_DECIDE = env.MODEL_DECIDE || '~typesafe/jev-latest'; // TypeSafe Jev: typed decisions, ~0.2-0.5 s
const MAX_SPEND = +(env.MAX_SPEND_USD_PER_DAY || 2);

// ── spend guard, persisted per day ───────────────────────────────────────────
const USAGE_FILE = path.join(ROOT, '.brain-usage.json');
let usage = { day: '', cost: 0, requests: 0 };
if (!isolated) try { usage = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8')); } catch {}
const today = () => new Date().toISOString().slice(0, 10);
function addCost(c) {
  if (usage.day !== today()) usage = { day: today(), cost: 0, requests: 0 };
  usage.cost += c || 0; usage.requests++;
  try { fs.writeFileSync(USAGE_FILE, JSON.stringify(usage)); } catch {}
}
const overBudget = () => usage.day === today() && usage.cost >= MAX_SPEND;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); req.on('error', reject);
  });
}

let inflight = 0; const MAX_INFLIGHT = 8, UPSTREAM_MS = 30000; // proxy limits: concurrent upstream calls, and a hard timeout so a hung call frees its slot
async function brain(req, res) {
  if (!KEY) return send(res, 503, { error: 'no key' });
  if (overBudget()) return send(res, 429, { error: `daily budget of $${MAX_SPEND} reached` });
  let body; try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: 'bad json' }); }
  if (!body || typeof body !== 'object') return send(res, 400, { error: 'bad json' });
  if (inflight >= MAX_INFLIGHT) return send(res, 429, { error: 'too many requests in flight' });
  const tier = ['chat', 'think', 'ambient'].includes(body.tier) ? body.tier : 'ambient';
  const messages = Array.isArray(body.messages) ? body.messages.slice(-24).filter((m) => m && typeof m === 'object').map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 6000) })) : [];
  if (body.system) messages.unshift({ role: 'system', content: String(body.system).slice(0, 12000) });
  const payload = { model: MODELS[tier], messages, max_tokens: Math.min(+body.maxTokens || 220, 900), temperature: Math.min(Math.max(+body.temperature || 0.85, 0), 1.5), usage: { include: true }, reasoning: { enabled: false } };
  inflight++;
  try {
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(UPSTREAM_MS),
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', 'HTTP-Referer': 'http://127.0.0.1', 'X-Title': 'Stillpoint' },
      body: JSON.stringify(payload),
    });
    const j = await r.json();
    if (!r.ok) return send(res, r.status, { error: j?.error?.message || `openrouter ${r.status}` });
    addCost(j.usage?.cost);
    send(res, 200, { text: j.choices?.[0]?.message?.content ?? '', usage: j.usage, model: j.model });
  } catch (e) { send(res, 502, { error: e.message }); } finally { inflight--; }
}

// Jev decisions: { state:{...}, questions:{ name:{type:'choice'|'noul'|'score', instructions, criteria} } }
async function decide(req, res) {
  if (!KEY) return send(res, 503, { error: 'no key' });
  if (overBudget()) return send(res, 429, { error: `daily budget of $${MAX_SPEND} reached` });
  let body; try { body = JSON.parse(await readBody(req, 64 * 1024)); } catch { return send(res, 400, { error: 'bad json' }); }
  if (!body || typeof body.state !== 'object' || typeof body.questions !== 'object') return send(res, 400, { error: 'state and questions required' });
  try {
    const r = await fetch('https://openrouter.ai/api/alpha/decisions', {
      method: 'POST', signal: AbortSignal.timeout(UPSTREAM_MS),
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json', 'HTTP-Referer': 'http://127.0.0.1', 'X-Title': 'Stillpoint' },
      body: JSON.stringify({ model: MODEL_DECIDE, state: body.state, questions: body.questions }),
    });
    const j = await r.json();
    if (!r.ok) return send(res, r.status, { error: j?.error?.message || `openrouter ${r.status}` });
    addCost(j.usage?.cost);
    send(res, 200, { answers: j.answers, usage: j.usage, model: j.model });
  } catch (e) { send(res, 502, { error: e.message }); }
}

const SAVE_DIR = process.env.SAVES_DIR ? path.resolve(process.env.SAVES_DIR) : path.join(ROOT, 'saves', 'village'); // SAVES_DIR: tests point this at a temp folder
// Each NPC's memory file lives at saves/minds/<npcId>.json, readable by a human.
const MIND_DIR = path.join(SAVE_DIR, 'minds');
// Library books: saves/library/<bookId>.json (shelved) and saves/library/archive/<bookId>.json.
const LIB_DIR = path.join(SAVE_DIR, 'library');
const snaps = createSnapshots({ saveDir: SAVE_DIR, mindDir: MIND_DIR, libDir: LIB_DIR }); // per-slot copies of those two folders (server-snapshots.mjs)
async function library(req, res, url) {
  const rest = url.pathname.slice('/api/library'.length).replace(/^\//, '');
  const okId = (s) => (/^[a-z0-9_-]{1,80}$/i.test(s || '') ? s : null);
  try {
    if (req.method === 'GET' && !rest) {
      let books = []; try { books = fs.readdirSync(LIB_DIR).filter((f) => f.endsWith('.json')).map((f) => { try { const b = JSON.parse(fs.readFileSync(path.join(LIB_DIR, f), 'utf8')); return { id: b.id, title: b.title, author: b.author, category: b.category, pages: b.pages?.length || 0, status: b.status, reads: b.reads || 0, published: b.published }; } catch { return null; } }).filter(Boolean); } catch {}
      return send(res, 200, { books });
    }
    if (req.method === 'GET') { const id = okId(rest); if (!id) return send(res, 400, { error: 'bad id' }); try { return send(res, 200, fs.readFileSync(path.join(LIB_DIR, `${id}.json`), 'utf8')); } catch { return send(res, 404, { error: 'none' }); } }
    if (req.method === 'POST' && rest.startsWith('save/')) {
      const id = okId(rest.slice(5)); if (!id) return send(res, 400, { error: 'bad id' });
      const b = JSON.parse(await readBody(req, 2 * 1024 * 1024)); if ((b.pages?.length || 0) > 50) return send(res, 400, { error: 'max 50 pages' });
      fs.mkdirSync(LIB_DIR, { recursive: true });
      const file = path.join(LIB_DIR, `${id}.json`);
      if (!fs.existsSync(file) && fs.readdirSync(LIB_DIR).filter((f) => f.endsWith('.json')).length >= 100) return send(res, 409, { error: 'shelves full (100 books): archive one first' });
      const txt = JSON.stringify({ ...b, id }, null, 1); fs.writeFileSync(file, txt); snaps.note('library', `${id}.json`, txt); return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && rest.startsWith('archive/')) {
      const id = okId(rest.slice(8)); if (!id) return send(res, 400, { error: 'bad id' });
      fs.mkdirSync(path.join(LIB_DIR, 'archive'), { recursive: true }); fs.renameSync(path.join(LIB_DIR, `${id}.json`), path.join(LIB_DIR, 'archive', `${id}.json`)); return send(res, 200, { ok: true });
    }
    if (req.method === 'POST' && rest === 'reset') {
      // new game: move the whole shelf aside (kept on disk, never deleted)
      if (fs.existsSync(LIB_DIR)) fs.renameSync(LIB_DIR, path.join(SAVE_DIR, `library-${Date.now()}`));
      return send(res, 200, { ok: true });
    }
  } catch (e) { return send(res, 400, { error: e.message }); }
  return send(res, 404, { error: 'not found' });
}

const mindId = (s) => (/^[a-z0-9_-]{1,64}$/i.test(s || '') ? s : null);
async function minds(req, res, url) {
  const rest = url.pathname.slice('/api/minds'.length).replace(/^\//, '');
  try {
    if (req.method === 'GET' && !rest) {
      let ids = []; try { ids = fs.readdirSync(MIND_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); } catch {}
      return send(res, 200, { ids });
    }
    if (req.method === 'GET') {
      const id = mindId(rest); if (!id) return send(res, 400, { error: 'bad id' });
      try { return send(res, 200, fs.readFileSync(path.join(MIND_DIR, `${id}.json`), 'utf8')); } catch { return send(res, 404, { error: 'none' }); }
    }
    if (req.method === 'POST' && rest === 'batch') {
      // { files: { npcId: {...}, ... } } written in one go (the game flushes dirty minds every few seconds)
      const body = JSON.parse(await readBody(req, 8 * 1024 * 1024)); fs.mkdirSync(MIND_DIR, { recursive: true });
      let n = 0; const skipped = []; for (const [k, v] of Object.entries(body?.files || {})) { const id = mindId(k); if (!id) continue; const txt = JSON.stringify(v, null, 1); if (txt.length > 512 * 1024) { skipped.push(id); continue; } const f = path.join(MIND_DIR, `${id}.json`); fs.writeFileSync(`${f}.tmp`, txt); fs.renameSync(`${f}.tmp`, f); snaps.note('minds', `${id}.json`, txt); n++; } // atomic: a crash mid-write can't corrupt a file
      return send(res, 200, { ok: !skipped.length, written: n, skipped });
    }
    if (req.method === 'POST' && rest === 'reset') {
      // new game: archive the old minds folder rather than deleting anything
      if (fs.existsSync(MIND_DIR)) fs.renameSync(MIND_DIR, path.join(SAVE_DIR, `minds-${Date.now()}`));
      return send(res, 200, { ok: true });
    }
  } catch (e) { return send(res, 400, { error: e.message }); }
  return send(res, 404, { error: 'not found' });
}
// ── save slots ─────────────────────────────────────────────────────────────
// 'auto' (or no slot) is saves/slot1.json, the file the game always used, so an old single save is simply the autosave.
// Manual slots 1-3 are saves/manual1..3.json. Overwriting the autosave first keeps a rolling copy in saves/backup/
// (at most one per 30 minutes, newest 6 kept) so a New Game's autosave can never be the end of an older run.
// Each copy is a pair: <name>.json and <name>.snapshot.json, the memories and books that save names (an old save has none).
// See "Save slots and snapshots" in src/ui/NOTES-ui.md for how to put one back.
const BACKUP_DIR = path.join(SAVE_DIR, 'backup');
const slotFile = (s) => (!s || s === 'auto' ? 'slot1.json' : /^[123]$/.test(s) ? `manual${s}.json` : null);
// The bundle goes first, so a backup's save never exists without its snapshot. A bundle that can't be copied still leaves the save.
function backupSlot1(name) {
  const src = path.join(SAVE_DIR, 'slot1.json'); if (!fs.existsSync(src)) return;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  try { snaps.keepCopy('slot1', JSON.parse(fs.readFileSync(src, 'utf8')).snap?.id, path.join(BACKUP_DIR, `${name}.snapshot.json`)); }
  catch (e) { console.warn('snapshot backup failed:', e.message); }
  fs.copyFileSync(src, path.join(BACKUP_DIR, `${name}.json`));
}
function backupAuto() {
  try {
    if (!fs.existsSync(path.join(SAVE_DIR, 'slot1.json'))) return;
    const names = () => { try { return fs.readdirSync(BACKUP_DIR); } catch { return []; } };
    const olds = names().filter((f) => /^auto-\d+\.json$/.test(f)).sort();
    const last = olds.length ? +olds[olds.length - 1].slice(5, -5) : 0;
    if (Date.now() - last < 30 * 60 * 1000) return;
    backupSlot1(`auto-${Date.now()}`);
    for (const f of olds.slice(0, Math.max(0, olds.length + 1 - 6))) fs.unlinkSync(path.join(BACKUP_DIR, f));
    const left = names(); // a bundle goes with its save (and one left behind by a crash between the two copies goes too)
    for (const f of left) if (/^auto-\d+\.snapshot\.json$/.test(f) && !left.includes(f.replace('.snapshot', ''))) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
  } catch (e) { console.warn('save backup failed:', e.message); }
}
function writeSlot(f, raw, d) {
  fs.mkdirSync(SAVE_DIR, { recursive: true });
  if (f === 'slot1.json') backupAuto();
  const tmp = path.join(SAVE_DIR, f + '.tmp'); fs.writeFileSync(tmp, raw); fs.renameSync(tmp, path.join(SAVE_DIR, f));
  return { ok: true, meta: d?.meta || null };
}
function listSlots() {
  return ['auto', '1', '2', '3'].map((slot) => {
    const file = path.join(SAVE_DIR, slotFile(slot));
    try { const st = fs.statSync(file); const d = JSON.parse(fs.readFileSync(file, 'utf8')); return { slot, exists: true, bytes: st.size, mtime: st.mtimeMs, savedAt: d.savedAt || null, meta: d.meta || null, time: d.time ? { worldSeconds: d.time.worldSeconds } : null }; }
    catch { return { slot, exists: false }; }
  });
}
// one-off: before the slot format existed, keep a copy of the lone save exactly as it was
try { const old = path.join(SAVE_DIR, 'slot1.json'), bak = path.join(SAVE_DIR, 'backup', 'slot1-before-slots.json'); if (fs.existsSync(old) && !fs.existsSync(bak)) { fs.mkdirSync(path.dirname(bak), { recursive: true }); fs.copyFileSync(old, bak); } } catch {}
// Only this machine's own page may talk to the API: the Host must be loopback on our port, and a POST that names an
// Origin must name us (a foreign web page, or DNS rebinding, is refused). No Origin (curl, node, tests) is fine.
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, `[::1]:${PORT}`]);
const originOk = (o) => { try { return HOSTS.has(new URL(o).host); } catch { return false; } };
function snapshotParts(d){
  if(d.snap&&((d.minds&&!d.minds.files&&!d.snap.minds)||(d.library&&!d.library.shelf&&!d.snap.library)))
    throw Error('Incomplete snapshot reference');
  return ['minds','library'].filter(k=>d.snap?.[k]&&!(k==='minds'?d.minds?.files:d.library?.shelf));
}
async function handle(req, res) {
  if (!HOSTS.has(String(req.headers.host || '').toLowerCase())) return send(res, 403, { error: 'bad host' });
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== undefined && !originOk(req.headers.origin)) return send(res, 403, { error: 'bad origin' });
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, hasKey: !!KEY, models: { ...MODELS, decide: MODEL_DECIDE }, decide: true, spentToday: usage.day === today() ? usage.cost : 0, budget: MAX_SPEND });
  if (url.pathname === '/api/brain' && req.method === 'POST') return brain(req, res);
  if (url.pathname === '/api/decide' && req.method === 'POST') return decide(req, res);
  if (url.pathname.startsWith('/api/minds')) return minds(req, res, url);
  if (url.pathname.startsWith('/api/library')) return library(req, res, url);
  if (['/api/save','/api/save-checked'].includes(url.pathname) && req.method === 'POST') {
    // A year at 150 residents with embedded memories can exceed 12 MB.
    // Only save slots accept larger bodies. Keep the other request limits independent.
    try { const b = await readBody(req, 32 * 1024 * 1024); const d = JSON.parse(b); const f = slotFile(url.searchParams.get('slot')); if (!f) return send(res, 400, { error: 'bad slot' });
      // the snapshot goes first and the slot file names it, so a crash at any point leaves a slot that matches its own snapshot
      const base = f.slice(0, -5), required=snapshotParts(d), id = await snaps.take(base, d.snap);
      if(required.length&&!id)throw Error('Snapshot failed. Kept the previous slot.');
      let out; try { out = writeSlot(f, b, d); } catch (e) { snaps.discard(base, id); throw e; }
      snaps.commit(base, id); return send(res, 200, { ...out, snapshot: !!id }); }
    catch (e) { return send(res, 400, { error: e.message }); }
  }
  if (['/api/save-restore','/api/restore-checked'].includes(url.pathname) && req.method === 'POST') { // put a slot's snapshot back into saves/minds and saves/library before the client reads them
    const f = slotFile(url.searchParams.get('slot')); if (!f) return send(res, 400, { error: 'bad slot' });
    try {
      const current=JSON.parse(await fs.promises.readFile(path.join(SAVE_DIR,f),'utf8'));
      const snap=current.snap;
      if(!snap?.id||snap.id!==url.searchParams.get('snap'))throw Error('Snapshot changed');
      const expected=snapshotParts(current);
      const parts=String(url.searchParams.get('parts')||'').split(',').filter(Boolean);
      if(parts.length!==expected.length||expected.some(p=>!parts.includes(p)))throw Error('Incomplete restore request');
      const result=await snaps.restore(f.slice(0,-5),snap.id,expected,url.pathname==='/api/restore-checked');
      return send(res,200,{ok:true,...result});
    } catch {return send(res,409,{ok:false,error:'Could not restore complete slot snapshot'});}
  }
  if (url.pathname === '/api/load') {
    const f = slotFile(url.searchParams.get('slot')); if (!f) return send(res, 400, { error: 'bad slot' });
    let raw;
    try {raw=await fs.promises.readFile(path.join(SAVE_DIR,f),'utf8');}
    catch {return send(res,404,{error:'no save'});}
    try {
      const d=JSON.parse(raw),parts=snapshotParts(d);
      // Older pages do not check the restore result and must never see
      // a slot which points at missing or incomplete external files.
      if(parts.length&&!url.searchParams.has('checked'))await snaps.verify(f.slice(0,-5),d.snap.id,parts);
      return send(res,200,raw);
    }catch{return send(res,409,{error:'Slot snapshot unavailable. Restart and reload Stillpoint.'});}
  }
  if (url.pathname === '/api/slots') return send(res, 200, { slots: listSlots() });
  if (url.pathname === '/api/save-delete' && req.method === 'POST') {
    // manual slots only; the file and its snapshot move to saves/deleted/ rather than being erased
    const slot = url.searchParams.get('slot'); const f = slot && slot !== 'auto' ? slotFile(slot) : null; if (!f) return send(res, 400, { error: 'only manual slots can be deleted' });
    try { if (fs.existsSync(path.join(SAVE_DIR, f))) { fs.mkdirSync(path.join(SAVE_DIR, 'deleted'), { recursive: true }); const stamp = Date.now(); fs.renameSync(path.join(SAVE_DIR, f), path.join(SAVE_DIR, 'deleted', `${f.slice(0, -5)}-${stamp}.json`)); snaps.trash(f.slice(0, -5), stamp); } return send(res, 200, { ok: true }); }
    catch (e) { return send(res, 400, { error: e.message }); }
  }
  if (url.pathname === '/api/save-archive' && req.method === 'POST') { // a New Game keeps the old autosave: copy it to saves/backup/
    try { backupSlot1(`auto-newgame-${Date.now()}`); return send(res, 200, { ok: true }); }
    catch (e) { return send(res, 400, { error: e.message }); }
  }
  // static files from dist/
  let p; try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad path', 'text/plain'); }
  if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(DIST, p));
  if (!f.startsWith(DIST + path.sep)) return send(res, 403, 'no');
  fs.readFile(f, (err, data) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(f)] || 'application/octet-stream');
  });
}
http.createServer((req, res) => { handle(req, res).catch((e) => { console.warn('request failed:', e?.message); try { if (!res.headersSent) send(res, 400, { error: 'bad request' }); else res.end(); } catch {} }); }).once('error', (err) => {
  console.error('Could not start Stillpoint:', err.message);
  process.exitCode = 1;
}).listen(PORT, '127.0.0.1', function () {
  const port = this.address().port;
  if (!PORT) for (const host of ['127.0.0.1', 'localhost', '[::1]']) HOSTS.add(`${host}:${port}`);
  if (isolated) process.send?.({ port });
  console.log(`\n  STILLPOINT is running →  http://127.0.0.1:${port}\n`);
  if (process.platform === 'win32' && process.argv.includes('--open') && !isolated) {
    const url = `http://127.0.0.1:${port}/`;
    import('node:child_process').then(({ spawn }) => {
      spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore' })
        .on('error', () => console.warn('Open', url, 'in your browser.'));
    });
  }
  console.log(KEY ? `  NPC brains: OpenRouter (${MODELS.chat}), daily cap $${MAX_SPEND}` : '  NPC brains: offline (add OPENROUTER_API_KEY to .env to wake them up)');
  console.log('  Press Ctrl+C to stop.\n');
});

process.on('unhandledRejection', (e) => console.warn('unhandled rejection:', e?.message || e)); // a handler bug must not take the game's server down
process.on('uncaughtException', (e) => console.warn('uncaught:', e?.message || e));
