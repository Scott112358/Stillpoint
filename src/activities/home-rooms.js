// Flat 3 upstairs: shower (over the bath), bath, basin + mirror, the loo, and bed. Replaces world/homelife.js's
// plain 'home_bath' and 'home_bed' prompts with versions you can see happen (same ids, so nothing doubles up).
// Sleep goes through player.rest (time.timeScale while running; time.liveWhilePaused while stopped), so sleeping
// in the stillness rests the body and adds LIVED time, never AGE: the same rule as story/stillness.js.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SHOWER = ['Hot water, the radio murmuring through the floor. You come out pink and new.', 'You stand under it until the mirror is gone. Best five minutes of the day.', 'The shower over the bath does its best. The curtain clings to you, as is traditional.'];

export function installHomeRooms(A) {
  const { ctx, run, fx, snd, spots } = A, h = spots.home, S = A.state;
  const life = () => ctx.world?.home?.life;
  if (!h.bath) return;
  ctx.interact.unregister?.('home_bath'); ctx.interact.unregister?.('home_bed');

  // ── shower ──
  function shower() {
    const pausedAtStart = ctx.time.paused;
    const s = run.start({
      id: 'shower', spot: { ...h.bathAt, face: 'down' }, hidePlayer: true, dur: pausedAtStart ? 6 : 8, bar: pausedAtStart ? 'Showering in the stillness' : 'Showering',
      onStart(s) {
        s.data.acc = 0; s.data.st = 0;
        if (pausedAtStart) for (let i = 0; i < 70; i++) dropAt(h.showerHead.y - Math.random() * (h.showerHead.y - h.bath.y));
        A.say(pausedAtStart ? 'You turn the shower on. The water is already there: a curtain of beads that stopped falling the moment you did. They burst cold against your skin, one at a time.' : 'You turn on the shower and pull the curtain round.', 4);
      },
      tick(dt, s) {
        const sd = ctx.time.simDt;
        s.data.acc += sd * 80; while (s.data.acc > 1) { s.data.acc--; dropAt(h.showerHead.y); }
        s.data.st += sd * 2.2; while (s.data.st > 1) { s.data.st--; fx.emit({ kind: 'puff', opt: { r: 2 + (Math.random() * 3 | 0) }, x: h.bath.x + (Math.random() - 0.5) * 1.6, y: h.bath.y + 1.3 + Math.random() * 0.6, z: h.bath.z - 0.2, vx: (Math.random() - 0.5) * 0.3, vy: 0.3, life: 3.5, fade: 1.8, tag: 'steam', bias: -0.02 }); }
        if (ctx.time.paused && !pausedAtStart && !s.data.told) { s.data.told = 1; A.say('Mid-shower, the water stops. Every drop hangs where it was, a bead curtain glinting round you. You stand in it, dripping on your own time.', 5); }
      },
      onEnd(s, why) {
        if (why !== 'done') return A.say('You give up halfway and reach for a towel.', 2.5);
        const p = pausedAtStart || ctx.time.paused;
        A.bump('energy', p ? 5 : 9); A.bump('mood', p ? 7 : 12); S.freshUntil = ctx.time.worldSeconds + 14 * 3600;
        if (p) ctx.time.liveWhilePaused(600);
        A.say(p ? 'You towel off among a thousand hanging drops. When the world starts again it will rain, very briefly, in your bathroom.' : pick(SHOWER), 5, 'good', '🚿');
        ctx.bus.emit('activity:shower', { paused: p });
      },
    });
    return s;
  }
  function dropAt(y) {
    fx.emit({ kind: 'drop', x: (h.showerHead.x + h.bathAt.x) / 2 + (Math.random() - 0.5) * 0.75, y, z: h.showerHead.z + 0.05 + Math.random() * 0.5, vy: -2, g: 9.8, life: 3, floor: h.bath.y + 0.05, tag: 'water', bias: 0.8,
      frame: () => (ctx.time.paused ? 1 : 0), glint: Math.random() < 0.15,
      onLand: (p) => { p.life = 0; if (Math.random() < 0.18) fx.emit({ kind: 'ring', opt: { r: 2 }, x: p.x, y: p.y, z: p.z, life: 0.3, bias: -0.02, tag: 'water' }); } });
  }

  // ── bath (the old long soak, now steamy) ──
  async function bath() {
    for (let i = 0; i < 14; i++) fx.emit({ kind: 'puff', opt: { r: 3 + (i % 3) }, x: h.bath.x + (Math.random() - 0.5) * 1.4, y: h.bath.y + 0.3 + Math.random() * 0.6, z: h.bath.z + 0.3, vy: 0.25, life: 5, fade: 2, alpha: 0.8, tag: 'steam' });
    const soaked = await life()?.spend?.(0.75, { mood: 12, energy: 4, icon: '🛁', msg: ctx.time.paused ? 'The water stays exactly as hot as you poured it. It is the best bath of your life.' : 'A long hot bath, the radio on, the window steamed. You emerge a new person, or at least a pinker one.' });
    if (soaked) ctx.bus.emit('activity:shower', { bath: true });
  }

  // ── basin + mirror ──
  function mirror() {
    run.start({ id: 'mirror', spot: { ...h.basinAt, face: 'up' }, pose: 'reach', dur: 1.2, cancel: false, onEnd: () => setTimeout(reflect, 50) });
  }
  async function reflect() {
    const T = ctx.time, age = Math.floor(T.ageYears), lived = T.livedSeconds - T.ageSeconds;
    const extra = lived > 3600 ? ` and ${ctx.time.constructor.formatDuration ? ctx.time.constructor.formatDuration(lived) : Math.round(lived / 3600) + 'h'}` : '';
    const text = T.paused ? `The mirror holds the room perfectly still. Only you move in it. Your face says ${age}${extra}.`
      : lived > 86400 * 30 ? `Someone ${age} looks back at you. Their eyes are older than that: ${age}${extra}. You try a smile. It almost fits.`
      : lived > 3600 * 6 ? `${age}, says the face. ${age}${extra}, says something behind the eyes.` : `${age}, a bit tired around the eyes. ${S.freshUntil > T.worldSeconds ? 'Clean, at least.' : 'Could do with a wash.'}`;
    const v = await ctx.ui?.showChoice?.({ title: 'The bathroom mirror', text, options: [{label:'Look closer',value:'mirror',hint:'Compare portraits, trim or shave'}, { label: 'Restyle yourself', value: 'style', hint: 'hair, clothes, the lot' }, { label: 'Wash your face', value: 'wash' }, { label: 'Leave it', value: null }], cancelable: true });
    if(v==='mirror')ctx.ui?.openWardrobe?.({mirrorOpen:true});
    else if (v === 'style') { if (ctx.ui?.openWardrobe) ctx.ui.openWardrobe(); else if (ctx.ui?.openCreator) ctx.ui.openCreator({ mode: 'wardrobe', initial: ctx.player?.appearance }).then((l) => l && ctx.player?.setAppearance?.(l)); }
    else if (v === 'wash') washFace();
  }
  function washFace() {
    run.start({ id: 'wash', spot: { ...h.basinAt, face: 'up' }, pose: 'reach', dur: 2.5, bar: 'Washing your face',
      tick: (dt, s) => { if (Math.random() < ctx.time.simDt * 6) fx.emit({ kind: 'drop', x: h.basin.x + (Math.random() - 0.5) * 0.3, y: h.basin.y + 0.3, z: h.basin.z + 0.1, vy: -1, g: 6, floor: h.basin.y - 0.1, life: 1, tag: 'water' }); },
      onEnd: (s, why) => { if (why === 'done') { A.bump('mood', 3); A.bump('energy', 2); A.say(ctx.time.paused ? 'The tap gives you exactly one handful of water, already poured. Cold enough to wake the dead.' : 'Cold water, twice. Better.', 3, 'good', '💧'); } } });
  }

  // ── the loo ──
  async function loo() {
    const s = run.start({ id: 'loo', spot: { ...h.toiletAt, face: 'up' }, hidePlayer: true, dur: null, cancel: false }); if (!s) return;
    try {
      await ctx.ui?.fade?.(true, 0.5);
      await A.wait(900); if (!ctx.time.paused) snd.flush(); await A.wait(1500);
      A.bump('mood', 2);
    } finally { run.stop('done'); await ctx.ui?.fade?.(false, 0.6); }
    A.say(ctx.time.paused ? 'You pull the chain. The cistern does not refill. You will think about that later, at an inconvenient moment.' : pick(['You wash your hands. Of course you do.', 'The cistern refills with the sound of a small waterfall in a cave.', 'There is a copy of Puzzler from 2019 in here. Nine down is still "OTTER".']), 3.5);
  }

  // ── bed ──
  function sleepHours() { const hr = ctx.time.hour; if (hr >= 19) return 24 - hr + 7; if (hr < 6) return 7 - hr; return 19 - hr; }
  async function sleep(lie) {
    const p = ctx.player; if (!p?.rest) return life()?.spend?.(8, { sleep: true });
    const paused = ctx.time.paused, hours = lie ? 2 : paused ? 8 : sleepHours();
    const s = run.start({ id: 'sleep', spot: { ...h.bedSide, face: 'down' }, pose: 'sleep', dur: null, cancel: false, hint: '',
      tick: (dt, s2) => { s2.data.z = (s2.data.z || 0) + dt; if (s2.data.z > 0.9) { s2.data.z = 0; fx.emit({ kind: 'zzz', x: h.bed.x - 0.6, y: h.bed.y + 0.9, z: h.bed.z, vx: 0.25, vy: 0.45, life: 2.6, fade: 1, clock: 'real', bias: 0.2, tag: 'zzz' }); } } });
    if (!s) return;
    run.veil(!paused && !lie);
    const cat = ctx.world?.home?.cat;
    try { if (!lie && !paused) cat?.joinBed?.(); } catch {}
    const startDay = ctx.time.day;
    try { if (!(await p.rest(hours, { sleep: !lie, noFade: true, message: false }))) return; }
    finally { run.veil(false); run.stop('done'); }
    if (lie) return A.say(paused ? 'You lie on the covers and watch a dust mote that will not fall.' : 'You lie down for a bit. The traffic outside sounds like the sea.', 4);
    if (paused) A.say(`You sleep inside the stopped world. Eight hours pass for you and not one second for anyone else. LIVED goes up. AGE does not.`, 6, 'warn', '🌙');
    else { const hr = ctx.time.hour, morning = hr >= 5 && hr < 11; A.say(`${ctx.time.clockString()}${ctx.time.day !== startDay ? `, ${ctx.time.weekday}` : ''}. ${morning ? 'Gulls, a milk float, the radiator ticking. You wake properly rested.' : hr >= 21 || hr < 5 ? 'Still dark. The street lamps buzz. You wake rested anyway, and lie listening to the sea.' : 'The afternoon has gone soft and gold while you slept.'}`, 5, 'good', morning ? '☀️' : '🌙'); }
    ctx.bus.emit('activity:slept', { hours, paused });
  }

  // the shower fittings over the bath (pixel)
  const inShower = () => run.cur?.def.id === 'shower';
  fx.prop({ kind: 'showerhead', x: h.showerHead.x, y: h.bathAt.y, z: h.showerHead.z - 0.08, bias: 0.01, when: () => A.atHome() && ctx.player.position.y > 2.4 });
  fx.prop({ kind: 'curtain', x: h.bath.x, y: h.bathAt.y, z: h.bath.z + 0.4, bias: 0.45, when: inShower });
  const gate = (level) => () => A.homeFree(level);
  A.reg({ id: 'home_bath', pos: h.bathAt, radius: 1.7, height: 1.2, priority: 2, when: gate(1), acts: () => [
    { key: 'E', label: ctx.time.paused ? 'Shower in the hanging water' : 'Take a shower', run: shower },
    { key: 'F', label: ctx.time.paused ? 'Have a bath in the stillness' : 'Have a bath', run: bath },
  ] });
  A.reg({ id: 'home_basin', pos: h.basinAt, radius: 1.3, height: 1.4, priority: 2, when: gate(1), acts: () => [
    { key: 'E', label: 'Look in the mirror', run: mirror }, { key: 'F', label: 'Wash your face', run: washFace },
  ] });
  A.reg({ id: 'home_loo', pos: h.toiletAt, radius: 1.1, height: 1.0, priority: 2, when: gate(1), acts: () => [{ key: 'E', label: 'Use the loo', run: loo }] });
  A.reg({ id: 'home_bed', pos: h.bedSide, radius: 1.9, height: 1.2, priority: 2, when: gate(1), acts: () => [...(ctx.time.paused
    ? [{ key: 'E', label: 'Sleep inside the pause', run: () => sleep(false) }, { key: 'F', label: 'Lie down in the stillness', run: () => sleep(true) }]
    : [{ key: 'E', label: ctx.time.hour >= 6 && ctx.time.hour < 19 ? 'Sleep until evening' : 'Sleep until morning', run: () => sleep(false) }, { key: 'F', label: 'Lie down a while', run: () => sleep(true) }]),
    ...(life()?.stroke?.('G') || [])] });
  return { shower, sleep, mirror, loo, washFace };
}
