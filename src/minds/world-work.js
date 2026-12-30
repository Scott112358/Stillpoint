const financial=n=>n.needs?.money<.35||n.traits?.includes('frugal');
const tired=n=>n.needs?.energy<.3||n.needs?.stress>.7;
const moves={
  stock_up:'A larger order was planned.',cut_back:'The next order was cut back.',
  price_up:'A price was raised.',price_down:'A price was cut.',offer:'A special offer started.',
  advertise:'An advert went out.',new_line:'A new product was added.',player:'The order plan was increased.'
};

// Private notices belong only to the named party. No inference about
// colleagues' pay, who missed work or the reason a business changed tack.
function notices(M,O){
  const notice=(name,make)=>O.on(name,e=>{
    const n=M.npc(e.npc);
    if(!e.npc||!n||n.role==='story')return;
    const card=make(n,e);
    if(!card)return;
    O.record(n,{event:M.newSid(),kind:'work',topic:'work',private:true,confidence:.99,
      place:e.placeId||e.payer,...card},{key:name,limit:2,interval:900});
  });
  notice('lives:hired',(n,e)=>({
    version:e.volunteer?'volunteer':'hired',valence:.55,
    text:e.volunteer?'A volunteer role was agreed.':'A new job was agreed.',
    reaction:e.volunteer?'I hope they’ll find me useful.':financial(n)?'I’m relieved about the income.':'I hope I fit in.',
    summary:e.volunteer?'I’ve taken on some volunteering.':'I’ve got a new job.'
  }));
  notice('lives:cover',n=>({
    version:'cover',text:'An extra shift was put on the rota.',valence:tired(n)?-.2:.1,
    reaction:tired(n)?'I could have done with the rest.':'I’m glad I can help out.',summary:'I’ve been asked to cover at work.'
  }));
  notice('lives:promoted',n=>({
    version:'promoted',valence:.65,text:'A promotion was confirmed.',
    reaction:n.traits?.includes('anxious')?'I hope I’m up to the job.':'Feels good to be recognised.',summary:'I’ve had a promotion.'
  }));
  notice('lives:shiftEnd',(n,e)=>e.hours>=8&&({
    version:'longShift',valence:tired(n)?-.32:-.08,text:'A long shift came to an end.',everyday:true,
    reaction:tired(n)?'I just want my feet up.':'I could use a change of scene.',summary:'It’s been a long day at work.'
  }));
  notice('econ:wagesShort',(n,e)=>e.due>e.paid&&({
    version:'shortPay',valence:-.62,text:'The wage payment fell short.',
    reaction:financial(n)?'I’ll have to juggle the bills.':'I want to know when the rest is due.',summary:'I’m worried about work.'
  }));
  notice('econ:backpay',(n,e)=>e.amount>0&&({
    version:'backpay',valence:.38,text:'A back payment arrived.',
    reaction:e.remaining>0?'I’m still owed some money.':'That’s a weight off my mind.',summary:'Things at work have improved a bit.'
  }));
  notice('econ:struggling',(n,e)=>e.how==='owner'&&e.amount>0&&({
    topic:'trade',version:'support',text:'Personal savings went into the business.',valence:-.4,
    reaction:financial(n)?'I can’t keep dipping into my savings.':'I hope that buys us some time.'
  }));
  notice('econ:decision',(n,e)=>Object.hasOwn(moves,e.action)&&({
    topic:'trade',version:e.action,text:moves[e.action],everyday:true,valence:.12,
    reaction:financial(n)?'I’ll keep a close eye on what it costs.':'I’ll see how the customers respond.'
  }));
}

function counter(M,O){
  const ctx=M.ctx;
  for(const name of ['shortage','restock','tillOver'])O.on('econ:'+name,e=>{
    const place=e.placeId,till=name==='tillOver',empty=name==='shortage',short=!!e.short?.length;
    if(!place||till&&!(e.amount>0)||name==='restock'&&!short&&!Object.values(e.items||{}).some(x=>x>0))return;
    const staff=ctx.staffing?.present?.(place)||[];
    if(!staff.length)return;
    const event=M.newSid(),where=M.sys?.placeName?.(place)||'the shop';
    for(const n of staff){
      if(n.at!==place||!n.inside||n.hidden||n.life?.collapsed||n.life?.hospital||till&&!e.staff?.includes(n.id))continue;
      const pressure=tired(n);
      O.record(n,{event,place,topic:'trade',kind:'work',version:short?'shortDelivery':name,
        text:till?'There was extra money in the till.':empty?'A line sold out at '+where+'.':
          short?'An order came up short at '+where+'.':'Stock was replenished at '+where+'.',
        private:till||short,confidence:.96,everyday:!till&&!short,
        reaction:till?'I’d check the receipts before jumping to conclusions.':
          empty||short?(pressure?'I’m dreading the complaints.':'I’ll have to suggest alternatives.'):
          pressure?'More shelves to fill.':'That should make the next rush easier.',
        valence:till||short||empty?-.24:.16},{key:'counter/'+name,limit:2,interval:7200});
    }
  });
  O.on('econ:sale',e=>{
    if(e.cat!=='stall'||e.placeId!=='market'||e.stall!==e.seller||!(e.price>0))return;
    const n=M.npc(e.seller);
    if(!n||n.at!=='market'||n.hidden||n.life?.collapsed||n.life?.hospital)return;
    O.record(n,{event:M.newSid(),place:'market',topic:'trade',kind:'work',version:'stall',
      text:'A stall made a sale at the market.',confidence:.99,everyday:true,valence:.33,
      reaction:financial(n)?'Every sale helps.':'I like running my own stall.'},{key:'stall',limit:1});
  });
}

export function wireWork(M,O){
  notices(M,O);
  counter(M,O);
}
