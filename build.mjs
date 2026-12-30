// Bundles src/main.js into ONE self-contained HTML file: dist/index.html
// Usage: node build.mjs            (minified)
//        node build.mjs --dev      (sourcemaps inline, not minified)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dev = process.argv.includes('--dev');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
// --out=dist-world : output folder (each agent uses its own so parallel builds don't collide)
// --real=world,npc : which modules use real code; the rest use src/_stubs/<mod>.js (default: all real)
const OUT = arg('out', 'dist');
const MODS = ['world', 'life', 'npc', 'player', 'ui', 'story', 'econ', 'minds', 'lives', 'phones', 'library', 'town'];
const REAL = new Set(arg('real', MODS.join(',')).split(','));
const stubPlugin = {
  name: 'stubs',
  setup(b) {
    b.onResolve({ filter: /^\.\/(world|life|npc|player|ui|story|econ|minds|lives|phones|library|town)\/index\.js$/ }, (a) => {
      const m = a.path.split('/')[1];
      if (REAL.has(m) || !a.importer.endsWith('main.js')) return null;
      return { path: fileURLToPath(new URL(`./src/_stubs/${m}.js`, import.meta.url)) }; // fileURLToPath: works on Windows too
    });
  },
};
// The paint worker (src/pixel/paintworker.js: painters off the main thread) is bundled first and inlined into the
// game bundle as the string __SP_PAINT_WORKER__ (started from a Blob URL), so the build stays one HTML file.
const workerJs = (await esbuild.build({
  entryPoints: ['src/pixel/paintworker.js'], bundle: true, format: 'iife', target: 'es2022', minify: !dev, write: false, legalComments: 'none', logLevel: 'warning',
})).outputFiles[0].text;
// Keep the whole village playable from file:// without fetching audio at runtime.
const sounds = new URL('./src/ui/audio/clips/', import.meta.url);
const clips = Object.fromEntries(fs.readdirSync(sounds).filter(name=>name.endsWith('.mp3')).sort()
  .map(name=>[name.slice(0,-4),fs.readFileSync(new URL(name,sounds)).toString('base64')]));
const result = await esbuild.build({
  entryPoints: ['src/main.js'],
  define: { __SP_PAINT_WORKER__: JSON.stringify(workerJs), __SP_CLIPS__: JSON.stringify(clips) },
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  write: false,
  legalComments: 'none',
  logLevel: 'warning',
  plugins: [stubPlugin],
  loader: { '.glsl': 'text', '.txt': 'text' },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const tpl = fs.readFileSync('src/index.template.html', 'utf8');
const html = tpl.replace('/*__GAME_JS__*/', () => js);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/index.html`, html);
for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
  fs.copyFileSync(name, `${OUT}/${name}`);
}
console.log(`built ${OUT}/index.html [real: ${[...REAL].join(',')}]  ${(html.length / 1024).toFixed(0)} KiB${dev ? ' (dev)' : ''}`);
