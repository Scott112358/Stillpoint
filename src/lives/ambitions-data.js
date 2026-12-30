import { villageText } from '../core/village-name.js';
// AMBITIONS data: the catalogue of personal goals (who wants what, the real steps, what they say about it).
// Pure data + tiny helpers. ambitions.js runs it, ambitions-act.js does the special steps (money, dates, elections).
//
// An ambition: { title, ages, w(I) → weight (0 = not for them), steps:[{k, n, s?, hook?, wd?, joint?}], perWeek,
//   days (how long before they take stock), grind (how fast motivation wears), claims[5] (what they say, by how far
//   along they *think* they are), why[] (offline reasons, first person), quit[] (reasons to give up), keys[] (words
//   that mean the player is talking about it), habit (a lasting change on success) }.
// Step: n sessions of kind `s` (SESSIONS) then `hook` (ambitions-act.js) if any; `wd` limits sessions to weekdays
//   (0 Mon … 6 Sun); `joint` sessions are done with someone (a date, a friend) and need both of them free.

// A session: what it looks like in their day. win = hours it can sit in; len = hours; cost = paid on the day.
export const SESSIONS = {
  gym:     { kind: 'leisure', place: 'gym', act: 'training for the 10k', len: 1.1, win: [6.5, 21.5] },
  run:     { kind: 'leisure', place: 'promenade', act: 'out for a run', len: 0.8, win: [6.3, 20.5] },
  race:    { kind: 'leisure', place: 'promenade', act: 'running the Harbour 10k', len: 1.6, win: [9.3, 11.3] },
  bclass:  { kind: 'leisure', place: 'bakery', act: 'at a baking class', len: 1.2, win: [9, 15.2], cost: ['bakery', 8, 'baking class'] },
  bake:    { kind: 'home', act: 'amb', text: 'practising a Victoria sponge', len: 1.2, win: [19.2, 22.3], alt: [9.5, 17.2], use: { food: 1 } },
  books:   { kind: 'home', act: 'amb', text: 'doing the sums for the stall', len: 0.8, win: [19.3, 22.4] },
  pitch:   { kind: 'errand', place: 'market', act: 'amb', text: 'asking about a pitch at the market', len: 0.7, win: [8, 16], cost: ['market', 12, 'stall pitch'] },
  prep:    { kind: 'home', act: 'amb', text: 'making stock for the market stall', len: 1.5, win: [19, 22.4], alt: [9.5, 17], cost: ['outside', 9, 'stall stock'] },
  stall:   { kind: 'leisure', place: 'market', act: 'running a stall', len: 4.2, minLen: 2.2, win: [8.2, 16.5] },
  plan:    { kind: 'home', act: 'amb', text: 'going over the accounts', len: 1, win: [19.5, 22.6] },
  stayin:  { kind: 'home', act: 'amb', text: 'staying in to save money', len: 2.2, win: [18.6, 22.5] },
  bike:    { kind: 'leisure', place: 'promenade', act: 'cycling along the prom', len: 1, win: [8, 19.5] },
  social:  { kind: 'pub', place: 'pub', act: 'getting out more', len: 1.4, win: [18, 22], alt: [11.5, 16] },
  date:    { kind: 'pub', place: 'pub', act: 'date', len: 1.8, win: [18.3, 22.3], alt: [11.5, 15.5], altPlace: 'cafe' },
  meet:    { kind: 'eat', place: 'cafe', act: 'catching up', len: 1.2, win: [9, 16.2], alt: [18, 21.5], altPlace: 'pub' },
  practise:{ kind: 'home', act: 'amb', text: 'practising the guitar', len: 1, win: [18.8, 22], alt: [10, 17] },
  lesson:  { kind: 'leisure', place: 'church', act: 'having a guitar lesson', len: 1, win: [10, 18], cost: ['outside', 10, 'guitar lesson'] },
  busk:    { kind: 'leisure', place: 'promenade', act: 'busking', len: 1.5, win: [10.5, 19] },
  study:   { kind: 'home', act: 'amb', text: 'studying for a qualification', len: 1.2, win: [19.2, 22.3] },
  jobhunt: { kind: 'leisure', place: 'library', act: 'job hunting', len: 1.2, win: [9.3, 16.3] },
  write:   { kind: 'leisure', place: 'library', act: 'writing in a notebook', len: 1.5, win: [9.5, 16.3], altHome: 'writing a few pages' },
  swot:    { kind: 'home', act: 'amb', text: 'swotting up on general knowledge', len: 1, win: [19, 22.3] },
  quiz:    { kind: 'pub', place: 'pub', act: 'quiz', len: 2, win: [19.7, 21.9] },
  veg:     { kind: 'home', act: 'amb', text: 'out in the garden tending the marrows', len: 1, win: [9.5, 19.5] },
  show:    { kind: 'leisure', place: 'square', get act() { return villageText('at the Merrowby Show'); }, len: 2, win: [10, 15] },
  dogread: { kind: 'home', act: 'amb', text: 'reading up about rescue dogs', len: 0.8, win: [19, 22.4] },
  vetvisit:{ kind: 'errand', place: 'vet', act: 'amb', text: 'collecting a rescue dog from the vet', len: 0.8, win: [9, 17], cost: ['vet', 24, 'rescue dog'] },
  walk:    { kind: 'leisure', place: 'park', act: 'walking the new dog', len: 0.9, win: [7, 20] },
  askvol:  { kind: 'errand', place: 'hospiceshop', act: 'amb', text: 'asking about volunteering', len: 0.6, win: [10, 16.2] },
  manifesto:{ kind: 'home', act: 'amb', text: 'writing an election leaflet', len: 1.1, win: [19, 22.4], alt: [10, 17] },
  campaign:{ kind: 'leisure', place: 'square', act: 'campaigning', len: 1.5, win: [10, 19.5], altPlace: 'pub' },
  project: { kind: 'leisure', place: 'square', act: 'volunteering for the town project', len: 1.5, win: [9.5, 18] },
  paint:   { kind: 'leisure', place: 'promenade', act: 'painting the harbour', len: 1.8, win: [9.5, 18.5] },
  dry:     { filter: 'pub' }, // not a block: a pub evening turned down (ambitions.js)
};

const ADULT = [18, 85];
export const AMBITIONS = {
  fit: { title: 'get fit for the Harbour 10k', ages: [14, 68], perWeek: 3, days: 26, grind: 1.1, habit: 'gym',
    w: (I) => 0.5 + I.t.sporty * 1.1 + I.t.restless * 0.4 + (I.fitness < 0.55 ? 0.7 : 0) + (I.teen ? 0.4 : 0) - (I.hob.gym || I.hob.running ? 0.3 : 0) - (I.age > 55 ? 0.3 : 0),
    steps: [{ k: 'train', n: 7, s: 'gym|run' }, { k: 'race', n: 1, s: 'race', wd: [6], hook: 'race' }],
    claims: ["I'm thinking of getting fit, actually.", 'Getting there, slowly.', 'Feeling loads fitter already.', 'Basically race-ready, me.', 'Could run the 10k in my sleep.'],
    why: ["I got out of breath on the stairs last week and it frightened me.", "I want to cross a finish line once before I'm too old.", 'Everyone at work thinks I can\'t do it.', 'I need something that\'s just mine.'],
    quit: ['my knee went', 'I never had the time', 'it rained every time I tried', "I just couldn't be bothered in the end"],
    keys: ['fit', 'gym', 'run', '10k', 'race', 'training', 'exercise', 'jog'] },
  bake: { title: 'learn to bake properly', ages: [14, 85], perWeek: 2, days: 24, grind: 0.9, habit: 'baking',
    w: (I) => 0.4 + I.t.generous * 0.6 + I.t.kind * 0.4 + I.t.careful * 0.3 + (I.hob.baking ? -0.2 : 0.2) + (I.job === 'baker' || I.job === 'bakeshop' ? -0.4 : 0),
    steps: [{ k: 'class', n: 2, s: 'bclass' }, { k: 'practise', n: 4, s: 'bake' }, { k: 'share', n: 0, hook: 'shareCakes' }],
    claims: ["I'm going to learn to bake.", "I've had a go at a sponge. It was flat.", "My scones are coming on.", "Honestly, Mary Berry should be worried.", "I could open a bakery tomorrow."],
    why: ["Mum always baked on Sundays and I never learned.", 'I want to bring something homemade into work.', "Shop cakes taste of nothing."], quit: ['every cake sank', 'the oven is useless', 'too much washing up'],
    keys: ['bake', 'baking', 'cake', 'sponge', 'scone'] },
  stall: { title: 'start a market stall', ages: [18, 80], perWeek: 2, days: 34, grind: 1, habit: 'stall',
    w: (I) => (I.free || I.retired || I.jobless ? 0.6 : 0.15) + I.t.proud * 0.3 + I.t.restless * 0.3 + I.t.frugal * 0.2 + (I.hob.baking || I.hob.knitting || I.hob.gardening || I.hob.painting ? 0.6 : 0) - (I.job === 'trader' ? 9 : 0),
    steps: [{ k: 'save', n: 0, hook: 'saveStall' }, { k: 'pitch', n: 1, s: 'pitch' }, { k: 'prep', n: 2, s: 'prep' }, { k: 'trade', n: 3, s: 'stall', wd: 'market', hook: 'stallDone' }],
    claims: ["I might do a stall at the market.", "I've been looking into a pitch.", 'The stall is basically up and running.', "I'm practically selling out every week.", "Half the town comes to my stall now."],
    why: ['I make more than we can eat and it seems a shame to waste it.', 'I want a bit of money that\'s mine.', "I'd like to be my own boss, even for a day a week."],
    quit: ['the pitch fee was daylight robbery', 'nobody bought anything', 'I had no time to make stock'], keys: ['stall', 'market', 'sell', 'jam', 'pitch'] },
  shop: { title: 'do the shop up properly', ages: [25, 80], perWeek: 2, days: 30, grind: 0.8,
    w: (I) => I.owner ? 1.2 + I.t.proud * 0.5 + I.t.restless * 0.4 : 0,
    steps: [{ k: 'plan', n: 3, s: 'plan' }, { k: 'save', n: 0, hook: 'saveInvest' }, { k: 'invest', n: 0, hook: 'invest' }],
    claims: ["I've got plans for this place.", "I've been doing the sums.", "It's all in hand, the money's there.", "Wait till you see it. It'll be the best on the street.", "People will come from Liverpool for this."],
    why: ['The place looks tired and so do I.', "If I don't do something the supermarket will finish us.", 'I want to leave it better than I found it.'], quit: ['the bank said no', 'the books don\'t add up', 'trade is too slow to risk it'],
    keys: ['shop', 'business', 'refit', 'expand', 'invest'] },
  holiday: { title: 'save up for a proper holiday', ages: [20, 85], perWeek: 2, days: 30, grind: 0.9,
    w: (I) => (I.money > 0.2 ? 0.5 : 0.25) + (I.kids ? 0.5 : 0) + I.t.dreamy * 0.4 + I.t.romantic * 0.3 + (I.age > 66 ? 0.2 : 0),
    steps: [{ k: 'save', n: 3, s: 'stayin', hook: 'saveHoliday' }, { k: 'book', n: 0, hook: 'bookHoliday' }],
    claims: ["We should go away somewhere.", "I'm putting a bit aside.", "The holiday fund's looking healthy.", "We're as good as on the beach.", "I've practically got my suncream on."],
    why: ["We haven't been away since the kids were small.", 'I want to see somewhere that isn\'t Merrowby.', 'One week where nobody needs anything.'], quit: ['the boiler went', 'money\'s too tight', 'we spent it on the car'],
    keys: ['holiday', 'away', 'trip', 'saving', 'save up'] },
  bike: { title: 'save up for a new bike', ages: [14, 70], perWeek: 2, days: 24, grind: 0.9,
    w: (I) => 0.3 + I.t.sporty * 0.4 + I.t.frugal * 0.3 + (I.teen ? 0.9 : 0) + (I.car ? -0.2 : 0.3),
    steps: [{ k: 'save', n: 2, s: 'stayin', hook: 'saveBike' }, { k: 'buy', n: 0, hook: 'buyBike' }, { k: 'ride', n: 2, s: 'bike' }],
    claims: ["I want a bike.", "I'm saving for a bike.", "Nearly got enough for the bike.", "I've as good as bought it.", "I'm getting the top model, me."],
    why: ['The bus never comes when I need it.', 'I want to get up the coast road on my own.', 'Everyone else has one.'], quit: ['I spent the money', 'too dear', 'I got the bus after all'],
    keys: ['bike', 'bicycle', 'cycle', 'cycling'] },
  car: { title: 'save up for a car', ages: [19, 70], perWeek: 2, days: 40, grind: 1.2,
    w: (I) => I.car ? 0 : 0.35 + (I.kids ? 0.4 : 0) + (I.money > 0.4 ? 0.3 : -0.1),
    steps: [{ k: 'save', n: 4, s: 'stayin', hook: 'saveCar' }, { k: 'buy', n: 0, hook: 'buyCar' }],
    claims: ["I need a car, really.", "I'm saving up for one.", "I've got a car lined up.", "I'll be driving by next month, no question.", "I'm looking at something sporty, actually."],
    why: ['Getting the shopping home on the bus is killing me.', 'I could get a better job if I could drive to it.', "I'm sick of asking for lifts."], quit: ['cars cost a fortune', "the insurance alone, honestly", 'I\'d never afford the petrol'],
    keys: ['car', 'drive', 'driving', 'motor'] },
  love: { title: 'find someone special', ages: [19, 72], perWeek: 2, days: 34, grind: 1, habit: 'couple',
    w: (I) => I.single ? 0.5 + I.t.romantic * 1.2 + I.t.chatty * 0.3 + (I.extro - 0.5) * 0.6 - (I.age > 60 ? 0.2 : 0) : 0,
    steps: [{ k: 'confidence', n: 2, s: 'social' }, { k: 'ask', n: 0, hook: 'askOut' }, { k: 'dates', n: 3, s: 'date', joint: true, hook: 'couple' }],
    claims: ["I wouldn't mind meeting someone.", "I've been getting out more.", "There's someone, actually. Early days.", "Honestly? I think they're smitten.", "I'm practically picking out a hat for the wedding."],
    why: ["The flat's too quiet in the evenings.", "I'd like someone to tell about my day.", "Everyone's paired off except me."], quit: ['it\'s just not happening', "I'm better on my own", 'I made a fool of myself'],
    keys: ['date', 'love', 'someone', 'single', 'girlfriend', 'boyfriend', 'partner'] },
  friend: { title: 'make a proper friend', ages: [14, 89], perWeek: 2, days: 26, grind: 0.9,
    w: (I) => 0.3 + (I.friends < 2 ? 0.6 : 0) + I.t.shy * 0.3 + I.t.kind * 0.3 + (I.estranged ? 1.2 : 0) + (/make it up|estranged|fell out|reconcile/.test(I.want) ? 1.5 : 0),
    steps: [{ k: 'reach', n: 0, hook: 'pickFriend' }, { k: 'meet', n: 3, s: 'meet', joint: true, hook: 'friends' }],
    claims: ["I'd like a friend, if I'm honest.", "I've been in touch with someone.", "We've been getting on well.", "We're thick as thieves now.", "Best mates. Practically family."],
    why: ["I've no one to ring when things go wrong.", "We fell out over nothing and it's been too long.", 'Since I moved here I only talk to the till.'], quit: ['they never texted back', 'some people don\'t want friends', 'I said the wrong thing'],
    keys: ['friend', 'mate', 'make it up', 'fell out', 'lonely'] },
  instrument: { title: 'learn the guitar', ages: [12, 75], perWeek: 3, days: 30, grind: 1.2, habit: 'music',
    w: (I) => 0.3 + I.t.romantic * 0.5 + I.t.dreamy * 0.6 + (I.teen ? 0.6 : 0) + (I.hob.music ? -0.25 : 0.2),
    steps: [{ k: 'practise', n: 4, s: 'practise' }, { k: 'lesson', n: 2, s: 'lesson' }, { k: 'busk', n: 2, s: 'busk', hook: 'buskDone' }],
    claims: ["I'm going to learn the guitar.", 'I know three chords.', "I'm getting quite good, actually.", "I could do a gig at the Stopped Clock.", "Basically Hendrix, me."],
    why: ['Dad had a guitar and nobody ever played it.', "I want to play on the prom one summer.", 'It gets the noise out of my head.'], quit: ['my fingers hurt', 'the neighbours complained', 'I\'m tone deaf, apparently'],
    keys: ['guitar', 'music', 'play', 'chords', 'busk'] },
  promotion: { title: 'get a promotion', ages: [20, 64], perWeek: 2, days: 30, grind: 1,
    w: (I) => I.canPromote ? 0.5 + I.t.proud * 0.6 + I.t.restless * 0.3 + (I.money < 0.3 ? 0.4 : 0) : 0,
    steps: [{ k: 'study', n: 3, s: 'study' }, { k: 'ask', n: 0, hook: 'askPromotion' }],
    claims: ["I want to get on at work.", "I've been doing a course.", "It's between me and one other.", "The job's mine, they've as good as said.", "They'll be making me boss by Christmas."],
    why: ["I've done the same job for years and nobody notices.", 'We need the money.', 'I know I can do better than my manager.'], quit: ['they gave it to someone else', 'it\'s not worth the hassle', 'office politics'],
    keys: ['promotion', 'promoted', 'career', 'boss', 'course', 'work'] },
  newjob: { title: 'find a better job', ages: [17, 62], perWeek: 2, days: 28, grind: 1,
    w: (I) => (I.jobless ? 1.8 : I.student && I.age >= 18 ? 0.8 : ['barista', 'barstaff', 'shopassist', 'cleaner', 'smcashier'].includes(I.job) && I.happy < 0.55 ? 0.6 : 0),
    steps: [{ k: 'search', n: 3, s: 'jobhunt' }, { k: 'apply', n: 0, hook: 'applyJob' }],
    claims: ["I'm looking for something new.", "I've sent a few applications.", "I've had some interest.", "It's in the bag, they loved me.", "They're fighting over me, honestly."],
    why: ["I can't keep living on nothing.", 'I want a job where I\'m not invisible.', 'Something with prospects.'], quit: ['nobody gets back to you', "there's nothing in this town", 'I\'m too old for them'],
    keys: ['job', 'work', 'interview', 'application', 'cv'] },
  book: { title: 'write a book', ages: [16, 89], perWeek: 3, days: 40, grind: 1.5,
    w: (I) => 0.2 + I.t.bookish * 1.2 + I.t.dreamy * 0.5 + I.t.nostalgic * 0.3 + (I.age > 60 ? 0.3 : 0),
    steps: [{ k: 'write', n: 8, s: 'write' }, { k: 'finish', n: 0, hook: 'finishBook' }],
    claims: ["I've always meant to write a book.", "I've started. Chapter one, anyway.", "It's coming along nicely.", "It's basically finished, just tidying.", "Publishers will be queuing round the block."],
    why: ['Nobody has written down what this town used to be.', "I've had a story in my head since I was twelve.", 'Something to leave behind.'], quit: ['I couldn\'t get past chapter three', 'it was rubbish when I read it back', 'life got in the way'],
    keys: ['book', 'novel', 'writing', 'write', 'story', 'chapter'] },
  quiz: { title: 'win the Wednesday pub quiz', ages: ADULT, perWeek: 2, days: 30, grind: 0.8,
    w: (I) => 0.2 + (I.hob.quiz ? 1.2 : 0) + I.t.bookish * 0.5 + I.t.funny * 0.3 + I.t.proud * 0.3,
    steps: [{ k: 'swot', n: 2, s: 'swot' }, { k: 'compete', n: 3, s: 'quiz', wd: [2], hook: 'quizNight' }],
    claims: ["We'll win that quiz one day.", "I've been swotting up.", "We came close last week.", "We're the team to beat now.", "We could win it with our eyes shut."],
    why: ["The same smug team wins every single week.", 'I know more than people think I do.', 'Just once, I want my name on the board.'], quit: ['the music round kills us', 'the team fell apart', 'the questions are rigged'],
    keys: ['quiz', 'pub quiz', 'trivia', 'questions'] },
  veg: { get title() { return villageText('grow prize veg for the Merrowby Show'); }, ages: [25, 89], perWeek: 3, days: 26, grind: 0.8,
    w: (I) => I.garden ? 0.3 + (I.hob.gardening ? 1 : 0) + I.t.careful * 0.4 + I.t.proud * 0.3 + (I.age > 55 ? 0.4 : 0) + (/marrow|allotment|veg/.test(I.want) ? 2 : 0) : 0,
    steps: [{ k: 'grow', n: 6, s: 'veg' }, { k: 'show', n: 1, s: 'show', wd: [5], hook: 'vegShow' }],
    claims: ["I'm having a go at the veg show.", 'The seedlings are up.', "The marrows are coming on lovely.", "First prize is as good as mine.", "Biggest marrow this town has ever seen."],
    why: ["Ken next door has won three years running and he's insufferable.", 'My dad grew prize leeks.', 'It gets me out of the house.'], quit: ['the slugs had the lot', 'the gale flattened everything', 'my back won\'t take it'],
    keys: ['veg', 'marrow', 'garden', 'show', 'allotment', 'leeks'] },
  dog: { title: 'adopt a rescue dog', ages: [16, 82], perWeek: 2, days: 24, grind: 0.8, habit: 'dog',
    w: (I) => I.dogOwner ? 0 : 0.3 + I.t.kind * 0.6 + I.t.gentle * 0.4 + (I.alone ? 0.6 : 0) + (I.money < 0.15 ? -0.3 : 0),
    steps: [{ k: 'read', n: 2, s: 'dogread' }, { k: 'vet', n: 1, s: 'vetvisit', hook: 'adoptDog' }, { k: 'walks', n: 2, s: 'walk' }],
    claims: ["I'd love a dog.", "I've been reading up about rescues.", "I've got one picked out.", "Practically a dog owner already.", "I'm basically the dog whisperer now."],
    why: ['The house is too quiet since Mum died.', 'I need a reason to go out every morning.', 'There are so many dogs that need a home.'], quit: ['the landlord said no', "I couldn't afford the vet bills", 'I\'m out at work all day'],
    keys: ['dog', 'puppy', 'rescue', 'pet'] },
  volunteer: { title: 'volunteer at a charity shop', ages: [55, 82], perWeek: 2, days: 20, grind: 0.7,
    w: (I) => (I.retired || I.jobless) && !I.vol ? 0.5 + I.t.kind * 0.8 + I.t.generous * 0.5 + (I.alone ? 0.5 : 0) : 0,
    steps: [{ k: 'ask', n: 1, s: 'askvol' }, { k: 'start', n: 0, hook: 'volunteer' }],
    claims: ["I might help at one of the charity shops.", "I've asked about it.", "They're keen to have me.", "They'd be lost without me, honestly.", "I'm practically running the place."],
    why: ["I need somewhere to be on a Tuesday.", 'The hospice looked after my husband.', 'I want to be useful.'], quit: ['they didn\'t need anyone', 'my hip', 'the manager was a madam'],
    keys: ['volunteer', 'charity', 'hospice', 'lifeboat'] },
  mayor: { title: 'stand for mayor', ages: [28, 82], perWeek: 3, days: 30, grind: 0.7,
    w: (I) => I.election ? 0.15 + I.t.proud * 0.6 + I.t.blunt * 0.4 + I.t.stubborn * 0.3 + I.t.chatty * 0.3 + I.t.nosy * 0.2 + (I.owner ? 0.4 : 0) + (I.extro - 0.5) * 0.6 : 0,
    steps: [{ k: 'leaflet', n: 1, s: 'manifesto' }, { k: 'declare', n: 0, hook: 'declare' }, { k: 'campaign', n: 3, s: 'campaign', hook: 'campaignDone' }, { k: 'result', n: 0, hook: 'electionResult' }],
    claims: ["Somebody should sort this town out.", "I'm thinking of standing.", "I'm getting a lot of support.", "Between you and me, I've already won.", "They'll be naming streets after me."],
    why: ["Nobody at the town hall listens to people like us.", 'I could do a better job than that lot asleep.', "Somebody has to stand up for the high street."], quit: ['politics is a mug\'s game', 'I didn\'t get the nominations', 'the stress was too much'],
    keys: ['mayor', 'election', 'vote', 'council', 'campaign', 'stand'] },
  project: { title: 'help with the town project', ages: [14, 85], perWeek: 2, days: 20, grind: 0.7,
    w: (I) => I.project ? 0.4 + I.t.kind * 0.4 + I.t.generous * 0.3 + I.t.cheerful * 0.3 : 0,
    steps: [{ k: 'help', n: 4, s: 'project', hook: 'projectDone' }],
    claims: ["I might lend a hand with the project.", 'I\'ve done a shift or two.', "I'm one of the regulars now.", "Honestly, it wouldn't happen without me.", "I'm practically in charge of it."],
    why: ['It\'s our town, isn\'t it?', 'I want my grandkids to have something to be proud of.', 'Better than sitting at home.'], quit: ['too many cooks', 'nobody organised anything', 'they didn\'t want my ideas'],
    keys: ['project', 'help', 'volunteer', 'town'] },
  dry: { title: 'cut down on the drinking', ages: [22, 78], perWeek: 4, days: 21, grind: 1.3,
    w: (I) => I.pubby > 0.5 ? 0.4 + (I.pubby - 0.5) * 1.5 + (I.money < 0.25 ? 0.4 : 0) + (I.health < 0.8 ? 0.4 : 0) : 0,
    steps: [{ k: 'dry', n: 6, s: 'dry' }],
    claims: ["I'm cutting down. Probably.", "Had a couple of nights off.", "I've basically stopped.", "Haven't touched a drop in ages.", "Teetotal now, me. Totally."],
    why: ["I can't remember the last night I didn't have one.", 'My doctor had a word.', "It's costing a fortune."], quit: ["it's the only time I see anyone", 'a bad week', "everyone drinks round here"],
    keys: ['drink', 'drinking', 'pub', 'beer', 'cut down', 'sober'] },
  paint: { title: 'paint something good enough to hang', ages: [14, 89], perWeek: 2, days: 28, grind: 1,
    w: (I) => 0.15 + I.t.dreamy * 0.7 + I.t.romantic * 0.4 + (I.hob.painting ? 1 : 0),
    steps: [{ k: 'paint', n: 4, s: 'paint' }, { k: 'hang', n: 0, hook: 'hangPainting' }],
    claims: ["I've been meaning to paint again.", 'I\'ve done a few sketches.', "This one's actually good.", "It's gallery standard, to be fair.", "Lowry would've been jealous."],
    why: ['I used to paint before the kids.', 'The light on the harbour at six o\'clock deserves it.', 'I want something on a wall that I made.'], quit: ['it never looks like it does in my head', 'too windy on the prom', 'no time'],
    keys: ['paint', 'painting', 'picture', 'art', 'sketch'] },
};
export const IDS = Object.keys(AMBITIONS);

// How much someone talks up their progress (+) or plays it down (−), from traits and personality.
export function boastOf(n, L, r) {
  const t = (k) => (n.traits?.includes(k) ? 1 : 0);
  return Math.max(-0.4, Math.min(0.6, t('proud') * 0.35 + t('funny') * 0.2 + t('restless') * 0.15 + t('chatty') * 0.12 + t('stubborn') * 0.1 + ((L?.extro ?? 0.5) - 0.5) * 0.3
    - t('careful') * 0.25 - t('shy') * 0.2 - t('anxious') * 0.18 - t('gentle') * 0.05 + (L?.temperament === 'self-centred' ? 0.15 : 0) + (r() - 0.5) * 0.2));
}
// Starting motivation.
export function willOf(n, L, r) {
  const t = (k) => (n.traits?.includes(k) ? 1 : 0);
  return Math.max(0.3, Math.min(0.95, 0.55 + t('stubborn') * 0.15 + t('proud') * 0.08 + t('careful') * 0.06 - t('dreamy') * 0.1 - t('restless') * 0.08 + (L?.temperament === 'cheerful' ? 0.06 : L?.temperament === 'anxious' ? -0.06 : 0) + (r() - 0.5) * 0.3));
}
// Goods a stall sells, from their hobbies: [item id, label, £ each, £ cost each]
export function stallGoods(n) {
  const h = n.life?.hobbies || [];
  if (h.includes('baking')) return ['stall:cakes', 'homemade cakes', 2.5, 0.8];
  if (h.includes('knitting')) return ['stall:knits', 'hand-knitted hats', 6, 2];
  if (h.includes('gardening')) return ['stall:veg', 'home-grown veg', 1.5, 0.3];
  if (h.includes('painting')) return ['stall:prints', 'harbour prints', 5, 1.2];
  return ['stall:jam', 'jars of jam', 3, 0.9];
}
export const BOOK_TITLES = ['The Tide Clock', 'Salt in the Mortar', 'Last Bus from Merrowby', 'The Herring Girls', 'A Pier in Winter', 'What the Gulls Saw', 'Brass and Bladderwrack', 'The Quiet Season'];
// grievance -> [TOWN policy 'key:value' (src/town/policy.js POLICIES), words]; ped has no TOWN policy (dropped when TOWN is there)
export const POLICY_WORDS = {
  rates: ['rates:cut', 'lower business rates for the high street'], market: ['market:sunday', 'a Sunday market'], bus: ['bus:more', 'a second bus on the 7'],
  late: ['sunday:open', 'Sunday trading on the high street'], library: ['library:extended', 'the library open till seven'], ped: [null, 'a pedestrianised High Street'],
  festival: ['festival:big', 'a bigger festival budget'], charity: ['charity:relief', 'help for the charity shops'],
};
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
