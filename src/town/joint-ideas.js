import { businessIdeas } from './joint-choices.js';
import { interested, linked, skilled, spec, turn, wage } from './joint-assets.js';
import { hash, money } from './util.js';

// Offline residents weigh the same opportunities as the model. An invitation
// improves the odds of considering a project. It never constitutes consent.
export function jointIdeas(B,n,r,context,propose){
  const {facts:f,evidence,seed}=context, shared=f.shared;
  if(!shared || f.health<50 || n.needs?.stress>.85)return;
  const aim=r.project?.aim||f.ambition;
  const notesFor=p=>evidence.filter(m=>spec(p).topics.test(m.text)||(p.title&&m.text.includes(p.title)));
  const U=B.U;
  businessIdeas(B,n,r,f,propose,notesFor);
  for(const row of shared.projects){
    const p=B.find(row.project),d=spec(p),draw=turn(p,n,f.day);
    const helpful=d.volunteer&&U.has(n,['kind','generous','sociable','helpful']);
    const cares=interested(n,p,aim)||helpful||row.heard,friend=row.affinity>=18;
    const colleague=p.shares.some(s=>s.id!==n.id && U.aff(n.id,s.id)>=25);
    if(row.mine&&p.stage==='raising'&&n.id!==p.lead&&
      (row.affinity< -12||f.available.balance<45) && draw<60){
      propose(7,'Reconsider my stake in '+p.title,'I’m uneasy about leaving my money tied up.',
        'The project may need to find a new partner.','Revisit my budget.',[{kind:'withdraw',project:p.id}]);
      continue;
    }
    if(row.stake>0 && row.affinity>=0){
      const existing=row.mine;
      const trust=friend||colleague||row.invited;
      const willing=existing ? draw<80 : (cares||trust)&&draw<(row.invited?70:cares&&trust?55:20);
      if(willing && (existing||f.available.balance>150)){
        const amount=Math.min(row.stake,existing?90:U.has(n,'frugal')?12:20+draw%4*10);
        propose(existing?4.5:row.invited?5:2.4,'Put '+money(amount)+' towards '+p.title,
          existing?'I want us to reach the target.':row.heard?'I heard their appeal on the radio.':cares?'I’d like to share a '+d.label+'.':'I trust someone involved.',
          'We still need a crew as well as enough money.','Check who else is willing to take a share.',
          [{kind:'back',project:p.id,amount}],p.lead===n.id?null:p.lead,notesFor(p));
      }
    }
    if(!row.task || (row.task==='restore'&&!row.mine&&!skilled(n,p)&&!cares&&
      !(n.jobKey==='jobless'&&draw<25)))continue;
    // The board only exposes current invitations the host would accept.
    const care=row.task==='operate'&&d.mode==='care'&&row.choices?.filter(c=>c.person);
    const pull=c=>B.ctx.town?.support?.bias(n,c.person,'care')||0;
    const neighbour=care?.length&&care.slice().sort((a,b)=>pull(b)-pull(a))[0];
    const interest=neighbour?pull(neighbour):0;
    const legacy=row.business?.legacy;
    if(row.task==='operate'&&draw>35+3*(row.business?.attachment||0)+interest+(legacy?.wish==='keep'?20:0))continue;
    if(!row.mine&&draw>(row.task==='operate'&&cares?45:30)+interest)continue;
    if(!row.mine&&row.task==='operate'&&!cares&&draw>5+interest)continue;
    const repair=row.task==='restore';
    const step={kind:row.task,project:p.id};
    const options=row.choices;
    let choice;
    if(options?.length){
      // Favour close contacts, unmet demand and the current season. Keep
      // room for an occasional unfamiliar activity or a new friendship.
      const home=options.find(c=>c.person&&U.aff(n.id,c.person)>20);
      choice=interest>0&&draw<interest*3?neighbour:draw<18?home||options[0]:options[hash(seed+p.id+'use')%options.length];
      step.choice=choice.id;
    }
    const reason={event:'I’d like to bring people together.',care:'I could spare some time for a neighbour.',
      radio:'Someone else might hear this appeal and help.',motor:'The car is running again. It would be good to use it.'};
    const personal=legacy?.wish===(repair?'restore':'keep');
    propose(personal?(repair?8:5):repair?(skilled(n,p)?6:4):d.volunteer?4.2:3.1,(choice?.label||row.next)+' · '+p.title,
      personal?legacy.reason:repair?'They need help and the job pays '+money(wage)+'.':d.volunteer?reason[d.mode]:'I’d like to earn something for the partners.',
      'I need half an hour on site and the shift may go to someone else.',
      'Check what still needs doing before I set off.',[step],choice?.person,notesFor(p));
  }
  if(shared.limit<10)return;
  const lot=shared.lots.map(o=>B.lots.find(l=>l.id===o.lot)).find(l=>interested(n,l,aim)||
    spec(l).volunteer&&U.has(n,['kind','generous','sociable','helpful'])||skilled(n,l)&&hash(seed+'work')%4===0);
  if(!lot)return;
  const draw=hash(seed+lot.id);
  const personal=linked(n,lot);
  if(draw%100>=(personal?22:spec(lot).volunteer?7:3))return;
  const peer=f.contacts.filter(c=>c.affinity>5&&f.available.contacts.includes(c.id)&&U.npc(c.id)?.age>=18)
    .sort((a,b)=>b.affinity-a.affinity)[0];
  const d=spec(lot),title=(U.first(n.id)+'’s '+d.label+' '+['partnership','collective','appeal'][draw%3]).slice(0,64);
  propose(personal?3.9:d.volunteer?2.65:1.8,'Find partners for a '+d.label,
    lot.former===n.id?'My family used to own it.':d.volunteer?'Together we could '+d.activity+'.':'I could share the cost of a '+d.label+' with neighbours.',
    'Other people will have to want this too.','Ask about people who can do the restoration.',
    [{kind:'launch',title,lot:lot.id,person:peer?.id,amount:Math.min(shared.lots.find(l=>l.lot===lot.id).max,75)}],peer?.id,notesFor(lot));
}
