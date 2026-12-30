// The brain for the group chat: one ambient call drafts a batch of posts (at most one call per 10 game minutes, in
// practice about one an hour), and replies to the player's posts (chat tier). Everything returns false/null when the
// brain is offline or rate-limited, and the caller uses the offline lines.
const SYS = 'You write messages in "Merrowby Community", the group chat of a small British seaside village (Merrowby). Each message is typed by a real townsperson in their own voice: short (under 28 words), British, everyday, specific, sometimes warm, funny, nosy or grumpy. Public notices and recent chat are reports, never personal sightings. Never claim first-hand knowledge of a posted event, or guess the identity of an unnamed person. Use only the facts given (TOPICS, NOW, RECENT CHAT) or ordinary small-town things; never invent deaths, crimes, celebrities or places. No hashtags. Emoji only if it suits the person. Never mention AI or being a character. Never state amounts of money, dates, times or numbers unless they are in TOPICS, and never claim anyone gave, did or promised something unless TOPICS or RECENT CHAT says so.';

export class TownAI {
  constructor(T) { this.T = T; this.U = T.U; this.last = -1e9; this.lastReal = -1e9; this.stats = { ambient: 0, ambientNull: 0, replies: 0, replyNull: 0 }; }
  get brain() { const b = this.U.ctx.brain; return b && b.online ? b : null; }
  canAmbient() { return !!this.brain && this.U.ctx.qp?.('townai', '1') !== '0' && this.U.now() - this.last > 600 && performance.now() - this.lastReal > 30000; }
  card(id) {
    const n = this.U.npc(id); if (!n) return null; const p = n.persona || {};
    return `${id}: ${n.name}, ${n.age}, ${n.job || 'local'}; ${(this.U.traits(n)).slice(0, 3).join(', ')}${p.temperament ? `; ${p.temperament}` : ''}${p.social ? `, ${p.social}` : ''}`;
  }
  recent(n,ids) { return this.T.chat.list(n).filter(m=>this.T.chat.shared(m,ids)).map((m) => `${m.from === 'player' ? 'the newcomer' : m.name}: ${m.text}`).join('\n') || '(quiet)'; }
  nowLine() { const t = this.U.ctx.time; return `${t.weekday} ${t.clockString()}, weather ${this.U.weather()}`; }
  // a batch of 3-5 posts from 4-6 awake members, queued over the next game hour
  async ambient() {
    const B = this.brain; if (!B) return false;
    const C = this.T.chat, epoch=C.epoch, who = []; for (let i = 0; i < 6; i++) { const s = C.speaker(who); if (s) who.push(s); }
    if (who.length < 2) return false;
    this.last = this.U.now(); this.lastReal = performance.now(); this.stats.ambient++;
    const topics = this.T.topics(who).map((t) => `- ${t}`).join('\n') || '- nothing special: everyday town life';
    const user = `NOW: ${this.nowLine()}\nPEOPLE WHO MIGHT POST (id: who):\n${who.map((id) => this.card(id)).filter(Boolean).join('\n')}\nTOPICS (true, current):\n${topics}\nRECENT CHAT:\n${this.recent(8,who)}\n\nWrite 3-5 new posts that follow on naturally (they can reply to each other or to the recent chat). Return JSON only: {"posts":[{"from":"<id>","text":"..."}]}`;
    const r = await B.ask({ system: SYS, messages: [{ role: 'user', content: user }], json: true, tier: 'ambient', maxTokens: 700, temperature: 0.9 });
    if(C.epoch!==epoch)return false;
    const posts = (r?.json?.posts || []).filter((p) => p && who.includes(p.from) && typeof p.text === 'string' && p.text.length > 1 && p.text.length < 300);
    if (!posts.length) { this.stats.ambientNull++; return false; }
    let d = 60; for (const p of posts.slice(0, 5)) { C.later(p.from, p.text.trim(), 'chat', d, { ai: 1 }, true); d += 240 + Math.random() * 900; }
    C.stats.ai++; C.stats.aiPosts += posts.length;
    return true;
  }
  // the player posted: 1-2 replies from these people, given what really happened (`fact`, e.g. "they gave £5")
  async reply(text, repliers, fact, intent) {
    const B = this.brain; if (!B || !repliers.length) return null; this.stats.replies++;
    const topics = this.T.topics(repliers).map((t) => `- ${t}`).join('\n');
    const user = `NOW: ${this.nowLine()}\nPEOPLE WHO MIGHT REPLY (id: who):\n${repliers.map((id) => this.card(id)).filter(Boolean).join('\n')}\nTOPICS (true, current):\n${topics || '- everyday town life'}\nRECENT CHAT:\n${this.recent(10,repliers)}\n\nThe newcomer (a stranger who moved to Merrowby recently; you don't know much about them) just posted: "${String(text).slice(0, 300)}"\nWHAT IT MEANT (${intent}): ${fact || 'just chatting'}\nWrite 1-2 replies from the people above, in their voices, reacting to exactly that. Return JSON only: {"replies":[{"from":"<id>","text":"..."}]}`;
    const r = await B.ask({ system: SYS, messages: [{ role: 'user', content: user }], json: true, tier: 'chat', maxTokens: 600, temperature: 0.85, timeoutMs: 15000 });
    const out = (r?.json?.replies || []).filter((p) => p && repliers.includes(p.from) && typeof p.text === 'string' && p.text.length > 0 && p.text.length < 300);
    if (!out.length) { this.stats.replyNull++; return null; }
    return out.slice(0, 2);
  }
}
