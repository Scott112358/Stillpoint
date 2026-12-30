import { villageText } from '../core/village-name.js';
// The town's news, for the Merrowby Gazette and the noticeboards. Everything here comes from bus events that
// actually happened this game (999 jobs, story events, money appearing on counters in the pause, the bell, a
// gull stealing your ice cream...), with evergreen local items to fill the page on quiet days.
import { headline } from '../story/events/evidence.js';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SERVICE = { fire: 'Fire crews', police: 'Police', ambulance: 'Paramedics' };
const EVER = ['Pier lights to stay on all winter, council confirms', 'Gull steals entire pasty: shocking pictures, page 7', 'Bowls club AGM ends in "frank exchange of views"', 'Tide tables: high water 06:12 and 18:40', 'Allotment marrow "biggest in living memory", says owner of marrow'];
export function makeNews(A) {
  const { ctx } = A, log = [];
  const add = (text, w = 1, kind = 'news', at = null) => { log.push({ day: ctx.time.day, clock: ctx.time.clockString(), text, w, kind, at }); if (log.length > 80) log.shift(); };
  const bus = ctx.bus;
  bus.on('phones:dispatch', (e) => { if (e?.stage === 'resolved') add(`${SERVICE[e.service] || 'Crews'} called to ${A.placeName(e.at)}${e.reason ? `: ${String(e.reason).toLowerCase()}` : ''}`, e.service === 'fire' ? 4 : 2.5, 'emergency', e.at); });
  bus.on('story:event', e => { const story=headline(e); if(story) add(story,3.5,'story'); });
  bus.on('shop:tookPaused', (e) => add(`Mystery money appears on ${A.placeName(ctx.world?.doorOf?.(e?.placeId))} counter: "I never saw anyone," says staff`, 3, 'uncanny'));
  bus.on('activity:bell', (e) => add(e?.night ? 'St Brendan\'s bell rung at dead of night: residents furious, vicar baffled' : 'St Brendan\'s bell rings for no service: "a mystery," says vicar', 3, 'uncanny'));
  bus.on('activity:piano', (e) => add(e?.good ? `Stranger's piano "${e.title}" silences Stopped Clock` : `Pub piano "assaulted", regulars claim`, 1.8, 'pub'));
  bus.on('lives:admitted', () => add('St Agnes reports a busy week on the wards', 1, 'health'));
  bus.on('world:weather', (e) => add(`Weather turns ${e?.weather || 'changeable'}; forecasters "not surprised"`, 0.6, 'weather'));
  bus.on('activity:leisure', (e) => { if (!ctx.time.paused&&e?.version==='gull') add('Seafront gull "a menace": another 99 lost on the prom', 1.6, 'gulls'); });
  // the economy (ECONOMY builder): owners' moves, shocks and businesses in trouble make the paper; adverts run in it
  const econ = (ev, fn) => bus.on(ev, (e) => { if (!e || e.sim) return; try { fn(e); } catch {} });
  econ('econ:decision', (e) => { if (e.action !== 'hold' && e.action !== 'player') add(e.wire || e.text, 1.2, 'business', null); });
  econ('econ:shock', (e) => add(e.text, 2.2, 'business'));
  econ('econ:trade', e=>{if(['startup','venture','newJob','closure','takeover','hours','recovery','investment','petition','refusal','payRise','award','property','notice','strike','cancelled','noStrike'].includes(e.kind))add(e.text,3,'business');});
  econ('econ:struggling', (e) => add(e.how === 'none' ? `${ctx.econ?.shops?.[e.placeId]?.title || 'A local business'} in trouble: "wages and deliveries at risk"` : `${ctx.econ?.shops?.[e.placeId]?.title || 'A local business'} needs a helping hand to stay open`, 2, 'business'));
  const adverts = (channel) => { try { return ctx.econ?.adverts?.(channel) || []; } catch { return []; } };
  const adLine = (a) => `${String(a.text || '').toUpperCase() || 'NOW OPEN'}: ${ctx.econ?.shops?.[a.placeId]?.title || a.placeId}`;
  const today = () => log.filter((n) => n.day >= ctx.time.day - 1).sort((a, b) => b.w - a.w);
  return {
    log, add,
    // The front page is made from the diary: yesterday's most interesting items (real names, real places), then
    // anything big from today's bus events, then evergreen filler on a quiet day. Adverts always run.
    front() {
      const seen = new Set(), stories = [];
      const take = (t) => { t = String(t || '').replace(/[.]+$/, ''); const k = t.toLowerCase(); if (t && !seen.has(k)) { seen.add(k); stories.push(t); } };
      let diaryHead = null;
      try { for (const g of ctx.diary?.gazette?.() || []) { if (stories.length >= 5) break; take(g.head); } diaryHead = stories[0] || null; } catch {}
      for (const n of today()) { if (stories.length >= 5) break; take(n.text); }
      const h = stories.shift() || pick(EVER), rest = stories.slice(0, 3);
      while (rest.length < 3) { const e = pick(EVER); if (e !== h && !rest.includes(e)) rest.push(e); }
      const drift = ctx.time.driftYears;
      if (drift > 0.02) rest.push('Letters: "Does anyone else feel the days have gaps in them?" (Mrs P, Rope Walk)');
      if ((A.state.skimBest || 0) >= 7) rest.push(`Record ${A.state.skimBest}-skip stone seen off the prom`);
      for (const a of adverts('paper').slice(0, 2)) rest.push(`ADVERTISEMENT. ${adLine(a)}`);
      return { headline: h, stories: rest, fromDiary: !!diaryHead };
    },
    notices(where) {
      const out = [];
      for(const {c} of ctx.town?.market?.voice?.cards()||[])out.push('Market card · '+c.line);
      // Read the calendar each time the board opens. A booking can be
      // cancelled, and reserving the room is no guarantee of a turnout.
      const hall = ctx.town?.society?.hall, next = hall?.calendar?.().find(b=>b.visitors);
      if (next) out.push('Village Hall · '+hall.when(next)+' · “'+next.title+'” · '+
        (hall.closed()?'Hall temporarily closed.':hall.spaces(next)?'Visitors welcome.':'Fully booked.'));
      if (where === 'the library') {
        out.push('Library cards are free. Borrow one book for seven days. Late returns cost 50p a day, up to £5.');
        const latest = ctx.library?.notices?.().find(n => n.kind === 'published');
        if (latest) out.push('Day '+latest.day+' · '+latest.text);
        else out.push(villageText('Merrowby Press · Write and publish a book at a free library computer.'));
      } else if (where === "St Brendan's") {
        out.push('The Village Hall welcomes groups of any faith, philosophy or shared interest.');
      }
      if (!next || where === 'Clock Square') out.push('Open Village life and choose Room calendar to check bookings or reserve a free hour.');
      for (const n of today().slice(0, 2)) out.push(`Cutting from the Gazette: "${n.text}"`);
      for (const a of adverts('noticeboard').slice(0, 2)) out.push(`CARD: ${adLine(a)} (until day ${a.until})`);
      for (const a of adverts('offer').slice(0, 1)) out.push(`OFFER: ${adLine(a)}`);
      if ((A.state.post || []).length) out.push('Last collection from this box: 5.30pm.');
      return out;
    },
  };
}
