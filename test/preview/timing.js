import { paintTiles } from '../../src/pixel/art/tiles.js';
import { PROP_PAINTERS as P } from '../../src/pixel/art/props.js';
import { NATURE, treeFor } from '../../src/pixel/art/nature.js';
const t0 = performance.now(); paintTiles(); const a = performance.now() - t0;
const t1 = performance.now(); for (const k in P) P[k]({}); const b = performance.now() - t1;
const t2 = performance.now(); for (const k in NATURE) NATURE[k](); for (let i = 0; i < 5; i++) for (const s of [0.7, 1, 1.3]) treeFor(i, s); const c = performance.now() - t2;
document.body.textContent = `tiles ${a | 0}ms props ${b | 0}ms nature ${c | 0}ms`; window.__done = true;
