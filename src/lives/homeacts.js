// The indoor timeline: what someone is doing at home (or round at someone else's) minute by minute today, built
// from their plan. Sleep and lie-ins, the morning routine, breakfast / lunch / dinner (one person cooks for the
// house; the cooking act draws on the pantry in homelife.js), washing up, chores and the weekly big clean, relaxing
// (telly, reading, hobbies, the garden, naps), getting ready for guests and having them round, packing for a holiday.
// Each act: {s, e, act} plus flags homelife.js reads: cook ('dinner'), eat ('dinner'), chore (true).
import { HOBBIES } from './data.js';
import { indoorTimings } from './indoors.js';
import { BIG_CLEAN, CHORES, WASH_UP, RELAX, TEEN, KID, pick } from './homedata.js';

export function buildActs(S, npc) {
  const L = npc.life, T = L.today || {}, plan = npc.plan || [], out = [], H = S.home;
  const r = S.rngFor(npc, 3);
  const push = (s, e, act, f) => { if (e - s > 0.01) out.push({ s, e, act, ...f }); };
  const dinnerAway = plan.some((b) => b.act === 'dinner' && b.kind !== 'home') || plan.some((b) => (b.act === 'guest' || b.act === 'hosting') && ['dinner', 'sunday'].includes(b.meal) && b.s >= 16);
  let dined = dinnerAway;
  let lastHome = -1; for (let i = plan.length - 1; i >= 0; i--) if (plan[i].kind !== 'sleep') { lastHome = plan[i].kind === 'home' ? i : -1; break; }
  const firstAwake = plan.findIndex((b) => b.kind !== 'sleep');
  const homeHobby = L.hobbies.map((k) => HOBBIES[k]).find((h) => h?.home && h.act !== 'gardening');
  const kidsHome = h => npc.age >= 18 && (npc.kin?.children || []).some(id => {
    const c = S.byId.get(id);
    return c && c.age < 13 && c.home === npc.home && !c.life?.hospital && !c.life?.dead &&
      c.plan?.some(x => x.s <= h && x.e > h && x.kind === 'home' && x.act === 'morning');
  });
  const cook = H ? H.cookFor(npc.home) === npc : npc.age >= 18;
  const tidy = H ? H.tidy(npc) : 0.5, garden = H ? H.hasGarden(npc.home) : false, free = !!(T.dayOff || S.wd() >= 5 || !S.worksToday(npc));
  const kid = npc.age < 13, teen = npc.age >= 13 && npc.age < 18, old = npc.age >= 66;
  const relax = (t, e) => { // fill free time at home in 0.5-1.3 h pieces
    while (e - t > 0.02) {
      const len = Math.min(e - t, 0.5 + r() * 0.8), h = t;
      let a;
      if ((kid || teen) && homeHobby && npc.development?.assigned && homeHobby.act===HOBBIES[npc.development.assigned]?.act && h>=16 && r()<.28) a=homeHobby.act;
      else if (kid) a = h > 15.2 && h < 17.5 && !free && r() < 0.5 ? 'doing homework' : garden && h < 19 && r() < 0.2 ? 'playing in the garden' : pick(r, KID);
      else if (teen) a = pick(r, TEEN);
      else if (old && h > 13.4 && h < 16 && r() < 0.45) a = 'having a nap';
      else if (garden && h > 9 && h < 19.5 && npc.age >= 25 && (L.hobbies.includes('gardening') ? r() < 0.45 : r() < 0.08) && !H?.wet()) a = pick(r, ['gardening', 'pottering in the garden', 'weeding the garden']);
      else if (free && r() < 0.12 + tidy * 0.25) a = { act: pick(r, CHORES), chore: true };
      else if (homeHobby && r() < 0.4) a = homeHobby.act;
      else if (r() < L.reader * 0.4) a = 'reading';
      else a = pick(r, RELAX);
      if (typeof a === 'string') {
        // Only flexible downtime can host a personal choice. indoorTimings keeps
        // this marker on the remainder after an inserted break or desk work.
        const leisure=!/homework|nap|phone|garden/.test(a);
        push(t, t + len, a, leisure ? { leisure:true } : undefined);
      } else push(t, t + len, a.act, { chore: true });
      t += len;
    }
  };
  for (let i = 0; i < plan.length; i++) {
    const b = plan[i];
    if (b.kind === 'sleep') {
      const lie = T.lieIn > 0.3 && i === 0 && b.e > 8 && b.e - 0.5 > b.s;
      if (b.act === 'nap') push(b.s, b.e, 'having a nap before the night shift');
      else if (b.act === 'after nights') push(b.s, b.e, 'asleep after a night shift');
      else if (i === plan.length - 1 && b.act !== 'sick' && b.s > 12) { const rd = r() < L.reader ? 0.25 + r() * 0.5 : 0; push(b.s, b.s + rd, 'reading in bed'); push(b.s + rd, b.e, 'asleep'); }
      else if (lie) { push(b.s, b.e - 0.5, 'asleep'); push(b.e - 0.5, b.e, 'having a lie-in'); }
      else push(b.s, b.e, b.act === 'sick' ? 'asleep, poorly' : 'asleep');
      continue;
    }
    const guest = b.kind === 'visit' && (b.act === 'guest' || b.act === 'popping round');
    if (b.kind !== 'home' && !(b.kind === 'visit' && b.act === 'caring') && !guest) continue;
    let t = b.s; const e = b.e;
    if (b.kind==='home' && (kid||teen) && ['reading','sketching','baking'].includes(b.act)) { push(t,e,b.act); continue; }
    if (b.act === 'sick') { push(t, e, 'resting, poorly'); continue; }
    if (b.amb && b.text) { push(t, e, b.text,b.amb==='stall'?{makingStock:true}:undefined); continue; }
    if (b.act==='making stock for the market') { push(t,e,b.act,{makingStock:true}); continue; }
    if (guest) { // round at someone's (the host's acts mirror this)
      const host = S.byId.get(b.host || b.with), hw = host ? (H?.word(npc, host) || `${host.first}'s`) : "a friend's";
      if (b.arrive > t + 0.01) { push(t, b.arrive, `round at ${hw}`); t = b.arrive; } // set off early to be there on time
      if (b.meal === 'dinner' || b.meal === 'sunday') { const m = b.meal === 'sunday' ? 'Sunday lunch' : 'dinner'; push(t, t + 0.3, `round at ${hw}`); push(t + 0.3, Math.min(e, t + 1.3), `having ${m} at ${hw}`, { eat: b.meal === 'sunday' ? 'sunday' : 'dinner' }); push(Math.min(e, t + 1.3), e, `round at ${hw}`); }
      else if (b.meal === 'kids') push(t, e, `playing at ${hw}`);
      else push(t, e, b.meal === 'tea' ? `round at ${hw} for a cup of tea` : `round at ${hw}`);
      continue;
    }
    if (b.act === 'prep') { // getting ready for guests: a tidy, then the cooking
      const who = b.text?.replace(/^getting ready for /, '') || 'guests';
      const cookIt = b.meal === 'dinner' || b.meal === 'sunday';
      const tEnd = cookIt ? Math.min(e, t + Math.max(0.2, (e - t) * 0.35)) : e;
      push(t, tEnd, pick(r, ['tidying up for ', 'hoovering for ', 'plumping the cushions for ']) + who, { chore: true });
      if (cookIt) push(tEnd, e, b.meal === 'sunday' ? 'cooking the Sunday roast' : `cooking for ${who.replace(/ coming.*$/, '')}`, { cook: b.meal === 'sunday' ? 'sunday' : 'dinner' });
      continue;
    }
    if (b.act === 'hosting') { // having people round
      const gs = (b.guests || []).map((id) => S.byId.get(id)).filter(Boolean), names = H ? H.names(gs) : 'friends';
      if (b.meal === 'kids') { push(t, e, kid || teen ? (gs.length ? `playing with ${names}` : 'playing') : `keeping an eye on the kids (${names} round to play)`); continue; }
      if (b.meal === 'dinner' || b.meal === 'sunday') { const m = b.meal === 'sunday' ? 'Sunday lunch' : 'dinner'; push(t, t + 0.3, `having ${names} round`); push(t + 0.3, Math.min(e, t + 1.3), `having ${m} with ${names}`, { eat: b.meal === 'sunday' ? 'sunday' : 'dinner' }); push(Math.min(e, t + 1.3), e, `having ${names} round for ${m}`); dined = true; continue; }
      push(t, e, `having ${names} round for a cup of tea`); continue;
    }
    if (b.act === 'chores') { // the housework, a job at a time
      const list = b.chore === 'big clean' ? BIG_CLEAN : b.chore === 'garden' ? ['mowing the lawn', 'weeding the garden', 'tidying the garden'] : CHORES;
      let k = Math.floor(r() * list.length); while (e - t > 0.02) { const len = Math.min(e - t, 0.25 + r() * 0.25); push(t, t + len, list[k++ % list.length], { chore: true }); t += len; }
      continue;
    }
    if (b.act === 'packing') { push(t, e, 'packing a suitcase'); continue; }
    if (b.act === 'unpacking') { push(t, t + (e - t) / 2, 'unpacking the suitcase'); push(t + (e - t) / 2, e, 'putting a wash on', { chore: true }); continue; }
    if (b.act === 'lunch') { push(t, t + 0.2, cook || npc.age >= 16 ? 'making lunch' : 'waiting for lunch'); push(t + 0.2, e, 'having lunch'); continue; }
    if (i === firstAwake || b.act === 'morning') {
      push(t, t + 0.08, 'waking up'); t += 0.08;
      if (free && npc.age >= 18 && r() < 0.35) { push(t, Math.min(e, t + 0.25), 'a cup of tea in bed'); t = Math.min(e, t + 0.25); }
      if (L.wash === 'shower-am' || L.wash === 'shower' && r() < 0.5) { push(t, t + 0.2, 'in the shower'); t += 0.2; }
      const late = t >= 11.5;
      const prep = late ? 'making lunch' : npc.age < 11 ? 'getting cereal ready' :
        free && npc.age >= 18 && r() < 0.3 ? 'making a fry-up' : 'making breakfast';
      const ready = Math.min(t + 0.25, Math.max(t,e - 0.16));
      push(t, ready, prep); t = ready;
      push(t, Math.min(e, t + 0.2), late ? 'having lunch' : 'eating breakfast'); t = Math.min(e, t + 0.2);
      if (e - t > 0.05) { push(t, Math.min(e, t + 0.3), kidsHome(t) && !free ? 'getting the kids ready' : free ? 'having a second cuppa' : 'getting ready'); t = Math.min(e, t + 0.3); }
      if (e - t > 0.3 && free && tidy > 0.5 && npc.age >= 16) { push(t, t + 0.25, 'washing up the breakfast things', { chore: true }); t += 0.25; }
    }
    const bath = i === lastHome && npc.age >= 3 ? Math.max(t, e - 0.4) : e;
    const caring = b.act === 'caring' ? `looking after ${S.byId.get(b.who || T.caring)?.first || 'someone'}` : null;
    while (t < bath - 0.01) {
      if (t < 12.25 && bath > 12.25 && t < 13.5) { if (12.25 > t + 0.01) { if (caring) push(t, 12.25, caring); else relax(t, 12.25); } t = Math.max(t, 12.25); push(t, Math.min(bath, t + 0.15), npc.age >= 16 ? 'making lunch' : 'waiting for lunch'); t = Math.min(bath, t + 0.15); push(t, Math.min(bath, t + 0.4), 'having lunch'); t = Math.min(bath, t + 0.4); continue; }
      const dS = b.act === 'dinner' ? b.s : 17.9, dE = b.act === 'dinner' ? b.e : 19.1;
      if (!dined && t < dE && bath > dS && (b.act === 'dinner' || !plan.some((x) => x.kind === 'home' && x.act === 'dinner'))) {
        dined = true;
        if (dS > t + 0.01) { if (caring) push(t, dS, caring); else relax(t, dS); t = dS; }
        const ce = Math.min(bath, t + 0.45);
        push(t, ce, cook ? (T.takeaway ? 'plating up the takeaway' : 'making dinner') : npc.age < 13 ? 'playing' : 'laying the table', cook ? { cook: 'dinner' } : null); t = ce;
        // One pair of hands clears up. Save a few minutes at the end of a fixed dinner block.
        const helpers = (S.homes.get(npc.home) || []).filter(m => m.age >= 14 && m !== H?.cookFor(npc.home) && H?.homeDinner(m));
        const dishes = helpers.length ? helpers[S.day() % helpers.length] === npc : cook;
        const clean = dishes && bath - t >= 0.55 ? 0.2 : 0;
        const end = Math.min(bath - clean, Math.max(t + 0.4, dE)); push(t, end, 'having dinner', { eat: 'dinner' }); t = end;
        if (clean) { push(t, t + clean, pick(r, WASH_UP), { chore: true }); t += clean; }
        continue;
      }
      if (caring) { push(t, bath, caring); t = bath; continue; }
      if (i === lastHome && tidy > 0.65 && npc.age >= 16 && bath - t > 0.6) { relax(t, bath - 0.2); push(bath - 0.2, bath, 'a quick tidy before bed', { chore: true }); t = bath; continue; }
      relax(t, bath); t = bath;
    }
    if (bath < e) push(bath, e, L.wash === 'bath' || npc.age < 11 ? 'in the bath' : L.wash === 'shower-am' ? 'getting ready for bed' : 'in the shower');
  }
  return indoorTimings(S, npc, out);
}
