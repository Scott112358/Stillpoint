// Jobs: where people work, when, and what they wear doing it.
// shift: [startHour, endHour] (end may exceed 24 for night shifts)
// days: 'wk' weekdays | 'all' | 'wkend' | 'six' (Mon–Sat) | 'rota' (4 days in 7, staggered per person by npc.rotaOff)
//       | an array of weekday indices (0 = Mon … 6 = Sun)
// spot: 'counter' prefers counter spots in interiors, nearest the till first (npc/staffspot.js); tag: prefers interior spots with that tag (school, church).
// outdoor: a work area instead of a building. service: the place this job keeps running (lives/services.js).
// ECON imports JOBS and worksToday (read-only): keep both exports and their shapes.

export const JOBS = {
  office:     { label: 'office worker at Calder & Finch', place: 'office', shift: [9, 17.5], days: 'wk', outfit: 'suit', weight: 12, ages: [22, 62], deadlines: true },
  banker:     { label: 'cashier at Merrowby Savings Bank', place: 'bank', shift: [8.75, 16.75], days: 'wk', outfit: 'suit', weight: 5, ages: [21, 63], spot: 'counter' },
  barista:    { label: 'barista at Kettle & Crumb', place: 'cafe', shift: [6.75, 15], days: 'rota', outfit: 'apron', weight: 3, ages: [17, 40], spot: 'counter' },
  cafeowner:  { label: 'owner of Kettle & Crumb', place: 'cafe', shift: [8, 17.25], days: 'six', outfit: 'apron', weight: 1, ages: [35, 60], spot: 'counter' },
  baker:      { label: 'baker at Rise Bakery', place: 'bakery', shift: [5, 13], days: 'six', outfit: 'baker', weight: 2, ages: [20, 60], spot: 'counter' },
  bakeshop:   { label: 'counter assistant at Rise Bakery', place: 'bakery', shift: [9.5, 16.25], days: 'rota', outfit: 'apron', weight: 1, ages: [16, 66], spot: 'counter' },
  shopkeeper: { label: "shopkeeper at Patel's Corner Shop", place: 'cornershop', shift: [6.75, 19], days: 'all', outfit: 'cardigan', weight: 2, ages: [25, 68], spot: 'counter' },
  shopassist: { label: "evening assistant at Patel's Corner Shop", place: 'cornershop', shift: [15, 22], days: 'rota', outfit: 'cardigan', weight: 1, ages: [17, 50], spot: 'counter' },
  barstaff:   { label: 'barman at The Stopped Clock', place: 'pub', shift: [15.5, 23.5], days: 'rota', outfit: 'bar', weight: 3, ages: [19, 55], spot: 'counter' },
  landlord:   { label: 'landlady of The Stopped Clock', place: 'pub', shift: [10.75, 23.5], days: 'all', outfit: 'bar', weight: 1, ages: [40, 66], spot: 'counter', sex: 'f' },
  clerk:      { label: 'clerk at the town hall', place: 'townhall', shift: [8.75, 17.25], days: 'wk', outfit: 'smart', weight: 3, ages: [24, 64], deadlines: true, spot: 'counter' }, // the enquiries desk
  police:     { label: 'police constable', place: 'police', shift: [7, 15], days: 'rota', outfit: 'police', weight: 4, ages: [22, 55], patrol: true },
  policeLate: { label: 'police constable on lates', place: 'police', shift: [14.75, 22.75], days: 'rota', outfit: 'police', weight: 2, ages: [22, 55], patrol: true },
  policeNight:{ label: 'police sergeant on nights', place: 'police', shift: [22.5, 31], days: 'rota', outfit: 'police', weight: 2, ages: [30, 58], patrol: true },
  nurse:      { label: 'nurse at St Agnes', place: 'hospital', shift: [7.5, 19.5], days: 'rota', outfit: 'scrubs', weight: 5, ages: [22, 60] },
  nurseNight: { label: 'night nurse at St Agnes', place: 'hospital', shift: [19.5, 31.5], days: 'rota', outfit: 'scrubs', weight: 3, ages: [24, 60] },
  doctor:     { label: 'doctor at St Agnes', place: 'hospital', shift: [8, 18], days: 'wk', outfit: 'doctor', weight: 2, ages: [28, 62], deadlines: true },
  registrar:  { label: 'junior doctor at St Agnes', place: 'hospital', shift: [8, 20], days: 'rota', outfit: 'doctor', weight: 1, ages: [25, 40] },
  hca:        { label: 'healthcare assistant at St Agnes', place: 'hospital', shift: [7, 15], days: 'rota', outfit: 'scrubs', weight: 2, ages: [18, 62] },
  librarian:  { label: 'librarian', place: 'library', shift: [8.75, 17.1], days: 'six', outfit: 'cardigan', weight: 2, ages: [26, 66], spot: 'counter' },
  station:    { label: 'platform guard at Merrowby Central', place: 'station', shift: [6, 14], days: 'rota', outfit: 'rail', weight: 2, ages: [22, 62] },
  trader:     { label: 'fishmonger at the Covered Market', place: 'market', shift: [6.5, 17.25], days: 'six', outfit: 'apron', weight: 3, ages: [25, 66], spot: 'counter' },
  trainer:    { label: 'personal trainer at Ironworks Gym', place: 'gym', shift: [5.75, 15], days: 'six', outfit: 'sport', weight: 1, ages: [20, 40], spot: 'counter' },
  vet:        { label: 'vet at Harbour Vets', place: 'vet', shift: [8.25, 18.25], days: 'six', outfit: 'vetscrubs', weight: 1, ages: [28, 60], spot: 'counter' },
  // staffing round: every counter the player can buy at has its own people (lives/data.js SERVICES, lives/staffing.js cover)
  vetnurse:   { label: 'veterinary nurse at Harbour Vets', place: 'vet', shift: [8.25, 18.25], days: 'six', outfit: 'vetscrubs', weight: 1, ages: [19, 60], spot: 'counter' },
  fryer:      { label: 'fryer at The Golden Haddock', place: 'chippy', shift: [11.25, 21.75], days: 'all', outfit: 'apron', weight: 1, ages: [18, 64], spot: 'counter' },
  newsagent:  { label: 'newsagent at Merrowby News', place: 'newsagent', shift: [5.75, 18.25], days: 'all', outfit: 'cardigan', weight: 1, ages: [24, 70], spot: 'counter' },
  gymdesk:    { label: 'receptionist at Ironworks Gym', place: 'gym', shift: [14.5, 22.25], days: 'all', outfit: 'sport', weight: 1, ages: [17, 45], spot: 'counter' },
  // shops round: the supermarket, the clothes shops and the charity shops (weight 0: only population MUST and hiring
  // hand these out, so the town's random job mix is unchanged). Volunteers do part days, unpaid (econ WAGES 0).
  smmanager:  { label: 'store manager at Tidemark Supermarket', place: 'supermarket', shift: [7.75, 17.25], days: 'six', outfit: 'smart', weight: 0, ages: [28, 62], spot: 'counter' },
  smcashier:  { label: 'checkout assistant at Tidemark Supermarket', place: 'supermarket', shift: [6.75, 15], days: 'rota', outfit: 'apron', weight: 0, ages: [17, 66], spot: 'counter' },
  smlate:     { label: 'evening checkout assistant at Tidemark Supermarket', place: 'supermarket', shift: [14.75, 22.25], days: 'rota', outfit: 'apron', weight: 0, ages: [17, 60], spot: 'counter' },
  fashmanager:{ label: 'manager of Driftwood Clothing', place: 'boutique', shift: [8.75, 17.75], days: 'six', outfit: 'smart', weight: 0, ages: [24, 55], spot: 'counter' },
  fashassist: { label: 'sales assistant at Driftwood Clothing', place: 'boutique', shift: [9.5, 17.75], days: 'rota', outfit: 'casual', weight: 0, ages: [17, 40], spot: 'counter' },
  outfitter:  { label: 'owner of Quayside Outfitters', place: 'outfitters', shift: [8.75, 17.75], days: 'six', outfit: 'cardigan', weight: 0, ages: [35, 68], spot: 'counter' },
  outfitassist:{ label: 'shop assistant at Quayside Outfitters', place: 'outfitters', shift: [9.25, 17.75], days: 'rota', outfit: 'casual', weight: 0, ages: [18, 64], spot: 'counter' },
  hospicemgr: { label: 'manager of the Merrowby Hospice Shop', place: 'hospiceshop', shift: [9.25, 17.25], days: 'six', outfit: 'cardigan', weight: 0, ages: [30, 65], spot: 'counter' },
  hospicevol: { label: 'volunteer at the Merrowby Hospice Shop', place: 'hospiceshop', shift: [9.25, 13.5], days: 'rota', outfit: 'cardigan', weight: 0, ages: [17, 80], spot: 'counter', volunteer: true },
  lifeboatmgr:{ label: 'manager of the Harbour Lifeboat Shop', place: 'lifeboatshop', shift: [9.25, 17.25], days: 'six', outfit: 'cardigan', weight: 0, ages: [30, 65], spot: 'counter' },
  lifeboatvol:{ label: 'volunteer at the Harbour Lifeboat Shop', place: 'lifeboatshop', shift: [12.75, 17.25], days: 'rota', outfit: 'casual', weight: 0, ages: [17, 80], spot: 'counter', volunteer: true },
  icecream:   { label: 'ice-cream seller at the Ices kiosk', place: '@ices', shift: [9.75, 19.1], days: 'all', outfit: 'apron', weight: 1, ages: [16, 60], outdoor: true }, // (staffing builder: the seaside kiosk)
  builder:    { label: 'builder', place: '@site', shift: [7.5, 16], days: 'wk', outfit: 'builder', weight: 3, ages: [18, 60], outdoor: true },
  cleaner:    { label: 'street cleaner for the council', place: '@rounds', shift: [6, 13], days: 'six', outfit: 'hivis', weight: 1, ages: [25, 64], outdoor: true, rounds: true },
  postie:     { label: 'postie', place: '@rounds', shift: [7, 13], days: 'six', outfit: 'postie', weight: 2, ages: [22, 60], outdoor: true, rounds: true },
  fisher:     { label: 'fisherman out of the marina', place: 'marina', shift: [5, 12], days: 'six', outfit: 'fisher', weight: 2, ages: [25, 70], outdoor: true },
  freelance:  { label: 'freelance illustrator', place: 'cafe', shift: [10, 15], days: 'wk', outfit: 'casual', weight: 1, ages: [24, 45], deadlines: true },
  // round 4: the jobs that keep the town's services running
  teacher:    { label: 'teacher at Merrowby Academy', place: 'school', shift: [8, 16.25], days: 'wk', outfit: 'smart', weight: 2, ages: [23, 64], tag: 'teacher', deadlines: true },
  headteacher:{ label: 'head teacher at Merrowby Academy', place: 'school', shift: [7.75, 17], days: 'wk', outfit: 'suit', weight: 0, ages: [38, 64], tag: 'headteacher', deadlines: true },
  busdriver:  { label: 'bus driver on the 7 (early turn)', place: '@depot', shift: [5.75, 14.5], days: 'rota', outfit: 'rail', weight: 1, ages: [24, 64] },
  busdriverLate: { label: 'bus driver on the 7 (late turn)', place: '@depot', shift: [14.25, 23.25], days: 'rota', outfit: 'rail', weight: 1, ages: [24, 64] },
  firefighter:{ label: 'firefighter at Merrowby Fire Station (day watch)', place: 'firestation', shift: [8, 18], days: 'rota', outfit: 'hivis', weight: 1, ages: [21, 55] },
  firefighterNight: { label: 'firefighter at Merrowby Fire Station (night watch)', place: 'firestation', shift: [18, 32], days: 'rota', outfit: 'hivis', weight: 1, ages: [21, 55] },
  vicar:      { label: "vicar of St Brendan's", place: 'church', shift: [9.25, 13], days: [1, 2, 3, 4, 6], outfit: 'smart', weight: 0, ages: [34, 70], tag: 'vicar' },
  // non-workers
  retired:    { label: 'retired', place: null, weight: 14, ages: [66, 89] },
  student:    { label: 'student at the college in town', place: 'library', shift: [10, 15], days: 'wk', outfit: 'casual', weight: 4, ages: [17, 22], deadlines: true },
  pupil:      { label: 'pupil at Merrowby Academy', place: 'school', shift: [8.55, 15.25], days: 'wk', outfit: 'uniform', weight: 0, ages: [11, 16], tag: 'desk' },
  child:      { label: 'pupil at Merrowby Academy (juniors)', place: 'school', shift: [8.55, 15.2], days: 'wk', outfit: 'uniform', weight: 0, ages: [5, 10], tag: 'desk' },
  parent:     { label: 'stay-at-home parent', place: null, weight: 4, ages: [24, 50], carer: true },
  carer:      { label: 'full-time carer', place: null, weight: 1, ages: [30, 65], carer: true },
  stallholder:{ label: 'independent trader in Clock Square', place:'square', shift:[9,16], days:'six', outfit:'apron', weight:0, ages:[18,65], outdoor:true },
  jobless:    { label: 'between jobs', place: null, weight: 3, ages: [19, 58] },
};

const ROTA_ON = 4; // rota workers do 4 days in 7
export function worksToday(job, weekdayIdx, npc) {
  if (!job || !job.shift) return false;
  const d = job.days;
  if (Array.isArray(d)) return d.includes(weekdayIdx);
  if (d === 'all') return true;
  if (d === 'wk') return weekdayIdx < 5;
  if (d === 'six') return weekdayIdx < 6;
  if (d === 'wkend') return weekdayIdx >= 5;
  if (d === 'rota') return ((weekdayIdx + (npc?.rotaOff ?? 0)) % 7) < ROTA_ON;
  return true;
}

// Weighted pick of a job key for a given age.
export function pickJob(rng, age) {
  const keys = Object.keys(JOBS).filter((k) => { const a = JOBS[k].ages; return JOBS[k].weight > 0 && age >= a[0] && age <= a[1]; });
  let tot = 0; for (const k of keys) tot += JOBS[k].weight;
  let r = rng() * tot;
  for (const k of keys) { r -= JOBS[k].weight; if (r <= 0) return k; }
  return keys[0] || 'retired';
}
