import { add,btn,ask,pounds,hours,field,heading } from './market-kit.js';
import { growth,unitPrice } from '../town/market-premises.js';

function cover(v,X){
  const {M,row:r,content,run}=v,s=r.staff;
  const box=add(content,'div','','mh-batch');
  if(s){
    const note=X.worker(r)?'Serving now':s.paid===M.U.day()?'Paid today':'Awaiting attendance';
    heading(box,s.family?'Family cover':'Counter cover',note);
    add(box,'p',M.U.name(s.id)+' · '+hours(s.start)+'–'+hours(s.until)+' · '+pounds(s.wage)+' per shift');
    ask(box,'End cover','No further shifts. Wages already paid stay with the worker.',()=>run(X.dismiss('player',r)));
    return;
  }
  heading(box,'Hire a helper','Daily cover when free. Pay once on arrival at the stocked counter. Family members also earn wages.');
  const options={};
  for(const n of M.U.list()){
    const span=X.window(r,n);
    if(span)options[n.id]=n.name+(X.family('player',n)?' · family':'')+' · '+hours(span.start)+'–'+hours(span.until);
  }
  if(!Object.keys(options).length){
    add(box,'p','Nobody has an hour free before closing. Check again next morning.');return;
  }
  const who=field(box,'Available today',Object.keys(options)[0],{options});
  const wage=field(box,'Pay per shift (£)',5,{type:'number',min:2,max:100,step:'.01'});
  btn(box,'Offer recurring work',()=>run(X.hire('player',r,M.U.npc(who.value),wage.valueAsNumber)),'mh-go');
}
export function marketPeople(v){
  const {M,row:r,content,run,choose}=v,X=M.expansion;
  cover(v,X);
  if(r.type==='casual'){
    add(content,'p','Take a weekly pitch to sell, hand over or expand your business.');return;
  }
  if(!r.premises){
    const box=add(content,'div','','mh-batch'),why=growth(M,r);
    heading(box,'Move into Market Arcade',why||'Buy a permanent unit beside the hall. Double storage, no weekly rent.');
    if(!why)for(const u of M.list().filter(x=>x.premises&&!x.owner)){
      ask(box,'Buy '+u.name+' · '+pounds(unitPrice),'Pay the council and return your pitch. Stock, staff and trading history move with you. Any sale listing ends.',()=>{
        const q=X.expand('player',r,u.id);
        if(q.ok)choose(q.id,'Accounts');else run(q);
      });
    }
  }
  const sale=add(content,'div','','mh-batch');
  heading(sale,'Sell the business','The buyer takes the name, batches and trading history. Personal books stay with you. Cover ends.');
  if(r.sale){
    add(sale,'p','Asking '+pounds(r.sale.price));
    btn(sale,'Withdraw listing',()=>run(X.withdraw('player',r)));
  }else{
    const price=field(sale,'Asking price (£)',X.value(r),{type:'number',min:'.01',max:100000,step:'.01'});
    ask(sale,'List for sale','A willing buyer can pay your asking price and take over from tomorrow.',()=>run(X.listSale('player',r,price.valueAsNumber)));
  }
  const gift=add(content,'div','','mh-batch');
  heading(gift,'Pass it on','Choose a willing adult. Family members appear first.');
  const people=M.U.list().filter(n=>X.willing(n,r,0)).sort((a,b)=>Number(X.family('player',b))-Number(X.family('player',a)));
  if(!people.length){add(gift,'p','No willing successor at the moment.');return;}
  const options=Object.fromEntries(people.map(n=>[n.id,n.name+(X.family('player',n)?' · family':'')]));
  const person=field(gift,'Successor',people[0].id,{options});
  ask(gift,'Give the business','Transfer now, including stock and any premises. No payment. Existing cover ends.',
    ()=>run(X.give('player',r,M.U.npc(person.value)),'Counter'));
}
