import { clamp } from './util.js';

// Only the street names and boundaries are fixed. Interests and businesses
// travel with their owners. Outings and help leave a shorter local memory.
const areas={
  '0,0':['alma','Alma Terrace'], '0,1':['saltash','Saltash Street'],
  '0,2':['gull','Gull Lane'], '1,2':['quay','The Quayside'],
  '2,2':['lantern','Lantern Way'], '3,1':['quarry','Quarry Street'],
  '2,0':['market','Market Hill'], east:['gorse','Gorse Close'],
};
export const themes={
  arts:{label:'Arts and crafts',interests:['music','choir','sketching','painting','knitting'],trades:['artist','tailor'],outing:'promenade'},
  sport:{label:'Sport and fitness',interests:['gym','football','running'],trades:['bike'],outing:'park'},
  books:{label:'Books and writing',interests:['reading','crosswords','writing'],trades:['author','paper'],outing:'square'},
  coast:{label:'Fishing and wildlife',interests:['fishing','birds'],trades:[],outing:'pier'},
  gardens:{label:'Gardens and kitchens',interests:['baking','gardening'],trades:['gardener'],outing:'park'},
};
const jobs={librarian:'books',teacher:'books',fisher:'coast',baker:'gardens',trainer:'sport',gymdesk:'sport'};
export function matches(n,key) {
  const interests=themes[key].interests;
  return jobs[n.jobKey]===key || n.life?.hobbies?.some(h=>interests.includes(h)) ||
    key==='books'&&n.traits?.includes('bookish') || key==='sport'&&n.traits?.includes('sporty');
}
export function mapHomes(L) {
  const out=new Map();
  const sites=L.HOUSING_SITES||[];
  for(const p of [...(L.RESIDENCES||[]),...(L.FLATS||[]),...sites.map(s=>s.address)]){
    const site=sites.find(s=>s.home===p.id);
    const region=areas[site?.kind==='cottage'?'east':String(p.block)];
    if(!region)continue;
    const [id,name]=region;
    const {x,z}=p.entrance||p;
    let distance=50;
    for(const r of L.ROADS||[]){
      if(r.walk)continue;
      const h=r.axis==='x', s=h?x:z, t=h?z:x;
      const nearest=clamp(s,r.start,r.end);
      distance=Math.min(distance,Math.hypot(nearest-s,t-(L.centre?.(r,nearest)??r.fixed)));
    }
    const venues=[...(L.PLACES||[]),...(L.EXTRA_PLACES||[])].filter(v=>Math.hypot(v.x-x,v.z-z)<43);
    const busy=venues.filter(v=>['market','supermarket','pub','station','school','firestation'].includes(v.id)).length;
    const quiet=clamp(.34+.68*distance/38-busy*.1);
    out.set(p.id,{id,name,x,z,quiet,site:site?.id});
  }
  return out;
}
export const median=values=>{
  const a=values.slice().sort((x,y)=>x-y),m=Math.floor(a.length/2);
  return !a.length?0:Math.round((a[m]+a[Math.floor((a.length-1)/2)])*50)/100;
};
export function interestsAcrossVillage(people){
  return Object.fromEntries(Object.keys(themes).map(key=>[key,
    people.filter(n=>matches(n,key)).length/Math.max(1,people.length)]));
}
export function character(d,people,firms,past,signals,village={}) {
  const size=people.length, profiles={};
  // Two painters in a bedsit don't instantly outweigh ten in a terrace.
  for(const [key,theme] of Object.entries(themes)){
    const interested=people.filter(n=>matches(n,key)).length;
    const businesses=firms.filter(f=>theme.trades.includes(f.kind)).length;
    const outings=signals.filter(e=>e.kind===key).length;
    const score=clamp((interested+1.5*businesses+outings*.7)/(size+4));
    const intensity=.7*score+.3*(past?.profiles?.[key]?.intensity??score);
    // Reading may be common everywhere. Give a smaller local concentration
    // of anglers or painters a chance to distinguish one street from another.
    const share=village[key]||0;
    const distinction=intensity-.85*share*size/(size+4);
    profiles[key]={interested,businesses,outings,intensity,distinction,share};
  }
  const groups=Object.keys(themes).sort((a,b)=>profiles[b].distinction-profiles[a].distinction);
  const present=key=>profiles[key].interested>=2||profiles[key].businesses||profiles[key].outings>=2;
  const front=groups.find(present),prior=past?.leader;
  // A close tie or a single outing shouldn't rename a street overnight.
  const leader=prior&&profiles[prior]&&present(prior)&&
    profiles[front].distinction-profiles[prior].distinction<.065?prior:front;
  const help=signals.filter(e=>e.kind==='help'||e.kind==='support').length;
  const incidents=signals.filter(e=>e.kind==='report').length;
  const gatherings=signals.filter(e=>e.kind==='meeting'||e.kind==='room').length;
  const solidarity=clamp((help*1.8+gatherings*.6+people.filter(n=>n.traits?.includes('generous')).length*.4)/(size+3));
  const quiet=clamp(d.quiet-.08*incidents-Math.min(.15,gatherings*.015));
  const identity=[];
  if(quiet>.72)identity.push('Quiet streets');
  if(solidarity>.39&&help>=2)identity.push('Neighbours helping out');
  if(leader)identity.push(themes[leader].label);
  return {quiet,solidarity,arts:profiles.arts.intensity,profiles,leader,help,incidents,gatherings,
    identity:identity.join(' · ')||(size?'Mixed interests':'Awaiting residents')};
}

export function attraction(d,n,U) {
  if(!d)return 0;
  const sociable=U.social(n), traits=U.traits(n);
  const calm=sociable===0||traits.some(t=>['shy','anxious','gentle'].includes(t));
  const thrifty=traits.some(t=>['frugal','careful'].includes(t));
  const interest=Math.max(0,...Object.keys(themes).filter(key=>matches(n,key)).map(key=>d.profiles[key].intensity));
  const ties=n.id&&d.residents.some(id=>id!==n.id&&U.aff(n.id,id)>=30);
  const saving=(1-d.bankRentFactor)*(thrifty?2:1);
  const peace=(d.quiet-.5)*(calm?.85:sociable===1?-.32:.32);
  const amenity=Object.keys(d.frontage?.interests||{}).some(k=>matches(n,k))?.09:0;
  const outlook=(d.frontage?.appeal||0)*(calm?1.4:1);
  return clamp(interest*.68+(ties?.29:0)+saving+peace+d.solidarity*.22+outlook+amenity,-1,1);
}
