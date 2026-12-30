import { indoorActivity } from '../lives/indoors.js';
import { hash } from './util.js';

// The pantry tracks food portions rather than specific ingredients.
// These are different ways of preparing the ordinary dinner allocation.
const methods=[
  ['slow stew','turn the heat down once the pot bubbles','simmering the stew',7],
  ['layered hotpot','overlap the top layer so just the edges catch','arranging the layers',10],
  ['crisp-topped bake','rough up the top with a fork before baking','crisping the topping',12]
];
function atHome(H,n,home){
  const b=H.U.blockAt(n,H.U.hour());
  return H.ready(n)&&n.home===home&&n.at===home&&n.inside&&!n.doorScene&&
    b?.place===home&&b.kind==='home'&&(!b.act||b.act==='dinner');
}
function dinner(H,n){
  const h=H.U.hour(),act=n.life.acts?.find(a=>a.s<=h&&a.e>h);
  return act?.eat==='dinner'&&atHome(H,n,n.home);
}
function watching(H,n){
  const h=H.U.hour();
  return n.life.acts?.find(a=>a.s<=h&&a.e>h&&['laying the table','playing'].includes(a.act));
}

// Called only after the pantry accepted the whole debit. The tray belongs
// to this meal and is already persisted by HomeLife, including mid-cook.
export function prepare(H,n,a,tray){
  const ctx=H.ctx,h=H.U.hour(),home=n.home,day=H.U.day();
  if(!H.running()||a.cook!=='dinner'||n.age<18||!atHome(H,n,home)||
    !(a.s<=h&&h+.12<=a.e)||tray.cook!==n.id||tray.scale!==1||
    indoorActivity(ctx,n)?.activity!=='cooking')return;
  const recipes=H.list(n).filter(r=>r.kind==='recipe');
  const method=recipes[hash([day,n.id])%recipes.length];
  const children=[...(n.kin?.children||[]),...(n.kin?.grandchildren||[])].map(H.U.npc)
    .filter(p=>p&&atHome(H,p,home)&&H.family(n,p)&&H.agrees(n,p,'recipe')&&watching(H,p));
  const chosen=method&&hash([day,n.id,'cook'])%100<(n.needs?.stress>.55?28:74)?method:null;
  // A relative can arrive during preparation. Keep a short window on
  // this fully funded tray only, leaving time for the entire demonstration.
  if(!children.length&&!chosen){
    if(n.kin?.children?.length||n.kin?.grandchildren?.length)
      tray.window??={day,cook:H.key(n),until:Math.min(a.e-.2,h+.16)};
    return;
  }
  const [title,step,finish,minutes]=methods[hash([n.id,'dinner'])%methods.length];
  const idea=chosen?{id:chosen.id,title:chosen.title,step:chosen.step,kind:'recipe',
    finish:chosen.finish,minutes:chosen.minutes}:
    {id:'recipe/'+hash(H.key(n)),title,step,kind:'recipe',finish,minutes};
  if(h+(idea.minutes+3)/60>a.e)return;
  const pupil=children.find(p=>!H.list(p).some(r=>r.id===idea.id)&&H.list(p).length<10);
  if(!pupil&&!chosen)return;
  delete tray.window;
  tray.recipe={idea,day,home,cook:H.key(n),pupil:pupil&&H.key(pupil),pupilId:pupil?.id,prepared:H.U.now()};
  a.recipe=idea.title;
  if(pupil)watching(H,pupil).lesson={cook:n.id,title:idea.title};
}
// The timed step must really be done while the cooker is available.
// A child arriving for dinner or leaving during the demonstration misses it.
export function finish(H,n,a,tray){
  const w=tray?.window;
  if(w&&w.day===H.U.day()&&w.cook===H.key(n)&&H.U.hour()<=w.until)
    prepare(H,n,a,tray);
  const q=tray?.recipe;
  if(!q||q.cook!==H.key(n)||q.day!==H.U.day())return;
  a.recipe=q.idea.title;
  if(q.finished){a.recipeStep=q.idea.finish;return;}
  const p=H.U.npc(q.pupilId);
  const pupil=p&&watching(H,p);
  if(!H.running()||!atHome(H,n,q.home)||indoorActivity(H.ctx,n)?.activity!=='cooking'){
    if(pupil)delete pupil.lesson;
    delete tray.recipe;delete a.recipe;return;
  }
  if(!pupil||!atHome(H,p,q.home)||!H.open(n,p)||q.pupil!==H.key(p)){
    if(pupil)delete pupil.lesson;
    delete q.pupil;
  }else pupil.lesson={cook:n.id,title:q.idea.title};
  if(H.U.now()<q.prepared+q.idea.minutes*60)return;
  q.finished=H.U.now();
  a.recipeStep=q.idea.finish;
}
export function served(H,n,meal,tray){
  const q=tray.recipe,t=H.U.now();
  if(!H.running()||!q.finished||meal!=='dinner'||q.day!==H.U.day()||q.home!==n.home||
      t-q.prepared<420||H.U.hour()<tray.ready||!dinner(H,n))return;
  const key=H.key(n),cook=H.U.npc(tray.cook),{idea}=q;
  if(!cook||q.cook!==H.key(cook)||key!==q.cook&&key!==q.pupil)return;
  const known=H.list(cook).find(r=>r.id===idea.id);
  if(n===cook){
    q.cookAte=t;
    if(known)H.practise(n,known,'cooking','I made the '+idea.title+' again. I remembered to '+idea.step+'.');
  }else q.pupilAte=t;
  if(!q.cookAte||!q.pupilAte||Math.abs(q.cookAte-q.pupilAte)>600||q.taught)return;
  const p=H.U.npc(q.pupilId);
  if(!p||H.key(p)!==q.pupil||!dinner(H,cook)||!dinner(H,p)||!H.family(cook,p)||!H.open(cook,p)||
      H.list(p).some(r=>r.id===idea.id)||H.list(p).length>=10||!known&&H.list(cook).length>=10)return;
  const id=['dinner',q.day,cook.id,p.id].join('/');
  const mine='I showed '+p.first+' how to '+idea.step+'. We sat down to the '+idea.title+' together.';
  const theirs='I watched '+cook.first+' make the '+idea.title+'. I want to try that trick myself.';
  if(!H.ctx.town.memories?.share(cook,p,{id,kind:'recipe',private:true,place:q.home,detail:idea.title},
    [{text:mine,feeling:'proud',meaning:67},{text:theirs,feeling:'curious',meaning:56}]))return;
  q.taught=true;
  const source=known||H.adopt(cook,{...idea,place:q.home},null,null,id,mine,'It’s the part I always take my time over.');
  const adapt=hash(p.id)%2;
  H.adopt(p,{...idea,place:q.home,minutes:adapt?Math.min(15,idea.minutes+2):idea.minutes},source,cook,id,
    cook.first+' showed me to '+idea.step+'.',
    adapt?'I’d give it a couple more minutes before that last step.':'That’s how I want it to taste when I make it.');
}
