// Small word helpers and the wry little tails the offline diary writer uses. None of the tails claims a fact:
// they are the narrator's shrug, never news.
export const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const pickBy = (seed, arr) => arr[hash(String(seed)) % arr.length];

const W = ['no time', 'one minute', 'two minutes', 'three minutes', 'four minutes', 'five minutes', 'six minutes', 'seven minutes', 'eight minutes', 'nine minutes', 'ten minutes', 'eleven minutes', 'twelve minutes', 'thirteen minutes', 'fourteen minutes', 'a quarter of an hour', 'sixteen minutes', 'seventeen minutes', 'eighteen minutes', 'nineteen minutes', 'twenty minutes'];
export function minsWords(m) {
  m = Math.round(m);
  if (m <= 20) return W[Math.max(0, m)];
  if (m < 27) return 'twenty-odd minutes';
  if (m < 33) return 'half an hour';
  if (m < 55) return `${{ 35: 'thirty-five', 40: 'forty', 45: 'forty-five', 50: 'fifty' }[Math.round(m / 5) * 5] || 'forty'} minutes`;
  if (m < 80) return 'an hour';
  const h = m / 60; return h < 1.8 ? 'the best part of two hours' : `${Math.round(h)} hours`;
}
export function joinNames(a, max = 4) {
  a = [...new Set(a.filter(Boolean))];
  if (a.length <= 1) return a[0] || '';
  if (a.length > max) return `${a.slice(0, max - 1).join(', ')} and ${a.length - max + 1} others`;
  return `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const gbp = (v) => `£${Math.abs(v) >= 100 ? Math.round(v) : (+v).toFixed(2).replace(/\.00$/, '')}`;
export const clockStr = (h) => { const m = Math.round(((h % 24) + 24) % 24 * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export const WEATHER = {
  clear: { word: 'Clear', line: 'The sky behaved itself all day.', icon: 'sun' },
  rain: { word: 'Rain', line: 'Rain on the prom and on everyone’s plans.', icon: 'rain' },
  fog: { word: 'Sea fog', line: 'The fog came in off the water and the pier went missing for a while.', icon: 'fog' },
  storm: { word: 'Stormy', line: 'A blustery, slamming sort of day, with the wind off the sea.', icon: 'storm' },
};

// theme -> tails. Said after the facts of that paragraph, so they must stand alone as a shrug.
export const TAILS = {
  lead: ['Which, in Merrowby, counts as a scoop.', 'The town talked of little else, which is to say it talked of it twice.', 'Make of that what you will; the town has.', 'It will be in the tea queue by morning.'],
  people: ['The town runs on small arrangements like these.', 'Plans, like pasties, are best eaten while warm.', 'Merrowby does most of its business in small promises, usually over tea.'],
  shops: ['The high street keeps its own books, and its own opinions.', 'Trade, as ever, was a matter of weather and nerve.', 'Somewhere a till rang, which is the sound of a small town thinking.'],
  danger: ['There will be talk of it on Alma Terrace for weeks.', 'It will be told differently by Friday.', 'The town takes these things quietly, and then talks about nothing else.'],
  town: ['Committee minutes will, naturally, differ.', 'Democracy, Merrowby style: loud, local and mostly over by teatime.', 'The Town Hall clock, as usual, had no comment.'],
  stranger: ['Nobody can quite say what the stranger wants. Nobody has stopped watching.', 'The town noticed, and the town does not forget.', 'A passing stranger, if anyone is counting.'],
  health: ['The town sends its best wishes, as it does.', 'Get well soon, all round.', 'Merrowby takes its ailments seriously and its soup more so.'],
  weather: ['That is all the sky will admit to.', 'The gulls had no comment.', 'Tide tables, as always, were more reliable.'],
  close: ['That is all the news the town will admit to. Goodnight, Merrowby.', 'And so to bed, with the sea still talking to itself.', 'The streetlamps came on and the town let out its breath.', 'The day goes in the book, and the book goes under the clock.'],
  quiet: ['A day so quiet the gulls looked embarrassed.', 'Not a lot happened, and Merrowby did it beautifully.', 'The town spent the day being a town.'],
};
export const CONNECT = ['Meanwhile,', 'Later on,', 'Not to be outdone,', 'On top of that,'];
export const THEME_IN = { shops: ['On the high street,', 'Over the counters,', 'Trade-wise,'], danger: ['', 'Less happily,'], town: ['In civic matters,', 'At the Town Hall end of things,'], people: ['', 'Among the townsfolk,'], health: ['On the medical front,', ''], stranger: ['', 'And the stranger,'] };
export const WX_LINES = { clear: ['The sky behaved itself all day.', 'A clear day, and the gulls took full credit.'], rain: ['Rain on the prom and on everyone’s plans.', 'It rained, as it is entitled to.'], fog: ['The fog came in off the water and the pier went missing for a while.', 'Sea fog sat on the town like a cat on a warm radiator.'], storm: ['A blustery, slamming sort of day, with the wind off the sea.', 'The wind had opinions, and shared them with every bin lid in town.'] };
// no colons in the prose: a colon before a quotation or a clause becomes a comma (clock times like 11:20 have no space after)
export const scrub = (s) => String(s || '').replace(/: (?=[“"])/g, ', ').replace(/: (?=[a-z])/g, ', ').replace(/: (?=[A-Z])/g, '. ');
