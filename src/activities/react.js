// The town notices: nearby townsfolk say something (speech bubbles), remember it (ctx.minds, so it travels as
// gossip), and like you a little more or less. Nobody reacts while time is stopped: they can't see you.
const COAT = 'the stranger'; // no clothing: NPC memories never store what you wore (see core/describe.js neutral())
export function makeReact(ctx) {
  const queue = []; // { at (real s), npc, text }
  let clock = 0;
  const visible = (n) => n && n.position && !n.hidden && !n.extHidden && n.object3D?.visible !== false && !n.carried;
  const R = {
    COAT,
    // npcs within r of (x,z), nearest first
    near(x, z, r = 12, max = 8) {
      return (ctx.npcs?.list || []).filter(visible).map((n) => ({ n, d: Math.hypot(n.position.x - x, n.position.z - z) })).filter((o) => o.d < r).sort((a, b) => a.d - b.d).slice(0, max).map((o) => o.n);
    },
    say(n, text, delay = 0, secs = 3.6) { queue.push({ at: clock + delay, n, text, secs }); },
    // o = { r, max, lines: [..] | (npc) => line, chance, mood (relationship delta), memory: { text, tell, kind, valence, priority }, note }
    notice(x, z, o = {}) {
      if (ctx.time.paused) return [];
      const who = R.near(x, z, o.r ?? 12, o.max ?? 6); const said = [];
      let i = 0;
      for (const n of who) {
        const personal=o.personal&&ctx.minds?.knowledge&&ctx.awareness?.sense;
        if(personal&&o.personal==='leisure'){
          if(n.role==='story'||ctx.time.hold||ctx.awareness.sense(n,o.target||ctx.player,{sight:7,detail:7})!=='seen')continue;
        }else if(personal){
          // Hearing music alone doesn't identify the pianist. The event
          // handler records each listener's impression once.
          const piano=o.personal==='piano';
          const target=piano?ctx.player:ctx.layout?.place?.('church')?.entrance;
          if(!target||!ctx.awareness.sense(n,piano?target:{position:target},
            piano?{sight:13,detail:7,hearing:18}:{sight:0,hearing:90}))continue;
        }
        if (o.lines && said.length < (o.speakers ?? 2) && Math.random() < (o.chance ?? 0.75)) {
          const pool = typeof o.lines === 'function' ? o.lines(n) : o.lines; const line = Array.isArray(pool) ? pool[Math.floor(Math.random() * pool.length)] : pool;
          if (line) { R.say(n, line, 0.4 + i * 1.3); said.push(n); i++; }
        }
        if (!personal&&o.mood) n.relationshipWithPlayer = Math.max(-100, Math.min(100, (n.relationshipWithPlayer || 0) + o.mood));
        if (!personal&&o.memory) R.remember(n, o.memory);
        if (n.gestureTemp === undefined && o.gesture) n.gestureTemp = { g: o.gesture, t: 1.6 };
      }
      if (o.note) ctx.ui?.addNote?.(o.note, 'activity');
      return said;
    },
    remember(n, m) {
      try { ctx.minds?.add?.(n.id || n, { kind: m.kind || 'seen', text: m.text, tell: m.tell, about: m.about || ['player'], valence: m.valence ?? 0.2, priority: m.priority || 'low', source: m.source || 'saw it' }); }
      catch (e) { /* minds stub */ }
    },
    update(dt) {
      clock += dt;
      if (!queue.length) return;
      for (let i = queue.length - 1; i >= 0; i--) {
        const q = queue[i]; if (q.at > clock) continue; queue.splice(i, 1);
        if (ctx.time.paused || !visible(q.n)) continue;
        try { if (q.n.say) q.n.say(q.text, q.secs); else ctx.npcs?.say?.(q.n, q.text, q.secs); } catch {}
      }
    },
  };
  return R;
}
