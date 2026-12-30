// Art preview harness for pixel painters. Bundles an entry module with esbuild into a
// throwaway page, opens it in headless Chromium, and screenshots the full page.
//
// Usage: node test/preview.cjs <entry.js> <name> [width] [height]
//   -> shots/preview_<name>.png
// The entry should draw onto the page itself (append canvases to document.body,
// scale them up with CSS `image-rendering: pixelated`), then set window.__done = true.
const { chromium } = require('playwright');
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

(async () => {
  const [entry, name = 'art', W = '1400', H = '900'] = process.argv.slice(2);
  if (!entry) { console.error('usage: node test/preview.cjs <entry.js> <name> [w] [h]'); process.exit(1); }
  const res = await esbuild.build({ entryPoints: [entry], bundle: true, format: 'iife', write: false, target: 'es2022' });
  const js = res.outputFiles[0].text;
  const html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#1b1f27;color:#ddd;font:12px monospace}canvas{image-rendering:pixelated}</style><body><script>${js}</script>`;
  const dir = path.join(__dirname, '..', 'shots'); fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `_preview_${name}.html`); fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.goto('file://' + tmp);
  await page.waitForFunction('window.__done === true', null, { timeout: 20000 }).catch(() => errs.push('timeout waiting for window.__done'));
  const out = path.join(dir, `preview_${name}.png`);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close(); fs.unlinkSync(tmp);
  console.log('saved', out); if (errs.length) console.log('errors:\n' + errs.join('\n'));
})();
