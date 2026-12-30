import { briefOfficer } from './eyewitness.js';
// Foot patrols know the last reported position, not the suspect's current coordinates.
export function patrol(ctx, J) {
  const officers = () => ctx.npcs.list.filter(n => {
    if (!/^police(Late|Night)?$/.test(n.jobKey) || n.override?.justice === 'custody' || n.life?.dead || n.life?.hospital || n.life?.collapsed ||
        n.hidden || n.onBus || n.carried || n.despawned || n.talkingToPlayer || (n.override && !n.override.justice)) return false;
    const b = n.plan?.find(b => b.s <= ctx.time.hour && ctx.time.hour < b.e) || n.goalBlock;
    return b?.kind === 'work' && b.place === 'police';
  });
  const see = (o, n, radius) => {
    if (!n || n.hidden || n.despawned || n.onBus || n.life?.dead || n.life?.hospital || n.life?.collapsed) return false;
    const d = J.distance(o, n);
    if (d > radius) return false;
    if (ctx.awareness?.canSee) return ctx.awareness.canSee(o,n,null,radius);
    if (o.inside && n !== ctx.player && o.at !== n.at) return false;
    if (o !== ctx.player && !o.inside && n.inside) return false;
    // Check solid walls between two people, including when one is indoors.
    for (let i = 0.3; i < d - 0.25; i += 0.2) {
      const x = o.position.x + (n.position.x - o.position.x) * i / d;
      const z = o.position.z + (n.position.z - o.position.z) * i / d;
      if (ctx.world?.blocked?.(x, z, 0.05)) return false;
    }
    return true;
  };
  function stop(c) {
    const o = J.person(c.officer);
    if (o?.override?.justice === c.id) o.setOverride(null);
    c.officer = null;
  }
  function send(c, o, dest) {
    const prev = o.override;
    if (prev?.justice === c.id && J.distance(prev, dest) < 1.5 && !prev.done) return;
    if (c.officer && c.officer !== o.id) stop(c);
    c.officer = o.id;
    if(c.offender)briefOfficer(ctx,c,o);
    o.setOverride({ type: 'goTo', x: dest.x, z: dest.z, run: true, justice: c.id });
  }
  function wanted(c) {
    if (c.status !== 'reported') return;
    c.status = 'wanted';
    if (c.offender === 'player') J.toast(c.libraryLoan ? 'Police are looking for you about an unreturned library book.' : 'Police missed you at the scene. You are now wanted.');
    ctx.bus.emit('justice:wanted', { id: c.offender, caseId: c.id });
  }
  function book(c, o) {
    if(o)briefOfficer(ctx,c,o);
    const result = J.custody.arrest(c.offender, o);
    if (result && (c.offender === 'player' || J.distance(ctx.player, c.last) < 35)) J.toast(result.text);
  }
  // Dispatch also provides mutual aid when there is no local officer on shift.
  ctx.bus.on('phones:dispatch', e => {
    if (e.service !== 'police' || e.stage !== 'onscene') return;
    for (const c of J.data.cases) {
      if (!J.open(c) || J.distance(c.last, e.at) > 3) continue;
      const suspect = J.person(c.offender);
      if (see({ position: e.at }, suspect, 6)) book(c, null);
      else wanted(c);
    }
  });
  function tick() {
    const now = J.now(), team = officers();
    for (const c of J.data.cases) {
      if (!J.open(c)) continue;
      const n = J.person(c.offender);
      if (!n || n.life?.dead || n.despawned) { stop(c); c.status = 'closed'; continue; }
      let o = team.find(o => o.id === c.officer && o.override?.justice === c.id);
      if (!o && c.officer) stop(c);
      if (c.status === 'reported' && !o && !team.some(p => !p.override)) {
        const check = J.data.aid.find(a => a.officer && !a.requested && !a.done);
        if (check) stop(check);
      }
      const free = team.filter(p => p.id !== c.offender && (!p.override || p === o));
      const seen = free.find(p => see(p, n, 14));
      const car = ctx.life?.traffic?.police;
      if (!seen && c.status === 'wanted' && car?.active && !car.driven && !car.emergency &&
          see({ position: car }, n, 7)) {
        book(c, null);
        continue;
      }
      if (seen) {
        if (J.distance(seen, n) <= 2.7) { book(c, seen); continue; }
        if (!c.pursuit || now - c.pursuit > 120) seen.say?.('Stop there, please. Police!', 3);
        c.pursuit = now; c.last = J.pos(n); c.search = now + 600;
        send(c, seen, c.last);
        continue;
      }
      if (now - c.reported > 900 || (o && J.distance(o, c.last) < 4)) wanted(c);
      if (now > c.search) { stop(c); continue; }
      if (!o) {
        o = free.sort((a,b) => J.distance(a, c.last) - J.distance(b, c.last))[0];
        if (o) send(c, o, c.last);
      } else if (o.override?.done) {
        wanted(c);
        stop(c); c.search = 0;
      }
    }
    welfare(team);
  }

  function troubled(n) {
    return n && !n.hidden && !n.despawned && !n.life?.dead && !n.life?.hospital &&
      !n.onBus && !n.carried && !n.inside && !J.custody.held(n.id) &&
      (n.life?.collapsed || n.life?.injury > 0.08 || n.life?.happy < 0.2 || n.needs?.social < 0.1);
  }
  function canAssist(n) {
    return !!(troubled(n) && J.distance(n, ctx.player) < 5 && ctx.awareness?.canSee(ctx.player,n)!==false && !J.custody.held('player') &&
      !J.data.aid.some(a => a.id === n.id && a.until > J.now()));
  }
  function assist(n) {
    if (!canAssist(n)) return { ok: false, text: 'No welfare check needed here.' };
    J.data.aid.push({ id: n.id, at: J.pos(n), until: J.now() + 3600, requested: true });
    n.remember?.('The person in the red coat asked for someone to check on me.', { about: 'player', rel: 3, kind: 'help' });
    if (n.life?.collapsed) ctx.bus.emit('lives:incident', { kind: 'collapse', npc: n.id, at: J.pos(n) });
    return { ok: true, text: 'Welfare check requested for ' + n.name + '. The next free patrol will look in.' };
  }
  function welfare(team) {
    const now = J.now();
    for (const a of J.data.aid) {
      const n = J.person(a.id), o = team.find(p => p.id === a.officer && p.override?.justice === a.id);
      if (!o && a.officer) stop(a);
      if (!n || !troubled(n) || now >= a.until || a.done) { stop(a); continue; }
      if (o && see(o, n, 3)) {
        if (n.life?.injury > 0.08) ctx.wellbeing?.aid?.(n);
        if (n.life) n.life.happy = Math.min(1, (n.life.happy ?? 0.5) + 0.14);
        if (n.needs) n.needs.social = Math.min(1, (n.needs.social ?? 0.5) + 0.25);
        n.remember?.(o.name + ' stopped to check I was all right.', { about: o.id, kind: 'help', valence: 0.4 });
        o.say?.('Are you all right? Shall I stay with you?', 4);
        a.done = true; a.until = now + 21600; stop(a);
        ctx.bus.emit('justice:help', { officer: o.id, npc: n.id });
        if (a.requested) J.toast(o.name + ' checked on ' + n.name + '.');
      } else {
        const available = o || team.find(p => !p.override);
        if (available) send(a, available, J.pos(n));
      }
    }
    J.data.aid = J.data.aid.filter(a => a.until > now);
    if (now < J.nextCheck) return;
    J.nextCheck = now + 180;
    for (const o of team) {
      if (o.override) continue;
      const n = ctx.npcs.list.find(p => p !== o && troubled(p) && see(o, p, 12) && !J.data.aid.some(a => a.id === p.id));
      if (n) J.data.aid.push({ id: n.id, at: J.pos(n), until: now + 1800 });
    }
  }
  return { tick, stop, canAssist, assist, see };
}
