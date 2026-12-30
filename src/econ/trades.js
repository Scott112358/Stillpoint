// Costs are pounds. Opening capital includes tools and a working float.
// A resident can learn a trade without opening a firm or leaving a day job.
const services = {
  taxi: ['Taxi firm','Local lifts with a driver and a household car.',180,6,'busdriver busdriverLate drives'],
  childcare: ['Babysitting','A hand with the children for a busy household.',28,12,'teacher carer kind'],
  dogwalker: ['Dog walking','Walks and exercise for local dogs.',22,6,'vet vetnurse dogOwner'],
  carer: ['Personal care','Practical support for an older neighbour.',46,13,'nurse hca carer kind'],
  coach: ['Life coaching','A session to talk through everyday stress.',35,9,'chatty teacher generous'],
  cleaner: ['Window cleaning','A regular round of village windows.',32,7,'builder careful'],
  gardener: ['Gardening','Garden visits and seasonal upkeep.',48,11,'gardening retired'],
  plumber: ['Plumbing','Help with leaks and household plumbing.',90,21,'builder careful'],
  joiner: ['Joinery','Repair and maintain woodwork at home.',75,18,'builder creative'],
  electrician: ['Electrical repairs','Repair work to reduce wasted power.',110,23,'builder careful'],
  plasterer: ['Plastering','Patch up walls and worn plaster.',68,17,'builder'],
  scientist: ['Field science','Local fieldwork and testing.',130,16,'bookish student teacher'],
  bike: ['Cycle repairs','Keep a bicycle running smoothly.',65,9,'builder cycling'],
  tailor: ['Alterations','Mend and fit everyday clothes.',40,7,'outfitter creative'],
};
const creative = {
  developer: ['Software studio','Small, useful phone apps built at the library.',65,3,'office student curious'],
  author: ['Independent author','Write and publish books at the library computers.',20,2.5,'bookish librarian teacher'],
  artist: ['Art studio','Original prints for the phone gallery.',36,4,'creative painting'],
  paper: ['Local newspaper','Reporting, print deliveries and digital editions.',80,1.5,'newsagent chatty nosy'],
};
const finance = {
  banker: ['Business lending','Lend working capital to local founders and collect repayments.',300,0,'banker careful'],
  investor: ['Seed investment','Back a new firm in return for a share of future profits.',240,0,'banker office'],
  trader: ['Share dealing','Buy and resell stakes in local firms as their fortunes change.',200,0,'banker restless'],
};
function rows(group,entries){
  return Object.entries(entries).map(([kind,[label,description,capital,price,hints]])=>
    [kind,{kind,label,description,group,capital,price,hints:hints.split(' ')}]);
}
export const TRADES=Object.fromEntries([...rows('service',services),...rows('creative',creative),...rows('finance',finance)]);
export const kinds=Object.keys(TRADES);
export const round=x=>Math.round(x*100)/100;
export function fit(n,kind){
  const tags=[n.jobKey,...(n.traits||[]),n.dogOwner&&'dogOwner',n.life?.drives&&'drives',
    ...(n.life?.hobbies||[])];
  return TRADES[kind].hints.some(t=>tags.includes(t));
}
export const active=n=>n?.age>=18&&n.role==='townsfolk'&&!n.life?.dead&&!n.despawned;
export const available=(E,n)=>active(n)&&!n.life?.hospital&&!n.life?.collapsed&&!n.carried&&
  !n.life?.today?.patient&&!n.life?.today?.sick&&!n.life?.today?.caring&&!n.life?.today?.strike&&
  !E.ctx.justice?.isHeld?.(n.id);
export const canDrive=(E,n)=>n.life?.drives&&E.households.of(n.id)?.car;
export const canWork=(E,n,kind)=>available(E,n)&&(kind!=='taxi'||canDrive(E,n));
