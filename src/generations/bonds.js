import { classroom } from './playground.js';
import { atHome } from './home-ties.js';
import { recollection, portraits } from './people.js';
import { clamp } from '../town/util.js';
import { estranged } from '../town/estrangement.js';

const pairId=(a,b)=>[a.id,b.id].sort().join('/');
const alive=n=>n?.role==='townsfolk'&&n.life&&!n.life.dead&&!n.despawned;
const affinity=(a,b)=>Math.min(a.rel.get(b.id)?.aff??0,b.rel.get(a.id)?.aff??0);

// One history per pair, with separate accounts. No NPC references in the save.
export function createBonds(G){
  const get=(a,b)=>a&&b?G.s.bonds?.[pairId(a,b)]:undefined;
  function pair(a,b){
    const id=pairId(a,b);
    return (G.s.bonds??={})[id]??={id,a:a.id,b:b.id,names:[a.name,b.name],
      siblings:a.kin.siblings.includes(b.id),days:0,notes:[]};
  }
  function bond(a,b,value){
    G.soc?.U.bond(a.id,b.id,value);
    G.soc?.syncFriends(a);G.soc?.syncFriends(b);
  }
  function tell(a,b,kind,left,right,value=0,major=true){
    const p=pair(a,b),ages=[a.age,b.age],words=[left,right];
    if(p.a!==a.id){ages.reverse();words.reverse();}
    const entry={kind,day:G.day,ages,words};
    p.first??=entry;
    p.notes=[entry,...p.notes.filter(x=>x.kind!==kind)].slice(0,8);
    if(value)bond(a,b,value);
    for(const [x,y,text] of [[a,b,left],[b,a,right]]){
      if(!alive(x))continue;
      const topic=kind==='loss'?'loss':p.siblings?'family':'company';
      if(value>=0)G.stories.note(x,kind,topic,text,major);
      if(major)G.soc?.U.remember(x.id,text,{kind:p.siblings?'family':'friendship',about:[y.id],
        priority:'high',valence:value<0||kind==='loss'?-.65:.65});
      if(x.needs)x.needs.stress=clamp((x.needs.stress||0)-value*.006);
      x.life.happy=clamp((x.life.happy??.5)+value*.005);
    }
    G.ctx.bus?.emit?.('social:bond',{a:a.id,b:b.id,kind});
    return entry;
  }
  function hurt(a,b,kind,left,right,amount){
    const p=pair(a,b);
    p.hurt=tell(a,b,kind,left,right,-amount);
    p.initiator=a.id;p.repairs=0;delete p.apology;
    if(p.best){
      delete G.person(a).best;delete G.person(b).best;
      delete p.best;delete p.ritual;
    }
  }
  // A peaceful encounter is an opportunity to apologise. It is not forgiveness.
  function repair(a,b,p){
    if(!p.hurt||p.hurt.day>=G.day||p.tried===G.day)return;
    p.tried=G.day;
    const [x,y]=p.initiator===a.id?[a,b]:[b,a];
    const serious=p.hurt.kind==='bullying';
    if(!p.apology){
      if(G.seed(p.id+'sorry'+G.day)%100>=(p.grief?85:x.traits.includes('stubborn')?20:48))return;
      p.apology=tell(x,y,'apology','I said sorry to '+y.first+'. I need to show I meant it.',
        x.first+' said sorry. I wanted a bit of time.',2);
      return;
    }
    if(++p.repairs<(serious?3:1)||G.seed(p.id+'peace'+G.day)%100>=(p.grief?85:55))return;
    p.peace=tell(x,y,'peace',y.first+' and I made peace. I’m glad we kept talking.',
      'I felt ready, so '+x.first+' and I made peace.',serious?12:9);
    delete p.hurt;delete p.apology;
  }
  function ritual(p,reason){
    if(p.ritual)return;
    const day=G.day;
    p.ritual={id:'bond:'+p.id,members:[p.a,p.b],place:G.pick(['park','square'],p.id),
      weekday:(day-1)%7,reason,meetings:0,nextDay:day+7};
  }
  function contact(a,b,source){
    if(a===b||!alive(a)||!alive(b)||estranged(G.ctx,a,b))return;
    const p=get(a,b)||(a.kin.siblings.includes(b.id)?pair(a,b):null);
    if(!p||p.ended||p.contact===G.day)return;
    p.contact=G.day;
    if(p.grief&&G.day>p.grief.day&&!p.comfort){
      p.comfort=tell(a,b,'comfort','I sat with '+b.first+' and we remembered '+p.grief.name+'.',
        a.first+' made time for me. We talked about '+p.grief.name+'.',6);
      ritual(p,'family');
    }
    if(p.hurt){repair(a,b,p);return;}
    if(p.siblings){
      if(!p.first)tell(a,b,'home','I spent time with '+b.first+'.','I spent time with '+a.first+'.',1,false);
      return;
    }
    if(source!=='break'||a.age>=17||b.age>=17)return;
    p.days++;
    if(!p.best&&p.days>=3&&affinity(a,b)>=25&&!G.person(a).best&&!G.person(b).best){
      G.person(a).best=b.id;G.person(b).best=a.id;
      p.best=tell(a,b,'best',b.first+' and I became best friends at school.',
        a.first+' and I became best friends at school.',6);
      ritual(p,'school');
    }
  }
  function chat(a,b,source){
    if(source==='sharedPast'&&get(a,b))get(a,b).spoke=G.day;
    contact(a,b,'chat');
    home.observe(a,b);home.observe(b,a);
  }
  function exchange(a,b){
    const p=get(a,b);
    if(!p||p.ended||p.spoke===G.day||estranged(G.ctx,a,b))return;
    if(p.hurt&&p.apology)return [[a,'I know things have been awkward.'],[b,'Let’s take it slowly.']];
    if(p.grief&&!p.comfort)return [[a,'I keep thinking about '+p.grief.name+'.'],[b,'Me too. Shall we sit for a bit?']];
    if(!p.best||a.age<18||b.age<18)return;
    const together=(p.game||p.first)?.words[0].split(' and I ')[1]?.replace(/ at break\.$/,'');
    if(!together||p.spoke&&G.day-p.spoke<21)return;
    return [[a,'Remember when we '+together+' at break?'],[b,'I do. Funny what sticks with you, isn’t it?']];
  }
  function loss(n){
    if(!n)return;
    const children=n.kin.children.map(G.get).filter(alive);
    for(const [i,a] of children.entries())for(const b of children.slice(0,i)){
      if(!a.kin.siblings.includes(b.id))continue;
      const p=pair(a,b);
      p.grief={day:G.day,name:n.name};delete p.comfort;
      // Offer a chance to talk. Just losing a parent cannot repair a rift.
      ritual(p,'family');
    }
    for(const [id,p] of Object.entries(G.s.bonds||{})){
      if(p.a!==n.id&&p.b!==n.id)continue;
      const other=G.get(p.a===n.id?p.b:p.a);
      if(!alive(other)){delete G.s.bonds[id];continue;}
      if(p.best)delete G.person(other).best;
      p.ended=G.day;
      if(p.ritual){p.meetings=p.ritual.meetings;delete p.ritual;}
      if(p.best)G.stories.note(other,'loss','loss','I lost my school friend '+n.name+'.',true);
    }
  }
  function eligible(p){
    if(!p?.ritual||p.ended)return false;
    const a=G.get(p.a),b=G.get(p.b);
    if(![a,b].every(n=>alive(n)&&n.age>=18&&!n.life.hospital&&!n.life.collapsed))return false;
    if(estranged(G.ctx,a,b))return false;
    if(p.siblings)return !!p.grief;
    return !!p.best&&!p.hurt&&affinity(a,b)>=15;
  }
  function due(){
    const list=[];
    for(const p of Object.values(G.s.bonds||{})){
      const r=p.ritual;
      if(!r||r.nextDay>G.day||r.weekday!==(G.day-1)%7)continue;
      r.nextDay=G.day+7;
      if(eligible(p))list.push(r);
    }
    return list;
  }
  function current(id){
    const p=G.s.bonds?.[id.slice(5)];
    return eligible(p)?p.ritual:null;
  }
  function meet(r,place){
    const [a,b]=r.members.map(G.get);
    const p=get(a,b);
    if(!eligible(p)||r.last===G.day)return;
    r.meetings++;r.last=G.day;
    const line=p.grief?'It’s good to have this time together.':'Same time next week?';
    G.soc.U.say?.(a.id,line);
    const text=x=>'I met '+x.first+' at '+place+'.';
    tell(a,b,'meeting',text(b),text(a),0,r.meetings===1);
    contact(a,b,'meeting');
    G.soc.syncFriends(a);G.soc.syncFriends(b);
  }
  const tools={get,pair,tell,bond,contact,hurt,affinity,alive};
  const home=atHome(G,tools);
  return {get,chat,exchange,loss,home,due,current,meet,school:classroom(G,tools),
    views:n=>portraits(G,n),recall:(n,cue)=>recollection(G,n,cue)};
}
