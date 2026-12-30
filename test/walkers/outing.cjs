async function talk(t,key,text){
  const {id}=t.friend;
  await t.press(key);
  await t.until(()=>g.ui.dialogueOpen);
  const npc=await t.read(()=>g.ui.dialogueNpc?.id);
  t.check(npc===id,'Conversation with '+id,npc,'speaker');
  t.note('Schedule at invitation',await t.read(()=>{
    const n=g.ui.dialogueNpc,h=g.time.hour,b=n.plan?.find(v=>v.s<=h&&v.e>h);
    return {hour:h,override:n.override?.type,kind:b?.kind,activity:b?.act,until:b?.e};
  }));
  const input=t.page.locator('.sp-dlg input');
  await input.fill(text);
  await input.press('Enter');
  await t.until(({id,text})=>{
    const turn=g.npcs.list.find(n=>n.id===id)?.conversation?.turns?.at(-1);
    return turn?.player===text&&turn.reply;
  },{id,text});
  const result=await t.read(id=>{
    const n=g.npcs.list.find(n=>n.id===id),c=n.conversation;
    return {id,turn:c.turns.at(-1),outing:c.outing,ended:c.ended,visit:c.visit,
      follows:n.override?.type==='follow'&&n.override.target==='player'};
  },id);
  t.note('conversation',result);
  if(await t.read(()=>g.ui.dialogueOpen))await t.press('Escape');
  await t.until(()=>!g.ui.dialogueOpen&&g.player.controlsEnabled);
  return result;
}
async function invite(t){
  const {id,meet}=t.friend;
  await t.nav.walk(meet,{radius:.84,label:'Find '+t.friend.first,target:'npc:'+id});
  const result=await talk(t,'e',"Let's go inside Kettle & Crumb for lunch together now.");
  if(!result.follows&&/sorry|can.t|not now|busy|another time/i.test(result.turn.reply))
    t.defer('Invitation declined',result);
  t.check(result.follows&&result.outing?.place==='cafe'&&result.outing?.activity==='lunch',
    'Agree to have lunch together at Kettle & Crumb',result,'invitation');
}

// Choose a live, unclaimed pair across a table. Prefer the outside of a
// row so that the companion has only one neighbour at sitting distance.
function tables(seats,claims,position){
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const free=seats.filter(s=>!claims.some(c=>distance(c,s)<.55));
  return free.flatMap(a=>{
    const opposite=free.find(b=>b!==a&&Math.abs(b.x-a.x)<.2&&
      Math.abs(distance(a,b)-1.5)<.2&&(b.z-a.z)*Math.cos(a.rotY)>1&&
      (a.z-b.z)*Math.cos(b.rotY)>1);
    if(!opposite)return [];
    const competing=seats.filter(b=>b!==a&&b!==opposite&&distance(a,b)<2.1);
    return [{seat:a,opposite,score:distance(a,position)+competing.length*15}];
  }).sort((a,b)=>a.score-b.score);
}
function selectTable(available,friend){
  const {seats,claims,position}=available;
  const pairs=tables(seats,claims.filter(c=>c.id!==friend),position);
  const claimed=claims.find(c=>c.id===friend);
  return claimed&&pairs.find(p=>Math.hypot(p.opposite.x-claimed.x,p.opposite.z-claimed.z)<.45)||pairs[0];
}
async function findTable(t){
  const available=await t.read(()=>{
    const spots=g.world.interiors.cafe.spots.filter(s=>s.table&&s.kind==='seat'&&!s.outdoor);
    const seats=g.player.seats.flatMap((s,i)=>{
      if(s.place!=='cafe'||!spots.some(q=>Math.hypot(q.x-s.x,q.z-s.z)<.2))return [];
      return [{x:s.x,z:s.z,rotY:s.rotY,id:'player_bench_'+i}];
    });
    const claims=g.npcs.list.flatMap(n=>{
      if(n.despawned||n.life?.dead)return [];
      const q=n.spot||n.bench||(n.animMode==='sit'&&!n.hidden?n.position:null);
      return q?[{id:n.id,x:q.x,z:q.z}]:[];
    });
    const {x,z}=g.player.position;
    return {seats,claims,position:{x,z},spots:spots.length};
  });
  t.check(available.seats.length>0,'Find the café chairs advertised by the room',available.seats,'seats');
  const pair=selectTable(available,t.friend.id);
  if(!pair)t.defer('No free table for two',{count:available.spots});
  return pair;
}
async function chairPrompt(t,pair){
  const {seat,opposite}=pair;
  const approaches=await t.read(s=>{
    const p=g.player.position;
    return [-1,1].map(dx=>({x:s.x+.94*dx,z:s.z}))
      .filter(q=>{
        const r=g.world.collide(q.x,q.z,.4,undefined,p.y);
        return Math.hypot(r.x-q.x,r.z-q.z)<.01;
      })
      .sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z));
  },seat);
  const attempts=[];
  for(const approach of approaches){
    await t.nav.walk(approach,{radius:.36,label:'Walk beside the chair'});
    // A standing customer or companion can legitimately win from a step
    // away. Keep an already correct prompt, otherwise step closer and face
    // the chair, then try the other side. Never press E on a Talk prompt.
    for(let i=0;i<3;i++){
      await t.wait(160);
      const state=await t.read(({seat,opposite,friend})=>{
        const p=g.player,{x,z}=p.position;
        const claimed=g.npcs.list.find(n=>{
          if(n.despawned||n.life?.dead)return false;
          const s=n.spot||n.bench||(n.animMode==='sit'&&!n.hidden?n.position:null);
          const near=q=>s&&Math.abs(s.x-q.x)<.45&&Math.abs(s.z-q.z)<.45;
          return near(seat)||n.id!==friend&&near(opposite);
        });
        return {x,z,claimed:claimed?.id,target:p.promptTarget?.id,action:p.acts.find(a=>a.key==='E')?.label};
      },{seat,opposite,friend:t.friend.id});
      attempts.push(state);
      if(state.claimed){
        t.note('chair taken en route',{seat,opposite,attempts});
        return false;
      }
      if(state.target===seat.id&&state.action==='Sit'){
        t.note('table',{seat,opposite,attempts});
        return true;
      }
      if(i===0)await t.nav.face(seat);
      if(i===1){
        const dx=seat.x-state.x,dz=seat.z-state.z;
        await t.hold(Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w'),135);
      }
    }
  }
  t.check(false,'Reach a free chair and see Sit',{seat,opposite,approaches,attempts},'prompt');
}
async function sit(t){
  let pair;
  for(let i=0;i<4;i++){
    const candidate=await findTable(t);
    if(await chairPrompt(t,candidate)){pair=candidate;break}
  }
  if(!pair)t.defer('Tables were taken before sitting down');
  const {seat,opposite}=pair;
  await t.press('e');
  await t.until(()=>!!g.player.sitting);
  await t.until(id=>{
    const n=g.npcs.list.find(n=>n.id===id);
    return n?.settled&&n.animMode==='sit'&&n.at==='cafe'&&g.player.acts.some(a=>a.key==='F');
  },t.friend.id,18000).catch(e=>{if(e.code!=='timeout')throw e});
  const both=await t.read(id=>{
    const p=g.player,n=g.npcs.list.find(n=>n.id===id);
    return {player:{x:p.position.x,z:p.position.z,sat:!!p.sitting,room:g.world.playerIndoors},
      friend:{x:n.position.x,z:n.position.z,sat:n.settled&&n.animMode==='sit',room:n.at,plan:n.conversation?.outing,
        obscured:g.rooms.obscured(n),hidden:n.hidden},
      prompts:p.acts.map(a=>[a.key,a.label])};
  },t.friend.id);
  t.note('seating',both);
  const on=(p,q)=>p.sat&&p.room==='cafe'&&Math.hypot(p.x-q.x,p.z-q.z)<.45;
  t.check(on(both.player,seat)&&on(both.friend,opposite)&&both.friend.plan?.place==='cafe',
    'Both people seated at the chosen table',{seat,opposite,both},'seats');
  t.check(both.prompts.some(([key])=>key==='F'),'Seated conversation prompt',both,'prompt');
}
function companionMeal(before,after){
  const finished=after.finished!=null&&after.finished>=after.receipt.at;
  if(finished&&after.pocket===before.pocket)return 'finished';
  if(!finished&&after.pocket===before.pocket+1)return 'kept for later';
  return 'unaccounted';
}
async function portion(t,meal){
  const read=()=>t.read(({person,item})=>{
    const p=g.player,n=g.npcs.list.find(n=>n.id===person);
    return {count:p.inventory.count(item),sat:!!p.sitting,food:p.stats.hunger,
      gift:n.conversation?.outing?.received?.item,receipt:n.receipts?.find(r=>r.kind==='received'&&r.item===item),
      pocket:n.pocket?.filter(i=>i.id===item&&i.fromPlayer).length||0,
      finished:n.receipts?.find(r=>r.kind==='finished'&&r.item===item)?.at,
      hunger:n.needs?.hunger,full:n.pocket?.length>=24,prompts:p.acts.map(a=>a.label)};
  },{person:t.friend.id,item:meal.id});
  const before=await read();
  if(before.full)t.defer('Friend cannot carry another item',before);
  if(before.food>=100)t.defer('Player already full',before);
  t.check(before.prompts.includes('Give '+t.friend.first+' an item'),'Give to the friend at this table',before,'recipient');
  await t.press('g');
  await t.until(()=>!!document.querySelector('.sp-choice .sp-opt'));
  const title=await t.page.locator('.sp-choice h3').innerText();
  t.check(title.endsWith(t.friend.name),'Offer food to '+t.friend.name,title,'recipient');
  await t.page.locator('.sp-choice .sp-opt').filter({hasText:meal.name}).click({timeout:2500});
  await t.until(()=>!g.ui.modalOpen);
  const given=await read();
  t.note('handed over',{before,given});
  t.check(given.sat&&given.count===before.count-1&&given.receipt?.kind==='received'&&
    given.receipt.item===meal.id&&given.gift===meal.id,'Friend received one portion',given,'handover');
  await t.press('i');
  const card=t.page.locator('.sp-item').filter({has:t.page.getByText(meal.name,{exact:true})});
  await card.getByRole('button',{name:'Eat',exact:true}).click({timeout:3500});
  await t.press('Escape');
  await t.until(()=>!g.ui.modalOpen);
  const eaten=await read();
  t.note('ate lunch',eaten);
  t.check(eaten.sat&&eaten.count===given.count-1&&eaten.food>given.food,
    'One portion eaten while seated and hunger improved',{given,eaten},'meal');
  // Friends choose when to eat. Observe beyond the three game minutes needed
  // for a sandwich, but don't force hunger or claim receipt means consumption.
  await t.rate(4);
  try{
    await t.until(at=>g.time.worldSeconds>=at+205,given.receipt.at,35000);
  }finally{await t.rate(1)}
  const later=await read(),outcome=companionMeal(before,later);
  t.note('friend’s lunch',{name:t.friend.name,outcome,later});
  t.check(outcome!=='unaccounted','Friend kept or finished exactly one portion',{before,later},'handover');
}
async function share(t,meal){
  await t.step('Sit together at a free table',()=>sit(t));
  await t.step('Give a portion to the friend and eat the other',()=>portion(t,meal));
  await t.step('Say goodbye and stand up',async()=>{
    const result=await talk(t,'f',"Thanks for lunch. I'd better get going.");
    t.check(!result.follows&&result.ended&&result.visit?.metAt==='cafe','Finish the agreed café visit',result,'farewell');
    await t.until(()=>g.player.acts.some(a=>a.label==='Stand up'));
    await t.press('e');
    await t.until(()=>!g.player.sitting&&g.player.controlsEnabled);
  });
}
module.exports={invite,share,tables,selectTable,chairPrompt,companionMeal};
