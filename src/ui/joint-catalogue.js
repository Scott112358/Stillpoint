import { budget, equipment } from '../town/joint-assets.js';
import { fmtH } from '../town/util.js';

const describe={
  car:'Give a pedestrian a free lift or take a drive along the seafront.',
  van:'Carry bread, sandwiches or cakes on a local delivery round.',
  festival:'Throw a surprise party, stage a play, host a street party, swap stories or light a lantern parade. Summer fairs and Christmas markets follow the seasons.',
  radio:'Publicise another group’s funding appeal or its need for repairers.'
};
const cap=s=>s[0].toUpperCase()+s.slice(1);
const group=d=>({motor:'On the road',care:'Helping neighbours',event:'Gatherings and local news',radio:'Gatherings and local news'})[d.mode]||'Food, craft and trade';
export const when=e=>'Day '+e.day+'  ·  '+fmtH(e.start)+' to '+fmtH(e.end);
export const outcome=p=>p.event?(p.event.began?'Under way  ·  ':'Planned  ·  ')+p.event.label+'  ·  '+when(p.event):
  p.volunteer?(p.uses||0)+' '+(p.mode==='event'?'gatherings held':p.mode==='radio'?'broadcasts':p.mode==='care'?'volunteer shifts':'drives'):
  p.sales+' deliveries  ·  £'+(p.revenue/100).toFixed(2)+' in sales';

export function catalogue(board,rows,add,link){
  link('Back to shared projects','projects');
  add('h3','Project catalogue  ·  '+Object.keys(equipment).length);
  add('p','Each target covers the purchase and paid repairs. Residents decide what to start and who to work with.');
  const groups=['Helping neighbours','Gatherings and local news','On the road','Food, craft and trade'];
  for(const name of groups){
    add('h3',name);
    for(const [type,d] of Object.entries(equipment)){
      if(group(d)!==name)continue;
      const card=add('div','','ob-kit');
      const head=add('div','','ob-joint-pair',card);
      add('strong',cap(d.label),'',head);
      add('span','£'+budget({type,price:d.price}),'ob-path-values',head);
      add('p',describe[type]||cap(d.activity)+(d.buyer?' for '+board.U.placeName(d.buyer):'')+'.','',card);
      add('div',board.U.placeName(d.site)+'  ·  '+(d.volunteer?'Unpaid use':'Shared sales')+'  ·  '+d.tasks.length+' repairs','ob-sub',card);
      for(const r of rows)if(r.type===type&&r.stage!=='closed')link(r.title,'projects/'+r.id,null,card);
    }
  }
}

export function activities(board,p,add,follow){
  const e=p.event;
  if(!p.mode||!p.acquired)return;
  const card=add('div','','ob-path-now');
  add('div',p.volunteer?'Community use':'Trading activity','ob-path-title',card);
  add('p',outcome(p),'',card);
  if(e){
    follow(e.host,'Organiser  ·  '+board.U.name(e.host),card);
    if(e.person)follow(e.person,'Guest of honour  ·  '+board.U.name(e.person),card);
    add('div',e.guests.length?e.arrived.length+' attended so far  ·  '+e.guests.length+' planned':'Guests decide before setting off.','ob-sub',card);
  }
  if(p.slot?.until>board.U.now()&&p.slot.label){
    follow(p.slot.id,board.U.name(p.slot.id)+'  ·  '+p.slot.label,card);
  }
  if(p.type==='litterpick'){
    for(const [site,count] of Object.entries(board.care.litter||{})){
      const row=add('div','','ob-joint-pair',card);
      add('span',board.U.placeName(site),'ob-sub',row);
      add('strong',count?count+' left':'Clear','',row);
    }
  }else if(p.mode==='care'){
    const count=board.care.requests?.filter(r=>r.type===p.type).length||0;
    add('div',count?count+' outstanding invitations':'No outstanding invitations','ob-sub',card);
  }
  if(p.lastRun)add('div',p.lastRun.text,'ob-sub',card);
  for(const event of (p.events||[]).slice(0,3)){
    if(event.text===p.lastRun?.text)continue;
    const entry=add('div','','ob-line',card);
    add('time','Day '+event.day+(event.success===false?'  ·  Called off':''),'',entry);
    add('p',event.text,'',entry);
    if(event.arrived?.length)add('div',event.arrived.map(id=>board.U.name(id)).join(', '),'ob-sub',entry);
  }
}
