// Narration banks. Second person, short, dry, a little haunting.
// Echoes the reference short without copying it wholesale.
const H = 3600, D = 86400, Y = D * 365;

export const PROLOGUE = {
  intro: ['Merrowby. Seven thirty-eight.', 'Nothing ever happens here.'],
  stepOut: [],
  freeze: ['Everything stops.', 'Everything, except you.'],
  look: ['Look around. Nothing is moving. Not even the gulls.'],
  walk: ['Go to her.'],
  move: ['Move her. Gently. Back to the kerb.'],
  carrying: ['She weighs about as much as a held breath.'],
  putDownRoad: ['Not there. The pavement.'],
  notYet: ['Not yet.', "She's still in the road."],
  moved: ['Now. Press play.'],
  after: ['She thinks it was luck.'],
  afterNoSave: ['You let her think it was luck.'],
  unlock: ['You can do that again.', 'Whenever you like.'],
  readMoment: [
    'In her head: if I walk fast I can still make the quarter to.',
    'In her ears: a song with too much brass in it. She likes it anyway.',
    'She has not looked right. She never looks right.',
  ],
};

// One-off lines as drift (lived minus world) crosses each threshold.
export const DRIFT = [
  { at: 2 * H, lines: ['Two hours. Nobody noticed you were gone.'] },
  { at: D, lines: ['A whole day.', 'Nobody else lived it.'] },
  { at: 7 * D, lines: ['A week, folded into a blink.'] },
  { at: 30 * D, lines: ["A month. You've started measuring your life in pauses."] },
  { at: 182 * D, lines: ["Half a year. The kettle still hasn't boiled."] },
  { at: Y, lines: ['A year older, inside.', 'The mirror disagrees.'] },
  { at: 5 * Y, lines: ["Your body doesn't age.", 'Your mind does.'] },
  { at: 20 * Y, lines: ['Twenty years in your head.', 'Every time you press play, the world is a little louder.'] },
  { at: 60 * Y, lines: ["You've lived a whole life in the gaps between seconds."] },
  { at: 100 * Y, lines: ['A century.', "You've forgotten what rain sounds like while it's still falling."] },
  { at: 200 * Y, lines: ["You don't belong in it anymore."] },
  { at: 500 * Y, lines: ['Your pauses last days. Then years. Then centuries.'] },
  { at: 1000 * Y, lines: ['A thousand years.', 'Somewhere in there, you put her voice down and lost it.'] },
];

// Lines when the player's own pause count reaches these numbers.
export const PAUSE_COUNT = {
  3: ["It's easy.", "That's the problem."],
  8: ["First it's the little things."],
  20: ['So you start pausing before everything.'],
  45: ['Every email. Every call. Every how-are-you.'],
  100: ["You've stopped the world a hundred times.", "It hasn't stopped you once."],
};

export const CONTEXT = {
  morningHome: ['The alarm. Pause.', 'Ten more hours of sleep.'],
  // Pausing while a conversation is open (escalating).
  inDialogue: [
    ['Someone asks you something. Pause.'],
    ['You take three days to answer.', 'They think you are thoughtful.'],
    ['You pause before every answer now.'],
    ['They have never met a better listener.'],
  ],
  dangerPause: ['In here, nothing can touch you.', 'Nothing can rush you.'],
  longReturn: [
    ['You come back.', 'Your tea is still warm.'],
    ['When you come back, nobody has noticed you left.'],
    ['The gull is exactly where you left it. Mid-shriek.'],
    ['You come back. The sentence you interrupted is still waiting for its last word.'],
  ],
  playLoud: [['Too loud.'], ['Too fast.'], ['Everyone talks so quickly now.'], ['The world comes back like a slammed door.']],
  idlePaused: [['Nothing can rush you here.'], ['Take your time. You have all of it.'], ['Listen. Nothing.']],
  firstFreePause: ['The world holds its breath for you.', 'It will hold it as long as you like.'],
};

export const ACTS = {
  1: { title: 'I · The Gift', lines: ['It starts as a gift.'] },
  2: { title: 'II · The Habit', lines: ['So you start pausing before everything.'] },
  3: { title: 'III · The Distance', lines: ['Every time you press play, the world feels louder.', "You don't belong in it anymore."] },
  4: { title: 'IV · The Stillpoint', lines: ['You have all the time in the world.'] },
};

// Ways to spend lived time inside a pause.
export const STILLNESS = {
  sleep: { label: 'Ten more hours', lines: ['The alarm. Pause.', 'Ten more hours of sleep.', 'You wake up. The alarm is still mid-beep.'] },
  library: {
    shelf: { label: 'Read a shelf (a month)', lines: ['You read a whole shelf. Local history, mostly.', 'A month. Nobody shushes you once.'] },
    all: { label: 'Read everything (eleven years)', lines: ['Merrowby Library has forty-one thousand books.', 'You read them all.', 'It takes eleven years.', 'It does not help as much as you hoped.'] },
  },
  walkWorld: { label: 'Walk around the world (three years)', lines: ['You step off the end of the pier and keep walking.', 'Round the world. On foot. Through every frozen city.', 'It takes three years.', 'When you come back, the gull above you still has not finished its wingbeat.'] },
  bench: {
    hour: { label: 'Sit for an hour', lines: ['You sit. An hour. The light does not move.'] },
    week: { label: 'Sit for a week', lines: ['A week on a bench. Your thoughts start to echo.'] },
    year: { label: 'Sit for a year', lines: ['A year.', 'You count the leaves on the nearest tree. Twice.'] },
  },
  elias: {
    decade: { label: 'A decade', lines: ['You sit with him for ten years.', 'He tells you about the war. Which war, he can no longer say.'] },
    century: { label: 'A century', lines: ['A hundred years in the clock tower.', 'He teaches you to take a watch apart and put it back together.', 'You do it eleven thousand times.'] },
  },
};

export const ENDINGS = {
  stillpoint: {
    title: 'Stillpoint',
    lines: [
      'You stay.',
      'The gull never finishes its wingbeat.',
      'Nell never finishes her sentence.',
      'Elias goes back to his watches. You go back to nothing at all.',
      'In your paused world, nothing can touch you.',
      'Nothing ever will.',
    ],
  },
  present: {
    title: 'The Present',
    lines: [
      'You break it.',
      'The ticking starts again. Everywhere. All at once.',
      'Elias walks down into Clock Square and sits in the sun. He is old by teatime. He does not seem to mind.',
      'You live the rest of it at the speed it comes.',
      'Too loud. Too fast.',
      'Exactly right.',
    ],
    nell: ['Nell laughs at something you said a second ago.', 'You recognise the sound.'],
    noNell: ['Somebody laughs, somewhere on the High Street.', 'You hear the whole of it.'],
  },
  balance: {
    title: 'Balance',
    lines: [
      'You keep it.',
      'In a pocket, like the key to a house you used to live in.',
      'You pause for falling things. For buses. For strangers.',
    ],
    honest: ['Never for her.'],
    habit: ['Never for her.', 'Mostly.'],
  },
  final: 'Would you press PAUSE?',
};
