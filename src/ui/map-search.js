// Search for the map's list: places by name or alias, and PEOPLE you have met (npc.metPlayer) located at their
// workplace when they are working now, or at their home when you know it (relationship > 35, or npc.homeKnown which the
// phones may set). Pure functions plus the little input box; map.js owns the list that shows the hits.
const ALIAS = {
  farm:'farm farmland crops wheat grain potatoes field',pasture:'farm animals sheep cows livestock pasture milk wool grazing',
  farmshop:'farmshop farm shop produce groceries',mill:'wind mill flour grain',coop:'farm hens eggs chickens coop',
  barn:'farm tractors deliveries machinery',allotments:'grow veg vegetables gardens farm',woodland:'forest timber wood',
  apiary:'bees apiary honey beehives',salvage:'salvage scrap',depot:'depot deliveries storage',workshop:'carpenter workshop',garage:'garage repairs',
  cafe: 'coffee tea cafe kettle crumb', bakery: 'bread cakes bakery', cornershop: 'shop corner patel', pub: 'pub bar drink', chippy: 'fish chips takeaway haddock',
  newsagent: 'news paper papers', boutique: 'clothes clothing shop driftwood', outfitters: 'clothes clothing shop quayside', hospiceshop: 'charity hospice shop second hand secondhand donate donations repairs keepsakes', lifeboatshop: 'charity lifeboat shop second hand secondhand donate donations repairs keepsakes',
  supermarket: 'groceries food shop tidemark', bank: 'money savings cash', library: 'books', market: 'covered market stalls rent pitch lease business trading trader craft pop up the keepsake exchange antiques antique shop heirlooms second hand secondhand sell buy repairs', gym: 'fitness ironworks', vet: 'vets pets animals', school: 'academy',
  church: 'brendan', townhall: 'clock tower council hall', home: 'flat home alma my', police: 'station', hospital: 'doctor', firestation: 'fire',
};
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();

export function searchPlaces(its, q, catLabel) {
  const toks = norm(q).split(' ').filter(Boolean); if (!toks.length) return [];
  const out = [];
  for (const it of its) {
    const name = norm(it.name), hay = `${name} ${it.cat==='country'?'west lane rural':''} ${norm(it.keywords)} ${ALIAS[it.id] || ''} ${norm(catLabel(it.cat))}`;
    if (!toks.every((t) => hay.includes(t))) continue;
    out.push({ it, rank: name.startsWith(toks[0]) ? 0 : name.includes(toks[0]) ? 1 : 2 });
  }
  return out.sort((a, b) => a.rank - b.rank || (a.it.kind === 'bus') - (b.it.kind === 'bus')).map((o) => o.it);
}

// Where is this person, as far as the player can tell?
export function personWhere(ctx, n, its) {
  if (n.workPlace && n.goalBlock?.kind === 'work') {
    const p = its.find((i) => i.id === n.workPlace);
    if (p) return { ok: true, sub: n.driving||n.onBus||n.goal&&!n.at ? 'On the way to '+p.name : `Working at ${p.name} now`, x: p.x, z: p.z, door: p.door };
  }
  if (n.home && ((n.relationshipWithPlayer ?? 0) > 35 || n.homeKnown)) {
    const h = ctx.layout?.place?.(n.home); const d = h && (h.entrance || { x: h.x, z: h.z });
    if (d) return { ok: true, sub: `Home: ${h.name}`, x: h.x ?? d.x, z: h.z ?? d.z, door: d };
  }
  return { ok: false, sub: n.workPlace ? 'Not at work right now' : 'Whereabouts unknown' };
}

export function searchPeople(ctx, its, q) {
  const toks = norm(q).split(' ').filter(Boolean); if (!toks.length) return [];
  const out = [];
  for (const n of ctx.npcs?.list || []) {
    if (!n.metPlayer) continue;
    const hay = norm(`${n.name} ${n.first || ''} ${n.surname || ''}`);
    if (!toks.every((t) => hay.includes(t))) continue;
    const w = personWhere(ctx, n, its);
    out.push({ id: 'npc:' + n.id, kind: 'person', cat: 'person', name: n.name || n.first, initial: (n.first || n.name || '?')[0].toUpperCase(), ...w, x: w.x, z: w.z, door: w.door });
  }
  return out.sort((a, b) => b.ok - a.ok || (a.name < b.name ? -1 : 1));
}

// The input box. onInput(q) on every change, onEnter() on Enter.
export function searchBox({ onInput, onEnter }) {
  const wrap = document.createElement('div'); wrap.className = 'sp-mapsearch';
  const input = document.createElement('input'); input.type = 'text'; input.placeholder = 'Search places and people'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('aria-label', 'Search the map');
  const clr = document.createElement('button'); clr.className = 'clr'; clr.type = 'button'; clr.title = 'Clear'; clr.textContent = '×'; clr.hidden = true;
  wrap.append(input, clr);
  const set = (v) => { input.value = v; clr.hidden = !v; onInput(v); };
  input.addEventListener('input', () => { clr.hidden = !input.value; onInput(input.value); });
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); onEnter(); }
    else if (e.key === 'Escape') { e.preventDefault(); if (input.value) set(''); else input.blur(); }
  });
  clr.addEventListener('click', () => { set(''); input.focus(); });
  return { el: wrap, input, get value() { return input.value; }, clear: () => set('') };
}
