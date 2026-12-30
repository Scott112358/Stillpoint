// Run after node build.mjs. No game server, saved village or provider access.
// node test/years.cjs [years] [seed] [report.json]
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const years = Number(process.argv[2] || 3), seed = process.argv[3] || 'hedgerow';
  if (!Number.isInteger(years) || years < 1) throw Error('Use a positive whole number of years');
  const population = process.env.POPULATION;
  const {DEFAULT_SIZE,VILLAGE_SIZES} = await import('../src/npc/population.js');
  const {CASH_PER_PLACE} = await import('../src/econ/ledger.js');
  const size = population ? Number(population) : DEFAULT_SIZE;
  if (!VILLAGE_SIZES.includes(size)) throw Error('Unsupported POPULATION');
  const { chromium } = require('playwright');
  const browser = await chromium.launch({headless:true,
    channel:process.env.STILLPOINT_BROWSER || (fs.existsSync(chromium.executablePath()) ? undefined : 'chrome'),
    args:process.env.GPU==='1' ? ['--enable-gpu'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try {
    const p=await browser.newPage({viewport:{width:740,height:480}});
    const errors=new Set();
    p.on('pageerror',e=>errors.add(e.message));
    p.on('console',m=>{
      const msg=m.text();
      if(msg.startsWith('Week ')||msg.startsWith('Finding ')) console.log(msg);
      if(['error','warning'].includes(m.type()) && !/Failed to load resource|GPU stall|Software WebGL|deprecated|AUTOMATIC/i.test(msg))
        errors.add(msg.slice(0,200));
    });
    await p.route('**/*',r=>r.request().url().startsWith('http://localhost/?')
      ? r.fulfill({path:path.join(__dirname,'../dist/index.html'),contentType:'text/html'})
      : r.abort());
    await p.goto('http://localhost/?notitle=1&skipprologue=1&q=low&brain=offline&mindsio=0&npcplans=0&npcambient=0&time=07:50&seed='+encodeURIComponent(seed)+(population?'&population='+population:''));

    await p.waitForFunction(()=>window.__game?.ready,null,{timeout:60000});
    const census=await p.evaluate(()=> {
      const g=window.__game, n=g.generations.people(), homes=new Map();
      for (const person of n) homes.set(person.home, (homes.get(person.home)||0)+1);
      const short=[];
      for (const [home,needed] of homes) {
        const beds=g.rooms.addresses.get(home)?.spots.filter(s=>s.kind==='bed').length || 0;
        if(beds<needed) short.push({home,needed,beds});
      }
      const E=g.debug.econ.E, ledger=E.ledger;
      const unassigned=n.filter(p=>!ledger.acc.has(p.id) || E.households.of(p.id)?.id!==p.home).map(p=>p.id);
      return {total:g.npcs.list.length, residents:n.length, homes:homes.size, short, unassigned,
        cap:g.generations.cap, capacity:ledger.capacity, money:ledger.audit()};
    });
    if (census.total!==size || census.residents!==size-1 || census.short.length || census.unassigned.length ||
        census.cap!==size-1 || census.capacity!==size-1 || census.money.grand!==(size-1)*CASH_PER_PLACE || census.money.drift!==0)
      throw Error('Founding census, housing or money mismatch '+JSON.stringify(census));
    const result=await p.evaluate(run,{years,seed});
    result.census=census;
    result.diagnostics=[...errors];
    result.warnings=wageTrends(result.weekly);
    for (const warning of result.warnings) console.warn('Warning '+JSON.stringify(warning));
    if (process.argv[4]) fs.writeFileSync(process.argv[4],JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify({...result,weekly:result.weekly.slice(-1),findings:result.findings.slice(0,10),diagnostics:result.diagnostics.slice(0,6)}));
    if (errors.size || result.findings.length) process.exitCode=1;
  } finally { await browser.close(); }
}
if (require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});

// Debt can build at a single shop long before the village misses a week's
// payroll. Surface sustained increases separately from accounting failures.
function wageTrends(weekly) {
  const warnings=[];
  let streak=0,previous=0;
  for (const [i,row] of weekly.entries()) {
    streak=row.owed>previous ? streak+1 : 0;
    if (streak===3) warnings.push({type:'rising unpaid wages',firstWeek:i-1});
    if (streak>=3) Object.assign(warnings.at(-1),{lastWeek:i+1,weeks:streak,owed:row.owed});
    previous=row.owed;
  }
  return warnings;
}
module.exports={wageTrends,run};

async function run({years,seed}) {
  const g=window.__game,T=g.time,G=g.generations,S=g.debug.lives.S,E=g.debug.econ.E;
  const days=years*G.s.rate, start=G.s.years, startDay=T.day;
  const initial=g.debug.econ.audit();
  const findings=[],weekly=[],history=new Map(),countsByType={};
  const report={years,seed,days,daysPerYear:G.s.rate,cap:G.cap,weekly,findings,countsByType,
    mode:'Offline. Ten-minute schedule steps, hourly position sync, weekly real movement samples.',
    movement:{windows:0,walkerSeconds:0,distance:0},familyEvents:{},checks:{daily:0,kin:0,memories:0,records:0,shifts:0}};
  const fault=(type,id,detail)=>{
    const key=type+' '+id;
    countsByType[type]=(countsByType[type]||0)+1;
    if(!history.has(key)){
      const row={type,id,day:T.day,detail,occurrences:0};
      findings.push(row);history.set(key,row);console.log('Finding '+JSON.stringify(row));
    }
    const row=history.get(key);row.last=T.day;row.occurrences++;
  };
  report.cash={initial:initial.town,ceiling:initial.expected,lowestReserve:initial.outside};
  const agency=g.town.agency;
  const plans=report.plans={reviews:0,steps:0,failed:0,completed:0,byAction:{},meetings:0,checks:0};
  const residentReviews=new Map();
  const shared=report.shared={checks:0,bought:0,ready:0,sales:0,distributed:0,assets:[]};
  g.bus.on('agency:record',event=>{
    if(event.type==='review')plans.reviews++;
    if(event.type==='failed')plans.failed++;
    if(event.type==='group' && event.kind==='meeting')plans.meetings++;
    if(event.type==='done'){
      plans.completed++;
      plans.byAction[event.kind]=(plans.byAction[event.kind]||0)+1;
    }
    if(event.type==='step')plans.steps++;
    if(event.source==='model')fault('model decision while offline',event.id,event.kind);
  });
  function checkAgency(){
    for(const n of g.npcs.list){
      if(n.role!=='townsfolk'||n.despawned||n.life?.dead)continue;
      const r=agency.of(n.id),last=residentReviews.get(n);
      if(last===T.day-1 && (!r||r.reviewed<T.day-1))fault('missed planning day',n.id,r?.reviewed);
      residentReviews.set(n,T.day);
      const p=r?.plan;
      if(p&&(p.index>p.steps.length||p.index<0||(p.status==='done')!==(p.index===p.steps.length)))
        fault('personal plan progress',n.id,{status:p.status,step:p.index,total:p.steps.length});
      plans.checks++;
    }
    const occupied=new Set();
    for(const p of agency.joint.list()){
      const purchased=['repair','service','ready'].includes(p.stage);
      const spent=purchased?Math.round((p.price+(p.jobs.length+(p.serviced||0))*(p.target-p.price)/p.tasks.length)*100):0;
      const principal=p.shares.reduce((a,s)=>a+s.pence,0);
      const actual=Math.round(p.balance*100);
      if(principal+p.revenue-spent-p.distributed-p.returned!==actual||
          p.shares.reduce((a,s)=>a+s.income,p.pastIncome||0)!==p.distributed)
        fault('partnership balance',p.id,{actual,principal,spent,distributed:p.distributed,returned:p.returned});
      if(p.stage!=='closed'){
        if(occupied.has(p.lot))fault('duplicate project title',p.id,p.lot);
        occupied.add(p.lot);
      }
      if(p.shares.some(s=>!Number.isSafeInteger(s.pence)||s.pence<=0||!Number.isSafeInteger(s.income)||s.income<0)||
         new Set(p.shares.map(s=>s.id)).size!==p.shares.length||!p.shares.some(s=>s.id===p.lead))
        fault('invalid ownership',p.id,p.shares);
      if(p.offer&&!p.shares.some(s=>s.id===p.offer.seller&&s.pence===p.offer.basis&&s.pence>=p.offer.units))
        fault('invalid stake offer',p.id,p.offer);
      if(p.motion&&p.motion.votes.some(v=>!p.shares.some(s=>s.id===v.id)))fault('invalid vote',p.id,p.motion);
      if(purchased&&principal!==p.target*100)fault('underfunded purchase',p.id,principal);
      if((p.stage==='ready'||p.stage==='service')&&(p.jobs.length!==p.tasks.length||new Set(p.jobs.map(j=>j.id)).size<2))
        fault('missing work',p.id,p.jobs);
      if(!purchased&&(p.sales||p.jobs.length))fault('unowned equipment use',p.id,p.stage);
      if(p.volunteer&&(p.revenue||p.distributed||p.sales))fault('unpaid activity produced revenue',p.id,p.revenue);
      if(p.event&&p.event.end<=p.event.start)fault('invalid event time',p.id,p.event);
      if(p.mode==='event'&&p.events?.some(e=>e.success&&(!e.arrived.includes(e.actor)||e.arrived.length<2)))
        fault('event without turnout',p.id,p.events);
      if(p.mode==='care'&&p.events?.some(e=>p.type==='storybox'?e.after<=e.before:e.after>=e.before))
        fault('volunteer shift without result',p.id,p.events);
      shared.checks++;
    }
    for(const group of agency.groups.list()){
      if(!group.members.includes(group.leader)||new Set(group.members).size!==group.members.length)
        fault('group membership',group.id,group.members);
      if(Math.round((group.raised-group.spent-group.balance)*100)!==0)
        fault('group accounts',group.id,[group.raised,group.spent,group.balance]);
    }
  }
  report.business=[];
  const market=report.market={choices:0,purchases:{},minIndex:100,maxIndex:100};
  g.bus.on('econ:choice',e=>{
    market.choices++;
    if(e.pick==='skip')return;
    market.purchases[e.pick]=(market.purchases[e.pick]||0)+e.qty;
    if(e.pick==='pint'&&e.age<18)fault('underage drink',e.name,e);
  });
  g.bus.on('econ:trade',e=>report.business.push({day:e.day,id:e.placeId,kind:e.kind,text:e.text}));
  const memoryEvents = new Set(), checked=new Set();
  const pay=report.pay={payments:0,shortfalls:0,shortByEmployer:{},repaid:0};
  const money=v=>Math.round(100*v)/100;
  let weeklyDue=0;
  g.bus.on('econ:payday',e=>{pay.payments++;weeklyDue+=e.due;});
  g.bus.on('econ:wagesShort',e=>{
    pay.shortfalls++;
    const by=pay.shortByEmployer;
    by[e.payer]=money((by[e.payer]||0)+e.due-e.paid);
  });
  g.bus.on('econ:backpay',e=>{pay.repaid=money(pay.repaid+e.amount);});
  const note=(id,day,text)=>memoryEvents.add(id+'|'+day+'|'+text.replace(/\s+/g,' ').trim().slice(0,170));
  g.bus.on('*',(name,e)=>{
    if(!name.startsWith('generations:') || !e?.ids || !e.text)return;
    report.familyEvents[e.kind]=(report.familyEvents[e.kind]||0)+1;
    for(const id of e.ids) {
      const n=G.get(id);
      if (!n || n.life?.dead) continue;
      const text=e.text.replace('The player sent','The stranger sent');
      note(id,e.day,text);
      if(!G.person(n).history.some(h=>h.day===e.day&&h.text===e.text))
        fault('missing family event',id,e.text);
      report.checks.records++;
    }
  });
  // Verify retained first-hand memories against the independently observed event stream.
  // A rumour, a forgotten event or a compressed gist is not a false memory.
  function memories(n){
    const f=g.minds.file(n.id);
    if(!f) return fault('missing mind',n.id,n.name);
    for(const m of f.memories){
      if(m.t>T.worldSeconds+1) fault('future memory',n.id,m.text);
      if(m.source!=='town'||m.kind!=='family'||m.heardFrom?.length) continue;
      const key=n.id+'|'+(m.lastDay??m.day)+'|'+m.text;
      if(checked.has(key))continue;
      checked.add(key);
      if(!memoryEvents.has(key)) fault('unmatched family memory',n.id,m.text);
      else report.checks.memories++;
    }
  }
  const vacancies={},unworked={},required=Object.keys(g.debug.lives.services()),worked=new Set(),demand=new Set();
  report.services=required;
  const staff = () => {
    for(const id of required){
      const v=S.services.service(id);
      if(!v?.inHours || v.needed<=0)continue;
      demand.add(id);
      report.checks.shifts++;
      if(v.staffed>0)worked.add(id);
    }
  };
  const rural=report.rural={checks:0,inventoryChecks:0,peakInTransit:0};
  const freight=report.freight={checks:0,dispatchChecks:0};
  const daily=()=>{
    const people=G.people(),ids=new Set(people.map(n=>n.id));
    const young=G.s.young.length, reserved=G.s.expecting.length;
    const accounts=[],lowFunds=[],audit=g.debug.econ.audit();
    report.checks.daily++;
    const R=g.town.rural,s=R.s,carts=new Set();
    rural.checks++;
    const crew=new Set(),aboard=new Set();
    for(const v of R.fleet){
      freight.checks++;
      const n=R.U.npc(v.driver);
      if(v.driver){
        if(!n||crew.has(v.driver)||n.age<18||v.mode!=='report'&&n.driving?.cab!==v.id)
          fault('invalid crew',v.id,{driver:v.driver,mode:v.mode});
        crew.add(v.driver);
      }
      for(const id of new Set([v.load,...v.manifest||[]])){
        if(!id)continue;
        const load=s.loads.find(x=>x.id===id);
        if(!load||load.van!==v.id||aboard.has(id))fault('invalid van cargo',v.id,id);
        aboard.add(id);
      }
    }
    for(const n of people)if(n.driving?.cab&&!crew.has(n.id))fault('stranded driver',n.id,n.driving.cab);
    for(const x of s.loads){
      if(x.van&&!x.done&&!x.failed&&!aboard.has(x.id))fault('unassigned van load',x.id,x.van);
      if(x.road)freight.dispatchChecks++;
    }
    for(const p of R.vehicles())if(!Number.isFinite(p.x+p.z+p.yaw)||p.progress<0||p.progress>1)
      fault('invalid working vehicle pose',p.id,p.progress);
    rural.peakInTransit=Math.max(rural.peakInTransit,s.loads.length);
    for(const x of s.loads){
      const q=R.stock(x.bin,x.item);
      if(carts.has(x.bin)||!Number.isSafeInteger(x.qty)||x.qty<1||!(x.price>0)||q>x.qty||x.from==='outside'&&q)
        fault('invalid consignment',x.bin,x);
      carts.add(x.bin);
    }
    for(const [site,lots] of Object.entries(s.production.batches)){
      if(site.startsWith('cart')&&!carts.has(site))fault('orphan load',site,lots.length);
      for(const b of lots){
        rural.inventoryChecks++;
        if(!b.source||!Number.isSafeInteger(b.qty)||b.qty<1||b.made>R.U.now()||b.expires&&b.expires<=s.last*600)
          fault('invalid batch',site,b);
      }
    }
    for(const p of Object.values(s.plots)){
      const holders=new Set(p.shares.map(h=>h.id));
      if(p.work>p.shifts||p.stage==='open'&&(!p.approved||p.work!==p.shifts)||holders.size!==p.shares.length||
        p.shares.some(h=>h.pence<1||!Number.isSafeInteger(h.pence)||h.id!=='council'&&!ids.has(h.id)))
        fault('invalid building',p.id,{stage:p.stage,work:p.work,holders:[...holders]});
    }
    const living=E.market.living,essentials=living.index();
    market.minIndex=Math.min(market.minIndex,essentials);
    market.maxIndex=Math.max(market.maxIndex,essentials);
    if(!Number.isFinite(essentials)||essentials<=0)fault('invalid essentials index','village',essentials);
    for(const [id,h] of Object.entries(living.state.homes)){
      if(!G.get(h.owner)||h.received<0||!Number.isFinite(h.received))fault('invalid property',id,h);
    }
    for(const [id,t] of Object.entries(living.state.terms)){
      if(!Number.isInteger(t.rise)||t.rise<0||t.rise>20)fault('invalid pay premium',id,t);
    }
    if(!Number.isSafeInteger(E.ledger.outside)||[...E.ledger.acc.values()].some(a=>a.p<0||!Number.isSafeInteger(a.p)))fault('invalid cash','village',audit);
    report.cash.lowestReserve=Math.min(report.cash.lowestReserve,audit.outside);
    if(audit.expected!==initial.expected||audit.outside<0||audit.town>initial.expected||E.ledger.capacity!==G.cap)
      fault('cash limit','village',audit);
    for(const [id,r] of Object.entries(E.trade.firms)){
      if(r.stage==='closed'&&(E.trade.staff(id).length||g.econ.isOpen(id)))fault('closed business still operating',id,r.stage);
      if(r.owner&&!ids.has(r.owner))fault('missing owner',id,r.owner);
    }
    if(!Number.isFinite(audit.drift)||audit.drift!==0) fault('ledger drift','village',audit);
    if(ids.size!==people.length||new Set([...ids,...G.s.young.map(b=>b.id)]).size!==ids.size+young||
       G.occupied()>G.cap || ids.size+young<G.cap*.8) fault('population','village',{people:people.length,young,reserved});
    const homes = new Map();
    for (const n of people) homes.set(n.home, 1+(homes.get(n.home)||0));
    for (const [home,required] of homes) {
      const beds=g.rooms.addresses.get(home)?.spots.filter(s=>s.kind==='bed').length || 0;
      if (beds<required) fault('too few beds',home,{required,beds});
    }
    for(const b of G.s.young) if(![...b.parents,b.guardian].some(id=>ids.has(id)))
      fault('unattended infant',b.id,b.home);
    // The same pair records the two different accounts of a sibling event.
    for(const pair of Object.values(G.s.bonds||{})){
      if(!pair.siblings)continue;
      for(const e of pair.notes){
        note(pair.a,e.day,e.words[0]);note(pair.b,e.day,e.words[1]);
      }
    }
    for(const n of people){
      for(const example of Object.values(G.person(n).examples||{}))
        if(example.turn)note(n.id,example.turn.day,example.turn.text);
      const id=n.id,k=n.kin;
      report.checks.kin++;
      if(!n.home||!g.layout.place(n.home))fault('missing home',id,n.home);
      if(!Number.isFinite(n.position.x+n.position.z)||!Number.isFinite(n.age)||n.age<0) fault('invalid resident',id,n.name);
      if(!n.jobKey||!n.plan?.length)fault('missing occupation or plan',id,n.name);
      if(k.partner&&n.life.sweetheart&&k.partner!==n.life.sweetheart)fault('overlapping partners',id,n.name);
      const partner=k.partner||n.life.sweetheart;
      if(partner){
        const other=G.get(partner);
        if(!ids.has(partner)||(k.partner?other?.kin.partner:other?.life.sweetheart)!==id||n.age<18||partner===id||
          [...k.parents,...k.children,...k.siblings,...k.grandparents,...k.grandchildren].includes(partner)||
          k.parents.some(p=>other?.kin.parents.includes(p)))fault('invalid partnership',id,[n.name,other?.name]);
      }
      for(const [relation,reverse] of [['parents','children'],['children','parents'],['siblings','siblings']]){
        for(const ref of k[relation]){
          if(!ids.has(ref))continue; // ancestor or infant outside the adult roster
          const other=G.get(ref);
          if(ref===id||!other.kin[reverse].includes(id))fault('kin mismatch',id,[relation,ref]);
          if(relation==='parents'&&other.age<=n.age)fault('impossible ages',id,[n.age,other.age]);
        }
      }
      const bal=g.econ.account(id)?.balance;
      if(!Number.isFinite(bal))fault('invalid account',id,n.name);
      else if(n.age>=18){
        accounts.push(bal);
        if(bal<5)lowFunds.push({id,job:n.jobKey,owed:money(E.payroll.owed.get(id)||0)});
      }
      memories(n);
    }
    accounts.sort((a,b)=>a-b);
    const median=accounts[accounts.length>>1],broke=accounts.filter(a=>a<5).length;
    if(!accounts.length||broke>accounts.length*.5)fault('adult poverty','village',{broke,median});
    for(const [id,shop] of E.supply.shops) for(const it of shop.items.values())
      if(!Number.isFinite(it.stock+it.price)||it.stock<0||it.price<0)fault('invalid shop stock',id,it.id);
    for(const id of required){
      const roster=S.services.staffBy.get(id)||[];
      if(g.econ.ceased(id)){vacancies[id]=unworked[id]=0;continue;}
      vacancies[id]=roster.some(n=>ids.has(n.id)&&!n.life.dead)?0:(vacancies[id]||0)+1;
      // A weekly service should only count its actual scheduled days.
      if(demand.has(id))unworked[id]=worked.has(id)?0:(unworked[id]||0)+1;
      if(vacancies[id]>=7)fault('vacant service',id,vacancies[id]);
      if(unworked[id]>=7)fault('no staffed shifts',id,roster.map(n=>[n.id,n.jobKey,n.life.today.off,n.life.health]));
      for(const n of roster) if(!ids.has(n.id))fault('stale employee',n.id,id);
    }
    worked.clear();demand.clear();
    const debt=money([...E.payroll.owed.values()].reduce((a,b)=>a+b,0));
    const short=money(Object.values(pay.shortByEmployer).reduce((a,b)=>a+b,0));
    if(money(short-pay.repaid)!==debt)fault('wage ledger mismatch','village',{short,debt,repaid:pay.repaid});
    if(report.checks.daily%7===0){
      const owed=debt;
      const unpaid=[...E.households.map.values()].filter(h=>h.arrears>0).length;
      const row={day:T.day,town:audit.town,reserve:audit.outside,closed:Object.keys(E.trade.firms).filter(id=>E.trade.closed(id)),jobless:people.filter(n=>n.jobKey==='jobless').length,people:ids.size,young,reserved,adultMedian:median,broke,adults:accounts.length,drift:audit.drift,owed,unpaid,wagesDue:money(weeklyDue)};
      if(!weeklyDue||owed>=weeklyDue)fault('village owes a week of wages','village',row);
      weeklyDue=0;
      const {share,below,lag,covered,assets}=living.view();
      const trading=Object.fromEntries([...E.supply.shops.keys()].map(id=>[id,{
        cash:E.ledger.balance(id),takings:E.mon.shopSum(id,0,7),stock:E.mon.shopSum(id,1,7),wages:E.mon.shopSum(id,2,7),
        profit:E.mon.shopSum(id,4,7),premium:living.state.terms[id]?.rise||0
      }]));
      weekly.push({...row,lowFunds,essentials,share,below,lag,covered,properties:assets.length,trading});console.log('Week '+weekly.length+' '+JSON.stringify(row)+' issues '+findings.length);
    }
  };
  function walk(){
    const stationary=new Map();
    report.movement.windows++;
    g.npcs.resync();
    for(let frame=0;frame<600;frame++){
      const before=[];
      for(const n of G.people()) if(n.nav.path&&!n.nav.arrived&&!n.hidden&&!n.carried&&!n.chatWith)
        before.push([n,n.position.x,n.position.z]);
      T.update(.1);
      g.life.update(.1,g);g.npcs.update(.1,g);g.lives.update();G.update();g.econ.update();
      for(const [n,x,z] of before){
        const d=Math.hypot(x-n.position.x,z-n.position.z);
        if(d<2)report.movement.distance+=d;
        report.movement.walkerSeconds+=.1;
        const last=stationary.get(n);
        if(!n.waitingCross&&d<.001&&n.nav.path&&!n.nav.arrived){
          const t=last?.frame===frame-1?last.t+1:1;
          if(t===200)fault('stationary walker',n.id,{x,z,at:n.at,goal:n.goal?.kind,place:n.goal?.place,
            anchored:n.anchored,mode:n.animMode,override:n.override?.type,path:n.nav.i,destination:n.nav.dest,stage:n.nav.stage});
          stationary.set(n,{frame,t});
        }
      }
    }
  }
  if(T.hold||T.paused||T.timeScale!==20)throw Error('Start in a running village at normal speed: '+T.timeScale);
  for(let day=0;day<days;day++){
    const week=Math.floor(day/7);
    const probe=day%7===(week*3)%7 ? [0,24,48,66,84,108][week%6] : -1;
    S.ff=true;
    try{
      for(let step=0;step<144;step++){
        if(step===probe){
          S.ff=false;walk();S.ff=true;step++;continue;
        }
        T.update(600/T.timeScale);
        if(T.hold||T.paused)throw Error('Clock stopped on day '+T.day);
        if(step%6===0)g.npcs.resync();
        S.advance(600,true);G.update();g.econ.update();
        g.town.update(T.simDt);g.minds.update(T.simDt);g.phones.update(T.simDt);
        // Phone reads, invitations and booking confirmations complete in
        // microtasks between updates during ordinary gameplay.
        await Promise.resolve();
        await Promise.resolve();
        if(step%6===0)staff();
      }
    }finally{S.ff=false;}
    daily();checkAgency();
  }
  report.movement.distance=Math.round(report.movement.distance);
  report.movement.walkerSeconds=Math.round(report.movement.walkerSeconds);
  report.businesses=Object.fromEntries(Object.keys(E.trade.firms).map(id=>[id,{...E.trade.view(id),cash:E.ledger.balance(id),staff:E.trade.staff(id).length,loan:E.payroll.loans[id]||0}]));
  report.stall=E.trade.work.state.stall;
  report.pay.outstandingByEmployer={};
  for(const c of E.payroll.claims){
    const map=report.pay.outstandingByEmployer;
    map[c.payer]=money((map[c.payer]||0)+c.pence/100);
  }
  if(!plans.reviews||!plans.completed||!plans.checks)fault('missing personal plan coverage','village',plans);
  for(const p of agency.joint.rows){
    if(p.acquired)shared.bought++;
    if(p.finished)shared.ready++;
    shared.sales+=p.sales;shared.distributed+=p.distributed/100;
    shared.assets.push({title:p.title,type:p.type,uses:p.uses||0,stage:p.stage,jobs:p.jobs.length,services:p.serviced||0,partners:p.shares.length,sales:p.sales});
  }
  shared.distributed=money(shared.distributed);
  shared.upgrades=agency.joint.rows.filter(p=>p.upgrade).length;
  shared.pupils=new Set(agency.joint.rows.flatMap(p=>p.ties?.filter(t=>t.teacher).map(t=>t.id)||[])).size;
  shared.courses=agency.joint.courses.length;
  shared.graduates=agency.joint.courses.filter(c=>c.finished).length;
  const west=g.town.rural;
  freight.totals=west.s.transport.totals;
  freight.drivers=Object.values(west.s.transport.history).filter(h=>h.drops>0).length;
  const farmers=Object.values(west.s.production.farmers||{});
  freight.farmers=farmers.length;
  freight.lessons=farmers.reduce((n,x)=>n+x.lessons,0);
  freight.herds=west.s.production.herds;
  if(!freight.totals.drops||!freight.totals.fields||!freight.drivers)fault('missing freight activity','fleet',freight.totals);
  rural.totals=west.s.totals;
  rural.balances=Object.fromEntries(west.sites().map(s=>[s.id,west.balance(s.id)]));
  rural.land=Object.values(west.s.plots).map(p=>({type:p.type,stage:p.stage,opened:p.opened,backers:p.shares.length,dividends:p.dividends/100||0}));
  rural.spoiled=west.s.production.waste;
  report.elapsedYears=+(G.s.years-start).toFixed(5);
  if(T.day-startDay!==days||report.elapsedYears!==years||!report.movement.distance||!report.checks.memories||
    !report.checks.shifts)fault('missing coverage','village',report.elapsedYears);
  return report;
}
