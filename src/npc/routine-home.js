// Homes (split out of routine.js, installed on Routine.prototype). Townsfolk's houses have no interiors yet,
// so people still go inside out of sight, but a host comes to the front door to let a guest in and to see them
// off: a few seconds on the doorstep, a line each. If a house ever gets an interior (world.interiors[resId].spots,
// like the player's 'home': sofa / kitchen / table / bed tags), people at home take a spot that fits what they're
// doing (homeTag) instead of vanishing.
const SCENE = 4.5; // real seconds on the doorstep
const HELLO = ['Come in, come in!', "Hiya! Kettle's on.", "There you are! Come in out of the cold.", 'Oh, lovely, come in.'];
const ARRIVE = ['Only me!', 'Hiya!', 'Hello, hello.', "Brought biscuits."];
const BYE = ['Mind how you go!', 'Text me when you’re home.', 'See you soon, love.', 'Ta-ra!'];
const THANKS = ['Thanks for having me!', 'Lovely, that. See you.', 'Bye now!', 'Same again soon.'];

export const HomeMethods = {
  isResidence(id) { return !!id && (this.placeObj(id)?.type === 'residence' || !!this.ctx.town?.land?.home?.(id)); },
  // what someone at home is doing → an interior spot tag (only used where a house has an interior)
  homeTag(npc, block) {
    const act = block?.act || this.ctx.lives?.status?.(npc.id)?.activity || '';
    if (block?.kind === 'sleep' || /asleep|bed|reading in bed/.test(act)) return 'bed';
    if (/prep|cook|kettle|making|washing up|dishwasher|breakfast/.test(act)) return 'kitchen';
    if (/dinner|eating|lunch|tea\b/.test(act)) return 'table';
    if (/hosting|guest|telly|tv|sofa|knit|gaming|cross|relax|phone|popping/.test(act)) return 'sofa';
    return null;
  },
  // the front door, and which way is out
  doorstep(place) {
    const p = this.placeObj(place), d = this.doorOf(place); if (!d) return null;
    const f = p?.facing ?? 0; return { x: d.x, z: d.z, nx: Math.sin(f), nz: Math.cos(f) };
  },
  // whoever lives here and is in (hosting first), free to come to the door
  hostAt(place, guest) {
    let best = null;
    for (const n of this.sys.list) {
      if (n === guest || n.home !== place || n.at !== place || !n.inside || n.override || n.doorScene || n.talkingToPlayer || n.age < 12) continue;
      const b = n.goalBlock; if (b && b.kind === 'sleep') continue;
      if (!best || b?.act === 'hosting') best = n;
    }
    return best;
  },
  // put someone on the doorstep for a moment; role 'host' goes back inside after, 'in' follows them in, 'out' walks on
  doorPose(npc, D, out, faceIn, role, place, line, side = 0) {
    const t = this.ctx.time;
    this.sys.walker.stop(npc); npc.position.x = D.x + D.nx * out + D.nz * side; npc.position.z = D.z + D.nz * out - D.nx * side; this.sys.snapY?.(npc);
    npc.yaw = Math.atan2(faceIn ? -D.nx : D.nx, faceIn ? -D.nz : D.nz); npc.hidden = false; npc.animMode = 'idle'; npc.settled = true; npc.speed = 0; npc._dirty = true;
    npc.doorScene = { until: t.worldSeconds + SCENE * Math.min(t.timeScale, 40), role, place };
    if (line) { try { npc.say?.(line, SCENE - 0.5); } catch {} }
  },
  answerDoor(npc,line) {
    const door=this.doorstep(npc.home);
    if(!door || npc.override || npc.doorScene || !npc.inside || npc.at!==npc.home)return false;
    this.doorPose(npc,door,.25,false,'host',npc.home,line,.45);
    npc.doorScene.player=true;
    npc.doorScene.until=this.ctx.time.worldSeconds+10*Math.min(this.ctx.time.timeScale,40);
    return true;
  },
  // a guest at the door: the host lets them in (false = nobody home to answer, so the old "just go in")
  greet(guest, place) {
    if (guest._resync || (guest._knock && guest._knock.endsWith(`:${guest.goalBlock?.s}`))) return false; // lives/hosting.js now holds them at the door itself (knock)
    const host = this.hostAt(place, guest), D = host && this.doorstep(place); if (!D) return false;
    const pick = (a) => a[Math.floor(this.rng() * a.length)];
    this.doorPose(host, D, 0.25, false, 'host', place, pick(HELLO));
    this.doorPose(guest, D, 1.9, true, 'in', place, pick(ARRIVE), 0.45);
    return true;
  },
  // a guest leaving: the host comes to the door and sees them off (not at night)
  seeOff(guest, place) {
    const h = this.ctx.time.hour; if (h < 7 || h > 22.5) return;
    const host = this.hostAt(place, guest), D = host && this.doorstep(place); if (!D) return;
    const pick = (a) => a[Math.floor(this.rng() * a.length)];
    this.doorPose(host, D, 0.25, false, 'host', place, pick(BYE));
    try { guest.say?.(pick(THANKS), 3); } catch {}
  },
  // called at the top of think(): true while someone is on the doorstep
  doorTick(npc) {
    const s = npc.doorScene; if (!s) return false;
    if (this.ctx.time.worldSeconds < s.until && !npc.override) return true;
    npc.doorScene = null;
    if (s.role === 'host' && npc.at === s.place && !npc.override) {
      if(s.player && !this.ctx.time.paused){
        const p=this.ctx.player?.position;
        if(p && Math.hypot(p.x-npc.position.x,p.z-npc.position.z)<4)
          this.ctx.ui?.toast?.(npc.first+' says goodbye and closes the door.',{secs:3});
      }
      npc.hidden = true; npc.inside = true; npc.settled = true;
    }
    if (s.role === 'in' && npc.at === s.place && !npc.override) { const d = this.doorOf(s.place); if (d) { npc.position.x = d.x; npc.position.z = d.z; } npc.hidden = true; npc.inside = true; npc.settled = true; }
    return true;
  },
};
