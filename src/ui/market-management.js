import { add,btn,field,pounds,heading,period,ask } from './market-kit.js';
import { marketPeople } from './market-people.js';
import { trialFirst } from './market-feedback.js';

function workshop({M,row,run,content}){
  const C=M.trade;
  heading(content,'Make stock at home','Buy supplies in batches. Take your place behind the counter to put finished goods on sale.');
  for(const p of trialFirst(C.offers(row))){
    const box=add(content,'div','','mh-batch');
    if(p.id==='trial')add(box,'small',row.trade.trial.adopted?'House line':row.trade.trial.ending?'Selling through':'Trial batch','mh-flag');
    heading(box,p.name,p.description);
    add(box,'p',p.source+' → '+p.qty+' made · '+p.home+' at home · '+p.stock+' on sale');
    const line=add(box,'div','','mh-inline');
    const q=C.canProduce('player',row.id,p.id);
    const price=field(line,'Price each (£)',p.price,{type:'number',min:p.min,max:p.max,step:'.01'});
    btn(line,'Set price',()=>run(C.setPrice('player',row.id,p.id,price.valueAsNumber)));
    btn(line,p.used?'List copy':'Make '+p.qty+' · '+pounds(q.price??p.cost),()=>run(C.produce('player',row.id,p.id)),'mh-go').disabled=!q.ok;
    if(!q.ok||p.used)add(box,'small',q.msg);
  }
}

export function management(v){
  const {M,row,content,run,tab}=v;
  if(tab==='Workshop')return workshop(v);
  if(tab==='People')return marketPeople(v);
  const r=M.trade.report(row);
  const permanent=row.type==='shop';
  heading(content,'Accounts',permanent?'No rent · Shop purchase '+pounds(row.purchase)+' is separate from trading profit.':
    row.type==='lease'?'Next rent · '+pounds(row.rate)+' on '+period(row.due):'Pitch ends · '+period(row.due));
  const card=add(content,'div','','mh-ledger');
  for(const [label,value] of Object.entries({Turnover:pounds(r.revenue),Supplies:pounds(r.materials),
    Rent:pounds(row.rent),Wages:pounds(row.wages),Publicity:pounds(r.promotion||0),Profit:pounds(r.profit),'Items sold':r.sales,Expired:r.waste,
    Reputation:Math.round(r.reputation)+'/100','Rival stalls open':r.competition})){
    const cell=add(card,'div');add(cell,'small',label);add(cell,'b',value);
  }
  add(content,'p','Supplies · '+r.local+' local · '+r.imported+' imported'+(r.source?' · Latest from '+r.source:''));
  for(const e of M.history.filter(e=>e.id===row.id).slice(0,5))add(content,'small',period(e.t)+' · '+e.text);
  ask(content,permanent?'Surrender shop':'Return the pitch',permanent?'You give up this shop permanently, without a refund. You keep remaining batches for the same trade.':
    'This ends the tenancy without a rent refund. You keep remaining batches for the same trade.',
    ()=>run(M.close('player',row.id)));
}
