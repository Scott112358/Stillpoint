import {test} from 'node:test';
import assert from 'node:assert/strict';
import {oversightSections} from '../src/ui/oversight.js';
import {councilCard} from '../src/ui/council.js';
import {esc} from '../src/ui/phone-kit.js';

const now={day:3,cash:750.25,town:4000,reserve:1000,total:5000,drift:0,flowDay:null,
  flow:0,wages:0,owed:10,arrears:1,households:8,jobless:2,workers:10,vacant:2,struggling:1,index:101,publicPay:0};
const motion={id:4,title:'Raise pay',reason:'<private>',detail:'5% increase',day:3,closes:'Day 4 at 09:00',canVote:true,
  votes:[{id:'x',name:'A&B',vote:'yes',source:'local'},{id:'player',name:'Kim',vote:'pending'},{id:'z',name:'Zara',vote:'no',source:'model'}]};
const initial={day:3,hour:9.5,board:{term:'',since:0,members:[]},now,history:[],vacancies:[],adverts:[],
  alerts:[],motion:null,records:[],active:[],status:'Waiting for the poll.'};

test('phone entry appears only with the oversight API',()=>{
  const model={day:1,next:1,active:[],recent:[]};
  assert.match(councilCard(model,null,esc,true),/data-a="oversight"/);
  assert.doesNotMatch(councilCard(model,null,esc),/data-a="oversight"/);
});

test('no fabricated trend or turnover before a completed day',()=>{
  const page=oversightSections(initial);
  assert.equal(page.stamp,'Day 3 · 09:30');
  assert.match(page.members,/first election/);
  assert.doesNotMatch(page.stats,/svg/);
  assert.match(page.stats,/No completed day/);
  assert.doesNotMatch(page.accounts,/Turnover/);
  assert.match(page.accounts,/£4,000.*£1,000.*£5,000/);
  assert.doesNotMatch(Object.values(page).join(''),/NaN|undefined|data-ballot/);
});

test('live figures compare distinct days and show unpaid wages separately from wages paid',()=>{
  const page=oversightSections({...initial,history:[{...now,day:2,cash:850.5},now],
    now:{...now,flow:55,wages:30,flowDay:2,drift:-0.01,publicPay:-5},
    vacancies:[{label:'Baker',place:'Market',missing:2,filled:1,needed:3,eligible:4}],
    adverts:[{label:'Baker',applicants:3,hires:1,until:5}]});
  assert.match(page.stats,/−£100.25/);
  assert.match(page.stats,/Wages owed.*£10/);
  assert.match(page.brief,/discrepancy.*-£0.01/);
  assert.match(page.accounts,/-5%.*Day 2.*£55.*£30/);
  assert.match(page.jobs,/Baker · Market.*2 open.*1 of 3.*4 potential applicants available today.*Through day 5.*3 applicants · 1 hire/);
});

test('only eligible voters get controls and the public record escapes all names and motion text',()=>{
  const page=oversightSections({...initial,motion,board:{term:'t',since:3,members:[{name:'A&B',role:'mayor',votes:4}]},
    records:[{...motion,id:1,day:1,result:'Failed'},{...motion,id:2,day:2,result:'Passed',outcome:'<review>'}]});
  assert.match(page.members,/Mayor · A&amp;B.*4 votes/);
  assert.match(page.ballot,/Closes Day 4 at 09:00/);
  assert.match(page.ballot,/data-ballot="yes" data-motion="4"/);
  assert.match(page.ballot,/data-ballot="no" data-motion="4"/);
  assert.match(page.ballot,/Kim \(you\).*Pending/);
  assert.match(page.decisions,/Passed[\s\S]*&lt;review&gt;[\s\S]*Failed/);
  assert.doesNotMatch(page.decisions,/data-ballot|<review>|<private>/);
  assert.doesNotMatch(oversightSections({...initial,motion:{...motion,canVote:false}}).ballot,/data-ballot/);
});

test('recorded votes show their source and an unanswered seat is distinct from a pending vote',()=>{
  const {ballot,decisions}=oversightSections({...initial,motion,records:[{...motion,result:'Passed',votes:[
    {id:'player',name:'Kim',vote:'yes',source:'player'},{id:'x',name:'A&B',vote:'abstain'}]}]});
  assert.match(ballot,/Yes · local.*No · model/);
  assert.match(decisions,/Kim \(you\).*Yes · player.*No response/);
  assert.doesNotMatch(decisions,/Pending/);
});

test('training records show attended sessions, leave and possible housing safely',()=>{
  const page=oversightSections({...initial,workforce:{notices:[],capacity:{max:150,occupied:121,reserved:1,available:29,homes:1,shares:3},
    courses:[{job:'nurse',label:'nurse',status:'studying',active:true,student:'<Pat>',mentor:'A&B',paid:20,fee:120,
      lessons:1,placements:0,duration:6,next:'On leave today. Place held.',sponsored:true}]}});
  assert.match(page.skills,/121 \/ 150.*3 potential flatshares/);
  assert.match(page.skills,/&lt;Pat&gt;.*A&amp;B.*1 of 6 sessions.*On leave today.*£20.*£120/);
  assert.doesNotMatch(page.skills,/<Pat>|undefined|NaN/);
});

test('site buttons are observer-only and user names and proposal text are escaped',()=>{
  const housing={land:{sites:[{id:'x',home:'res_x',beds:4,name:'<house>',kind:'cottage',stage:0}],news:[],
    petition:{site:'x',day:2,name:'<Resident>',reason:'A&B',comments:[]}}};
  const screen=oversightSections({...initial,housing},true).homes;
  assert.match(screen,/data-property="res_x"/);
  assert.match(screen,/&lt;Resident&gt;/);
  assert.doesNotMatch(screen,/<house>|<Resident>|undefined|NaN/);
  assert.doesNotMatch(oversightSections({...initial,housing}).homes,/data-property/);
});
