import { buildActs } from './homeacts.js';
import { saveMeals, restoreMeals } from './meals.js';

// Save today's decisions, not a second simulation of today's morning. Plans
// are plain timed blocks. Never persist a person, a walker or a live room.
const fields = [
  'walkIn','aandeDay','supportVisit','eveningConfidence',
  'today','shift','dayMood','collecting','actKey','actSince','status','attendance','missedMeal',
  'nextDeadline','borrowDay','_chore','_visit','_hosted','_cleanDay','drives','waitingCollect','foodDrop','foodRequest'
];
export function saveDay(S,people) {
  for (const n of S.list) {
    const life=Object.fromEntries(fields.map(k => [k,n.life[k]]));
    people[n.id].routine=structuredClone({plan:n.plan,needs:n.needs,life});
    people[n.id].meals=saveMeals(n);
  }
  return structuredClone({
    day:S.day(),carers:[...S.care.carers],pickups:[...S.care.pickups],
    errands:[...S.food.errandDay],households:S.home.day,food:S.food.stats
  });
}

export function restoreDay(S,d) {
  const saved=d.routine;
  S._byId=null;
  S.timers.length=0;
  S.home.dirty.clear();
  S.food.errandDay.clear();
  for (const n of S.list) {
    delete n._loadedRoutineDay;
    n.life.shift=null;
    n.life.status=n.life.actKey=null;
    n.life.indoorTick=S.now();
    n.life.collecting=null;
    delete n.life.supportVisit;
    delete n.life.eveningConfidence;
    restoreMeals(n,null);
  }
  // Old saves have no record of the decisions. Let the normal planner fill
  // the day in that case, including for a repaired or incomplete census.
  if (!saved || saved.day!==S.day() || S.list.some(n=>{
    const row=d.people?.[n.id]?.routine;
    return !row?.life?.today || !Array.isArray(row.plan);
  })) return false;
  S.care.carers=new Map(saved.carers);
  S.care.pickups=new Map(saved.pickups);
  S.food.errandDay=new Map(structuredClone(saved.errands));
  Object.assign(S.food.stats,saved.food);
  S.home.day={...S.home.blank(),...saved.households};
  S.home.planV++;
  for (const n of S.list) {
    const p=d.people[n.id], row=structuredClone(p.routine);
    n.plan=row.plan;
    Object.assign(n.needs,row.needs);
    for (const k of fields) n.life[k]=row.life[k];
    restoreMeals(n,p.meals);
    n._loadedRoutineDay=saved.day;
  }
  // A cook or guest can depend on someone later in the roster.
  for (const n of S.list) n.life.acts=buildActs(S,n);
  return true;
}
