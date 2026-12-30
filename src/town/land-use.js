import { hash } from './util.js';

export const uses={
  woodland:'Public wood', reserve:'Nature reserve', forestry:'Managed woodland',
  sawmill:'Sawmill', workshop:'Furniture workshop', factory:'Tool factory', gallery:'Print gallery',
  boathouse:'Fishing shed', orchard:'Fruit orchard', vegetables:'Market garden', dairy:'Dairy pasture',
  hens:'Chicken run', sheep:'Sheep pasture', wheat:'Wheat field', house:'Four-bed cottage',
  school:'Village school', university:'University', skatepark:'Skatepark',
  power:'Power station', wind:'Wind farm', data:'Data centre'
};
export const services=['school','university','skatepark','power','wind','data'];
export const fields=['orchard','vegetables','sheep','hens','dairy','wheat'];
export const industry=['sawmill','workshop','factory','gallery','boathouse'];
export const productive=k=>industry.includes(k)||fields.includes(k)||k==='forestry';
export const alive=n=>n&&n.role==='townsfolk'&&!n.life?.dead&&!n.departed&&!n.despawned;
export const adult=n=>alive(n)&&n.age>=18;
export const account=id=>'rural_'+id;
export const usable=(p,use)=>!p.protected&&Object.hasOwn(uses,use)&&use!=='woodland'&&
  (use!=='forestry'||p.trees.length>=3);
export function terms(p,use){
  const shifts=use==='reserve'?0:use==='forestry'?1:fields.includes(use)?2:use==='house'?6:
    ['university','power','data'].includes(use)?7:4;
  const materials=shifts<=1?{}:shifts===2?{planks:2}:{planks:4,timber:2,tools:1};
  const fee=use==='house'?980:use==='reserve'?0:80+10*(hash(p.id)%6);
  const capital=shifts?18*shifts+(shifts>1?68:0)+(productive(use)?80:0):0;
  return {fee,capital,shifts,materials};
}

const fit={
  forestry:/wood|tree|builder|gardening|carpenter/, reserve:/conservation|nature|bird|wildlife|calm/,
  house:/housing|rent|family|children|deposit/, university:/study|science|lecturer|research/,
  school:/teach|education|child|pupil/, wind:/climate|green|renewable/, power:/energy|electric/,
  data:/developer|programmer|computing/, skatepark:/sport|exercise|trainer/,
  sawmill:/wood|builder|joiner/, workshop:/furniture|maker|builder/, gallery:/art|draw|writer|print/,
  factory:/engineer|mechanic|builder/, boathouse:/fish|sail|boat/
};
export function affinity(n,k){
  const interests=[n.jobKey,n.persona?.want,n.persona?.outlook,...(n.life?.hobbies||[])].join(' ');
  return (fit[k]||/farm|garden|cook|animal|food/).test(interests.toLowerCase());
}

// Give the applicant and each voter the actual costs and consequences.
// A managed wood is harvested and replanted, unlike a cleared building site.
export function landFacts(L,p,options){
  const lots=Object.values(L.s.lots),missed=L.T.rural.s.missed||{};
  const effects={};
  for(const use of options){
    const {shifts,materials}=terms(p,use);
    effects[use]={
      trees:use==='reserve'?'Protect all trees':use==='forestry'?
        'Cut at most one per 24 hours. Replant before the next cut. Saplings take 14 days.':'Clear this stand',
      setupShiftsAt18Pounds:shifts,materials,
      otherSites:lots.filter(a=>a.use===use).length
    };
  }
  return {effects,emptyHomes:L.U.ctx.generations?.immigration?.capacity?.()?.homes,
    recentSupplyGaps:Object.entries(missed).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k])=>k),
    protectedWoods:lots.filter(a=>a.use==='reserve').length,
    publicWoods:lots.filter(a=>a.use==='woodland').length};
}

export function priorities(n){
  return {name:n.name,aim:n.persona?.want,concern:n.persona?.worry,hobbies:n.life?.hobbies};
}

// Rotate applicants and let each bring their own private or public proposal.
// A rich resident cannot commit the council to a school without its vote.
export function shortlist(L,n,p){
  const {U,T}=L,cash=U.balance(n.id),s=L.s,lots=Object.values(s.lots),r=T.rural;
  const seen=k=>lots.some(a=>a.use===k);
  const notes=U.ctx.library?.notebook?.(n.id)?.filter(b=>/forest|timber|woodland|planning|land use/i.test(b.title))||[];
  const homes=U.ctx.generations?.immigration?.capacity?.()?.homes;
  const scores=[];
  for(const k of Object.keys(uses)){
    if(!usable(p,k))continue;
    const {fee,capital}=terms(p,k);
    const publicUse=services.includes(k)||k==='reserve';
    if(publicUse?U.balance('council')<capital+100:cash<fee+capital+135)continue;
    if(k==='house'&&U.ctx.econ?.mortgages?.quote(n.home)?.owner===n.id)continue;
    let value=hash([s.seed,p.id,n.id,k,U.day()])%110/20+(affinity(n,k)?3:0);
    if(seen(k))value-=k==='house'?1:4;
    if(k==='house'&&homes<2)value+=2;
    if(k==='forestry'||k==='sawmill'){
      if(!seen(k)&&(seen('forestry')||seen('sawmill')||r.s?.missed?.timber||r.s?.missed?.planks))value+=4;
      if(notes.length)value+=2;
    }
    if(k==='reserve'&&p.trees.length>5)value+=1;
    if(k==='data'&&!seen('wind')&&!seen('power'))value-=2;
    scores.push({k,value,fee:publicUse?0:fee,capital,publicUse});
  }
  scores.sort((a,b)=>b.value-a.value);
  return {choices:scores.slice(0,5),notes:notes.slice(0,2).map(x=>x.lesson||x.title)};
}
