// Story characters: appearance, AI persona prompts, and offline-written scene scripts.
// Every scene works fully offline; with a brain online the persona + scene notes drive replies.

export const NELL = {
  id: 'nell', name: 'Nell Ashby', age: 27, sex: 'f', job: 'Barista at Kettle & Crumb, illustrator', home: 'nell_home', work: 'cafe',
  traits: ['funny', 'dreamy', 'kind'],
  portraitColor: '#d9a43c',
  appearance: {
    height: 1.66, build: 'slim', skin: '#e2b392', hair: '#5a3622', hairStyle: 'bob',
    top: '#d9a43c', topKind: 'jacket', topNote: 'mustard corduroy jacket over a striped tee', inner: '#f1ece0',
    bottom: '#2f3b4c', bottomKind: 'jeans', shoes: '#c94a36',
    accessories: ['headphones'], headphones: '#22252b', bag: '#6d4c3a',
  },
  persona: `You are Nell Ashby, 27, who lives in Merrowby, a small British seaside town. You work mornings at Kettle & Crumb café and draw little illustrations on the takeaway cups; afternoons you draw (picture books, mostly unfinished). You always have headphones on, usually playing something with too much brass. You are wry, warm, quick, a bit chaotic, and you notice small things about people. You never look both ways. You nearly got hit by a bus on the High Street and you think it was pure luck.`,
  secret: 'She keeps a sketchbook of strangers. The stranger from the bus is already in it, drawn from memory, slightly wrong.',
  storyNotes: 'Story character. Relationship arc with the player: bus (luck) -> coffee at Kettle & Crumb -> drink at The Stopped Clock -> sunset on the pier -> she notices the player is far away.',
};

export const ELIAS = {
  id: 'elias', name: 'Elias Venn', age: 4000, sex: 'm', job: 'Watchmaker, keeper of the Merrowby clock', home: 'townhall', work: 'townhall',
  traits: ['patient', 'tender', 'precise', 'dry', 'lonely'],
  portraitColor: '#7b6a4f',
  appearance: {
    height: 1.8, build: 'lean', skin: '#e8c4a6', hair: '#2b2420', hairStyle: 'swept',
    top: '#6e5a3e', topKind: 'tweed', topNote: 'three-piece tweed suit, waistcoat with a gold watch chain', inner: '#e9e1cf',
    bottom: '#5e4c35', bottomKind: 'trousers', shoes: '#2a1f18',
    accessories: ['pocketwatch', 'tie'], face: 'oddly young face, about thirty; very old eyes',
  },
  persona: `You are Elias Venn, the Watchmaker of Merrowby. Your body is about thirty. You have lived roughly four thousand years, almost all of it inside a paused world. In 1952 you stopped time and never pressed play again; to the town you are a waxwork in the doorway of the clock tower with a brass plaque. You only move when somebody else stops time and enters the stillness with you. Until the player, nobody has for a very long time. You kept the clock, you named the ducks, you read the library twice. You loved a woman called Margaret; you cannot remember her voice, only that it existed. You speak slowly and precisely, with dry humour and great tenderness. You never lecture for long. You believe the stillness is a beautiful place to visit and a terrible place to live, but you will not make the player's choice for them.`,
  storyNotes: 'Lives only in the pause. The moral centre: the cost of hiding in stillness.',
};

export const RULES = `Reply as the character only, in British English, 1 to 3 short sentences, natural speech, no stage directions, no emoji. Never mention being an AI or a game. Reply as compact JSON: {"text":"...","mood":"warm|amused|curious|hurt|distant|sad|tender"}`;

// Offline scene scripts. beats[i] answers the i-th thing the player says.
// suggestions are the reply chips shown for the NEXT player line.
export const NELL_SCENES = {
  cafe: {
    notes: 'She recognises the player from the bus incident and is a bit embarrassed. Get to know each other. A future drink at The Stopped Clock can wait until the current outing winds down.',
    opening: "Oh! It's you. Bus person. I've been telling everyone I nearly died and the universe went 'nah'.",
    suggestions: ['Glad the universe was paying attention.', 'You should look both ways.', 'I like your cups.'],
    beats: [
      { text: "Right? I'm choosing to believe it likes me. Here. I've drawn you on the cup. You look a bit stunned. Accurate.", suggestions: ['That does look like me.', 'What are you listening to?', 'Do you draw a lot?'] },
      { text: "Always. Picture books, mostly. None of them finished. I keep getting distracted by people.", suggestions: ['People are worth it.', 'Finish one. I want to read it.'] },
      { text: "Listen, The Stopped Clock does a quiz and a terrible red. Tonight? Tomorrow? Some evening when neither of us is nearly dying?", suggestions: ['I would like that.', 'Only if you look both ways.'] },
    ],
    closing: "Good. It's a date. Probably.",
    keywords: [
      { re: /both ways|careful|look/i, text: "I KNOW. My mum's been saying it for twenty-seven years. You'd get on." },
      { re: /luck|lucky|universe/i, text: "Lucky. Honestly. I turned round and you were just... there." },
      { re: /music|listen|song|headphone/i, text: "Brass. Too much brass. It makes the walk to work feel like a heist film." },
      { re: /draw|cup|art/i, text: "Everyone gets a little drawing. Mrs Okafor gets a cat every day. She does not own a cat." },
    ],
    remember: 'Chatted with the person from the bus incident.',
  },
  pub: {
    notes: 'Scene: evening, first drink at The Stopped Clock pub. It is noisy and warm. She asks real questions and waits for real answers. If the player pauses before answering (they took ages, though to her it was instant), she finds them unusually thoughtful and says so.',
    opening: "You came! I got you the terrible red. So. Tell me something nobody knows about you.",
    suggestions: ['I can stop time.', 'I have never once been on time.', 'Let me think about that.'],
    beats: [
      { text: "Ha! Fine, keep your secrets. What would you do with it? If you really could stop time?", suggestions: ['Help people, I suppose.', 'Sleep in. Forever.', 'Stay in a moment like this one.'] },
      { text: "That's a good answer. You always think before you talk, don't you? It's rare. Everyone else just... fills the air.", suggestions: ['I try to.', 'Ask me something harder.'] },
      { text: "Okay, harder. What are you scared of? Proper scared, not spiders.", suggestions: ['Running out of time.', 'Having too much of it.', 'Losing things I love.'] },
      { text: "Yeah. Me too, I think. Same time next week? Or every week. I could do every week.", suggestions: ['Every week.'] },
    ],
    closing: "You're a very good listener. Has anyone told you that? You're the best listener I've ever met.",
    praise: ["You really thought about that, didn't you.", "God, you're thoughtful. I'd have just blurted something.", 'See, that is exactly the right thing to say.'],
    keywords: [
      { re: /stop time|pause|freeze/i, text: "Course you can. And I'm the Queen of Belgium." },
      { re: /scared|afraid|fear/i, text: 'Everyone is. The trick is pretending that you aren’t, loudly.' },
    ],
    remember: 'First real evening with them at The Stopped Clock. They are the best listener I have ever met. They think before every answer.',
  },
  pier: {
    notes: 'Scene: sunset at the end of Merrowby Pier. Months into the relationship; it is serious now. She asks if they want kids one day. She also asks where they go when they go quiet. She means it kindly.',
    opening: "Look at that. The sun does this every night and nobody claps. Can I ask you something big?",
    suggestions: ['Ask.', 'Big like the sun?', 'Let me think about it.'],
    beats: [
      { text: 'Do you want kids? One day. Not now. God, not now. But one day?', suggestions: ['Yes.', 'Let me think about it.', 'With you? Maybe.'] },
      { text: "That's the most you've ever thought about anything, I could see it. Okay. Second big thing. Where do you go? When you go quiet?", suggestions: ['Nowhere.', 'Somewhere very still.', "I don't know any more."] },
      { text: "Wherever it is, I'd like you to come back from it a bit more. That's all. I like it out here. With you in it.", suggestions: ['I will.', 'I promise.'] },
    ],
    closing: 'Come on. The chippy shuts at nine and you owe me chips.',
    keywords: [
      { re: /kid|child|baby/i, text: "One with your patience and my ability to fall off things." },
      { re: /still|quiet|nowhere/i, text: "You do this thing where you're here, but you're really not." },
    ],
    remember: 'Sunset on the pier. Asked them about kids. Asked where they go when they go quiet. They looked like they had walked a very long way to answer.',
  },
  far: {
    notes: 'Scene: the Promenade. She is worried. They have been far away for weeks; they forget things she told them, they flinch at noise. She references something they said at the pub ("about the gulls") that the player cannot remember. She is kind but hurt.',
    opening: "There you are. You've been somewhere else all week. Did you hear what I said this morning?",
    suggestions: ['Sorry. Say it again?', 'Of course I heard.', '...'],
    beats: [
      { text: "Remember what you said at the pub? That first night? About the gulls?", suggestions: ['...', 'Remind me?', 'Of course I remember.'] },
      { text: "You don't, do you. It was only a few months ago. You look at me like I'm a photo of someone.", suggestions: ["I'm still here.", "It's been longer for me.", "I'm sorry."] },
      { text: "I don't know what that means. But I'm not going anywhere. Just... come back. Properly.", suggestions: ['I will.'] },
    ],
    closing: 'Okay. Okay. Walk me home?',
    keywords: [
      { re: /longer|years|time/i, text: 'What does that even mean? It’s been, what, four months?' },
      { re: /sorry/i, text: "Don't be sorry. Be here." },
    ],
    remember: 'They have been far away for weeks. They could not remember what they said about the gulls. They looked at me like a photograph.',
  },
  chat: {
    notes: 'Scene: a casual moment in town. Keep it light and specific to Merrowby.',
    opening: 'Oh, hello you.',
    suggestions: ['How was work?', 'What are you drawing?', 'Walk with me?'],
    beats: [
      { text: "Twelve flat whites and one man who wanted 'a coffee, but less'. I drew him as a ghost." },
      { text: "A seagull stealing a whole pasty. It's autobiographical." },
      { text: "Can't, I'm late. I'm always late. See you later?" },
    ],
    closing: 'Go on then. Mind the buses.',
    keywords: [],
    remember: '',
  },
};

// Elias: one scene per visit. Lines spoken by an old man in a young face.
export const ELIAS_VISITS = [
  {
    notes: 'First meeting. He has not spoken to anyone in decades. He is delighted, formal, and a little rusty. He confirms: you are not the only one. He left the chalk.',
    opening: "Ah. There you are. You found the chalk. I did wonder if you could read my handwriting. It's had four thousand years to get worse.",
    suggestions: ['Who are you?', 'You can move?', 'Four thousand years?'],
    beats: [
      { text: 'Elias Venn. I kept the clock. Still do, I suppose. To the town I am a waxwork with a plaque. To you, I am a man who has been waiting a very long time for someone to say hello.' },
      { text: "When you stop the world, you step into the stillness. I live here. When you press play, you leave, and I go back to being furniture." },
      { text: 'Come back and see me. Bring questions. Not too many at once. I have gone slow.' },
    ],
    closing: "Off you go. Press play. I'll be here. I am always here.",
    keywords: [
      { re: /how long|years|thousand|old/i, text: "I stopped counting at four thousand. You stop counting once the numbers stop meaning anything." },
      { re: /chalk|marks|notes/i, text: "I had to be sure you'd only see them in here. Otherwise the council would have had me for graffiti." },
      { re: /why|how/i, text: "Why us? I don't know. It finds people who'd do anything for one more second." },
    ],
  },
  {
    notes: 'Second visit. He shows off the paused world: he talks about the ducks he named, the library he read twice. He enjoys it. A gift. But he lets slip he has not pressed play since 1952.',
    opening: 'You again. Good. Did you know the third duck from the left in Mill Pond is called Gerald? Gerald the Ninth, technically.',
    suggestions: ['You named the ducks?', "What's the best thing about it?", 'When did you last press play?'],
    beats: [
      { text: "I named every duck, every gull, every pigeon on Clock Square. I read the library twice. The second time I did it backwards. It's wonderful, the stillness. Nobody can rush you." },
      { text: 'When did I last press play? The ninth of June, 1952. Quarter past four. I remember the time. I do not remember the weather.' },
      { text: 'Sit with me a while, if you like. Time is the one thing I have plenty of.' },
    ],
    closing: "Don't let me keep you. Actually, do. No. Go. Go on.",
    keywords: [
      { re: /duck|gerald/i, text: 'Gerald the First was a magnificent bird. Gerald the Ninth is a disappointment.' },
      { re: /1952|play|why not/i, text: 'Because each time I came back it was louder. And then, one day, I just did not.' },
    ],
    offerSit: true,
  },
  {
    notes: 'Third visit. The cost. He loved Margaret. He paused before everything with her, the way the player is starting to. He cannot remember her voice. He is gentle; he sees himself in the player.',
    opening: "You've been pausing during conversations. I can tell. You come in here looking like someone who's just been asked a question.",
    suggestions: ['Is that bad?', 'Who was she?', 'How can you tell?'],
    beats: [
      { text: "Margaret. Margaret Venn. I paused before every answer I ever gave her. She said I was the most thoughtful man in Kent." },
      { text: "I can't remember her voice. I know she had one. I know I loved it. But I spent so long in here, thinking about what to say to her, that I lost the sound of it." },
      { text: "That's all. I'm not telling you what to do. I'm telling you what it cost." },
    ],
    closing: 'Go on. She is waiting. For her, you have barely been gone.',
    keywords: [
      { re: /bad|wrong/i, text: "Not bad. Expensive. You don't see the bill until much later." },
      { re: /margaret|wife|love/i, text: 'She hated the clock. Said it made the whole town feel like it was late for something.' },
    ],
    offerSit: true,
  },
  {
    notes: 'Fourth visit. The player is far away now. He is frank: the stillness is a beautiful place to visit and a terrible place to live. He mentions there is a way out, the watch, but does not push.',
    opening: "You look like me. That's not a compliment. How long has it been, for you?",
    suggestions: ['Too long.', "I don't know any more.", 'Is there a way out?'],
    beats: [
      { text: "It's a beautiful place to visit. It's a terrible place to live. I've done both. I do not recommend the second." },
      { text: 'There is a way out. My watch. The one that started all this. When you are ready, come at night and we will talk about it properly.' },
      { text: "And if you choose to stay, I'll be glad of the company. That's the worst part. I would be glad." },
    ],
    closing: 'Go and listen to something loud. While you still can.',
    keywords: [
      { re: /way out|stop|end|give/i, text: 'Break the watch, and the stillness lets go. Of both of us, I think.' },
    ],
  },
];

export const ELIAS_FINALE = {
  notes: 'The finale at the top of the clock tower. He holds his pocket watch out. He explains three choices without pushing: stay in the stillness forever; break the watch and give the gift back (both lose it, he will finally age); or keep it and live in the present. Keep it short, tender, and let the player decide.',
  opening: 'Here it is. My watch. Margaret gave it to me. It stopped the first time I did, and it has never started again.',
  suggestions: ['What happens if I break it?', 'What if I stay?', 'Can I keep it?'],
  beats: [
    { text: 'Break it, and the stillness lets go of us both. You keep every second you have left, at the speed they come. And I would like, very much, to sit in the sun and get old.' },
    { text: "Stay, and you'll never be rushed again. Nothing will touch you. Nothing at all. I'd keep you company. Forever is a long time to be good company." },
    { text: 'Or keep it in your pocket and live out there, in the noise. Pause for falling things, not for her. Most people would not manage it. You might.' },
  ],
  closing: 'Whatever you choose, choose it out loud. In here, nobody can hear you but me.',
  keywords: [],
};

// Elias outside the pause: a waxwork.
export const ELIAS_WAXWORK = [
  "A waxwork of the old clockmaker, says the brass plaque. 'Elias Venn, Keeper of the Merrowby Clock, 1921–?'",
  "The question mark looks recently polished.",
  'His eyes look wet. Wax does that, apparently.',
];

export const PRAISE_ANY = ["You really thought about that.", "That's very considered.", "You're so thoughtful, you know that?"];
