import { villageText } from '../core/village-name.js';
// Econ catalogue: goods, shops (stock, base prices, hours, deliveries), wages, bills.
// Pure data. Prices in pounds; the ledger works in pence.
import { stockLines, ensureGarment } from './clothes.js'; // garments: ids cl.<template>.<hex> (clothes.js)

// Categories the user asked for: food, drink (water), health supplies, medicines, clothing,
// recreation, fuel and power (billed, not stocked).
export const CATS = ['food', 'drink', 'health', 'medicine', 'clothing', 'recreation', 'fuel', 'power'];

// Econ-side item info. `cat` for every id; name/icon/desc only for ids that player/needs.js ITEMS lacks.
// `pantry` = what one unit adds to a household pantry when an NPC buys it to take home.
// `cost` = wholesale fraction of the base price. `perish` = binned at closing time.
// `npc` = not offered to the player (bulk/household lines).
export const GOODS = {
  bbq: { cat: 'food', cost: .53, perish: true },
  bread: { cat: 'food', pantry: { food: 2 }, cost: 0.4, perish: true },
  pastry: { cat: 'food', cost: 0.38, perish: true },
  sausage_roll: { cat: 'food', cost: 0.4, perish: true },
  scone: { cat: 'food', cost: 0.38, perish: true },
  sandwich: { cat: 'food', cost: 0.45, perish: true },
  cake: { cat: 'food', cost: 0.4, perish: true },
  apple: { cat: 'food', pantry: { food: 0.5 }, cost: 0.5 },
  banana: { cat: 'food', pantry: { food: 0.5 }, cost: 0.5 },
  pear: { cat: 'food', cost: 0.5 },
  strawberries: { cat: 'food', cost: 0.5, perish: true },
  crisps: { cat: 'food', cost: 0.5 },
  chocolate: { cat: 'food', cost: 0.55 },
  protein_bar: { cat: 'food', cost: 0.5 },
  pie: { cat: 'food', cost: 0.35 },
  ploughmans: { cat: 'food', cost: 0.35 },
  fish_chips: { cat: 'food', cost: 0.35 },
  chips: { cat: 'food', cost: 0.25 },
  mushy_peas: { cat: 'food', cost: 0.3 },
  catfood: { cat: 'food', cost: 0.55 },
  cat_treats: { cat: 'food', cost: 0.5 },
  groceries: { cat: 'food', npc: true, pantry: { food: 1 }, cost: 0.72, name: 'Groceries' },
  fish: { cat: 'food', npc: true, pantry: { food: 2 }, cost: 0.55, perish: true, name: 'Fresh fish' },
  tea: { cat: 'drink', cost: 0.22 },
  coffee: { cat: 'drink', cost: 0.22 },
  water: { cat: 'drink', pantry: { drink: 1 }, cost: 0.4 },
  formula: { cat: 'health', cost: 4.5, name: 'Infant formula' },
  nappies: { cat: 'health', cost: 2.2, name: 'Pack of nappies' },
  milk: { cat: 'drink', pantry: { drink: 4 }, cost: 0.6, name: 'Milk' },
  pint: { cat: 'drink', cost: 0.38 },
  toiletries: { cat: 'health', npc: true, pantry: { health: 2 }, cost: 0.6, name: 'Toiletries' },
  paracetamol: { cat: 'health', pantry: { medicine: 1 }, cost: 0.5, name: 'Paracetamol', icon: '💊', desc: 'Sixteen tablets. The box insists you read the leaflet. Nobody has ever read the leaflet.' },
  plasters: { cat: 'health', pantry: { health: 1 }, cost: 0.5, name: 'Box of plasters', icon: '🩹', desc: 'Assorted sizes, none of them the size you need.' },
  prescription: { cat: 'medicine', npc: true, pantry: { medicine: 4 }, cost: 0.92, name: 'Prescription' },
  flea_drops: { cat: 'medicine', cost: 0.55, name: 'Flea drops', icon: '🧴', desc: 'For cats. Mr Miggles will take this as a personal betrayal.' },
  scarf: { cat: 'clothing', cost: 0.5, name: 'Wool scarf', icon: '🧣', desc: 'Knitted locally, allegedly. Itchy in an honest way.' },
  socks: { cat: 'clothing', cost: 0.5, name: 'Walking socks', icon: '🧦', desc: 'Two pairs. Thick enough to forgive bad boots.' },
  umbrella: { cat: 'clothing', cost: 0.55, name: 'Umbrella', icon: '☂️', desc: 'Opens automatically in the rain when your hands are free. Pack it away or use it again from your bag.' },
  clothes: { cat: 'clothing', npc: true, cost: 0.55, name: 'Clothes' },
  newspaper: { cat: 'recreation', cost: 0.75, perish: true },
  magazine: { cat: 'recreation', cost: 0.6, name: 'Magazine', icon: '📖', desc: 'Puzzles, a crossword, a feature on lighthouses of the Welsh coast.' },
  paperback: { cat: 'recreation', cost: 0.6, name: 'Paperback', icon: '📕', desc: 'A thriller with a lighthouse on the cover. There is always a lighthouse.' },
  gym_pass: { cat: 'recreation', cost: 0.05, service: true, noPlayer: true, name: 'Gym day pass', icon: '🎟️', desc: 'One day of Ironworks. The rowing machine squeaks. Everyone knows which one.' },
  fuel: { cat: 'fuel', noPlayer: true, cost: 0.88, band: [0.92, 1.18], name: 'Fuel (litre)' },
  consult: { cat: 'medicine', noPlayer: true, service: true, cost: 0.15, name: 'Vet consultation' },
  // charity shops: donated bric-a-brac (restocked by donations, not wholesale: Supply.deliver)
  usedbook: { cat: 'recreation', cost: 0, name: 'Second-hand paperback', icon: '📗', desc: 'Someone has underlined every mention of the sea.' },
  mug: { cat: 'recreation', cost: 0, name: 'Odd mug', icon: '☕', desc: '"WORLD\'S BEST GRANDAD". You are not, but the mug does not know that.' },
  jigsaw: { cat: 'recreation', cost: 0, name: 'Jigsaw (1000 pieces)', icon: '🧩', desc: 'A lighthouse at dusk. The sticker on the box says "3 pieces missing?" in biro.' },
  vinyl: { cat: 'recreation', cost: 0, name: 'Vinyl record', icon: '💿', desc: 'A brass band LP. The sleeve has a coffee ring that might be older than you.' },
  vase: { cat: 'recreation', cost: 0, name: 'Glass vase', icon: '🏺', desc: 'Blue, heavy, faintly seventies. It would suit a windowsill.' },
  toy: { cat: 'recreation', cost: 0, name: 'Second-hand toy', icon: '🧸', desc: 'A knitted rabbit with one ear slightly longer than the other.' },
};

// Shops: [itemId, basePrice, cap]. `deliver` = hour of the morning delivery or bake (every `every` days),
// `open` = [open, close] hours, `shut` = weekday indices closed (0 Mon … 6 Sun).
// `visitors` = day-tripper customers per peak hour (paid from outside town).
// `player` = the shop has a till the player can use (ui shop panel).
export const SHOPS = {
  bakery: { errand: true, title: 'Rise Bakery', sub: 'Baked this morning, mostly.', player: true, open: [6.5, 16], deliver: 5, visitors: 6, power: 9, rates: 8,
    items: [['bread', 1.2, 30], ['pastry', 1.8, 24], ['sausage_roll', 1.6, 26], ['scone', 1.4, 18], ['tea', 1.6, 70], ['coffee', 2.4, 60]] },
  cafe: { title: 'Kettle & Crumb', sub: 'Table service if you look lost enough.', player: true, open: [7, 17], deliver: 6, visitors: 7, power: 8, rates: 9,
    items: [['tea', 2.2, 90], ['coffee', 3.1, 100], ['sandwich', 4.5, 26], ['cake', 3.4, 16], ['water', 1.2, 24]] },
  cornershop: { errand: true, title: "Patel's Corner Shop", sub: 'Open till late. Mr Patel knows your usual.', player: true, open: [7, 22], deliver: 6, visitors: 3, power: 7, rates: 7,
    items: [['crisps', 0.9, 40], ['chocolate', 1.1, 40], ['newspaper', 1.8, 18], ['catfood', 0.9, 30], ['sandwich', 3.2, 12], ['apple', 0.6, 30], ['bread', 1.1, 16], ['water', 1.0, 40],
      ['milk', 1.25, 30], ['groceries', 2.4, 90], ['toiletries', 2.5, 18], ['paracetamol', 0.75, 20], ['plasters', 1.6, 10], ['umbrella', 6.0, 6]] },
  market: { errand: true, title: 'Covered Market', sub: 'Fresh fruit and a clothes stall at the back.', player: true, open: [7.5, 17], shut: [6], deliver: 6, visitors: 6, power: 6, rates: 10,
    items: [['apple', 0.5, 40], ['banana', 0.4, 40], ['pear', 0.5, 30], ['strawberries', 2.0, 14], ['groceries', 2.0, 80], ['fish', 3.6, 30], ['scarf', 9.0, 8], ['socks', 4.0, 12], ['umbrella', 5.5, 5], ['bbq', 6.50, 10], ['clothes', 18, 10]] },
  pub: { title: 'The Stopped Clock', sub: 'Pies, ploughman’s lunches and drinks at the bar.', player: true, open: [11, 23.5], deliver: 10, visitors: 4, power: 12, rates: 12,
    items: [['pint', 4.2, 140], ['water', 1.0, 32], ['pie', 8.5, 22], ['ploughmans', 7.5, 16], ['sandwich', 5.5, 10], ['crisps', 1.2, 40]] },
  chippy: { title: 'The Golden Haddock', sub: 'Frying tonight. Salt and vinegar?', player: true, open: [11.5, 21.5], deliver: 11, friday: 1.5, visitors: 6, power: 14, rates: 6,
    items: [['fish_chips', 8.9, 36], ['chips', 3.2, 60], ['mushy_peas', 1.5, 30], ['sausage_roll', 3.5, 14]] },
  newsagent: { errand: true, get title() { return villageText('Merrowby News'); }, sub: 'Papers, sweets, and gossip at no extra charge.', player: true, open: [6, 18], deliver: 5, visitors: 3, power: 4, rates: 5,
    items: [['newspaper', 1.8, 30], ['chocolate', 1.1, 30], ['crisps', 0.9, 30], ['water', 1.0, 24], ['magazine', 4.5, 10], ['paperback', 8.99, 6], ['paracetamol', 0.79, 10]] },
  gym: { title: 'Ironworks Gym: front desk', sub: 'No membership needed for a bottle of water.', player: true, open: [6, 22], deliver: 7, visitors: 1, power: 10, rates: 6,
    items: [['water', 1.0, 30], ['protein_bar', 2.2, 20], ['gym_pass', 6.0, 999]] },
  vet: { title: 'Harbour Vets: reception', sub: 'Everything for the discerning cat.', player: true, open: [8.5, 18], shut: [6], deliver: 8, visitors: 0.6, power: 6, rates: 6,
    items: [['catfood', 0.9, 24], ['cat_treats', 2.5, 12], ['flea_drops', 12, 6], ['consult', 46, 999]] },
  hospital: { errand: true, title: 'St Agnes Pharmacy', open: [8, 20], deliver: 8, visitors: 0, power: 30, rates: 0,
    items: [['prescription', 9.9, 30], ['paracetamol', 0.6, 30], ['plasters', 1.2, 20]] },
  marina: { title: 'Marina fuel pump', selfService: true, open: [7, 21], deliver: 7, every: 3, visitors: 0.4, power: 2, rates: 4, staffCost: 25,
    items: [['fuel', 1.45, 3500]] },
  // shops round: the supermarket, two clothes shops and two charity shops (world/places2.js, econ/clothes*.js)
  // big: the weekly big shop goes here. clothes: sells garments (cl.* ids). charity: stock comes from donations
  // (Supply.donate / deliver), second-hand garments keep their real look and their donor (`from`).
  supermarket: { errand: true, big: true, clothes: true, title: 'Tidemark Supermarket', sub: 'Everything under one roof. The self-scan is "temporarily" out of order.', player: true, open: [7, 22], deliver: 5, visitors: 2.5, power: 24, rates: 22,
    items: [['formula', 7.5, 20], ['nappies', 3.8, 32], ['groceries', 2.05, 260], ['milk', 1.1, 90], ['bread', 0.95, 50], ['water', 0.8, 80], ['apple', 0.45, 60], ['banana', 0.3, 60], ['crisps', 0.8, 60], ['chocolate', 0.95, 60], ['sandwich', 2.8, 30],
      ['toiletries', 2.1, 50], ['paracetamol', 0.45, 30], ['plasters', 1.4, 16], ['catfood', 0.75, 40], ['newspaper', 1.8, 20], ['umbrella', 5.0, 8], ['bbq', 5.75, 14], ...stockLines('basic', 4)] },
  boutique: { clothes: true, title: 'Driftwood Clothing', sub: 'New in for autumn. The mirrors are kind.', player: true, open: [9, 17.5], deliver: 8, every: 2, visitors: 2, power: 6, rates: 9,
    items: stockLines('fashion', 3) },
  outfitters: { clothes: true, title: 'Quayside Outfitters', sub: 'Outdoor and workwear since 1962. Boots fitted while you wait.', player: true, open: [9, 17.5], shut: [6], deliver: 8, every: 3, visitors: 1.5, power: 5, rates: 8,
    items: stockLines('outfit', 2) },
  hospiceshop: { charity: true, clothes: true, get title() { return villageText('Merrowby Hospice Shop'); }, sub: 'Every penny goes to St Brigid\'s Hospice. Donations at the counter, please.', player: true, open: [9.5, 17], shut: [6], deliver: 9, visitors: 1.5, power: 3, rates: 1,
    items: [['usedbook', 1.0, 40], ['mug', 0.75, 20], ['jigsaw', 2.5, 8], ['vinyl', 3.0, 12], ['vase', 2.0, 6], ['toy', 1.5, 12]] },
  lifeboatshop: { charity: true, clothes: true, title: 'Harbour Lifeboat Shop', get sub() { return villageText('Run by volunteers for the Merrowby lifeboat. Bags of clothes gratefully received.'); }, player: true, open: [9.5, 17], shut: [6], deliver: 9, visitors: 1.5, power: 3, rates: 1,
    items: [['usedbook', 1.0, 40], ['mug', 0.75, 16], ['jigsaw', 2.5, 6], ['vinyl', 3.0, 10], ['toy', 1.5, 10]] },
};
for (const d of Object.values(SHOPS)) for (const [id] of d.items) if (id.startsWith('cl.')) ensureGarment(GOODS, null, id); // GOODS entries for every stocked garment

// Wages in £/hour by job key, and who pays them. 'outside' = an employer beyond Merrowby
// (rail, airport, Royal Mail, contractors, clients): a logged injection into the town.
export const WAGES = {
  office: [17, 'office'], banker: [13, 'bank'], barista: [11.5, 'cafe'], cafeowner: [14, 'cafe'], baker: [12.5, 'bakery'],
  shopkeeper: [12, 'cornershop'], barstaff: [11.5, 'pub'], landlord: [14, 'pub'], clerk: [14, 'council'], police: [18, 'council'],
  policeNight: [20, 'council'], nurse: [17, 'hospital'], nurseNight: [19, 'hospital'], doctor: [38, 'hospital'], librarian: [13, 'council'],
  station: [14, 'outside'], trader: [12, 'market'], trainer: [13, 'gym'], vet: [22, 'vet'], airport: [13, 'outside'], builder: [16, 'outside'],
  cleaner: [11.5, 'council'], postie: [12.5, 'outside'], fisher: [0, 'market'], freelance: [15, 'outside'],
  // LIVES round-4 jobs (surgical hook by LIVES)
  bakeshop: [11.5, 'bakery'], shopassist: [11.5, 'cornershop'], policeLate: [18.5, 'council'], registrar: [24, 'hospital'], hca: [12.5, 'hospital'],
  teacher: [21, 'council'], headteacher: [30, 'council'], busdriver: [14, 'council'], busdriverLate: [14.5, 'council'], firefighter: [17, 'council'], firefighterNight: [18, 'council'], vicar: [15, 'outside'],
  // staffing round: the counters that had nobody
  vetnurse: [12, 'vet'], fryer: [11.5, 'chippy'], newsagent: [11.5, 'newsagent'], gymdesk: [11, 'gym'],
  // shops round: the supermarket, clothes shops and charity shops (volunteers are unpaid)
  smmanager: [15, 'supermarket'], smcashier: [11.5, 'supermarket'], smlate: [11.75, 'supermarket'], fashmanager: [13, 'boutique'], fashassist: [11.5, 'boutique'],
  outfitter: [13.5, 'outfitters'], outfitassist: [11.5, 'outfitters'], hospicemgr: [12.5, 'hospiceshop'], hospicevol: [0, 'hospiceshop'], lifeboatmgr: [12.5, 'lifeboatshop'], lifeboatvol: [0, 'lifeboatshop'],
};
// Daily payments from beyond the town (state pension, benefits, student loan), by job key.
export const STIPENDS = { retired: 32, jobless: 14, parent: 0, student: 11, carer: 12, hospicevol: 14, lifeboatvol: 14 }; // volunteers: benefits / an early pension
export const INCOME_TAX = 0.18;          // deducted from wages, paid out of town
export const LIVING_COSTS = 0.4;         // share of net pay spent beyond Merrowby (phones, insurance, online, holidays)
export const CHILD_BENEFIT = 3;           // per child per day, to the household's first adult
export const FISHER_DAY = 45;             // a fisher's catch sold outside town (beyond what the market buys)

// Billable earnings for organisations funded from outside (per staff-hour on shift).
export const EARNINGS = { office: 21, bank: 16, hospital: 20 };
export const COUNCIL_GRANT = 650;         // daily central-government grant to the council

// Household bills, per day.
export const BILLS = { powerBase: 2.4, powerPer: 0.55, councilTax: 3.2, rentBase: 17, rentPerAdult: 6, housingSupport: 11 };

// Organisations that are accounts but not shops.
export const ORGS = {
  council: { get name() { return villageText('Merrowby Council'); }, start: 60000 },
  power: { get name() { return villageText('Merrowby Power Co-op'); }, start: 15000 },
  office: { name: 'Calder & Finch', start: 30000, power: 25, rates: 30 },
  bank: { get name() { return villageText('Merrowby Savings Bank'); }, start: 60000, power: 15, rates: 25 },
};
export const SHOP_START = { bakery: 650, cafe: 1800, cornershop: 2600, market: 1800, pub: 3500, chippy: 1200, newsagent: 450, gym: 1100, vet: 2500, hospital: 40000, marina: 6000,
  supermarket: 9000, boutique: 1600, outfitters: 2400, hospiceshop: 300, lifeboatshop: 300 };
// Who owns which business (their savings prop it up when it runs dry). Others borrow from the bank.
export const OWNERS = { cafeowner: 'cafe', landlord: 'pub', shopkeeper: 'cornershop', outfitter: 'outfitters' }; // (the other new shops have a manager: smmanager, fashmanager, hospicemgr, lifeboatmgr)

// Starting savings by job (median £), scaled by a seeded 0.4–2× factor.
export const SAVINGS = { office: 1400, banker: 1100, barista: 260, cafeowner: 1800, baker: 500, shopkeeper: 1600, barstaff: 220, landlord: 2400, clerk: 900,
  police: 1500, policeNight: 1700, nurse: 1200, nurseNight: 1100, doctor: 6000, librarian: 800, station: 700, trader: 600, trainer: 500, vet: 3200,
  airport: 600, builder: 900, cleaner: 300, postie: 600, fisher: 700, freelance: 450, retired: 3500, student: 140, pupil: 35, child: 12, parent: 500, jobless: 70,
  bakeshop: 250, shopassist: 200, policeLate: 1400, registrar: 1500, hca: 450, teacher: 1500, headteacher: 4000, busdriver: 700, busdriverLate: 700, firefighter: 1300, firefighterNight: 1300, vicar: 1200, carer: 150, // (LIVES jobs)
  vetnurse: 350, fryer: 300, newsagent: 900, gymdesk: 200,
  smmanager: 1300, smcashier: 220, smlate: 200, fashmanager: 900, fashassist: 240, outfitter: 1500, outfitassist: 260, hospicemgr: 500, hospicevol: 600, lifeboatmgr: 500, lifeboatvol: 600 };

// Wholesale cost multipliers that a supply shock can raise, per category.
export const SHOCKS = [
  { kind: 'lateVan', p: 0.09 }, { kind: 'flu', p: 0.03 }, { kind: 'heatwave', p: 0.035 }, { kind: 'fuelPanic', p: 0.02 },
  { kind: 'harvest', p: 0.028 }, { kind: 'wholesale', p: 0.03 }, { kind: 'storm', p: 0.035 }, { kind: 'coldSnap', p: 0.03 },
];

export const PRICE_MIN = 0.8, PRICE_MAX = 1.55;
export const round5p = (p) => Math.max(0.05, Math.round(p * 20) / 20);
export function shopOpen(def, hour, weekdayIdx) {
  if (!def) return false; if (def.shut?.includes(weekdayIdx)) return false;
  return hour >= def.open[0] && hour < def.open[1];
}
export function fmtH(h) { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
// Opening hours of staffed places that are not shops (same shape as a shop's open/shut). Together with SHOPS
// this is THE timetable: lives/services.js (who must be on), core/shops.js (the till) read it from here.
export const SERVICE_HOURS = {
  bank: { open: [9, 16.5], shut: [5, 6] }, library: { open: [9, 17], shut: [6] },
  townhall: { open: [9, 17], shut: [5, 6] }, office: { open: [9, 17.5], shut: [5, 6] },
  school: { open: [8, 16.25], shut: [5, 6] }
};
export const hoursOf = (id) => SHOPS[id]?.open ? SHOPS[id] : SERVICE_HOURS[id] || null;
const DAYS3 = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// When it next opens, as the till's sign would put it: "08:30", or "Mon 08:30" if not today/tonight's tomorrow.
export function nextOpen(def, hour, wd) {
  if (!def?.open) return null;
  for (let k = 0; k < 8; k++) {
    const d = (wd + k) % 7; if (def.shut?.includes(d)) continue;
    if (k === 0 && hour >= def.open[0]) continue;
    return k === 0 || (k === 1 && hour >= def.open[1]) ? fmtH(def.open[0]) : `${DAYS3[d]} ${fmtH(def.open[0])}`;
  }
  return fmtH(def.open[0]);
}
