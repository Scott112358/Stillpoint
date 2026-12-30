import { species } from '../life/animal-memory.js';
import { exposed } from '../npc/umbrella.js';

const gentle=n=>n.dogOwner||/vet|farmer|keeper/.test(n.jobKey)||n.traits?.includes('kind');
const artist=n=>/artist|painter|writer/.test(n.jobKey)||n.traits?.some(t=>['dreamy','creative'].includes(t));
function outlook(n,kind,version){
  if(version==='declined')return gentle(n)?'Best to let it come to you.':'Perhaps it had had enough.';
  if(version==='pickup'||version==='drop')return gentle(n)?'I’d check it was all right.':'I hope that didn’t frighten it.';
  if(artist(n))return 'I’d like to draw that.';
  if(n.age<13)return 'I’d love to get a closer look.';
  if(gentle(n))return 'I could spend ages watching animals.';
  if(kind==='pigeon'||kind==='gull')return 'Hope they don’t make a mess.';
  return 'It was a nice break in the day.';
}

function animals(M,O){
  const ctx=M.ctx;
  for(const name of ['pet','feed','pickup','drop'])O.on('life:'+name,e=>{
    const kind=e.kind||e.animal?.kind;
    if(!Object.hasOwn(species,kind)||!ctx.player?.position||e.paused)return;
    const version=e.declined?'declined':name;
    const p=e.animal?.position||e.animal;
    if(!p&&(name!=='feed'||e.item||!['duck','pigeon'].includes(kind)))return;
    const event=M.newSid();
    const topic=['cat','dog'].includes(kind)?'pets':'wildlife';
    O.near(ctx.player,{sight:9,detail:6,key:version,limit:2,interval:3600},(n,sense)=>{
      // Seeing the outstretched hand isn't enough to name the animal.
      if(sense!=='seen'||p&&ctx.awareness.sense(n,{position:p},{detail:7})!=='seen')return;
      const pond=!p&&kind==='duck'&&name==='feed';
      const text={
        pet:'Someone stroked a '+kind+'.',declined:'A '+kind+' turned down a stroke.',
        feed:p?'Someone offered food to a '+kind+'.':pond?'Someone scattered crumbs for the ducks at Mill Pond.':'Someone scattered crumbs for the pigeons.',
        pickup:'Someone picked up a '+kind+'.',drop:'Someone put a '+kind+' down.'
      }[version];
      const enjoy=pond&&(gentle(n)||artist(n));
      return {event,topic,version,text,confidence:.89,everyday:true,
        ...(pond?{place:'park'}:{}),valence:version==='declined'?-.1:enjoy?.45:.15,
        reaction:outlook(n,kind,version)};
    });
  });
  // The birds in a flock startle in a burst. One sighting suffices.
  let last;
  O.on('life:scatter',e=>{
    const t=M.now().t;
    if(last<=t&&t-last<25||!['gull','pigeon'].includes(e.kind))return;
    last=t;
    const event=M.newSid();
    O.near(e,{sight:8,detail:6,key:'bird',limit:1},(n,sense)=>{
      if(sense!=='seen')return;
      return {topic:'wildlife',version:'scatter',event,confidence:.84,everyday:true,
        text:'A '+e.kind+' suddenly took flight.',reaction:gentle(n)?'Something must have startled it.':
          artist(n)?'I’d love to draw it in flight.':'Made me jump.'};
    });
  });
}

export function wireOutdoors(M,O){
  animals(M,O);
  const ctx=M.ctx;
  let last;
  O.on('world:lightning',()=>{
    const t=M.now().t;
    if(last<=t&&t-last<300)return;
    last=t;
    const event=M.newSid();
    for(const n of ctx.npcs?.list||[]){
      const p=n.position;
      if(!p||n.role==='story'||!exposed(n)||!ctx.awareness?.sense(n,{position:p})||
        ctx.world?.isIndoors?.(p.x,p.z,p.y))continue;
      const worry=n.age<13||n.traits?.includes('anxious');
      O.record(n,{event,topic:'weather',version:'lightning',text:'Lightning lit up the sky.',
        confidence:.94,valence:worry?-.35:artist(n)?.22:-.1,everyday:true,
        reaction:worry?'I want to be indoors.':artist(n)?'For a moment every rooftop stood out.':
          n.life?.drives?'I’d take it slowly in this weather.':'Best get under cover.'},{key:'flash',limit:1});
    }
  });
}
