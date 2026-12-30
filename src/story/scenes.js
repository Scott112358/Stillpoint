// Story dialogue scenes (Nell, Elias). AI via ctx.brain chat tier with persona + scene notes;
// offline: hand-written beats with keyword reactions. Works with or without a real ui.
import { RULES } from './data/dialogue.js';
import { call, forget, pick } from './util.js';
import { wearing } from '../core/describe.js';
import { interview, spoken, stillCurrent } from '../npc/interview.js';
import { visitSuggestions } from '../npc/visit.js';
import { offerGreeting, planChips } from '../npc/arrangements.js';
import { offlineArrange, planPrompt, PLAN_RULES, settle } from '../npc/promises-talk.js';
import { contactGift, favourInput, favourOptions, resolveFavour } from '../npc/favours.js';
import { chatMessages, closeChat, directReply, exchange, groundReply, locationPrompt, offlineOuting, outingRule, recallChat } from '../npc/conversation.js';

export class SceneRunner {
  constructor(story) { this.story = story; this.ctx = story.ctx; this.active = null; }

  // cfg: { id, actor, persona, script, title, portraitColor, minExchanges, degrade, extraNotes, onExchange, onDone, onClose }
  open(cfg) {
    if (this.active) this.close();
    const s = cfg.script;
    const sc = this.active = { ...cfg, transcript: [], exchanges: 0, considered: 0, done: false, usedKw: new Set() };
    this.story.inScene = true;
    if(cfg.id.startsWith('nell_')&&cfg.actor?.handle){
      const n=sc.npc=cfg.actor.handle;
      sc.previous=recallChat(this.ctx,n);
      if(sc.previous?.scene?.id===cfg.id)sc.exchanges=sc.previous.scene.count;
      n.talkingToPlayer=true;
      n.speed=0;
      n._closeConversation=why=>{
        if(this.active===sc){sc.reason=why;this.close();}
      };
    }
    const opening = (sc.npc&&(contactGift(this.ctx,sc.npc)||offerGreeting(this.ctx,sc.npc)))||sc.previous?.greeting||this._deg(s.opening, cfg);
    sc.transcript.push({ role: 'assistant', content: opening });
    this.story.log('scene', `open ${cfg.id}`);
    cfg.actor?.face?.(this.story.pp().x, this.story.pp().z);
    if (!this.story.uiReal) cfg.actor?.say(opening, 6);
    call(this.ctx.ui, 'openDialogue', {
      npc: cfg.actor?.handle || { id: cfg.actor?.id, name: cfg.actor?.name, story: true },
      title: cfg.title || cfg.actor?.name, portraitColor: cfg.portraitColor,
      opening, greeting: opening, suggestions: (sc.npc&&favourOptions(this.ctx,sc.npc))||visitSuggestions(this.ctx,sc.npc)||(sc.npc&&planChips(this.ctx,sc.npc))||this.suggestions, allowFreeText: true,
      onPlayerSay: (text, meta) => this.say(text, meta),
      onClose: () => this._closed(sc),
    });
    this.story.bus.emit('story:scene', { id: cfg.id, open: true });
    return sc;
  }
  close() { const sc = this.active; if (!sc) return; call(this.ctx.ui, 'closeDialogue'); this._closed(sc); }
  _closed(sc) {
    if (this.active !== sc) return;
    this.active = null; this.story.inScene = false;
    if(sc.npc){
      const n=sc.npc;
      if(sc.exchanged){
        closeChat(this.ctx,n,sc.reason||'player');
        n.metPlayer=(n.metPlayer||0)+1;
        const transcript=sc.transcript.map(m=>({role:m.role==='user'?'player':'npc',text:m.content}));
        this.ctx.bus.emit('npc:dialogueEnd',{npc:n,transcript,why:sc.reason||'player'});
      }
      n._closeConversation=null;
      n.talkingToPlayer=false;
      this.ctx.npcMind?.sys.resumeConversationRoute(n,sc.reason==='interrupted');
    }
    this.story.log('scene', `close ${sc.id} (${sc.exchanges} exchanges${sc.done ? ', done' : ''})`);
    sc.onClose?.(sc);
    this.story.bus.emit('story:scene', { id: sc.id, open: false, done: sc.done });
  }
  _deg(text, cfg) { return cfg.degrade ? forget(text, cfg.degrade()) : text; }

  // what is true right now, so the character never invents the weather or what the player has on
  facts() {
    const t = this.ctx.time, w = this.ctx.world?.weather || 'clear';
    return `Right now: ${t.weekday} ${t.clockString()}, ${w === 'clear' ? (t.daylight < 0.15 ? 'a clear night' : 'clear') : w}. The person you are talking to is wearing ${wearing()}. Mention their clothes, the weather or the time only as stated here; never invent them.`;
  }
  // The player said something. Resolves to {text, mood, suggestions}.
  async say(text, meta) {
    const sc = this.active; if (!sc) return { text: '...' };
    const considered = !!(meta?.considered || meta?.paused || this.ctx.time.paused);
    if (considered) { sc.considered++; this.story.flags.consideredAnswers = (this.story.flags.consideredAnswers || 0) + 1; }
    sc.transcript.push({ role: 'user', content: text || '...' });
    const i = sc.exchanges; const s = sc.script;
    let reply = null, mood = 'warm', answer;
    const mind=sc.npc&&this.ctx.npcMind;
    if(sc.npc){
      const request=favourInput(this.ctx,sc.npc,text,'face');
      answer=request?await resolveFavour(this.ctx,sc.npc,text,request,()=>this.active===sc):
        directReply(this.ctx,sc.npc,text)||interview(this.ctx,sc.npc,text);
      if(answer?.then)answer=await answer;
      if(this.active!==sc)return {text:'…'};
      if(!stillCurrent(this.ctx,answer))return {text:'Sorry, I need to check that first.'};
      reply=answer?.say;
      if(answer)this.ctx.trade?.close?.(sc.npc);
    }
    if (!reply&&this.ctx.brain?.online) {
      const notes = [sc.persona, sc.secret ? `Private (never say outright): ${sc.secret}` : '', `Scene: ${s.notes}`, sc.extraNotes?.() || '',
        considered ? 'They took a long, careful pause before that answer (to you it was instant). You find them unusually thoughtful.' : '',
        i >= (s.beats?.length || 3) ? 'Begin to wrap the scene up warmly.' : '', this.facts(), RULES].filter(Boolean).join('\n\n');
      const plans=mind?[planPrompt(mind,sc.npc,text,'face'),PLAN_RULES,'Reply in JSON {"text":"...","mood":"warm","plan":null,"offer":null}. If changing an agreement, include the full new plan. The latest player request takes precedence over the scene.']: [];
      const system=sc.npc?[notes,outingRule,sc.previous?.prompt,...plans,locationPrompt(this.ctx,sc.npc,text)].filter(Boolean).join('\n'):notes;
      const r = await this.ctx.brain.ask({ system, messages: chatMessages(sc.previous,sc.transcript), json: true, tier: 'chat', maxTokens: mind?350:160, temperature: 0.8, timeoutMs: 12000 });
      const t = (r?.json?.text || (r && !r.json ? r.text : '') || '').toString().trim().replace(/^["']|["']$/g, '');
      if (t && t.length < 500) { reply = t; mood = r?.json?.mood || mood; answer={...r?.json,ai:true}; }
    }
    if(!reply&&sc.npc){
      answer=offlineOuting(this.ctx,sc.npc,text)||(mind&&offlineArrange(mind,sc.npc,text,'face'));
      reply=answer?.say;
    }
    if (!reply) reply = this._offline(sc, text, i, considered);
    if (this.active !== sc) return { text: reply };
    if(sc.npc&&answer&&!answer.settled){
      answer={...answer,say:reply};
      reply=groundReply(this.ctx,sc.npc,text,answer);
    }
    if(mind&&answer&&!answer.settled){
      answer.say=reply;
      const fix=settle(mind,sc.npc,text,answer,'face');
      if(fix)reply=fix;
      if(Number.isFinite(answer.rel))sc.npc.relationshipWithPlayer=Math.max(-100,Math.min(100,(sc.npc.relationshipWithPlayer||0)+answer.rel));
    }
    if(!answer?.settled&&!answer?.arrangement)reply = this._deg(reply, sc);
    sc.transcript.push({ role: 'assistant', content: reply });
    // Arranging a meeting is a side conversation. The next story beat
    // still needs an answer before the scene can progress.
    if(!answer?.arrangement&&!answer?.interview)sc.exchanges++;
    if(sc.npc){
      sc.exchanged=true;
      const follow=exchange(this.ctx,sc.npc,text,{...answer,say:reply},task=>sc.npc.setOverride(task),
        {id:sc.id,count:sc.exchanges});
      if(follow||sc.npc.conversation.ended)setTimeout(()=>{if(this.active===sc)this.close();},1600);
    }
    if (!this.story.uiReal) sc.actor?.say(reply, 6);
    this.story.log('dialogue', `> ${text}  |  ${sc.actor?.name}: ${reply}`);
    if(answer?.interview){
      spoken(this.ctx,answer);
      return {text:reply,mood,suggestions:answer.suggestions};
    }
    if(answer?.arrangement)return {text:reply,mood,suggestions:planChips(this.ctx,sc.npc,answer)||this.suggestions};
    try { sc.onExchange?.(sc, { text, reply, considered }); } catch (e) { console.warn(e); }
    if (!sc.done && sc.exchanges >= (sc.minExchanges ?? 2)) { sc.done = true; try { sc.onDone?.(sc); } catch (e) { console.warn(e); } }
    return { text: reply, mood, suggestions: (sc.npc&&favourOptions(this.ctx,sc.npc))||visitSuggestions(this.ctx,sc.npc)||s.beats?.[sc.exchanges - 1]?.suggestions || [] };
  }

  _offline(sc, text, i, considered) {
    const s = sc.script; const parts = [];
    if (considered && s.praise) parts.push(pick(s.praise));
    for (const k of s.keywords || []) if (!sc.usedKw.has(k) && k.re.test(text)) { sc.usedKw.add(k); parts.push(k.text); break; }
    const beat = s.beats?.[i];
    if (beat) parts.push(beat.text); else if (!parts.length || i === (s.beats?.length || 0)) parts.push(s.closing);
    return parts.slice(-2).join(' ');
  }
  // Suggestions to offer *now* (for ui chips after the opening).
  get suggestions() { const sc = this.active; if (!sc) return []; return sc.exchanges === 0 ? sc.script.suggestions || [] : sc.script.beats?.[sc.exchanges - 1]?.suggestions || []; }
}
