import { DAY, hash } from './util.js';
import { GOODS } from './heirloom-goods.js';
import { inscribe, shared } from './object-stories.js';

const adults=['atlas','teapot','scarf','vacuum','washer','quilt','clock','toolbox','pan','sewing','chair','radio'];
const toys=['teddy','blocks','trainset','annual','farm','puppet','doll','jigsaw'];
const interests={birds:'binoculars',baking:'recipebook',reading:'novel',music:'guitar',knitting:'sewing',
  gardening:'garden',fishing:'flask',gaming:'chess',stories:'tales',painting:'camera',crosswords:'atlas'};
const heirlooms={
  locket:'Leave a little room for a picture of your own.',
  album:'Add the names to the backs of the photographs while you can still ask.',
  pocketwatch:'Wind it gently. Stop as soon as you feel it resist.',
  recipebook:'The best bit is the space in the margins. Put your own ideas there.',
  quilt:'There are scraps under the hem for when you need a patch.',
  toolbox:'Oil the hinges and put things back. It makes the next job easier.',
  musicbox:'Open the lid slowly. I hope you like the tune too.',
  binoculars:'Start with the birds closest to home. The rest will wait.',
  teapot:'Warm the pot first and leave the tea to stand.',
  trainset:'The little train takes the bend best at half speed.'
};
const eligible=(n)=>n&&n.role==='townsfolk'&&!n.life?.dead&&!n.departed&&!n.despawned&&n.home;
const title=i=>GOODS[i.kind].name.toLowerCase();
const warm=(O,n)=>O.U.has(n,['nostalgic','romantic','gentle','loyal']);
const choose=(list,k)=>list[hash(k)%list.length];
const relatives=(O,n)=>[...(n.kin?.grandchildren||[]),...(n.kin?.children||[]),n.kin?.partner,
  ...(n.kin?.siblings||[])].map(key=>O.U.npc(key)).filter(m=>eligible(m)&&m!==n);
const fits= (O,n,i)=>eligible(n)&&O.fits(n,n.home,i);
const feeling=(O,a,b)=>a.rel?.get(b.id)?.aff??O.U.aff(a.id,b.id);
const target=(O,n)=>relatives(O,n).find(m=>m.age>=6&&!O.ctx.minds?.avoids?.(n,m)&&!O.ctx.minds?.avoids?.(m,n)&&
  feeling(O,n,m)>=0&&feeling(O,m,n)>=0&&O.ctx.town?.attachment?.get?.(n,m)?.phase!=='distant');

// Opening inventory is explicitly labelled family history, never an event
// that the game has just seen happen or an unearned relationship bonus.
export function initialiseHomes(O,all){
  for(const n of all){
    if(!eligible(n)||O.list(n).length)continue;
    const k=n.id+'/'+n.name,adult=n.age>=18;
    const favourite=n.life?.hobbies?.map(h=>interests[h]).find(Boolean);
    const kind=adult?(favourite||choose(adults,k)):choose(toys,k);
    O.create({owner:n,kind,condition:35+hash(k+'first')%65});
    if(adult&&hash(k+'spare')%100<72){
      O.create({owner:n,kind:choose(adults,k+'extra'),condition:13+hash(k+'second')%72});
    }
  }
  for(const n of all){
    if(!eligible(n)||n.age<6||hash(n.id+'/history')%100>=52)continue;
    const relative=[...(n.kin?.grandparents||[]),...(n.kin?.parents||[])].map(k=>O.U.npc(k))
      .find(m=>eligible(m)&&m.age>=n.age+15&&m.age>=32&&m!==n);
    if(!relative)continue;
    const kind=choose(Object.keys(heirlooms),n.name+'/remember');
    const item=O.create({kind,owner:relative,condition:26+hash(n.id+kind)%48,heirloom:true,
      text:'Family history · belonged to '+relative.name+' before play began.'});
    if(!item)continue;
    inscribe(O,item,relative,'For '+(n.first||n.name)+' · '+heirlooms[kind],n,true);
    O.move(item,n,{kind:'family',place:n.home,text:'Family history · passed from '+relative.name+' to '+n.name+'.'});
    O.touch(item,n,'From '+relative.name,warm(O,n)?45:18);
  }
}

export function decision(O,n,item){
  if(!n||!O.owns(item,n)||n.age<18||O.locked(item)||item.bequest)return 'keep';
  const value=O.value(item,n),money=O.U.balance(n.id),careful=O.U.has(n,['careful','practical']);
  const spare=O.list(n).some(x=>x!==item&&x.kind===item.kind&&x.condition>=item.condition);
  const sentimental=value+(warm(O,n)?14:0)+(item.heirloom?10:0);
  if(item.notes.some(r=>r.for===item.holder&&!r.seen.includes(item.holder)))return 'keep';
  if(item.condition<28&&money>=70&&(sentimental>=35||careful||GOODS[item.kind].price>=7))return 'repair';
  if((item.heirloom||value>=32)&&sentimental>=43){
    if(n.age>=55&&target(O,n)&&hash(n.id+'/'+item.id+'/pass')%100<60)return 'pass';
    return item.condition<15||hash(n.id+'/'+item.id+'/keep')%3===0?'keep':'use';
  }
  const idle=!item.heirloom&&O.U.now()-Math.max(item.acquired??item.created,item.lastUsed??0)>7*DAY;
  const unwanted=spare||money<48||idle||hash(item.id+n.id+'surplus')%10===0;
  if(unwanted&&value<25&&(item.acquired==null||O.U.now()-item.acquired>7*DAY)){
    return money>=48&&O.U.has(n,['generous','kind','gentle'])?'donate':'sell';
  }
  return item.condition<=0?'keep':'use';
}

function planGift(O,n,item,to){
  if(!to||item.bequest||to.age<6)return;
  const line=heirlooms[item.kind]||'It has earned its place here. Make it yours, in your own way.';
  const manuscript='For '+(to.first||to.name)+' · '+line;
  if(!inscribe(O,item,n,manuscript,to).ok)return;
  item.bequest={id:to.id,key:O.identity(to),t:O.U.now()};
  item.heirloom=true;
  O.remember(n,item.id,'bequest','I want '+to.name+' to have my '+title(item)+'.');
}

function passOn(O,n,item){
  const b=item.bequest,to=O.U.npc(b.id),day=O.U.day();
  if(!eligible(to)||O.identity(to)!==b.key){delete item.bequest;return;}
  if(to.age<18||O.U.now()-b.t<DAY||day<(b.next||0)||!shared(O,n,to)||
     !O.atHome(to)||!O.fits(to,to.home,item)||n.home!==to.home)return;
  b.next=day+28;
  if(feeling(O,to,n)<0||feeling(O,n,to)<0||O.ctx.minds?.avoids?.(n,to)||hash([n.id,to.id,item.id,day])%100>60)return;
  if(!O.move(item,to,{kind:'gift',place:to.home,text:n.name+' passed this on to '+to.name+' at home.'}))return;
  O.touch(item,to,'A gift from '+n.name,warm(O,to)?24:12);
  O.remember(n,item.id,'gift','I passed my '+title(item)+' on to '+to.name+'.');
  O.remember(to,item.id,'gift',n.name+' gave me the '+title(item)+'.');
}

// Open marginalia pass with the piece. A cook may contribute a tip from
// their own practice, never another person's story, family names or diary.
export function jot(O,n,item){
  if(n.age<18||item.notes.length>=4||item.notes.some(r=>r.by===item.holder)||item.bequest||
      O.U.has(n,['guarded','aloof'])||hash([n.id,item.id,'open'])%100>(warm(O,n)?55:25))return false;
  const effect=GOODS[item.kind].effect;
  const tip=effect==='cook'&&O.ctx.town?.heritage?.list?.(n)?.find(r=>r.kind==='recipe'&&r.practised>0);
  const used=item.meaning.find(m=>m.person===item.holder&&m.days>=2);
  const text=tip?'My kitchen margin · '+tip.title+'. I '+tip.step+'.':
    used?'To whoever looks after this next. I kept coming back to this '+title(item)+'. I hope you find a use for it too.':
    heirlooms[item.kind]||({read:'Pencil in your favourite page number here. Leave the corners flat.',
      mend:'Keep the bits together and leave it ready for the next person.',
      play:'My rule for a good game is to let the other person choose the rules sometimes.',
      wear:'Keep a little thread in the pocket. You never know when a seam will go.',
      watch:'Give the birds a little time to get used to you. Sit still and let them come to you.'})[effect];
  return !!text&&inscribe(O,item,n,text).ok;
}

export function atLeisure(O,n,items){
  const h=O.U.hour(),b=O.U.blockAt(n,h),day=O.U.day();
  if(n.age<6||h<7||h>=22||b?.kind!=='home'||b.act||!O.atHome(n)||O.U.busy(n,h,h+.05)||
    n.override||n.onPhone||n.chatWith||n.talkingToPlayer||n.onBus||n.driving||n.life?.collapsed||
    n.needs?.energy<.18||n.needs?.stress>.8||n.life?.acts?.some(a=>a.s<=h&&a.e>h&&!a.leisure))return;
  for(const item of items){
    if(!O.owns(item,n)||item.considered===day||item.equipped)continue;
    const hasLetter=item.notes.some(r=>!r.seen.includes(item.holder)&&(!r.for||r.for===item.holder));
    if(!item.heirloom&&!hasLetter&&!item.bequest&&item.notes.length)continue;
    item.considered=day;
    if(hasLetter&&hash([n.id,item.id,day])%100<75){
      O.inspect(item,n);return;
    }
    if(item.bequest){passOn(O,n,item);return;}
    if(decision(O,n,item)==='pass'){planGift(O,n,item,target(O,n));return;}
    if(hash([n.id,item.id,day,'write'])%12===0&&jot(O,n,item))return;
    if(!item.heirloom)continue;
    const last=item.history.find(r=>r.from);
    if(last&&['family','inherited','gift'].includes(last.kind)&&hash([day,n.id,item.id,'recall'])%30===0){
      O.remember(n,item.id,'recalled','Looking at the '+title(item)+' brought it back. '+last.text);
      O.touch(item,n,'Remembered who passed it on',3);
      if(n.needs)n.needs.stress=Math.max(0,(n.needs.stress||0)-.02);
      return;
    }
  }
}

// Only the permanent census farewell settles possessions. Neither a temporary
// medical absence nor loading a slot changes title or writes a new letter.
export function inherit(O,n,heir){
  if(!n.life?.dead||O.U.npc(n.id)!==n)return;
  for(const item of O.list(n)){
    if(!O.owns(item,n))continue;
    const b=item.bequest,named=b&&O.U.npc(b.id);
    const young=[...(n.kin?.children||[]),...(n.kin?.grandchildren||[])].map(id=>O.young(id))
      .find(m=>m&&O.fits(m,m.home,item));
    const family=[...relatives(O,n),...(n.kin?.parents||[]).map(id=>O.U.npc(id))];
    const to=[named&&O.identity(named)===b.key?named:null,family.includes(heir)?heir:null,...family,young,heir]
      .find(m=>m&&m!==n&&(m===young||O.U.npc(m.id)===m&&fits(O,m,item)));
    if(!to){
      O.move(item,'hospiceshop',{kind:'estate',text:'From a household estate with no available recipient.'});
      continue;
    }
    const person=to.name||to.first+' '+to.surname;
    if(!O.move(item,to,{kind:'inherited',place:to.home,text:'Inherited by '+person+' from '+n.name+'.'}))continue;
    if(to===young)continue;
    const close=feeling(O,to,n)>25;
    O.touch(item,to,'From the estate of '+n.name,8+(close?8:0)+(warm(O,to)?15:0));
    if(item.heirloom||item.notes.length)O.remember(to,item.id,'inherited','I inherited the '+title(item)+' from '+n.name+'.');
  }
  O.log.delete(n.id);
}
