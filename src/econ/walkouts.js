import { decide } from './decisions.js';
import { WAGES } from './catalog.js';
import { hashString } from '../core/rng.js';

// Separate, confidential vote after a refusal. Signing a pay request
// never implies consent to miss work. Save the notice in the firm's terms.
export class Walkouts {
  constructor(living){this.living=living;this.E=living.E;}
  notice(id,day,gap) {
    this.living.state.terms[id].dispute={stage:'ballot',day:day+1,gap,ids:[]};
  }
  roster(id){
    return this.living.workers(id,this.E.mon?.owners.manager(id))
      .filter(n=>!n.life?.dead&&!n.despawned);
  }
  duty(n,day){
    const E=this.E,id=WAGES[n.jobKey]?.[1];
    return !E.trade.closed(id)&&!E.ctx.justice?.isHeld?.(n.id)&&
      !(E.trade.hours(id)||E.supply.shop(id)?.def)?.shut?.includes((day-1)%7)&&
      E.ctx.lives?.offOn?.(n.id,day)?.works;
  }
  // Keep overnight shifts intact and reserve daytime clinical cover. Check
  // again at planning time in case a colleague has fallen ill since the vote.
  available(id,day,staff,today=false){
    const due=staff.filter(n=>{
      const plan=n.life?.today;
      if(today&&plan?.strike===id)return true;
      if(today&&(!plan||plan.off))return false;
      return this.duty(n,day)&&this.E.ctx.lives.offOn(n.id,day).shift?.[1]<=24;
    });
    if(id!=='hospital')return due;
    const nurse=due.find(n=>n.jobKey==='nurse');
    const doctor=due.find(n=>['doctor','registrar'].includes(n.jobKey));
    return due.filter(n=>n!==nurse&&n!==doctor);
  }
  ballot(id,t) {
    const L=this.living,E=this.E,d=t.dispute,day=E.clock.day,staff=this.roster(id);
    if(staff.length<2||!E.ctx.lives?.offOn){delete t.dispute;return;}
    const options=Array.from({length:7},(_,i)=>day+i+1).map(date=>({
      date,due:this.available(id,date,staff)
    })).sort((a,b)=>b.due.length-a.due.length);
    const {date,due}=options[0];
    if(due.length<2){delete t.dispute;return;}
    const yes=[],source=[];
    const votes=due.map(n=>{
      const hours=E.ctx.lives.offOn(n.id,date).shift;
      const lost=+(L.rate(n.jobKey)*(hours[1]-hours[0])).toFixed(2);
      const budget=E.market.afford(n),signed=t.votes[n.id]?.pick==='sign';
      const chance=(signed ? 0.55:.13)+(n.traits?.includes('stubborn') ? 0.15:0)+
        (E.payroll.owed.has(n.id) ? 0.22:0)-(budget.cash<lost+budget.buffer ? 0.28:0);
      return {n,question:'Management at '+L.workplace(id)+' refused a pay request. Join a one-day unpaid strike on day '+date+
        '? At least two people and a majority of eligible staff on that shift must agree. You can stay at work. The employer may still refuse.',
        options:{strike:'Join the unpaid strike',work:'Work my normal shift'},
        details:{signed,lostGrossPay:lost,wagesOwed:E.payroll.owed.get(n.id)||0,scheduled:due.length,essentialsGap:d.gap},
        reasons:['pay','solidarity','risk','bills','care'],
        fallback:hashString(n.id+'|strike|'+day+'|'+n.rngSeed)%100<chance*100?'strike':'work',reason:'risk',
        apply:(pick,via)=>{if(pick==='strike')yes.push(n.id);source.push(via);}};
    });
    const submit=()=>{
      if(L.state.terms[id]!==t||d!==t.dispute||d.stage!=='ballot'||E.clock.day!==day)return;
      const current=this.available(id,date,this.roster(id));
      const ids=current.filter(n=>yes.includes(n.id)).map(n=>n.id);
      const passed=ids.length>=2&&ids.length>current.length/2;
      if(passed){
        Object.assign(d,{stage:'notice',day:date,ids});
        t.next=Math.max(t.next,date+5);
      }else delete t.dispute;
      L.record(id,passed?'notice':'noStrike',L.workplace(id)+(passed?
        ' staff voted for a one-day unpaid strike on day '+date+'.':' staff declined to strike.'),
        current,source.every(v=>v==='ai')?'ai':'local');
    };
    const p=decide(E,votes);
    return p?p.then(submit):submit();
  }
  // Called by LIVES after holidays, illness and care have been assigned,
  // before anyone builds a work plan. A missed shift never starts payroll.
  plan(day){
    for(const [id,t] of Object.entries(this.living.state.terms)){
      // Evening negotiations end the dispute, but the day off must survive a reload.
      const d=t.dispute?.day===day?t.dispute:t.lastOut;
      if(!d||d.day!==day||!['notice','out'].includes(d.stage))continue;
      const out=this.available(id,day,this.roster(id),true).filter(n=>d.ids.includes(n.id));
      if(d.stage==='notice'){
        if(out.length<2){d.stage='cancelled';continue;}
        d.stage='out';d.ids=out.map(n=>n.id);
        t.lastOut={stage:'out',day,ids:d.ids.slice()};
      }
      for(const n of out){n.life.today.off=true;n.life.today.strike=id;}
    }
  }
  hour(hour){
    const E=this.E,L=this.living,day=E.clock.day;
    for(const [id,t] of Object.entries(L.state.terms)){
      const d=t.dispute;if(!d||day<d.day)continue;
      if(d.stage==='ballot'){
        if(hour===10)this.ballot(id,t);
        continue;
      }
      if(hour<8)continue;
      if(d.stage!=='out'||day!==d.day){
        delete t.dispute;
        L.record(id,'cancelled',L.workplace(id)+' strike notice lapsed after a change in staffing.',this.roster(id),'local');
        continue;
      }
      const participants=this.roster(id).filter(n=>d.ids.includes(n.id)&&n.life?.today?.strike===id);
      if(!d.reported){
        d.reported=true;
        const count=participants.length;
        if(!count){delete t.dispute;continue;}
        L.record(id,'strike',count+' staff at '+L.workplace(id)+' are on strike today without pay.',participants,'local');
      }
      if(hour<18)continue;
      delete t.dispute;
      const m=E.mon?.owners.manager(id);
      if(!m||!participants.length)continue;
      L.respond(id,m,participants,d.gap,()=>day===E.clock.day&&L.state.terms[id]===t&&
        !E.trade.closed(id)&&m===E.mon.owners.manager(id)&&!m.life?.dead,true);
    }
  }
}
