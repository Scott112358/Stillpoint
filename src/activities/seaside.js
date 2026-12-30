// The seafront: a 99 from the Ices kiosk (and the gull that wants it), the coin-op telescope, skimming stones
// off the sea wall, fishing off the end of the pier, the claw machine on the pier head.
// Water, fish and gulls are the world's: in the pause a skimmed stone hangs over the sea a few metres out,
// the float sits on glass, and the gulls stop mid-swoop.
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export function installSeaside(A) {
  const { ctx, run, fx, snd, spots, react } = A, S = A.state, L = ctx.layout;
  const P = () => A.pl().position;

  // ── ice cream (and the gull) ──
  const ices = spots.ices;
  // No seller, no 99 (like the shops): someone on shift at the kiosk (job place '@ices'; npc/staffspot.js stands
  // them beside the hatch) within a few metres of it. Hours 10:00–19:00. Paused: only with the seller frozen there.
  const shut = () => ctx.time.hour < 10 || ctx.time.hour >= 19;
  const seller = () => (ctx.npcs?.list || []).find(n =>
    n.work === '@ices' && n.goalBlock?.kind === 'work' && !n.hidden && !n.extHidden &&
    !n.life?.dead && !n.despawned && !n.talkingToPlayer && n.position &&
    Math.hypot(n.position.x - ices.x, n.position.z - ices.z) < 4) || null;
  function nobody() {
    if (shut()) return A.say(`The Ices hatch is shut. A hand-written sign: BACK AT 10, WEATHER PERMITTING.${ctx.time.paused ? ' The freezer is locked, stopped world or not.' : ''}`, 3.5);
    return A.say(ctx.time.paused ? 'The hatch is open and the freezer hums, but there is nobody to leave the money with. You leave the 99s where they are.' : 'The hatch is open, the freezer hums, and nobody is there. A card on the counter: BACK IN 5 MINS.', 4);
  }
  function iceCream() {
    const paused = ctx.time.paused, who = seller();
    if (shut() || !who) return nobody();
    // The kiosk is worked for its own takings. There is no shop account
    // or hourly wage. A gull can steal a paid cone, never another charge.
    if (ctx.econ?.account?.(who.id)?.kind !== 'npc') return nobody();
    if (ctx.econ.pay('player',who.id,2.5,'Ices · 99 with a flake') !== 2.5)
      return A.say('A 99 is £2.50. You have not got £2.50.', 3);
    if (paused) A.say(`${who.first || 'The seller'} is mid-yawn by the hatch. You pour your own 99, push in the flake, and leave £2.50 by the till.`, 4);
    else { snd.coin(); A.say('"One 99, flake in. Mind the gulls, love."', 3); }
    let steal = !paused && P().z > L.PROMENADE.z0 + 2 && (S.forceGull || Math.random() < 0.38); S.forceGull = false; let gull = null;
    run.start({ id: 'icecream', spot: { x: ices.x, z: ices.z + 0.6, face: 'down' }, pose: 'lick', dur: 7, bar: false, hint: '',
      tick(dt, s) {
        if (steal && !gull && s.t > 2.4 && !ctx.time.paused) {
          snd.squawk(); const p = P();
          gull = fx.emit({ kind: 'gull', x: p.x - 9, y: 6, z: p.z - 6, fps: 9, life: 4, bias: 0.4, tick: (q, d) => {
            const tx = q.got ? p.x + 14 : p.x + 0.1, ty = q.got ? 9 : p.y + 1.7, tz = q.got ? p.z + 9 : p.z + 0.05, k = q.got ? 1.4 : 3.2;
            q.vx += ((tx - q.x) * k - q.vx) * Math.min(1, d * 4); q.vy += ((ty - q.y) * k - q.vy) * Math.min(1, d * 4); q.vz += ((tz - q.z) * k - q.vz) * Math.min(1, d * 4);
            if (!q.got && Math.hypot(q.x - p.x, q.y - p.y - 1.7, q.z - p.z) < 0.6) { ctx.bus.emit('activity:leisure',{topic:'seaside',version:'gull'}); q.got = true; s.pose = 'hold'; snd.squawk(); s.data.stolen = true; q.ice = fx.emit({ kind: 'ice', x: q.x, y: q.y - 0.2, z: q.z, life: 4, bias: 0.39, tick: (i) => { i.x = q.x; i.y = q.y - 0.25; i.z = q.z; } }); }
          } });
        }
        if (s.data.stolen && !s.data.told) { s.data.told = 1; react.notice(P().x, P().z, { personal:'leisure',r: 16, speakers: 2, lines: ['Ha! Clean off the cone!', 'Every time. Every single time.', 'They\'ll have your eyes out, those gulls.', 'Oh, love. Oh no.'], mood: 1, memory: { text: `Watched a gull nick ${react.COAT}'s ice cream right out of their hand on the prom. Best thing I've seen all week.`, tell: `a gull nicked ${react.COAT}'s 99 on the prom`, valence: 0.25 } }); }
      },
      onEnd(s) {
        if (s.data.stolen) { A.bump('mood', -2); A.bump('hunger', 3); S.gullThefts = (S.gullThefts || 0) + 1; return A.say('A gull takes your 99 clean off the cone and is gone over the railings. Nobody saw. Everybody saw.', 4.5, 'warn', '🍦'); }
        A.bump('mood', 10); A.bump('hunger', 8); A.say(paused ? 'It does not melt. Not a drip. The best ice cream of your life, and the slowest.' : pick(['Soft, cold, the flake going soft at the edges. The taste of every summer at once.', 'You eat it looking at the sea. It drips on your sleeve. Worth it.']), 4, 'good', '🍦');
        ctx.bus.emit('player:eat', { item: { id: 'icecream', name: '99 with a flake' } });
      } });
  }
  A.reg({ id: 'act_ices', pos: { x: ices.x, y: 0.15, z: ices.z }, radius: 2.4, height: 3, priority: 2, acts: () => [shut() ? { key: 'E', label: 'Ices · closed till 10:00', run: nobody } : !seller() ? { key: 'E', label: 'No one at the kiosk', run: nobody } : { key: 'E', label: ctx.time.paused ? 'Pour yourself a 99 (leave £2.50)' : 'Buy a 99 · £2.50', run: iceCream }] });

  // chips on the prom: the gulls gather (bus event from player.eat)
  ctx.bus.on('player:eat', (e) => {
    const id = e?.item?.id; if (!['chips', 'fish_chips', 'sausage_roll', 'pastry'].includes(id) || ctx.time.paused) return;
    const p = P(); if (p.z < L.PROMENADE.z0 - 6) return;
    snd.squawk(); A.say('Gulls arrive from nowhere and hang over you, screaming opinions about your lunch.', 3.5);
    for (let i = 0; i < 4; i++) { const a = i * 1.57, r = 1.8 + i * 0.3; fx.emit({ kind: 'gull', x: p.x + Math.cos(a) * 8, y: 5, z: p.z + Math.sin(a) * 8, fps: 8 + i, life: 6, bias: 0.4, tick: (q, d) => { q.ang = (q.ang ?? a) + d * (1.6 + i * 0.2); const tx = p.x + Math.cos(q.ang) * r, tz = p.z + Math.sin(q.ang) * r * 0.7, ty = q.life < 1.5 ? 10 : 3 + i * 0.3; q.vx = (tx - q.x) * 3; q.vz = (tz - q.z) * 3; q.vy = (ty - q.y) * 2; } }); }
  });

  // ── telescope ──
  for (const [i, t] of spots.telescopes.entries()) {
    fx.prop({ kind: 'telescope', x: t.x, y: 0.15, z: t.z, bias: 0 });
    A.reg({ id: `act_telescope_${i}`, pos: { x: t.x, y: 0.15, z: t.z - 0.9 }, radius: 1.7, height: 1.6, priority: 2, acts: () => [{ key: 'E', label: ctx.time.paused ? 'Look through the telescope (it\'s free when nobody\'s counting)' : 'Look through the telescope · 20p', run: () => telescope(t) }] });
  }
  async function telescope(t) {
    if (!ctx.time.paused && !A.pl().spend?.(0.2)) return A.say('It takes 20p. You have pockets full of nothing.', 3);
    if (!ctx.time.paused) snd.coin();
    const look = { x: t.x + 6, y: 0, z: t.z + 46 };
    const s = run.start({ id: 'telescope', spot: { x: t.x, z: t.z - 0.75, face: 'down' }, pose: 'hold', dur: 7.5, cancel: true, hint: '' }); if (!s) return;
    const z0 = ctx.pixel?.zoom; if (ctx.pixel?.setZoom && z0) ctx.pixel.setZoom(z0 + 1);
    run.scope(true);
    const cin = A.pl().cinematic?.([{ pos: 'player', look, dur: 1.6 }, { pos: 'player', look, dur: 4.8 }, { pos: 'player', look: 'player', dur: 0.8 }], { lock: false, letterbox: false });
    const boats = ctx.life?.boats; const ferry = boats?.ferry; const fd = ferry ? Math.hypot(ferry.x - look.x, ferry.z - look.z) : 1e9;
    setTimeout(() => A.say(ctx.time.paused ? pick(['A wave out by the buoy has stood up and stayed there, a green glass wall with the light coming through it.', 'Gulls nailed to the sky. A trawler\'s wake stopped in a white V. Nobody will ever see this but you.']) : fd < 160 ? 'The ferry, close enough to read: SPIRIT OF BRYNCOED. Someone on deck is waving at nobody, or at you.' : pick(['A seal! Or a buoy. No, a seal. It looks at you, unimpressed.', 'Far out, a trawler with a cloud of gulls behind it like a bridal train.', 'The horizon, perfectly level, and a sailing boat trying very hard.', 'A man on the pier, fishing. He has caught a carrier bag. He is delighted anyway.']), 5), 1700);
    await Promise.race([cin, s.done]);
    run.scope(false); if (ctx.pixel?.setZoom && z0) ctx.pixel.setZoom(z0);
    if (run.cur === s) run.stop('done'); A.pl().skipCinematic?.();
    S.telescope = (S.telescope || 0) + 1;
  }

  // ── skimming stones off the sea wall ──
  const rail = spots.seaRail, pier = spots.pier;
  const skimPos = { x: 0, y: 0.15, z: rail.z - 0.5 };
  A.reg({ id: 'act_skim', priority: 1, radius: 1.6, height: 1.2,
    pos: () => { const p = P(); skimPos.x = Math.max(rail.x0, Math.min(rail.x1, p.x)); return skimPos; },
    when: () => { const p = P(); return p.z > rail.z - 2.4 && p.z < rail.z + 0.3 && (p.x < pier.x0 - 3 || p.x > pier.x1 + 3) && !spots.telescopes.some((t) => Math.abs(t.x - p.x) < 2.2) && Math.abs(p.x - spots.ices.x) > 4; },
    acts: () => [{ key: 'E', label: ctx.time.paused ? 'Throw a stone at the stopped sea' : 'Skim a stone', run: skim }] });
  function skim() {
    const p = P(); const skill = Math.min(1, (S.skims || 0) / 12);
    const hops = ctx.time.paused ? 4 + Math.floor(Math.random() * 4) : Math.max(0, Math.floor(Math.random() * (3 + skill * 6) + Math.random() * 2));
    run.start({ id: 'skim', spot: { x: p.x, z: rail.z - 0.2, face: 'down' }, pose: 'throw', dur: 1.3, cancel: false, hint: '',
      tick(dt, s) {
        s.frameT = s.t < 0.45 ? 0 : 1;
        if (s.t > 0.45 && !s.data.thrown) {
          s.data.thrown = true; snd.whoosh(); const q = P(); let left = hops, n = 0;
          fx.emit({ kind: 'stone', x: q.x + 0.3, y: q.y + 1.3, z: q.z + 0.3, vx: (Math.random() - 0.5) * 1.2, vy: 2.2, vz: 9.5, g: 9.8, life: 12, clock: 'reach', reach: 3, floor: 0.05, bias: 0.2, glint: true,
            onLand: (st) => {
              if (left > 0) { left--; n++; st.vy = Math.abs(st.vy) * 0.62 + 0.4; st.vz *= 0.8; snd.plip(Math.max(0.3, left / 6)); fx.emit({ kind: 'ring', opt: { r: 3 }, x: st.x, y: 0.02, z: st.z, life: 1.2, bias: -0.05, frame: 0 }); fx.emit({ kind: 'ring', opt: { r: 6 }, x: st.x, y: 0.02, z: st.z, life: 0.8, bias: -0.05 }); }
              else { st.life = 0; snd.plop(); fx.emit({ kind: 'ring', opt: { r: 5 }, x: st.x, y: 0.02, z: st.z, life: 1.5, bias: -0.05 }); report(n, st); }
            } });
        }
      } });
    if (ctx.time.paused) A.say('The stone leaves your hand, travels as far as your arm carries it, and stops. It hangs over the water, a small grey planet. It will skip when the world does.', 5);
  }
  function report(n, st) {
    if(n>0)ctx.bus.emit('activity:leisure',{topic:'seaside',version:'stone',at:{x:st.x,y:st.y,z:st.z}});
    S.skims = (S.skims || 0) + 1; const best = S.skimBest || 0; if (n > best) S.skimBest = n;
    const msg = n === 0 ? pick(['Plop. Straight in, like a pebble does.', 'It goes in with a sound like a disappointed frog.']) : `${n} skip${n === 1 ? '' : 's'}!${n > best && best > 0 ? ' A personal best.' : ''}${n >= 7 ? ' The sea itself looks impressed.' : ''}`;
    A.say(msg, 3, n >= 5 ? 'good' : 'info', '🪨'); A.bump('mood', n >= 5 ? 4 : 1);
    if(n>=6)react.notice(st.x,st.z,{personal:'leisure',target:{position:st},r:7,lines:['Did you see that?', 'Lovely skip!']});
  }

  // ── fishing off the pier head ──
  const pf = spots.pierFish; const fishPos = { x: 0, y: pf.y, z: pf.z };
  A.reg({ id: 'act_fish', priority: 1, radius: 1.6, height: 1.2,
    pos: () => { fishPos.x = Math.max(pf.x0, Math.min(pf.x1, P().x)); return fishPos; },
    when: () => { const p = P(); return p.z > pf.z - 2.2 && p.x > pf.x0 - 1 && p.x < pf.x1 + 1 && p.y > 1; },
    acts: () => [{ key: 'E', label: S.fishedOnce ? 'Fish off the pier' : 'Fish off the pier (someone left a rod)', run: fish }] });
  function fish() {
    if (!S.fishedOnce) A.say('A rod and a bait tin on the bench, with a note: BACK IN 5 MINS. The note is from 1994. You borrow it.', 4.5);
    S.fishedOnce = true;
    run.start({ id: 'fish', spot: { x: Math.max(pf.x0, Math.min(pf.x1, P().x)), z: pf.z, face: 'down' }, pose: 'hold', dur: null, bar: false, hint: 'Move to reel in',
      onStart(s) { s.data.wait = 4 + Math.random() * 9; s.data.bite = -1; snd.whoosh(); setTimeout(() => snd.plop(), 500); },
      tick(dt, s) {
        const sd = ctx.time.simDt;
        if (ctx.time.paused && !s.data.told) { s.data.told = 1; A.say('Nothing bites in a stopped sea. The float sits on the water like a bead on a glass table.', 4); }
        if (s.data.bite < 0) { s.data.wait -= sd; if (s.data.wait <= 0) { s.data.bite = 0; snd.plop(); fx.emit({ kind: 'ring', opt: { r: 4 }, x: P().x + 1.25, y: 0.02, z: P().z + 2.2, life: 0.8, bias: -0.05 }); } }
        else { s.data.bite += sd; if (s.data.bite > 1.3) run.stop('caught'); }
      },
      onEnd(s, why) {
        if (why !== 'caught') return A.say(s.data.bite >= 0 ? 'You strike too late. Something laughs at you from under the pier.' : 'You reel in an empty hook. The bait tin is still mostly bait.', 3);
        const r = Math.random(), skill = Math.min(0.15, (S.fish || 0) * 0.02);
        const what = r < 0.5 + skill ? 'mackerel' : r < 0.66 + skill ? 'crab' : r < 0.78 ? 'boot' : 'none';
        S.fish = (S.fish || 0) + 1; const p = P();
        ctx.bus.emit('activity:leisure',{topic:'fishing',version:what});
        if (what !== 'none') fx.emit({ kind: 'fish', opt: { kind: what }, x: p.x, y: p.y + 2.3, z: p.z + 0.05, vy: 0.15, life: 2.2, clock: 'real', bias: 0.3 });
        if (what === 'mackerel') {
          A.pl().inventory?.add?.({ id: 'mackerel', name: 'Mackerel', icon: '🐟', desc: 'Striped like a tiger, fresh off the pier. Cook it at home: the hob in Flat 3.', use(c) { c.ui?.toast?.('Raw. Take it home and cook it.', { secs: 2.5 }); } });
          A.bump('mood', 8); A.say('A mackerel! Striped like a tiger, slapping the deck. Dinner, if you can get it home.', 4, 'good', '🐟');
          react.notice(p.x, p.z, { personal:'leisure',r: 14, lines: ['Nice one!', 'Mackerel\'s running, then.', 'Beginner\'s luck, that.'], mood: 1, memory: { text: `Saw ${react.COAT} land a mackerel off the end of the pier.`, valence: 0.25 } });
        } else if (what === 'crab') { A.bump('mood', 4); A.say('A crab, furious about the whole business. You let him go. He goes sideways, still furious.', 4, 'info', '🦀'); }
        else if (what === 'boot') { A.bump('mood', 2); A.say('A wellington, size nine, full of sea. You put it back for whoever is missing it.', 4, 'info', '🥾'); }
        else A.say('It gets away at the last second: a flash of silver and a ripple that looks a lot like a shrug.', 3.5);
      } });
  }

  // ── the claw machine ──
  const cl = spots.claw;
  fx.prop({ kind: 'claw', x: cl.x, y: cl.y, z: cl.z, bias: 0, frame: (real) => Math.floor(real * 3) % 2 });
  A.reg({ id: 'act_claw', pos: { x: cl.x, y: cl.y, z: cl.z + 0.9 }, radius: 1.6, height: 2.2, priority: 2, acts: () => (ctx.time.paused
    ? [{ key: 'E', label: 'Reach through the hatch and take a prize (leave £1)', run: () => claw(true) }]
    : [{ key: 'E', label: 'Play the claw machine · £1', run: () => claw(false) }]) });
  const PRIZES = [['plush_gull', 'Plush gull', '🐦', 'A plush gull with a felt chip in its beak. Accurate.'], ['plush_crab', 'Plush crab', '🦀', 'Bright red, sewn-on eyes, smells faintly of arcade.'], ['plush_seal', 'Plush seal', '🦭', 'Small, round, judgemental. You love it.']];
  function claw(paused) {
    if (!A.pl().spend?.(1)) return A.say('A pound a go. You have not got a pound.', 3);
    if (!paused) snd.coin();
    const win = paused || Math.random() < 0.16 + Math.min(0.3, (S.clawTries || 0) * 0.04);
    run.start({ id: 'claw', spot: { x: cl.x + 0.8, z: cl.z + 0.75, face: 'up' }, pose: 'reach', dur: paused ? 2 : 5, bar: paused ? 'Reaching in' : 'The claw descends',
      onStart: () => { if (!paused) snd.whirr(4); },
      onEnd(s, why) {
        if (why !== 'done') return;
        S.clawTries = win ? 0 : (S.clawTries || 0) + 1;
        if (!win) return A.say(pick(['The claw grips a seal by the ear, lifts it, considers, and drops it. Of course.', 'Close! It brushes a gull and lets go, the way they always do.', 'The claw closes on nothing with great confidence.']), 3.5);
        const [id, name, icon, desc] = pick(PRIZES); A.pl().inventory?.add?.({ id, name, icon, desc });
        fx.emit({ kind: 'sparkle', x: cl.x, y: cl.y + 1.4, z: cl.z + 0.6, vy: 0.5, life: 1.2, clock: 'real', bias: 0.3 });
        A.bump('mood', paused ? 3 : 9);
        A.say(paused ? `You open the little hatch, reach past the frozen claw and take a ${name.toLowerCase()}. You leave a pound on the glass. It still feels like cheating.` : `The claw holds! A ${name.toLowerCase()} drops down the chute. You have never won anything before.`, 4.5, 'good', icon);
        if (!paused)ctx.bus.emit('activity:leisure',{topic:'arcade',version:'claw'});
        if (!paused) react.notice(cl.x, cl.z, { personal:'leisure',r: 12, lines: ['No way, it actually works?', 'Fixed, those are. You got lucky.'], memory: { text: `Saw ${react.COAT} actually win on the claw machine on the pier.`, valence: 0.2 } });
      } });
  }
  return { iceCream, telescope, skim, fish, claw };
}
