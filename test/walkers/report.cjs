const {markdown,progress,observed}=require('./summary.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {root}=require('./world.cjs');
const probes=['blocked','prompt','receipt'];
const daily=['day','groceries','lunch','bus'];
const cases=[...daily,'controls','explore','bakery'];
const help=`Merrowby | autonomous playtests

node test/walkers/run.cjs [options]
  --scenario day       Leave Alma, shop, invite a friend to lunch, return by No 7.
                      Comma-separated names run independently, even after a failure.
                      ${cases.join(', ')}. "all" runs the full set.
                      "negative" runs three deliberate detector checks.
                      ${probes.join(', ')} also run individually.
  --seed 1987         Integer 1..2147483500. Initial game and plan seed.
  --time 11:45        Start time in the village, HH:MM on a 24-hour clock.
  --population 84     Supported sizes 84 or 150, including the story character.
  --repeat 1          Bounded soak, 1..25 cycles. Adds one to seed each cycle.
  --timeout 900       Real seconds per scenario, 5..3600. Includes loading.
  --pixels            Render built dist/index.html at 1x. Capture failures as PNG.
                      Default uses an in-memory simulation with accelerated waits.
  --capture           Also save a screenshot at the start and after each step in --pixels.
  --keys-only         Disable the analogue stick for fine steering. Menus still use the pointer.
  --out DIR           Create a fresh run directory here. Default is the OS temp dir.
  --help              Print this guide. Ctrl+C stops the current run.

Exit: 0 all passed, 1 evidence of a failed check, 2 runner/resource error,
      3 inconclusive, 4 deliberate faults detected with no other issues,
      130 interrupted. Missing a deliberate fault exits 1.`;
function options(args){
 const type='string',flag={type:'boolean'};
 const {values:v}=require('node:util').parseArgs({args,options:{scenario:{type},repeat:{type},seed:{type},time:{type},population:{type},timeout:{type},out:{type},capture:flag,'keys-only':flag,pixels:flag,help:flag}});
 if(v.help)return v;
 v.time??='11:45';
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.time))throw Error('Use --time HH:MM on a 24-hour clock.');
 v.population=Number(v.population??84);
 if(![84,150].includes(v.population))throw Error('Choose a population of 84 or 150');
 if(v.capture&&!v.pixels)throw Error('--capture requires --pixels');
 const plans=(v.scenario||'day').split(',').flatMap(name=>name==='negative'?probes:name==='all'?cases:name);
 if(plans.length>10||plans.some(n=>![...cases,...probes].includes(n)))throw Error('Unknown scenario or too many plans. Use --help.');
 for(const [name,dflt,min,max] of [['repeat',1,1,25],['seed',1987,1,2147483500],['timeout',900,5,3600]]){
   const n=v[name]=Number(v[name]??dflt);
   if(!Number.isInteger(n)||n<min||n>max)throw Error('Invalid '+name+'. Use --help.');
 }
 if(v.seed+v.repeat-1>2147483500)throw Error('The final repeated seed must be at most 2147483500.');
 return {...v,plans};
}
function directory(base=os.tmpdir()){
 const pathName=path.resolve(base);
 let parent=pathName;
 while(!fs.existsSync(parent)&&path.dirname(parent)!==parent)parent=path.dirname(parent);
 const rel=path.relative(fs.realpathSync(root),path.resolve(fs.realpathSync(parent),path.relative(parent,pathName)));
 if(!path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep))throw Error('Choose --out outside the game directory.');
 fs.mkdirSync(pathName,{recursive:true});
 return fs.mkdtempSync(path.join(pathName,'merrowby-'));
}
function* schedule(opts){
 let num=0;
 for(let cycle=0;cycle<opts.repeat;cycle++)for(const scenario of opts.plans){
   const seed=opts.seed+cycle;
   const persona={
     bus:'Passenger',controls:'First visit',lunch:'Lunch host',explore:'Visitor',bakery:'Rainy day shopper'
   }[scenario]||(probes.includes(scenario)?'Detector probe':seed%2?'Bread shopper':'Fruit shopper');
   yield {scenario,seed,time:opts.time,persona,population:opts.population,pixels:!!opts.pixels,capture:!!opts.capture,keysOnly:!!opts['keys-only'],adversarial:probes.includes(scenario),
     id:String(++num).padStart(3,'0')+'-'+scenario};
 }
}
function exitCode(results,interrupted=false){
 if(interrupted)return 130;
 if(!results.length||results.some(r=>r.status==='error'))return 2;
 if(results.some(r=>r.status==='failed'))return 1;
 if(results.some(r=>!['passed','detected'].includes(r.status)))return 3;
 return results.some(r=>r.status==='detected')?4:0;
}
function evidence(r,timeout){
 const step=r.steps.find(s=>!s.done)?.label;
 const clock=r.end?.gameSeconds-r.initial?.gameSeconds;
 return {id:r.id,scenario:r.scenario,persona:r.persona,seed:r.seed,status:r.status,step,fixture:r.fixture,room:r.end?.indoors,observed:r.issue?observed(r):undefined,
   startImage:r.startImage,steps:r.steps.map(s=>({label:s.label,done:!!s.done,image:s.image})),highlights:progress(r),
   code:r.issue?.code,expected:r.issue?.expected,actual:r.issue?.actual,at:r.end?.at,
   probe:r.adversarial,seconds:Math.round(r.elapsedMs/100)/10,gameSeconds:Number.isFinite(clock)?clock:null,
   lowMiB:r.lowMiB,maxRate:r.maxRate,count:r.count,cpuSeconds:r.cpuSeconds,file:r.id+'.json',image:r.image,
   roster:r.roster,time:r.time||'11:45',
   replay:'node test/walkers/run.cjs --scenario '+r.scenario+' --seed '+r.seed+' --population '+(r.population||84)+' --time '+(r.time||'11:45')+' --timeout '+timeout+(r.pixels?' --pixels':'')+(r.capture?' --capture':'')+(r.keysOnly?' --keys-only':'')};
}
function summaries(dir,run){
 const entries=run.results;
 fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(run,null,2));
 fs.writeFileSync(path.join(dir,'summary.md'),markdown(run));
}
module.exports={help,options,directory,schedule,exitCode,evidence,summaries};
