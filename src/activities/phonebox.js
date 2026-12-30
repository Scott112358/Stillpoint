import { villageText } from '../core/village-name.js';
// The red K6 phone boxes. Step in (the door closes; you're seen through the panes), then: ring 999 (phones
// module dispatch), ring someone whose number you know (an AI conversation via ctx.brain.ask, hand-written
// offline lines otherwise), or the speaking clock. Now and then a box rings by itself; answer it.
// In the stillness the line is silent: no tone, no hiss. The speaking clock repeats the same second forever.
import { asksForAccount, spoken, stillCurrent } from '../npc/interview.js';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const WRONG = [
  ['A man, very cross', "Is that the Golden Haddock? I ordered a cod and chips forty minutes ago and— this isn't the Golden Haddock, is it."],
  ['An old woman', "Derek? Derek, it's Mum. I'm on the bus. No, the other bus. Tell your father the casserole's in."],
  ['A boy, giggling', 'Is your fridge running? Then you better go and— (a lot of giggling; the line goes dead)'],
  ['A crackly voice', "Merrowby 4-3-1? This is the coastguard station, testing the line. Lovely. Carry on, whoever you are."],
  ['A woman, whispering', "It's me. Under the pier, nine o'clock. Bring the— oh. Sorry. Wrong box."],
  ['Someone breathing', "…(a long breath)… Sorry, I'm on the ferry. I just wanted to hear a phone box ring. Do they still smell of pennies?"],
];
const EERIE = [
  ['A voice a lot like yours', "Is it still today, where you are? Don't answer that. Just… press play now and then."],
  ['A careful old voice', 'You keep stopping it. I can hear the gaps. Everyone can, if they listen.'],
];
const OFFLINE = {
  open: ['Hello? …Oh! It\'s you. From a phone box? Nobody uses those any more.', 'Merrowby 2-7… oh hello, love. Where are you ringing from? It sounds like a tin can.', 'Hello? Who\'s this? …Oh, it\'s you! Fancy that.'],
  how: ['Oh, mustn\'t grumble. Well, I could, but I mustn\'t.', 'Busy! You know how it is. Never enough hours.', 'Not bad. Better now somebody\'s rung.'],
  where: ['At home, with the telly on. Why, where are you? Is that gulls?', 'Just out and about. Same as ever.'],
  bye: ['Right you are. Ta-ra, then!', 'Lovely to hear from you. Don\'t be a stranger.', 'Bye now. Mind how you go.'],
  any: ['Is that right? Well I never.', 'Ha! You\'re a funny one.', 'Go on, I\'m listening. The pips\'ll go in a minute, mind.', 'You sound far away. Further than town.', 'I\'ll have to tell everyone you rang. From a phone box!'],
};

export function installPhoneBoxes(A) {
  const { ctx, run, fx, snd, spots, react } = A, S = A.state;
  const boxes = spots.phoneBoxes.map((b, i) => ({ ...b, id: i, ringing: 0 }));
  if (!boxes.length) return null;
  let inside = null;

  function enter(b, answer, then) {
    const s = run.start({ id: 'phonebox', spot: { x: b.x, z: b.z, face: 'down' }, pose: 'phone', dur: null, cancel: false, hint: '', exit: { x: A.pl().position.x, z: A.pl().position.z },
      onStart: () => { inside = b; snd.click(); }, onEnd: () => { inside = null; snd.click(); } });
    if (!s) return;
    if (then) then(b); else if (answer) answerRinging(b); else menu(b);
  }
  async function menu(b) {
    const P = ctx.time.paused;
    const text = P ? 'The receiver is cold. The dial tone is not there: not a hum, not a hiss. The line is holding its breath with everything else.' : 'The receiver smells of pennies. A sticker says 60p MINIMUM CHARGE, and under it, in biro: "ring Gav".';
    const v = await ctx.ui?.showChoice?.({ title: 'K6 telephone kiosk', text, cancelable: true, options: [
      { label: 'Dial 999', value: '999', hint: 'emergencies only' }, { label: 'Ring someone', value: 'ring', hint: '60p' }, { label: 'The speaking clock (123)', value: 'clock', hint: 'free' }, { label: 'Hang up and step out', value: null }] });
    if (v === '999') return emergency(b);
    if (v === 'ring') return ringSomeone(b);
    if (v === 'clock') return speakingClock(b);
    run.stop('done');
  }
  async function emergency(b) {
    snd.dial(9); snd.dial(9); snd.dial(9);
    const v = await ctx.ui?.showChoice?.({ title: '999 · Emergency', text: ctx.time.paused ? 'You dial. Nine, nine, nine. The line says nothing at all. It will connect the instant the world starts again.' : '"Emergency, which service?"', cancelable: true, options: [{ label: 'Police', value: 'police' }, { label: 'Ambulance', value: 'ambulance' }, { label: 'Fire', value: 'fire' }, { label: 'Hang up', value: null }] });
    if (v && ctx.phones?.call) {
      const r = await ctx.phones.call('player', '999', { service: v, reason: 'Called from the phone box', at: { x: b.x, z: b.z }, kind: v === 'fire' ? 'fire' : v === 'ambulance' ? 'collapse' : 'theft' });
      if (r?.queued) A.say('The call waits inside the stillness, a held breath. The moment you press play, somewhere in town a phone will ring at Control.', 5, 'warn', '☎️');
      else if (r?.duplicate) A.say('"We\'ve already got a unit on that, caller. Thank you."', 3.5);
      else A.say(`"${v === 'fire' ? 'Fire engine' : v === 'police' ? 'A patrol car' : 'An ambulance'}'s on its way to the phone box on ${A.streetName(b)}. Stay where you are."`, 4.5, 'info', '🚨');
      S.calls999 = (S.calls999 || 0) + 1;
    } else if (v) A.say('"Hello, emergency?" …The line crackles and dies. (No phones module.)', 3);
    run.stop('done');
  }
  async function ringSomeone(b) {
    const list = A.known();
    if (!list.length) { A.say('You realise you don\'t know anybody\'s number. Not one. You stand there holding the receiver like a shell.', 4); return menu(b); }
    const id = await ctx.ui?.showChoice?.({ title: 'Ring someone', text: 'Numbers you know, in your head or in your phone.', cancelable: true, options: [...list.map((p) => ({ label: p.name, value: p.id })), { label: 'Never mind', value: null }] });
    const npc = id && (ctx.npcs?.get?.(id) || ctx.npcs?.list?.find((n) => n.id === id));
    if (!npc) return menu(b);
    if (ctx.time.paused) { snd.dial(7); A.say(`You dial ${npc.name.split(' ')[0]}'s number. Nothing. Not a ring, not a click. Somewhere in town their phone is a small stopped object in a stopped pocket.`, 5.5); await A.wait(2500); return menu(b); }
    if (!A.pl().spend?.(0.6)) { A.say('You need 60p. You have the lint and a button.', 3); return run.stop('done'); }
    snd.coin(); snd.dial(8); snd.ringback(2);
    const r = await ctx.phones?.call?.('player', npc.id, { reason: 'call from the phone box' }).catch(() => null);
    await A.wait(2600);
    if (r && r.answered === false) { A.say(`It rings and rings. ${npc.name.split(' ')[0]} doesn't pick up. The box keeps your 60p, as is its way.`, 4); await A.wait(1500); return menu(b); }
    talk(npc, b);
  }
  function talk(npc, b) {
    let active=true,smallTalk=false;
    const hist = []; const first = npc.name.split(' ')[0];
    const where = A.streetName(b);
    const opening = villageText(pick(OFFLINE.open).replace('love', (npc.age ?? 40) > 55 ? 'love' : 'mate'));
    hist.push({ role: 'assistant', content: opening });
    ctx.ui?.openDialogue?.({ name: npc.name, job: `on the phone · ${where}`, opening, allowFreeText: true, suggestions: ['How are you?', 'What are you up to?', 'I just wanted to hear a voice.', 'Bye for now'],
      onPlayerSay: async (text, meta) => {
        if(!asksForAccount(ctx,npc,text))smallTalk=true;
        hist.push({ role: 'user', content: text });
        if (ctx.time.paused && !meta?.considered) { const t = '(the line is perfectly silent: the world is stopped, and so is their voice, mid-breath)'; hist.push({ role: 'assistant', content: t }); return t; }
        const small = (t0) => { const t = t0.toLowerCase(); return /bye|go now|later|cheerio|ta-ra/.test(t) ? pick(OFFLINE.bye) : /how are|you ok|alright/.test(t) ? pick(OFFLINE.how) : /where|up to|doing/.test(t) ? pick(OFFLINE.where) : pick(OFFLINE.any); };
        // the same mind as texts and face to face (npc/promises-talk.js): where they are, what they're doing, what you
        // mean to them, and a plan made on this call is kept for real (phones/plans.js)
        const M = ctx.npcMind; let say = null, mood;
        if (M) {
          const out=await M.remote(npc,hist.slice(-12),'phonebox',{where,offline:small,current:()=>active}).catch(()=>null);
          if(!active||!stillCurrent(ctx,out))return 'Sorry, the line’s breaking up.';
          say=out?.say;mood=out?.mood;
          spoken(ctx,out);
        }
        if (!say) say = small(text);
        hist.push({ role: 'assistant', content: say }); return { text: say, mood };
      },
      onClose: (tr) => {
        active=false;
        const said = (tr || []).filter((x) => x.who === 'player').length;
        if(!smallTalk&&hist.some(m=>m.role==='user')){
          ctx.bus.emit('activity:phoned',{npc:npc.id,lines:said,account:true});
          return run.stop('done');
        }
        npc.relationshipWithPlayer = Math.min(100, (npc.relationshipWithPlayer || 0) + Math.min(6, 2 + said));
        react.remember(npc, { kind: 'call', text: `${A.coatCap()} rang me from the phone box on ${where}, of all things. ${said > 2 ? 'We had a proper chat.' : 'Short and sweet.'}`, tell: `${react.COAT} rang ${first} from a phone box`, valence: 0.4, priority: said > 2 ? 'high' : 'low', source: 'phone' });
        ctx.bus.emit('activity:phoned', { npc: npc.id, lines: said });
        run.stop('done');
      } });
  }
  async function speakingClock(b) {
    snd.dial(3);
    const t = ctx.time; const secs = Math.floor(t.worldSeconds % 60), at = `${t.clockString()} and ${secs} second${secs === 1 ? '' : 's'}`;
    const text = t.paused ? `"At the third stroke, it will be ${at}." (pip, pip, pip) "At the third stroke, it will be ${at}." (pip, pip, pip) "At the third stroke…"\n\nIt will always be ${at}.` : `"At the third stroke, it will be ${at}, precisely." (pip, pip, pip)`;
    snd.pips(3);
    await ctx.ui?.showChoice?.({ title: '123 · Speaking clock', text, options: [{ label: t.paused ? 'Put the receiver down, slowly' : 'Thank you, clock', value: 1 }], cancelable: true });
    if (t.paused) A.bump('mood', -1);
    menu(b);
  }
  async function answerRinging(b) {
    b.ringing = 0;
    const [who, line] = ctx.time.driftYears > 0.05 && Math.random() < 0.5 ? pick(EERIE) : pick(WRONG).map(villageText);
    let say = line;
    if (ctx.brain?.online && Math.random() < 0.5) {
      const r = await ctx.brain.ask({ system: 'Write one short, funny wrong-number line someone says into a seaside town phone box in Britain when a stranger answers. Under 30 words. JSON {"who":"a short description","say":"..."}', messages: [{ role: 'user', content: `Time ${ctx.time.clockString()}. Town: ${JSON.stringify(villageText("Merrowby"))}.` }], json: true, tier: 'ambient', maxTokens: 90, timeoutMs: 5000 }).catch(() => null);
      if (r?.json?.say) say = r.json.say;
    }
    await ctx.ui?.showChoice?.({ title: `The phone box rings · ${who}`, text: `"${say}"`, options: [{ label: 'Hang up', value: 1 }], cancelable: true });
    A.bump('mood', 2); S.answered = (S.answered || 0) + 1; run.stop('done');
    react.notice(b.x, b.z, { r: 14, lines: ['Did that phone box just ring?', 'Nobody\'s answered one of those since 1997.', 'Who was it, then?'], memory: { text: `Heard the phone box on ${A.streetName(b)} ring, and ${react.COAT} answered it like they were expecting it.`, valence: 0.1 } });
  }

  // a box rings now and then when you're near one (never in the pause: the network is part of the world)
  ctx.bus.on('time:hour', () => {
    if (ctx.time.paused || run.busy || Math.random() > 0.3) return;
    const P = A.pl()?.position; if (!P) return;
    const b = boxes.find((q) => Math.hypot(q.x - P.x, q.z - P.z) < 40); if (!b || boxes.some((q) => q.ringing > 0)) return;
    b.ringing = 30; b.ringT = 0;
  });
  A.onUpdate((dt) => {
    for (const b of boxes) {
      if (b.ringing <= 0) continue;
      if (ctx.time.paused) continue; // the bell stops mid-ring with everything else
      b.ringing -= dt; b.ringT -= dt;
      if (b.ringT <= 0) { b.ringT = 3; const P = A.pl()?.position; const d = P ? Math.hypot(b.x - P.x, b.z - P.z) : 99; if (d < 45) snd.bellRing(); if (!b.told && d < 45) { b.told = 1; A.say('Somewhere close, a phone box is ringing.', 3); } }
      if (Math.random() < dt * 3) fx.emit({ kind: 'note', x: b.x + (Math.random() - 0.5) * 0.8, y: 2.9, z: b.z, vy: 0.6, vx: (Math.random() - 0.5) * 0.5, life: 1.2, fade: 0.6, bias: 0.3 });
      if (b.ringing <= 0) b.told = 0;
    }
  });
  for (const b of boxes) {
    A.reg({ id: `act_phonebox_${b.id}`, pos: { x: b.x, y: 0.15, z: b.z }, radius: 1.95, height: 2.7, priority: 2, acts: () => (b.ringing > 0 && !ctx.time.paused
      ? [{ key: 'E', label: 'Answer the ringing phone', run: () => enter(b, true) }]
      : [{ key: 'E', label: 'Step into the phone box', run: () => enter(b, false) }]) });
    // the door and panes in front of you while you're inside
    fx.prop({ kind: 'phonebox_front', x: b.x, y: 0, z: b.z, bias: 0.62, glow: 1, when: () => inside === b });
    // a ringing box rattles: its front face jitters a pixel either way on real time
    fx.prop({ kind: 'phonebox_front', y: 0, z: b.z, bias: 0.63, glow: 1, get x() { return b.x + (Math.floor(performance.now() / 45) % 2 ? 0.07 : -0.07); }, when: () => b.ringing > 0 && !ctx.time.paused && inside !== b });
  }
  return { boxes, enter, talk, get inside() { return inside; } };
}
