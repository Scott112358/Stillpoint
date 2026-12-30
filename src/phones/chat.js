// The player's own words on the phone: typed texts to anyone they have a number for, and ringing them.
// A text is READ on game time (asleep → when they wake; at work → a while; free → a minute or two), then they think
// and type (game time again), so while time is stopped a reply simply waits. The reply comes from
// ctx.npcMind.remote (npc/promises-talk.js): their voice, where they are and what they're doing, what's happening
// around them, their memories of you, and any plan you make is kept for real (phones/plans.js). Offline fallback.
// Calls happen in real time like the 999 call; made in the stillness, they ring once the world moves.
import { roll } from './people.js';
import { asksForAccount, spoken, stillCurrent } from '../npc/interview.js';
import { canvassByPhone } from './canvass.js'; // a text or call about the vote counts as canvassing

export class PhoneChat {
  constructor(ctx, P, net, me, log) {
    this.ctx = ctx; this.P = P; this.net = net; this.me = me; this.log = log;
    this.jobs = new Map(); this.call = null; this.seq = 0; this.aiTimeoutMs = 25000; // a reply slower than this (real ms) falls back
    this.stats = { sent: 0, replies: 0, calls: 0, answered: 0, callLines: 0 };
  }
  get now() { return this.ctx.time.worldSeconds; }
  // save/load: texts sent but not yet answered (so a reply isn't lost), and a clean slate when a save loads
  pending() {
    // During typing, the reply has already changed the world. Deliver its
    // words after a reload without asking the resident to act twice.
    return [...this.jobs.values()].map(j=>({
      id:j.id,readIn:Math.max(30,(j.readAt??this.now)-this.now),hint:j.hint,
      // Private words are authorised only in the live conversation.
      ...(j.state==='typing'?{reply:j.out?.attachment||j.out?.moment?'I’ll leave that for another time.':j.out?.say,
        replyIn:Math.max(0,j.replyAt-this.now),more:j.more,input:j.input,
        ...(j.out?.interview?{interview:true,statement:j.out.statement,setback:j.out.setback,support:j.out.support}:{})}:{})
    }));
  }
  reset() { this.jobs.clear(); this.call = null; }
  restore(list) {
    for(const j of Array.isArray(list)?list:[]){
      if(!j?.id||!this.me.threads.get(j.id)?.msgs.some(m=>m.who==='me')||!this.canText(j.id))continue;
      this.jobs.set(j.id,j.reply?{id:j.id,state:'typing',out:{say:j.reply,interview:j.interview,statement:j.statement,setback:j.setback,support:j.support},input:j.input,more:j.more,replyAt:this.now+(+j.replyIn||0)}:
        {id:j.id,state:'unread',readAt:this.now+(+j.readIn||60),sent:this.now,hint:j.hint||null});
    }
  }
  mind() { return this.ctx.npcMind || null; }
  canText(id) { const n = this.P.npc(id); return !!n && this.P.has(n); }
  // the thread as a chat history for the AI (you = user, them = assistant)
  history(id) {
    const t = this.me.threads.get(id); const out = [];
    for (const m of (t?.msgs || []).slice(-16)) {
      const role = m.who === 'me' ? 'user' : 'assistant';
      if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += `\n${m.text}`; else out.push({ role, content: m.text });
    }
    while (out.length && out[0].role !== 'user') out.shift();
    // texts they sent on their own after your last one (an invite, a reminder) go before it: you're the one being answered
    const lu = out.map((m) => m.role).lastIndexOf('user'); if (lu >= 0 && lu < out.length - 1) out.push(...out.splice(lu, 1));
    return out;
  }
  // ── texts ──
  // o.hint: { kind, line } a reply to fall back on (the Plans app's "running late" → "No worries, I'll wait x")
  send(id, text, o = {}) {
    text = String(text || '').trim().slice(0, 300); if (!text) return false;
    const t = this.me.thread(id), c = this.ctx.time;
    t.msgs.push({ id: `p${++this.seq}_${Math.floor(this.now)}`, who: 'me', text, clock: c.clockString?.(), day: c.day, kind: 'typed' }); t.last = this.now; t.unread = 0;
    const account=asksForAccount(this.ctx,this.P.npc(id),text);
    this.stats.sent++; this.ctx.bus.emit('phones:text', { from: 'player', to: id, text, meta: { kind: 'typed',...(account?{account}:{}) } });
    this.log(`TEXT you → ${t.name}: "${text}"`);
    if (this.P.npc(id) && canvassByPhone(this.ctx, id, text, 'text')) this.stats.canvassed = (this.stats.canvassed || 0) + 1;
    if (!this.canText(id)) return true;
    const j = this.jobs.get(id);
    if (j) { if (j.state !== 'unread') j.more = true; else if (o.hint) j.hint = o.hint; return true; } // read together, or answered after this reply
    this.jobs.set(id, { id, state: 'unread', readAt: this.now + this.readDelay(id), sent: this.now, hint: o.hint || null });
    return true;
  }
  readDelay(id) {
    const n = this.P.npc(id), r = roll(`${id}@${Math.floor(this.now / 60)}`); if (!n) return 600;
    if (n.talkingToPlayer) return 30;
    if (this.P.asleep(n)) return this.net.readDelay(id, 0, `${id}${this.now}`);
    if (this.P.atWork(n)) return (this.P.critical(n) ? 900 : 300) + r * 1200;
    if (n.driving || n.onBus) return 400 + r * 600;
    return 40 + r * 220;
  }
  // "… is typing": from a moment after they read it (the AI round-trip or the offline delay) until the reply lands
  typing(id) { const j = this.jobs.get(id); return !!j && (j.state === 'typing' || j.state === 'thinking' && (this.now - j.readT > 6 || performance.now() - j.aiT0 > 1500)); }
  // a reply that never came (the brain resolved null, threw, or hung): an offline line instead, so nothing sticks
  fallback(n, j, why) {
    if (j.state !== 'thinking') return; this.stats.fallbacks = (this.stats.fallbacks || 0) + 1;
    const last = [...this.history(j.id)].reverse().find((m) => m.role === 'user')?.content || '';
    let say = j.hint?.line || null;
    if (!say) { try { say = this.mind()?.offlineSmallTalk?.(n, last, 'text')?.say || null; } catch {} }
    j.out = { say: say || 'Sorry, can\'t talk right now x' }; j.state = 'typing'; j.replyAt = this.now + 20;
    this.log(`TEXT ${n.name}: reply fell back (${why})`);
  }
  update() {
    if (!this.jobs.size || !(this.ctx.time.worldDt > 0)) return; // game time only
    for (const j of [...this.jobs.values()]) {
      const n = this.P.npc(j.id); if (!n||!this.P.has(n)) { this.jobs.delete(j.id); continue; }
      if (j.state === 'unread' && this.now >= j.readAt) {
        if (this.P.asleep(n)||n.driving||n.life?.collapsed||n.carried) { j.readAt = this.now + 900; continue; }
        j.state = 'thinking'; j.readT = this.now; j.aiT0 = performance.now(); this.P.show(n.id, false, null);
        const hist = this.history(j.id), M = this.mind(), hint = j.hint;
        j.input=hist.at(-1)?.content?.slice(-300);
        const current=()=>this.jobs.get(j.id)===j&&j.state==='thinking'&&!j.more;
        let pr; try { pr = M ? M.remote(n, hist, 'text', {current,offline:hint?.line?()=>hint.line:undefined}) : Promise.resolve({ say: hint?.line || 'ok' }); } catch (e) { pr = Promise.reject(e); }
        Promise.resolve(pr).then((out) => {
          if (j.state !== 'thinking' || this.jobs.get(j.id) !== j) return; // timed out already: the fallback stands
          if(!out&&j.more){
            this.jobs.set(j.id,{id:j.id,state:'unread',readAt:this.now+20,sent:this.now});
            return;
          }
          if (!out?.say) return this.fallback(n, j, 'null');
          j.out = out; j.state = 'typing'; j.replyAt = Math.max(this.now, j.readT + 15) + Math.min(150, 15 + out.say.length * 1.6);
        }).catch((e) => { console.warn('[phones] chat', e); this.fallback(n, j, 'error'); });
      } else if (j.state === 'thinking' && performance.now() - j.aiT0 > this.aiTimeoutMs) { this.fallback(n, j, 'timeout');
      } else if (j.state === 'typing' && this.now >= j.replyAt) {
        this.jobs.delete(j.id); this.stats.replies++;
        if(!stillCurrent(this.ctx,j.out))j.out={say:'Sorry, I need to check that first.',interview:true};
        this.net.text(n.id, 'player', j.out?.say || '…', { kind:'chat',...(j.out?.interview?{account:true}:{}) });
        spoken(this.ctx,j.out);
        n.phoneExchange={at:this.now,channel:'text',player:j.input,reply:j.out?.say};
        if (j.more) this.jobs.set(j.id, { id: j.id, state: 'unread', readAt: this.now + 30, sent: this.now });
      }
    }
  }
  // ── calls ──
  // → { state: 'ringing' | 'queued' | 'nophone' }; the UI polls callState()
  startCall(id) {
    const n = this.P.npc(id); if (!n || !this.P.has(n)) return { state: 'nophone' };
    this.stats.calls++;
    this.call = { id, name: n.name, first: n.first, lines: [], hist: [], state: this.ctx.time.paused ? 'queued' : 'ringing', ringT: 2.8, t0: performance.now(), busy: false };
    return { state: this.call.state };
  }
  // real-time ticking for the call screen (dt = real seconds)
  tickCall(dt) {
    const c = this.call; if (!c) return;
    if (c.state === 'queued' && !this.ctx.time.paused && !this.ctx.time.hold) c.state = 'ringing';
    if (c.state === 'ringing' && !this.ctx.time.paused) {
      c.ringT -= dt; if (c.ringT > 0) return;
      const n = this.P.npc(c.id);
      this.net.call('player', c.id, { reason: 'the stranger rang' }).then((r) => {
        if (this.call !== c) return;
        if (!r?.answered || !n) { c.state = 'noanswer'; this.log(`CALL you → ${c.name}: no answer`); return; }
        c.state = 'live'; c.liveT = performance.now(); this.stats.answered++;
        const hello = this.hello(n); c.lines.push({ who: 'them', text: hello }); c.hist.push({ role: 'assistant', content: hello });
        n.gestureTemp = { g: 'phoneEar', t: 30 }; this.log(`CALL you → ${c.name}: answered`);
      });
      c.state = 'dialling';
    }
    if (c.state === 'live') { const n = this.P.npc(c.id); if (n) n.gestureTemp = { g: 'phoneEar', t: 2 }; }
  }
  hello(n) {
    const rel = n.relationshipWithPlayer || 0, k = n.id + Math.floor(this.now / 600), r = roll(k);
    if (this.P.atWork(n)) return r < 0.5 ? 'Hiya, I\'m at work. Quick one?' : `${n.first} speaking. I'm on shift, what's up?`;
    if (rel > 30) return r < 0.5 ? 'Oh hiya! You alright?' : 'Hello you! What\'s happening?';
    if (rel < -20) return 'What do you want?';
    return r < 0.5 ? `Hello? ${n.first} speaking.` : 'Hello? Who\'s this?';
  }
  async sayOnCall(text) {
    const c = this.call; text = String(text || '').trim().slice(0, 300); if (!c || c.state !== 'live' || !text || c.busy) return null;
    const n = this.P.npc(c.id); if (!n) return null;
    if(!asksForAccount(this.ctx,n,text))c.smallTalk=true;
    c.lines.push({ who: 'me', text }); c.hist.push({ role: 'user', content: text }); c.busy = true; this.stats.callLines++; if (canvassByPhone(this.ctx, c.id, text, 'call')) this.stats.canvassed = (this.stats.canvassed || 0) + 1;
    let out = null;
    if (this.ctx.time.paused) out = { say: '(silence: the world is stopped, and so is their voice, mid-breath)' };
    else { try { out = await this.mind()?.remote(n, c.hist, 'call',{current:()=>this.call===c&&c.state==='live'}); } catch (e) { console.warn('[phones] call', e); } }
    if (this.call !== c) return null;
    if(!stillCurrent(this.ctx,out))out=null;
    const say = out?.say || 'Sorry, you\'re breaking up.'; c.busy = false;
    if(out?.say&&!this.ctx.time.paused)n.phoneExchange={at:this.now,channel:'call',player:text,reply:say};
    c.lines.push({ who: 'them', text: say }); c.hist.push({ role: 'assistant', content: say });
    spoken(this.ctx,out);
    if (out?.action === 'end' || /\b(bye|ta-?ra|see you|cheerio)\b/i.test(say) && /\b(bye|ta-?ra|cheerio|see you)\b/i.test(text)) c.ending = performance.now();
    return say;
  }
  hangUp() {
    const c = this.call; if (!c) return; this.call = null;
    const n = this.P.npc(c.id); if (!n || c.state !== 'live') return;
    const said = c.lines.filter((l) => l.who === 'me').length;
    if(said&&!c.smallTalk){
      n.gestureTemp=null;
      this.ctx.bus.emit('phones:call',{from:'player',to:c.id,answered:true,lines:said,account:true});
      return;
    }
    n.relationshipWithPlayer = Math.min(100, (n.relationshipWithPlayer || 0) + Math.min(4, 1 + said));
    this.P.remember(n.id, `The stranger rang me on my mobile. ${said > 2 ? 'We had a proper chat.' : 'Short and sweet.'}`, { priority: said > 2 ? 'high' : 'low', kind: 'call', about: ['player'], valence: 0.3 });
    n.gestureTemp = null; this.log(`CALL you ↔ ${c.name} ended (${said} lines)`);
    this.ctx.bus.emit('phones:call', { from: 'player', to: c.id, answered: true, lines: said });
  }
}
