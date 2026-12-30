import { villageText } from '../core/village-name.js';
import { registerHall } from './hall.js';
import { needs, needLevel } from './needs.js';

const css = `
.vl-group{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px;margin:14px 0 22px}
.vl-vitals,.vl-card{padding:16px 18px;border:1px solid var(--glass-b);background:rgba(0,0,0,.14);border-radius:14px}
.vl-vitals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:14px 20px;margin-bottom:16px}
.vl-vitals b,.vl-card b{display:block;font:500 20px var(--serif);color:var(--gold)}
.vl-card button{margin:10px 6px 0 0;white-space:normal}
.vl-card p,.vl-vitals span{font:13px/1.5 var(--sans);opacity:.85;margin:6px 0}
.vl-vitals small{float:right;font:12px var(--mono)}
.vl-vitals i{display:block;height:5px;background:#fff2;border-radius:8px;margin-top:8px;overflow:hidden}
.vl-vitals i:before{display:block;content:'';background:var(--ink);width:var(--level);height:100%}
.vl-note{font:14px/1.6 var(--sans);opacity:.9}
.vl-head{font:600 11px var(--sans);letter-spacing:.16em;text-transform:uppercase;color:var(--gold)}
.vl-card .risk{color:#ffb79d}
`;

export function registerVillage(ctx,ui,reg) {
  registerHall(ctx,ui,reg);
  const style=document.createElement('style'); style.textContent=css; document.head.append(style);
  reg('village',{title:'Village life', render(){
    const body=this.body, p=ctx.player, w=ctx.wellbeing, J=ctx.justice, law=J.status(), s=w.status(p);
    body.replaceChildren();
    const el=(parent,tag,cls,text='')=>{
      const e=document.createElement(tag); e.className=cls; e.textContent=text; parent.append(e); return e;
    };
    const button=(card,label,action,style='')=>{
      const b=el(card,'button','sp-btn '+style,label);
      b.onclick=async()=>{ui.closePanel(); const result=await action(); if(result?.text)ui.toast(result.text,{secs:5});};
    };
    const card=(group,title,info)=>{
      const c=el(group,'div','vl-card'); el(c,'b','',title); el(c,'p','',info); return c;
    };
    const stat=el(body,'div','vl-vitals'), summary=el(stat,'div','');
    el(summary,'b','',s.condition); el(summary,'span','',s.weight+' kg');
    const readings = needs.map(need => [need.name, needLevel(need,p.stats,s), need.colour]);
    readings.push(['Nutrition',s.nutrition,'#edca8c']);
    for(const [name,value,colour] of readings){
      if(value == null) continue;
      const col=el(stat,'div',''); el(col,'small','',Math.round(value)+'%'); el(col,'span','',name);
      const bar=el(col,'i',''); bar.style.setProperty('--level',value+'%'); bar.style.setProperty('--ink',value<20?'#f27b67':colour);
    }
    el(body,'p','vl-note','Food shows how full you feel now. Nutrition tracks your reserves over time and affects your weight.');
    if (s.care) {
      const c=ctx.hospitalVisit?.active();
      el(body,'p','vl-note','St Agnes · '+(c?.station ? c.reason+' · '+ctx.hospitalVisit.directions(c) : s.care));
    } else if(ctx.hospitalVisit?.referral()) el(body,'p','vl-note',ctx.hospitalVisit.directions());
    if (s.dead || law.held){
      el(body,'p','vl-note',s.dead?'Close this panel and let time pass to return to the village.':
        'In custody · '+law.minutes+' minutes remaining. Close the panel to let time pass.');
      if(law.held && !s.dead && law.minutes>0)button(body,'Wait for release',()=>ui.waitUntil(ctx.time.worldSeconds+law.minutes*60,{reason:'In custody'}),'gold');
      return;
    }
    const group=el(body,'div','vl-group');
    if(ui.openBottle&&!ui.inCutscene?.())button(card(group,'Under glass','See the village from outside, watch it live or mark a destination.'),'Terrarium view',ui.openBottle,'gold');
    button(card(group,'Make a living','Take a shift, study at the library, keep a sketchbook, get a dog or ride a bike.'),'Work & pastimes',()=>ctx.pursuits.menu(),'gold');
    const desk=ctx.library?.loans?.status();
    button(card(group,'Village Hall','Reserve the side room for a group, invite friends or see what’s on.'),'Room calendar',()=>ui.openPanel('hall',{back:'village'}));
    button(card(group,villageText('Merrowby Library'),desk?.loan?'On loan · '+desk.loan.title:'Join at the library, borrow a book or write one at a computer.'),'My library card',()=>{ui.openBookReader({view:'loans'});});
    const self=card(group,'Looking after yourself','Drink from your bag. Wash at home. Visit St Agnes for treatment and medicine.');
    const wash=p.laundry, clothes=wash?.inspect();
    if(clothes){
      const load=clothes.loads[0];
      const line=p.dirtyClothes?'Clothes need washing':'Clothes are clean';
      const where=load?(load.minutes==null?'Laundry ready to take home':'Wash finishes in '+load.minutes+' min'):'Change clothes at home in Flat 3.';
      el(self,'p','',line+' · '+where);
      if(wash.atHome())button(self,'Wardrobe',()=>ui.openWardrobe());
    }
    button(self,'Open bag',()=>ui.openPanel('bag'));
    button(self,'St Agnes · '+(s.care?'My visit':'Reception'),()=>w.clinic());
    const cases=J.cases().filter(c=>c.canReport);
    const police=card(group,law.held?'In custody':law.wanted?'Wanted':law.pending?'Reported':'Local police',
      law.fine?'Outstanding fine · £'+law.fine.toFixed(2):cases.length?'You have information to report.':'You can report incidents you witness and request a welfare check nearby.');
    if(law.fine) button(police,'Pay fine',()=>J.payFine());
    if(law.pending||law.wanted) button(police,'Hand yourself in',()=>J.surrender());
    for(const c of cases)button(police,'Report · '+c.summary,()=>J.report(c.id));
    el(body,'div','vl-head','Close by');
    const near=ctx.npcs.list.map(n=>({n,d:Math.hypot(n.position.x-p.position.x,n.position.z-p.position.z)}))
      .filter(({n,d})=>!n.despawned && !n.life?.dead && !n.life?.hospital && !J.isHeld(n.id) && ctx.awareness?.canSee(p,n)!==false &&
        (J.canAssist(n) || (d<=3.2 && n.age>=18 && !n.noInteract && n.role!=='story' && !n.hidden && !n.onBus && !n.carried)))
      .sort((a,b)=>a.d-b.d).slice(0,6);
    if(!near.length)el(body,'p','vl-note','Walk up to a neighbour to talk, offer help or take a risk. Ask for a spare bottle of water in conversation.');
    const neighbours=el(body,'div','vl-group');
    for(const {n,d} of near){
      const row=card(neighbours,n.name,[n.job,w.status(n)?.condition].filter(Boolean).join(' · '));
      if(J.canAssist(n)) button(row,'Welfare check',()=>J.assist(n));
      if(d>3.2 || n.life?.collapsed || n.hidden) continue;
      if(!ctx.time.paused)button(row,'Talk',()=>{ctx.npcs.talk(n);});
      const goods=ctx.trade.contents(n);
      if(goods.length)button(row,'Steal…',async()=>{
        const id=await ui.showChoice({title:'Steal from '+n.first+'?',text:'They could report you to the police.',cancelable:true,
          options:[{label:'Leave it',value:'cancel'},...goods.map(i=>({label:'Take '+i.name,value:i.id}))]});
        if(goods.some(i=>i.id===id))return J.steal(n,id);
      },'risk');
      if(!ctx.time.paused)button(row,'Assault…',async()=>{
        if(await ui.showChoice({title:'Hit '+n.first+'?',text:'They could be seriously injured. Witnesses may call the police.',cancelable:true,
          options:[{label:'Walk away',value:'cancel'},{label:'Hit '+n.first,value:'hit'}]})==='hit')return J.assault(n);
      },'risk');
    }
    if(law.cases.length) el(body,'div','vl-head','Your record');
    for(const c of law.cases.slice(0,5))el(body,'p','vl-note',c.summary+' · '+c.status);
    el(body,'p','vl-note','At the library you can write and publish a book. Find a bus stop for a ride, or check the Ledger for local prices and wages.');
  }});
}
