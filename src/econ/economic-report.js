import { WAGES } from './catalog.js';
import { JOBS, worksToday } from '../npc/jobs.js';

const round=x=>Math.round(x*100)/100;
const workingDays=new Map(Object.entries(JOBS).map(([id,j])=>
  [id,Array.from({length:7},(_,i)=>worksToday(j,i)).filter(Boolean).length]));

// The public report contains aggregates only. A payroll claim is a liability,
// never a second pot of cash. The reserve includes the payers outside town.
export function economicReport(E){
  const L=E.ledger,day=E.ctx.time.day;
  const last=L.history.at(-1),a=L.audit();
  let workers=0,jobless=0,publicWorkers=0,weeklyPay=0,households=0,arrears=0,absentFood=0;
  for(const n of E.npcList()){
    if(n.role==='story'||n.despawned||n.departed||n.life?.dead)continue;
    const job=n.jobKey,terms=WAGES[job];
    if(job==='jobless'&&n.age>=18)jobless++;
    if(terms?.[0]>0||['fisher','icecream','stallholder'].includes(job))workers++;
    if(terms?.[1]==='council'){
      publicWorkers++;
      const [start,end]=JOBS[job].shift;
      weeklyPay+=E.payroll.rate(job)*(end-start)*workingDays.get(job);
    }
  }
  for(const h of E.households.map.values()){
    if(!h.members?.length)continue;
    households++;
    if(Math.round(h.arrears*100)>0)arrears++;
    if(h.pantry&&!(h.pantry.food>0))absentFood++;
  }
  const publicBudget=round(weeklyPay/7);
  const cash=L.balance('council');
  const firms=Object.values(E.trade.firms);
  const owed=E.payroll.claims.reduce((sum,c)=>sum+c.pence,0)/100;
  const publicDebt=E.payroll.claims.reduce((sum,c)=>sum+(c.payer==='council'?c.pence:0),0)/100;
  const adjustment=E.ctx.town?.policy?.get('publicPay');
  return {day,cash,town:a.town,reserve:a.outside,total:a.expected,drift:a.drift,
    flowDay:last?.transfers&&last.day===day-1?last.day:null,
    flow:(last?.transfers?.moved||0)/100,wages:(last?.transfers?.wages||0)/100,
    workers,jobless,households,arrears,absentFood,owed,publicDebt,publicWorkers,publicBudget,
    publicPay:adjustment==='raise'?5:adjustment==='cut'?-5:0,
    struggling:firms.filter(f=>f.stage==='short'||(f.stage==='open'&&f.pressure>=2)).length,
    closed:firms.filter(f=>f.stage==='closed').length,index:E.market.living.index()};
}
