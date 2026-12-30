// Food and money: hunger rises through the day; breakfast, (packed) lunch and dinner come out of the
// household pantry (ECON), meals out are bought; when the cupboard runs low someone goes shopping; with
// no food and no money people go hungry, get unhappy and ill, and may borrow from family.
// npc.needs.money follows the bank balance (econ.moneyNeed).
import { changedPlan } from '../minds/inquiry-effects.js';
import { line, clamp01 } from './data.js';
import { packForShift, eatPacked } from './meals.js';
import { askForGroceries, deliverGroceries } from './grocery-help.js';
import { checkRequest } from './food-request.js';
import { checkOffer } from './food-offer.js';
import { askRelative, checkRelative } from './family-help.js';

export class Food {
  constructor(S) { this.S = S; this.errandDay = new Map(); this.stats = { meals: 0, wentWithout: 0, eatOut: 0, errands: 0, borrowed: 0, familyDinners: 0, starving: 0 }; }
  // up to two trips a day per household (a second one if the first shop had sold out), at least 2h apart
  errandsToday(hh) { const e = this.errandDay.get(hh); if (!e || e.day !== this.S.day()) return 0; return this.S.now() - e.t < 7200 ? 9 : e.n; }
  newDay(npc) { npc.life.ate = { b: false, l: false, d: false }; npc.life.packed = {}; npc.life.missedMeal=null; }
  tick(npc, dtH) {
    const S = this.S, L = npc.life, n = npc.needs, h = S.hour(), st = L.status;
    if (L.foodDrop) deliverGroceries(S,npc);
    if (L.foodRequest) checkRequest(S,npc);
    if (L.supportVisit) checkOffer(S,npc);
    if (L.today.funds) checkRelative(S,npc);
    const asleep = st && /^asleep/.test(st.activity);
    n.hunger = clamp01(n.hunger + dtH * (asleep ? 0.012 : L.hospital ? 0 : 0.05));
    if (n.hunger > 0.85) { L.hungerDays = (L.hungerDays || 0) + dtH / 24; L.happy = clamp01(L.happy - 0.02 * dtH); } else L.hungerDays = Math.max(0, (L.hungerDays || 0) - dtH / 12);
    if (L.hospital) { n.hunger = Math.min(n.hunger, 0.3); return; } // hospital food
    const ate = L.ate || (L.ate = { b: false, l: false, d: false });
    const b = st?.kind, place = st?.place, home = place === npc.home && b === 'home' && st.home;
    if (asleep || L.collapsed || L.dead) return;
    // breakfast at home once up
    if (!ate.b && home && h < 11.5 && (/eating breakfast|getting( the kids)? ready/.test(st?.activity || '') || (h > 9.5 && !L.acts?.some(a=>a.act==='eating breakfast'&&a.s>h)) || st.activity==='resting, poorly' && h>=8)) { ate.b = true; this.meal(npc, 'breakfast', npc.home, 0.35); }
    if (!ate.b && h >= 11.5) ate.b = true;
    if (home && ate.b) packForShift(S,npc,h);
    // lunch: at home, a packed lunch at work or school, or bought out (eat block)
    if (!ate.l && h >= 12.2 && h < 15) {
      if (home && !L.acts?.some(a=>a.act==='having lunch'&&a.s>h&&a.s<15)) {
        if (!eatPacked(this,npc,'l')) { ate.l = true; this.meal(npc, 'lunch', npc.home, 0.35); }
      } else if (place && (b==='school' || b==='work' || b==='rounds' || b==='browse' || place==='park')) {
        if (!eatPacked(this,npc,'l') && b==='school') {
          ate.l=true;
          this.missed(npc,'lunch',npc.home,'nothing packed for school');
        }
      }
    }
    if (!ate.l && h >= 15) ate.l = true;
    // dinner: at home (with whoever's in), at a friend's, or at the pub
    if (!ate.d && h >= 17.9) {
      if (home && (st.activity?.startsWith('having dinner') || h >= 19.2)) {
        if (!eatPacked(this,npc,'d')) { ate.d = true; if (this.meal(npc,'dinner',npc.home,0.5)) this.together(npc); }
      } else if (h>=18.5 && (b==='work' || b==='rounds')) eatPacked(this,npc,'d');
    }
    // money comfort follows the bank
    if ((L.moneyT = (L.moneyT || 0) + dtH) > 1) { L.moneyT = 0; const E = S.econ(); if (E?.moneyNeed) { try { n.money = E.moneyNeed(npc.id); } catch {} } }
  }
  meal(npc, which, hhId, fill) {
    const S = this.S, E = S.econ(), n = npc.needs, L = npc.life;
    if (!E?.consume) { S.ctx?.wellbeing?.meal?.(npc,fill,false); n.hunger = clamp01(n.hunger - fill); return true; }
    const ok = E.consume(hhId, { food: 1 }); const drink = ok && E.consume(hhId, { drink: 1 });
    if (ok) { S.ctx?.wellbeing?.meal?.(npc,fill,drink); this.stats.meals++; n.hunger = clamp01(n.hunger - fill - (drink ? 0.03 : 0)); L.wentWithout = 0; if (!drink) L.happy = clamp01(L.happy - 0.01); return true; }
    return this.missed(npc,which,hhId,'nothing in the cupboard at '+S.placeName(hhId));
  }
  missed(npc,which,hhId,why) {
    const S=this.S,L=npc.life;
    L.missedMeal=which;
    this.stats.wentWithout++; L.wentWithout = (L.wentWithout || 0) + 1; L.happy = clamp01(L.happy - 0.04);
    S.emit('lives:wentWithout', { npc: npc.id, meal: which, householdId: hhId });
    if (L.wentWithout === 1 || L.wentWithout % 4 === 0) S.log('hungry', `${npc.name} went without ${which}: ${why}`, { npc: npc.id, hh: hhId });
    if (L.wentWithout === 3) S.remember(npc, `Went without ${which} again. There was ${why}.`, { priority: 'high', kind: 'money', valence: -0.7 });
    if (npc.age >= 18) this.needShop(npc, true);
    return false;
  }
  // the household round the table: a warm moment (and now and then a memory)
  together(npc) {
    const S = this.S, mates = (S.homes.get(npc.home) || []).filter(m=>m!==npc && !m.life.dead && !m.life.hospital &&
      m.life.status?.place===npc.home && m.life.status.activity?.startsWith('having dinner') &&
      (S.ff || (m.inside && m.at===npc.home)) && !m.life.wentWithout);
    if (!mates.length) return;
    S.ctx?.generations?.childhood?.dinner(npc,mates);
    npc.life.happy = clamp01(npc.life.happy + 0.03); this.stats.familyDinners++;
    if (S.rng() < 0.06 + npc.life.extro * 0.05) S.remember(npc, `A lovely dinner at home with ${mates.map((m) => m.first).join(' and ')}`, { priority: 'low', kind: 'family', about: mates.map((m) => m.id), valence: 0.6 });
  }
  // ── shopping ───────────────────────────────────────────
  // hourly 08-20: households whose cupboards are low send someone out (a real trip in their plan)
  // (sub 0..5: the hour's six 10-minute slots each look at a sixth of the households)
  hourly(h, sub = 0) {
    const S = this.S, E = S.econ(); if (!E?.shoppingList || h < 8 || h > 20) return;
    for (const [hh, members] of S.homes) {
      const k = S.hash(hh);
      if (k%6!==sub || (k+h)%2) continue;
      if (this.errandsToday(hh)<2) this.checkHousehold(hh,members,S.hour());
      else if (members.some(n=>n.life.wentWithout)) askForGroceries(S,hh,members,S.hour());
    }
  }
  checkHousehold(hh, members, h) {
    const S = this.S, E = S.econ(); let list; try { list = E.shoppingList(hh) || []; } catch { return; }
    const urgent = list.filter((e) => e.urgent && ['food', 'drink', 'medicine'].includes(e.cat)); const any = list.filter((e) => ['food', 'drink', 'medicine', 'health'].includes(e.cat));
    if (!urgent.length && !(any.length && S.rng() < 0.25)) return;
    // Try another household member first. Only an urgent shortage interrupts a meeting.
    const minAge=urgent.some(e=>e.cat==='food'||e.cat==='drink') ? 13 : 16;
    const available = members.filter(m => m.age >= minAge && !m.life.hospital && !m.life.dead && !m.life.collapsed && !m.despawned &&
      !m.life.today.sick && this.free(m,h)).sort((a,b)=>(b.age>=18)-(a.age>=18));
    const who = available.find(n=>!this.booked(n,h)) || (urgent.length ? available[0] : null);
    if (who && this.needShop(who, !!urgent.length, h)) return;
    if (urgent.some(e=>e.cat==='food')) askForGroceries(S,hh,members,h);
  }
  booked(n,h) { return this.S.ctx?.town?.society?.reserved?.(n.id,h+.05,h+.75) || false; }
  free(m, h) {
    const b = this.S.blockNow(m);
    return b && !b.escort && !m.life.collecting && !m.life.today.youngCare && !m.life.foodDrop &&
      !m.life.today.sick && !m.life.hospital && !m.life.dead && !m.life.collapsed && !m.despawned &&
      !m.life.today.pickup?.some(p=>p.s<h+.8 && p.s+1.5>h) &&
      ['home','leisure','stroll','browse'].includes(b.kind) &&
      !['caring','dinner','bedtime','hosting','prep'].includes(b.act) && b.e-h>0.6 && h<21.2;
  }
  needShop(npc, urgent, h = this.S.hour(), afterWork = false) {
    const S = this.S, E = S.econ(); if (!E?.errandFor || this.errandsToday(npc.home) >= 2) return false;
    if (S.blockNow(npc)?.escort || npc.life.today.youngCare || (!afterWork && !this.free(npc, h)) || (!urgent && this.booked(npc,h))) return false;
    let e = null; try { e = E.errandFor(npc.id); } catch {} if (!e?.placeId) return false;
    this.errandDay.set(npc.home, { day: S.day(), n: this.errandsToday(npc.home) + 1, t: S.now() }); this.stats.errands++;
    S.replan(npc, h + 0.05, h + 0.75, 'shop', e.placeId, { act: 'shopping', errand: true });
    if(e.trace&&S.ctx&&npc.plan?.some(p=>p.errand&&p.place===e.placeId&&p.e>h)){
      changedPlan(S.ctx,npc,e.trace.event,'My own check tipped the balance. I chose '+S.placeName(e.placeId)+
        ' over '+S.placeName(e.trace.previous)+' for this shopping trip.');
    }
    S.log('shopping', `${npc.name} ${afterWork ? 'called in at' : 'popped out to'} ${S.placeName(e.placeId)}${afterWork ? ' on the way home' : ''} for ${e.list.slice(0, 3).map((x) => x.cat).join(', ')}${urgent ? ' (the cupboards were bare)' : ''}`, { npc: npc.id, place: e.placeId });
    return true;
  }
  // end of a shift: if the cupboards at home are low, pick some bits up on the way back
  afterWork(npc) {
    const S = this.S, E = S.econ(), h = S.hour(); if (!E?.shoppingList || npc.age < 16 || h < 9 || h > 21 || this.errandsToday(npc.home) >= 2 || npc.life.today.caring || npc.life.collecting) return;
    if ((npc.plan || []).some((b) => b.e > h && b.s < h + 1.5 && (b.act === 'collect' || b.act === 'prep' || b.act === 'hosting' || b.act === 'guest' || b.kind === 'errand'))) return; // a school run or guests are due: no detour
    let list; try { list = E.shoppingList(npc.home) || []; } catch { return; }
    if (!list.some((e) => e.urgent && ['food', 'drink', 'medicine'].includes(e.cat))) return;
    this.needShop(npc, true, h, true);
  }
  // ── skint ──────────────────────────────────────────────
  // ECON says someone couldn't afford their shopping: family help out if they can.
  cantAfford(npcId, hhId, category='food') {
    const S = this.S, E = S.econ(), npc = S.byId.get(npcId); if (!npc || !E?.pay) return;
    const L = npc.life; if (L.borrowDay === S.day()) return; L.borrowDay = S.day();
    if(S.ctx?.town?.support)return askRelative(S,npc,category);
    const kin = [...(npc.kin?.parents || []), ...(npc.kin?.children || []), ...(npc.kin?.siblings || []), npc.kin?.partner].filter(Boolean).map((id) => S.byId.get(id)).filter((k) => k && k.age >= 18 && k.home !== npc.home && !k.life?.dead && !k.life?.collapsed && !k.despawned);
    const rich = kin.map((k) => [k, E.account(k.id)?.balance || 0]).filter(([, b]) => b > 80).sort((a, b) => b[1] - a[1])[0];
    if (!rich) { L.happy = clamp01(L.happy - 0.08); S.log('skint', `${npc.name} couldn't afford the shopping and had nobody to ask`, { npc: npcId }); S.remember(npc, "Couldn't afford the food shopping. Didn't know who to ask.", { priority: 'high', kind: 'money', valence: -0.8 }); return; }
    const [k] = rich; const amt = Math.round(Math.min(40, 15 + rich[1] * 0.05));
    const paid = E.pay(k.id, npc.id, amt, 'family help');
    if (!paid) return;
    this.stats.borrowed++;
    S.text(npc, k, line(S.rng, 'borrow'), { kind: 'money' }); S.text(k, npc, line(S.rng, 'lend'), { kind: 'money', reply: true });
    S.log('borrow', `${npc.name} borrowed £${amt} from ${k.name} to get some food in`, { npc: npcId, from: k.id, amount: amt });
    S.remember(npc, `Had to borrow £${amt} from ${k.first} for food`, { priority: 'high', kind: 'money', about: [k.id], valence: -0.3 });
    S.remember(k, `Lent ${npc.first} £${amt}; they were struggling`, { priority: 'low', kind: 'family', about: [npc.id], valence: 0.1 });
    this.errandDay.delete(npc.home);
  }
}
