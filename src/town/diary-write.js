import { villageText } from '../core/village-name.js';
// Turns a day's scored items into a diary entry: { day, weekday, weather, headline, paras:[{text, kind, items, people}], items }.
// compose() is the offline writer (deterministic per day, readable on its own). askAI() rewrites the same facts once per day
// through ctx.brain.ask (think tier) and the result is accepted only if it invents no people, figures or times.
import { pickBy, hash, cap, TAILS, WEATHER, CONNECT, THEME_IN, WX_LINES } from './diary-words.js';

const WEEKDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const THEME = { fire: 'danger', emergency: 'danger', health: 'health', town: 'town', stranger: 'stranger', meet: 'people', home: 'people', dream: 'people', rumour: 'people', shop: 'shops', money: 'shops', closed: 'shops', work: 'shops', weather: 'weather' };
const ORDER = ['danger', 'town', 'people', 'shops', 'stranger', 'health'];
const QUIET_HEAD = ['A quiet one in Merrowby', 'Nothing much, and nicely done', 'The town keeps its own counsel', 'A day of small mercies'];
export const slim = (it) => ({ id: it.id, kind: it.kind, clock: it.clock, hour: it.hour, text: it.text, head: it.head || it.text, w: +it.w.toFixed(2), npcs: it.npcs || [], place: it.place || null, at: it.at || null, count: it.count || 1 });
const soft = (s) => (/^(The|A|An|Fire|Rain|Sea|Police|Paramedics|Money|Someone|Wages|Crews|Trade) /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const people = (its) => [...new Set(its.flatMap((i) => i.npcs || []))].slice(0, 5);

export function compose(D, ctx, day, items, { live = false } = {}) {
  const weather = D.weatherOf(day), W = WEATHER[weather] || WEATHER.clear, weekday = WEEKDAY[(day - 1) % 7];
  const all = items.filter((i) => i.kind !== 'weather');
  const picked = [...all].sort((a, b) => b.w - a.w || a.id - b.id).slice(0, 14);
  const byTheme = {};
  for (const it of picked) (byTheme[THEME[it.kind] || 'people'] ||= []).push(it);
  for (const k of Object.keys(byTheme)) byTheme[k].sort((a, b) => a.hour - b.hour);
  const top = picked[0];
  const paras = [];
  const lowerable = (t) => /^(The|A|An|Fire|Rain|Sea|Police|Paramedics|Money|Someone|Wages|Crews|Trade) /.test(t);
  const lc = (t) => (lowerable(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const para = (its, theme, tail) => {
    const parts = its.map((it, i) => {
      const h = hash(`${day}${it.id}`), t = it.text;
      if (i === 0) { const lead = pickBy(`${day}${theme}in`, THEME_IN[theme] || ['']); return lead && lowerable(t) ? `${lead} ${lc(t)}` : t; }
      if (h % 3 === 0) return t;
      if (lowerable(t) && h % 3 === 1) return `${CONNECT[h % CONNECT.length]} ${lc(t)}`;
      return it.clock && /^(meet|fire|emergency|closed|stranger)$/.test(it.kind) && !/(has|have|had been)/.test(t) ? `Around ${it.clock}, ${lc(t)}` : t;
    });
    const text = parts.join(' ') + (tail ? ` ${tail}` : '');
    paras.push({ text, kind: its[0]?.kind || theme, items: its.map((i) => i.id), people: people(its) });
  };
  const used = new Set();
  const take = (arr, n) => { const out = arr.filter((i) => !used.has(i.id)).slice(0, n); out.forEach((i) => used.add(i.id)); return out; };
  if (top && top.w >= 0.6) {
    // lead: the top item plus its theme-mates
    const th = THEME[top.kind] || 'people', mates = byTheme[th] || [];
    const lead = [top, ...mates.filter((i) => i !== top).slice(0, 1)]; lead.forEach((i) => used.add(i.id));
    para(lead, th, villageText(pickBy(`${day}lead`, TAILS.lead)));
  } else {
    paras.push({ text: `Nothing in ${villageText("Merrowby")} made it into the book today. ${villageText(pickBy(`${day}q`, TAILS.quiet))}`, kind: 'weather', items: [], people: [] });
  }
  for (const th of ORDER) {
    const its = take(byTheme[th] || [], 3); if (!its.length) continue;
    para(its, th, hash(`${day}${th}`) % 2 ? villageText(pickBy(`${day}${th}t`, TAILS[th] || [])) : '');
  }
  const wxIts = items.filter((i) => i.kind === 'weather');
  const wxTxt = wxIts.length ? `${wxIts.slice(0, 3).map((i) => i.text).join(' ')} ` : '';
  paras.push({ text: `${pickBy(`${day}wl`, WX_LINES[weather] || [W.line])} ${wxTxt}${pickBy(`${day}w`, TAILS.weather)}`.replace(/\s+/g, ' ').trim(), kind: 'weather', items: wxIts.map((i) => i.id), people: [] });
  // a thin day stays short and honest (no "1 thing" filler); "today so far" says the day is still going
  if (paras.length < 3 && !live) paras.push({ text: all.length > 1 ? 'A quiet one, all told, and nobody complained.' : 'Otherwise a quiet one, and nobody complained.', kind: 'misc', items: [], people: [] });
  paras.push({ text: live ? 'More to come, no doubt, before the lamps go on.' : villageText(pickBy(`${day}x`, TAILS.close)), kind: 'misc', items: [], people: [] });
  const headline = top && top.w >= 0.6 ? cap(top.head.replace(/[.]+$/, '')) : villageText(pickBy(`${day}h`, QUIET_HEAD));
  return { day, weekday, weather, headline, paras: paras.slice(0, 8), items: [...picked, ...wxIts].sort((a, b) => a.hour - b.hour).map(slim), ai: false, live, clock: ctx.time.clockString() };
}

// ── AI rewrite ──
const STOP = new Set(['The', 'A', 'An', 'And', 'But', 'In', 'On', 'At', 'It', 'Its', 'He', 'She', 'They', 'Nobody', 'Everyone', 'Someone']);
function problems(out, factsTxt, ctx) {
  const t = [out.headline, ...out.paras.map((p) => p.text)].join(' \n ');
  for (const m of t.match(/\d[\d:.,]*/g) || []) if (!factsTxt.includes(m.replace(/[.,]$/, ''))) return `number ${m}`;
  for (const n of ctx.npcs?.list || []) {
    if (n.name && t.includes(n.name) && !factsTxt.includes(n.name)) return `name ${n.name}`;
    if (n.first && n.first.length > 2 && !STOP.has(n.first) && new RegExp(`\\b${n.first}\\b`).test(t) && !factsTxt.includes(n.first)) return `name ${n.first}`;
  }
  return null;
}
export async function askAI(D, ctx, day, items) {
  const facts = [...items].filter((i) => i.kind !== 'weather' || i.w > 1).sort((a, b) => b.w - a.w).slice(0, 16).sort((a, b) => (a.hour ?? 0) - (b.hour ?? 0));
  if (facts.length < 3) return null;
  const wx = D.weatherOf(day), weekday = WEEKDAY[(day - 1) % 7];
  const list = facts.map((f, i) => `[${i + 1}] ${f.clock || ''}: ${f.text}`).join('\n');
  const system = `You write the daily entry of the Merrowby Diary, the town clerk's book for a small, slightly worn British seaside town. Warm, dry, wry, local voice, British spelling, the odd understated joke at the town's expense.
STRICT RULES: use ONLY the numbered facts below. Never invent people, places, numbers, times, causes or events. Use names exactly as given. A wry aside is fine only if it states no new fact. The stranger is "the stranger", never named.
Write a short headline (under 9 words) and 4 to 8 paragraphs of one to three short sentences. Each paragraph lists the fact numbers it draws on in "refs" (the last paragraph may be a closing line with no refs).
Return ONLY JSON: {"headline":"...","paras":[{"text":"...","refs":[1,2]}]}`;
  const user = `Day ${day}, ${weekday}. Weather: ${WEATHER[wx]?.word || wx}.\nFACTS:\n${list}`;
  const res = await ctx.brain.ask({ system, messages: [{ role: 'user', content: user }], json: true, tier: 'think', maxTokens: 1100, temperature: 0.8, timeoutMs: 25000 });
  const j = res?.json; if (!j) return null;
  const paras = Array.isArray(j.paras) ? j.paras.filter((p) => typeof p?.text === 'string' && p.text.trim().length > 12) : [];
  if (typeof j.headline !== 'string' || j.headline.length < 6 || j.headline.length > 90 || paras.length < 4 || paras.length > 9) return false;
  const factsTxt = facts.map((f) => f.text).join(' ') + ` ${D.weatherOf(day)}`;
  const out = {
    items: facts.map(slim),
    headline: j.headline.trim().replace(/^["“]|["”]$/g, ''),
    paras: paras.slice(0, 8).map((p) => {
      const refs = (Array.isArray(p.refs) ? p.refs : []).map((n) => facts[(+n | 0) - 1]).filter(Boolean);
      return { text: p.text.trim(), kind: refs[0]?.kind || 'misc', items: refs.map((r) => r.id), people: people(refs) };
    }),
  };
  const bad = problems(out, factsTxt, ctx);
  if (bad) { D.lastReject = bad; console.info('[diary] AI entry rejected:', bad); return false; }
  if (out.paras.slice(0, -1).some((p) => !p.items.length) && out.paras.filter((p) => !p.items.length).length > 2) return false;
  return out;
}
