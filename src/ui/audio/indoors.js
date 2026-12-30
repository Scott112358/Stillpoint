// The cutaway resolves queues and movement before assigning a task. Reading it
// avoids replaying the schedule and putting two people in the same shower.
function residentClip(v) {
  switch (v.activity) {
    case 'walk': return 'steps';
    case 'shower': return 'shower';
    case 'bath': return 'water';
    case 'washingUp': return 'dishes';
    case 'cooking': return v.label === 'plating up the takeaway' ? 'dishes' : 'cooking';
    case 'working':
      if (/report|assignment|job applications|doing the accounts/.test(v.label)) return 'typing';
  }
}

function publicClip(n, room) {
  const b = n.goalBlock;
  if (!n.settled || !b || b.place !== room || n.talkingToPlayer || n.override) return;
  if (b.kind === 'work') {
    if (room === 'office' && n.spot?.tag === 'office') return 'typing';
    if (room === 'chippy' && n.jobKey === 'fryer' && n.spot?.kind === 'counter') return 'cooking';
  }
  if (n.spot?.table && (b.kind === 'eat' || b.act === 'dinner')) return 'dishes';
}

const fixtures = {
  shower: ['showerHead', 'shower'], cook: ['hob', 'cooking'],
  wash: ['basin', 'water'], washup: ['sink', 'dishes'],
};

function playerSounds(ctx, emit) {
  const a = ctx.activities, home = a?.spots?.home;
  if (!home) return;
  const fixture = fixtures[a.current];
  if (fixture) {
    const [name, clip] = fixture, p = home[name];
    if (p) emit('home:' + name, clip, p.x, p.z, { room: 'home', level: 0.64, radius: 13 });
  }
  const s = a.state;
  const hot = s?.kettle === 'hot' && ctx.time.worldSeconds - s.kettleAt < 1800;
  if (home.kettle && (s?.kettle === 'waiting' || (a.current === 'tea' && !hot))) {
    emit('home:kettle', 'kettle', home.kettle.x, home.kettle.z, { room: 'home', level: 0.54, radius: 12 });
  }
}

const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= r * r;

export function createIndoors(ctx) {
  let previous = new Map(), next = new Map(), lastTime, playerX, playerZ;
  const crowds = new Map(), doors = new Set();
  function reset() {
    previous.clear();
    lastTime = undefined;
  }

  ctx.bus?.on?.('game:loaded', reset);

  function scan(listener, emit, dt) {
    const t = ctx.time;
    if (t.paused || t.hold) return reset();
    const elapsed = t.worldSeconds - lastTime;
    if (!(elapsed >= 0 && elapsed <= 90) || dt > 0.6) previous.clear();
    lastTime = t.worldSeconds;
    next.clear();
    crowds.clear();
    doors.clear();

    function crossing(actor, p, room) {
      const old = previous.get(actor);
      next.set(actor, room);
      if (old === undefined || old === room || (old && room)) return;
      const id = room || old;
      if (doors.has(id)) return;
      const d = ctx.world?.doorOf?.(id);
      if (!d || !near(p, d, 4) || !near(listener, d, 15)) return;
      doors.add(id);
      emit('door:' + id, 'door', d.x, d.z, {
        room: listener.room === id ? id : null, level: 0.6, radius: 15, once: true,
      });
    }
    playerSounds(ctx, emit);
    const player = ctx.player?.position;
    if (player) {
      if (Math.abs(player.x - playerX) > 6 || Math.abs(player.z - playerZ) > 6) previous.delete(ctx.player);
      crossing(ctx.player, player, ctx.world?.playerIndoors || null);
      playerX = player.x;
      playerZ = player.z;
    }

    for (const n of ctx.npcs?.list || []) {
      if (n.despawned || n.life?.dead || n.life?.collapsed || n.life?.hospital ||
          n.carried || n.onBus || n.driving || n.override?.type === 'hide') continue;
      const v = ctx.rooms?.position(n);
      const p = v || n.position;
      if (!p || !near(listener, p, 26)) continue;
      let room = v?.unit?.id || (n.inside && !n.doorScene ? n.at || null : null);
      // On departure the routine clears inside before the walk to the exit.
      const old = previous.get(n);
      if (!room && old && !n.doorScene && ctx.world?.interiors?.[old] &&
          ctx.world.isIndoors?.(p.x, p.z, p.y) === old) room = old;
      crossing(n, n.position || p, room);
      if ((n.hidden || n.extHidden) && !v) continue;
      if (n.spot?.outdoor && n.settled) room = null;
      const clip = v ? residentClip(v) : n.speed > 0 ? 'steps' : room && publicClip(n, room);
      if (clip === 'steps') {
        if (near(listener, p, 8)) emit('steps:' + n.id, clip, p.x, p.z, {
          room, level: 0.29, radius: 8, rate: n.nav?.run && !v ? 1.42 : 1,
        });
      } else if (clip && near(listener, p, 15)) {
        emit('task:' + n.id + ':' + clip, clip, p.x, p.z, {
          room, level: clip === 'typing' ? 0.31 : 0.51, radius: 15,
        });
      }

      // One bustle per occupied public room or outdoor gathering. Keep busy
      // streets separate from the customers sitting inside adjoining shops.
      if (v || !n.at || !n.settled || n.doorScene || n.animMode === 'lie') continue;
      const key = room ? 'in:' + room : 'out:' + n.at;
      let group = crowds.get(key);
      if (!group) crowds.set(key, group = { room, x: 0, z: 0, count: 0 });
      group.x += p.x;
      group.z += p.z;
      group.count++;
    }
    for (const [key, g] of crowds) {
      if (g.count < 4) continue;
      emit('crowd:' + key, 'crowd', g.x / g.count, g.z / g.count, {
        room: g.room, level: Math.min(0.62, g.count * 0.065), radius: 19,
      });
    }
    [previous, next] = [next, previous];
  }
  scan.reset = reset;
  return scan;
}
