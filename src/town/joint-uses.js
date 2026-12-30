import { projectScene } from './joint-scene.js';
import { careOptions, finishCare, tickCare } from './joint-care.js';
import { eventOptions, startEvent, tickEvents } from './joint-events.js';
import { motorOptions, finishMotor, tickMotor } from './joint-motor.js';
import { bulletins, broadcast, orders } from './joint-workshops.js';
import { spec } from './joint-assets.js';
import { touch } from './joint-family.js';
import { money } from './util.js';

export function tickUses(B){
  tickCare(B);
  tickEvents(B);
  tickMotor(B);
  projectScene(B);
}

const providers={care:careOptions,event:eventOptions,motor:motorOptions,radio:bulletins,workshop:orders};

// Undefined means a single fixed use. An empty list means that nothing is
// available right now. Rebuild each choice from the world at execution time.
export function uses(B,p,n){
  return providers[spec(p).mode]?.(B,p,n);
}

export function produce(B,p,n,choice,source,extra){
  const d=spec(p);
  if(d.mode==='care'||d.mode==='event'){
    const task=d.mode==='care'?finishCare:startEvent;
    const outcome=task(B,p,n,choice,source);
    if(outcome.status==='done'){
      if(p.type==='litterpick')projectScene(B);
      const t=touch(B,p,n.id,1,(d.mode==='care'?'Volunteered with ':'Organised an event with ')+p.title);
      t.skill=Math.min(3,t.skill+1);
    }
    return outcome;
  }
  let result;
  if(d.mode==='motor')result=finishMotor(B,p,n,choice,source);
  else if(d.mode==='radio')result=broadcast(B,p,n,choice,source);
  else {
    const {buyer,item}=choice||d;
    const sale=B.ctx.econ.localDelivery?.(p.id,buyer,item,d.batch+extra);
    if(!sale){
      p.lastJob=B.U.day();
      B.note(p,'No buyer for this batch. No payment taken.',source,n.id);
      return {status:'failed',text:'No order from '+B.U.placeName(buyer)+' today.'};
    }
    result={status:'done',paid:sale.paid,text:n.name+' supplied '+sale.qty+' × '+item+' to '+
      B.U.placeName(buyer)+' for '+money(sale.paid)+'.'};
  }
  if(result.status!=='done')return result;
  p.lastJob=B.U.day();
  const t=touch(B,p,n.id,1,choice?.label||'Made a delivery to '+B.U.placeName(d.buyer));
  t.skill=Math.min(3,t.skill+1);
  B.note(p,result.text,source,n.id);
  if(!result.paid){
    p.uses=(p.uses||0)+1;
    (p.events??=[]).unshift({day:p.lastJob,text:result.text,actor:n.id,source});
    if(p.events.length>16)p.events.pop();
  }
  return result;
}
