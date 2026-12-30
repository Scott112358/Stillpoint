// The cutaway and LIVES read the same schedule. No randomness, timers or side effects on a read.
import { blockAt } from '../npc/schedule.js';
import { JOBS } from '../npc/jobs.js';

const paperwork = {
  teacher: 'marking schoolwork', headteacher: 'planning lessons', freelance: 'working on an illustration',
  student: 'working on an assignment', office: 'finishing a report', clerk: 'catching up on paperwork',
};
const leisure = /^(relaxing|watching telly|having a cup of tea|on the phone|having a second cuppa)$/;
const fixture = { wash:'bathroom', toilet:'bathroom', basin:'bathroom', sink:'sink', cook:'cooker' };

// Break up existing home slots. Preserve cook/eat/chore flags for the pantry and household simulation.
export function indoorTimings(S, n, acts) {
  const result = [], day = S.day(), seed = S.hash(n.id) + day;
  const job = paperwork[n.jobKey];
  let desk = job && JOBS[n.jobKey]?.deadlines && n.plan.some(b => b.kind === 'work') && seed % 3 !== 0;
  let lastBreak = -6;
  for (const a of acts) {
    const duration = a.e - a.s;
    if (a.act === 'in the bath' || a.act === 'in the shower' || a.act === 'getting ready for bed') {
      const start = a.s + Math.min(5 / 60, duration / 3);
      if (duration > 0.13 && a.s - lastBreak > 2) {
        result.push({ s: a.s, e: start, act: 'using the loo' });
        result.push({ ...a, s: start });
        lastBreak = start;
        continue;
      }
    }
    if (leisure.test(a.act) && duration >= 0.4) {
      let start = a.s;
      if (a.s - lastBreak > 4 && a.s >= 9) {
        const end = a.s + 5 / 60;
        result.push({ s: start, e: end, act: 'using the loo' });
        lastBreak = start = end;
      }
      if (desk && a.s >= 16 && a.e < 22.5 && a.e - start >= 0.45) {
        // A little work taken home, never another paid shift.
        const end = Math.min(a.e, start + 0.33 + (seed % 7) / 60);
        result.push({ s: start, e: end, act: job, desk: true });
        desk = false; start = end;
      }
      if (start < a.e) result.push({ ...a, s: start });
      continue;
    }
    result.push(a);
  }
  return result;
}

function furniture(a) {
  const t = a.act;
  if (/^asleep|having a nap/.test(t)) return ['bed', 'sleep'];
  if (/reading in bed/.test(t)) return ['bed', 'reading'];
  if (/waking up|lie-in|in bed|resting, poorly/.test(t)) return ['bed', 'rest'];
  if (t === 'using the loo') return ['toilet', 'toilet'];
  if (t === 'in the shower') return ['wash', 'shower'];
  if (t === 'in the bath') return ['wash', 'bath'];
  if (/washing up|dishwasher|drying up/.test(t)) return ['sink', 'washingUp'];
  if (a.cook || /^(making (a fry-up|breakfast|lunch|dinner)|baking|cooking)/.test(t)) return ['cook', 'cooking'];
  if (a.eat || /^(having (lunch|dinner)|eating breakfast)/.test(t)) return ['table', 'eating'];
  if (/laying the table|waiting for lunch|getting cereal ready/.test(t)) return ['table', 'chores'];
  if (a.desk || /homework|studying|swotting|doing the accounts|working on|writing|job applications/.test(t)) return ['desk', 'working'];
  if (/reading/.test(t)) return ['chair', 'reading'];
  if (/gaming|crossword|drawing|sketching/.test(t)) return ['desk', 'relaxing'];
  if (/putting a wash on|cleaning the bathroom/.test(t)) return ['basin','chores'];
  if (/wiping down the kitchen|mopping the kitchen/.test(t)) return ['sink', 'chores'];
  if (/changing the beds|getting ready for bed|packing a suitcase|unpacking the suitcase/.test(t)) return ['bedside', 'chores'];
  if (a.chore || /ironing|laundry/.test(t)) return ['table', 'chores'];
  return ['chair', 'relaxing'];
}

function present(n) {
  return n.inside && n.at && !n.doorScene && !n.override && !n.carried && !n.onBus && !n.driving &&
    !n.life?.hospital && !n.life?.collapsed;
}

function current(n, h) {
  return n.life?.acts?.find(a => a.s <= h && h < a.e);
}

// Fast-forward has no walkers. The schedule then determines who is physically present.
export function indoorActivity(ctx, n, simulated = false, occupants) {
  if (!n?.life || n.life.hospital || n.life.collapsed || (!simulated && !present(n))) return null;
  const h = Number.isFinite(ctx.time.worldSeconds) ? (ctx.time.worldSeconds % 86400) / 3600 : ctx.time.hour;
  const b = blockAt(n.plan, h);
  const place = simulated ? b?.place : n.at;
  if (!place || (place !== n.home && ctx.layout?.place?.(place)?.type !== 'residence')) return null;
  const here = b?.place === place && ['home', 'sleep', 'visit'].includes(b.kind);
  if (here && b.act==='bringing groceries')
    return {kind:'table',activity:'socialising',label:n.life.foodDrop?'bringing groceries round':'checking in after dropping off groceries',start:b.s,end:b.e};
  if (here && b.act === 'agency' && b.kind === 'visit') {
    const project = ctx.town?.agency?.joint?.rows?.find(p => p.slot?.id === n.id &&
      p.slot.site === place && p.slot.until > ctx.time.worldSeconds);
    if (project?.type === 'homehelp') return {kind:'sink', activity:'chores', label:'helping with housework', start:b.s, end:b.e};
    if (project?.type === 'storybox') return {kind:'chair', activity:'reading', label:'reading aloud', start:b.s, end:b.e};
  }
  const a = here && current(n, h);
  if (!a) return { kind: 'chair', activity: 'relaxing', label: here ? 'settling in' : 'getting ready to leave', start: b?.s, end: b?.e };
  let [kind, activity] = furniture(a), label = a.recipe&&a.cook?(a.recipeStep||'making '+a.recipe):a.act;
  if(a.lesson){
    const cook=ctx.npcs.get(a.lesson.cook);
    if(cook&&present(cook)&&cook.at===place&&!cook.life.dead&&current(cook,h)?.recipe===a.lesson.title)
      return {kind:'table',activity:'socialising',label:'learning to make '+a.lesson.title+' with '+cook.first,start:a.s,end:a.e};
  }
  if (activity==='eating') {
    const meal=a.eat || (label==='eating breakfast' ? 'breakfast' : 'lunch');
    const key=meal==='dinner'?'d':meal==='sunday'?'l':null;
    if (n.life.missedMeal===meal && n.life.wentWithout)
      return {kind,activity:'rest',label:'nothing in for '+meal,start:a.s,end:a.e};
    if (key && n.life.served?.hold?.[key])
      return {kind,activity:'rest',label:'waiting for '+(meal==='sunday'?'Sunday lunch':meal),start:a.s,end:a.e};
  }
  // The cutaway already groups villagers by address. Fast-forward must
  // still use the full roster because it only knows scheduled locations.
  const candidates = !simulated && occupants ? occupants : ctx.npcs?.list;
  const people = () => (candidates || []).filter(m => {
    if (m === n || !m.life || m.life.dead || m.despawned || m.life.hospital || m.life.collapsed || ctx.justice?.isHeld?.(m.id)) return false;
    if (!simulated && (!present(m) || m.at !== place)) return false;
    const other = blockAt(m.plan, h);
    return other?.place === place && ['home', 'sleep', 'visit'].includes(other.kind);
  });
  const resource = fixture[kind];
  if (resource) {
    // Resolve contention in the simulation so the cutaway and activity log agree.
    const busy = people().some(m => {
      const x = current(m, h);
      return x && fixture[furniture(x)[0]] === resource && (x.s < a.s || (x.s === a.s && m.id < n.id));
    });
    if (busy) { kind = 'chair'; activity = 'rest'; label = 'waiting for the ' + resource; }
  } else if (b.act === 'hosting' || b.act === 'guest' || b.act === 'popping round') {
    const hosting = b.act === 'hosting';
    const guests = people().filter(m => hosting ? b.guests?.includes(m.id) : (b.host || b.with) === m.id);
    if (guests.length) {
      const who = guests.map(m => m.first).join(' and ');
      if (a.eat) label = 'having ' + (a.eat === 'sunday' ? 'Sunday lunch' : 'dinner') + ' with ' + who;
      else {
        activity = 'socialising'; kind = b.meal === 'tea' ? 'table' : 'chair';
        label = (b.meal === 'tea' ? 'having tea with ' : b.meal === 'kids' ? 'playing with ' : 'chatting with ') + who;
      }
    } else if (a.eat) label = a.eat === 'sunday' ? 'having Sunday lunch' : 'having dinner';
    else label = hosting ? 'keeping an eye out for guests' : 'waiting for the host';
  } else if (label === 'having dinner') {
    const dining = people().filter(m => current(m, h)?.eat === 'dinner');
    if (dining.length) label += ' with ' + (dining.length > 1 ? 'the family' : dining[0].first);
  } else if (leisure.test(label)) {
    const mate = people().find(m => leisure.test(current(m, h)?.act) && m.home === place &&
      (n.rel?.get(m.id)?.aff ?? 0) >= 0 && (m.rel?.get(n.id)?.aff ?? 0) >= 0 &&
      (n.needs?.social < 0.45 || m.needs?.social < 0.45));
    if (mate) {
      activity = 'socialising'; kind = 'chair';
      label = 'catching up with ' + mate.first;
    }
  }
  return { kind, activity, label, start: a.s, end: a.e };
}
