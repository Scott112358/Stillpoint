import { eligible } from './priorities.js';
import { ALL_CHANGES, platformFor, scoreVote, sloganFor } from './election-vote.js';
import { clamp, hash } from './util.js';

// A board decision can affect a voter's interests without being a promise
// the mayor can make alone. Rank only pledges open to candidates.
function manifesto(p) {
  const ranked = p.ranked.filter(([pid]) => ALL_CHANGES.includes(pid));
  const [lead, score] = ranked[0] || [null, 0];
  return { ...p, ranked, lead, score };
}

// Ask a small, varied shortlist about standing. Leave room for the ordinary
// ambitions system, the incumbent and the player's own nomination.
export function inviteCandidates(E,c){
  const {T,U}=E,C=T.council;if(!C)return;
  const ranks=U.list().filter(n=>eligible(n)&&!U.sick(n)&&n.id!==E.mayorRec?.npcId)
    .map(n=>({n,p:manifesto(C.priorities.profile(n))})).filter(x=>x.p.score>=.38)
    .sort((a,b)=>b.p.score-a.p.score);
  const voices=new Set();
  c.declined=[];
  for(const {n,p} of ranks){
    if(voices.size>=3)break;
    if(voices.has(p.lead))continue;
    voices.add(p.lead);
    const options={pass:'Do not stand for election'};
    for(const [pid,value] of p.ranked)if(value>.25)options[pid]=T.policy.label(pid);
    const chance=clamp(.1+p.score*.45+U.social(n)*.18+(U.has(n,['blunt','proud','stubborn']) ? 0.15:0)-(U.has(n,'shy') ? 0.3:0),.05,.94);
    const fallback=hash(n.id+'|'+c.id+'|'+n.rngSeed)%1000<chance*1000?p.lead:'pass';
    C.choose(n,'stand','Would you stand for election? Most votes wins the mayoralty and puts your platform into effect. The next two with votes join the mayor on the council to oversee the economy. You may also stay out. Decide based on your personal history, interests and ambitions.',
      options,fallback,{currentPolicies:C.active().map(x=>x.label)},(pick,src)=>{
        if(E.cur!==c||c.phase!=='nominations'||c.candidates.some(k=>k.npcId===n.id))return;
        if(pick==='pass'){c.declined.push(n.id);return;}
        if(c.candidates.length>=3||U.sick(n))return;
        const others=platformFor(U,n,E.R).filter(x=>x.split(':')[0]!==pick.split(':')[0]);
        E.declareCandidate(n.id,{platform:[pick,...others.slice(0,1)],via:'experience',reason:p.why(pick),src});
      });
  }
}

export function personalPledge(T,n){
  if(!eligible(n)||!T.council)return;
  const p=manifesto(T.council.priorities.profile(n));
  if(p.score<.38)return;
  return {lead:p.lead,why:p.why(p.lead),slogan:sloganFor([p.lead]),label:T.policy.label(p.lead)};
}

// The preference is not a vote. Count it only on arrival at the Town Hall.
// Ask in advance so the ballot cannot be changed by a late model reply.
export function preferences(E,c){
  const {T,U}=E;if(!T.council||!U.ctx.life?.jev?.available||c.candidates.length<2)return;
  c.preferences={};
  const options=Object.fromEntries(c.candidates.map((k,i)=>['c'+i,(k.npcId==='player'?'the newcomer':k.name)+' · '+E.platformWords(k)+(k.incumbent?' (mayor)':'')]));
  for(const id of c.invited){
    const n=U.npc(id);
    if(!eligible(n)||c.candidates.some(k=>k.npcId===id))continue;
    const fallback=scoreVote(U,E,id,c.candidates,()=>.5);
    T.council.choose(n,'ballot','Choose one candidate. Most votes wins the mayoralty. The next two with votes become councillors overseeing the economy. Consider your needs, the mayor’s record and what you know of the candidates.',
      options,'c'+fallback,{mayorRecord:E.judge(id),heardHustings:!!c.hustings?.heard?.[id]?.length,
        candidates:c.candidates.map(k=>({name:k.npcId==='player'?'the newcomer':k.name,councilRecord:T.council.recordScore?.(id,k.npcId) || 0,reason:k.reason,friendship:U.aff(id,k.npcId),campaign:k.support,
          speech:c.hustings?.heard?.[id]?.includes(k.npcId)?k.husk:null,playerEndorsed:E.endorsed===k.npcId}))},
      (choice,src)=>{
        if(src!=='jev'||E.cur!==c||c.phase!=='polling'||c.voted.includes(id))return;
        const selected=c.candidates[Number(choice.slice(1))];
        if(selected)c.preferences[id]=selected.npcId;
      });
  }
}

export function politicalFact(T,n){
  if(!T.council||!eligible(n))return '';
  const p=T.council.priorities.profile(n),r=T.council.state.review;
  const me=T.election.cur?.candidates.find(k=>k.npcId===n.id);
  const active=['nominations','campaign','polling'].includes(T.election.cur?.phase);
  return [active&&me?'I am standing for election to the council. '+(me.reason||me.slogan):'',
    r?.signers.includes(n.id)?'I signed against '+T.policy.label(r.pid)+'.':'',
    p.score>=.35?'I care about '+T.policy.label(p.lead)+'. '+p.why(p.lead):'',
    p.effects.length?'This term, '+p.effects.map(e=>e.text).join(', ')+'.':''].filter(Boolean).join(' ');
}
