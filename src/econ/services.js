import { hashString } from '../core/rng.js';
import { fares, takeFare } from './taxis.js';

const repairs={
  plumber:['Repair the hot tap',.10],joiner:['Seal draughty windows',.09],
  electrician:['Fit efficient lighting',.12],plasterer:['Patch the damp wall',.08]
};
const delays={childcare:1,carer:1,coach:4,bike:7,tailor:7,cleaner:6,gardener:5,dogwalker:1,scientist:7};
const clamp=x=>Math.min(1,Math.max(0,x));
const add=(o,k,x,max=1)=>{if(Number.isFinite(o?.[k]))o[k]=Math.max(0,Math.min(max,o[k]+x));};
const boost=(n,player,mood,energy=0)=>{
  if(!n){add(player.stats,'mood',mood,100);add(player.stats,'energy',energy,100);return;}
  add(n.life,'happy',mood/200);add(n.needs,'stress',-mood/100);add(n.needs,'energy',energy/100);
};
const homeJob=k=>!!repairs[k]||['cleaner','gardener','childcare'].includes(k);
const live=n=>n&&!n.life?.dead&&!n.life?.hospital&&!n.life?.collapsed&&!n.despawned;
const tomorrow=(day,kind)=>day+(repairs[kind]?42:delays[kind]||0);

export class Services {
  constructor(V){this.V=V;this.E=V.E;}
  get state(){return this.V.state.services??={};}
  get ctx(){return this.E.ctx;}
  get day(){return this.V.day;}
  due(id,kind){return (this.state.until?.[id]?.[kind]||0)<=this.day;}
  powerFactor(home){
    let factor=(this.state.studyUntil||0)>this.day ? .95 : 1;
    const until=this.state.until?.[home];
    if(until)for(const [k,[,saving]] of Object.entries(repairs))if(until[k]>this.day)factor-=saving;
    return factor;
  }
  daily(){
    for(const [id,until] of Object.entries(this.state.until||{})){
      for(const k in until)if(until[k]<=this.day)delete until[k];
      if(!Object.keys(until).length)delete this.state.until[id];
    }
  }
  // Flat 3 has no electricity account. Improvements make resting at home
  // more effective instead. Only apply once per paid-up day at home.
  hour(){
    const p=this.ctx.player;
    if(this.ctx.world?.playerIndoors!=='home'||!p?.stats||this.state.rest===this.day)return;
    const jobs=Object.keys(repairs).filter(k=>!this.due('home',k));
    if(!jobs.length||p.stats.energy>=100&&p.stats.mood>=100)return;
    boost(null,p,jobs.length,jobs.length*2);this.state.rest=this.day;
  }
  unavailable(f,id){
    if(!this.V.worker(f))return 'No one is free just now. Try between 07:00 and 22:00.';
    if(id==='player'&&this.ctx.time.paused)return 'Restart time before booking.';
    return ({
      taxi:'Finish travelling and free your hands before booking a taxi.',
      bike:'You need a bike from the gym that is due for a service.',
      dogwalker:'You need a dog that still needs exercise today.',
      childcare:'No local families need a sitter just now.',
      gardener:'Try again on a dry day when the beds need tending.',
      scientist:'The energy survey is up to date. Check back next week.',
      tailor:'Wear a top to alter and allow a week between fittings.'
    })[f.kind]||'No visit is needed at the moment.';
  }
  children(n){
    const young=this.ctx.generations?.s?.young||[];
    const candidates=n?(this.E.households.of(n.id)?.members||[]).map(id=>this.E.npc(id)):this.E.npcList();
    return [...young.filter(b=>!n||b.home===n.home),
      ...candidates.filter(c=>live(c)&&c.age<12&&!c.life?.waitingCollect&&
        (!c.plan||this.ctx.lives?.currentBlock?.(c)?.kind==='home'))]
      .filter(c=>c.home&&this.due(c.home,'childcare')).slice(0,3);
  }
  options(f,id){
    const E=this.E,ctx=this.ctx,p=ctx.player,n=id==='player'?null:E.npc(id),k=f.kind;
    const worker=this.V.worker(f);
    if(!worker||id===f.owner||f.staff.includes(id)||ctx.justice?.isHeld?.(id))return [];
    if(id!=='player'&&(!live(n)||n.age<18||n.life?.today?.holiday))return [];
    if(!n&&(!p||ctx.time.paused||p.state==='down'||p.resting||p.anchored))return [];
    const h=n&&E.households.of(id),home=n?n.home:'home';
    if(k==='taxi')return fares(E,n).map(o=>({...o,price:f.price}));
    if(!this.due(homeJob(k)?home:id,k))return [];
    const one=(label,need=1,option=k)=>need>0?[{id:option,label,price:f.price,need:clamp(need)}]:[];
    const stress=n?.needs?.stress||0,tired=1-(n?.needs?.energy??1);
    if(repairs[k]){
      if(!home)return [];
      // Stagger routine repairs between households. Cold spells bring
      // insulation jobs forward. All members share one completed job.
      const cycle=(hashString(home+'|'+k)+this.day)%42;
      const cold=E.shockActive?.('coldSnap')&&['joiner','plasterer'].includes(k);
      if(n&&cycle>=(cold?9:4))return [];
      return one(repairs[k][0]+(n?' · save '+Math.round(repairs[k][1]*100)+'% on power':' · 6 weeks of extra rest at home'),n?1-cycle/15:1);
    }
    switch(k){
      case 'childcare':
        return this.children(n).flatMap(c=>one((n?'Sit for ':'Sponsor a sitter for ')+c.first,
          n?.life?.today?.caring||c.missed?1:.56+stress,c.id));
      case 'dogwalker': {
        const d=(n||p).__dog;
        if(!d||d.pursuitInactive||d.carried)return [];
        const dog=!n&&ctx.pursuits?.serialize?.().dog;
        if(!n&&(!dog||dog.exercise>=95))return [];
        return one('Park walk with '+d.name,n?.life?.today?.sick?1:.45+tired+stress);
      }
      case 'carer': {
        const clean=ctx.wellbeing?.status?.(n||p)?.cleanliness??100;
        if(n&&n.age<65&&!n.life?.ill&&clean>45&&n.life?.health>.65)return [];
        return one('Help washing and getting ready',n?.age>75 ? .8 : .25+(100-clean)/100+tired);
      }
      case 'coach': {
        const a=n&&ctx.lives?.ambitions?.of?.(id);
        return one(a?'Plan how to '+a.title:'Talk through stress and set a goal',n?stress+(a?.stuck ? .45 : 0):1);
      }
      case 'cleaner':
        return one('Wash the windows',n?(ctx.lives?.mess?.(home)||0)*.9:1);
      case 'gardener':
        if(['rain','storm'].includes(ctx.world?.weather)||n&&!home?.startsWith('res_'))return [];
        return one(n?'Tend the vegetable patch':'Sponsor the community harvest · 3 meals for a local home',
          n?.life?.hobbies?.includes?.('gardening') ? .3 : .63+tired/2);
      case 'scientist': {
        if(this.state.studyUntil>this.day)return [];
        const need=n?.life?.hobbies?.includes?.('reading')||n?.traits?.includes('curious') ? .8 : .25;
        return one('Fund home energy fieldwork · study '+((this.state.samples||0)+1)+' of 3',need);
      }
      case 'bike': {
        const s=!n&&ctx.pursuits?.serialize?.();
        if(n?!n.life?.bike:!s?.bike||s.metres<s.tunedUntil)return [];
        return one(n?'Service the bicycle':'Service the bike · half the energy cost for 2 km',.8);
      }
      case 'tailor':
        if(n)return one('Mend worn clothes',(h?.wear?.[n.id]||0)-.25);
        if(!p.appearance||p.appearance.top==='none'||!p.setAppearance)return [];
        return [['stripe','Breton stripes'],['check','Checks'],['sprig','Sprigs'],['plain','Plain']]
          .filter(([key])=>key!==p.appearance.pattern).flatMap(([key,name])=>one('Restyle top · '+name,1,key));
      default:return [];
    }
  }
  order(f,id,optionId){
    // Requote at purchase. A phone menu or an AI reply can be stale.
    const o=this.options(f,id).find(x=>x.id===optionId);
    if(!o)return {ok:false,text:this.unavailable(f,id)};
    const E=this.E,ctx=this.ctx,n=id==='player'?null:E.npc(id),k=f.kind;
    const w=E.npc(this.V.worker(f)),p=ctx.player;
    if(k==='taxi'&&ctx.life?.roadTrips)return ctx.life.roadTrips.taxi.request(this.V,f,n,o,w);
    if(!w||!this.V.sale(f,id,o.price,o.label,w.id))return {ok:false,text:'Booking failed. Check your balance and try again.'};
    if(k==='taxi')return {ok:true,text:takeFare(E,n,o,w)};
    const young=ctx.generations?.s?.young?.find(b=>b.id===o.id);
    const child=k==='childcare'?(young||E.npc(o.id)):null;
    const home=child?.home||n?.home||'home';
    const key=homeJob(k)?home:id;
    ((this.state.until??={})[key]??={})[k]=tomorrow(this.day,k);
    const from=ctx.time.hour;
    const block=ctx.lives?.currentBlock?.(w);
    const until=Math.min(block?.e??24,Math.floor(from)+1+(young?.assigned ? .1 : 0));
    const park=k==='dogwalker'||k==='gardener'&&!n;
    const place=park?'park':k==='scientist'?'library':home;
    const visit=ctx.lives?.divert?.(w.id,{kind:park||k==='scientist'?'leisure':'visit',place,from,until,reason:o.label});
    let text=o.label+'.';
    if(repairs[k])boost(n,p,6);
    switch(k){
      case 'childcare':
        if(young&&visit)young.sitter={id:w.id,day:this.day,until};
        if(!young){add(child.needs,'social',.25);add(child.life,'happy',.06);}
        for(const a of E.households.get(home)?.members||[]){
          const parent=E.npc(a);
          if(live(parent)&&parent.age>=18)boost(parent,p,15,10);
        }
        break;
      case 'carer':
        ctx.wellbeing?.assistedWash?.(n||p);boost(n,p,8,12);add(n?.needs,'social',.18);break;
      case 'dogwalker':
        if(visit)ctx.life?.walkDog?.((n||p).__dog,w,until);
        if(!n)ctx.pursuits.dogWalk();
        boost(n,p,5,6);break;
      case 'coach':
        if(n)ctx.lives?.ambitions?.help?.(id,'company');
        boost(n,p,22,6);break;
      case 'cleaner':
        ctx.lives?.cleanWindows?.(home);boost(n,p,10);break;
      case 'gardener': {
        const h=n?E.households.of(id):[...E.households.map.values()].filter(a=>a.members.length)
          .sort((a,b)=>a.pantry.food/a.members.length-b.pantry.food/b.members.length)[0];
        if(h)h.pantry.food+=3;
        boost(n,p,6);break;
      }
      case 'scientist':
        this.state.samples=(this.state.samples||0)+1;
        if(this.state.samples===3){
          this.state.samples=0;this.state.studyUntil=this.day+28;
          text='The village energy study is complete. Households save 5% on power for four weeks.';
          this.V.news(f,f.name+' published the results. '+text);
        }else text='Survey '+this.state.samples+' of 3 complete. The full study cuts village power use by 5%.';
        break;
      case 'bike':
        if(!n)ctx.pursuits.tuneBike();
        else {add(n.life,'fitness',.03);boost(n,p,5,12);}
        break;
      case 'tailor':
        if(!n)p.setAppearance({...p.appearance,pattern:o.id});
        else {
          const h=E.households.of(id);
          h.wear[id]=Math.max(0,h.wear[id]-.65);
          if(h.want&&h.wear[id]<1)delete h.want[id];
        }
        break;
    }
    return {ok:true,text:w.name+' · '+text};
  }
}
