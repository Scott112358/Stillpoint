// A gift is inventory, not a scripted outcome. Only the existing household
// cook / shopper decides what to do with the extra food.
import { hash } from './util.js';
import { shareConcern } from './support-actions.js';

export class Neighbours {
  constructor(society) { this.s=society; }
  get state() { return this.s.state.aid ||= { gifts:{}, asked:{}, promises:[] }; }
  get econ() { return this.s.ctx.econ; }
  atHome(n) {
    return n && n.home && n.at===n.home && n.inside && !n.override && !n.despawned &&
      !n.life?.hospital && !n.life?.collapsed && !n.onBus && !n.driving && n.age>=18;
  }
  recipient(home) {
    const {U}=this.s;
    const local=U.list().filter(n=>n.home===home && this.atHome(n) && !n.life?.dead && !n.departed &&
      !/^asleep|in the (bath|shower)|using the loo/.test(this.s.ctx.lives?.status?.(n.id)?.activity||''));
    return local.find(n=>n.doorScene?.player) || local[0];
  }
  offer(home) {
    const {ctx,U}=this.s;
    if(ctx.time.paused || ctx.time.hold || ctx.catchingUp || !ctx.player?.inventory?.has('bread') || this.state.gifts[home]===U.day() || !this.econ?.pantry?.(home))return;
    const n=this.recipient(home);
    if(!n||n.relationshipWithPlayer<0||ctx.town?.support&&!n.doorScene?.player)return;
    return n;
  }
  give(home) {
    const {U,ctx}=this.s, n=this.offer(home);
    if(!n)return false;
    const p=this.econ.pantry(home);
    if(!ctx.player.inventory.remove('bread',1))return false;
    p.food+=2;
    this.state.gifts[home]=U.day();
    this.received(n,'player',2);
    ctx.town?.support?.give({id:'loaf/'+home+'/'+U.day(),from:'player',to:n.id,kind:'groceries',
      text:'Brought a loaf round for the household.',place:home});
    ctx.ui?.toast?.(n.first+' took the loaf in. Two more portions in the cupboard.',{secs:4});
    return true;
  }
  received(n,from,qty) {
    const {U}=this.s, day=U.day(), player=from==='player';
    U.bond(n.id,from,player?3:4);
    const text=player?'The stranger brought a loaf round.':U.first(from)+' shared food with us.';
    U.remember(n.id,text,{about:[from],valence:0.65,priority:'normal',key:'gift:'+day+from});
    this.s.record('help',(player?'You brought a loaf to ':U.first(from)+' shared groceries with ')+n.name+'.',
      player?[n.id]:[from,n.id],n.home,!player);
    const h=this.state.promises;
    h.push({home:n.home,from,who:n.id,day,qty});
    if(h.length>64)h.shift();
  }
  // Only people who actually meet have the chance to help. After a gift,
  // tomorrow's inclination to help another neighbour is a little higher.
  chat(a,b) {
    const {U}=this.s, day=U.day();
    if(!a?.home || !b?.home || a.home===b.home || a.age<18 || b.age<18 || this.s.ctx.time.paused)return;
    if(this.s.ctx.town?.support)return shareConcern(this.s.ctx,a,b);
    for(const [n,m] of [[a,b],[b,a]]) {
      const p=this.econ?.pantry?.(n.home), q=this.econ?.pantry?.(m.home);
      const count=id=>this.econ.householdInfo?.(id)?.members?.length || 1;
      if(!p || !q || p.food>=count(n.home)*1.5 || q.food<count(m.home)*3+2)continue;
      if(this.state.asked[n.home]===day || this.state.gifts[m.home]===day)continue;
      const aff=U.aff(m.id,n.id);
      if(aff<0 || !(this.atHome(m) || m.carryingBag))continue;
      this.state.asked[n.home]=day;
      const inspired=this.state.promises.some(g=>g.home===m.home && day-g.day<=3);
      const lesson=this.s.culture?.lessons(m.id).find(l=>l.topic==='solidarity' && l.confidence>=.42);
      const solidarity=Math.max(this.s.thoughts?.strength(m.id,'solidarity')||0,lesson?.confidence||0);
      const chance=0.22+.3*solidarity+aff/120+(inspired?0.32:0)+(U.has(m,['kind','generous'])?0.2:0);
      if(hash([this.s.state.variant,day,n.id,m.id])%1000>=chance*1000)continue;
      q.food-=2; p.food+=2;
      this.used(m.home,q.food);
      this.state.gifts[m.home]=day;
      U.remember(m.id,'I gave '+n.first+' some of our groceries.',{about:[n.id],valence:0.4});
      this.received(n,m.id,2);
      if(lesson)this.s.culture.example(m,n,lesson,'shared groceries with');
      break;
    }
  }
  // Use older supplies first. Cap remaining gifts whenever the pantry
  // drops so later shopping cannot be mistaken for the original donation.
  used(home,left) {
    const log=this.s.state.aid?.promises;
    if(!log)return;
    for(let i=log.length-1;i>=0;i--){
      const g=log[i];
      if(g.home!==home || g.checked)continue;
      g.qty=Math.min(g.qty,left); left-=g.qty;
    }
  }
  meal(n,need,food) {
    const {U}=this.s;
    const gifts=this.state.promises.filter(g=>g.home===n.home && g.qty>0 && !g.checked && U.day()-g.day<=1);
    if(!gifts.length)return;
    for(const g of gifts)g.checked=true;
    if(food<need || food-gifts.reduce((sum,g)=>sum+g.qty,0)>=need)return;
    const player=food-gifts.filter(g=>g.from==='player').reduce((a,g)=>a+g.qty,0)<need;
    const line=(player?'The loaf you left':'The groceries shared earlier')+' helped '+n.first+' make enough dinner for '+(need===1?'one':need)+'.';
    this.s.record('supper',line,[n.id],n.home,!player);
    U.remember(n.id,'There was enough for dinner after the food we were given.',{about:gifts.map(g=>g.from),valence:0.6});
    if(player)this.s.ctx.ui?.toast?.(line,{secs:5});
  }
}
