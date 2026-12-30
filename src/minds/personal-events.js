import { wireHome } from './personal-home.js';
import { wireCulture } from './personal-culture.js';

const shy=n=>n.traits?.some(t=>['careful','shy','anxious'].includes(t))||n.needs?.stress>.65;
const warm=n=>n.traits?.some(t=>['kind','gentle','generous','chatty'].includes(t));

// Personal experiences have no public version. Only the short, separately
// written summary can be volunteered in a conversation with the player.
export function wirePersonal(M,O){
  const {ctx}=M;
  function note(id,kind,topic,version,text,reaction,summary,opts={}){
    const n=M.npc(id);
    if(!n||n.id==='player'||n.role==='story'||!M.knowledge.active(n.id))return;
    const {peer,place,everyday=true,valence=.24,intent='notice'}=opts;
    const card={kind,topic,version,text,private:true,summary,reaction,place,everyday,valence,intent,
      event:opts.event||'personal/'+M.newSid(),about:peer?[peer]:[]};
    return O.record(n,card,{key:opts.key||topic,limit:opts.limit??2,interval:opts.interval??3600});
  }
  wireHome(M,O,note);
  wireCulture(M,O,note);

  O.on('phones:plan',e=>{
    if(e?.state!=='done'||!['met','stoodup','cancelled','npcFailed'].includes(e.result))return;
    const n=M.npc(e.npc);
    if(!n||!e.id)return;
    const met=e.result==='met',miss=e.result==='stoodup';
    const text=met?'I met the visitor as arranged.':miss?'I waited but the visitor never arrived.':'Our plans fell through.';
    const reaction=met?(shy(n)?'It helped to know what to expect.':'I’d make time for them again.'):
      miss?(warm(n)?'Maybe something came up. I can’t wait all day, though.':'I’ll set a shorter limit next time.'):
      'I’d like to get my day back in order.';
    note(n,'friendship','meeting',e.result,text,reaction,
      met?'I was glad our plans worked out.':miss?'I didn’t enjoy being left waiting.':'My day didn’t go as planned.',
      {event:'meeting/'+e.id,peer:'player',valence:met?.6:miss?-.65:-.17,everyday:!miss,
        intent:met?'welcome':miss?'limit':'notice',interval:0,limit:5});
  });
  O.on('phones:call',e=>{
    if(e?.from!=='player'||!e.answered||e.account||!(e.lines>=2))return;
    const n=M.npc(e.to);
    if(n)note(n,'friendship','friends','call','I had a phone chat with the visitor.',
      shy(n)?'A quick call is enough for me.':'It was good to hear a familiar voice.',
      'I’ve had a bit of company today.',{peer:'player',key:'conversation',limit:1});
  });
  O.on('npc:chat',e=>{
    if(!e?.a||!e.b||e.lines?.length<2||!e.lines?.some(l=>l.who===e.a.name)||
      !e.lines.some(l=>l.who===e.b.name)||e.lines.some(l=>l.account))return;
    const {a,b}=e;
    if(!ctx.awareness?.canSee?.(a,b,undefined,5))return;
    const event='chat/'+M.newSid();
    for(const [n,other] of [[a,b],[b,a]]){
      if(!(n.rel?.get(other.id)?.aff>=25)||!(n.needs?.stress>.55||n.needs?.social<.45))continue;
      note(n,'friendship','friends','chat','I stopped to talk to a friend.',
        shy(n)?'I was glad it was someone I knew.':'I should make time for another chat soon.',
        'I caught up with a friend.',{event,peer:other.id,key:'conversation',limit:1});
    }
  });
  O.on('commitment:changed',e=>{
    const r=e?.record;
    if(!r?.id||!['done','expired','failed'].includes(r.status))return;
    const done=r.status==='done';
    const opts={event:'favour/'+r.id,peer:r.requester,valence:done?.53:-.23,key:'favour',interval:0};
    note(r.npc,'exchange','gift',r.status,done?'I handed over what I’d promised.':'I couldn’t finish a favour.',
      done?'It’s a relief to have kept my word.':'I should check how much time I have next time.',
      done?'I managed to help someone out.':'I’ve taken on a bit too much.',opts);
    // An expiry in the journal isn't a message to someone across town.
    if(done&&r.requester!=='player')note(r.requester,'exchange','gift','received',
      'I received the things I asked for.','I’d like to return the favour.','Somebody helped me out.',
      {...opts,peer:r.npc,intent:'reciprocate'});
  });
  for(const [event,version,text] of [
    ['npc:received','received','I accepted something from the visitor.'],
    ['npc:gave','gave','I gave something to the visitor.'],
    ['npc:sold','sold','I completed a sale to the visitor.'],
    ['npc:served','served','I served the visitor.']
  ])O.on(event,e=>{
    const n=M.npc(e?.npc);if(!n)return;
    const business=version==='sold'||version==='served';
    const reaction=business?(shy(n)?'I’m glad that went smoothly.':'I like the chance to talk to customers.'):
      version==='received'?(warm(n)?'I’d like to do something kind in return.':'It’s nice to be thought of.'):
      'It felt good to share what I had.';
    note(n,business?'service':'exchange',business?'service':'gift',version,text,reaction,
      business?'I’ve been helping a customer.':version==='gave'?'I’ve been able to help someone.':'Someone’s been kind to me.',
      {peer:'player',key:'handover/'+version,limit:1});
  });
  O.on('lives:turnedAway',e=>{
    if(!e?.npc||e.sim||!e.placeId)return;
    const n=M.npc(e.npc),place=e.placeId;
    if(!n||n.at!==place||n.life?.hospital||n.carried||n.onBus)return;
    const label=ctx.layout?.place?.(place)?.name;
    if(!label)return;
    O.record(n,{event:'shut/'+M.newSid(),kind:'service',topic:'service',version:'shut',place,everyday:true,
      text:label+' was closed at '+ctx.time.clockString()+'.',about:[],valence:-.24,
      reaction:shy(n)?'I’d check before setting out again.':'I could try another place.',
      intent:'reconsider'},{key:'shut',limit:2});
  });
}
