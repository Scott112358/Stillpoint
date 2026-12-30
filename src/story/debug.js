// Test hooks (ctx.debug.story) and an optional on-screen story overlay (?storydebug=1)
// so headless screenshots show subtitles/quests even when the ui module is a stub.
import { call, playerPos } from './util.js';
import { biscuitSpots } from './events/animals.js';

export function installDebug(story) {
  const ctx = story.ctx;
  const runKey = (key) => {
    if (key === 'F' && story.carry.delegated) { story.carry.drop(); return 'ran F:Put down (player carry)'; }
    const near = ctx.interact.nearest(ctx, playerPos(ctx), null);
    if (!near) return 'nothing near';
    const a = near.actions.find((x) => x.key === key) || (key ? null : near.actions[0]);
    if (!a) return `no ${key} action (have: ${near.actions.map((x) => `${x.key}:${x.label}`).join(', ')})`;
    try { a.run(ctx); } catch (e) { return `error: ${e.message}`; }
    return `ran ${a.key}:${a.label} on ${near.item.id}`;
  };
  ctx.debug.story = {
    state: () => ({
      act: story.act, prologue: story.prologue.phase, step: story.prologue.step, paused: ctx.time.paused, canPause: ctx.time.canPause,
      drift: +ctx.time.driftYears.toFixed(4), distance: +story.distance.toFixed(3), inScene: story.inScene, ending: story.ending,
      carrying: story.carry.held?.name || null,
      nell: (({ x, y, z }) => ({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2) }))(story.nell.position), nellReal: story.nell.isReal,
      quests: story.quests.visible().map((q) => `${q.id}:${q.state}:${q.step}${q.marker ? `@${q.marker.x.toFixed(0)},${q.marker.z.toFixed(0)}` : ''}`),
      events: [...story.events.active.values()].map((e) => `${e.id}:${e.state}`),
      flags: Object.fromEntries(Object.entries(story.flags).filter(([k]) => k !== 'narrated')),
    }),
    subs: (n = 6) => story._log.filter((l) => l.kind === 'sub').slice(-n).map((l) => l.text),
    log: (n = 20) => story._log.slice(-n).map((l) => `[${l.kind}] ${l.text}`),
    actions: () => { const near = ctx.interact.nearest(ctx, playerPos(ctx), null); return near ? `${near.item.id}: ${near.actions.map((a) => `${a.key}:${a.label}`).join(' | ')}` : 'nothing near'; },
    act: (key) => runKey(key),
    trigger: (id, opts) => { const ev = story.events.trigger(id, opts); return ev ? `${id} at ${ev.at.x.toFixed(1)},${ev.at.z.toFixed(1)}` : `no event ${id}`; },
    event: (id) => { const e = story.events.active.get(id); if (!e) return null; const d = {}; for (const [k, v] of Object.entries(e.data)) if (v == null || ['string', 'number', 'boolean'].includes(typeof v)) d[k] = v; return { state: e.state, at: e.at, simT: +e.simT.toFixed(1), ...d }; },
    eventRaw: (id) => story.events.active.get(id) || null, // the live StoryEvent (tests: actors, data)
    say: async (text) => { const r = await story.scenes.say(text); return r?.text; },
    closeScene: () => story.scenes.close(),
    tp: (x, z) => { if (ctx.debug.teleport) ctx.debug.teleport(x, z); else call(ctx.player, 'teleport', x, z); return [x, z]; },
    tpNear: (what, off = 1.6) => {
      const p = what === 'nell' ? story.nell.position : what === 'elias' ? story.mystery?.elias.position : story.events.active.get(what)?.at;
      if (!p) return null; const x = p.x + off, z = p.z - off; ctx.debug.story.tp(x, z); ctx.debug.story.face(p.x, p.z); return [x, z];
    },
    // Point the stub player's forward at a spot (best effort with any player module).
    face: (x, z) => { const pp = playerPos(ctx); const f = ctx.player?.forward; if (f) { f.set(x - pp.x, 0, z - pp.z).normalize(); } call(ctx.player, 'lookAt', { x, y: 1.5, z }); },
    placeNell: () => { const sp = story.arc.nellSpot(); story.nell.stop(); story.nell.setPos(sp.x, sp.z); story.arc.goalKey = sp.key; return sp; },
    skipPrologue: () => story.prologue.skip(),
    setAct: (n) => story.arc.setAct(n),
    sweep: () => sweep(story),
    live: (years) => { ctx.time.liveWhilePaused(years * 365 * 86400); return ctx.time.driftYears; },
    ending: (kind) => story.endings.play(kind),
    complete: (id) => story.quests.complete(id),
    serialize: () => story.serialize(),
  };
  if (story.qp('storydebug', '0') === '1') overlay(story);
}

function overlay(story) {
  const host = document.getElementById('ui-root') || document.body;
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:50;font-family:Inter,system-ui,sans-serif;color:#f3ede2';
  el.innerHTML = `<div class="sd-q" style="position:absolute;top:70px;right:14px;width:270px;font-size:11.5px;line-height:1.45;background:rgba(20,24,31,.62);padding:9px 11px;border-radius:8px"></div>
    <div class="sd-s" style="position:absolute;left:50%;bottom:54px;transform:translateX(-50%);font:italic 300 24px Fraunces,Georgia,serif;text-shadow:0 2px 10px #000;text-align:center;max-width:80%"></div>`;
  host.appendChild(el);
  const q = el.querySelector('.sd-q'), s = el.querySelector('.sd-s');
  let subT = 0;
  story.bus.on('story:subtitle', (e) => { s.textContent = e.text; subT = e.secs || 4; });
  story.overlayTick = (dt) => {
    subT -= dt; s.style.opacity = subT > 0 ? '1' : '0';
    const t = story.ctx.time;
    q.innerHTML = `<b style="font-family:Fraunces,serif;font-size:13px">Story · Act ${story.act}</b> ${t.paused ? '<span style="color:#cfe3ff">❚❚ PAUSED</span>' : '▶'}<br>`
      + `drift ${t.driftYears.toFixed(3)}y · distance ${story.distance.toFixed(2)}${story.carry.held ? ` · carrying ${story.carry.held.name}` : ''}<hr style="border:0;border-top:1px solid #fff3">`
      + story.quests.visible().slice(0, 7).map((x) => `<div style="opacity:${x.state === 'active' ? 1 : 0.5}">${x.state === 'done' ? '✓' : x.state === 'failed' ? '✗' : '○'} <b>${x.title}</b>${x.state === 'active' ? `<br><span style="color:#e9c98f">→ ${x.steps[x.step]?.text || ''}</span>` : ''}</div>`).join('');
  };
}

// Every hand-placed spot (Nell's, Elias's, stillness, chalk, each event's actors and props, Biscuit's three spots and the
// circle he wanders): not in the sea, not inside a collider, and reachable by the real player walking rule within an
// interaction radius. Returns the list of problems ([] = fine). Used by test/storysweep.cjs.
function sweep(story) {
  const ctx = story.ctx, w = ctx.world, L = ctx.layout, wp = w?.pier, bad = [];
  const onP = (x, z) => (wp?.head ? (x > wp.x0 + 0.2 && x < wp.x1 - 0.2 && z < wp.z1 - 0.5) || (x > wp.head.x0 + 0.4 && x < wp.head.x1 - 0.4 && z > wp.head.z0 && z < wp.head.z1 - 0.5) : false);
  const walk = (x, z) => !w.blocked(x, z, 0.4) && w.groundHeight(x, z) > -0.3 && (z <= L.SEA_Z - 0.4 || onP(x, z));
  const reach = (x, z, r) => { for (let d = 0; d <= r; d += 0.25) for (let a = 0; a < 360; a += 15) if (walk(x + d * Math.cos(a * Math.PI / 180), z + d * Math.sin(a * Math.PI / 180))) return true; return false; };
  const chk = (name, p, r = 2.2) => {
    if (!p || !Number.isFinite(p.x)) return;
    if (w.blocked(p.x, p.z, 0.3)) bad.push(`${name} inside a collider (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
    else if (w.groundHeight(p.x, p.z) < -0.3 || (p.z > L.SEA_Z - 0.4 && !onP(p.x, p.z))) bad.push(`${name} in the sea (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
    else if (!reach(p.x, p.z, r)) bad.push(`${name} unreachable (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
  };
  for (const [k, p] of Object.entries(story.arc.spots())) chk(`nell:${k}`, p);
  for (const sp of story.stillness.spots) chk(`still:${sp.id}`, sp.pos(), 2.8);
  if (!story.mystery) return bad;
  chk('elias', story.mystery.eliasSpot());
  story.mystery.arm();
  for (const m of story.mystery.marks) if (m) chk(`chalk:${m.def.id}`, m, 2.3);
  biscuitSpots(L).forEach((sp, i) => { chk(`biscuit:${i}`, sp); for (let a = 0; a < 360; a += 45) chk(`biscuit:${i}@${a}`, { x: sp.x + 3 * Math.cos(a * Math.PI / 180), z: sp.z + 3 * Math.sin(a * Math.PI / 180) }, 2.2); });
  const saveSt = story.events.active; story.events.active = new Map();
  for (const id of story.events.defs.keys()) {
    try {
      const ev = story.events.trigger(id, { at: story.events.defs.get(id).near(ctx, story, { force: true }) }); if (!ev) { bad.push(`event ${id}: did not start`); continue; }
      ev.actors.forEach((a, i) => chk(`event ${id} actor ${i}`, a.position, 2.6)); ev.props.forEach((p, i) => { if (p.visible !== false && p.name !== 'pram') // (the pram starts mid-pavement and rolls through street furniture)
        chk(`event ${id} prop ${i} (${p.name})`, p.position, 2.6); });
      story.events.cancelAll();
    } catch (e) { bad.push(`event ${id}: ${e.message}`); }
  }
  story.events.active = saveSt;
  return bad;
}
