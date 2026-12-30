// Reacting to things that happen around people (the decision layer, choices.js; fires are hazard.js):
//  • rain starting (bus `world:weather`): people out in it near the player choose between putting up an umbrella,
//    ducking into the nearest open café / pub / bakery for a cuppa, heading home, or carrying on hunched;
//  • someone collapsing or falling in the street (`lives:incident`): one person nearby goes over and kneels with
//    them until help comes, another rings 999 (the real call is PHONES'), the rest watch or walk on.
// Options are computed in code (only what's possible: an umbrella they own, a place that is open and near); Jev
// picks when available, otherwise the deterministic fallback from their look and temperament.
import { exposed, rainy } from './umbrella.js';
import { patchPlan, isOpen } from './schedule.js';
import { weatherHistory, rememberRain } from './rain-experience.js';

const SHELTER = ['cafe', 'pub', 'bakery', 'cornershop', 'library'];

export class Reactions {
  constructor(sys) {
    this.sys = sys; this.ctx = sys.ctx; this.stats = { rain: 0, incident: 0, helped: 0 };
    const bus = this.ctx.bus; let last = this.ctx.world?.weather || 'clear';
    bus.on('game:loaded',()=>this.resetRain());
    bus.on('npc:arrived',({npc:n,place})=>{
      const decision=n?.rainDecision;
      if(!place||decision?.destination!==place||n._resync)return;
      // Arrival fires at the threshold. A full shop can still turn us away.
      queueMicrotask(()=>{
        if(n.rainDecision===decision&&n.inside&&n.at===place&&!n.life?.dead&&!n.despawned)
          rememberRain(this.ctx,n,decision,'sheltered',place);
      });
    });
    bus.on('world:weather', ({weather}) => {
      const start = rainy(weather) && !rainy(last);
      last = weather;
      if (!rainy(weather)) this.resetRain();
      if (start) {
        try { this.rain(weather); } catch (err) { console.warn('[npc] rain', err); }
      }
    });
    bus.on('lives:incident', (e) => { try { if (e && (e.kind === 'collapse' || e.kind === 'fall') && !e.indoors && !e.sim) this.incident(e); } catch (er) { console.warn('[npc] incident', er); } });
  }
  out(p) { return !p.hidden && !p.inside && !p.override && !p.carried && !p.talkingToPlayer && !p.onBus && p.role !== 'story' && p.age >= 8; }
  // ── rain ──
  resetRain() {
    for (const n of this.sys.list) {
      delete n.rainDecision;
      if (n.gestureTemp?.g === 'hunch') n.gestureTemp = null;
    }
  }
  // Includes stepping out of a shop with a newly bought umbrella, and
  // villages that were already wet when loaded. Ask only once per shower.
  stepOutside(n,w) {
    if (!rainy(w) || !n.look?.umbrella || n.rainDecision?.owned ||
        !exposed(n) || !this.out(n)) return;
    const hurry = ['work','school'].includes(n.goalBlock?.kind);
    this.askRain(n,w,{umbrella:'put their umbrella up',carry_on:'leave it folded and carry on'},
      'umbrella',null,hurry,'Outside in the rain, do they open their umbrella?');
  }
  rain(w) {
    const t = this.ctx.time, h = t.hour, sunday = t.weekday === 'Sun';
    const near = this.sys.list.filter((p) => this.out(p) && exposed(p) && this.sys.distToPlayer(p) < 110 && !(p.goalBlock?.kind === 'work' && p.settled)).sort((a, b) => this.sys.distToPlayer(a) - this.sys.distToPlayer(b)).slice(0, 10);
    for (const p of near) {
      const opts = {}; const hurry = p.goalBlock && (p.goalBlock.kind === 'work' || p.goalBlock.kind === 'school');
      if (p.look?.umbrella) opts.umbrella = 'put their umbrella up and carry on';
      let shelter = null, bd = 70;
      for (const id of SHELTER) { const d0 = this.sys.routine.doorOf(id); if (!d0 || !isOpen(id, h + 0.1, sunday) || (id === 'pub' && (p.age < 18 || h < 11))) continue; const d = Math.hypot(d0.x - p.position.x, d0.z - p.position.z); if (d < bd) { bd = d; shelter = id; } }
      if (shelter && !hurry) opts.shelter = `duck into ${this.sys.placeName(shelter)} (${Math.round(bd)} m away) until it eases off`;
      const hd = p.home && this.sys.routine.doorOf(p.home), homeD = hd ? Math.hypot(hd.x - p.position.x, hd.z - p.position.z) : 1e9;
      if (!hurry && homeD < 260 && p.goalBlock?.kind !== 'home') opts.home = 'give up and head home';
      opts.carry_on = 'pull their collar up and carry on regardless';
      const fb = opts.umbrella ? 'umbrella' : opts.shelter && (p.age > 60 || this.sys.rnd() < 0.5) ? 'shelter' : 'carry_on';
      this.askRain(p,w,opts,fb,shelter,hurry);
    }
  }
  askRain(p,w,opts,fb,shelter,hurry,instructions) {
    const epoch=this.sys.decide?.planEpoch;
    const decision = p.rainDecision = {owned:!!p.look?.umbrella, key:null,at:this.ctx.time.worldSeconds};
    const history=weatherHistory(this.ctx,p,shelter);
    if(fb==='shelter'&&history.earlier_experience_here)fb=opts.home?'home':'carry_on';
    this.stats.rain++;
    return this.sys.choices.ask(p,'rain',{
      instructions:instructions || `It has just started to ${w === 'storm' ? 'pour down, wind and all' : 'rain'}. What does this person do?`,
      options:opts, fallback:fb, state:{doing:p.goalBlock?.kind||'walking',in_a_hurry:!!hurry,has_umbrella:decision.owned,...history}
    }).then(({key,src})=>{
      if (epoch!==this.sys.decide?.planEpoch||p.rainDecision !== decision || !rainy(this.ctx.world?.weather)) return;
      if (!exposed(p) || !this.out(p) || decision.owned !== !!p.look?.umbrella) {
        delete p.rainDecision;
        return;
      }
      decision.key = key;
      if (key === 'umbrella' && p.gestureTemp?.g === 'hunch') p.gestureTemp = null;
      const now = this.ctx.time.hour;
      if (key === 'shelter' && shelter && p.plan) p.plan = patchPlan(p.plan, now + 0.02, Math.min(23.5, now + 0.6 + this.sys.rnd() * 0.5), 'eat', shelter, { why: 'rain' });
      else if (key === 'home' && p.plan) p.plan = patchPlan(p.plan, now + 0.02, Math.min(23.8, now + 1.2), 'home', p.home, { why: 'rain' });
      else if (key === 'carry_on') p.gestureTemp = { g: 'hunch', t: 40 };
      if(key==='shelter'||key==='home')decision.destination=key==='home'?p.home:shelter;
      else rememberRain(this.ctx,p,decision,key);
      const line = { umbrella: 'I opened my umbrella in the rain.', shelter: `Decided to try ${this.sys.placeName(shelter)} to get out of the rain.`, home: 'I decided to head home in the rain.', carry_on: 'It was raining. I carried on anyway.' }[key];
      const thought = { shelter: 'Right, a cuppa till this passes.', home: 'Sod this, I\'m going home.', carry_on: 'Only a bit of rain.' }[key];
      this.sys.decisions?.record(p, 'rain', key, src, opts[key], { line, think: !!thought, thought, key: `dec:rain:${key}` });
    });
  }
  // ── someone goes down in the street ──
  incident(e) {
    const v = this.sys.byId.get(e.npc?.id || e.npc); const at = e.at || (v && { x: v.position.x, z: v.position.z }); if (!at) return;
    const valid=p=>this.out(p)&&!p.life?.dead&&!p.life?.collapsed&&!p.life?.hospital&&
      (!this.ctx.awareness?.sense||this.ctx.awareness.sense(p,{position:at},{sight:18,detail:11})==='seen');
    const ws = this.sys.list.filter((p) => p !== v && Math.hypot(p.position.x - at.x, p.position.z - at.z) < 18 && valid(p)).sort((a, b) => Math.hypot(a.position.x - at.x, a.position.z - at.z) - Math.hypot(b.position.x - at.x, b.position.z - at.z)).slice(0, 3);
    if (!ws.length) return; this.stats.incident++;
    const epoch=this.sys.decide?.planEpoch;
    let helper = null;
    ws.forEach((p, i) => {
      const vname=v&&p.rel?.has(v.id)?v.first:'someone';
      const file=this.ctx.minds?.knowledge;
      const previous=file?.list(p.id,{topic:e.kind,limit:4})?.some(a=>a.t<this.ctx.time.worldSeconds && a.mode==='seen'&&!a.corrected&&a.confidence>.6);
      const t = p.persona?.temperament || '', hurry = p.goalBlock && (p.goalBlock.kind === 'work' || p.goalBlock.kind === 'school');
      const opts = { help: `go over, kneel by ${vname} and stay with them`, call: 'ring 999 for an ambulance', watch: 'stop and watch, unsure what to do', walk_on: 'keep walking' };
      if (p.age < 14) delete opts.call;
      const fb = /good-natured|gentle|cheerful/.test(t) && i === 0 ? 'help' : opts.call && (/anxious/.test(t)||previous) ? 'call' : /self-centred|cynical/.test(t) || hurry ? 'walk_on' : i === 0 ? 'help' : 'watch';
      const near = this.sys.distToPlayer(p) < 120;
      const ask = near ? this.sys.choices.ask(p, 'incident', { instructions: `${vname} has just ${e.kind === 'fall' ? 'fallen' : 'collapsed'} on the pavement a few metres away. What does this person do?`, options: opts, fallback: fb, state: { seen_similar_before: !!previous, in_a_hurry: !!hurry, knows_them: v ? this.sys.social.label(p, v) : 'stranger' } }) : Promise.resolve({ key: fb, src: 'fallback' });
      ask.then(({ key, src }) => {
        if (this.sys.decide?.planEpoch!==epoch || !valid(p)||this.sys.byId.get(p.id)!==p) return;
        if (key === 'help' && helper) { key = 'watch'; src='fallback'; } // leave room for the first helper
        this.sys.decisions?.record(p, 'incident', key, src, opts[key], { line: key === 'help' ? `Went to help ${vname} after they went down.` : key === 'call' ? `Tried to ring 999 when ${vname} went down in the street.` : key === 'walk_on' ? `Saw ${vname} go down in the street and kept walking.` : null, think: src === 'jev', thought: key === 'help' ? 'Oh love, are you alright?' : key === 'call' ? 'Ambulance. Now.' : null, valence: key === 'walk_on' ? -0.3 : 0.2 });
        if (key === 'help') {
          helper = p; this.stats.helped++;
          const a = Math.atan2(p.position.x - at.x, p.position.z - at.z), x = at.x + Math.sin(a) * 0.9, z = at.z + Math.cos(a) * 0.9;
          this.sys.setOverride(p, { type: 'goTo', x, z, run: true, direct: Math.hypot(x - p.position.x, z - p.position.z) < 25, face: { x: at.x, z: at.z } });
          const task=p.override;
          const kneel = (k = 0) => { if (epoch!==this.sys.decide?.planEpoch || p.override!==task || task?.type!=='goTo') return; if (!p.override.done) { if (k < 20) this.sys.later(1.5, () => kneel(k + 1)); return; } this.sys.say(p, 'Are you alright, love? Don\'t try to get up.', 3.5); p.animMode = 'sitGround'; };
          this.sys.later(1.5, () => kneel());
          const done = () => { if (epoch===this.sys.decide?.planEpoch && p.override===task && !p.carried) this.sys.setOverride(p, null); };
          this.sys.later(240, done); const iv = () => { if (v && (v.hidden || !v.life?.collapsed)) done(); else if (p.override===task && epoch===this.sys.decide?.planEpoch) this.sys.later(10, iv); }; this.sys.later(20, iv);
        } else if (key === 'call') { p.gestureTemp = { g: 'phoneEar', t: 30 }; try { this.ctx.phones?.call?.(p.id, '999', { service: 'ambulance', at, kind: e.kind }); } catch {} }
        else if (key === 'watch') { p.gestureTemp = { g: 'arms', t: 25 }; }
      });
    });
  }
}
