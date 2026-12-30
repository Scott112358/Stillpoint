import { villageText } from '../core/village-name.js';
import { characterLook,drawVillager } from '../pixel/art/villager.js';
import { visibleOutfit } from '../econ/laundry.js';
import { nursery } from '../pixel/art/nursery.js';
import { weeks,nextVisit } from '../generations/family.js';
import { siblings } from './childhood.js';
import { ageLabel } from '../generations/index.js';

function photo(el,adults,children,mother){
  const c=document.createElement('canvas');c.width=600;c.height=258;
  c.style.cssText='display:block;width:100%;border-radius:9px;margin:9px 0 12px';
  const g=c.getContext('2d');
  g.scale(2,2);
  const sky=g.createLinearGradient(0,0,0,125);
  sky.addColorStop(0,'#25423f');sky.addColorStop(1,'#80a584');
  g.fillStyle=sky;g.fillRect(0,0,300,129);
  const disc=(x,y,r,colour)=>{g.fillStyle=colour;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();};
  disc(236,29,17,'#f7d992');
  for(let i=0;i<22;i++){
    disc(i*15,100,30+12*Math.sin(i*1.7),'#476751');
    disc(i*15,106,25+7*Math.cos(i*4),'#36543f');
  }
  g.fillStyle='#8e9a6c';g.fillRect(0,106,300,23);
  for(let i=0;i<85;i++)disc((i*73)%300,107+(i*47)%20,i%3===0?1:.65,i%2?'#e7cd86':'#cad49e');
  const figures=adults.slice(0,4),kids=children.slice(0,3);
  const gap=Math.min(71,278/(figures.length+kids.length*.8));
  let x=150-gap*(figures.length+kids.length*.8-1)/2;
  const shade=()=>{g.fillStyle='#1f322d60';g.beginPath();g.ellipse(x,116,24,3,0,0,Math.PI*2);g.fill();};
  for(const n of figures){
    shade();g.save();g.translate(x,116);
    const l=characterLook(visibleOutfit(n),false,n.physical),scale=Math.min(.93,l.H/1.79);
    g.scale(scale,scale);
    drawVillager(g,l,{dir:n.id===mother?'right':'down',mood:'happy'});
    g.restore();x+=gap;
  }
  for(const b of kids){
    x-=gap*.1;shade();g.save();g.translate(x-24,71);
    nursery(g,b.age>=2?'toddler':'pram',b.appearance.skin,b.appearance.hairColor);
    g.restore();x+=gap*.9;
  }
  el.append(c);
}

export function album(ctx,n,frag,add){
  const G=ctx.generations,s=G.s,d=G.person(n);
  const title=text=>add('h3',text),para=text=>add('p',text);
  const link=(label,id)=>{if(id!==n.id&&G.get(id))add('button',label+'  ›','ob-link').dataset.who=id;};
  const partner=G.get(n.kin.partner),p=s.expecting.find(x=>x.parents.includes(n.id));
  const children=s.young.filter(b=>b.parents.includes(n.id)||b.guardian===n.id);
  const relatives=[n.kin.partner,...n.kin.children,...n.kin.parents,...n.kin.siblings];
  const group=[n,...relatives.map(G.get).filter(Boolean)];
  const selected=group.filter(x=>x===n||x===partner||n.kin.children.includes(x.id)||n.kin.parents.includes(x.id));
  add('button','‹  Back to today','ob-link').dataset.page='day';
  title('The '+n.surname+' family');
  photo(frag,selected,children,p?.mother);
  add('button','Life story · '+n.first+'  ›','ob-link').dataset.page='life-story';
  add('button','People who shaped me  ›','ob-link').dataset.page='formative';
  function openChild(x,text,other){
    const button=add('button',text+'  ›','ob-link');
    button.dataset.page='childhood';
    if(x!==n)button.dataset.who=x.id;
    if(other)button.dataset.with=other.id;
  }
  if(n.development)openChild(n,'Growing up'+(siblings(G,n).length?' · compare siblings':''));
  for(const x of selected)if(x.development&&n.kin.children.includes(x.id))openChild(x,'Growing up · '+x.first);
  if(partner)link('Partner · '+partner.name,partner.id);
  if(p){
    const mum=G.get(p.mother);
    title(mum?'Week '+weeks(p)+' of pregnancy':'Adoption in progress');
    const bar=add('div','','ob-steps');
    for(let i=0;i<10;i++)add('i','',i<p.progress/.075?'done':'',bar);
    if(mum){
      para(p.labour!=null?'In labour at St Agnes':mum.first+'’s next visit to St Agnes · '+nextVisit(p));
      for(const v of p.visits)para('Day '+v.day+' · '+v.label+' with '+v.staff);
    }
  }
  for(const b of children){
    title(b.first+' '+b.surname+' · '+ageLabel(b.age));
    para(b.care+'.');
    if(b.childhood)para('Early years · '+(b.childhood.cared||0)+' days of care'+(b.childhood.shortages?' · '+b.childhood.shortages+' days short of supplies':''));
    const stock=[b.age<1?b.formula+' feeds':null,b.age<3?b.nappies+' nappies':null].filter(Boolean);
    if(stock.length)para('At home · '+stock.join('  ·  '));
    for(const item of ['formula','nappies'])if(b.age<(item==='formula'?1:3)&&ctx.player.inventory.has(item)){
      const btn=add('button','Send '+ctx.player.inventory.get(item).name.toLowerCase(),'ob-link');
      btn.dataset.gift=item;btn.dataset.child=b.id;
    }
    if(stock.length)para('Buy supplies at Tidemark to send a gift here.');
  }
  if(d.frailty>.47){
    title('Care & support');
    para(n.life.hospital?'Staying at St Agnes':d.lastHelp===G.day?'Help received today':d.unmet?'Needs a visit':'Would welcome some help at home');
    const helper=G.get(d.helper);if(helper)link('Helping · '+helper.name,helper.id);
  }
  for(const [key,label] of [['parents','Parent'],['children','Child'],['siblings','Sibling'],['grandchildren','Grandchild'],['grandparents','Grandparent']]){
    for(const id of n.kin[key]){
      const x=G.get(id),gone=s.memorial.find(m=>m.id===id);
      if(x)link(label+' · '+x.name+' · '+x.age,id);
      else if(gone)para(label+' · '+gone.name+' † '+gone.age);
    }
  }
  if(d.history.length){title('Milestones');for(const e of d.history.slice(0,5))para('Day '+e.day+' · '+e.text.replace('The player sent','You sent'));}
  title(villageText('Merrowby · year ')+(1+Math.floor(s.years+1e-8)));
  para((G.occupied()-s.expecting.length)+' residents · '+s.young.length+' under five · '+s.expecting.length+' expected · '+G.cap+' places');
  const controls=add('div','','ob-years');
  for(const r of [7,28,365]){
    const btn=add('button',r+' days','',controls);
    btn.dataset.year=r;btn.setAttribute('aria-pressed',String(s.rate===r));
  }
  para('One year for villagers. Your age and the story keep their own pace.');
  const pairs=new Set();
  for(const x of G.people()){
    if(!x.development||x.age>=18||pairs.has(x.id))continue;
    const other=siblings(G,x).find(y=>y.age<18);
    if(!other)continue;
    if(!pairs.size)title('Siblings in the village');
    pairs.add(x.id);pairs.add(other.id);
    openChild(x,x.first+' ('+x.age+') & '+other.first+' ('+other.age+') · '+x.surname,other);
  }
  const focus=[...s.expecting.map(x=>x.mother||x.parents[0]),...s.young.map(b=>b.guardian),
    ...G.people().filter(x=>G.person(x).frailty>.47).map(x=>x.id)];
  if(focus.length)title('Around the village');
  for(const id of new Set(focus)){
    const x=G.get(id);if(x)link(x.name+' · '+(s.expecting.some(p=>p.parents.includes(id))?'expecting':s.young.some(b=>b.guardian===id)?'childcare':'later life'),id);
  }
  const occasions=s.events.filter(e=>['arrival','school','birth','home','retirement'].includes(e.kind)).slice(0,6);
  if(occasions.length)title('Village milestones');
  for(const e of occasions){
    para('Day '+e.day+' · '+e.text);
    const who=e.ids.map(G.get).find(Boolean);
    if(who)link('Follow '+who.first,who.id);
  }
  if(s.memorial.length){
    title('In memory');
    for(const m of s.memorial.slice(0,8)){
      para('Day '+m.day+' · '+m.name+', '+m.age);
      if(m.legacy)add('p','At '+m.legacy.age+' · “I want '+m.legacy.want+'.”','ob-sub');
    }
  }
}
