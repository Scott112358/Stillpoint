// Server hardening sweep: node test/serversweep.cjs   (env: DIST=dist-fix3 SHOT_PORT=5263)
// Spawns its own server on a temp saves folder (never port 5177, never the real saves/).
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
let PORT = +(process.env.SHOT_PORT || 0);
const SAVES = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-serversweep-'));
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fails++; };

function req(method, p, { headers = {}, body = null, host = `127.0.0.1:${PORT}` } = {}) {
  return new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path: p, headers: { host, ...headers } }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    r.on('error', () => resolve({ status: 0, text: '' }));
    if (body != null) r.write(body); r.end();
  });
}
const alive = async () => (await req('GET', '/api/health')).status === 200;

(async () => {
  const env = { PORT: String(PORT), SAVES_DIR: SAVES, DIST: process.env.DIST || 'dist' };
  const { child: srv, port } = await require('./offline.cjs').ready({ saveDir: SAVES, cwd: ROOT, env });
  PORT = port;
  try {
    const health = JSON.parse((await req('GET', '/api/health')).text);
    ok(health.hasKey === false && health.spentToday === 0, 'isolated server has no key or spend history');
    ok(await alive(), 'server starts');
    ok((await req('GET', '/')).status === 200, 'game page loads (Host 127.0.0.1)');
    ok((await req('GET', '/', { host: `localhost:${PORT}` })).status === 200, 'game page loads (Host localhost)');
    // malformed input must not kill it
    ok((await req('GET', '/%E0%A4%A')).status === 400 && await alive(), 'malformed percent-escape -> 400, still alive');
    ok((await req('POST', '/api/brain', { body: 'null' })).status !== 0 && await alive(), 'null brain body: server survives');
    ok((await req('POST', '/api/brain', { body: '{"messages":[null,5,"x"]}' })).status !== 0 && await alive(), 'null message entries: server survives');
    ok((await req('POST', '/api/decide', { body: 'null' })).status !== 0 && await alive(), 'null decide body: server survives');
    ok((await req('POST', '/api/minds/batch', { body: 'null' })).status !== 0 && await alive(), 'null minds batch: server survives');
    ok((await req('POST', '/api/save?slot=1', { body: 'null' })).status !== 0 && await alive(), 'null save body: server survives');
    // foreign origin / wrong host refused
    const evil = await req('POST', '/api/save?slot=2', { headers: { origin: 'http://evil.example', 'content-type': 'text/plain' }, body: '{"x":1}' });
    ok(evil.status === 403 && !fs.existsSync(path.join(SAVES, 'manual2.json')), 'foreign Origin POST refused, nothing written');
    ok((await req('POST', '/api/minds/reset', { headers: { origin: 'http://evil.example' } })).status === 403, 'foreign Origin minds/reset refused');
    ok((await req('GET', '/api/health', { host: 'evil.example' })).status === 403, 'wrong Host refused');
    ok((await req('GET', '/api/slots', { host: `rebind.example:${PORT}` })).status === 403, 'DNS-rebinding Host refused');
    // our own origin and no origin work; the game saves and loads
    const own = await req('POST', '/api/save?slot=auto', { headers: { origin: `http://127.0.0.1:${PORT}`, 'content-type': 'application/json' }, body: '{"time":{"worldSeconds":5},"meta":{"a":1}}' });
    ok(own.status === 200, 'own-origin save works');
    ok((await req('POST', '/api/save?slot=3', { body: '{"time":{"worldSeconds":9}}' })).status === 200, 'no-Origin save works (curl/node/tests)');
    const ld = await req('GET', '/api/load?slot=auto');
    ok(ld.status === 200 && JSON.parse(ld.text).time.worldSeconds === 5, 'save round-trips through /api/load');
    const large = JSON.stringify({time:{worldSeconds:9}, minds:{files:{history:'v'.repeat(5 * 1024 * 1024)}}});
    ok((await req('POST','/api/save?slot=3',{body:large})).status === 200 &&
      (await req('GET','/api/load?slot=3')).text === large, 'large village save round-trips intact');
    // atomic mind writes
    const mb = await req('POST', '/api/minds/batch', { body: JSON.stringify({ files: { npc_1: { id: 'npc_1', memories: [] } } }) });
    ok(mb.status === 200 && JSON.parse(mb.text).written === 1 && !fs.readdirSync(path.join(SAVES, 'minds')).some((f) => f.endsWith('.tmp')), 'minds batch writes atomically (no .tmp left)');
    // path tricks
    const dist = path.join(ROOT, process.env.DIST || 'dist');
    const sib = fs.readdirSync(ROOT).find((d) => d.startsWith('dist') && path.join(ROOT, d) !== dist && fs.existsSync(path.join(ROOT, d, 'index.html')));
    if (sib) ok((await req('GET', `/..%2F${sib}%2Findex.html`)).status === 403, `sibling folder ${sib} blocked`);
    ok([403, 404, 400].includes((await req('GET', '/..%2Fserver.mjs')).status), 'parent file blocked');
    ok([403, 404, 400].includes((await req('GET', '/..%2F.env')).status), '.env blocked');
    ok(await alive(), 'still alive at the end');
  } finally { srv.kill(); fs.rmSync(SAVES, { recursive: true, force: true }); }
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
