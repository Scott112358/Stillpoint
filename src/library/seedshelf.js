import { villageText } from '../core/village-name.js';
// New game: stock the shelf with the seed books, each "by" the best-fitting real townsperson (job, traits, age).
import { GUIDE } from './guide.js';
import { SEEDS_A } from './seeds.js';
import { SEEDS_B } from './seeds2.js';

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

function score(seed, n, relaxed) {
  const f = seed.fit || {}, age = n.age || 30;
  const kid = (f.ageMax ?? 99) <= 12;
  if (kid ? age > f.ageMax || age < 6 : age < Math.max(f.ageMin ?? 17, 17) || age > (f.ageMax ?? 99)) return -1;
  const job = f.jobs?.includes(n.jobKey) ? 6 : 0, tr = (f.traits || []).filter((t) => n.traits?.includes(t)).length * 2.2;
  if (!relaxed && !job && !tr && (f.jobs || f.traits)) return -1;
  if (!relaxed && f.jobs && !f.traits && !job) return -1; // job-specific books need the job
  return 0.5 + job + tr + hash(seed.key + n.id) * 0.9;
}

export async function seedShelf(ctx, L) {
  const npcs = (ctx.npcs?.list || []).filter((n) => n.role !== 'story' && n.id).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!npcs.length) return 0;
  const used = new Set(), stocked = new Set(), day = ctx.time.day, ep = L.epoch; let made = 0, i = 0;
  const seeds = [GUIDE, ...SEEDS_A, ...SEEDS_B];
  for (const relaxed of [false, true]) {
    for (const seed of seeds) {
      if (ep !== L.epoch) break; // a load came in while the new shelf was being stocked
      if (stocked.has(seed.key) || (relaxed && seed.fit?.jobs && !seed.fit?.traits)) continue;
      let best = null, bs = -1; for (const n of npcs) { if (used.has(n.id)) continue; const s = score(seed, n, relaxed); if (s > bs) { bs = s; best = n; } }
      if (!best) continue; used.add(best.id); stocked.add(seed.key);
      const r = await L.store.save({ id: `seed_${seed.key}`, title: villageText(seed.title), author: best.name, authorId: best.id, category: seed.category, blurb: villageText(seed.blurb), pages: seed.pages.map(villageText), published: { day: day - 4 - (i++) * 3, clock: '10:00' }, reads: 0, readers: {}, quality: 0.8, seed: true });
      if (r.ok && ep === L.epoch) { made++; L.mem(best, `My little book "${villageText(seed.title)}" has been on the shelves at the library for a while now.`, { priority: 'low', kind: 'library_published', valence: 0.5 }); }
    }
  }
  L.log(`seeded ${made} books`); return made;
}
