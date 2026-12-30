import { favourite } from './development.js';
import { company } from '../minds/personal-choices.js';

const has=(n,...keys)=>keys.some(k=>n.traits?.includes(k));

export function classroom(G,B){
  function nearby(a,b){
    const ctx=G.ctx;
    return ctx?.town?.support&&!ctx.catchingUp&&!ctx.time.paused&&!ctx.time.hold&&
      [a,b].every(n=>n.age<17&&n.at==='school'&&!n.hidden&&!n.talkingToPlayer&&!n.chatWith)&&
      ctx.awareness?.canSee?.(a,b,undefined,5)&&ctx.awareness.canSee(b,a,undefined,5);
  }
  function include(a,b,pair){
    if(pair.hurt||!nearby(a,b)||B.affinity(a,b)<0)return;
    for(const [child,friend] of [[a,b],[b,a]]){
      // The child decides whether to ask to lead a turn. A playmate only
      // learns they want a turn if they speak up during their shared game.
      if(!(child.needs?.social<.36)||G.seed(['turn',G.day,child.id])%100>=65)continue;
      const chance=35+(has(friend,'kind','gentle','friendly')?25:0)+Math.min(25,B.affinity(friend,child));
      if(G.seed(['include',G.day,friend.id])%100>=chance)return;
      if(pair.turn===G.day)return;
      pair.turn=G.day;
      child.needs.social+=.12;
      G.childhood.learn(child,{kind:'myTurn',voice:3,who:friend.id,place:'school',quiet:true,
        text:friend.first+' gave me a turn at leading our game. I had a go.'});
      B.bond(friend,child,1);
      G.ctx.town.support.give({id:['turn',G.day,child.id].join('/'),from:friend,to:child,
        kind:'school',noObligation:true,place:'school',text:'Made room for a friend to lead a turn at break.'});
      return;
    }
  }
  function lesson(n,t,k,topic,work){
    const file=G.person(n),teachers=file.teachers??={};
    const r=teachers[t.id]??={id:t.id,name:t.name,lessons:0,score:0};
    if(r.day===G.day)return 0;
    r.day=G.day;r.lessons++;
    const match=favourite(n.development)===k;
    r.score+=match?3:1;
    const current=teachers[file.teacher];
    if(current===r)return match?3:1;
    if(r.lessons<3||r.score<5||current&&r.score<current.score+4)return 0;
    file.teacher=t.id;
    r.turn={day:G.day,age:n.age,text:t.name+' became my favourite teacher. I remember our “'+topic+'” project. '+work};
    G.soc?.U.remember(n.id,r.turn.text,{kind:'childhood',about:[t.id,'school'],priority:'high',valence:.65});
    return 3;
  }
  function choose(n,pool,seed,staffed){
    const options=pool.filter(b=>Math.abs(n.age-b.age)<=3);
    const best=options.find(b=>G.person(n).best===b.id);
    if(best&&seed%4)return best;
    if(staffed&&seed%5===0){
      const tension=options.filter(b=>B.get(n,b)?.hurt);
      if(tension.length)return G.pick(tension,n.id+'mediated'+G.day);
    }
    const free=options.filter(b=>!B.get(n,b)?.hurt);
    // Other pupils get first refusal. A dispute is revisited occasionally,
    // not an instruction to seek out someone who has been hurtful.
    const known=free.filter(b=>B.affinity(n,b)>=20);
    const candidates=known.length&&seed%3?known:free.length?free:options;
    if(!candidates.length)return null;
    const ranked=candidates.map(b=>({b,score:company(G.ctx,n,b)}));
    const highest=Math.max(...ranked.map(r=>r.score));
    return G.pick(ranked.filter(r=>r.score===highest).map(r=>r.b),'mate'+n.id+G.day);
  }
  function shield(n,pupils,teachers){
    const older=pupils.find(x=>x.age>n.age&&n.kin.siblings.includes(x.id)&&
      (!B.get(n,x)?.hurt||has(x,'kind','gentle')));
    if(older){
      const pair=B.pair(older,n);
      pair.protection=B.tell(older,n,'protection','I stood up for '+n.first+' at break.',
        older.first+' stood up for me at break.',6);
      G.childhood.learn(older,{kind:'protection',interest:'care',gain:6,voice:2,quiet:true,
        who:n.id,text:'I stood up for '+n.first+'.'});
      if(nearby(older,n))G.ctx.town.support.give({id:['shield',G.day,n.id].join('/'),from:older,to:n,
        kind:'school',noObligation:true,place:'school',text:'Stood up for a sibling at break.'});
    }
    const teacher=teachers.find(t=>t.id===G.person(n).teacher)||teachers[0];
    if(teacher){
      G.soc?.U.remember(teacher.id,'I helped '+n.first+' find a safe place to sit at break.',
        {kind:'school',about:[n.id],priority:'high',valence:-.3});
      G.childhood.learn(n,{kind:'supportAtSchool',voice:3,who:teacher.id,place:'school',
        text:teacher.name+' helped me find somewhere safe at break.'});
    }
    return !!older||!!teacher;
  }
  function dispute(a,b,pupils,teachers){
    const prior=B.get(a,b);
    if(a.kin.siblings.includes(b.id)){
      if(!prior?.hurt)return false;
      B.contact(a,b,'break');
      return !!prior.hurt;
    }
    const risk=x=>(has(x,'proud','blunt','grumpy','stubborn')?2:0)+(x.needs?.stress||0)+x.age*.2;
    const [x,y]=prior?.initiator?(prior.initiator===a.id?[a,b]:[b,a]):risk(a)>=risk(b)?[a,b]:[b,a];
    const roll=G.seed([x.id,y.id,'break',G.day])%100;
    if(prior?.hurt){
      // Repeated, one-sided exclusion with a power imbalance is different
      // from an argument. Adults or siblings can interrupt the pattern.
      const repeated=prior.hurt.kind==='rivalry'&&x.age>y.age&&G.day-prior.hurt.day<=21&&
        !prior.apology&&roll<45;
      if(repeated){
        B.hurt(x,y,'bullying','I kept shutting '+y.first+' out of our games.',
          x.first+' kept leaving me out. I dreaded break time.',16);
        prior.supported=shield(y,pupils,teachers);
        G.childhood.learn(y,{kind:'exclusion',major:true,voice:prior.supported?-4:-9,
          who:x.id,place:'school',quiet:true,text:x.first+' kept leaving me out.'});
      }else{
        if(prior.hurt.kind!=='bullying'||teachers.length)B.contact(x,y,'break');
        if(!prior.hurt)return false;
      }
      return true;
    }
    const warmth=B.affinity(x,y);
    const chance=warmth<0?43:warmth>=25?1:has(x,'proud','blunt','grumpy','stubborn')?16:6;
    if((!prior?.best||warmth<15)&&roll<chance&&(!prior?.peace||G.day-prior.peace.day>14)){
      B.hurt(x,y,'rivalry','I insisted on picking the teams and left '+y.first+' out.',
        x.first+' wouldn’t let me join in. We argued over the teams.',9);
      G.childhood.learn(y,{kind:'quarrel',voice:-3,quiet:true,who:x.id,text:'We fell out at break.'});
      return true;
    }
    return false;
  }
  function play(a,b,left,right){
    const pair=B.pair(a,b);
    if(!pair.first||!pair.siblings&&!pair.game){
      pair.game=B.tell(a,b,'play',left,right,0,false);
    }
    // Only after they actually played. A mutual interest can help two
    // classmates click, without adding either journal to their shared story.
    const topics=n=>G.ctx?.town?.agency?.of?.(n.id)?.research?.filter(s=>
      s.days>=2&&s.phase!=='dormant').map(s=>s.topic)||[];
    const matched=Math.abs(a.age-b.age)<=1&&a.age<17&&b.age<17&&
      topics(a).some(t=>topics(b).includes(t));
    B.bond(a,b,matched?4:3);
    include(a,b,pair);
    B.contact(a,b,'break');
  }
  return {lesson,choose,dispute,play};
}
