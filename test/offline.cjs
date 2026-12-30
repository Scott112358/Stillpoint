// Every test server uses scratch saves. The three multi-step sweeps can pass
// their own freshly created directory so state persists across restarts.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const start = ({ env, cwd, stdio, saveDir }) => {
  const scratch = saveDir || fs.mkdtempSync(path.join(os.tmpdir(), 'stillpoint-test-'));
  const child = spawn(process.execPath, [path.join(cwd, 'server.mjs'), '--offline-test'], {
    cwd, stdio, env: { PORT: env.PORT, DIST: env.DIST, SAVES_DIR: scratch }
  });
  const stop = () => child.kill();
  process.once('exit', stop);
  child.once('close', () => {
    process.off('exit', stop);
    if (!saveDir) fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });
  });
  return child;
};

// Wait for this specific child to bind. An occupied port must never redirect
// a save test or a browser session into a running game.
exports.ready = ({ cwd, env, saveDir }) => new Promise((resolve, reject) => {
  const child = start({ cwd, env, saveDir, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const timer = setTimeout(() => {
    child.kill();
    reject(Error('Test server startup timed out'));
  }, 30000);
  child.once('exit', () => { clearTimeout(timer); reject(Error('Test server exited before startup')); });
  child.once('error', e => { clearTimeout(timer); reject(e); });
  child.once('message', ({ port }) => { clearTimeout(timer); resolve({ child, port }); });
});
