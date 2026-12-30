import { done, fail } from './joint-work.js';
import { cashFloor } from './joint-deals.js';
import { hash, money } from './util.js';

// A short part-time course can compete with keeping a stake. The learner
// pays from their actual wallet, regardless of where the money came from.
export const tuition=75;
export const studies=(B,n)=>B.courses.find(c=>c.id===n.id);
export const eligible=(B,n)=>n.age>=18&&!studies(B,n)&&B.U.balance(n.id)>=tuition+cashFloor;
export function wantsCourse(n,aim){
  return /university|degree|higher education/i.test([n.persona?.want,aim].join(' '))||
    (n.jobKey==='student'&&hash([n.id,'enterprise'])%100<35);
}
export function enrol(B,n,source){
  if(B.U.pay(n.id,'council',tuition,'university tuition')!==tuition)return fail('I couldn’t pay the tuition fee.');
  B.courses.push({id:n.id,day:B.U.day(),lessons:0,source});
  const text=n.name+' paid '+money(tuition)+' to enrol on a part-time university enterprise course.';
  B.U.remember(n.id,text,{kind:'career',priority:'high'});
  return done(text);
}
export function studyCredit(B,n){
  const c=studies(B,n);
  if(!c||c.finished||c.last===B.U.day())return;
  c.lessons++;c.last=B.U.day();
  if(c.lessons<3)return;
  c.finished=c.last;
  B.ctx.econ.ventures?.university?.(n);
  const text=n.name+' completed the university enterprise course.';
  B.U.remember(n.id,text,{kind:'career',priority:'high',valence:.6});
  B.record(n.id,text,{kind:'course'});
}
