import { observations } from './observations.js';
import { wireWorld } from './world-events.js';
import { wirePersonal } from './personal-events.js';
import { wireLeisure } from './leisure-events.js';
import { wireRural } from './rural-events.js';
import { wireCommunity } from './community.js';

export function wireEncounters(M){
  const O=observations(M);
  wireWorld(M,O);
  wirePersonal(M,O);
  wireLeisure(M,O);
  wireRural(M,O);
  wireCommunity(M,O);
  for(const hit of [true,false])O.on(hit?'player:hit':'player:crash',e=>{
    if(!hit&&(e.impact??0)<4)return;
    const point=hit?M.ctx.player?.position:e,event=M.newSid();
    O.near(point,{sight:17,detail:10,hearing:20,key:'collision'},(n,sense)=>{
      const sound=sense==='heard',full=sense==='seen';
      if(hit&&full&&M.ctx.awareness.sense(n,{position:e.vehicle},{detail:10})!=='seen')return;
      const urgent=n.traits?.some(t=>t==='kind'||t==='careful');
      return {event,kind:'accident',topic:full?'traffic':'commotion',version:full?(hit?'hit':'crash'):sense,
        text:sound?'There was a loud bang.':!full?'Something happened by a vehicle.':
          hit?'A vehicle hit a pedestrian.':'A vehicle hit something.',
        reaction:full?urgent?'I wonder if anyone needs help.':'I’m keeping back.':'I’m not sure what happened.',
        valence:full?-.65:-.28,intent:full&&!urgent?'avoid':'verify'};
    });
  });
  // Management events go to their actual participants. Never confer the
  // other parties’ accounts, the amount paid, or access to the books.
  O.on('econ:trade',e=>{
    const change={hours:'Opening hours changed at work.',closure:'The business closed.',
      jobLoss:'I left my job.',refusal:'A pay request was declined.',payRise:'A staff pay rise was agreed.'}[e.kind];
    if(!change||e.sim)return;
    const event=M.newSid();
    for(const id of e.ids||[]){
      O.record(id,{event,topic:'trade',kind:'work',version:e.kind,private:true,
        text:change,summary:e.kind==='payRise'?'Things have picked up at work.':'Things are changing at work.',
        reaction:e.kind==='payRise'?'That helps with the bills.':'I need to rethink my plans.',
        valence:e.kind==='payRise'?.5:-.4},{key:'trade/'+e.kind});
    }
  });
}
