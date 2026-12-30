import { clamp, hash, money } from './util.js';
import { styles as colours, streetLabels as names } from './street-catalogue.js';

const pictures=['sailboat','wave pattern','moon and stars','wildflower scene','lighthouse','flying gull'];
// Materials only. Someone with no spare money can still work with cuttings,
// chalk remnants, fabric scraps or their own labour.
const crafts={
  flowers:['plant a flower box',4,'gardens','gardening','romantic'],
  herbs:['pot up herb cuttings',0,'gardens','baking','frugal'],
  ivy:['train ivy up the wall',0,'gardens','gardening','gentle'],
  lights:['hang a string of lights',9,'arts','music','cheerful'],
  bunting:['stitch bunting from offcuts',0,'sport','football','chatty'],
  wreath:['weave a door wreath',3,'gardens','knitting','nostalgic'],
  paint:['repaint the frontage',14,'arts','painting','proud'],
  birdbox:['put up a bird box',7,'coast','birds','kind'],
  chalk:['draw in chalk',0,'books','sketching','funny'],
  mosaic:['set a tile mosaic',12,'arts','painting','dreamy']
};
const tasks={litter:['pick up litter',0],weeds:['pull up weeds',0],crack:['replace the broken pane',18]};
export const canSweep=item=>item.group==='issue'&&['litter','weeds'].includes(item.kind)&&!item.protected;
const roll=s=>hash(s)%10007/10007;

export function residentOptions(S,n,d,invitation,canInvite) {
  const U=S.U,day=U.day(),home=n.home,own=S.items(home),street=S.all(d);
  const experiences=U.ctx.minds?.knowledge?.list(n.id,{limit:24})?.filter(a=>a.kind==='street'&&
    !a.corrected&&a.version==='present'&&a.mode==='seen'&&!a.conflict);
  const {care,neglect}=S.condition(d),social=S.T.society?.state,focus=social?.people?.[n.id]?.focus;
  const seed=[social?.variant||0,n.id],today=[seed,day],traits=U.traits(n),likes=n.life?.hobbies||[];
  const has=(...ts)=>Number(ts.some(t=>traits.includes(t)));
  const values=n.persona?.values||'',cash=U.balance(n.id),comfort=U.comfort(n.id);
  const notes=(U.ctx.minds?.recall?.(n.id,{kind:['street','town'],n:10})||[])
    .filter(m=>m.kind==='street'||/^(street|noticed)\//.test(m.key)||/street|litter|neighbour|graffiti|window|flower|clean.up/i.test(m.text)).slice(0,3);
  const firsthand=notes.filter(m=>!m.heardFrom?.length);
  const joined=firsthand.some(m=>m.text?.includes('answered')&&m.text.includes('clean-up'));
  const goodwill=clamp(firsthand.reduce((s,m)=>s+(m.valence||0),joined ? .6 : 0),-1,1);
  const effort=has('proud','careful','kind','generous')+.4*Number(values.includes('the town'))+.35*goodwill;
  const needs=n.needs||{},tired=clamp(.8-(needs.energy??.8))+(needs.stress??0)*.5+Number(focus==='rest');
  const independent=has('stubborn','blunt','restless')||values.includes('freedom');
  const creativity=Number(likes.some(h=>['painting','sketching','writing'].includes(h)));
  const discouraged=neglect*clamp(1.2-effort+.4*has('anxious','sceptical'),0,1.4);
  const fancy=Math.floor(6*roll([seed,'palette']));
  const inspiration=street.filter(i=>i.home!==home&&(i.group==='decor'||i.kind==='graffiti')&&
    (!experiences||experiences.some(a=>a.event===i.id)));
  // A familiar neighbour's work can matter more than a more recent example.
  const pull=i=>U.aff(n.id,i.by)/100+.45*i.condition/100+.35*roll([today,i.id]);
  const example=inspiration.reduce((a,b)=>!a||pull(b)>pull(a)?b:a,null);
  const match=example&&!independent&&pull(example)>.53;
  const contrast=example&&example.style===fancy?(fancy+3)%6:fancy;
  const style=match?example.style:contrast;
  const draw=likes.includes('birds')?5:likes.includes('gardening')?3:n.persona?.outlook==='spiritual'?2:style;
  const choices=[];
  function offer(key,label,base,price=0,fields={}) {
    if(price>0&&price>cash)return;
    const cost=price?(.95-comfort*.85+.4*has('frugal')+.8*Number(focus==='save'))*Math.sqrt(price/10):0;
    const score=base-cost+roll([today,key,'inclination'])*1.12;
    choices.push({key,label:label+(price?' for '+money(price):''),score,price,...fields});
  }
  offer('pass',invitation?'sit out the clean-up':'leave things as they are',
    .48+.8*tired+.75*discouraged+.48*Number(U.wet())+.45*Number(n.life?.dayMood==='bad'));
  for(const item of own){
    if(item.protected)continue;
    const {kind,condition}=item;
    if(item.group==='issue'&&tasks[kind]){
      const [label,price]=tasks[kind],join=invitation&&canSweep(item);
      const encouragement=join ? .52+U.aff(n.id,invitation.by)/80 : 0;
      const intent=experiences?.find(m=>m.event===item.id)?.intent;
      const motivation=intent==='repair'?1.6:intent==='avoid'?.75:intent==='leave'?-1.5:0;
      offer(kind,(join?'join the clean-up and ':'')+label,
        (kind==='crack'?1.32:.78)+.65*effort+.45*care+encouragement+motivation,price,{item,join:!!join,action:'clear'});
    }
    if(item.group!=='decor'||!crafts[kind])continue;
    const [,price,,hobby]=crafts[kind];
    const tie=item.by===n.id ? .48 : clamp(U.aff(n.id,item.by)/90,-.5,.5);
    if(condition<78)offer('tend_'+kind,'tend the '+names[kind],
      .27+(1-condition/100)+tie+.32*effort+.36*Number(likes.includes(hobby)),
      Math.floor(price/4),{item,action:'tend'});
    // Keep the maker's credit when a new tenant takes on an inherited piece.
    // A housemate can't simply remove another current resident's work.
    const inherited=item.by!==n.id&&!S.valid(U.npc(item.by),home);
    if(item.by===n.id||inherited)
      offer('retire_'+kind,'take down the '+names[kind],
        -.74+(100-condition)/90+(inherited?.32:0)-tie-.4*has('nostalgic'),0,{item,action:'clear'});
    if(item.by===n.id&&item.style!==style)
      offer('redo_'+kind,'redo the '+names[kind]+' in '+colours[style],.08+.35*creativity,
        Math.ceil(price/2),{item,style,action:'redo'});
  }
  if(canInvite)offer('invite','ask neighbours to clear litter and weeds outside their homes',
    -.52+.65*U.social(n)+.5*(d.solidarity||0)+effort*(.4+neglect)+.44*Number(focus==='company'));
  for(const [kind,[label,price,theme,hobby,trait]] of Object.entries(crafts)){
    if(!S.canPlace(home,kind))continue;
    const affinity=.67*Number(likes.includes(hobby))+.36*has(trait)+.27*(d.profiles?.[theme]?.intensity||0);
    const similar=inspiration.filter(i=>i.kind===kind).length;
    const trend=similar?(independent?-.4:.22):independent ? .17 : 0;
    const practised=firsthand.some(m=>m.text?.includes(label));
    const score=.05+.3*care+affinity+trend+.28*Number(practised)+.37*roll([seed,kind])-.15*own.filter(i=>i.group==='decor').length;
    offer(kind,label+' in '+colours[fancy],score,price,{action:'make',kind,style:fancy});
    if(example?.kind===kind&&example.style!==fancy)
      offer('echo_'+kind,label+' in '+colours[example.style]+' like '+example.name,
        score+(match ? .56 : -.35),price,{action:'make',kind,style:example.style,example});
  }
  if(S.canPlace(home,'graffiti')){
    const surface=S.mount?.(home,'graffiti')==='board'?'a display board':'the wall';
    const response=inspiration.some(i=>i.kind==='graffiti') ? .27 : 0;
    const base=.35*has('dreamy','restless','funny')+.28*Number(independent)+response+.4*creativity;
    offer('tag','leave a '+colours[style]+' tag on '+surface,base-.34+.34*has('impatient'),1,
      {action:'make',kind:'graffiti',painted:false,style});
    for(const variant of new Set([draw,(draw+1+Math.floor(roll([today,'design'])*5))%6])){
      offer('mural'+variant,'paint a '+pictures[variant]+' on '+surface+' in '+colours[variant],
        base+.32*creativity+(variant===draw ? .16 : -.32),6,{action:'make',kind:'graffiti',painted:true,style:variant});
    }
  }
  if(S.canPlace(home,'litter'))offer('drop','leave a wrapper on the pavement',
    -.86+.9*has('impatient','restless')+1.05*neglect+.78*tired-.6*effort,0,
    {action:'make',kind:'litter',style:fancy});
  const details={street:d.name,character:d.identity,care,neglect,home:own.map(i=>[i.kind,i.condition]),
    nearby:inspiration.slice(-5).map(i=>[i.kind,colours[i.style],i.condition]),invitedBy:invitation?.name,
    impressions:experiences?.slice(0,3).map(a=>[a.text,a.reaction]),
    hobbies:likes,traits,values,focus,mood:n.mood,cash,weather:U.weather(),favourite:colours[fancy],
    recollections:notes.map(m=>({heard:!!m.heardFrom?.length,text:m.text?.slice(0,120)}))};
  return {choices,details,fallback:choices.reduce((a,b)=>a.score>=b.score?a:b).key};
}
