import { drawVillager,characterLook } from '../pixel/art/villager.js';
import { visibleOutfit } from '../econ/laundry.js';
import { expression } from '../pixel/art/expressions.js';

function add(parent,tag,cls,text=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}

// Portraits are painted from the starting look and the real current outfit.
// No screenshot data goes into a save.
function picture(parent,look,player,physical,mood,label,caption){
  const frame=add(parent,'figure','lg-photo');
  add(frame,'span','lg-label',label);
  const canvas=add(frame,'canvas','');
  canvas.width=420;canvas.height=410;
  const g=canvas.getContext('2d');
  const drawing=characterLook(look,player,physical);
  g.translate(210,drawing.kid?664:676);
  const scale=drawing.kid?5.06:5.55;
  g.scale(scale,scale);
  drawVillager(g,drawing,{headOnly:true,mood});
  add(frame,'figcaption','',caption);
}
function pair(parent,ctx,n,d){
  const images=add(parent,'div','lg-pair'),player=n===ctx.player;
  picture(images,d.first,player,d.initial,'calm','First portrait','Day '+d.firstDay+'  ·  Age '+d.firstAge);
  picture(images,player?n.appearance:visibleOutfit(n),player,d.features,expression(n,n.mood,player?ctx.wellbeing.status(n):null),
    'Today','Day '+ctx.time.day+'  ·  Age '+d.age);
}
function journal(panel,details,style){
  const marks=details.marks.map(m=>({day:m.day,text:(m.stage==='dressed'?'Plaster':m.stage==='healing'?'Healing cut':'Faint scar')+
    ' on the '+m.site+' from '+m.cause+'.'}));
  const entries=[...marks,...details.events.filter(e=>!e.text.startsWith('A cut on my ')),...(style?.notes||[])];
  if(!entries.length)return;
  add(panel,'h3','lg-label','Looking back');
  for(const e of entries.sort((a,b)=>b.day-a.day).slice(0,7)){
    const row=add(panel,'div','lg-entry');
    add(row,'time','','Day '+e.day);add(row,'span','',e.text);
  }
}
export function styleRecord(ctx,n,parent){
  const d=ctx.wellbeing?.appearance?.details(n);
  if(!d)return;
  const style=ctx.econ?.styleOf?.(n.id);
  const panel=add(parent,'div','lg-ob');
  pair(panel,ctx,n,d);
  if(d.description)add(panel,'p','ob-sub',d.description.charAt(0).toUpperCase()+d.description.slice(1)+'.');
  if(style?.summary){add(panel,'h3','lg-label','Personal style');add(panel,'p','',style.summary+'.');}
  journal(panel,d,style);
}

// Shares the wardrobe's input handling, time hold and close button.
export function mirror(ctx,host,notify){
  const api=ctx.wellbeing.appearance,p=ctx.player;
  function draw(){
    const d=api.details(),f=d.features;
    host.replaceChildren();
    const left=add(host,'div','lg-left');
    pair(left,ctx,p,d);
    add(left,'p','lg-caption',d.description?d.description.charAt(0).toUpperCase()+d.description.slice(1)+'.':'Just as you remember.');
    const right=add(host,'div','lg-right');
    function action(parent,id,label,disabled=false){
      const b=add(parent,'button','sp-btn',label);
      b.dataset.groom=id;b.disabled=disabled;
      b.onclick=()=>{
        if(!api.groom(id))return;
        draw();ctx.audio?.play?.('click');
        const text=id==='grow'?(api.details().grow?'Facial hair will grow again.':'Facial hair will stay this length.'):api.details().events[0].text;
        notify(text,true);
        const btn=host.querySelector('[data-groom="'+id+'"]');
        if(!btn.disabled)btn.focus({preventScroll:true});
      };
    }
    add(right,'h3','lg-label','Hair');
    const bald=p.appearance.hair==='bald';
    add(right,'p','',bald?'A smooth head.':f.hair?['','A few strands out of place.','Growing past the original cut.','Time for a trim?'][f.hair]:
      d.hairDays?'Still holding its shape.':'Freshly styled.');
    const controls=add(right,'div','lg-controls');
    action(controls,'trim','Trim hair',bald||!f.hair);
    add(right,'h3','lg-label','Facial hair');
    add(right,'p','',f.beard?['','Light stubble','A full beard','A long beard'][f.beard]+(d.grow?' · Growing':' · Kept neat'):
      (p.appearance.beard==='tache'?'Moustache':'Clean shaven')+(d.grow?' · Growing':' · Kept neat'));
    const buttons=add(right,'div','lg-controls');
    action(buttons,'tidy','Trim beard',f.beard<2);
    action(buttons,'shave','Shave',!f.beard&&p.appearance.beard==='none');
    action(buttons,'grow',d.grow?'Keep this length':'Let it grow');
    journal(right,d);
  }
  draw();
}
