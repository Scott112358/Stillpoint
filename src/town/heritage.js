import { hash, makeU } from './util.js';
import { prepare, finish, served } from './heritage-kitchen.js';
import { watch, walks } from './heritage-walks.js';

const id=n=>typeof n==='string'?n:n?.id;
const willing=(n,p,kind,day,teaching)=>{
  const warm=n.traits?.some(x=>['kind','loyal','chatty','nature-loving','bookish'].includes(x));
  const wary=n.traits?.some(x=>['guarded','aloof','independent'].includes(x));
  const hobby=n.life.hobbies?.some(h=>(kind==='place'?['birds','birdwatching']:['baking','cooking']).includes(h));
  const chance=(teaching?68:51)+(warm?14:0)+(hobby?14:0)-(wary?24:0)+
    Math.min(13,(n.rel?.get(p.id)?.aff||0)/4)-(n.needs?.stress>.55?25:0);
  return hash([n.id,p.id,kind,day,teaching])%100<Math.min(96,chance);
};

// A lineage belongs to its holder. No references to a teacher's current
// diary or a slot in the roster are needed to keep a family story alive.
export class Heritage {
  constructor(ctx){this.ctx=ctx;this.U=makeU(ctx);this.load();}
  load(data){
    this.people=new Map(structuredClone(data?.people||[]));
    this.watching=new Map();
    this.attempts=new Map(data?.attempts||[]);
  }
  serialize(){return structuredClone({people:[...this.people],attempts:[...this.attempts]});}
  key(n){
    const who=this.U.npc(id(n));
    const born=this.ctx.generations?.s?.people?.[id(n)]?.born;
    return JSON.stringify([id(n),born??who?.name]);
  }
  list(n){return this.people.get(this.key(n))||[];}
  running(){
    const c=this.ctx;
    return !c.time.paused&&!c.time.hold&&!c.catchingUp&&!c.time.travelRun&&
      !c.lives?.inFastForward?.()&&(!c.brain?.fastForward||c.observer?.rate>1);
  }
  ready(n){
    return n?.role==='townsfolk'&&this.U.npc(n.id)===n&&n.age>=6&&n.life&&!n.life.dead&&
      !n.despawned&&!n.departed&&!n.override&&!n.carried&&!n.onBus&&!n.driving&&!n.extHidden&&
      !n.talkingToPlayer&&!n.onPhone&&!n.chatWith&&!n.tableRun&&!n.life.collapsed&&!n.life.hospital&&
      !n.life.today?.sick&&!n.life.today?.caring&&!n.life.holiday?.away&&!n.life.collecting&&
      !n.life.foodDrop&&!n.life.supportVisit&&!n._promise&&!this.ctx.justice?.isHeld?.(n.id)&&
      !this.ctx.commitments?.busy?.(n)&&!(n.needs?.stress>.85||n.needs?.energy<.18);
  }
  family(a,b){
    if(a.age<18||a.age-b.age<14)return false;
    return a.kin?.children?.includes(b.id)&&b.kin?.parents?.includes(a.id)||
      a.kin?.grandchildren?.includes(b.id)&&b.kin?.grandparents?.includes(a.id);
  }
  open(a,b){
    const ctx=this.ctx,t=this.U.now();
    return this.ready(a)&&this.ready(b)&&a!==b&&!ctx.generations?.bonds?.get?.(a,b)?.hurt&&
      [[a,b],[b,a]].every(([n,p])=>{
        const r=ctx.town.attachment?.get(n,p);
        return !(n.rel?.get(p.id)?.aff<0||ctx.minds?.avoids?.(n.id,p.id)||
          r?.spaceUntil>t||r?.noContactUntil>t||['distant','away','grieving'].includes(r?.phase));
      });
  }
  agrees(a,b,kind){
    return this.open(a,b)&&willing(a,b,kind,this.U.day(),true)&&willing(b,a,kind,this.U.day(),false);
  }
  adopt(n,idea,source,teacher,memory,story,interpretation){
    const t=this.U.now(),key=this.key(n),rows=this.list(n);
    if(rows.length>=10||rows.some(r=>r.id===idea.id))return;
    const lineage=structuredClone(source?.lineage||[]);
    if(lineage.length>=10)lineage.splice(1,1);
    lineage.push({id:n.id,name:n.name,t,memory});
    const row={...idea,teacher:teacher?.id,teacherName:teacher?.name,memory,lineage,
      story,interpretation,learned:t,practised:0,last:t,private:true};
    rows.push(row);
    this.people.set(key,rows);
    return row;
  }
  practise(n,r,cue,text){
    const day=this.U.day();
    if(this.U.dayOf(r.last)>=day)return;
    r.practised++;r.last=this.U.now();r.reflection=text;
    if(r.memory)this.ctx.town.memories?.recall(n,r.memory,{cue,text});
  }
  prepare(n,a,tray){prepare(this,n,a,tray);}
  finish(n,a,tray){finish(this,n,a,tray);}
  served(n,meal,tray){served(this,n,meal,tray);}
  observe(all){
    if(!this.running()){this.watching.clear();return;}
    const day=this.U.day();
    if(this.day!==day){
      this.day=day;
      const present=new Set(this.ctx.npcs.list.map(n=>this.key(n)));
      for(const key of this.people.keys())if(!present.has(key))this.people.delete(key);
      for(const [key,d] of this.attempts)if(d<day-7||!present.has(key))this.attempts.delete(key);
    }
    watch(this,all);
    walks(this,all);
  }
}
