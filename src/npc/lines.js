// Offline line banks: what Merrowby says when nobody's paying for a brain.
// Keyed by time of day, weather, place, trait, mood and relationship.
import { voice } from './persona.js';
import { fixCoat, hasCoat, redCoat, outfit } from '../core/describe.js';
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

const pick = (r, a) => a[Math.floor(r() * a.length)];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

export function partOfDay(h) { return h < 5 ? 'night' : h < 12 ? 'morning' : h < 17.5 ? 'afternoon' : h < 22 ? 'evening' : 'night'; }

const GREET = {
  morning: ['Morning!', 'Morning, {o}.', 'Alright, {o}?', 'Hiya!', 'Mornin\'.', 'You\'re up early.', 'Morning — cold one!'],
  afternoon: ['Afternoon!', 'Alright?', 'Hiya, {o}!', 'How do.', 'Y\'alright?', 'Hello, stranger!'],
  evening: ['Evening!', 'Evening, {o}.', 'Alright?', 'Night out, is it?', 'Ey up, {o}.'],
  night: ['Night, {o}.', 'Late one?', 'Alright…', 'Don\'t get lost now.'],
};
const GREET_WELSH = ['Bore da!', 'Shwmae, {o}!', 'Alright, bach?', 'Hiya, cariad.', 'Noswaith dda.'];
const GREET_KID = ['Hiya!', 'Hi!', 'Guess what!', 'Hello!'];
const GREET_TEEN = ['Alright.', 'Y\'alright?', '\'Sup.', 'Hey.'];

export function passGreeting(r, a, b, h) {
  if (a.age < 13) return pick(r, GREET_KID);
  if (a.age < 20) return pick(r, GREET_TEEN);
  if (a.persona.style === 'welsh' && r() < 0.4) return fill(pick(r, GREET_WELSH), { o: b.first });
  return fill(pick(r, GREET[partOfDay(h)]), { o: b.first });
}

// ── topics for two-person chats: each is [opener, ...replies]; {o}=other first name
const TOPICS = {
  weather_clear: [['Lovely out, isn\'t it?', 'Won\'t last.', 'Make the most of it, I say.', 'Sea\'s like glass this morning.'], ['Look at that sky.', 'Proper postcard, that.', 'Bet the pier\'s rammed later.']],
  weather_rain: [['Is it ever going to stop?', 'Nope.', 'Ducks are loving it.', 'Wet enough for you?'], ['I\'m soaked through.', 'Should\'ve brought a brolly, shouldn\'t you.', 'It\'s that fine rain. Wets you right through.']],
  weather_fog: [['Can\'t see the end of the pier.', 'Can\'t see the end of my nose.', 'Sea fret. Comes in like a ghost.'], ['Spooky out, this.', 'Foghorn kept me up half the night.']],
  morning: [['Did you sleep?', 'Not a wink. Bins at six.', 'Like a log, for once.'], ['Late again, I am.', 'You\'re always late. It\'s your thing.', 'Run! I\'ll tell them you\'re coming.']],
  work: [['How\'s work treating you?', 'Don\'t ask.', 'Same old. They want it done yesterday.', 'Busy. Good busy, mostly.'], ['Is your boss still on at you?', 'Worse. He\'s discovered spreadsheets.', 'She\'s on holiday. Bliss.']],
  pub: [['Another?', 'Go on then. Just the one.', 'I really shouldn\'t… alright, yes.'], ['Quiz on Thursday?', 'If Dave\'s not doing the music round again.', 'We\'re never winning, you know that.'], ['Who\'s round is it?', 'Yours. It\'s always yours.', 'I got the last three!']],
  cafe: [['Usual?', 'Usual. Extra shot. Don\'t judge me.', 'Surprise me. Actually don\'t.'], ['These scones are the best in town.', 'Only scones in town.', 'Don\'t tell Rise Bakery you said that.']],
  park: [['Ducks look fat this year.', 'Everyone feeds them bread. Bad for them, that.', 'They\'re ganging up on the swans.'], ['Gorgeous out here.', 'Best bit of the town, this.']],
  sea: [['Tide\'s in early.', 'Spring tide. Watch the steps.', 'Smell that air.'], ['Saw a seal off the pier yesterday.', 'Get away!', 'You saw a bin bag, love.']],
  town: [['Another shop shut on Mercer Street.', 'It\'s all going, isn\'t it.', 'Be a vape shop by Friday.'], ['Have you seen the state of the town hall clock?', 'Running slow again.', 'It\'s always been odd, that clock.']],
  family: [['How\'s your mam?', 'Same. Asks after you.', 'Better, thanks. She\'s back at bingo.'], ['Kids alright?', 'Eating me out of house and home.', 'One\'s off to uni, can you believe it?']],
  money: [['Have you seen the price of butter?', 'Daylight robbery.', 'I\'ve gone back to marge. Don\'t tell anyone.'], ['Gas bill came.', 'Don\'t. I opened mine sitting down.']],
  joke: [['What do you call a gull with no wings?', 'Go on.', 'Grounded. Like my son.'], ['I\'ve taken up meditation.', 'Is that why you\'re so quiet?', 'Beats sitting around doing nothing.']],
  kids: [['Race you to the bench!', 'No fair, you started first!', 'I\'m faster than a car!'], ['Do you think fish sleep?', 'With their eyes open. Creepy.', 'My nan says they dream.']],
  teens: [['This town is literally so dead.', 'Literally.', 'Pier\'s alright though.'], ['Did you see what she posted?', 'Proper cringe.', 'I left her on read.']],
  old: [['Knees are bad today.', 'Rain\'s coming then.', 'Mine creak like a ship\'s mast.'], ['This used to be a fishmonger\'s.', 'And before that a chapel.', 'Everything used to be something.']],
};
// talk about the stranger: only what they are actually wearing (core/describe.js), never an assumed red coat
function coatTopic() {
  const o = outfit().replace(/^long /, '');
  if (redCoat()) return [['Did you see that one in the red coat?', 'Couldn\'t miss them.', 'Bit dramatic for a Tuesday.', 'Who wears red to the seaside?'], ['There\'s someone new in town. Red coat.', 'Lurking, my nan says.', 'They looked… lost. Kind of sad, really.']];
  if (hasCoat()) return [[`Did you see that one in the ${o}?`, 'Couldn\'t miss them.', 'Not from round here, that one.'], ['There\'s someone new in town.', 'Lurking, my nan says.', 'They looked… lost. Kind of sad, really.']];
  return [['Did you see that one? No coat, in this wind.', 'Brave.', 'Not from round here, clearly.', `Just a ${o}. They'll catch their death.`], ['There\'s someone new in town.', 'Lurking, my nan says.', 'They looked… lost. Kind of sad, really.']];
}

function topicKeys(info, a, b) {
  const keys = [];
  const w = info.weather;
  keys.push(w === 'rain' || w === 'storm' ? 'weather_rain' : w === 'fog' ? 'weather_fog' : 'weather_clear');
  const pod = partOfDay(info.hour);
  if (pod === 'morning') keys.push('morning');
  if (a.age < 13 && b.age < 13) return ['kids', 'kids', keys[0]];
  if (a.age < 20 && b.age < 20) return ['teens', 'teens', keys[0]];
  if (info.place === 'pub') keys.push('pub', 'pub');
  if (info.place === 'cafe') keys.push('cafe');
  if (info.place === 'park') keys.push('park');
  if (['pier', 'promenade', 'marina'].includes(info.place)) keys.push('sea', 'sea');
  keys.push('town', 'family', 'money', 'work', 'joke');
  if (a.age > 65 && b.age > 65) keys.push('old', 'old');
  if (info.playerSeen) keys.push('coat', 'coat');
  return keys;
}

// A 2–4 line exchange between a and b. Returns [[speakerNpc, text], ...]
export function exchange(r, a, b, info, news) {
  const lines = [];
  // MINDS chose something worth passing on: tell it (the listener files it when the chat ends)
  if (news?.tell || news?.text) {
    const t = fixCoat(news.tell || news.text).replace(/[.!]$/, ''), heard = news.heardFrom?.length;
    lines.push([a, voice(a.persona, pick(r, heard ? [`Did you hear? ${cap(t)}.`, `Apparently ${t}.`, `You'll never guess. ${cap(t)}.`] : [`You'll never guess. ${cap(t)}.`, `Did I tell you? ${cap(t)}.`]), r)]);
    const bank = news.kind === 'uncanny' ? ['Give over.', 'That\'s weird, that.', 'You\'ve been watching too much telly.'] : (news.valence ?? 0) < -0.2 ? ['Oh no.', 'That\'s awful.', 'Poor thing.', 'Never!'] : ['Never!', 'Get away.', 'Good for them.', 'Well I never.', 'Who told you that?'];
    lines.push([b, voice(b.persona, pick(r, bank), r)]);
    return { lines, told: news };
  }
  // gossip first: a shares a notable memory
  const g = a.memory.filter((m) => m.notable && !m.heardFrom?.includes?.(b.id) && m.text).slice(-3);
  if (!news && g.length && r() < 0.5 && !a.memory.some((m) => m.kind)) {
    const m = pick(r, g);
    const told = m.source && m.source !== b.first ? `${m.source} was telling me: "${m.text}"` : `You\'ll never guess. ${m.text}`;
    lines.push([a, voice(a.persona, told, r)]);
    lines.push([b, voice(b.persona, pick(r, ['Never!', 'Get away.', 'You\'re joking.', 'Well I never.', 'Who told you that?', 'Doesn\'t surprise me.']), r)]);
    return { lines, gossip: m };
  }
  const key = pick(r, topicKeys(info, a, b));
  const set = pick(r, key === 'coat' ? coatTopic() : TOPICS[key]);
  lines.push([a, voice(a.persona, set[0], r)]);
  const reps = set.slice(1);
  const first = pick(r, reps); lines.push([b, voice(b.persona, first, r)]);
  if (reps.length > 1 && r() < 0.55) { const second = reps.find((x) => x !== first); if (second) lines.push([a, voice(a.persona, second, r)]); }
  if (r() < 0.25) lines.push([b, voice(b.persona, pick(r, ['Anyway.', 'Right, I\'d better be off.', 'Ta-ra then.', 'See you at the thing.', 'Give my love to your mam.']), r)]);
  return { lines, topic: key };
}

// Things people say to themselves / on the phone / in passing.
const SOLO = {
  phone: ['No, I said Thursday.', 'I\'m on the bus. I\'m not on the bus.', 'Tell her I said no.', 'Mum. Mum. Mum, listen.', 'Yeah. Yeah. No. Yeah.', 'I\'ll be five minutes. Ten.', 'Did you feed the cat?'],
  kerb: ['Come on, come on…', 'This light takes forever.', 'Every single time.'],
  rain: ['Typical.', 'Should\'ve brought a coat.', 'Lovely weather for ducks.', 'Wet. Wet. Wet.'],
  late: ['Late, late, late…', 'He\'s going to kill me.', 'Where are my keys? Oh.'],
  pub: ['Cheers!', 'Same again?', 'Ha! Go on then.', 'Last orders already?'],
  kid: ['Race you!', 'Mum! Look!', 'I\'m a seagull!', 'Can we get chips?'],
  old: ['Not like it used to be.', 'Where did I put that list…', 'My knees.'],
  tipsy: ['I love this town, me.', 'Which way\'s home…', 'Shh. Shhh.'],
  work: ['Right. Back to it.', 'Ten more minutes.', 'Who moved my stapler?'],
};
export function solo(r, npc, kind) { const bank = SOLO[kind] || SOLO.old; return voice(npc.persona, pick(r, bank), r); }

// Remarks aimed at the player as they pass.
export function playerRemark(r, npc, info) {
  const rel = npc.relationshipWithPlayer;
  if (rel > 30) {
    const base = pick(r, ['Hello again, you!', 'Alright, love? Good to see you.', 'Oh, hiya! Still here then?']);
    return voice(npc.persona, base, r);
  }
  if (rel < -30) return voice(npc.persona, pick(r, ['Oh. You.', 'Don\'t start.', 'I\'m busy, alright?']), r);
  const o = outfit().replace(/^long /, ''), garment = o.split(' ').pop();
  if (npc.age < 13) return pick(r, [`I like your ${garment}!`, 'Are you a superhero?', redCoat() ? 'Mum, it\'s the red coat person!' : 'Mum, it\'s that stranger!']);
  const coat = redCoat() ? ['Bold coat, that.', 'You\'ll not get lost in that coat.', 'Lovely colour, that.', 'Saw you from the end of the street, love.', 'Red suits you.']
    : hasCoat() ? [`Nice ${garment}, that.`, 'Lovely colour, that.', 'You\'re not from round here, are you?'] : ['No coat? You\'re braver than me.', 'You\'ll catch your death without a coat, love.', `Nice ${garment}.`];
  const plain = ['Alright?', 'Afternoon.', 'Excuse me, love.', 'Sorry — after you.', 'You\'re not from round here, are you?'];
  return voice(npc.persona, pick(r, r() < 0.5 ? coat : plain), r);
}

export function confusedLine(r, npc) {
  return voice(npc.persona, pick(r, ['…wasn\'t I just—?', 'Hang on. How did I get here?', 'Ooh. Head rush.', 'That\'s… odd. I could\'ve sworn I was over there.', 'Did I just—? Never mind.', 'Lost a second there. Funny.']), r);
}
export function pocketLine(r, npc, item) {
  return voice(npc.persona, pick(r, [`Where\'s my ${item}? I had it a minute ago…`, `Have I left my ${item} at home?`, `Funny. My ${item}\'s gone.`, 'Pockets feel lighter. Odd.']), r);
}
export function witnessLine(r, npc) {
  return voice(npc.persona, pick(r, ['Bloody hell!', 'Did you see that?!', 'Oh my God.', 'Somebody do something!', 'Ooh!', 'Well, I never.']), r);
}
export function farewell(r, npc) { return voice(npc.persona, pick(r, ['Ta-ra!', 'See you, love.', 'Right, I\'m off.', 'Mind how you go.', 'Bye now.', 'Hwyl!']), r); }
