import { basket, list } from '../town/commitment-goods.js';
import { inquiries } from '../minds/inquiry-effects.js';
import { decide } from './disclosure.js';

export const setbacks='Any setbacks lately?';
const tried='What did you try?',result='Did things work out?';
const general=/^(?:any (?:recent )?(?:setbacks|obstacles|problems|challenges)(?: lately| recently)?|(?:have you (?:had|faced)|are you facing) any (?:setbacks|obstacles|challenges)(?: lately| recently)?|what(?:'s| is| has been) (?:holding you back|getting in your way)|what are you struggling with|anything (?:holding you back|getting in your way|you(?:'re| are) struggling with)|how do you (?:deal with|overcome) setbacks)$/i;
const follow=/^(?:what (?:did you try(?: next)?|did you do about it)|how did you (?:handle it|overcome (?:it|that)|keep going)|did you (?:try again|ask for help|give up|keep going|stick with it)|are you still trying|will you try again)$/i;
const outcome=/^(?:did (?:it|that|things) work(?: out)?|did you (?:succeed|manage it|sort it out|overcome it)|how did (?:things|that|it) (?:turn out|work out))$/i;
const effort=/^(?:how determined (?:are|were) you|how important (?:is|was) (?:it|that) to you|why (?:did you|do you) (?:keep going|persist|try again)|what (?:keeps|kept) you going)$/i;
const subjects={research:'research',investigation:'inquiry',enquiry:'inquiry',training:'training',lesson:'training',
  course:'training','job search':'work',business:'enterprise',venture:'enterprise','shared project':'joint',
  shift:'joint',goal:'ambition',ambition:'ambition',meeting:'social',shopping:'groceries',errand:'promise'};
export function setbackQuestion(text){
  const line=text.trim().replaceAll('’',"'").replace(/[?.! ]+$/,'').toLowerCase().replace(/^(?:so|and)[ ,]+/,'');
  if(general.test(line)||/^(?:what got in (?:the|your) way|what setbacks have you (?:had|faced)|have you had any trouble lately)$/.test(line))return {key:'intro'};
  if(effort.test(line))return {key:'effort',follow:true};
  if(follow.test(line))return {key:'attempt',follow:true};
  if(outcome.test(line))return {key:'result',follow:true};
  const subject=/^(?:did (?:your|the) (.+?) (?:work out|go ahead|succeed)|how did (?:your|the) (.+?) go|any setbacks (?:with|in) (?:your|the) (.+?))$/.exec(line)?.slice(1).find(Boolean);
  if(Object.hasOwn(subjects,subject))return {key:line.startsWith('any setbacks')?'intro':'result',domain:subjects[subject]};
}

// These are intentionally modest accounts of a step in a longer plan.
// Never use goal, history text, evidence, reasons or model prose in chat.
const problems={
  research:'My research hit a snag.',inquiry:'I couldn’t finish checking something.',
  training:'I missed a lesson on my course.',work:'A vacancy I was after closed.',
  enterprise:'I hit a snag starting a business.',joint:'I couldn’t do a shift on a shared project.',
  ambition:'I missed a session I’d planned.',social:'I had to put off meeting up.',
  groceries:'I had trouble getting the shopping sorted.',promise:'I had trouble with your errand.'
};
const progress={training:'I’ve set aside time to study. I still need to attend.',
  research:'I’ve made time to work on it again.',joint:'I’ve planned a shift. I still need to turn up.',
  ambition:'I’ve made time for another session.',inquiry:'I’m following up a lead.',
  social:'I’ve suggested another time. We haven’t met up yet.'};
const done={research:'I made some headway with my research.',inquiry:'I finished that check.',
  training:'I made it to a lesson in the end.',work:'I picked a course to help me find work.',
  enterprise:'I got a business started.',joint:'I did my shift on the shared project.',
  ambition:'I finished a session towards my goal.',social:'We managed to meet up.',
  groceries:'I got the shopping problem sorted.'};
const actions={retry:'I gave it another go.',adapt:'I tried a different approach.',help:'I tried asking for help.',
  rest:'I decided to rest first.',defer:'I put it off for a bit.',drop:'I decided to leave it there.'};
const alternatives={training:'I tried fitting the lesson in later in the day.',
  work:'I looked at retraining for a different job.',enterprise:'I tried a smaller business idea.',
  social:'I tried to arrange a different place to meet.',promise:'I picked another shop to try.',
  research:'I tried another way of studying it.'};

function promise(ctx,n,row){
  const id=row.data?.promise;
  if(!id)return;
  const r=ctx.commitments?.history?.(n)?.find(r=>r.id===id&&r.npc===n.id&&r.requester==='player');
  const goods=basket(r?.items);
  if(!goods)return;
  const what=list(goods);
  if(r.status==='done')return 'I handed you the shopping in person ('+what+').';
  if(['failed','expired','cancelled','declined'].includes(r.status))return 'That errand ended without a handover ('+what+').';
  if(r.items.every(i=>i.collected===i.qty))return 'I’ve got the shopping for you ('+what+'). I still need to hand it over.';
  return 'I haven’t got everything for you yet ('+what+').';
}
const silence='I’d rather keep that to myself.';
const pass=say=>({say,settled:true,interview:true,suggestions:['What have you noticed lately?']});
function line(ctx,n,r,row,key){
  if(row.keptPrivate||n.relationshipWithPlayer<0)return;
  const d=row.domain;
  if(d==='inquiry'&&inquiries(ctx,n.id).find(j=>j.obstacle===row.id)?.keptPrivate)return;
  if(d==='research'&&r.research?.find(s=>s.id===row.data?.subject)?.quiet)return;
  const shared=d==='promise'&&promise(ctx,n,row);
  if(d==='promise'&&!shared)return;
  const choice=row.action==='adapt'&&alternatives[d]||(Object.hasOwn(actions,row.action)?actions[row.action]:'');
  const status=shared||(row.state==='done'?done[d]:row.state==='expired'?'I ran out of time.':
    row.state==='dropped'?'That plan came to an end.':row.state==='started'?progress[d]||'I’m working on it.':
    'It’s still up in the air.');
  if(key==='result')return status;
  if(key==='attempt')return choice||status;
  if(key==='effort'){
    const priority=row.importance>=4?'It was high on my list. ':row.importance<=2?'It wasn’t my first priority. ':'';
    return priority+(choice||status);
  }
  return choice?problems[d]:problems[d]+' '+status;
}

const recent=(ctx,n)=>n?.age>=18&&!n.despawned&&!n.departed&&!n.life?.dead&&ctx.town?.agency?.of?.(n.id);
const valid=(row,t)=>Object.hasOwn(problems,row.domain)&&t>=row.updated&&t-row.updated<=2*86400;
// Hold an object identity only for the pending request. A new slot can
// legitimately contain the same resident and the same clock and event IDs.
const originals=new WeakMap();
export function setbackReply(ctx,n,q,text,channel){
  const r=recent(ctx,n),t=ctx.time.worldSeconds,last=r?.setbackChat?.[channel];
  const row=r?.setbacks?.find(x=>valid(x,t)&&(q.follow?
    last&&last.id===x.id&&last.since===x.since&&t>=last.t&&t-last.t<=3600:
    !q.domain||q.domain===x.domain));
  if(!row)return pass('Nothing I can tell you about just now.');
  const quote=line(ctx,n,r,row,q.key);
  const tag={npc:n.id,id:row.id,since:row.since,key:q.key,channel};
  if(!quote){
    const out={...pass(silence),setback:{...tag,withheld:true}};
    originals.set(out,row);
    return out;
  }
  const brief={choice:'share',reason:'explain my own progress',quote};
  const quiet={choice:'decline',reason:'privacy',quote:silence};
  const shy=n.traits?.some(x=>x==='anxious'||x==='shy')&&n.relationshipWithPlayer<20;
  return decide(ctx,n,'player',shy?[quiet,brief]:[brief,quiet],channel,text).then(a=>{
    const out=pass(a.quote);
    out.setback={...tag,decline:a===quiet};
    originals.set(out,row);
    if(a===brief)out.suggestions=[...(row.action&&q.key!=='attempt'?[tried]:[]),...(q.key!=='result'?[result]:[]),...out.suggestions];
    return out;
  });
}
export function setbackCurrent(ctx,out,delivered=false){
  const a=out?.setback;
  if(!a)return true;
  const n=ctx.npcs?.get?.(a.npc),r=recent(ctx,n),t=ctx.time.worldSeconds;
  const row=r?.setbacks?.find(x=>x.id===a.id&&x.since===a.since&&valid(x,t));
  if(!row||originals.has(out)&&originals.get(out)!==row)return false;
  const quote=line(ctx,n,r,row,a.key);
  if(a.withheld?out.say!==silence:!quote||out.say!==(a.decline?silence:quote))return false;
  if(delivered){
    if(a.decline)row.keptPrivate=true;
    r.setbackChat??={};
    r.setbackChat[a.channel]={id:a.id,since:a.since,t};
  }
  return true;
}
