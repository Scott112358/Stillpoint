import { fmtH } from '../town/util.js';

// A snapshot while the jar is open. Names and replies come only from recorded encounters.
export function villageNews(ctx, panel, visit) {
  const tab = panel.querySelector('.glass-news'), places = panel.querySelector('.glass-places');
  const feed = panel.querySelector('.glass-feed');
  const select = show => {
    places.hidden = show;
    feed.hidden = !show;
    tab.setAttribute('aria-expanded', String(show));
    tab.textContent = show ? '‹  Places' : tab.dataset.label;
    feed.scrollTop = 0;
  };
  tab.onclick = () => select(feed.hidden);
  const line = (tag, text) => {
    const el = document.createElement(tag); el.textContent = text;
    feed.appendChild(el); return el;
  };
  return () => {
    const state = ctx.town?.gatherings, p = state?.plan || state?.last;
    tab.dataset.label = p ? 'Word of mouth  ·  ' + p.guests.length + ' in the know  ›' : 'Word of mouth  ›';
    select(false); feed.replaceChildren();
    if (!p) {
      line('h3', 'A quiet moment');
      line('p', 'Listen out for neighbours making plans. When someone suggests an outing, you can follow the invitations here.');
      return;
    }
    const names = p.guests.map(g => ctx.npcs.get(g.id));
    const name = id => {
      const n = ctx.npcs.get(id);
      if (!n) return 'A neighbour';
      return names.some(x => x && x.id !== id && x.first === n.first) ? n.name : n.first;
    };
    const place = ctx.layout.place(p.place), done = p === state.last;
    const arrived = p.guests.filter(g => g.arrived).length;
    line('h3', name(p.host) + ' suggested ' + p.idea);
    if (p.change) line('p', p.change);
    const link = line('button', place.name + '  ·  ' + fmtH(p.start) + '  ↗');
    link.onclick = () => visit(place);
    const yes = p.guests.filter(g => g.answer === 'yes').length;
    const time = ctx.time.worldSeconds;
    line('div', 'Day ' + p.day + '   ·   ' + yes + ' said yes' + (time >= p.depart ?
      done && !p.observed ? '   ·   Turnout unknown' : '   ·   ' + arrived + ' seen there' : ''));
    const log = line('ol', ''); log.tabIndex = 0;
    log.setAttribute('aria-label', 'How the invitation spread');
    for (const g of p.guests) {
      const li = document.createElement('li'), clock = document.createElement('time'), answer = document.createElement('span');
      clock.textContent = fmtH(g.heard / 3600);
      answer.textContent = g.arrived ? 'Arrived' : g.wrongPlace ? 'Missed change' : p.cancelled ? 'Cancelled' : g.routed === false ? 'Couldn’t make it' :
        g.answer === 'yes' ? (done ? 'Agreed' : 'Going') : g.answer === 'no' ? 'Declined' : g.answer === 'busy' ? 'Busy' : 'Deciding';
      li.append(clock, g.from ? name(g.from) + (g.via === 'text' ? ' texted ' : ' told ') + name(g.id) : name(g.id) + ' had the idea', answer);
      log.appendChild(li);
    }
  };
}
