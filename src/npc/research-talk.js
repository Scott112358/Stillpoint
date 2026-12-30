import { direction, researchAimStatus, researchLabel } from '../town/research-goals.js';
import { researchTitle } from '../town/research-evidence.js';
import { decide } from './disclosure.js';

export const passion='What are you researching?';
const methods='How do you study it?',plans='What are your research plans?',people='Have you met other enthusiasts?';
const questions={
  interest:/^(?:what (?:are you researching|are you studying|are you passionate about|are you interested in|are your interests|fascinates you)|tell me about your (?:interests|research|passion)|any (?:particular )?interests)[?.! ]*$/i,
  methods:/^(?:how (?:do you study it|have you studied it|far have you got with your research|is your research going)|have you published anything)[?.! ]*$/i,
  plans:/^(?:what are your research plans|where is your research going|what do you want to do with your research)[?.! ]*$/i,
  people:/^(?:have you met other enthusiasts|do you research alone|have you joined a society)[?.! ]*$/i
};
export const researchQuestion=text=>Object.keys(questions).find(k=>questions[k].test(text));
const evidence=s=>s.notes?.some(a=>!a.private&&!a.corrected&&!a.doubted&&
  ['seen','read','published'].includes(a.mode));

function interests(ctx,n){
  if(!n||!(n.age>=18)||n.life?.dead||n.departed||n.despawned||n.relationshipWithPlayer<0)return [];
  return (ctx.town?.agency?.of?.(n.id)?.research||[]).filter(s=>
    researchLabel(s.topic)&&s.phase!=='dormant'&&evidence(s)).sort((a,b)=>b.interest-a.interest||b.last-a.last);
}
function words(ctx,n,s,q){
  if(q==='plans'){
    const status=researchAimStatus(n,s);
    if(status==='achieved')return 'I reached the career goal I had in mind. I’m still learning about '+researchLabel(s.topic)+'.';
    if(status==='retired'||status==='closed')return 'I’m pursuing my interest in '+researchLabel(s.topic)+' for its own sake now.';
    const aim=status==='active'&&direction(s.topic,s.ambition.goal);
    if(aim)return aim;
    if(s.publication&&!s.publication.private)return 'I’ve published something about it. I’m still learning.';
    if(s.submission&&!s.submission.private&&!s.submission.failed&&!s.publication&&
      ctx.library?.pending?.().some(b=>b.id===s.submission.book))
      return 'I’ve submitted my work. I’m waiting to hear back.';
    return 'I’d like to keep looking into it.';
  }
  if(q==='people'){
    const group=s.society&&ctx.town.agency.groups?.list?.().find(g=>g.id===s.society&&g.members.includes(n.id));
    if(group)return 'I’m part of a local society. We share an interest in '+researchLabel(s.topic)+'.';
    return s.contacts?.length?'I’ve compared notes with another enthusiast.':'I’ve been working on this on my own.';
  }
  if(q==='methods'){
    if(s.publication&&!s.publication.private){
      const book=ctx.library?.get?.(s.publication.book);
      const listed=book?.authorId===n.id&&book.published&&book.published.day<=ctx.time.day;
      return 'I wrote up my findings.'+(listed?' My work is in the library catalogue.':'');
    }
    // Count only notes this adult can share. Avoid stating a lifetime total
    // that would reveal earlier private work or a third party’s activities.
    const seen=s.notes.filter(a=>!a.private&&!a.corrected&&!a.doubted&&a.mode==='seen');
    const study=s.study&&!s.study.private;
    if(new Set(seen.map(a=>a.day)).size>=2)return 'I’ve gone back on different days to compare what I saw.'+
      (study?' I’ve read up on it at the library too.':'');
    return study?'I’ve been reading up on it at the library.':'I’ve made a start with my own observations.';
  }
  const title=researchTitle(ctx,s);
  return title?'I’m working on “'+title+'”.':'I’m interested in '+researchLabel(s.topic)+'.';
}

export function researchContext(ctx,n,text){
  if(!/\b(research|study|studying|passion|interests|enthusiast|fascinates?)\b/i.test(text))return '';
  const s=interests(ctx,n)[0];
  if(!s||s.quiet||!(n.relationshipWithPlayer>=15))return '';
  return 'Your own interest: '+researchLabel(s.topic)+'. Keep names, places, research notes and other people private.';
}

export function researchReply(ctx,n,key,text,channel){
  const quiet='I’d rather keep that to myself.';
  const pass=say=>({say,interview:true,settled:true,suggestions:['What have you noticed lately?']});
  const s=interests(ctx,n)[0];
  if(!s)return pass('Nothing I can tell you about just now.');
  if(s.quiet)return pass(quiet);
  const brief={choice:'share',reason:'personal interest',quote:words(ctx,n,s,key)};
  const decline={choice:'decline',reason:'privacy',quote:quiet};
  const shy=n.traits?.some(t=>t==='anxious'||t==='shy')&&n.relationshipWithPlayer<20;
  const options=shy?[decline,brief]:[brief,decline];
  return decide(ctx,n,'player',options,channel,text).then(answer=>{
    if(interests(ctx,n)[0]!==s||s.quiet||brief.quote!==words(ctx,n,s,key))return pass(quiet);
    const out=pass(answer.quote);
    out.researchReply={npc:n.id,id:s.id,key,decline:answer===decline,quote:out.say};
    if(answer===brief)out.suggestions=[methods,plans,people].filter(q=>q!==text);
    return out;
  });
}
export function studyCurrent(ctx,out,spoken=false){
  const row=out?.researchReply;
  if(!row)return true;
  const n=ctx.npcs?.get?.(row.npc),s=interests(ctx,n)[0];
  if(!s||s.id!==row.id||out.say!==row.quote||s.quiet)return false;
  if(row.decline){
    if(spoken)s.quiet=true;
    return true;
  }
  return out.say===words(ctx,n,s,row.key);
}
