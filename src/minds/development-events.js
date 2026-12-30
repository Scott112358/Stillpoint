import { uses } from '../town/land-use.js';

const deeds={
  purchase:'I bought the home I was living in.',title:'I took ownership of a newly finished home.',
  tenantSale:'I sold a home to the tenant.',sale:'I sold a property to the bank.',
  refusal:'I turned down an offer for a property.',release:'I borrowed against a home.',
  repossession:'The bank took back a property.',late:'I fell behind on mortgage payments.',
  paid:'I paid off a mortgage.',rentLate:'Our household fell behind on rent.',
  rentClear:'Our household caught up on rent.',owed:'Some rent due to me was still outstanding.',
  received:'The outstanding rent reached me.'
};
const moves={
  stay:'I moved in with someone for a short stay.',host:'My household took someone in.',
  return:'I moved on after a temporary stay.',temporary:'I moved into temporary accommodation.',
  homeless:'I lost my place to live.',rehouse:'I found a permanent home.',
  retirement:'I moved into retirement housing.',social:'I accepted a social tenancy.',
  commission:'I moved into a newly built home.',share:'I moved into shared accommodation.'
};
const decisions={
  support:'I backed a housing proposal.',object:'I objected to a housing proposal.',
  proposal:'I put down a deposit on a development.',stake:'I invested in a local development.',
  purchased:'Our group bought the land for a business.',refunded:'My stake in a development was returned.',
  returned:'I returned the recovered woodland to the council as a nature reserve.',
  rest:'I put the wood into recovery before handing it back.'
};
function decision(use,result){
  if(Object.hasOwn(decisions,result))return decisions[result];
  const subject=Object.hasOwn(uses,use)?uses[use].toLowerCase():'business';
  const verdict={approved:'was approved',declined:'was turned down',lapsed:'lapsed before work began',
    expired:'expired without enough voters'}[result];
  if(verdict)return 'The '+subject+' proposal '+verdict+'.';
}
const care=n=>n.traits?.some(t=>['kind','gentle','nature-loving'].includes(t));
const wary=n=>n.traits?.some(t=>['anxious','careful','cautious'].includes(t));

function housing(M,O){
  function personal(id,version,text,topic='housing'){
    const n=M.npc(id);
    if(!n||!text||n.age<18)return;
    const hardship=['late','repossession','rentLate','owed','homeless','temporary'].includes(version);
    const setback=hardship||['declined','lapsed','expired','refunded'].includes(version);
    const planning=topic==='planning';
    O.record(n,{event:M.newSid(),version,topic,kind:'development',text,private:true,
      summary:planning?'I’ve been involved in local plans.':'There’s been a change in my circumstances.',
      reaction:hardship?'I need a little breathing space.':setback?'I’ll need to rethink my plans.':
        planning?care(n)?'I hope everyone’s had a fair say.':'I wonder what will happen next.':
        wary(n)?'It’ll take a bit of getting used to.':'Time to make a fresh start.',
      valence:hardship?-.63:setback?-.26:.24,...(hardship?{intent:'reserve'}:{})},
      {key:topic+'/'+version,limit:1});
  }
  O.on('housing:deed',({actor,kind})=>{
    if(Object.hasOwn(deeds,kind))personal(actor,kind,deeds[kind]);
  });
  O.on('housing:rent',({owner,adults,overdue})=>{
    const landlord=overdue?'owed':'received',tenant=overdue?'rentLate':'rentClear';
    personal(owner,landlord,deeds[landlord]);
    for(const id of adults)personal(id,tenant,deeds[tenant]);
  });
  O.on('generations:home',e=>{
    if(!e.move||e.sim)return;
    const {kind,movers,hosts}=e.move;
    for(const id of movers)personal(id,kind,Object.hasOwn(moves,kind)?moves[kind]:'I moved home.');
    for(const id of hosts)personal(id,'host',moves.host);
  });
  O.on('land:decision',({people,use,result})=>{
    for(const id of people)personal(id,result,decision(use,result),'planning');
  });
}

export function wireDevelopment(M,O){
  housing(M,O);
  O.on('land:cleared',({site,point})=>{
    const event=M.newSid();
    O.near(point,{sight:12,detail:9},(n,sense)=>sense==='seen'&&{
      event,place:site,kind:'development',topic:'woodland',version:'cleared',text:'A stand of trees had been cleared.',
      reaction:care(n)?'I worry about the wildlife there.':'I wonder what’s going in there.',valence:care(n)?-.6:-.2});
  });
  O.on('land:build',({actor,point,open,kind})=>{
    const event=M.newSid(),noise=M.newSid();
    const site=kind==='home'?'a home':kind==='business'?'business premises':'a site';
    const card=n=>({event,kind:'development',topic:'building',version:open?'finished':'building',
      text:open?'Work on '+site+' was finished.':'Building work was under way on '+site+'.',
      everyday:!open,valence:open?.4:wary(n)?-.13:.17,
      reaction:n.id===actor?'I helped build that.':open?'It’s good to see it finished.':
        wary(n)?'I hope they finish before dark.':'I wonder how it’ll look.'});
    const worker=M.npc(actor);
    if(worker)O.record(worker,card(worker),{key:'construction',limit:2});
    O.near(point,{exclude:[actor],sight:11,detail:8,hearing:13,key:'building',limit:2},(n,sense)=>{
      if(sense==='seen')return card(n);
      if(sense==='heard')return {event:noise,kind:'development',topic:'building',version:'noise',
        text:'There was a hammering sound.',everyday:true,reaction:wary(n)?'It was hard to ignore.':'I wonder what that was.'};
    });
  });
  O.on('land:visit',({actor,guest,site,use})=>{
    const n=M.npc(actor);
    if(!n)return;
    const path=use==='woodland'||use==='reserve';
    const lesson=['university','school','data'].includes(use);
    const power=['power','wind'].includes(use);
    if(path||use==='skatepark'){
      O.record(n,{event:M.newSid(),kind:'development',topic:'woodland',place:site,everyday:true,
        version:path?'walk':'skate',text:use==='reserve'?'The nature reserve was open for a visit.':
          path?'The public path through the wood was open.':'The skatepark was in use.',
        reaction:path?care(n)?'I’d like to keep this wood for wildlife.':'I value the peace along this path.':
          'I’d go back for another turn.',valence:.37},{limit:1});
    }else if(power||lesson){
      for(const id of [actor,guest]){
        if(!id)continue;
        const text=power?'I helped keep the power running.':id===actor?'I ran a teaching session.':'I took part in a lesson.';
        O.record(id,{event:M.newSid(),kind:'development',topic:power?'building':'school',private:true,everyday:true,
          version:power?'power':'lesson',text,summary:'I’ve been busy today.',reaction:'That felt worthwhile.'},{limit:1});
      }
    }
  });
}
