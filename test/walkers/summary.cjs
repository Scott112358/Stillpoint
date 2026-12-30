const pounds=n=>Number(n).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
const pence=n=>pounds(n/100);
const venues={cornershop:'Patel’s',cafe:'Kettle & Crumb',home:'Alma Terrace'};
const label=id=>venues[id]||id;
function progress(r){
 const events=r.outcomes||r.events||[],notes=[];
 const purchases=events.filter(e=>e.label==='purchase').map(e=>e.data);
 for(const {place,item,before,after} of purchases){
   notes.push(label(place)+' / '+item.name+' '+pence(item.price)+'. Stock '+before.stock+' to '+after.stock+
     ', wallet '+pence(before.wallet)+' to '+pence(after.wallet)+', till '+pence(before.till)+' to '+pence(after.till)+'.');
 }
 const turn=events.find(e=>e.label==='conversation')?.data?.turn;
 const seat=events.find(e=>e.label==='Seated posture and action')?.data?.seat;
 if(seat)notes.push('Sat on a '+seat.kind+' at '+label(seat.venue)+' ('+seat.id+').');
 if(turn?.reply)notes.push((r.friend||'Friend')+' replied “'+String(turn.reply).slice(0,135)+'”');
 const table=events.find(e=>e.label==='table')?.data;
 if(table?.seat&&r.steps.some(s=>s.done&&/sit together/i.test(s.label))){
   notes.push('Sat opposite '+(r.friend||'a friend')+' at '+table.seat.id+' and '+table.opposite.id+'.');
 }
 const handover=events.find(e=>e.label==='handed over')?.data?.given;
 const eaten=events.find(e=>e.label==='ate lunch')?.data;
 const meal=events.find(e=>e.label.includes('friend')&&e.label.endsWith(' lunch'))?.data;
 if(handover?.receipt?.kind==='received'){
   const product=purchases.find(p=>p.item.id===handover.receipt.item)?.item.name||'food';
   const delay=meal?.later?.finished-handover.receipt.at;
   const action=meal?.outcome==='finished'?'finished it after '+Math.round(delay)+' game seconds':
     meal?.outcome==='kept for later'?'kept it for later':'no meal outcome confirmed';
   notes.push((r.friend||'Friend')+' received '+product+' ('+action+').'+
     (eaten?.sat&&eaten.food>handover.food?' The player ate the other portion while seated.':''));
 }
 const bye=events.find(e=>e.label==='conversation'&&e.data?.ended&&!e.data.follows)?.data;
 if(bye?.visit?.metAt==='cafe')notes.push('Said goodbye at the café. The friend stopped following.');
 const fare=events.find(e=>e.label==='Fare in pence')?.data;
 if(fare){
   const {before,after}=fare;
   notes.push('Fare '+pence(before.player-after.player)+'. Council '+pence(before.council)+' to '+pence(after.council)+'.');
 }
 const detours=events.filter(e=>e.label==='walked').reduce((a,e)=>a+(e.data.detours||0),0);
 if(detours)notes.push('Replanned around '+detours+' obstacle(s).');
 if(r.scenario==='receipt'&&r.injected)notes.push('This probe supplies a stale till reading to the check. The unaltered receipt is in the trace.');
 if(r.initial&&r.end){
   notes.push('Wallet '+pounds(r.initial.money)+' to '+pounds(r.end.money)+
     '. Village total '+pounds(r.end.ledger.grand)+', drift '+pounds(r.end.ledger.drift)+'.');
 }
 return notes;
}
function observed(r){
 const a=r.issue.actual,b=r.end,issues=[];
 const p=a?.position||a?.next||a?.last;
 if(a?.goal&&Number.isFinite(a.goal.x)&&Number.isFinite(a.goal.z))issues.push('Target '+a.goal.x.toFixed(2)+', '+a.goal.z.toFixed(2)+' within '+a.radius+' m.');
 if(a?.targets?.length)issues.push('Expected '+a.targets.join(' or ')+'.');
 for(const b of Array.isArray(a?.blocked)?a.blocked:[])issues.push(b.name+' hits '+b.over+' at '+Math.round(b.x)+', '+Math.round(b.y)+'.');
 const prompts=p?.labels||a?.labels||b?.prompts;
 if(prompts)issues.push(prompts.length?'Shown '+prompts.join(' / ')+'.':'No prompt shown.');
 if(a?.item?.name)issues.push('Checked '+a.item.name+'.');
 if(a?.history?.length)issues.push(a.history.length+' recent route observations in trace.');
 if(a?.status)issues.push(String(a.status));
 if(['number','string','boolean'].includes(typeof a))issues.push(String(a).slice(0,180));
 if(!issues.length)issues.push('See the last recorded step and inputs in the trace.');
 return issues.join(' ');
}
function markdown(run){
 const entries=run.results;
 const counts={passed:0,failed:0,inconclusive:0,error:0,detected:0},groups=new Map();
 for(const a of entries){
   counts[a.status]++;
   if(!a.code||a.status==='detected')continue;
   const k=(a.step||'Runner')+' / '+a.code;
   groups.set(k,[...(groups.get(k)||[]),a.id]);
 }
 const mode=run.mode==='pixel'?'Rendered game from dist/index.html':'Simulation from source, no world drawing';
 const lines=['# Merrowby playtest','',mode+'. '+entries.length+' of '+run.planned+' attempted.',
   '',counts.passed+' passed · '+counts.failed+' failed · '+counts.inconclusive+' inconclusive · '+counts.error+' runner errors.',
   '', 'Exit '+run.exit+'. 0 passed, 1 failed check, 2 runner error, 3 inconclusive, 4 deliberate faults detected, 130 interrupted.'];
 if(entries.some(a=>a.probe))lines.push('',counts.detected+' deliberate faults detected. Investigate any failed checks separately, including missed detections.');
 if(run.error)lines.push('',run.error);
 for(const [group,list] of groups)if(list.length>1)lines.push('',group+' repeated in '+list.join(', ')+'.');
 lines.push('','Replay uses a fresh village. Timing, people, choices and routes can differ with the same seed.');
 for(const a of entries){
   lines.push('','## '+a.id+' / '+a.status+(a.probe?' (detector check)':''),'',
     a.persona+' · seed '+a.seed+' · '+a.seconds+'s real · '+(a.gameSeconds??'?')+'s game · up to '+a.maxRate+'× · minimum free '+a.lowMiB+' MiB.');
   if(a.fixture)lines.push('',a.fixture);
   if(a.time)lines.push('','Village start time '+a.time+'.');
   if(a.count)lines.push('','Active characters '+a.count+(a.roster?' of '+a.roster.setting+
     (a.roster.farewells?' ('+a.roster.farewells+' farewells at startup)':''):'')+
     (a.cpuSeconds?' · browser CPU '+a.cpuSeconds+'s':'')+'.');
   if(a.startImage)lines.push('','[Starting scene]('+a.startImage+')');
   if(a.steps.length)lines.push('',...a.steps.map(s=>'- '+(s.done?'Completed':'Stopped')+' | '+(s.image?'['+s.label+']('+s.image+')':s.label)));
   if(a.highlights.length)lines.push('',...a.highlights.map(l=>'- '+l));
   if(a.expected){
     const [x,,z]=a.at||[];
     lines.push('', '**'+(a.status==='inconclusive'?'Unavailable':'Check')+'** ('+a.code+') '+a.expected,
       '',a.observed+(x!==undefined?' Last position '+x+', '+z+(a.room?' in '+label(a.room):'')+'.':''));
   }
   lines.push('','[Detailed trace]('+a.file+')'+(a.image?' | [Screen]('+a.image+')':''),
     '', 'How to replay', '', '    '+a.replay);
 }
 return lines.join('\n')+'\n';
}
module.exports={markdown,progress,observed};
