import {esc} from './phone-kit.js';
import {streetTitle,styles} from '../town/street-catalogue.js';

const caps=s=>s[0].toUpperCase()+s.slice(1);
const count=(n,label)=>n+' '+label+(n===1?'':'s');
const via={model:'Model',local:'Local',mixed:'Model + local',world:'Weather and wear'};
const prompts={streetHost:'Offer of space',streetProposal:'Proposal',streetDecor:'At home',streetSponsor:'Sponsorship',streetVote:'Neighbour vote'};
const swatches=['#ed976d','#81d0bc','#c3aae2','#a6c96c','#eb7361','#65b2e4'];
const note=s=>s?'<p class="ec-note">'+esc(s)+'</p>':'';
const tabs={places:'In the street',history:'History',choices:'Decisions'};

function card(S,i,day){
  const home=S.U.placeName(i.home),age=day-i.day;
  const issue=i.group==='issue'&&i.kind!=='graffiti';
  const state=issue?'Needs attention':i.protected?'Preserved':i.kind==='graffiti'?'Unreviewed':
    i.condition<30?'Worn':i.group==='public'?'Shared':'Personal';
  const title=caps(streetTitle(i));
  const maker=i.name?'By '+i.name+' · day '+i.day:'First seen on day '+i.day;
  const use=i.uses?count(i.uses,'visit')+' · '+i.lastUser+' on day '+i.lastUse:'';
  const contributors=i.partners?.map(a=>a.name+' (£'+a.paid+')').join(', ');
  const example=S.get(i.inspiredBy)||i.inspiration;
  const previous=i.milestones?.findLast(m=>m.keeper!==i.keeperName);
  const detail=[maker,
    i.mount==='wall'?'Painted on the building':'',
    i.mount==='board'?'Freestanding board':'',
    i.movedFrom?'Moved from '+S.U.placeName(i.movedFrom)+' on day '+i.movedDay+
      (i.moveSponsor?' · '+i.moveSponsor.name+' paid £'+i.moveSponsor.paid+' to refit it':''):'',
    i.moves>1?'First displayed at '+S.U.placeName(i.originalHome):'',
    i.keeperName?'Looked after by '+i.keeperName:'',
    previous?'Previously cared for by '+previous.keeper:'',
    contributors?'Backed by '+contributors:'',
    example?'Inspired by '+example.name+' at '+S.U.placeName(example.home):'',
    i.purchase?'Original materials £'+i.purchase.cost+' · '+i.purchase.shop:'',
    i.restored?'Restored '+count(i.restored,'time'):'',use].filter(Boolean);
  return '<section class="sj-card" style="--swatch:'+(issue?'#c69a77':swatches[i.style])+'">'+
    '<div class="sj-meta">'+esc(state)+' · '+esc(via[i.via||i.source]||'Local')+' · '+esc(age===0?'Today':count(age,'day')+' ago')+'</div>'+
    '<button data-feature="'+esc(i.id)+'" type="button">'+esc(title)+'  ›</button>'+
    '<div>'+esc(home)+'</div>'+note(detail.join(' · '))+
    (issue?'':note(caps(styles[i.style])+' · '+i.condition+'% condition'))+'</section>';
}
function plans(S,d){
  const plans=S.works.view(d).slice(),invite=S.s.personal?.invites[d.id];
  if(invite&&invite.until>=S.U.day())plans.push({title:'Neighbourhood clean-up',home:invite.home,
    detail:invite.name+' is asking neighbours for help until day '+invite.until+'.'});
  return plans.map(p=>'<div class="ec-proposal"><b>'+esc(p.title)+'</b>'+note(S.U.placeName(p.home)+' · '+p.detail)+'</div>').join('');
}
function story(S,d,choice){
  const rows=choice?S.s.decisions.filter(r=>d.homes.includes(r.home)):S.s.history[d.id]||[];
  if(!rows.length)return note(choice?'No recent decisions here.':'Changes will appear here as residents make them.');
  return rows.map(r=>{
    const item=S.get(r.item);
    return '<section class="sj-entry"><div class="sj-meta">Day '+esc(r.day)+' · '+esc(via[r.source]||r.source)+' · '+
      esc(S.U.placeName(r.home))+'</div>'+
      (choice?'<b>'+esc(r.name)+'</b> · '+esc(prompts[r.kind]||'Decision')+note(r.context)+
        '<div>'+esc(caps(r.choice))+(r.lapsed?' · Could no longer act':'')+'</div>':esc(r.text))+
      (item?'<button data-feature="'+esc(item.id)+'" type="button">Visit  ›</button>':'')+'</section>';
  }).join('');
}
export function streetPage(S,d,tab,selected){
  const day=S.U.day(),items=S.all(d),values=S.condition(d);
  const summary=[count(items.length,'feature'),values.works+' shared',values.issues+' needing attention'].join(' · ');
  const head='<div class="sj-heading">'+esc(d.identity)+'</div>'+note(summary);
  const rows=items.sort((a,b)=>Number(b.id===selected)-Number(a.id===selected)||Number(b.protected)-Number(a.protected)||b.day-a.day);
  const cards=tab==='places'&&rows.map(i=>card(S,i,day)).join('')||note('No changes here yet. People can leave the street as it is.');
  return head+(tab==='places'?plans(S,d)+cards:story(S,d,tab==='choices'));
}

export function mountStreets(body,ctx,initial,visit,selected){
  const S=ctx.town.streets,root=document.createElement('section');
  root.className='sp-oversight sj';
  root.innerHTML='<div class="ec-kicker">Village · Street life</div>'+
    '<select aria-label="Neighbourhood"></select>'+
    '<div class="sj-tabs">'+Object.entries(tabs).map(([key,label])=>'<button type="button" data-journal="'+key+'">'+label+'</button>').join('')+
    '</div><div class="sj-body"></div>';
  body.replaceChildren(root);
  const select=root.querySelector('select'),panel=root.querySelector('.sj-body');
  let current=initial,tab='places',old='',list='';
  const refresh=()=>{
    const areas=S.areas();
    if(!areas.length){panel.textContent='Waiting for the first survey.';return;}
    const options=areas.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('');
    if(list!==options){select.innerHTML=options;list=options;}
    const d=areas.find(x=>x.id===current)||areas[0];
    current=d.id;select.value=current;
    for(const b of root.querySelectorAll('[data-journal]'))b.setAttribute('aria-pressed',String(b.dataset.journal===tab));
    const html=streetPage(S,d,tab,selected);
    if(html!==old){
      const active=panel.contains(document.activeElement)?document.activeElement.dataset.feature:null;
      const top=body.scrollTop;
      panel.innerHTML=old=html;
      if(active)Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.feature===active)?.focus({preventScroll:true});
      body.scrollTop=top;
    }
  };
  select.onchange=()=>{visit(null);current=select.value;body.scrollTop=0;refresh();};
  root.onclick=e=>{
    const data=e.target.closest('button')?.dataset;
    if(data?.journal){tab=data.journal;body.scrollTop=0;refresh();}
    const item=S.get(data?.feature);
    if(item){
      selected=item.id;
      visit(item,caps(streetTitle(item)));
      if(tab==='places'){refresh();body.scrollTop=0;}
    }
  };
  refresh();
  const first=S.get(selected);
  if(first)visit(first,caps(streetTitle(first)));
  return refresh;
}
