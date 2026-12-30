// Town project templates, part 2 (see templates.js for the shape), plus the generic twists every project can roll
// and the lines shared by all of them.
export const TEMPLATES_B = [
  {
    id: 'garden', title: 'Mill Pond Community Garden', cause: 'the community garden', glyph: 'flower', col: '#2f6d4f', kind: 'people',
    venues: [['park', 5]], len: [5, 7], at: [10, 4], weekend: true, target: { money: [150, 300], people: [12, 20] },
    to: { id: 'market', reason: 'plants and compost from the market' }, organiserTraits: ['dreamy', 'gentle', 'kind'], organiserJobs: ['retired', 'trader'],
    promise: ['packets of seeds', 50, 80], twists: ['bulbs', 'rain', 'quiet', 'benefactor'],
    lines: {
      float: ['That scruffy patch by the pond in Mill Pond Park. What if we made it a community garden? Dig day {when}.', 'Community garden! Bring a spade {when}. Need {target} for compost and plants.'],
      support: ['I\'ve got cuttings coming out of my ears', 'Love this. Raised beds?', 'I\'ll bring tea and a fork. The garden kind.'],
      grumble: ['The ducks will eat it all', 'Who\'s watering it in August though'],
      day: ['Digging at the park now! Come get muddy', 'First bed\'s in. Spuds and sweet peas'],
      good: ['Garden\'s in! {n} of us, {raised} on plants. Come and see it', 'Look at that patch now. Thank you diggers.'],
      bad: ['Only {n} of us came. Got one bed in. It\'s a start', 'Small turnout, small garden. Still, it\'s ours.'],
      twist: { bulbs: 'Someone\'s nicked all the bulbs we planted last night. Who DOES that.' },
    },
  },
  {
    id: 'regatta', title: 'Harbour Regatta & Sandcastle Contest', cause: 'the harbour', glyph: 'boat', col: '#2a7f86', kind: 'people',
    venues: [['marina', 3], ['promenade', 2]], len: [6, 8], at: [11, 4], weekend: true, target: { money: [250, 450], people: [22, 34] },
    to: { id: 'outside', reason: 'to the harbour trust' }, organiserJobs: ['fisher', 'marina'], organiserTraits: ['sporty', 'proud'],
    promise: ['boats entered', 12, 20], twists: ['wind', 'rain', 'benefactor', 'cheat'],
    lines: {
      float: ['Regatta\'s on! Dinghy races and a sandcastle contest at {venue} {when}. Entry a quid, all to the harbour trust.', 'Shall we do the regatta? {when}, {venue}. I\'ve got a trophy that\'s been on my shelf since last time.'],
      support: ['Our Jake\'s been practising his moat', 'I\'ll crew if someone lends me a boat', 'Sandcastle contest! Is there an adults category'],
      grumble: ['{last}', 'Same three boats win every year'],
      day: ['Boats out! Come to {venue}', 'Sandcastles judged at 2. There\'s a turret situation developing'],
      good: ['Regatta done! {n} came, {raised} for the harbour trust. Trophy\'s gone to a seven-year-old', 'Brilliant day on the water. Thank you!'],
      bad: ['Wind blew most of it off. {raised} anyway', 'Quiet regatta. Only {n} of us. Next year.'],
      twist: { wind: 'Gusting force 6. Dinghies are cancelled, sandcastles only.', cheat: 'Somebody has used a BUCKET MOULD in the freestyle category. There will be an inquiry.' },
    },
  },
  {
    id: 'quiz', title: 'Hospice Pub Quiz', cause: "St Brigid's Hospice", glyph: 'quiz', col: '#7a2430', kind: 'money',
    venues: [['pub', 5]], len: [5, 6], at: [19.5, 2.5], target: { money: [250, 450], people: [16, 26] },
    to: { id: 'hospiceshop', reason: "to St Brigid's Hospice" }, organiserJobs: ['landlord', 'barstaff', 'teacher'], organiserTraits: ['funny', 'chatty'],
    promise: ['quiz rounds written', 6, 8], twists: ['answers', 'benefactor', 'quiet', 'tie'],
    lines: {
      float: ['Quiz night at The Stopped Clock {when}, £2 a head, all to the hospice. Teams of four. Who\'s in?', 'Charity quiz for St Brigid\'s. {venue}, {when}. Bring your cleverest mate.'],
      support: ['Team name: Quiz Team Aguilera. Again.', 'We\'re in. We came last last time but we\'re in', 'Can there be a music round. Please.'],
      grumble: ['The landlord always asks about 1970s football', '{last}'],
      day: ['Quiz tonight! Doors at half seven', 'Round three is the picture round and it is EVIL'],
      good: ['{raised} for St Brigid\'s! Thank you quizzers. Winners: a team called "Les Quizerables"', 'What a night. {raised}.'],
      bad: ['Small crowd but {raised} for the hospice', 'Only {n} teams. Still, {raised}.'],
      twist: { answers: 'Somebody has been passing the answers round on their phone. Phones in the bucket.', tie: 'It\'s a TIE. Tiebreak: how many steps on the pier.' },
    },
  },
  {
    id: 'foodbank', title: 'Tidemark Food Bank Drive', cause: 'the food bank', glyph: 'tin', col: '#c98a2b', kind: 'money',
    venues: [['supermarket', 5]], len: [5, 7], at: [10, 7], target: { money: [300, 550], people: [18, 30] },
    to: { id: 'supermarket', reason: 'food for the food bank' }, food: true, organiserTraits: ['kind', 'generous'], organiserJobs: ['smmanager', 'vicar', 'carer'],
    promise: ['tins collected', 80, 150], twists: ['match', 'quiet', 'benefactor', 'need'],
    lines: {
      float: ['Food bank shelves are bare. Collection at Tidemark {when}, plus money for fresh stuff. Target {target}.', 'A few families are really struggling this month. Food drive at Tidemark {when}?'],
      support: ['I\'ll drop a bag in', 'Can we do nappies too', 'Count me in. Nobody should go hungry in a town this size'],
      grumble: ['Should be the council doing this', 'Fine but where\'s it all going'],
      day: ['Trolley at the door of Tidemark, fill it up!', 'We\'re on the door at Tidemark till five'],
      good: ['{raised} and a mountain of tins. Food\'s gone out to the families who needed it', 'Thank you. Genuinely. {raised}.'],
      bad: ['{raised}. It\'ll help a couple of families', 'Not loads. {raised}. We\'ll keep the box going.'],
      twist: { match: 'Tidemark say they\'ll match the first £100! Get giving.', need: 'Three more families got in touch today. We need more than we thought.' },
    },
  },
  {
    id: 'repair', title: 'Repair Café', cause: 'fixing things instead of binning them', glyph: 'wrench', col: '#3f7f8c', kind: 'people',
    venues: [['townhall', 4], ['church', 2]], len: [5, 6], at: [10, 4], weekend: true, target: { money: [60, 150], people: [14, 22] },
    to: { id: 'outside', reason: 'spare parts' }, organiserJobs: ['builder', 'retired', 'clerk'], organiserTraits: ['careful', 'frugal'],
    promise: ['fixers signed up', 8, 12], twists: ['toaster', 'quiet', 'rain', 'benefactor'],
    lines: {
      float: ['Repair café at {venue} {when}! Bring your broken toasters, wobbly chairs and holey jumpers. Fixers wanted.', 'Who can fix things? Repair café {when} at {venue}. Tea and cake for the fixers.'],
      support: ['I can darn. Very well actually', 'My lamp\'s been broken since 2019, coming', 'I\'ll bring my soldering iron'],
      grumble: ['Nothing\'s made to be fixed any more', '{last}'],
      day: ['Repair café open at {venue}! Queue for the electrics is out the door', 'Fixed a kettle, a pram and somebody\'s glasses'],
      good: ['{got} things fixed today, {n} people came. Fewer things in the bin', 'Repair café was ace. Thank you fixers!'],
      bad: ['Quiet one. {got} things fixed', 'Only {n} came but the lamps are lit.'],
      twist: { toaster: 'A toaster has caught fire. Small fire. Out now. Everyone fine. Moving on.' },
    },
  },
  {
    id: 'dogshow', title: 'Mill Pond Dog Show', cause: 'the animal rescue', glyph: 'paw', col: '#c2593b', kind: 'money',
    venues: [['park', 5]], len: [5, 7], at: [11, 3.5], weekend: true, dogs: true, target: { money: [200, 400], people: [18, 30] },
    to: { id: 'vet', reason: 'to the rescue kennels at Harbour Vets' }, organiserJobs: ['vet', 'vetnurse'], organiserTraits: ['cheerful', 'kind'],
    promise: ['rosettes', 20, 30], twists: ['escape', 'rain', 'benefactor', 'judge'],
    lines: {
      float: ['Dog show in Mill Pond Park {when}! Waggiest tail, dog most like its owner, best rescue. £1 an entry, all to the rescue kennels.', 'Fun dog show? {when}, the park. Every dog\'s a winner. Some are more winners than others.'],
      support: ['Biscuit is ready. Biscuit was born ready', 'Is there a category for dogs who eat everything', 'We\'re entering "most like its owner". Don\'t.'],
      grumble: ['The park will be covered in you know what', '{last}'],
      day: ['Dog show on now! The waggiest tail class is chaos', 'Best in show is being judged. Tension.'],
      good: ['{raised} for the rescue kennels! Best in show: a very old lurcher called Pam', 'What a day. {n} dogs. {raised}.'],
      bad: ['Rained off half way. {raised}', 'Small show, big hearts. {raised}.'],
      twist: { escape: 'A spaniel has escaped and is in the pond. Repeat, a spaniel is in the pond.', judge: 'The judge has been accused of favouring terriers. She denies everything.' },
    },
  },
];

// Generic twists (any template): what they do is in projects.js
export const GENERIC_TWISTS = ['rain', 'benefactor', 'quiet', 'row', 'sick'];
export const SHARED = {
  roleCall: ['Right, who\'s doing what? I need a treasurer, someone on posters and someone to do teas', 'Volunteers please! Shout if you can help with the {title}'],
  treasurer: ['I\'ll do the money. Someone has to keep count', 'Treasurer here if you want me. I like a spreadsheet'],
  promise: ['Leave the {item} to me, I can get {n} easy', 'I\'ll sort {item}! I know loads of people, {n} at least'],
  quietJoin: ['I can help', 'Happy to help if needed'],
  posters: ['I\'ll do posters, I\'ve got the laminator', 'Posters going up today, noticeboards and shop windows'],
  meeting: ['Planning meeting {when} at {venue}. Come if you can', 'Quick meeting {when}, {venue}. Biscuits provided.'],
  meetingDone: ['Good meeting. {n} of us. Plan\'s sorted', 'Thanks to the {n} who came to the meeting. Onwards.'],
  fund: ['{raised} so far towards {target}! Keep it coming', 'We\'re at {raised}. {target} is in sight', 'Update: {raised} raised. Still a way to go to {target}'],
  quietNudge: ['Has anyone heard from {q}? Haven\'t had a peep since they volunteered', '{q}, are you still doing your bit? x'],
  promiseShort: ['Bit of a shortfall on the {item}. Got {got}, not quite the {n} I said. Sorry!', 'Right so the {item}. Promised {n}, got {got}. Life got in the way.'],
  promiseRoast: ['{got}?? You said {n}!', 'Classic {p}. Promise the moon, bring a pebble'],
  benefactor: ['Somebody\'s just put {amount} through my letterbox in an envelope. No name. Whoever you are, thank you', 'An anonymous donor has given {amount}! Wow.'],
  rainDay: ['It\'s chucking it down. Going ahead anyway, bring a brolly', 'Rain. Of course it\'s rain.'],
  rainMoved: ['Rain\'s too heavy, we\'re moving {title} to {venue}. Same time', 'Change of plan, it\'s indoors at {venue} because of the weather'],
  sick: ['{o} is poorly so {t} is taking over. Get well soon {o}!', 'Bad news, {o}\'s ill. {t} has stepped up'],
  row: ['With respect {g}, if you\'ve nothing nice to say, say nothing', '{g} you\'ve moaned about every single thing in this chat'],
  rowBack: ['I\'m only saying what everyone\'s thinking', 'Fine. I\'ll keep my thoughts to myself then'],
  thanks: ['Huge thanks to {helpers}. Couldn\'t have done it without you', 'Shout out to {helpers}. Legends.'],
  playerThanks: ['And thanks to the newcomer for {did}! Proper Merrowby now', 'Special mention for our newest member, who {did}. Ta!'],
  playerUndermine: ['Somebody\'s been taking our posters down. Not on.', 'Half our posters have vanished. If I find out who...'],
};
// how a past run is recalled in conversation
export function recallRun(tpl, run) {
  if (!run) return null;
  const t = tpl.title.replace(/^(St Brendan's |Mill Pond |Harbour |Tidemark |Promenade |Hospice |Merrowby )/, '').toLowerCase();
  if (run.rained) return `Last time the ${t} got rained off, mind.`;
  if (run.result === 'flop') return `Last ${t} was a damp squib, let's not repeat that.`;
  if (run.result === 'triumph') return `Last ${t} raised ${run.raisedTxt}. Hard act to follow!`;
  if (run.twist === 'promiser' && run.promiserName) return `Hope ${run.promiserName} isn't doing the ${run.item} again.`;
  return `Last ${t} went alright. Let's beat ${run.raisedTxt}.`;
}
