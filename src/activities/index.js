import { villageText } from '../core/village-name.js';
// STILLPOINT — activities: everyday things you can walk up to and do (shower, cook, sleep, phone boxes, the
// pier, the pub piano...). Built on the existing interaction registry (ctx.interact) and the player API; it
// registers its own E/F/G prompts and replaces three of world/homelife.js's plain home prompts with visible ones.
// Init AFTER the pixel module (main.js), so its per-frame sprite draws land after the pixel view's beginFrame.
// See NOTES-activities.md.
import { makeRunner } from './runner.js';
import { makeFx } from './fx.js';
import { makeSound } from './sound.js';
import { makeReact } from './react.js';
import { makeNews } from './news.js';
import { findSpots } from './spots.js';
import { installHomeRooms } from './home-rooms.js';
import { installKitchen } from './home-kitchen.js';
import { installPhoneBoxes } from './phonebox.js';
import { installNeighbourhood } from './neighbourhood.js';
import { installSeaside } from './seaside.js';
import { installTown } from './town.js';
import { installPubChurch } from './pubchurch.js';
import { installParish } from './parish.js';
import { installRailway } from './railway.js';
import { installPublicDesks } from './public-desks.js';
import { makeDiary } from '../town/diary.js'; // The Merrowby Diary (DIARY builder; self-contained, saved inside this module's save)
import { createDiaryUI, openDiary } from '../ui/diary.js';
import { installThoughtUI } from '../ui/thought.js'; // quick thought card + the deep read (ui.showThought)
import { paintPlayerActs, paintSleeper } from '../pixel/art/people-acts.js';

const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

export async function init(ctx) {
  const updates = [];
  const A = { ctx, state: {}, groups: {} };
  A.pl = () => ctx.player;
  A.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  A.onUpdate = (fn) => updates.push(fn);
  A.say = (text, secs = 4, kind = 'info', icon) => { if (ctx.ui?.toast) ctx.ui.toast(text, { kind, icon, secs }); else ctx.ui?.subtitle?.(text, secs); };
  A.bump = (k, v) => { const s = ctx.player?.stats; if (s && s[k] != null) s[k] = Math.max(0, Math.min(100, s[k] + v)); };
  A.coatCap = () => 'The stranger';
  A.fx = makeFx(ctx); A.snd = makeSound(ctx); A.react = makeReact(ctx); A.run = makeRunner(ctx, A);
  A.spots = findSpots(ctx);
  const { run, fx } = A;
  // the diary comes first: the Gazette reads yesterday's entry from ctx.diary
  try { ctx.diary = makeDiary(ctx, A); A.diary = ctx.diary; A.diaryUI = createDiaryUI(ctx, ctx.diary); installThoughtUI(ctx); } catch (e) { console.error('[activities] diary failed', e); }
  A.news = makeNews(A);

  A.placeName = (at) => {
    if (!at || !Number.isFinite(at.x)) return 'town';
    let best = null, bd = 60;
    for (const e of ctx.world?.enterables || []) { const d = Math.hypot(e.door.x - at.x, e.door.z - at.z); if (d < bd) { bd = d; best = e.name; } }
    for (const p of ctx.layout.PLACES) { const d = Math.hypot(p.x - at.x, p.z - at.z) - Math.max(p.w, p.d) / 2; if (d < bd) { bd = d; best = villageText(p.name); } }
    for (const p of ctx.layout.OUTDOOR_PLACES) { const d = Math.hypot(p.center.x - at.x, p.center.z - at.z) - 30; if (d < bd) { bd = d; best = villageText(p.name); } }
    return best || 'the High Street';
  };
  A.streetName = (b) => A.placeName(b);
  A.known = () => {
    const out = new Map(), N = ctx.npcs;
    try { for (const c of ctx.phones?.contacts?.('player') || []) out.set(c.id, c.name); } catch {}
    for (const n of N?.list || []) if ((n.relationshipWithPlayer ?? 0) >= 12 || n.metPlayer) out.set(n.id, n.name);
    const nell = N?.get?.('nell') || N?.byName?.('Nell'); if (nell) out.set(nell.id, nell.name);
    return [...out.entries()].slice(0, 7).map(([id, name]) => ({ id, name }));
  };
  const free = () => { const p = ctx.player; return !!p && !p.resting && !p.sitting && !p.carrying && !p.driving && !p.riding && p.state !== 'down'; };
  A.free = free;
  A.homeFree = (level) => {
    const H = ctx.world?.home, p = ctx.player; if (!H?.house || !p || run.busy || H.life?.state?.busy || !free()) return false;
    return H.house.level?.(p.position.y) === level && !!H.view?.inside;
  };
  A.atHome = () => (ctx.world?.playerIndoors ?? ctx.world?.isIndoors?.(ctx.player.position.x, ctx.player.position.z, ctx.player.position.y)) === 'home';
  const ground = (x, z) => ctx.world?.groundHeight?.(x, z) ?? ctx.layout.KERB_H;
  A.reg = (d) => ctx.interact.register({
    id: d.id, kind: 'activity', radius: d.radius ?? 1.8, height: d.height ?? 1.4, priority: d.priority ?? 1,
    getPosition: (o) => { const p = typeof d.pos === 'function' ? d.pos() : d.pos; return o.set(p.x, p.y ?? ground(p.x, p.z), p.z); },
    actions: (c) => (run.busy || !free() || (d.when && !d.when()) ? [] : d.acts(c)),
  });

  for (const [name, fn] of [['home', installHomeRooms], ['kitchen', installKitchen], ['phone', installPhoneBoxes], ['seaside', installSeaside], ['neighbours', installNeighbourhood], ['town', installTown], ['pubchurch', installPubChurch], ['railway',installRailway], ['desks',installPublicDesks]]) {
    try { A.groups[name] = fn(A) || {}; } catch (e) { console.error(`[activities] ${name} failed`, e); }
  }
  A.groups.parish=installParish(A);
  const stateDefaults = JSON.stringify(A.state); // what the installers set up (S.post, S.darts, S.candles): a load starts from these

  // ── the player's pose (pixel view): actors.js skips the player while player.poseOverride is set ──
  function drawPlayer(dt) {
    const S = ctx.pixel?.sprites, p = ctx.player, s = run.cur; if (!S || !p?.poseOverride || !s) return;
    const look = p.appearance || {}, key = hashStr(JSON.stringify(look));
    if (s.pose === 'sleep') {
      const b = A.spots.home.bed; const a = S.asset(`acts:sleep:${key}`, () => paintSleeper(look, '#3f7f8c'));
      S.draw(a, 0, b.x, fx.elev(b.y - fx.lift(b.x, b.y, b.z)), b.z, { bias: 0.3, sil: 2 }); return;
    }
    if (!s.pose) return; // hidePlayer
    const a = S.asset(`acts:${key}`, () => paintPlayerActs(look));
    const view = Math.cos(p.rotY ?? 0) >= 0 ? 'down' : 'up';
    let fr;
    if (s.frameT != null) { const an = a.anims?.[s.pose]; const seq = an?.[view] || an?.down || an?.up || [0]; fr = { frame: seq[Math.min(seq.length - 1, s.frameT)], flip: false }; }
    else fr = S.frameFor(a, s.pose, view, s.t);
    const P = p.position, py = fx.elev(P.y - fx.lift(P.x, P.y, P.z) + (s.def.lift || 0)); S.draw(a, fr.frame, P.x, py, P.z, { flip: fr.flip, bias: 0.3, sil: 2 });
    if (s.def.id === 'fish') { const r = fx.asset('rod'); const sim = ctx.pixel?.uniforms?.uSimTime?.value ?? 0; if (r) S.draw(r, s.data.bite >= 0 ? 2 : Math.floor(sim * 1.6) % 2, P.x, py, P.z, { bias: 0.35 }); }
  }

  const api = {
    update(dt) {
      run.update(dt); A.react.update(dt);
      for (const f of updates) { try { f(dt); } catch (e) { console.warn('[activities] update', e); } }
      fx.update(dt);
      if (ctx.pixel) { try { fx.draw(dt); drawPlayer(dt); } catch (e) { console.warn('[activities] draw', e); } }
    },
    get busy() { return run.busy; }, get current() { return run.cur?.def.id || null; },
    stop: (why = 'stop') => run.stop(why),
    groups: A.groups, spots: A.spots, news: A.news, state: A.state,
    serialize: () => {
      const { pan, kettleT, ...rest } = A.state;
      const { larderDay, larder, bowl } = ctx.world?.home?.life?.state || {};
      return { v: 1, state: rest, diary: A.diary?.serialize?.(), larderDay, larder, bowl };
    },
    load(d) {
      run.stop('load'); // ui.loadGame already did, before the player was placed; this is for a direct call
      try { if (d?.diary) A.diary?.load?.(d.diary); } catch (e) { console.warn('[activities] diary load', e); }
      // the state object is shared by reference (S = A.state in every installer), so it is emptied and refilled, not replaced
      for (const k of Object.keys(A.state)) delete A.state[k];
      Object.assign(A.state, JSON.parse(stateDefaults), d?.state);
      const kitchen=ctx.world?.home?.life?.state;
      if (kitchen) {
        kitchen.larderDay = d?.larderDay ?? -1;
        kitchen.larder = d?.larder ?? 0;
        kitchen.bowl = ['catfood','cat_treats'].includes(d?.bowl) ? d.bowl : null;
      }
      if (A.state.kettle === 'waiting' && !ctx.time.paused) A.state.kettleT = 0;
    },
  };
  ctx.debug.diary = { open: (d) => openDiary(ctx, d), writeNow: (d) => A.diary?.writeNow(d), list: () => A.diary?.list(), D: A.diary };
  ctx.debug.activities = {
    A, spots: () => A.spots, state: () => A.state, current: () => run.cur?.def.id || null, stop: () => run.stop('stop'),
    // run a registered activity's action: act('home_bath', 'E')
    act(id, key = 'E') { const it = ctx.interact.items.get(id); const a = it?.actions?.(ctx)?.find((x) => x.key === key); if (!a) return `no ${key} on ${id}`; a.run(ctx); return a.label; },
    tp(x, z, y) { const p = ctx.player; p.teleport(x, z); if (y != null) { p.position.y = y; } return [x, z]; },
    news: () => A.news.front(),
    gull() { A.state.forceGull = true; return 'the next 99 on the prom gets stolen'; },
    ring(i = 0) { const b = A.groups.phone?.boxes?.[i]; if (!b) return 'no box'; b.ringing = 30; b.ringT = 0; return `box ${i} ringing`; },
    // test hook: step into phone box i and get straight through to npc id (skips the answer roll)
    call(id = 'nell', i = 0) { const g = A.groups.phone, b = g?.boxes?.[i], n = ctx.npcs?.get?.(id); if (!b || !n) return 'no box/npc'; g.enter(b, false, () => g.talk(n, b)); return n.name; },
  };
  return api;
}
