import { DAY } from '../town/util.js';
import { workRoute } from '../town/persistence-work.js';
import { fit, freeWindows, put } from './ambitions-plan.js';
import { AMBITIONS } from './ambitions-data.js';
import { labelOf } from './ambitions-sess.js';

// Keep the same stage of the ambition. Dates, one-off events and steps
// needing a partner keep their own rules for permission and attendance.
const desk=M=>M.S.ctx.town?.agency?.persistence;
const key=A=>'personal/'+[A.id,A.started,A.step,A.cnt].join('/');
function eligible(A){
  const step=AMBITIONS[A.id]?.steps[A.step];
  return !A.habit&&step?.s&&!step.joint&&!step.wd&&step.s!=='dry'&&step;
}
export function missedAmbition(M,n,A,s,reason){
  const P=desk(M);
  if(!P||M.S.ff||!eligible(A)||n.age<18||M.by.get(n.id)!==A)return;
  const money=reason==='funds',calendar=reason==='schedule';
  P.setback(n,{id:key(A),domain:'ambition',goal:'Make time for a personal goal',
    reason:money?'I couldn’t cover the cost.':calendar?'My other commitments left me too little time.':
      'I missed a planned session.',code:reason,importance:A.will>.65?4:3,
    until:M.S.ctx.time.worldSeconds+4*DAY,data:{k:s.k,step:A.step}});
}
export function completedAmbition(M,n,A){
  if(!A.habit)desk(M)?.resolve(n,key(A),'I completed a session towards my goal.');
}
export function endedAmbition(M,n,A){
  if(!A.habit)desk(M)?.drop(n,key(A),'That personal goal has ended.');
}
export function registerAmbitions(M){
  const {S}=M,ctx=S.ctx;
  function opportunities(n,row){
    const A=M.by.get(n.id),step=A&&eligible(A),T=n.life?.today;
    if(!step||key(A)!==row.id||A.pending||A.cnt>=step.n||!n.plan||S.ff||n.life?.hospital||
      T?.sick||T?.patient||T?.holiday||T?.dayTrip||T?.caring||n.caringFor||
      A.sess?.day===S.day()&&!A.sess.done&&A.sess.placed)return [];
    const from=S.hour()+.35,wins=freeWindows(n.plan,from,24),out=[];
    for(const k of step.s.split('|')){
      const spec=M.spec(n,A,{k});
      if(!spec?.win||spec.cost&&M.balance(n)<spec.cost[1])continue;
      function add(sp,adapt){
        const home=sp.kind==='home',place=home?n.home:sp.place;
        if(!place||!home&&(ctx.town?.society?.isClosed?.(place)||
            ['park','promenade','pier','marina','square'].includes(place)&&ctx.world?.weather==='storm'))return;
        const s=fit(wins,sp.len,...sp.win,home?null:place,S.wd());
        if(s==null||ctx.town?.society?.reserved?.(n.id,s,s+sp.len)||
          ctx.time.worldSeconds+(s+sp.len-S.hour()+.3)*3600>=row.until)return;
        const action=adapt?'adapt':'retry';
        if(out.some(o=>o.action===action))return;
        out.push({action,key:k+'/'+place,k,place,s,sp,
          label:'Find another slot for '+labelOf(k)+(home?' at home':'')});
      }
      add(spec,k!==row.data.k);
      if(spec.alt)add({...spec,win:spec.alt,place:spec.altPlace||spec.place},k!==row.data.k);
      if(spec.altHome)add({...spec,kind:'home',act:'amb',text:spec.altHome,win:[19,22.5]},true);
    }
    return out;
  }
  workRoute(ctx,'ambition',{
    options:opportunities,
    attempt(n,row,action){
      const pick=opportunities(n,row).find(o=>o.action===action);
      if(!pick)return {state:'blocked',text:'That time is no longer free.'};
      const {s,sp,k,place}=pick,e=s+sp.len,A=M.by.get(n.id);
      put(S,n,s,e,sp,place,A.id);
      if(!n.plan.some(b=>b.amb===A.id&&b.place===place&&b.s<=s+.01&&b.e>=e-.01))
        return {state:'blocked',text:'I couldn’t rearrange the day.'};
      A.sess={k,s,e,place,len:sp.len,day:S.day(),here:0,placed:true,done:false};
      return {state:'started',text:'I made room for a full session in my own free time.'};
    }
  });
}
