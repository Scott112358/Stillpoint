import { esc } from './phone-kit.js';

const use={market:'Bank rental',private:'Private investment',social:'Council housing',retirement:'Retirement home',self:'Self-build',extension:'Extension',split:'Subdivision'};
const form={flat:'Loft conversion',cottage:'Meadow cottage',extension:'Extra bedroom',split:'Independent flat'};
const refuge={church:"St Brendan’s",park:'Mill Pond Park',townhall:'Village Hall'};
const phases=['Available','Foundations','Frame','Roofing','Complete'];
const heading=t=>'<div class="ec-kicker">'+esc(t)+'</div>';
const panel=(id,label,content)=>'<details data-record="'+esc(id)+'"><summary>'+esc(label)+'</summary>'+content+'</details>';
const origin=via=>via==='ai'?'model':via==='bank'?'bank':via==='local'?'local':'';
const supplies={timber:'Timber',planks:'Planks',tools:'Tools',furniture:'Furniture'};

export function propertyPage(data,{line,note,money},observer){
  if(!data?.land)return '';
  const {finance:f,moves,pensions,land}=data;
  const {build,petition,sites,news}=land;
  const name=id=>sites.find(x=>x.id===id)?.name;
  const address=id=>f?.homes.find(x=>x.id===id)?.home||refuge[id]||id;
  const events=rows=>rows.map(x=>note(['Day '+x.day,x.text,origin(x.via||x.source),x.reason].filter(Boolean).join(' · '))).join('');
  const show=id=>observer?'<button type="button" data-property="'+esc(id)+'">View site</button>':'';
  const location=id=>data.areas?.find(a=>a.homes.includes(id));
  const tour=s=>{
    if(!observer||s.kind!=='flat'||s.stage!==4)return show(s.home);
    const occupants=data.occupants?.filter(n=>n.home===s.home)||[];
    return '<div class="ec-actions"><button data-property="'+esc(s.home)+'">View roof</button>'+
      '<button data-loft="'+esc(s.home)+'">Inside loft</button></div>'+
      (occupants.length?occupants.map(n=>'<button data-who="'+esc(n.id)+'">'+esc(n.name+' · '+n.label+' ›')+'</button>').join(' '):note('Nobody in the flat just now.'));
  };
  const done=sites.filter(x=>x.finished);
  const register=moves?.housing||[];
  const cases=status=>register.filter(h=>h.status===status).length;
  const vacant=f?.homes.filter(x=>!x.occupied).length;
  let plan=f?line('Vacant properties',vacant+' of '+f.homes.length)+
    line('Households at risk',cases('at risk'))+line('Temporary accommodation',cases('temporary'))+
    line('Sleeping rough',cases('homeless'))+line('Saving for a deposit',register.filter(h=>h.status==='saving'&&h.saved<h.target).length)+
    line('Deposit saved',register.filter(h=>h.status==='saving'&&h.saved>=h.target).length):'';
  if(observer&&register.length)plan+=panel('pressure','Housing needs',register.map(h=>
    line(address(h.home),h.target&&h.saved>=h.target?'deposit saved':h.status)+note(h.target?money(h.saved)+' saved · '+money(h.target)+' deposit':
      h.ids.length+' in household · '+h.days+' days')+
    h.ids.map(id=>'<button data-who="'+esc(id)+'">'+esc(data.names?.[id]||'Resident')+' ›</button>').join(' ')).join(''));
  plan+=line('Projects completed',done.length);
  const terms=x=>note([use[x.kind],x.funding,x.conditions].filter(Boolean).join(' · '));
  if(build){
    plan+=line(name(build.site),phases[build.stage])+terms(build)+
      '<progress aria-label="Construction shifts" value="'+esc(build.work)+'" max="'+esc(build.shifts)+'"></progress>'+
      note(build.sponsor+' proposed this site. '+build.work+' of '+build.shifts+' shifts worked. '+
        money(build.balance)+' left from '+money(build.budget)+'.')+
      note(build.supplies.map(x=>supplies[x.key]+' '+x.stock+'/'+x.qty).join(' · '));
  }else if(petition){
    plan+=line(name(petition.site),petition.appeal?'On appeal':'In consultation')+terms(petition)+
      note(petition.name+' proposed this site on day '+petition.day+' ('+petition.reason+').')+
      petition.comments.map(x=>note(x.name+' · '+(x.pick==='support'?'supports':'objects')+' · '+x.reason)).join('');
  }else plan+=note('No current application. Residents can commission a home, extend it or divide a suitable house into flats.');
  plan+=panel('sites','Planning register',sites.map(s=>line(s.name,phases[s.stage])+
    note(s.beds+' beds · '+form[s.kind]+(s.finished?.kind?' · '+use[s.finished.kind]:'')+
      (s.finished?' · '+money(s.finished.cost)+' · Opened day '+s.finished.day:''))+tour(s)).join(''));
  if(news.length)plan+=events(news.slice(0,3));
  if(f){
    const owned=f.homes.filter(h=>h.owned||h.debt);
    plan+=heading('Homes and mortgages')+line('Owner occupied',f.ownerOccupied)+line('Bank rental stock',f.bankRentals)+
      line('Council rental stock',f.publicRentals||0)+
      note('Social rent is 55% of bank rent. Retirement homes cost 75%.')+
      line('Private rental stock',f.privateRentals)+line('Mortgages',f.mortgaged)+line('Balance outstanding',money(f.debt))+
      line('Overdue',money(f.overdue))+note('20% deposit · 182 daily repayments · 0.05% interest a day on the remaining loan.')+
      note('Owners can borrow against up to 60% of the home’s value, less existing debt. After 14 missed days the bank can buy it back and return the remaining equity.');
    if(owned.length)plan+=panel('debts','Loans and equity',owned.map(x=>line(x.home,x.ownerName)+
      note(money(x.equity)+' equity · '+money(x.debt)+' owed · '+money(x.daily)+' a day'+
        (x.release?' · Up to '+money(x.release)+' available to borrow':'')+
        (x.overdue?' · '+money(x.overdue)+' overdue':''))).join(''));
    plan+=panel('homes','Property register',f.homes.map(x=>line(x.home,money(x.price))+
      note([location(x.id)?.name,x.ownerName,use[x.purpose],x.capacity?x.people+' of '+x.capacity+' places':null].filter(Boolean).join(' · ')+' · '+(x.owned?'Owner occupied':x.occupied?'Let':'Vacant'))+show(x.id)).join(''));
    if(f.history.length)plan+=events(f.history.slice(0,3));
  }
  if(moves){
    plan+=heading('Moving house');
    if(moves.stays.length)plan+=moves.stays.map(x=>line(address(x.to),'Until day '+x.until)+
      note('Next home · '+address(x.returnHome))).join('');
    plan+=events(moves.history.slice(0,4))||note('No household moves recorded yet.');
  }
  if(pensions){
    plan+=heading('State pensions')+line('Pensioners',pensions.people)+
      note(money(pensions.rate)+' a day from age '+pensions.age+' · '+money(pensions.reduced)+' a day for early retirement from '+pensions.early+'.')+
      line('Daily entitlement',money(pensions.budget))+line('Paid today',money(pensions.paid))+line('Unpaid pensions',money(pensions.due))+
      events(pensions.log);
  }
  return plan;
}
