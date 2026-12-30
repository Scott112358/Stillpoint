// LIVES decisions through the npc decision layer (ctx.npcs.choose → TypeSafe Jev, with the deterministic rule as
// the fallback, so nothing changes without a key):
//  • borderline sick days: at midnight health.morning() applies the rule (stay off below the threshold); people
//    within ±0.07 of it are then asked "go in or ring in sick?" with their temperament, money, workplace staffing and
//    illness. A different answer flips today.sick/off and replans them, hours before they'd leave the house.
//  • the school run: assignPickups() picks a collector by rule; when two or more adults are free (parents, a gran)
//    they are asked who goes, and the pickup moves (both plans rebuilt) well before 14:50.
// Both are logged in ctx.debug.npc.decisions() and leave a line in the person's memory file.
import { SICK_T } from './data.js';

export class LifeChoices {
  constructor(S) { this.S = S; this.stats = { sickAsked: 0, sickFlipped: 0, pickupAsked: 0, pickupMoved: 0 }; }
  get N() { const n = this.S.ctx.npcs; return n && !n.stub && n.choose ? n : null; }
  // after health.morning(): the close calls
  sickDays() {
    const S = this.S, N = this.N; if (!N || S.ff) return;
    const day = S.day();
    for (const n of S.list) {
      const L = n.life, T = L.today; if (!L.ill || L.hospital || n.age < 18 || !n.jobKey || /retired|child|pupil/.test(n.jobKey)) continue;
      const press = (n.needs?.money ?? 0.5) < 0.2 || n.persona?.temperament === 'self-centred' ? 0.06 : 0;
      const margin = L.health - (SICK_T + press); if (Math.abs(margin) > 0.07) continue;
      const fb = T.sick ? 'stay_home' : 'go_in', short = S.services?.short?.(n);
      this.stats.sickAsked++;
      N.choose(n.id, 'sick day', { instructions: 'They woke up feeling poorly. Do they go in to work today or ring in sick?', fallback: fb,
        options: { go_in: 'dose up and go in to work anyway', stay_home: 'ring in sick and stay home in bed' },
        state: { illness: L.ill?.label || 'a bug', how_poorly: margin < -0.03 ? 'properly rough' : margin < 0.03 ? 'under the weather' : 'a bit off', workplace_short_staffed: !!short, money: (n.needs?.money ?? 0.5) < 0.25 ? 'tight: a day off costs them' : 'okay' } })
        .then((r) => {
          if (!r || S.day() !== day || S.hour() > 7.5) return; const want = r.key === 'stay_home';
          const line = want ? `Rang in sick: ${L.ill?.label || 'felt rotten'}.` : `Dragged myself in to work with ${L.ill?.label || 'a bug'}${short ? ': we were short as it was' : ''}.`;
          N.recordDecision(n.id, 'sick day', r.key, r.src, want ? 'stayed home' : 'went in', { line, key: 'dec:sick' });
          if (want === !!T.sick) return;
          T.sick = want; T.off = want; this.stats.sickFlipped++;
          S.log('sick', `${n.name} ${want ? 'rang in sick after all' : 'decided to go in anyway'} (${r.src})`, { npc: n.id });
          try { S.ctx.npcs.replan(n.id); n.goalBlock = null; } catch {}
        });
    }
  }
  // after care.assignPickups(): who goes when more than one could
  pickups(care) {
    const S = this.S, N = this.N; if (!N || S.ff || S.wd() >= 5) return;
    const day = S.day();
    for (const [kid, cid] of [...care.pickups]) {
      const k = S.byId.get(kid), cur = S.byId.get(cid); if (!k || !cur) continue;
      const cands = care.adultsAt(k.home).concat((k.kin?.grandparents || []).map((id) => S.byId.get(id)).filter(Boolean)).filter((a, i, arr) => arr.indexOf(a) === i && care.freeOver(a, 14.9, 15.6) && !a.life.today.off);
      if (cands.length < 2 || !cands.includes(cur) || [...care.pickups.values()].filter((v) => v === cid).length > 1) continue;
      const opts = {}; for (const a of cands.slice(0, 4)) opts[a.id] = `${a.name} (${k.kin?.parents?.includes(a.id) ? 'parent' : k.kin?.grandparents?.includes(a.id) ? 'grandparent' : 'family'}, ${a.age}, ${a.job})`;
      this.stats.pickupAsked++;
      N.choose(cur.id, 'school run', { instructions: `${k.first} (${k.age}) needs collecting from school at 15:15. Which of the free grown-ups goes?`, options: opts, fallback: cur.id, state: { child: `${k.first}, ${k.age}` } })
        .then((r) => {
          if (!r || S.day() !== day || S.hour() > 14.2) return;
          const to = S.byId.get(r.key); if (!to) return;
          N.recordDecision(to.id, 'school run', to.id === cur.id ? 'same' : 'swap', r.src, `collects ${k.first}`, { line: `Picked ${k.first} up from school${to.id !== cur.id ? ` so ${cur.first} didn't have to` : ''}.`, key: `dec:pickup:${k.id}` });
          if (to === cur) return;
          const T0 = cur.life.today, T1 = to.life.today;
          T0.pickup = (T0.pickup || []).filter((p) => p.child !== kid); (T1.pickup ||= []).push({ s: 14.95, child: kid });
          care.pickups.set(kid, to.id); k.life.today.collected = to.id; this.stats.pickupMoved++;
          S.log('pickup', `${to.name} will collect ${k.first} instead of ${cur.name} (${r.src})`, { child: kid });
          try { S.ctx.npcs.replan(cur.id); S.ctx.npcs.replan(to.id); cur.goalBlock = null; to.goalBlock = null; } catch {}
        });
    }
  }
}
