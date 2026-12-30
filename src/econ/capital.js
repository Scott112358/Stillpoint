import { villageText } from '../core/village-name.js';
import { registerFunding, fundingMiss } from './funding-retries.js';
import { TRADES, active, available, canWork, round } from './trades.js';
import { ventureDecision as decide } from './decisions.js';

// No money creation, collateral from the household or guaranteed returns.
// One transferable 30% holding per investee, priced using actual trading.
export class Capital {
  constructor(V){this.V=V;this.E=V.E;this.L=V.E.ledger;registerFunding(this);}
  price(f){
    const live=Math.min(1,f.recent.length/10);
    return round(.3*(Math.max(0,this.L.balance(f.id)-(f.credit?.due||0))+f.setup*(.5+live)));
  }
  eligible(n,kind){
    const V=this.V,s=V.state.ideas[n?.id],owned=V.people.owns(n?.id);
    if(!TRADES[kind]||!s?.known[kind]||!canWork(this.E,n,kind)||owned.length>=2||
      owned.some(f=>f.kind===kind)||V.firms().length>=Math.max(6,Math.ceil(this.E.npcList().length*.35)))return false;
    return V.firms().filter(f=>f.kind===kind).length<3;
  }
  spare(n){
    const a=this.E.market.afford(n);
    return Math.max(0,round(a.cash-Math.max(25,2*a.buffer)));
  }
  source(n,kind,amount){
    const firms=this.V.firms().filter(f=>['investor','banker'].includes(f.kind)&&f.owner!==n.id&&
      this.L.balance(f.id)>=amount+10&&available(this.E,this.E.npc(f.owner)));
    const f=firms.sort((a,b)=>a.loans-b.loans)[0];
    if(f)return {id:f.id,agent:this.E.npc(f.owner),stake:f.kind==='investor',amount};
    // The existing savings bank can also finance a firm, subject to a real banker.
    const banker=this.E.npcList().find(b=>b!==n&&b.jobKey==='banker'&&available(this.E,b));
    if(banker&&this.L.balance('bank')>=amount+500)return {id:'bank',agent:banker,stake:false,amount};
  }
  quote(n,kind){
    const capital=TRADES[kind].capital,spare=this.spare(n);
    if(spare>=capital)return {cash:capital};
    if(spare<capital*.4||TRADES[kind].group==='finance')return;
    const amount=round(capital*.6),backer=this.source(n,kind,amount);
    if(backer&&!this.V.state.ideas[n.id]?.declined?.[kind]?.includes(backer.agent.id))return {cash:round(capital-amount),backer};
  }
  request(n,kind,q){
    const V=this.V,day=V.day,state=V.state,b=q.backer;
    if(!b)return this.open(n,kind,q);
    if(state.ideas[n.id]?.declined?.[kind]?.includes(b.agent.id))return;
    const experienced=n.jobKey!=='jobless'||V.people.owns(n.id).some(f=>f.sales);
    return decide(this.E,[{n:b.agent,question:'Would you back this local start-up with your firm’s money? There is a risk of loss.',
      options:{yes:b.stake?'Buy a 30% share':'Lend at 5% total interest over 21 days',no:'Decline'},
      details:{founder:n.name,firm:TRADES[kind].label,founderContribution:q.cash,funding:b.amount,
        availableFunds:this.L.balance(b.id),competitors:V.firms().filter(f=>f.kind===kind).length},
      reasons:['risk','growth','friendship'],fallback:V.people.roll(b.agent,'back'+n.id)<(experienced ? 0.71:.42)?'yes':'no',reason:'risk',
      apply:choice=>{
        if(state!==V.state||day!==V.day||!available(this.E,b.agent)||!active(n))return;
        if(choice==='yes'&&this.open(n,kind,q))return;
        if(choice==='no')fundingMiss(this,n,kind,b);
        V.people.memory(n,'I could not secure backing for '+TRADES[kind].label.toLowerCase()+'.');
      }}]);
  }
  open(n,kind,q){
    const V=this.V,t=TRADES[kind],L=this.L,b=q?.backer,source=b&&V.state.firms[b.id];
    if(!this.eligible(n,kind)||!q||q.cash<=0||round(q.cash+(b?.amount||0))!==t.capital||this.spare(n)<q.cash)return;
    if(b&&(V.state.ideas[n.id]?.declined?.[kind]?.includes(b.agent.id)||!available(this.E,b.agent)||b.agent===n||L.balance(b.id)<b.amount+10||
       (b.id==='bank'?b.agent.jobKey!=='banker':source?.owner!==b.agent.id)))return;
    const id='venture_'+(++V.state.seq);
    const short=(n.name.split(' ').at(-1)||n.name)+' · '+t.label;
    const name=V.firms().some(x=>x.name===short)?n.name+' · '+t.label:short;
    L.open(id,'business',name,0);
    if(!L.pay(n.id,id,q.cash,'founder capital'))return;
    if(b&&!L.pay(b.id,id,b.amount,b.stake?'seed investment':'business loan')){
      L.pay(id,n.id,q.cash,'capital returned');return;
    }
    const f=V.state.firms[id]={id,name,owner:n.id,kind,started:V.day,staff:[],price:t.price,adUntil:0,
      sales:0,loans:0,last:V.day,recent:[],costs:0,revenue:0,drawn:0,setup:round(t.capital*(t.group==='finance' ? 0.08:.44))};
    V.cost(f,'outside',f.setup,'tools and setup');
    if(b){
      if(source)source.loans++;
      if(b.stake)f.stake={id:b.id,paid:b.amount};
      else f.credit={id:b.id,due:round(b.amount*1.05),rate:round(b.amount*1.05/21),until:V.day+21};
      V.people.memory(b.agent,'I backed '+name+' with £'+b.amount.toFixed(2)+' from '+(source?.name||'the bank')+'.');
    }
    V.news(f,n.name+' opened '+name+(b?' with £'+b.amount.toFixed(2)+' from '+(source?.name||villageText('Merrowby Savings Bank')):' with personal savings')+'.','startup');
    return f;
  }
  // A transfer changes the recipient of future dividends, never the operator.
  market(){
    const V=this.V,day=V.day;
    const buyers=V.firms().filter(f=>f.kind==='trader'&&available(this.E,this.E.npc(f.owner)));
    if(!buyers.length)return;
    const buyer=buyers[day%buyers.length];
    const pool=V.firms().filter(f=>TRADES[f.kind].group!=='finance'&&f.owner!==buyer.owner&&
      f.stake?.id!==buyer.id&&(f.traded||0)<day-2&&f.sales&&this.price(f)+15<=this.L.balance(buyer.id));
    if(!pool.length)return;
    const f=pool[day%pool.length],price=this.price(f),from=f.stake?.id||f.owner;
    const seller=this.E.npc(V.state.firms[from]?.owner||from);
    if(!available(this.E,seller)||seller.id===buyer.owner||price<1)return;
    const accepted=[],buyerOwner=buyer.owner;
    const cases=[this.E.npc(buyer.owner),seller].map((n,i)=>({n,
      question:(i?'Sell':'Buy')+' a 30% holding in '+f.name+'? Dividends depend on future trade.',
      options:{trade:'Accept £'+price.toFixed(2),pass:'Pass'},
      details:{price,salesThisWeek:f.recent.length,priorPrice:f.stake?.paid,role:i?'seller':'buyer'},
      reasons:['risk','profit','cash'],fallback:V.people.roll(n,'trade')<(i&&f.stake?.paid>price ? 0.25:.62)?'trade':'pass',reason:'risk',
      apply:pick=>{
        accepted.push(pick);
        if(accepted.length!==2||accepted.includes('pass')||!V.current(buyer)||!V.current(f)||day!==V.day||
          (f.stake?.id||f.owner)!==from||buyer.owner!==buyerOwner||
          (V.state.firms[from]?.owner||from)!==seller.id||!active(seller)||!active(this.E.npc(buyerOwner)))return;
        if(!this.L.pay(buyer.id,from,price,'share purchase',{holding:f}))return;
        f.stake={id:buyer.id,paid:price};f.traded=day;buyer.loans++;
        V.news(buyer,buyer.name+' bought 30% of '+f.name+' for £'+price.toFixed(2)+'.','investment');
      }}));
    return decide(this.E,cases);
  }
  // Settle obligations to the recorded holder or their estate. If an old
  // save has no account for either, keep the cash in the finite reserve.
  recipient(id){
    return this.L.hasAccount(id) ? id : 'outside';
  }
  repay(f,liquidate=false){
    const loan=f.credit;if(!loan)return;
    const due=liquidate||this.V.day>=loan.until?loan.due:Math.min(loan.due,loan.rate);
    const paid=this.L.pay(f.id,this.recipient(loan.id),due,'loan repayment',{partial:true});
    loan.due=round(loan.due-paid);if(!loan.due)delete f.credit;
  }
  payout(f,total,recipient=f.owner){
    if(total<=0)return;
    const div=f.stake?this.L.pay(f.id,this.recipient(f.stake.id),round(total*.3),'dividend'):0;
    f.drawn=round(f.drawn+this.L.pay(f.id,this.recipient(recipient),round(total-div),'owner drawings'));
  }
  close(f,to=f.owner){
    const V=this.V;if(!V.current(f))return;
    to=this.recipient(to);
    this.repay(f,true);
    this.payout(f,this.L.balance(f.id),to);
    // Wind up the financier too. Existing contracts pass to its estate.
    for(const other of V.firms()){
      if(other.credit?.id===f.id)other.credit.id=to;
      if(other.stake?.id===f.id)other.stake.id=to;
    }
    V.news(f,f.name+' closed.'+(f.credit?' £'+f.credit.due.toFixed(2)+' remained unpaid on its loan.':''),'closure');
    // No balance may be detached from a closing firm, even by a malformed
    // self-referencing legacy holding.
    const residual=this.L.bal(f.id);
    if(residual>0)this.L.pay(f.id,'outside',residual/100,'closure residual');
    if(this.L.bal(f.id)!==0)return;
    delete V.state.firms[f.id];
    this.L.acc.delete(f.id);
  }
  daily(){
    const V=this.V;
    for(const f of V.firms()){
      if(!active(this.E.npc(f.owner))){this.close(f,'council');continue;}
      f.staff=f.staff.filter(id=>active(this.E.npc(id)));
      f.recent=f.recent.filter(d=>d>=V.day-7);
      if(f.started===V.day)continue;
      this.repay(f);
      const cost=round(.22+f.staff.length*.22+f.setup*.009);
      f.missed=V.cost(f,'outside',cost,'business overhead')?0:(f.missed||0)+1;
      if(f.missed>=3||f.credit&&V.day>f.credit.until+4){this.close(f);continue;}
      // Return only excess cash, not the start-up float or borrowed principal.
      const reserve=TRADES[f.kind].capital-f.setup+(f.credit?.due||0);
      this.payout(f,round(Math.max(0,this.L.balance(f.id)-reserve)*.65));
    }
  }
}
