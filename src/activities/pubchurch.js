import { villageText } from '../core/village-name.js';
import { candleSlot } from './parish.js';
// The Stopped Clock's upright piano and dartboard; St Brendan's votive candles and bell rope.
// The pub listens: play badly and they heckle, play well and they want another (and remember either way).
// In the pause: the piano plays to statues; you can walk up and push three darts into the treble twenty;
// candle flames hold their shape; the bell rope goes taut against a bell that will not swing.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SONGS = { // public-domain melodies [midi, beats]
  'Oh! I Do Like to Be Beside the Seaside': [[67, 1], [72, 1], [72, 1], [71, 1], [72, 1], [74, 1], [76, 2], [74, 1], [72, 1], [69, 1], [67, 3], [67, 1], [69, 1], [71, 1], [72, 1], [74, 1], [72, 1], [71, 1], [69, 3]],
  'Daisy Bell': [[74, 3], [71, 3], [67, 3], [62, 3], [64, 1], [66, 1], [67, 1], [64, 2], [67, 1], [62, 5], [69, 3], [74, 3], [71, 3], [67, 3], [64, 1], [66, 1], [67, 1], [69, 2], [71, 1], [69, 5]],
  Greensleeves: [[57, 1], [60, 2], [62, 1], [64, 1.5], [65, 0.5], [64, 1], [62, 2], [59, 1], [55, 1.5], [57, 0.5], [59, 1], [60, 2], [57, 1], [57, 1.5], [56, 0.5], [57, 1], [59, 2], [56, 1], [52, 2]],
  'Abide with Me': [[64, 2], [64, 1], [62, 1], [60, 2], [67, 2], [65, 2], [64, 2], [62, 4], [64, 2], [65, 1], [67, 1], [69, 2], [67, 2], [65, 2], [62, 2], [64, 4]],
};

export function installPubChurch(A) {
  const { ctx, run, fx, snd, spots, react } = A, S = A.state;
  const P = () => A.pl().position;
  const inside = id => ctx.world.isIndoors(P().x, P().z, P().y) === id;
  const out = {};

  // ── the pub piano ──
  if (spots.pub) {
    const { piano:pn, darts:db, keys, line, throwAt, boardAt } = spots.pub;
    const inPub = () => inside('pub');
    const occupied = (point, end = point) => ctx.npcs?.list?.some(n => {
      const p = n.position;
      if (!p || n.hidden || n.despawned || n.onBus || Math.abs(p.y - P().y) > 1.2) return false;
      const z = Math.max(point.z, Math.min(end.z,p.z));
      return Math.hypot(p.x-point.x,p.z-z) < 0.75;
    });
    const laneFree = () => inPub() && !occupied(db,throwAt);
    fx.prop({ kind: 'piano', x: pn.x, y: 0.15, z: pn.z, bias: 0, when:inPub });
    fx.prop({ kind: 'dartboard', x: db.x, y: 1.55, z: db.z, bias: 0, when:inPub });
    fx.prop({ kind: 'oche', ...line, y:0.15, bias:-0.3, when:inPub });
    S.darts = S.darts || [];
    A.reg({ id: 'act_piano', pos: keys, when:() => inPub() && !occupied(keys), radius: 1.4, height: 1.6, priority: 2, acts: () => [{ key: 'E', label: ctx.time.paused ? 'Play the piano to a room of statues' : 'Play the piano', run: piano }] });
    // Keep the prompt in front when someone walks past the oche towards the board.
    const lane = { ...throwAt, y:0.15 };
    const aim = () => {
      lane.z = Math.min(throwAt.z, Math.max(boardAt.z, P().z - 0.25));
      return lane;
    };
    A.reg({ id: 'act_darts', pos: aim, when:laneFree, radius: 1.35, height: 1.6, priority: 2, acts: () => (ctx.time.paused
      ? [{ key: 'E', label: 'Walk up and push three darts into the treble twenty', run: cheatDarts }]
      : [{ key: 'E', label: 'Throw three darts', run: darts }]) });
    function piano() {
      const title = pick(Object.keys(SONGS)), song = SONGS[title], skill = Math.min(1, (S.piano || 0) / 5), paused = ctx.time.paused;
      run.start({ id: 'piano', spot: { ...keys, face: 'up' }, pose: 'reach', dur: null, bar: `“${title}”`, hint: 'Move to stop playing',
        onStart(s) { s.data.i = 0; s.data.nt = 0.2; s.data.wrong = 0; s.data.k = 0; },
        tick(dt, s) {
          s.data.nt -= dt; if (s.data.nt > 0) return;
          if (s.data.i >= song.length) return run.stop('done');
          const [n, beats] = song[s.data.i++]; s.data.k = s.data.i / song.length; s.data.nt = beats * 0.32;
          const bad = Math.random() > 0.72 + skill * 0.26; if (bad) s.data.wrong++;
          snd.piano(n, paused ? 0.55 : 1, bad); snd.piano(n - 12 - (s.data.i % 2 ? 0 : 5), 0.4);
          fx.emit({ kind: 'note', x: pn.x + (Math.random() - 0.5) * 1.4, y: 1.5, z: pn.z + 0.1, vx: (Math.random() - 0.5) * 0.4, vy: 0.6, life: 1.8, fade: 0.8, clock: 'real', bias: 0.3, tint: bad ? 0xff9a8a : 0xffffff });
        },
        onEnd(s, why) {
          S.piano = (S.piano || 0) + (s.data.k > 0.5 ? 1 : 0.3);
          const ratio = s.data.wrong / Math.max(1, s.data.i), good = ratio < 0.12 && s.data.k > 0.8;
          if (paused||ctx.time.paused) return A.say('You play to a room of statues: a man halfway to his pint, a laugh stopped open-mouthed. The last chord doesn\'t fade. It just stops, like everything else.', 5);
          A.bump('mood', good ? 8 : 3);
          if (s.data.k < 0.3) return A.say('You stop after a few bars. Somebody at the bar claps, slowly, ironically.', 3);
          react.notice(pn.x, pn.z, { personal:'piano', r: 15, max: 10, speakers: 3, chance: 0.9, mood: good ? 3 : -1,
            lines: good ? ['Lovely, that.', 'Play another!', 'Go on, give us "Daisy Bell"!', 'Didn\'t know you could play.', '(applause)'] : ['Give it a rest!', `Is that meant to be "${title}"?`, 'My ears!', 'Somebody tune that thing. Or them.', 'Last orders on the piano, please.'],
            memory: { text: good ? `${A.coatCap()} sat down at the piano in the Stopped Clock and played "${title}". Proper lovely. Whole pub went quiet.` : `${A.coatCap()} played the pub piano at the Stopped Clock. Badly. VERY badly. "${title}", allegedly.`, tell: good ? `${react.COAT} played the pub piano beautifully` : `${react.COAT} murdered "${title}" on the Stopped Clock piano`, valence: good ? 0.5 : -0.15, priority: good ? 'high' : 'low' } });
          A.say(good ? 'You lift your hands off the last chord. For a second nobody in the pub says anything at all.' : `${s.data.wrong} wrong notes, give or take. The piano forgives you. The pub may not.`, 4, good ? 'good' : 'info', '🎹');
          ctx.bus.emit('activity:piano', { title, good });
        } });
    }
    function darts() {
      if (!laneFree()) return;
      const skill = Math.min(1, (S.dartsPlayed || 0) / 8); const scores = [];
      run.start({ id: 'darts', spot: { ...throwAt, face: 'up' }, pose: 'throw', dur: 3.3, bar: false, hint: '', cancel: false,
        onStart: () => { S.darts = []; },
        tick(dt, s) {
          if (scores.length < 3 && occupied(db,throwAt)) return run.stop('blocked');
          const k = Math.floor(s.t / 1.05); s.frameT = (s.t % 1.05) < 0.45 ? 0 : 1;
          if (k < 3 && (s.t % 1.05) > 0.45 && scores.length === k) {
            const r = Math.random(), sc = r < 0.05 + skill * 0.15 ? 60 : r < 0.12 + skill * 0.1 ? 50 : r < 0.18 ? 0 : (1 + Math.floor(Math.random() * 20)) * (Math.random() < 0.15 ? 2 : 1);
            if(!ctx.time.paused&&scores.length===0)ctx.bus.emit('activity:leisure',{topic:'darts',version:'throw'});
            scores.push(sc); snd.whoosh();
            const hx = db.x + (sc === 0 ? (Math.random() - 0.5) * 1.4 : (Math.random() - 0.5) * 0.45), hy = 1.55 + (sc === 0 ? -0.6 : 0.35 + Math.random() * 0.35);
            fx.emit({ kind: 'dart', x: P().x + 0.2, y: P().y + 1.6, z: P().z - 0.3, life: 0.3, clock: 'real', bias: 0.2, tick: (q, d) => { q.x += (hx - q.x) * Math.min(1, d * 12); q.y += (hy - q.y) * Math.min(1, d * 12); q.z += (db.z + 0.05 - q.z) * Math.min(1, d * 12); } });
            setTimeout(() => { snd.thunk(); if (sc > 0) S.darts.push({ x: hx, y: hy }); }, 280);
          }
        },
        onEnd(s, reason) {
          if (reason === 'blocked') return A.say('Someone stepped in front of the board. Wait for them to pass.',3);
          if (reason !== 'done' || scores.length !== 3) return;
          const tot = scores.reduce((a, b) => a + b, 0); S.dartsPlayed = (S.dartsPlayed || 0) + 1; S.dartsBest = Math.max(S.dartsBest || 0, tot);
          A.say(`${scores.join(', ')}. ${tot === 180 ? 'ONE HUNDRED AND EIGHTY!' : `${tot} in all.`}${scores.includes(0) ? ' One of them is in the wall.' : ''}`, 3.5, tot >= 100 ? 'good' : 'info', '🎯');
          if (tot >= 100 || scores.includes(0)) react.notice(db.x, db.z, { personal:'leisure',r: 14, speakers: 2, lines: tot === 180 ? ['ONE HUNDRED AND EIGHTYYY!', 'Get in!', 'Buy that one a pint!'] : tot >= 100 ? ['Ton up!', 'Nice arrows.'] : ['Mind the wallpaper!', 'Those darts are for the board, love.'], mood: tot >= 100 ? 2 : 0, memory: tot === 180 ? { text: `${A.coatCap()} threw a 180 at the Stopped Clock. A 180!`, tell: `${react.COAT} threw a 180 in the pub`, valence: 0.5, priority: 'high' } : null });
        } });
    }
    function cheatDarts() {
      if (!laneFree()) return;
      run.start({ id: 'darts', spot: { ...boardAt, face: 'up' }, pose: 'reach', dur: 2.4, cancel: false, bar: 'Placing darts',
        onEnd(s, reason) {
          if (reason !== 'done') return;
          S.darts = [0, 1, 2].map((i) => ({ x: db.x - 0.06 + i * 0.06, y: 1.55 + 0.62 })); S.cheat180 = { day: ctx.time.day }; snd.thunk();
          A.say('You walk up to the board and push three darts into the treble twenty by hand. 180. Nobody will ever believe it, and that is exactly the problem.', 5, 'info', '🎯'); } });
    }
    // three darts stay in the board (drawn on the board, in front of it)
    // Older saves kept absolute hit coordinates on the previous board, 1.5 m west.
    for (let i = 0; i < 3; i++) fx.prop({ kind: 'dart', bias: 0.02,
      get x() { const x = S.darts[i]?.x ?? db.x; return x < db.x - 1 ? x + 1.5 : x; },
      get y() { return S.darts[i]?.y ?? 0; }, z: db.z + 0.02, when: () => !!S.darts[i] && inPub() });
    // a 180 nobody threw: when the world starts again, the pub notices
    ctx.bus.on('time:play', (e) => {
      if(!S.cheat180)return;
      S.cheat180=null;
      if(e?.reason==='load')return;
      const at={x:db.x,y:0,z:db.z};
      ctx.bus.emit('activity:leisure',{topic:'darts',version:'board',at});
      react.notice(db.x,db.z,{r:7,personal:'leisure',target:{position:at},lines:['Who put those there?', 'Three in the treble twenty.']});
    });
    Object.assign(out, { piano, darts });
  }

  // ── St Brendan's: candles and the bell ──
  if (spots.church) {
    const cd = spots.church.candles, rp = spots.church.rope;
    const inChurch = () => inside('church');
    // Leave enough of the aisle for the player to see both rows above
    // their shoulders, including the wick that has just caught.
    const lightAt = {x:cd.x + 0.42,z:cd.z + 1.62};
    S.candles = S.candles || [];
    const visible=()=>ctx.pixel?.xray||inChurch();
    fx.prop({ kind: 'candles', x: cd.x, y: 0.15, z: cd.z, bias: 0, when:visible });
    // lit tea-lights: flames flicker on sim time (they hold their shape in the pause), and burn for ~3 game hours
    for (let i = 0; i < 12; i++) {
      fx.prop({ kind:'flame',opt:{votive:i},x:cd.x,y:0.15,z:cd.z,bias:.05,glow:1.1,
        frame:(real,sim)=>Math.floor(sim*8+i*1.7)%6,when:()=>S.candles[i]>ctx.time.worldSeconds&&visible() });
    }
    out.votives={x:cd.x,z:cd.z,lit:()=>visible()?S.candles.filter(t=>t>ctx.time.worldSeconds).length:0};
    A.reg({ id: 'act_candles', pos: cd, when:inChurch, radius: 2, height: 1.4, priority: 2, acts: () => [{ key: 'E', label: 'Light a candle · 20p in the box', run: candle }] });
    async function candle() {
      const who = [...A.known().slice(0, 4).map((p) => ({ label: `for ${p.name}`, value: p.name })), { label: 'for the time you\'ve stopped', value: 'time' }, { label: 'for nobody in particular', value: 'none' }, { label: 'Never mind', value: null }];
      const parish=A.groups.parish,lights=parish.burning();
      who.unshift(...parish.candleChoice());
      const text='Twelve candles on a wrought-iron stand. A note beside the brass box reads “for Mum”.'+
        (lights.length?'\nBurning in memory of '+lights.join(', ')+'.':'');
      let v=await ctx.ui?.showChoice?.({title:'St Brendan’s · Votive candles',text,options:who,cancelable:true});
      let record;
      if(v==='memorial'){record=await parish.chooseName();v=record?.name}
      if (!v) return;
      const i=candleSlot(S.candles,ctx.time.worldSeconds);
      if(i<0)return A.say('All twelve candles are burning. Come back when a flame has gone out.');
      if (!ctx.time.paused && !A.pl().spend?.(0.2)) return A.say('You need 20p for the candle box.', 3);
      if (!ctx.time.paused) snd.coin();
      run.start({ id: 'candle', spot: { ...lightAt, face: 'up' }, pose: 'reach', dur: 2.4, cancel: false, bar: false, hint: '',
        onEnd(_,reason) {
          if(reason!=='done')return;
          S.candles[i] = ctx.time.worldSeconds + 3 * 3600; A.bump('mood', 6);
          parish.dedicate(record,i);
          const why = v === 'time' ? 'for all the time you have stopped, and everyone who waited through it without knowing' : v === 'none' ? 'for nobody in particular, which is to say for everybody' : `for ${v}`;
          A.say(ctx.time.paused ? `You strike the match. The flame comes up and stops, a small gold tooth. You light it ${why}. It will start burning when the world does.` : `You light a candle ${why}. The flame leans, steadies.`, 5, 'good', '🕯️');
          ctx.ui?.addNote?.(`Lit a candle at St Brendan's ${why}.`, 'activity');
          if (!ctx.time.paused) react.notice(cd.x, cd.z, { r: 12, speakers: 1, chance: 0.4, lines: ['(a small nod)', 'Bless you.'], mood: 1, memory: { text: `Saw ${react.COAT} light a candle in St Brendan's. Stood there a long while.`, valence: 0.3 } });
        } });
    }
    fx.prop({ kind: 'rope', x: rp.x, y: 0.15, z: rp.z, bias: 0, when:inChurch, frame: () => (run.cur?.def.id === 'bell' && run.cur.frameT ? 1 : 0) });
    A.reg({ id: 'act_bell', pos: { x: rp.x, y: 0.15, z: rp.z + 0.75 }, when:inChurch, radius: 1.4, height: 2, priority: 2, acts: () => [{ key: 'E', label: ctx.time.paused ? 'Pull the bell rope' : 'Ring the church bell', run: bell }] });
    function bell() {
      const paused = ctx.time.paused, night = ctx.time.hour >= 22 || ctx.time.hour < 7;
      run.start({ id: 'bell', spot: { x: rp.x, z: rp.z + 0.75, face: 'up' }, pose: 'pull', dur: 5.4, cancel: false, bar: false, hint: '',
        tick(dt, s) { const ph = s.t % 1.8; s.frameT = ph > 0.7 ? 1 : 0; const k = Math.floor(s.t / 1.8); if (ph > 0.75 && s.data.k !== k) { s.data.k = k; if (!ctx.time.paused) { snd.bell(1); ctx.player?.shake?.(0.05, 0.4); } } },
        onEnd() {
          S.bells = (S.bells || 0) + 1;
          if (paused) return A.say('You haul on the rope. It goes taut against a bell that will not swing, a ton of bronze holding its breath with everything else.', 5);
          A.bump('mood', 4);
          A.say(night ? villageText('BONG. BONG. BONG. Across Merrowby, lights come on in bedroom windows.') : 'BONG. BONG. BONG. The sound rolls out over the roofs and the gulls go up all at once.', 4.5, 'info', '🔔');
          react.notice(rp.x, rp.z, { personal:'bells', r: 140, max: 14, speakers: 4, chance: 0.6, mood: night ? -2 : 0,
            lines: night ? ['Who is ringing the bell at this hour?!', 'Some of us have work in the morning!', 'Is it a wedding? At midnight?'] : ['Is that St Brendan\'s?', 'Bit early for a wedding.', 'Who\'s on the bell? Vicar\'ll go spare.', 'Is it Sunday already?'],
            memory: { text: night ? 'Somebody rang St Brendan\'s bell in the middle of the night. Woke the whole street.' : `Somebody rang St Brendan's bell at ${ctx.time.clockString()} on a ${ctx.time.weekday}. No service on, nothing.`, tell: night ? 'someone rang the church bell in the night' : 'someone rang the church bell for no reason', valence: night ? -0.3 : 0, about: [] } });
          ctx.bus.emit('activity:bell', { night });
        } });
    }
    Object.assign(out, { candle, bell });
  }
  return out;
}
