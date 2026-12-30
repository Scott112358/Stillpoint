// Offline lines for shop moments (no AI needed). {item} and {shop} and {alt} are filled in.
export const LINES = {
  switch: [
    'No {item}? I\'ll try {alt}, then.', 'Sold out of {item} already. Right, {alt} it is.', 'Typical. Off to {alt}.',
    'No {item} left? {alt} might have some.', 'Empty shelf. {alt}, here I come.',
  ],
  without: [
    'Sold out of {item}. We\'ll manage.', 'No {item}. Never mind, there\'s always tomorrow.', 'Out of {item}? At this hour?',
    'Honestly. You\'d think they\'d order more {item}.', 'No {item} left in the whole shop.',
  ],
  grumbleWithout: [
    'Sold out of {item} AGAIN. Unbelievable.', 'I\'m not traipsing all over town for {item}.', 'They\'ve run out of {item}. Of course they have.',
  ],
  pricey: [
    'How much for {item} now?', '£{price} for {item}! It was never that last week.', 'Daylight robbery, that {item}.',
    'Prices in here, honestly.',
  ],
  substitute: ['No {want}? Go on then, {item}.', 'They\'re out of {want}, so {item} it is.'],
  broke: ['Not this week. Money\'s tight.', 'I\'ll leave it. Payday\'s not till Friday.', 'Can\'t stretch to it today.'],
  fuel: ['Pump\'s dry. Brilliant.', 'No fuel at the marina? Since when?'],
};
export function line(rng, kind, vars) {
  const bank = LINES[kind]; if (!bank) return '';
  let s = bank[Math.floor(rng() * bank.length)];
  for (const [k, v] of Object.entries(vars || {})) s = s.split(`{${k}}`).join(v);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
