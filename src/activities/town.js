import { villageText } from '../core/village-name.js';
// Around town: post a postcard (it arrives tomorrow, and they text you back), busk with your cap out, read the
// noticeboards and the Merrowby Gazette (both written from things that actually happened), and throw bread
// over the ducks while time is stopped (it hangs over the pond until you press play, then the ducks rush in).
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const TUNES = { // midi notes, 0 = rest. Public-domain melodies, played on a ukulele.
  seaside: [67, 72, 72, 71, 72, 74, 76, 74, 72, 0, 67, 69, 71, 72, 74, 72, 71, 69, 67],
  daisy: [74, 71, 67, 62, 64, 66, 67, 64, 67, 62, 0, 69, 74, 71, 67, 64, 66, 67, 69, 71, 69],
  greensleeves: [57, 60, 62, 64, 65, 64, 62, 59, 55, 57, 59, 60, 57, 57, 56, 57, 59, 56, 52],
};
const CARD = ['Wish you were here. (You are here. That\'s the joke.)', 'The sea\'s doing that thing again. Thought of you.', 'Greetings from Merrowby! Weather: changeable. Gulls: hostile.', 'Saw this and thought of you. It\'s a picture of the pier.'];

// The visible passer-by pays from their own discretionary money.
// The cap is a running total of settled tips, never a second wallet.
export function tip(ctx,n,paid,amount){
  if(ctx.time.paused||ctx.time.hold||!n||paid.has(n.id)||!(n.speed>.2)||
    ctx.awareness?.sense(n,ctx.player,{sight:7,detail:7})!=='seen'||
    !ctx.econ?.canTip?.(n,amount))return false;
  if(ctx.econ.pay(n.id,'player',amount,'Busking tip')!==amount)return false;
  paid.add(n.id);
  ctx.bus.emit('activity:tipped',{npc:n});
  return true;
}
export function installTown(A) {
  const { ctx, run, fx, snd, spots, react } = A, S = A.state;
  const P = () => A.pl().position;
  S.post = S.post || [];

  // ── post boxes: postcards that really arrive ──
  for (const [i, b] of spots.postBoxes.entries()) A.reg({ id: `act_post_${i}`, pos: { x: b.x, y: 0.15, z: b.z }, radius: 1.4, height: 1.8, priority: 1, acts: () => [{ key: 'E', label: ctx.time.paused ? 'Post a card into the frozen slot' : 'Post a postcard · 85p stamp', run: () => post(b) }] });
  async function post(b) {
    const list = A.known(); const opts = [...list.map((p) => ({ label: p.name, value: p.id })), { label: 'Yourself', value: 'self', hint: 'arrives in a few days' }, { label: 'Never mind', value: null }];
    const to = await ctx.ui?.showChoice?.({ title: 'A postcard of the pier', text: 'One of the old ones from the newsagent\'s spinner: the pier at sunset, colours a bit too blue. Who\'s it for?', options: opts, cancelable: true });
    if (!to) return;
    if (!A.pl().spend?.(0.85)) return A.say('A first-class stamp is 85p. You have less than 85p. Second class is also 85p, somehow.', 3.5);
    const line = villageText(pick(CARD)), name = to === 'self' ? 'yourself' : (list.find((p) => p.id === to)?.name || 'them');
    run.start({ id: 'post', spot: { x: b.x, z: b.z + 0.75, face: 'up' }, pose: 'reach', dur: 1.4, cancel: false, hint: '',
      onStart: () => fx.emit({ kind: 'card', x: b.x, y: 1.1, z: b.z + 0.4, vz: -0.35, life: 1.1, clock: 'reach', reach: 0.3, bias: 0.35 }) });
    const due = ctx.time.day + (to === 'self' ? 3 : 1);
    S.post.push({ to, name, line, due, paused: !!ctx.time.paused });
    A.say(ctx.time.paused ? `The flap is frozen half-open. Your card to ${name} goes in and stops, waiting for the world to collect it.` : `Into the box with a soft clack: "${line}" Last collection 5.30pm. It'll reach ${name} tomorrow.`, 4.5, 'good', '📮');
  }
  ctx.bus.on('time:hour', ({ hour, day }) => {
    if (hour !== 9 || !S.post.length) return;
    for (const c of S.post.filter((c) => c.due <= day)) {
      S.post.splice(S.post.indexOf(c), 1);
      if (c.to === 'self') { A.say(`A postcard on the mat, in your own handwriting: "${c.line}" You don't remember being so cheerful.`, 6, 'info', '📮'); continue; }
      const n = ctx.npcs?.get?.(c.to); if (!n) continue;
      n.relationshipWithPlayer = Math.min(100, (n.relationshipWithPlayer || 0) + 5);
      react.remember(n, { kind: 'gift', text: `A postcard came for me, from ${react.COAT}: "${c.line}" Who even sends postcards any more? Put it on the fridge.`, tell: `${react.COAT} sent ${n.name.split(' ')[0]} a postcard`, valence: 0.6, priority: 'high', source: 'post' });
      const reply = pick([`Got your postcard! It's on the fridge. You're a funny one x`, 'A POSTCARD. From you! Made my morning, that.', 'Postman brought your card. Nobody\'s sent me one of those since 1998. Thank you x']);
      try { ctx.phones?.text?.(n.id, 'player', reply, { kind: 'chat' }); } catch { A.say(`${n.name} got your postcard.`, 3); }
    }
  });

  // ── busking ──
  for (const [i, b] of spots.busk.entries()) A.reg({ id: `act_busk_${i}`, pos: { x: b.x, y: 0.15, z: b.z }, radius: 2.2, height: 1.5, priority: 1, acts: () => [{ key: 'E', label: ctx.time.paused ? 'Busk for the statues' : `Busk at ${b.name} (cap out)`, run: () => busk(b) }] });
  function busk(b) {
    const tune = pick(Object.keys(TUNES)), notes = TUNES[tune], skill = Math.min(1, (S.busks || 0) / 6);
    run.start({ id: 'busk', spot: { x: b.x, z: b.z, face: 'down' }, pose: 'strum', dur: null, bar: false, hint: 'Move to stop playing',
      onStart(s) { s.data.i = 0; s.data.nt = 0; s.data.coins = 0; s.data.cT = 3; s.data.paid = new Set(); s.data.wrong = 0; },
      tick(dt, s) {
        s.data.nt -= dt;
        if (s.data.nt <= 0) {
          const n = notes[s.data.i % notes.length]; s.data.i++; s.data.nt = 0.36;
          if(n&&!ctx.time.paused&&(s.data.nextPerformance||0)<=s.t){
            ctx.bus.emit('activity:leisure',{topic:'music',version:'busking'});
            s.data.nextPerformance=s.t+12;
          }
          if (n) { const bad = Math.random() > 0.8 + skill * 0.18; if (bad) s.data.wrong++; snd.uke(n + (bad ? 1 : 0), ctx.time.paused ? 0.6 : 1); fx.emit({ kind: 'note', x: b.x + 0.2, y: 1.6, z: b.z, vx: (Math.random() - 0.3) * 0.6, vy: 0.7, life: 1.6, fade: 0.7, clock: 'real', bias: 0.3 }); }
        }
        if (ctx.time.paused) { if (!s.data.told) { s.data.told = 1; A.say('You play to a street of statues. Nobody moves; the coins in your cap don\'t even glint. The music goes nowhere, like shouting into a pillow.', 5); } return; }
        s.data.cT -= ctx.time.simDt;
        if (s.data.cT <= 0) {
          s.data.cT = 1.5;
          const who = react.near(b.x, b.z, 7, 10).filter((n) => !s.data.paid.has(n.id) && (n.speed || 0) > 0.2);
          const n = who[0]; if (n && Math.random() < 0.3 + skill * 0.35) {
            const amt = pick([0.2, 0.5, 1, 0.1, 2]) * (s.data.wrong > 4 ? 0.5 : 1);
            if(!tip(ctx,n,s.data.paid,amt))return;
            fx.emit({ kind: 'coin', x: n.position.x, y: 1.0, z: n.position.z, vx: (b.x - n.position.x) * 1.2, vz: (b.z + 0.7 - n.position.z) * 1.2, vy: 2.5, g: 6, life: 1.4, floor: 0.17, onLand: (c) => { c.life = 0; snd.coin(); } });
            s.data.coins += amt;
            if (Math.random() < 0.4) react.say(n, pick(s.data.wrong > 4 ? ['Here. Now please stop.', 'For lessons.'] : ['Lovely, that.', 'Go on, play the one about the sea.', 'You\'ve brightened my day.', 'My nan used to sing that.']), 0.3);
          }
        }
      },
      onEnd(s) {
        S.busks = (S.busks || 0) + 1; const c = s.data.coins;
        A.bump('mood', c > 0 ? 6 : 2);
        A.say(c > 0 ? `You count the cap: £${c.toFixed(2)}${c > 3 ? '. Not bad for a Tuesday, whatever day it is.' : ', a button, and a foreign coin from somewhere warm.'}` : ctx.time.paused ? 'Not a penny. Statues are terrible tippers.' : 'The cap stays empty. Tough crowd.', 4, c > 0 ? 'good' : 'info', '🪕');
      } });
  }
  fx.prop({ kind: 'hat', y: 0.15, bias: 0.02, get x() { return run.cur?.def.id === 'busk' ? P().x - 0.1 : 0; }, get z() { return P().z + 0.75; }, when: () => run.cur?.def.id === 'busk' });

  // ── noticeboards ──
  for (const [i, b] of spots.boards.entries()) {
    fx.prop({ kind: 'board', x: b.x, y: 0.15, z: b.z, bias: 0 });
    A.reg({ id: `act_board_${i}`, pos: { x: b.x, y: 0.15, z: b.z + 0.8 }, radius: 1.8, height: 2.1, priority: 1, acts: () => [{ key: 'E', label: 'Read the noticeboard', run: () => board(b) }] });
  }
  async function board(b) {
    run.start({ id: 'board', spot: { x: b.x, z: b.z + 0.9, face: 'up' }, pose: null, dur: 0.6, cancel: false, hint: '' }); snd.rustle();
    const notes = A.news.notices(b.name).slice(0, 9).map((t) => `• ${t}`).join('\n');
    ctx.town?.market?.voice?.readBoard();
    const options = [{ label: 'Done', value: 1 }];
    if (ctx.town?.society?.hall) options.push({label:'Room calendar', value:'hall'});
    if (b.name === 'the library' && ctx.ui?.openBookReader) options.push({label:'My library card', value:'card'});
    const choice = await ctx.ui?.showChoice?.({ title: `Noticeboard · ${b.name}`, text: notes, options, cancelable: true });
    if (choice === 'hall') ctx.ui.openPanel('hall');
    if (choice === 'card') ctx.ui.openBookReader({view:'loans'});
  }

  // ── the Gazette: newspapers in your bag read today's real news ──
  const patched = new WeakSet(); const patchPaper = () => { const it = A.pl()?.inventory?.get?.('newspaper'); if (it && !patched.has(it)) { patched.add(it); it.use = () => readPaper(); } };
  ctx.bus.on('inventory:change', patchPaper); patchPaper();
  async function readPaper() {
    const issue = ctx.econ?.ventures?.view?.().products.find(p => p.kind === 'paper' && p.owned);
    if(issue)ctx.econ.ventures.readMarketPage?.(issue.id,issue.pages.length-1);
    const N = issue ? null : A.news.front();
    snd.rustle();
    const text = issue ? issue.pages.join('\n\n') : `${N.headline.toUpperCase()}\n\n${N.stories.map((s) => `• ${s}`).join('\n')}`;
    await ctx.ui?.showChoice?.({ title: `${villageText("The Merrowby Gazette")} · ${ctx.time.weekday} ${ctx.time.day}`, text, options: [{ label: 'Fold it up', value: 1 }], cancelable: true });
    A.bump('mood', 1);
  }

  // ── the pond in the pause: bread that hangs over the ducks ──
  const pond = spots.pond; const hung = [];
  A.reg({ id: 'act_pond_still', pos: { x: pond.x, y: 0.15, z: pond.z }, radius: Math.max(pond.rx, pond.rz) + 3.2, height: 1, priority: 0,
    when: () => ctx.time.paused, acts: () => [{ key: 'E', label: A.pl().inventory?.has?.('bread') ? 'Throw bread over the stopped ducks' : 'Look at the stopped ducks', run: throwBread }] });
  function throwBread() {
    const inv = A.pl().inventory;
    if (!inv?.has?.('bread')) return A.say('The ducks are mid-paddle, mid-squabble, one with its head under. You have nothing to give them. They don\'t know that yet.', 4.5);
    inv.remove('bread', 1);
    const p = P(), dx = pond.x - p.x, dz = pond.z - p.z, d = Math.hypot(dx, dz) || 1;
    run.start({ id: 'bread', spot: { x: p.x, z: p.z, face: Math.atan2(dx, dz) }, pose: 'throw', dur: 1.2, cancel: false, hint: '',
      tick(dt, s) {
        s.frameT = s.t < 0.4 ? 0 : 1;
        if (s.t > 0.4 && !s.data.done) { s.data.done = 1; snd.whoosh();
          for (let i = 0; i < 9; i++) { const sp = 4.5 + Math.random() * 2.5, a = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.7;
            hung.push(fx.emit({ kind: 'bread', x: p.x, y: p.y + 1.4, z: p.z, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 2.4 + Math.random() * 1.6, g: 9.8, life: 30, clock: 'reach', reach: 2.6 + Math.random() * 1.4, floor: 0.05, bias: 0.25, glint: true,
              onLand: (b) => { b.life = 0; fx.emit({ kind: 'ring', opt: { r: 2 }, x: b.x, y: 0.02, z: b.z, life: 0.8, bias: -0.05 }); try { ctx.life?.birds?.dropCrumbs?.(b.x, b.z, true); } catch {} } })); } }
      } });
    A.say('The bread leaves your hand in a scatter, flies as far as your arm can carry it, and stops. Nine crumbs hang over the pond like a small constellation. Every duck is looking up.', 5.5);
    ctx.bus.emit('life:feed', { kind: 'duck', paused: true });
  }

  return { post, busk, board, readPaper, throwBread };
}
