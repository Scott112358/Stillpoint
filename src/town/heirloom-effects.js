import { GOODS } from './heirloom-goods.js';
import { clamp, DAY } from './util.js';

const fail=msg=>({ok:false,msg});
const ok=msg=>({ok:true,msg});
const owner=a=>a==='player'?a:a?.id;
const minAge={clean:10,wash:14,cook:14,mend:16,watch:8,wear:8};
const sewing=new Set(['sewing','machine','darning']);
function compatible(tool,i){
  const g=GOODS[i.kind];
  if(g.effect==='mend'||i.condition>=85||i.equipped)return false;
  const textile=g.category==='Clothing'||['cushion','quilt','blanket','rug','teddy','puppet','doll'].includes(i.kind);
  if(sewing.has(tool.kind))return textile;
  if(textile||['read','remember'].includes(g.effect)||['cook','wash'].includes(g.effect))return false;
  return !['radio','player','vacuum','upright','camera','binoculars','scope'].includes(i.kind);
}
function boost(a,ctx,mood,energy=0,social=0){
  if(a==='player'){
    const s=ctx.player.stats;
    s.mood=clamp(s.mood+mood,0,100);
    s.energy=clamp(s.energy+energy,0,100);
  }else{
    if(a.life)a.life.happy=clamp((a.life.happy??.5)+mood/100);
    if(a.needs){
      a.needs.stress=clamp((a.needs.stress||0)-mood/100);
      a.needs.energy=clamp((a.needs.energy??.5)+energy/100);
      a.needs.social=clamp((a.needs.social??.5)+social/100);
    }
  }
}

export class Household {
  constructor(O){
    this.O=O;
    O.ctx.bus?.on?.('activity:cooked',()=>this.cooked('player'));
  }
  load(data){
    this.dust=data?.dust??.55;
    this.cleanDay=data?.cleanDay??this.O.U.day();
    this.actions=new Map(data?.actions||[]);
    this.cover=new Map(data?.cover||[]);
  }
  serialize(){
    return {dust:this.dust,cleanDay:this.cleanDay,actions:[...this.actions],cover:[...this.cover]};
  }
  dirt(a){
    if(a==='player')return clamp(this.dust+.15*(this.O.U.day()-this.cleanDay));
    return this.O.ctx.lives?.mess?.(a.home)||0;
  }
  action(a){
    const rec=this.actions.get(owner(a));
    return rec?.person===this.O.identity(a)?rec:{person:this.O.identity(a)};
  }
  // Called when dressed hours accrue. One protective layer, no copy in the clothes drawer.
  fabric(a){
    const O=this.O, i=O.get(this.cover.get(owner(a)));
    if(!i?.equipped||!O.owns(i,a)||i.place!=='carried'||i.condition<10)return 1;
    if(O.U.now()-i.lastUsed>=DAY)this.wear(a,i,'Worn for the day.');
    return .65;
  }
  wear(a,i,msg){
    const O=this.O,g=GOODS[i.kind];
    i.lastUsed=O.U.now();i.uses++;
    i.condition=Math.max(0,i.condition-g.wear);
    O.note(i,'use',msg.startsWith('Played together with ')?'Played together at home.':msg);
    O.touch(i,a,g.use,g.effect==='remember'?9:6);
    if(i.condition<10&&i.equipped){
      i.equipped=false;
      this.cover.delete(owner(a));
    }
  }
  cooked(a){
    const O=this.O, r=this.action(a), i=O.get(r.cook);
    if(!r.cook)return;
    delete r.cook;
    if(!i||!O.owns(i,a)||!O.accessible(i,a)||!O.atHome(a)||i.revision!==r.revision||i.condition<10)return;
    this.wear(a,i,'Used for a home-cooked meal.');
    boost(a,O.ctx,6,2);
    if(a==='player')O.ctx.ui?.toast?.(GOODS[i.kind].name+' helped with the cooking.');
  }
  child(a){
    const O=this.O;
    if(a==='player'||a.age<18)return;
    return O.U.list().find(n=>n.age>=5&&n.age<15&&n.home===a.home&&O.atHome(n)&&
      O.U.aff(a.id,n.id)>=20&&O.commerce.trips.available(n)&&
      O.U.now()-(this.action(n).play??-DAY)>=3600);
  }
  use(a,id,target,apply){
    const O=this.O, {ctx}=O, i=O.get(id), who=owner(a);
    if(!O.owns(i,a)||!O.atHome(a)||!O.accessible(i,a)||a==='player'&&ctx.world.playerIndoors!=='home')
      return fail('Use this in your own home.');
    if(a!=='player'&&!O.commerce.trips.available(a))return fail('No time just now.');
    const g=GOODS[i.kind], f=g.effect, now=O.U.now(), r=this.action(a);
    if(i.equipped){
      if(apply){
        i.equipped=false;this.cover.delete(who);
        O.note(i,'removed','Taken off at home.');
      }
      return ok('Take off '+g.name);
    }
    if(a!=='player'&&a.age<(minAge[f]||5))return fail('Needs an older pair of hands.');
    if(i.condition<10)return fail('Needs a repair before use.');
    if(f==='wear'){
      if(i.place!=='carried')return fail('Pick this up before putting it on.');
      if(O.list(a).some(j=>j.equipped))return fail('Take the other layer off first.');
      if(apply){
        i.equipped=true;this.cover.set(who,id);
        this.wear(a,i,'Put on to protect everyday clothes.');
      }
      return ok('Protects clothes underneath. They dirty 35% more slowly.');
    }
    if(now-(i.lastUsed??-DAY)<3600||now-(r[f]??-DAY)<3600)return fail('Give it an hour between uses.');
    let msg=g.description;
    if(f==='spread'||f==='tend'){
      if(f==='spread'&&i.uses>=3)return fail('The jar is empty.');
      if(f==='tend'&&i.lastUsed!=null&&now-i.lastUsed<DAY)return fail('Leave the herbs to grow for a day.');
      const food=f==='spread'?8:i.uses%3===2?6:0;
      msg=f==='spread'?'Fruit preserve · '+(2-i.uses)+' helpings left.':food?'Harvested the herbs.':'Watered the herbs.';
      if(apply){
        boost(a,ctx,food?4:2);
        if(a==='player')ctx.player.stats.hunger=clamp(ctx.player.stats.hunger+food,0,100);
        else if(a.needs)a.needs.hunger=clamp(a.needs.hunger-food/100);
      }
    }else if(f==='mend'){
      const other=O.list(a).filter(j=>O.accessible(j,a)&&(!target||target===j.id)&&compatible(i,j))
        .sort((x,y)=>x.condition-y.condition)[0];
      if(!other)return fail(sewing.has(i.kind)?'Needs a worn fabric item below 85%.':'Needs a worn mechanical item below 85%.');
      msg='Mend '+GOODS[other.kind].name+' from '+other.condition+'% to '+(other.condition+15)+'%.';
      if(apply){
        other.condition+=15;
        O.note(other,'repair','Mended with '+g.name+'.');
        O.touch(other,a,'Mending',4);
      }
    }else if(f==='wash'){
      const ready=a==='player'?ctx.player.laundry?.quickWash?.(apply):ctx.econ?.quickWash?.(a.id,apply);
      if(!ready)return fail('Change out of dirty clothes to start a fresh load first.');
      msg='Quick wash · up to an hour saved on this load.';
    }else if(f==='clean'){
      const dirt=this.dirt(a);
      if(dirt<.05)return fail('Already clean. Try again tomorrow.');
      const power=['vacuum','upright'].includes(i.kind)?.8:.4;
      msg='Household dust reduced from '+Math.round(dirt*100)+'% to '+Math.round(Math.max(0,dirt-power)*100)+'%.';
      if(apply){
        if(a==='player'){this.dust=Math.max(0,dirt-power);this.cleanDay=O.U.day();}
        else for(let k=0;k<power;k+=.4)ctx.lives.cleanWindows(a.home);
        boost(a,ctx,4);
      }
    }else if(f==='cook'){
      if(r.cook===id&&r.revision===i.revision)return fail('Ready for the next home-cooked meal.');
      if(apply)this.actions.set(who,{...r,cook:id,revision:i.revision});
      return ok('Set out for the next home-cooked meal.');
    }else if(f==='play'){
      const child=this.child(a);
      msg=child?'Played together with '+child.name+'.':'A quiet game at home.';
      if(apply){
        boost(a,ctx,5,0,child?10:0);
        if(child){
          boost(child,ctx,6,0,12);O.U.bond(a.id,child.id,2);
          this.actions.set(child.id,{...this.action(child),play:now});
          O.remember(child,id,'play','Played with '+a.name+' at home.');
        }
      }
    }else if(f==='watch'&&(O.U.hour()<7||O.U.hour()>=19))return fail('Wait for daylight.');
    else if(apply)boost(a,ctx,f==='rest'?2:f==='watch'?6:5,f==='rest'?(this.dirt(a)<.2?9:6):1);
    if(apply){
      this.wear(a,i,msg);
      this.actions.set(who,{...r,[f]:now});
    }
    return ok(msg);
  }
}
