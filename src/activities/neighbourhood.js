import { supplies } from '../pixel/inspect.js';

// Street interactions remain available without opening X-ray. No spending or
// gifts from the inspection overlay, and no visits while the world is stopped.
import { installDoorsteps } from './doorstep.js';
export function installNeighbourhood(A) {
  const {ctx,state:S}=A;
  // Town starts after activities so it can use their noticeboards.
  const aid=()=>ctx.town?.society?.neighbours;
  const say=t=>A.say(t,4);
  const label=n=>'Give a loaf to '+n.first;
  function bread(home) {
    const n=aid()?.offer(home);
    return n?[{key:'E',label:label(n),run:()=>aid()?.give(home)}]:[];
  }
  const homes=[...ctx.layout.RESIDENCES,...ctx.layout.FLATS,...(ctx.layout.HOUSING_SITES||[]).map(s=>s.address),
    ...(ctx.layout.HOME_ALTERATIONS||[]).filter(s=>s.kind==='split').map(s=>s.address)];
  if (ctx.npcs?.answerDoor) installDoorsteps(A,homes);
  else for(const p of homes){
    // The resident's own prompt takes over once the door opens. Older
    // NPC implementations without doorstep scenes still use direct handover.
    A.reg({id:'share_'+p.id,pos:p.entrance,radius:2.2,priority:0,acts:()=>bread(p.id)});
  }
  function need(b) {
    const dist=p=>Math.hypot(p.x-(b.minX+b.maxX)/2,p.z-(b.minZ+b.maxZ)/2);
    return homes.filter(p=>dist(p)<95 && aid()?.offer(p.id))
      .sort((a,b)=>perHead(a)-perHead(b)||dist(a)-dist(b))[0];
  }
  function perHead(p) {
    const h=ctx.econ.householdInfo(p.id);
    return h.pantry.food/Math.max(1,h.members.length);
  }
  function pause(text,k='energy') {
    if(ctx.time.worldSeconds>=(S.seasideBreak || 0)){
      A.bump(k,5); S.seasideBreak=ctx.time.worldSeconds+1800;
    }
    say(text);
  }
  const outlook=()=>say(ctx.time.clockString()+' · '+ctx.world.weather+' · '+ctx.glass.temperature+'°C. '+
    (ctx.world.weatherState?.wind>0.55?'White horses out past the harbour.':'A light wind off the sea.'));
  const actions={
    shelter:['Sit out of the wind',()=>pause('A little respite, listening to the gulls over the prom.')],
    beachhut:['Rest at the beach hut',()=>pause('A striped deckchair and a patch of sun-bleached boards.')],
    lighthouse:['Check the shipping weather',outlook],
    harbourmaster:['Read the harbour log',outlook],
    clock:['Check the village clock',()=>say(ctx.time.weekday+' · '+ctx.time.clockString())],
    pavilion:['Listen at the pavilion',()=>{ A.snd.piano(60);A.snd.piano(64,0.5);A.snd.piano(67,0.4);pause('A tune drifts out over the water.','mood'); }],
    fortune:['Ask about the village',()=>{
      const events=ctx.town?.society?.state.history || [];
      const e=events.find(e=>['outing','wedding','closure','job','reopening','club'].includes(e.kind));
      say(e?'Word reaches even the end of the pier. '+e.text:'The cards are quiet. Try again tomorrow.');
    }],
    pier_kiosk:['Buy a doughnut · £1.50',()=>{
      if(!ctx.player.spend(1.5))return say('You need £1.50 for a doughnut.');
      A.snd.coin(); A.bump('hunger',9);A.bump('mood',3);
      ctx.bus.emit('player:eat',{item:{id:'doughnut',name:'Pier doughnut'}});say('Still hot. Sugar all down your front.');
    }],
  };
  for(const {b} of ctx.pixel.statics.recs) {
    if(!b.use||b.use==='ices')continue;
    const pos={x:(b.minX+b.maxX)/2,z:b.maxZ+0.3};
    if(['pier_kiosk','fortune'].includes(b.use)){pos.x=b.maxX+0.2;pos.z-=1.8;}
    if(['cooperative','larder','utility','store'].includes(b.use) && (b.minZ+b.maxZ)/2 < ctx.layout.place(b.serves).z)pos.z=b.minZ-0.3;
    A.reg({id:'use_'+b.id,pos,radius:2.6,priority:0,when:()=>!ctx.time.paused,acts:()=>{
      const a=actions[b.use];
      if(a)return [{key:'E',label:a[0],run:a[1]}];
      if(b.use==='cooperative'){
        const p=ctx.player.inventory.has('bread') && need(b);
        return p?bread(p.id):[{key:'E',label:'Read the community larder notice',run:()=>say('Bring a loaf to share with a local household when someone is in.')}];
      }
      const h=ctx.layout.place(b.serves);
      const text=supplies(ctx,b);
      if(!text)return [];
      return [{key:'E',label:'Check '+({utility:'household supplies',store:'transport',larder:'pantry'}[b.use])+' · '+h.name,run:()=>say(h.name+' · '+supplies(ctx,b))}];
    }});
  }
}
