import { careAssets } from './joint-care.js';
import { eventAssets } from './joint-events.js';
import { motorAssets } from './joint-motor.js';
import { workshops } from './joint-workshops.js';
import { hash } from './util.js';
import { adult } from './circles.js';

// Each lot is a particular second-hand object. Sites, jobs and saleable
// output are game data. Residents supply the purpose and choose partners.
export const equipment={
  skiff:{label:'fishing boat',site:'marina',price:390,topics:/\b(boats?|fishing|fisher|sailing|harbour)\b/i,
    trades:['fisher','builder','trader'],tasks:['Survey and strip','Mend the hull','Refit the engine','Launch and test'],
    buyer:'market',item:'fish',batch:8,activity:'land a catch'},
  press:{label:'printing press',site:'library',price:235,topics:/print|book|paper|journal|novel|writing|reading|publish/i,
    trades:['teacher','librarian','builder'],tasks:['Clean the rollers','Set the type','Proof a first sheet'],
    buyer:'cornershop',item:'newspaper',batch:10,activity:'print the local paper'},
  glasshouse:{label:'greenhouse',site:'park',price:210,topics:/greenhouse|garden|growing|grower|allotment|marrow|cultivat|horticultur/i,
    trades:['builder','trader','gardener'],tasks:['Prepare the beds','Fit the panes','Plant and water'],
    buyer:'market',item:'strawberries',batch:8,activity:'harvest strawberries'},
  loom:{label:'weaving loom',site:'townhall',price:185,topics:/loom|fashion|weav|fabric|knit|cloth|sewing|craft|painting/i,
    trades:['outfitter','fashassist','builder'],tasks:['Repair the frame','Thread the heddles','Weave a sample'],
    buyer:'market',item:'scarf',batch:2,activity:'weave scarves'},
  orchard:{label:'orchard plot',site:'park',price:305,topics:/orchard|fruit|baking|harvest|garden|allotment/i,
    trades:['builder','trader','gardener'],tasks:['Clear the plot','Repair the fence','Prune the trees'],
    buyer:'market',item:'pear',batch:12,activity:'pick pears'},
  ...motorAssets,...eventAssets,...careAssets,...workshops
};
export const wage=9; // agreed fee per completed half-hour of restoration
export const offerKey=id=>'lot-'+id;
export const spec=p=>equipment[p.type];
export const budget=p=>p.price+spec(p).tasks.length*wage;
export const share=(p,id)=>p.shares.find(s=>s.id===id);
export const priceInPence=n=>Math.round(n*100);
export const pounds=p=>p/100;
export const liveProject=p=>p.stage!=='closed';
export const linked=(n,p)=>p.former===n.id || spec(p).topics.test(n.persona?.want||'');
export const interested=(n,p,aim)=>linked(n,p)||spec(p).topics.test([aim,n.life?.hobbies,n.job].join(' '));
export const skilled=(n,p)=>spec(p).trades.includes(n.jobKey);
export const limitFor=(U,n)=>Math.max(0,Math.min(120,Math.floor((U.balance(n.id)-80)*.32)));
export const turn=(p,n,day)=>hash([p.id,n.id,day,'project'])%100;

// A recollection of a lost family possession gives that household a
// distinct provenance record. A wish to buy something new never does.
export function listings(U){
  const lots=[];
  for(const [type,d] of Object.entries(equipment)){
    const owners=U.list().filter(n=>adult(n)&&n.persona?.want?.toLowerCase().includes(d.label) &&
      /\b(buy back|get back|sold|lost|reclaim)\b/i.test(n.persona.want));
    for(const n of owners.length?owners:[null]){
      const id=offerKey(type)+(n?'-'+n.id:'');
      const berth=type==='skiff'?lots.filter(l=>l.type===type).length:undefined;
      lots.push({id,type,former:n?.id,price:d.price,berth});
    }
  }
  return lots;
}

// Split only actual receipts. Use integer pennies and distribute remainders
// in descending fractional order so even a 1p return can be reconciled.
export function divide(sum,shares){
  const total=shares.reduce((acc,s)=>acc+s.pence,0);
  if(!total)return [];
  const parts=shares.map(s=>({id:s.id,pence:Math.floor(sum*s.pence/total),rest:(sum*s.pence)%total}));
  let spare=sum-parts.reduce((acc,s)=>acc+s.pence,0);
  for(const s of parts.sort((a,b)=>b.rest-a.rest))if(spare>0){s.pence++;spare--;}
  return parts;
}

export const jointGuide=`Shared projects are optional. A lot is a real, unique second-hand asset in shared.lots. If one fits a personal ambition, you can propose it with {"kind":"launch","lot":"exact lot id","title":"original short project name","amount":40,"person":"optional contact id"}. Launch is remote. No travel is required. This posts an open call, sends an invitation if a person is named, and invests your amount (£5 minimum). No other participant is committed. Co-owners share proceeds by investment. For an existing shared.projects entry use {"kind":"back","project":"exact id","amount":20} or withdraw(project) during funding. Contributions must fit both your limit and outstanding need. For a repair fee choose {"kind":"restore","project":"exact id"}. Once ready use {"kind":"operate","project":"exact id"} adding "choice":"exact id" whenever choices are listed. Only owners operate except that residents can volunteer on a care shift. Volunteer projects serve neighbours without paying dividends. Other deliveries require a funded buyer. A radio appeal, invitation or event never guarantees a donation, attendance or success. Restore and operate include travel and need 30 free minutes there. Never claim to have attended or completed an event just because you arranged it. Don't claim success. Under 18 cannot participate.`;
