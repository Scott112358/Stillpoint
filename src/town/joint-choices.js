import { interested, turn } from './joint-assets.js';
import { tuition, wantsCourse } from './joint-study.js';
import { cashFloor } from './joint-deals.js';
import { money } from './util.js';

const round=x=>Math.round(x*100)/100;

export function businessIdeas(B,n,r,f,propose,notesFor){
  const U=B.U,balance=f.available.balance,course=f.shared.course,aim=r.project?.aim||f.ambition;
  const study=!course&&wantsCourse(n,aim),shortfall=tuition+cashFloor-balance;
  if(study&&shortfall<=0)
    propose(6,'Study enterprise at university','I can afford the '+money(tuition)+' tuition fee.',
      'I’ll need three separate study days.','Make time for the next session.',[{kind:'enrol'},{kind:'practise',subject:'study'}]);
  if(course&&!course.finished&&course.last!==f.day)
    propose(6,'Finish my university coursework','I’ve already paid for the course.',
      'I need twenty minutes of peace.','Try a quieter place.',[{kind:'practise',subject:'study'}]);
  for(const row of f.shared.projects){
    const b=row.business;
    if(!b)continue;
    const p=B.find(row.project),project=p.id,draw=turn(p,n,f.day),o=b.offer,m=b.motion;
    const tight=balance<80||study&&shortfall>0;
    const sell=b.legacy?.wish==='sell',keep=['keep','restore'].includes(b.legacy?.wish);
    const keen=keep||interested(n,p,aim)||b.skill>=2||b.attachment>=5;
    const cautious=U.has(n,['frugal','careful'])||tight;
    function choice(score,goal,motive,step,helper){
      propose(score,goal+' · '+p.title,motive,
        'My partners have their own priorities.','See how the others respond before committing more.',
        [{project,...step}],helper,notesFor(p));
    }
    if(o?.reply){
      const buyer=n.id===o.buyer,peer=buyer?o.seller:o.buyer;
      const trust=U.aff(n.id,peer);
      const fair=round(o.basis*(.83+Math.min(.22,b.deliveries*.02)+(keen?.23:0)+b.attachment*.02));
      const limit=buyer?Math.min(fair,round(balance-cashFloor)):round(fair*(tight?.75:.92));
      const ok=trust>=0&&(buyer?o.amount===0||!sell&&o.amount<=limit:o.amount>=limit);
      const counter=!ok&&trust>=0&&!(buyer&&sell)&&o.counters<2&&limit>0&&o.amount>0&&
        (buyer?limit>=o.amount*.55:limit<=o.amount*1.65);
      const step={kind:ok?'acceptShare':counter?'counter':'declineShare',ticket:o.ticket};
      if(counter)step.amount=limit;
      choice(12,ok?(o.amount?'Agree the transfer at '+money(o.amount):'Accept the family gift'):
        counter?'Suggest '+money(limit)+' instead':'Walk away from the offer',
        trust<0?'I don’t trust this arrangement.':ok&&buyer&&keep?b.legacy.reason:ok?'These terms work for me.':
        tight?'I need to protect my savings.':'The price doesn’t reflect what the share means to me.',step,peer);
      continue;
    }
    if(m?.canVote){
      const yes=!tight&&U.aff(n.id,m.sponsor)>=0&&(keen||!cautious&&draw<62);
      choice(10,yes?'Support expansion':'Object to expansion',yes?'A bigger order could give us a better return.':
        tight?'I may need to sell my stake soon.':'I’d rather keep the business as it is.',
        {kind:'vote',ticket:m.ticket,yes},m.sponsor);
      continue;
    }
    if(!b.partners)continue;
    const child=b.partners.find(x=>n.kin?.children?.includes(x.id)&&!x.owner&&x.rapport>0);
    const handover=child&&b.capital>=2&&n.age>=55&&!tight&&draw<(n.age>=66?12:4);
    if(handover){
      choice(5,'Offer a share to '+U.name(child.id),'I’d like the next generation to have a say.',
        {kind:'offerShare',portion:'half',person:child.id,amount:0},child.id);
      continue;
    }
    const leave=sell||study&&shortfall>0&&b.attachment<9||!keep&&(balance<55&&draw<42-b.attachment*3||
      !keen&&n.age>=66&&draw<6||row.affinity< -15&&draw<20);
    const partners=b.partners.filter(x=>x.rapport>=0);
    if(leave&&partners.length){
      const heirs=partners.filter(x=>x.coheir);
      const pool=heirs.length&&draw<75?heirs:partners;
      const peer=pool[draw%pool.length];
      // Keep a meaningful foothold only if a partial sale can cover the gap.
      const gap=study?shortfall:Math.max(0,80-balance);
      const half=b.capital>=24&&gap<=b.capital*.45&&(study||keen);
      const amount=round(b.capital*(half?.5:1)*(.95+.025*b.attachment));
      choice(sell?9:study?8:5,'Offer '+(half?'half my share':'my share')+' to '+U.name(peer.id),
        study&&shortfall>0?'I could put the money towards university fees.':sell?b.legacy.reason:tight?'I need money for everyday costs.':'I’d like to move on.',
        {kind:'offerShare',portion:half?'half':'all',person:peer.id,amount},peer.id);
    }else if(b.sponsorCost&&keen&&!cautious&&draw<12&&balance>175&&p.revenue>=1200){
      choice(4,'Ask to expand the business','I can put up '+money(b.sponsorCost)+' if the others agree.',{kind:'expand'});
    }
  }
}

export const businessGuide=`Only adults. For shared.projects with business use the project id. You can offerShare(project,person,portion,amount) to a listed partner, portion "half" or "all", price in pounds up to 3x the stake, 0 only for family gifts. If offer.reply, choose acceptShare(project,ticket), declineShare(project,ticket) or counter(project,ticket,amount) for a changed price. The buyer pays the seller only on agreement. Where sponsorCost appears you may expand(project) to pay that yourself after approval for 50% extra capacity. If motion.canVote use vote(project,ticket,yes) with a boolean. Keep £40 after spending. Optional {"kind":"enrol"} pays £75 for a university enterprise course once. Practise study on three separate days for business training.`;
