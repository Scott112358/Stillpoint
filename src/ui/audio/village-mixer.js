import { spatial, nearBuildings } from './acoustics.js';
import { soundBank } from './sound-bank.js';

// Leave breathing room between calls. Use audio time, never the simulation RNG.
const intervals={gulls:14,cow:33,sheep:20,hens:12,birds:6,sparrows:4,doves:9};
const chorus=['birds','sparrows','doves','sparrows'];
const stock=new Set(['sheep','cow','hens']);
const limits={car:3,bus:2,steps:3,door:2,siren:2,crowd:2};
const scale={wind:.72,crickets:.65,steps:1.25,gulls:.70,tractor:.74,bus:.78,car:.78,
  shower:.8,cooking:.74,kettle:.72,water:.68,typing:.83};
const approach=(param,target,now,sec)=>param.setTargetAtTime(target,now,sec);
const traffic=new Set(['car','petrol','diesel','bus','tractor','train','siren']);
const landscape=new Set(['wind','rain','leaves',...chorus,'gulls','surf','crickets','harbour','thunder','window','umbrella','wings','water']);
function channel(q){
  return traffic.has(q.clip)?'volRoad':landscape.has(q.clip)&&!q.key.startsWith('task:')&&!q.key.startsWith('home:')?'volNature':'volVillage';
}

export function villageMixer(E,ctx,bank=soundBank(E,ctx.quality==='low')){
  const max=ctx.quality==='low'?10:16;
  const active=new Map(),hits=new Map(),cool=new Map();
  let listener=null,walls=[],anchor,nextSong=0;
  function silence(id,v){
    const now=E.ac.currentTime;
    active.delete(id);
    approach(v.g.gain,0,now,.036);
    v.src.stop(now+.19);
  }
  function stop(){
    hits.clear();cool.clear();anchor=null;listener=null;
    for(const [id,v] of active)silence(id,v);
  }
  function start(q,b,now){
    const ac=E.ac,src=ac.createBufferSource(),lp=ac.createBiquadFilter(),g=ac.createGain();
    const pan=!q.wide&&ac.createStereoPanner?ac.createStereoPanner():null;
    const recurring=intervals[q.clip];
    src.buffer=b;src.loop=!q.once&&!recurring;
    src.playbackRate.value=q.rate;
    lp.type='lowpass';lp.Q.value=-2;lp.frequency.value=q.cutoff;
    g.gain.value=0;src.connect(lp);
    if(pan){pan.pan.value=q.pan;lp.connect(pan);pan.connect(g);}
    else lp.connect(g);
    g.connect(E.busAmb);
    const v={src,lp,g,pan,q};
    active.set(q.key,v);
    src.onended=()=>{
      src.disconnect();lp.disconnect();pan?.disconnect();g.disconnect();
      if(active.get(q.key)===v)active.delete(q.key);
      if(!active.has(q.key))hits.delete(q.key);
    };
    if(recurring){
      // The same tree can host different calls, separated by quiet spells.
      const song=chorus.includes(q.clip);
      const end=now+b.duration/q.rate;
      if(song)nextSong=(nextSong+1)%chorus.length;
      cool.set(song?'chorus':q.clip,end+recurring*(.6+Math.random()));
      if(stock.has(q.clip))cool.set('pasture',end+1+Math.random()*3);
    }
    src.start(now,src.loop?Math.random()*b.duration:0);
    return v;
  }
  function scan(p,collect,dt){
    const now=E.ac.currentTime;
    if(listener&&Math.hypot(listener.x-p.x,listener.z-p.z)>18)stop();
    listener=p;
    if(!anchor||Math.hypot(anchor.x-p.x,anchor.z-p.z)>4){
      walls=nearBuildings(ctx,p);anchor=p;
    }
    const candidates=[];
    function add(q){
      const params=spatial(p,q,walls);
      if(!params)return;
      const gain=params.gain*(scale[q.clip]??1)*(ctx.settings.get(channel(q))??1);
      if(gain<.002)return;
      const prev=active.get(q.key);
      // Hysteresis at the voice limit stops two passing cars swapping each frame.
      const score=q.driver?100:gain*(prev?1.22:1)*(q.once?1.6:1);
      if(q.tone)params.cutoff=Math.min(params.cutoff,q.tone);
      const rate=Math.max(.55,Math.min(1.7,q.rate||1));
      candidates.push({...q,...params,rate,gain,score});
    }
    function emit(key,clip,x,z,opts){
      if(clip==='birds')clip=active.get(key)?.q.clip||chorus[nextSong];
      if(intervals[clip]&&!active.has(key)&&now<cool.get(chorus.includes(clip)?'chorus':clip))return;
      const q={key,clip,x,z,...opts};
      if(q.once){
        if(!hits.has(key))hits.set(key,{...q,expires:now+.55});
      }else add(q);
    }
    for(const scan of collect)scan(p,emit,dt);
    for(const [key,q] of hits){
      if(now>q.expires&&!active.has(key))hits.delete(key);
      else add(q);
    }
    const keep=new Set(),counts={};
    candidates.sort((a,b)=>b.score-a.score);
    for(const q of candidates){
      if(keep.size>=max)break;
      const group=q.driver?'driver':q.clip==='petrol'||q.clip==='diesel'?'car':q.clip;
      if(keep.has(q.key)||(counts[group]||0)>=(limits[group]||2))continue;
      let v=active.get(q.key);
      if(v&&v.q.clip!==q.clip){silence(q.key,v);v=null;}
      if(!v){
        if(stock.has(q.clip)&&now<cool.get('pasture'))continue;
        const b=bank.get(q.clip);
        if(!b)continue;
        v=start(q,b,now);
      }
      keep.add(q.key);counts[group]=(counts[group]||0)+1;
      v.q=q;
      approach(v.g.gain,q.gain,now,q.once ? .009 : q.wide ? .38 : .085);
      approach(v.lp.frequency,q.cutoff,now,.1);
      if(v.pan)approach(v.pan.pan,q.pan,now,.065);
      approach(v.src.playbackRate,q.rate,now,.09);
    }
    for(const [id,v] of active)if(!keep.has(id)){
      hits.delete(id);silence(id,v);
    }
  }
  function inspect(){
    return {listener,max,...bank.stats(),sources:[...active.values()].map(v=>v.q)};
  }
  return {scan,stop,inspect};
}
