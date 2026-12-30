import { ITEMS } from '../player/needs.js';
import { available, giftRefusal, held, range, receive } from '../npc/handover.js';

// Only sealed, ordinary goods. The parcel is the single copy of the item
// between leaving the bag and being opened by the addressee.
const packable = new Set(['water','crisps','chocolate','protein_bar','newspaper','catfood','cat_treats','formula','nappies']);
const resident = n => n && !n.departed && !n.despawned && !n.life?.dead && n.age >= 18 && n.role !== 'story';
const rounds = (n, hour) => n?.jobKey === 'postie' && available(n) && !n.life?.hospital && !n.life?.today?.off &&
  n.plan?.some(b => b.kind === 'rounds' && b.s <= hour && hour < b.e);
const label = p => ITEMS[p.item].name + ' for ' + p.name;
const office = 'Parcel Office';

export function stationPost(A, atOffice) {
  const {ctx, state:S, say} = A;
  S.parcel = null;
  S.postReceipt = '';
  const now = () => ctx.time.worldSeconds;
  const door = id => ctx.world.doorOf(id);
  const who = id => id ? ctx.npcs.get(id) : null;
  const mail = () => held(ctx).filter(it => packable.has(it.id) && !it.commitment);
  const choices = () => A.known().map(p => who(p.id)).filter(n => resident(n) && n.home && door(n.home));
  const pick = (text, options) => ctx.ui.showChoice({title:office, text, options, cancelable:true});
  const courier = p => who(p.courier);
  const ourRoute = (n,p) => n?.override?.post === p.key;
  function release(p) {
    const n = courier(p);
    if (ourRoute(n,p)) n.setOverride(null);
    p.courier = null;
  }
  const command = (p,n,d) => {
    n.setOverride({type:'goTo', x:d.x, z:d.z, post:p.key});
    p.courier = n.id;
    p.since = now();
  };
  function back(p, why) {
    release(p);
    p.returned = why;
    say(why + ' Collect your parcel at Central.', 6);
  }
  function status(p) {
    if (p.returned) return p.returned + ' Ready to reclaim.';
    if (p.delivered) return 'Through the letterbox. Waiting for ' + p.name + ' to open it.';
    const n = courier(p);
    if (!n) return 'Awaiting the next post round.';
    return n.name + (p.picked ? ' is delivering it.' : ' is coming to collect it.');
  }
  function tick() {
    const p = S.parcel;
    if (!p || p.returned || ctx.time.paused || ctx.time.hold) return;
    const to = who(p.to), dest = door(p.home);
    if (!resident(to) || to.home !== p.home || !dest) return back(p, 'The address is no longer current.');
    if (p.delivered) {
      if (!to.inside || to.at !== p.home || to.carried || to.onBus || to.driving ||
          to.life?.hospital || to.life?.collapsed || to.goalBlock?.kind === 'sleep') return;
      if (giftRefusal(ctx,to,p.item,1)) return back(p, to.name + ' declined your parcel.');
      S.parcel = null;
      receive(ctx,to,p.item,1,'post');
      S.postReceipt = to.name + ' opened your parcel · ' + ITEMS[p.item].name + ' · Day ' + ctx.time.day;
      say(S.postReceipt, 5);
      return;
    }
    if (ctx.life?.dispatch?.fx?.closed?.('station')) {
      if (p.picked) return back(p, 'Delivery interrupted.');
      release(p);
      return;
    }
    let n = courier(p);
    if (n && (!rounds(n,ctx.time.hour) || !ourRoute(n,p) || now() - p.since > 7200)) {
      release(p);
      if (p.picked) return back(p, 'Delivery interrupted.');
      p.retry = now() + 300;
      return;
    }
    if (!n) {
      if (p.picked) return back(p, 'The delivery could not be completed.');
      if (now() < p.retry) return;
      n = ctx.npcs.list.find(q => rounds(q,ctx.time.hour) && q.goalBlock?.kind === 'rounds' &&
        !q.override && !q.chatWith && !q.talkingToPlayer && !q.inside && !q.waitingCross && !ctx.commitments?.busy?.(q));
      if (!n) { p.retry = now() + 60; return; }
      command(p,n,door('parcels'));
      return;
    }
    if (n.talkingToPlayer) return;
    if (range(n.position, p.picked ? dest : door('parcels')) > 1.8) return;
    if (!p.picked) {
      p.picked = true;
      command(p,n,dest);
      n.remember?.('I picked up a parcel at Central for ' + p.name + '.', {kind:'work', about:'player'});
    } else {
      p.delivered = true;
      n.remember?.('I delivered the parcel for ' + p.name + '.', {kind:'work', about:p.to});
      say(n.name + ' delivered your parcel to ' + p.name + '’s door.', 5);
      release(p);
    }
  }
  async function open() {
    if (!atOffice()) return;
    if (ctx.time.paused) return say('Let time run to use the parcel office.');
    const p = S.parcel;
    if (p) {
      const reclaim = p.returned || !p.picked;
      const choice = await pick(label(p) + '\n' + status(p), [
        ...(reclaim ? [{label:'Take it back', value:'take'}] : []), {label:'Close', value:'close'}]);
      if (choice === 'take' && reclaim && atOffice() && !ctx.time.paused && S.parcel === p && (!p.picked || p.returned)) {
        if (!ctx.player.inventory.add(p.item,1)) return say('Make some space in your bag.');
        release(p); S.parcel = null;
        say(ITEMS[p.item].name + ' returned to your bag.');
      }
      return;
    }
    const recipients = choices(), goods = mail();
    const issue = !recipients.length ? 'Meet a neighbour first. You can send a gift to an adult you know.' :
      !goods.length ? 'Bring something sealed, such as water, crisps or chocolate.' : '';
    const item = await pick([S.postReceipt, 'Local post · one item per round, free of charge. A postie must collect it before it can be delivered.', issue]
      .filter(Boolean).join('\n'), issue ? [{label:'Close',value:null}] : goods.map(it => ({label:it.name, value:it.id})));
    if (!item || !atOffice() || S.parcel) return;
    const id = await pick('Send ' + ITEMS[item].name + ' to a neighbour’s home?', recipients.map(n =>
      ({label:n.name, value:n.id, hint:ctx.layout.place(n.home)?.name})));
    const to = choices().find(n => n.id === id);
    if (!to || !atOffice() || ctx.time.paused || S.parcel) return;
    if (!mail().some(it => it.id === item) || !ctx.player.inventory.remove(item,1)) return say('That item is no longer in your bag.');
    S.parcel = { key:'post/' + now() + '/' + id, item, to:id, name:to.name, home:to.home };
    say(label(S.parcel) + ' · waiting for collection.',5);
  }
  ctx.bus.on('game:loaded', () => {
    // The NPC save restores normal routines. Only restore our own route,
    // and never disturb patrols, fire evacuations or a change of shift.
    for (const n of ctx.npcs.list) if (n.override?.post) n.setOverride(null);
    const p = S.parcel, n = p && courier(p);
    if (!n || p.returned || p.delivered || n.override || !rounds(n,ctx.time.hour) ||
        ctx.life?.dispatch?.fx?.closed?.('station')) return;
    const dest = door(p.picked ? p.home : 'parcels');
    if (dest) command(p,n,dest);
  });
  A.onUpdate(tick);
  return {open, status};
}
