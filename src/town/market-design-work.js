import { hash } from './util.js';
import { available } from '../econ/trades.js';
import { isFree } from '../lives/ambitions-plan.js';

const inks=['#832e46','#15564a','#304779','#5c3671','#863718'];
const motifs=['Clover','Sunrise','Swallow','Sail','Apple'];
const fee=9;
const duration=30;

function busy(M,id){
  return M.list().some(r=>r.design?.id===id);
}
function qualified(M,n){
  return n.life?.hobbies?.includes('painting')||M.ctx.econ.ventures?.artist?.(n.id);
}
function availableNow(M,n){
  const {U,ctx}=M,h=U.hour(),block=U.blockAt(n,h);
  return available({ctx},n)&&!n.override&&!n.onBus&&!n.driving&&(!n.hidden||ctx.town.possessions?.atHome(n))&&
    !n.chatWith&&!n.talkingToPlayer&&!n.onPhone&&!n.life?.acts?.some(b=>b.s<=h&&b.e>h&&!b.leisure)&&
    !n.life?.today?.holiday&&!n.life?.shift&&!n.life?.holiday?.away&&!n._promise&&
    !ctx.life?.roadTrips?.busy?.(n)&&!U.busy(n,h,h+.01)&&!ctx.town?.society?.reserved?.(n.id,h,h+.01)&&
    !ctx.justice?.isHeld?.(n.id)&&h>=7&&h<22&&(!block||isFree(block)&&!block.fixed&&!block.meeting);
}

export function designers(M,r){
  const {U,ctx}=M;
  if(r.design||r.brand||r.due-U.now()<3600)return [];
  return U.list().filter(n=>n.id!==r.owner&&M.adult(n)&&qualified(M,n)&&!busy(M,n.id)&&
    U.aff(n.id,r.owner)>-15&&available({ctx},n)&&ctx.econ.account(n.id)?.kind)
    .sort((a,b)=>U.aff(b.id,r.owner)-U.aff(a.id,r.owner))
    .slice(0,2).map(n=>({channel:'design',id:n.id,person:M.identity(n),cost:fee,
      label:'Ask '+n.name+' for a label',detail:'£9 on delivery · 30 minutes of drawing in their free time.'}));
}

export function request(M,r,q){
  const n=M.U.npc(q.id);
  r.design={id:q.id,person:q.person,name:n.name,client:r.person,start:M.U.now(),done:0};
  const msg='Asked '+n.name+' to design a label for '+r.name+'.';
  M.log(r,msg);
  M.U.remember(n.id,msg.replace('Asked '+n.name,'I was asked'));
  return {ok:true,msg};
}

export function draw(V,r,minute){
  const {M}=V,{U,ctx}=M,j=r.design,n=U.npc(j.id),E=ctx.econ;
  const stop=reason=>{
    delete r.design;
    M.log(r,'Label request ended · '+reason+'. No charge.');
  };
  if(!V.current(r)||j.client!==r.person||!M.adult(n)||M.identity(n)!==j.person||
    !qualified(M,n)||!E.account(n.id)?.kind||U.now()-j.start>3*86400)return stop('no longer available');
  if(U.now()<=j.start||!availableNow(M,n)){delete j.last;return;}
  if(!j.accepted){
    if(U.aff(n.id,r.owner)<=-15||hash([r.serial,n.id,j.start])%10===0)return stop(n.name+' declined');
    j.accepted=U.now();
    M.log(r,n.name+' accepted the £9 commission for '+r.name+'.');
    U.remember(n.id,'I agreed to draw a label for '+r.name+' for £9.');
    return;
  }
  // Count only uninterrupted pairs of observed minutes, never travel, skipped or paused time.
  if(!n.settled||!ctx.town.possessions?.atHome(n)||E.account(r.owner).balance<fee||
    !E.ventures?.designHour?.(n.id,j.start,r.serial)){delete j.last;return;}
  if(j.last===minute)return;
  const working=j.last===minute-1;
  j.last=minute;
  if(!working||++j.done<duration)return;
  if(E.pay(r.owner,n.id,fee,'Covered Market · label design')!==fee)return stop('payment unavailable');
  const seed=hash([n.id,r.business,r.name,j.start]);
  const motif=motifs[seed%motifs.length];
  r.brand={artist:n.name,person:j.person,ink:inks[(seed>>>8)%inks.length],paper:'#fff1c9',
    motif,name:motif+' · '+r.name};
  V.expense(r,fee);
  delete r.design;
  const text=n.name+' drew the '+motif+' label for '+r.name+' and earned £9.';
  M.log(r,text);
  U.remember(n.id,'I drew the '+motif+' label for '+r.name+' and earned £9.');
  U.bond(n.id,r.owner,2);
}

export function progress(r){
  const j=r.design;
  if(j)return {text:j.name+(j.accepted?' accepted · '+j.done+'/30 minutes drawn · £9 on delivery':' · awaiting a reply')};
}
