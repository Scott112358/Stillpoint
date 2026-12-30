// Words for owner decisions (offline): what the owner says (first person, for memories and bubbles), the wire
// headline (third person, for The Ledger), and advert slogans. {item} {Item} {shop} {first} {n} {pence} {cut} {cost} {chan}
const T = {
  say: {
    stock_up: ['We keep selling out of {item}, so I\'ve upped the order.', 'We keep running out of {item}. Ordering more.', 'More {item} from tomorrow. Can\'t keep it on the shelf.'],
    cut_back: ['Binning too much {item}. Ordering less.', 'Not shifting the {item}. Cutting back before it costs me more.', 'Half the {item} went in the bin again. Fewer from tomorrow.'],
    price_up: ['Can\'t keep {item} on the shelf, so it\'s up {pence}p. Nobody\'s blinked yet.', 'Put {item} up {pence}p. Costs are costs.', 'I was undercharging for {item}. Up {pence}p.'],
    price_down: ['The {item} just sat there. Knocked {pence}p off.', 'Dropped {item} by {pence}p. Better sold cheap than binned.', 'Knocked {pence}p off the {item}. Let\'s see if that tempts them.'],
    offer: ['{cut}% off {item} for a few days. Let\'s see if that shifts it.', 'Chalked up an offer: {item}, {cut}% off.', 'Running a little deal on {item}. Got to get people through the door.'],
    advertise: ['Put {chan} up for {focus}. Cost me £{cost}, mind.', 'Paid £{cost} for {chan}. Trade\'s been slow.', 'Got {chan} sorted for {focus}. Fingers crossed.'],
    new_line: ['Trying {item} this week. People kept asking.', 'We\'re doing {item} now. Bit of a gamble.', 'New on the counter: {item}. We\'ll see.'],
    hold: ['Steady week. Not changing a thing.', 'Numbers look alright. Leaving it be.', 'No point fiddling with what works.'],
    donations: ['The rails are looking bare. I\'ve put a sign up asking for donations.', 'We need donations. Anything clean and wearable, honestly.', 'Put an appeal up for donations. Fingers crossed for a few bags this week.'],
    player: ['Someone\'s been buying {item} by the armful. I\'ve ordered extra.', 'That stranger in the red coat cleared me out of {item}. Ordered more.', 'Funny, one customer\'s had {n} {item} off me lately. I\'ve upped the order.'],
  },
  wire: {
    stock_up: ['{shop}: {first} orders more {item} after {sellouts} this week', '{shop} steps up its {item} order'],
    cut_back: ['{shop} cuts its {item} order after a week of waste', '{shop}: {first} orders less {item}'],
    price_up: ['{Item} up {pence}p at {shop} as demand holds', '{shop} puts {item} up {pence}p'],
    price_down: ['{shop} cuts {item} by {pence}p to shift stock', '{Item} {pence}p cheaper at {shop}'],
    offer: ['{shop} is running an offer: {cut}% off {item}', 'Offer at {shop}: {item} {cut}% off this week'],
    advertise: ['{shop} takes out {chan}', '{shop} advertises {focus}: {chan}'],
    new_line: ['{shop} starts selling {item}', 'New at {shop}: {item}'],
    hold: ['{shop}: {first} reviews the week and changes nothing'],
    donations: ['{shop} appeals for donations as its rails run low', '{shop}: "donations gratefully received"'],
    player: ['{shop} orders more {item} after one customer bought {n}', '{shop}: {first} stocks up on {item} "for the stranger"'],
  },
  slogan: {
    item: ['Fresh {item}, every day', '{Item}: you know you want one', '{Item}: worth the walk', '{Item}, just how you like it', 'Treat yourself: {item}'],
    shop: ['{shop}: come on in', 'Something for everyone at {shop}', '{shop}: open, warm, waiting', 'Pop in to {shop} today'],
    offer: ['{cut}% off {item} this week', '{Item}: {cut}% off, while it lasts', 'Offer! {item} {cut}% off'],
    donations: ['Donations wanted: bags of clothes gratefully received', 'Clear out your wardrobe for a good cause', 'Donations welcome at the counter'],
    new_line: ['New: {item}!', 'Now selling {item}', 'Try our new {item}'],
  },
};
export function fill(s, v) { for (const [k, x] of Object.entries(v)) s = s.split(`{${k}}`).join(String(x)); return s.charAt(0).toUpperCase() + s.slice(1); }
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
export function ownerSay(rng, action, v) { return fill(pick(rng, T.say[action] || T.say.hold), v); }
export function ownerWire(rng, action, v) { return fill(pick(rng, T.wire[action] || T.wire.hold), v); }
export function slogan(rng, kind, v) { return fill(pick(rng, T.slogan[kind] || T.slogan.shop), v); }
