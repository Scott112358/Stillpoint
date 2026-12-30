import { villageText } from '../core/village-name.js';
// Content is data. The phone implements these four tools locally.
export const tools = [
  ['weather', 'Window Seat', 'Check the weather around Merrowby.', 0],
  ['basket', 'Basket Watch', 'Compare prices in local shops.', 7],
  ['shelves', 'Book Scout', 'Browse the library and check your loans.', 0],
  ['shops', 'Open Doors', 'Find businesses open now.', 7]
];
const prints = [
  ['Last Boat In', ['#2e2450', '#c55368', '#ffae76', '#ffebbb']],
  ['First Ferry', ['#173b56', '#2b8293', '#8acac1', '#ffcf80']],
  ['Rain over the Pier', ['#142841', '#305b7b', '#778daa', '#dedcec']],
  ['Salt and Sun', ['#14404f', '#158580', '#f4be79', '#fff5d5']]
];
function seed(id) {
  let n = 7;
  for (const c of String(id)) n = (Math.imul(31, n) + c.charCodeAt(0)) >>> 0;
  return n || 1;
}
export function makeRelease(E, f, n, prior) {
  const i = prior.length, s = seed(f.id);
  if (f.kind === 'developer') {
    const next = tools.find(t=>t[0]===f.project&&!prior.some(p=>p.app===t[0]));
    const [app,title,description,period] = next || [...tools.slice(s%tools.length),...tools.slice(0,s%tools.length)]
      .find(t=>!prior.some(p=>p.app===t[0]));
    return { kind: 'app', title, app, description:villageText(description), period };
  }
  if (f.kind === 'artist') {
    const [title,palette] = prints[(s + i) % prints.length];
    return { kind: 'art', title, description: 'A digital coastal print by ' + n.name + '.', art: { seed: seed(f.id + ':' + i), palette } };
  }
  // A previously published work can be licensed without printing another copy.
  const L = E.ctx.library;
  const book = L.byAuthor(n.id).find(b => !b.seed && !prior.some(p => p.title === b.title));
  if (book) return { kind: 'book', title: book.title, description: book.blurb || 'By ' + n.name, pages: [...L.get(book.id).pages] };
  const home = E.homeName(n.home);
  const recent = E.ctx.diary?.gazette?.()?.find(e => e.text && e.day);
  const essays = [
    ['The Way Back', 'biography', [
      'My name is ' + n.name + '. When people ask where I live, I tell them ' + home + '. A name does very well for letters. For anyone coming on foot I would give quite different directions.',
      'Start at the water. Turn your back on it and walk until you can no longer hear the waves. Wait there a minute. When the traffic dies down you will find you have further to go than you thought.',
      'That is the distance I measure when I think about home. How far can I get before the sea lets me go? Some nights, lying quite still, I reckon I have yet to leave the beach.'
    ]],
    ['The Other Side of the Paper', 'local', [
      recent ? 'A cutting I kept from day ' + recent.day + villageText(' in Merrowby. ') + recent.text : villageText('At Merrowby News there are papers on the counter. Turn one over. What becomes of a town when the date at the top changes?'),
      'I have a drawer of old cuttings. The things I meant to save are on one side. On the back, mostly in halves, are the things I had no idea I would miss.',
      'The price of a loaf. A house to let. Three lines about the weather that bring back the smell of a wet coat drying in the hall. I keep the drawer for the backs now.'
    ]],
    ['Small Change', 'fiction', [
      'The first coin I found on the pier had a little hole in it. So did the second. By dusk I had a pocketful and an old man was marching towards me, shouting.',
      '“Where’s the string?” he said. He was holding a wooden boat. It had a little winch with nothing on the end. I held out the coins.',
      'He picked out the smallest, tied it on with a thread from his cuff and dropped the boat into a rock pool. “There,” he said. “You’ve got to give them an anchor if you want them to stay.”'
    ]]
  ];
  const [title,category,pages] = essays.find(([t]) => !prior.some(p => p.title === t + ' · ' + n.name));
  return { kind: 'book', title: title + ' · ' + n.name, pages, category, description: pages[0].slice(0,110) + '…' };
}

export function writeIssue(E, f, reporter, day) {
  const stories = (E.ctx.diary?.gazette?.() || []).filter(e => e.text && e.day <= day).slice(0,4);
  const pages = stories.map(e => e.head + ' (day ' + e.day + ')\n\n' + e.text);
  const basket = ['bread','milk','apple'].map(id => {
    const offers = [...E.supply.shops.values()].filter(s => !E.trade.closed(s.id) && s.items.get(id)?.stock > 0)
      .map(s => ({ shop: s.def.title, price: s.items.get(id).price })).sort((a,b) => a.price - b.price);
    return offers.length && E.itemName(id) + ' · £' + offers[0].price.toFixed(2) + ' at ' + offers[0].shop;
  }).filter(Boolean);
  pages.push('Around town\n\nWeather at press time: ' + E.weather + '.' +
    (basket.length ? '\n\nLowest shelf prices when we went to press\n' + basket.join('\n') : ''));
  const adverts = (E.ctx.econ?.adverts?.('paper') || []).slice(0,2);
  const sponsored = E.ventures?.firms().filter(x=>x.adUntil>day).slice(0,3) || [];
  if (sponsored.length) pages.push('Village Exchange · sponsored listings\n\n'+sponsored.map(x=>x.name+' · £'+x.price.toFixed(2)).join('\n'));
  if (adverts.length) pages.push('Advertisements\n\n' + adverts.map(a => E.orgName(a.placeId) + ': ' + a.text).join('\n'));
  pages[0] = villageText('Merrowby Gazette · Day ') + day + '\nBy ' + reporter.name + ' for ' + f.name + '\n\n' + pages[0];
  return { kind: 'paper', title: villageText('Merrowby Gazette · Day ') + day, pages, day, period: 1, reporter: reporter.id,
    description: 'Daily home delivery with phone access. Single copies also available from participating shops.' };
}
