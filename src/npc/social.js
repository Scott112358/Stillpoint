// Social life: relationships, stop-and-chat, passing hellos, gossip that spreads, memories,
// noticing the player, and reacting to things that happen in town.
import { crowdKey } from './walker.js';
import * as Lines from './lines.js';
import { TRAITS, extroversion } from './persona.js';
import { neutral } from '../core/describe.js';
import { spoken, canFinish, streetReport } from './interview.js';
import { thankYou } from './support-talk.js';
import { estranged } from '../town/estrangement.js';

const CHAT_R = 3.2, PASS_R = 4.5;

export class Social {
  constructor(sys) { this.sys = sys; this.ctx = sys.ctx; this.chats = new Set(); this.t = 0; this.aiCooldown = 0; this.playerSeenCount = 0; }
  get minds() { const m = this.ctx.minds; return m && !m.stub && typeof m.add === 'function' ? m : null; }
  rnd() { return this.sys.rnd(); }
  // ── relationships ────────────────────────────────────
  rel(a, b) { return a.rel.get(b.id); }
  bond(a, b, aff, kind) {
    const set = (x, y) => { const r = x.rel.get(y.id) || { aff: 0, fam: 0, kind: null }; r.aff = Math.max(-100, Math.min(100, r.aff + aff)); r.fam = Math.min(1, r.fam + 0.2); if (kind && !r.kind) r.kind = kind; x.rel.set(y.id, r); };
    set(a, b); set(b, a);
  }
  label(a, b) {
    const history=this.ctx.generations?.bonds?.get(a,b);
    if(history?.best&&a.kin?.partner!==b.id)return 'best friends since school';
    if(history?.hurt)return history.siblings?'siblings with a rift':'unresolved conflict at school';
    if(history?.peace)return history.siblings?'siblings who made peace':'former school rivals who made peace';
    const r = this.rel(a, b); if (!r) return 'stranger';
    if (r.kind === 'family' || r.kind === 'partner') return r.kind;
    if (r.aff > 45) return 'close friend'; if (r.aff > 15) return r.kind === 'colleague' ? 'colleague and friend' : 'friend';
    if (r.aff < -20) return 'someone they can\'t stand'; return r.kind || 'acquaintance';
  }
  seed(npcs, rng) {
    const byHome = new Map(), byWork = new Map(), byBlock = new Map();
    for (const n of npcs) {
      if (n.role === 'story') continue;
      (byHome.get(n.home) || byHome.set(n.home, []).get(n.home)).push(n);
      const w = n.workPlace; if (w) (byWork.get(w) || byWork.set(w, []).get(w)).push(n);
      const p = this.ctx.layout.place(n.home); const bk = p?.block ? p.block.join(',') : 'x';
      (byBlock.get(bk) || byBlock.set(bk, []).get(bk)).push(n);
    }
    for (const g of byHome.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const a = g[i], b = g[j];
      const partner = a.age > 19 && b.age > 19 && Math.abs(a.age - b.age) < 14 && a.partnerOf == null && b.partnerOf == null;
      if (partner) { a.partnerOf = b.id; b.partnerOf = a.id; }
      this.bond(a, b, partner ? 55 + rng() * 30 : 30 + rng() * 40 - (rng() < 0.15 ? 50 : 0), partner ? 'partner' : 'family');
    }
    // workmates; at school, pupils are classmates and teachers colleagues (never a pupil's "colleague")
    for (const g of byWork.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (rng() < 0.7) { const a = g[i], b = g[j], aff = -10 + rng() * 45, ka = a.age < 17, kb = b.age < 17; if (ka === kb) this.bond(a, b, aff, ka ? 'classmate' : 'colleague'); }
    for (const g of byBlock.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (rng() < 0.3) this.bond(g[i], g[j], -15 + rng() * 40, 'neighbour');
    const towns = npcs.filter((n) => n.role !== 'story');
    for (const a of towns) for (let k = 0; k < 2; k++) { const b = towns[Math.floor(rng() * towns.length)]; if (b !== a && Math.abs(a.age - b.age) < 25) this.bond(a, b, 10 + rng() * 45, 'friend'); }
    for (const a of npcs) a.friends = [...a.rel.entries()].filter(([, r]) => r.aff > 25).map(([id]) => this.sys.byId.get(id)).filter(Boolean);
  }
  // ── memory ───────────────────────────────────────────
  // Memories live in MINDS (one file per person) when it's there; this keeps the old shape as a fallback.
  remember(npc, text, opts = {}) {
    if (!npc || !text) return;
    const M = this.minds;
    if (M) {
      const about = opts.about ? [].concat(opts.about) : /red coat|stranger|player/i.test(text) ? ['player'] : [];
      if (about.includes('player') && opts.rel) npc.relationshipWithPlayer = Math.max(-100, Math.min(100, npc.relationshipWithPlayer + opts.rel));
      const m = M.add(npc.id, { text, kind: opts.kind || (/lost a second|hiccup|no idea how|could have sworn|stood somewhere else/i.test(text) ? 'uncanny' : about.length ? 'event' : 'other'), priority: opts.priority || (opts.notable === true ? 'high' : 'low'), about, valence: opts.valence ?? 0, source: opts.source || 'self', key: opts.key, sid:opts.sid });
      if (m) this.ctx.bus.emit('npc:remember', { npc, text: m.text });
      return;
    }
    const m = { t: this.ctx.time.worldSeconds, day: this.ctx.time.day, text: neutral(String(text)).slice(0, 220), notable: opts.notable ?? true, about: opts.about || (/red coat|stranger|player/i.test(text) ? 'player' : null), source: opts.source || null, hops: opts.hops || 0, heardFrom: [] };
    if (npc.memory.some((x) => x.text === m.text)) return;
    npc.memory.push(m); if (npc.memory.length > 24) npc.memory.splice(0, npc.memory.length - 24);
    if (m.about === 'player' && opts.rel) npc.relationshipWithPlayer = Math.max(-100, Math.min(100, npc.relationshipWithPlayer + opts.rel));
    this.ctx.bus.emit('npc:remember', { npc, text: m.text });
  }
  // ── chats ────────────────────────────────────────────
  canChat(n) {
    if (n.despawned || n.life?.dead || n.hidden || n.inside || n.chatWith || n.carried || n.talkingToPlayer || n.override || n.lodFar) return false;
    if (n.goal?.kind === 'bus' || n.goal?.resume || n.nav.crossing || n.waitingCross ||
        this.ctx.layout.isOnRoad(n.position.x, n.position.z)) return false;
    if ((n.animMode === 'sit' && !n.bench) || n.chatCool > 0) return false;
    const k = n.goalBlock?.kind; if ((k === 'work' || k === 'school') && !n.settled) return false;
    return true;
  }
  startChat(a, b) {
    const W = this.sys.walker;
    for (const n of [a, b]) n.chatDest = !n.settled && n.nav.dest ? { ...n.nav.dest, direct: n.nav.direct, run: n.nav.run } : null;
    for (const n of [a, b]) {
      n.chatResume = !n.settled; W.stop(n); n.chatWith = b === n ? a : b;
      if (n.animMode !== 'sitGround' && n.animMode !== 'sit') n.animMode = 'idle';
    }
    a.chatWith = b; b.chatWith = a;
    const c = { a, b, lines: [], i: 0, t: 0.6, ending: false, ai: false };
    this.chats.add(c); a.chat = c; b.chat = c;
    // face each other
    const yaw = Math.atan2(b.position.x - a.position.x, b.position.z - a.position.z);
    if (a.animMode !== 'sit') a.yaw = yaw;
    if (b.animMode !== 'sit') b.yaw = yaw + Math.PI;
    const info = this.sys.infoFor(a);
    const M = this.minds; if (M?.pickShare && this.rnd() < 0.7) c.news = M.pickShare(a.id, b.id); // something worth passing on?
    // greeting first, then the exchange (AI if the player is close enough to overhear)
    c.lines.push([a, Lines.passGreeting(() => this.rnd(), a, b, this.ctx.time.hour)]);
    const favour=this.ctx.awareness?.share?.(a,b);
    if(favour){c.news=null;c.source='favour';c.lines.push(...favour);return;}
    const shared=this.ctx.generations?.bonds?.exchange(a,b);
    if(shared){c.lines.push(...shared);c.news=null;c.source='sharedPast';return;}
    const invite = this.ctx.town?.gatherings?.offer(a, b);
    if (invite) { c.news=null; c.lines.push(invite); return; }
    const opinion=this.ctx.town?.society?.thoughts?.offer(a,b);
    if (opinion) {
      c.lines.push(opinion);
      c.source='reflection'; c.news=null;
      return;
    }
    const near = this.sys.distToPlayer(a) < 28;
    const live=near&&this.sys.mind.canAmbient();
    const report=streetReport(this.ctx,a,b,live);
    if(report){
      c.news=null;
      const stage=line=>{
        if(!this.chats.has(c))return;
        c.waiting=false;
        if(line){c.source='account';c.lines.push(line);}
        else this.fillOffline(c,info);
      };
      if(!report.then)return stage(report);
      c.waiting=true;
      this.sys.mind.ambCool=22+this.sys.rnd()*18;
      report.then(line=>{if(c.waiting)stage(line);});
      return;
    }
    if (live) {
      c.ai = true; c.waiting = true;
      this.sys.mind.ambientExchange(a, b, info, c.news).then((lines) => {
        if (!this.chats.has(c) || !c.waiting) return;
        c.waiting = false;
        if (lines?.length) { for (const l of lines) c.lines.push(l); c.source = 'ai'; c.meeting = lines.meeting; c.newsLine=lines.newsLine; }
        else if(lines?.declined)c.source='ai';
        else this.fillOffline(c, info);
      });
    } else this.fillOffline(c, info);
  }
  fillOffline(c, info) {
    const ex = Lines.exchange(() => this.rnd(), c.a, c.b, info, c.news);
    if(ex.told || ex.gossip)c.newsLine=ex.lines[0];
    for (const l of ex.lines) c.lines.push(l);
    if (ex.gossip) { c.gossip = ex.gossip; }
    c.source = c.source || 'offline';
  }
  discardChats(){
    for(const {a,b} of this.chats)for(const n of [a,b]){
      n.chat=null;n.chatWith=null;n.listening=false;n.chatDest=null;n.chatResume=false;
    }
    this.chats.clear();
  }
  endChat(n) {
    const c = n?.chat; if (!c) return;
    this.chats.delete(c);
    for (const m of [c.a, c.b]) {
      m.chat = null; m.chatWith = null; m.listening = false; m.chatCool = 40 + this.rnd() * 60;
      if (!m.despawned && m.chatResume && m.goal && !m.override && !m.inside) {
        if (m.chatDest) this.sys.walker.go(m, m.chatDest.x, m.chatDest.z, m.chatDest);
        else if (m.goal.kind === 'roam') this.sys.routine.nextRoam(m);
        else this.sys.walker.go(m, m.goal.x, m.goal.z);
        m.animMode = 'walk';
      }
      m.chatDest = null;
    }
    // the chat changed things a little
    const a = c.a, b = c.b;
    if (a.despawned || b.despawned || !c.spoken?.length) return;
    const compat = (x) => x.traits.reduce((s, t) => s + (TRAITS[t]?.soc || 0), 0);
    const delta = 2 + (compat(a) + compat(b)) * 2 + (this.rnd() - 0.4) * 6;
    if(!c.disputed)this.bond(a, b, delta);
    for (const m of [a, b]) m.needs.social = Math.min(1, m.needs.social + 0.25);
    const M = this.minds;
    if (M && c.i >= 1 && !c.disputed) {
      if (c.told && c.news) M.share(a.id, b.id, { memory: c.news, channel: 'chat' });
      const place = this.sys.infoFor(a).placeName, cl = M.closeness(a, b);
      if (cl >= 0.2) for (const [x, y] of [[a, b], [b, a]]) M.add(x.id, { kind: 'chat', key: `chat:${y.id}`, text: `Chatted with ${y.first} ${place.startsWith('near') || place.startsWith('in the') ? place : `at ${place}`}.`, about: [y.id], valence: 0.1 + cl * 0.2, priority: 'low' });
    } else if (c.gossip && c.told) {
      const g = c.gossip; g.heardFrom.push(b.id);
      if ((g.hops || 0) < 2) this.remember(b, g.text, { source: g.source || a.first, hops: (g.hops || 0) + 1, notable: (g.hops || 0) < 1, about: g.about });
    }
    if (c.spoken?.length > 1) this.ctx.bus.emit('npc:chat', { a, b, lines: c.spoken, source: c.source, meeting: c.meeting });
  }
  updateChats(simDt) {
    for (const c of [...this.chats]) {
      c.t -= simDt;
      if (c.t > 0) continue;
      if (c.waiting) { if (c.i < 1) { c.t = this.say(c, c.lines[0]) || 0; c.i = 1; } else c.t = 0.3; if (c.i >= 1 && (c.wait = (c.wait || 0) + 1) > 20) { c.waiting = false; this.fillOffline(c, this.sys.infoFor(c.a)); } continue; }
      if (c.i < c.lines.length) { c.t = this.say(c, c.lines[c.i++]) || 0; continue; }
      this.endChat(c.a);
    }
  }
  say(c, line) {
    let [speaker,text,invite]=line;
    const other = speaker === c.a ? c.b : c.a;
    if(line===c.newsLine&&c.news?._orig){
      const current=c.news._orig;
      if(current.sid!==c.news.sid||current.drift==='resolved'||current.text!==c.news.text){
        this.endChat(speaker);return;
      }
      // A change of mind between speaking and saying goodbye mustn't
      // rewrite what the listener heard.
      c.news._spoken={...current,about:current.about?.slice(),heardFrom:current.heardFrom?.slice()};
    }
    // The listener can leave while a live answer is still on its way.
    if((line===c.newsLine||invite?.report) && (!!speaker.inside!==!!other.inside || speaker.inside && speaker.at!==other.at ||
      !(Math.hypot(speaker.position.x-other.position.x,speaker.position.z-other.position.z)<CHAT_R*1.7))){
      this.endChat(speaker);return;
    }
    if(invite?.report){
      if(!this.chats.has(c)||!canFinish(this.sys,c,invite.report))return;
    }else if(invite?.favour){
      text=this.ctx.awareness?.spoken?.(speaker,other,invite.favour);
      if(!text)return;
    }else if (invite?.opinion) {
      if (!this.ctx.town?.society?.thoughts?.spoken(speaker,other,invite)) return;
    } else if (invite && !this.ctx.town?.gatherings?.spoken(speaker, other, invite)) return;
    // A live reply can be longer than the placeholder in the queue.
    // Let the speech bubble fade before the other person speaks.
    const duration = Math.min(5.5, 1.8 + text.length * 0.055);
    this.sys.say(speaker, text, duration);
    if(invite?.report)c.disputed=spoken(this.ctx,invite.report);
    if(line===c.newsLine && speaker===c.a)c.told=true;
    (c.spoken ||= []).push({ who: speaker.name, text,...(invite?.report?{account:true}:{}) });
    speaker.listening = false; other.listening = true;
    return duration + .3;
  }
  // Called a few times per second with the list of visible-ish outdoor NPCs.
  scan(active, dt) {
    this.t += dt; if (this.aiCooldown > 0) this.aiCooldown -= dt;
    for (const n of active) { if (n.chatCool > 0) n.chatCool -= dt; if (n.greetCool > 0) n.greetCool -= dt; }
    const cell = 6, grid = new Map();
    for (const n of active) { const k = crowdKey(Math.floor(n.position.x / cell), Math.floor(n.position.z / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(n); }
    const h = this.ctx.time.hour;
    for (const a of active) {
      if (!this.canChat(a)) continue;
      const cx = Math.floor(a.position.x / cell), cz = Math.floor(a.position.z / cell);
      for (let ix = -1; ix <= 1 && !a.chatWith; ix++) for (let iz = -1; iz <= 1 && !a.chatWith; iz++) {
        const cellmates = grid.get(crowdKey(cx + ix, cz + iz)); if (!cellmates) continue;
        for (const b of cellmates) {
          if (b === a || a.walkWith === b || !this.canChat(b)) continue;
          const d = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
          let r = this.rel(a, b);
          // pub / café huddles: strangers get talking too
          if (!r && a.frontSpot && b.frontSpot && a.frontSpot.group === b.frontSpot.group && this.rnd() < 0.3) { this.bond(a, b, 5, 'acquaintance'); r = this.rel(a, b); }
          const grudge = this.minds?.avoids?.(a.id, b.id) || this.minds?.avoids?.(b.id, a.id);
          if (grudge || r?.aff < -10 || estranged(this.ctx,a,b)||estranged(this.ctx,b,a)) continue;
          if (r?.aff > 15 && d < PASS_R + 1.5 && a.greetCool <= 0 && a.speed > 0.3 && !a.gestureTemp &&
              !a.onPhone && this.sys.walker.fix.clear(a.position.x, a.position.z, b.position.x, b.position.z)) {
            a.gestureTemp = { g: 'wave', t: 1.6 };
            a.greetCool = 40;
          }
          // The bench itself blocks a walking route between its occupants.
          const neighbours = a.animMode === 'sit' && b.animMode === 'sit' && a.bench?.benchIndex != null && a.bench.benchIndex === b.bench?.benchIndex;
          if (d < CHAT_R && r && r.aff > -10 && (neighbours || this.sys.walker.fix.clear(a.position.x, a.position.z, b.position.x, b.position.z))) {
            const soc = (a.traits.includes('chatty') || a.traits.includes('gossip') ? 0.3 : 0) + (a.needs.social < 0.3 ? 0.2 : 0) + (extroversion(a.persona) - 0.5) * 0.2;
            const bump = r.aff > 25 && a.speed > 0 && b.speed > 0 && a.goal?.place !== b.goal?.place;
            const base = 0.18 + soc + r.aff / 300 + (bump ? 0.25 : 0);
            // near the player, Jev judges whether these two would stop (cheap, batched, cached per pair); else the old roll
            if (this.sys.decide?.available() && this.sys.distToPlayer(a) < 32 && !a.chatAsk && !b.chatAsk) {
              a.chatAsk = b.chatAsk = true; a.chatCool = 15; const roll = this.rnd();
              const epoch=this.sys.decide.planEpoch;
              this.sys.decide.chatChance(a, b, r).then((p) => {
                if(this.sys.decide.planEpoch!==epoch)return;
                a.chatAsk = b.chatAsk = false; const D = this.sys.decide, src = p == null ? 'fallback' : 'jev';
                const yes = roll < (p ?? base); if (p == null) D.stats.chatFallback++; D.stats[yes ? 'chatYes' : 'chatNo']++; D.count('npc chat', src, yes ? 'stop' : 'walk on');
                a.chatCool = b.chatCool = 0;
                if (yes && this.canChat(a) && this.canChat(b) && Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) < CHAT_R * 1.7) this.startChat(a, b);
                else a.chatCool = 15;
              });
              break;
            }
            if (this.rnd() < base) { this.startChat(a, b); break; }
            a.chatCool = 15; // don't re-roll every scan
          } else if (d < PASS_R && a.greetCool <= 0 && a.speed > 0.3 && (r || (a.traits.includes('cheerful') && this.rnd() < 0.3))) {
            a.greetCool = 25 + this.rnd() * 30;
            if (!this.sys.bubbles.has(a) && this.rnd() < 0.55) this.sys.say(a, Lines.passGreeting(() => this.rnd(), a, b, h), 2.2);
          }
        }
      }
    }
  }
  // Player awareness: look at them, remark, greet if they've been kind.
  noticePlayer(near, playerPos, dt) {
    for (const n of near) {
      const d = Math.hypot(n.position.x - playerPos.x, n.position.z - playerPos.z);
      if (d < 7 && !n.chatWith && this.ctx.awareness?.canSee?.(n,this.ctx.player)!==false) {
        n.lookAt = { x: playerPos.x, z: playerPos.z, y: playerPos.y + 1.6 };
        if (!n.sawPlayer) { n.sawPlayer = true; this.playerSeenCount++; if (this.rnd() < 0.25) this.remember(n, 'Saw a stranger about town. New face.', { notable: !this.minds, about: 'player', kind: 'seen', key: 'seen:player', valence: 0.05 }); }
        if ((n.remarkCool || 0) <= 0 && d < 4.5 && !this.sys.bubbles.has(n) && !n.talkingToPlayer) {
          const p = n.relationshipWithPlayer > 30 ? 0.7 : 0.16;
          n.remarkCool = 50 + this.rnd() * 60;
          const thanks=thankYou(this.ctx,n);
          if (thanks||this.rnd()<p) {
            this.sys.say(n,thanks?.say||Lines.playerRemark(()=>this.rnd(),n,this.sys.infoFor(n)),3.2);
            if(thanks)spoken(this.ctx,thanks);
            if(n.relationshipWithPlayer>30&&n.speed<0.3)n.gestureTemp={g:'wave',t:1.8};
          }
        }
      } else if (n.lookAt && !n.talkingToPlayer && !n.chatWith) n.lookAt = null;
      if (n.remarkCool > 0) n.remarkCool -= dt;
    }
  }
  // Something happened in town at (x,z): nearby people saw it.
  witness(desc, x, z, radius = 30, opts = {}) {
    for (const n of this.sys.list) {
      if (n.hidden || n.inside) continue;
      if (Math.hypot(n.position.x - x, n.position.z - z) > radius) continue;
      if(this.ctx.awareness?.sense&&this.ctx.awareness.sense(n,{position:{x,z}},{sight:radius,detail:Math.min(radius,15)})!=='seen')continue;
      const close = Math.hypot(n.position.x - x, n.position.z - z) < 12;
      this.remember(n, desc.startsWith('Saw') || desc.startsWith('I ') ? desc : `Saw ${desc}`, { notable: this.minds ? close && !!opts.notable : true, about: opts.about, kind: opts.kind || 'event', valence: opts.valence ?? 0 });
      if (opts.react !== false && this.rnd() < 0.5) this.sys.later(0.2 + this.rnd() * 0.9, () => this.sys.say(n, Lines.witnessLine(() => this.rnd(), n), 2.5));
      n.lookAt = { x, z };
    }
  }
}
