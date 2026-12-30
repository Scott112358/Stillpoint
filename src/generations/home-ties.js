import { favourite } from './development.js';

// The lesson a child takes from home is personal. A trusted example can be
// persuasive. Being overlooked, or finding another way through trouble, matters too.
export function atHome(G,B){
  function observe(n,parent){
    if(!B.alive(n)||n.age>=18||!B.alive(parent)||!n.kin.parents.includes(parent.id)||!n.development)return;
    const d=n.development,s=parent.lifeStory;
    const inherited=Object.values(G.person(parent).examples||{}).find(r=>r.topic==='money'&&r.follows);
    const money=s?.hardship||inherited?.turn||parent.development?.money?.kind==='scarcity'&&parent.development.money;
    const careful=(s?.careful??parent.development?.careful??0)>=55;
    const caring=s?.caring,work=s?.topics.work;
    const example=money&&careful?'money':caring?.count>=3?'care':work?.count>=4?'work':null;
    if(!example)return;
    const model=G.person(n).examples??={};
    const source=example==='money'?money:example==='work'?work.latest:caring;
    const id=parent.id+'/'+example;
    const r=model[id]??={id:parent.id,name:parent.name,topic:example,days:0,balance:0,
      source:{day:source.day,age:source.age,text:source.text}};
    if(r.day===G.day)return;
    r.day=G.day;r.days++;
    const confident=d.initialVoice>=62;
    const independent=d.original.some(t=>['stubborn','restless','sceptical'].includes(t));
    const close=n.rel.get(parent.id)?.aff??30;
    const overlooked=G.day-(G.person(n).overlooked??-99)<6;
    const caution=d.original.some(t=>['careful','frugal','anxious'].includes(t));
    const generous=d.original.includes('generous')||favourite(d)==='care';
    const trust=Math.max(-20,Math.min(18,(close-35)*.5));
    const temperament=G.seed('example/'+id+'/'+n.id)%61-30;
    const lean=temperament+trust+(independent?-30:7)+(overlooked?-22:0)+
      (example==='money'?(caution?27:0)-(generous?17:0):(generous?18:0))-(confident?6:0);
    const agree=lean+(G.seed(id+'/'+n.id+'/'+G.day)%25-12)>=0;
    r.balance=Math.max(-6,Math.min(6,r.balance+(agree?1:-1)));
    if(Math.abs(r.balance)<3){
      // A mixed example can leave a lasting question without pushing a child either way.
      if(!r.turn&&r.days>=6){
        const question={money:'how much to keep in reserve',care:'how much of my time to give others',
          work:'how to balance work and time at home'}[example];
        r.turn={day:G.day,age:n.age,text:'Watching '+parent.first+' made me wonder '+question+'. I’m still working that out.'};
      }
      return;
    }
    const follows=r.balance>0;
    const text=example==='money'?
      parent.first+(money===inherited?.turn?' learnt to put money aside at home. ':' remembers going without. ')+
      (follows?'I want to put something by too.':'I don’t want to worry about every penny like that.'):
      example==='work'?parent.first+' works hard. '+(follows?'I want to be someone people can rely on too.':'I want to have more time for people at home.'):
      parent.first+' makes time to look after people. '+(follows?'I want to help like that.':'I want room for my own plans too.');
    if(r.follows!==follows){
      r.follows=follows;r.turn={age:n.age,day:G.day,text};
      G.soc?.U.remember(n.id,text,{kind:'family',priority:'high',about:[parent.id],valence:follows?.48:-.2});
    }
    const kind='example_'+example;
    if(d.last[kind]===G.day)return;
    const event={kind,who:parent.id,text,quiet:true};
    if(example==='money')event.budget=follows?10:-13;
    else if(example==='work')event.voice=follows?1:-.3;
    else Object.assign(event,{interest:follows?'care':favourite(d)==='care'?'art':favourite(d),gain:3,voice:follows?1:0});
    G.childhood.learn(n,event);
    // A repeatedly practised habit becomes the child's own starting point.
    // Later pressure can still move it, including in the opposite direction.
    if(example==='money'&&Math.abs(r.balance)===6)d.savingsHabit=d.careful;
    // Opposition to a parent's frugality shouldn't produce the same financial
    // worry as imitating it. The child's own shortages can still do that.
    const topic={money:['company','security'],care:['study','care'],work:['family','work']}[example][Number(follows)];
    (d.homeValues??={})[example]=topic;
    G.stories.note(n,kind,topic,text);
  }

  function attention(parent,child,others){
    if(!B.alive(parent)||!B.alive(child))return;
    const file=G.person(parent);
    if(file.attention?.day===G.day)return;
    const prev=file.attention;
    const streak=prev?.id===child.id&&G.day-prev.day<=5?prev.count+1:1;
    file.attention={id:child.id,day:G.day,count:streak};
    if(streak<2)return;
    for(const n of others){
      if(n===child||n.age>=18||!B.alive(n)||!n.kin.siblings.includes(child.id))continue;
      const pair=B.pair(n,child);
      if(pair.hurt||pair.grief||pair.peace&&G.day-pair.peace.day<14)continue;
      if(n.age>child.age&&(n.traits.includes('kind')||n.traits.includes('gentle')||G.seed(n.id+'help'+G.day)%3===0)){
        if(pair.protection&&G.day-pair.protection.day<10)continue;
        pair.protection=B.tell(n,child,'protection','I made sure '+child.first+' got a chance to speak.',
          n.first+' made sure I got a turn to talk to '+parent.first+'.',4);
        continue;
      }
      const odds=35+(n.traits.includes('proud')?25:0)+Math.min(20,(streak-2)*10);
      if(G.seed(n.id+'leftout'+G.day)%100>=odds)continue;
      G.person(n).overlooked=G.day;
      B.hurt(n,child,'jealousy',parent.first+' made time for '+child.first+' again. I felt left out.',
        n.first+' snapped at me when I was talking to '+parent.first+'.',8);
      G.childhood.learn(n,{kind:'jealousy',who:child.id,voice:-4,quiet:true,text:'I felt left out at home.'});
    }
  }
  function dinner(n,mates){
    const group=[n,...mates].filter(B.alive);
    for(const other of mates)if(B.alive(other))B.contact(n,other,'dinner');
    for(const parent of group){
      const children=group.filter(x=>x.age<18&&x.kin.parents.includes(parent.id));
      if(!children.length)continue;
      for(const child of children)observe(child,parent);
      if(children.length>1){
        const pick=G.pick(children.sort((a,b)=>a.id.localeCompare(b.id)),parent.id+'table'+G.day);
        attention(parent,pick,children);
      }
    }
  }
  // A shared evening matters even if members of a household eat at different times.
  function evening(){
    if(G.hour<17||G.hour>=20.5)return;
    const home=n=>B.alive(n)&&!n.life.hospital&&!n.life.collapsed&&G.at(n,n.home)&&
      G.ctx.lives.currentBlock?.(n)?.kind==='home';
    for(const n of G.people()){
      if(n.age>=18||!home(n))continue;
      const here=id=>{const x=G.get(id);return x?.home===n.home&&home(x);};
      for(const id of n.kin.parents.filter(here)){
        const parent=G.get(id);
        observe(n,parent);
        const kids=parent.kin.children.filter(here).map(G.get).filter(x=>x.age<18);
        if(kids.length>1)attention(parent,G.pick(kids,id+'evening'+G.day),kids);
      }
      for(const id of n.kin.siblings.filter(here))B.contact(n,G.get(id),'home');
    }
  }
  return {observe,attention,dinner,evening};
}
