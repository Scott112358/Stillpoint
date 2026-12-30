import { villageText } from '../core/village-name.js';
// Offline words for the group chat: everyday banter, reactions to what really happened in town (bus events), the
// election and replies to the player. Lines take {fields}; members.js voice() adds each person's typing style.
export const BANTER = {
  morning: ['Morning all', 'Anyone know if the bakery\'s got sourdough today?', 'Bin day tomorrow, don\'t forget', 'Lovely sunrise over the harbour this morning', 'Who keeps parking across my drive on {street}. I know it\'s you.'],
  day: ['Has anyone seen a grey cat with one white paw? Answers to Mr Biscuit. Or doesn\'t.', 'Lost: one glove, navy, near the post office', 'Does anyone have a ladder I could borrow Saturday?', 'The gulls have taken an entire sausage roll off a child on the prom. Be warned.', 'Is it me or are the buses later than ever', 'Recommendations for a plumber please, not the one off Gull Lane'],
  evening: ['Quiz at the Clock was rammed tonight', 'Anyone else hear that bang about an hour ago?', 'Stunning sunset. Some days this town gets it right', 'Night all', 'Who\'s got the number for the electric people, our street lamp\'s flickering'],
  wet: ['Absolutely chucking it down on {street}', 'Whose bin is rolling down Tide Lane. Asking for a friend', 'Brolly turned inside out. Third one this month'],
  hot: ['Ice cream queue on the prom is round the corner', 'Too hot to function', 'Day-trippers have taken every parking space in town'],
};
export const REACT = {
  agree: ['Agreed', 'Exactly this', '+1', 'Couldn\'t have said it better', 'This 👆'],
  thanks: ['Thank you!', 'Ta', 'Brilliant, thanks', 'You\'re a star'],
  laugh: ['Ha!', '😂', 'Brilliant', 'Stop it'],
};
// bus events turned into chat (each fn returns {text, kind} or null); `n` = a helper with place names
export const REPLIES = {
  fire:['Is everyone OK?','Hope they can get out.'],
  shortage:['When do they get another delivery?'],
  bus:['Any idea when it will be back?']
};
export const NEWS = {
  fire: (e,n)=>({text:`Fire reported at ${n.place(e.placeId)}.`,kind:'news'}),
  fireOut: (e,n)=>({text:`The fire at ${n.place(e.placeId)} was put out.`,kind:'news'}),
  shortage: (e,n)=>({text:`${n.place(e.placeId)} reported selling out of ${n.item(e.item)}.`,kind:'news'}),
  advert: (e,n)=>e.kind==='offer'||e.channel==='offer'?{text:`Offer advertised at ${n.place(e.placeId)} on ${n.item(e.item)}.`,kind:'news'}:null,
  closed: (e,n)=>({text:`${n.place(e.placeId)} reported a closure during opening hours.`,kind:'news'}),
  weather:e=>({text:{storm:'Storm warning.',rain:villageText('Rain in Merrowby.'),fog:villageText('Fog in Merrowby.')}[e.weather],kind:'news'}),
  shock: e=>e.text?{text:e.text,kind:'news'}:null,
  bus: ()=>({text:'An interruption to the number 7 service was reported.',kind:'news'}),
};
export const ELECTION = {
  open: ['Nominations are open for mayor and two councillors. Forms at the Town Hall. Polling day {when}.'],
  declare: ['I\'m standing for mayor. {slogan} I want {platform}.', 'Throwing my hat in. {slogan} My plan: {platform}.'],
  campaign: ['Vote {first} for mayor: {platform}. {slogan}', 'Why I\'m standing: {platform}. {slogan}', 'Thanks for all the support so far. Remember: {platform}.'],
  support: ['{c} has my vote', 'I\'m voting {c}. {why}', 'Got to be {c} for me'],
  doubt: ['Not sure about {c} to be honest. {why}', '{c}? Really? {why}'],
  hustings: ['Hustings at the Town Hall {when}. Come and grill the candidates', 'Reminder, hustings tonight at the Town Hall'],
  hustingsDone: ['Good hustings tonight. {c} spoke well', 'Hustings done. {c} got a grilling over {topic}'],
  polling: ['Vote for one candidate at the Town Hall by 10pm. The winner becomes mayor. The next two with votes join the council.'],
  result: ['With the count complete, {winner} is the new Mayor of Merrowby with {votes}. Turnout {turnout}%.'],
  winnerSpeech: ['Thank you, Merrowby. I won\'t let you down. First thing: {first}.', 'Thank you all. I meant every word. Starting with {first}.'],
  loser: ['Congratulations {winner}. The town has spoken', 'Well done {winner}. I\'ll be watching'],
  policy: ['From today: {text}.', 'Mayor\'s office: {text}. As promised.'],
};
// the player's posts: intents and the offline replies to them ({o} organiser, {p} the person replying)
export const REPLY = {
  donate: ['Thank you so much! That\'s {amount} towards {title}', 'Wow, {amount}! You\'re a star', 'That\'s brilliant, ta. {raised} now'],
  cantAfford: ['Bless you, but you don\'t have to. Coming along is enough', 'No pressure with money! Just come along'],
  volunteer: ['Brilliant! Can you {task}?', 'Yes please! Could you {task}? You\'re a legend', 'Great. Your job: {task}'],
  volunteerNone: ['Nothing on right now, but there will be! Watch this space', 'Ha, keen! Nothing to help with yet'],
  mock: ['Well thanks for that', 'If you\'ve nothing nice to say...', 'Charming', 'Bit uncalled for'],
  mockAgree: ['They\'ve got a point', 'Finally someone said it'],
  rumour: ['Is that true?!', 'No way', 'I don\'t believe that for a second', 'Who told you that?'],
  question: ['{info}', 'It\'s {info}'],
  stand: ['Ooh, a challenger! Good luck', 'The newcomer\'s standing? This\'ll be interesting', 'Fair play. Get your papers in at the Town Hall'],
  endorse: ['Interesting choice', 'Good to know where you stand', 'Hmm, not sure I agree'],
  hello: ['Hello! Welcome to the madhouse', 'Hiya', 'Alright?', 'Welcome!'],
  generic: ['Ha, fair', 'True', 'Can\'t argue with that', 'Wise words', 'Eh?'],
};
export const STREETS = ['Rope Walk', 'Gull Lane', 'Tide Lane', 'Mercer Street', 'Alma Terrace', 'Chandlers Row', 'Kiln Road'];
