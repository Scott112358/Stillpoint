// Campaigning by phone: a text or a call to someone that brings up the vote counts as canvassing, the same as a
// conversation face to face (town/player.js listens for that on npc:dialogueEnd and keeps T.election.canvassed).
// town/ has no exported canvass function, so this uses ctx.town.canvass(npcId, text, via) if it ever appears, else the
// same rule on the public-enough ctx.town.T: the player must be standing, during nominations or the campaign, once per
// voter, plus the same memory. Backing a candidate by name in a text leaves that person a memory of it.
const VOTE_RX = /\b(vote|votes|voting|mayor|election|elect|ballot|hustings|standing for|stand for)\b/i;

export function canvassByPhone(ctx, npcId, text, via = 'text') {
  const town = ctx.town; if (!town || town.stub || !npcId || !text) return false;
  try {
    if (typeof town.canvass === 'function') return !!town.canvass(npcId, text, { via });
    const T = town.T, E = T?.election, c = E?.cur; if (!c || !['campaign', 'nominations'].includes(c.phase)) return false;
    const named = (c.candidates || []).find((k) => k.npcId !== 'player' && k.name && new RegExp(`\\b${k.name.split(' ')[0]}\\b`, 'i').test(text));
    if (!VOTE_RX.test(text) && !named) return false;
    if (c.candidates.some((k) => k.npcId === 'player') && VOTE_RX.test(text) && Array.isArray(E.canvassed) && !E.canvassed.includes(npcId)) {
      E.canvassed.push(npcId);
      T.U?.remember?.(npcId, `The newcomer ${via === 'call' ? 'rang' : 'texted'} me asking for my vote. They're standing for mayor.`, { about: ['player'], valence: 0.2 });
      return true;
    }
    if (named && VOTE_RX.test(text)) { T.U?.remember?.(npcId, `The newcomer ${via === 'call' ? 'told me on the phone' : 'texted me'} they're backing ${named.name} for mayor.`, { about: ['player', named.npcId], valence: 0.1 }); return true; }
  } catch (e) { console.warn('[phones] canvass', e); }
  return false;
}
