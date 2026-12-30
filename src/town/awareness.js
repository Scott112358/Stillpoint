import { villageText } from '../core/village-name.js';
import { railStops } from '../core/rail-line.js';
import { ITEMS } from '../player/needs.js';
import { open, purchases } from './agency-commerce.js';
import { share, spoken, snack } from './favours.js';

const radius=9;
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p.z);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const round=d=>Math.round(d*10)/10;
const here=(ctx,n)=>{
  const p=n?.position;
  if(!valid(p))return null;
  const physical=ctx.world?.isIndoors?.(p.x,p.z,p.y);
  if(n===ctx.player)return physical||(ctx.world?.isIndoors?null:ctx.world?.playerIndoors)||null;
  return n.inside&&n.at?n.at:physical||null;
};
function location(ctx,n,room){
  if(n.driving)return 'driving';
  if(n.onBus)return 'on the bus';
  if(room)return name(ctx,room);
  const p=ctx.layout?.placePos?.(n.at);
  return valid(p)&&valid(n.position)&&distance(p,n.position)<=radius?name(ctx,n.at):'outdoors';
}
const present=n=>n&&!n.despawned&&!n.life?.dead&&!n.hidden&&!n.extHidden&&!n.carried&&!n.onBus&&!n.driving&&valid(n.position);
const name=(ctx,id)=>villageText(ctx.layout?.place?.(id)?.name||ctx.world?.enterables?.find(p=>p.id===id)?.name||id);
const clock=h=>[Math.floor(h)%24,Math.round(h*60)%60].map(x=>String(x).padStart(2,'0')).join(':');
function block(ctx,b){
  if(!b)return null;
  const act=b.act?.startsWith?.('errand/')?'shopping errand':b.act?.startsWith?.('return/')?'returning from an errand':
    b.act?.includes?.('/')||b.act==='agency'?b.kind:b.act||b.kind;
  return {act:act||'free time',place:name(ctx,b.place),start:b.s,end:b.e};
}

// Clip a line segment to each solid footprint from the world's spatial grid.
// Low furniture is visible over, floors, walls and closed doors are not.
function clear(ctx,p,q,boxes,fixture){
  if(Math.abs((p.y||0)-(q.y||0))>1.45)return false;
  if(boxes){
    for(const c of boxes){
      if(c.walkable||c.h<1.25||fixture!=null&&c.furn===fixture)continue;
      let lo=.015,hi=.985;
      for(const [key,min,max] of [['x',c.minX,c.maxX],['z',c.minZ,c.maxZ]]){
        const d=q[key]-p[key];
        if(!d){if(p[key]<min||p[key]>max)hi=-1;continue;}
        const a=(min-p[key])/d,b=(max-p[key])/d;
        lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      }
      if(lo<=hi)return false;
    }
  }else if(ctx.world?.blocked){
    const count=Math.ceil(distance(p,q)*6);
    for(let i=1;i<count;i++)if(ctx.world.blocked(p.x+(q.x-p.x)*i/count,p.z+(q.z-p.z)*i/count,0))return false;
  }
  return true;
}

function bag(ctx,n){
  if(!n.pocket)ctx.trade?.contents?.(n);
  const seen=new Map();
  for(const it of n.pocket||[]){
    if(it.revealing||it.owner&&it.owner!==n.id||!Object.hasOwn(ITEMS,it.id)||!(it.qty==null||it.qty>0))continue;
    const r=seen.get(it.id)||{id:it.id,name:ITEMS[it.id].name,qty:0,reserved:0};
    r.qty+=it.qty||1;
    if(it.commitment)r.reserved+=it.qty||1;
    seen.set(it.id,r);
  }
  return [...seen.values()];
}

// Static points are indexed once. Stock, occupancy, positions and availability
// are always checked at observation time, never read from a saved copy.
function points(ctx){
  const cells=new Map();
  function add(p,id,label,kind,room=null){
    if(!valid(p))return;
    const key=Math.floor(p.x/radius)+','+Math.floor(p.z/radius);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({p,id,name:label,kind,room});
  }
  for(const p of ctx.world?.enterables||[])if(p.id!=='home')add(p.door,p.id,p.name,'entrance');
  for(const p of ctx.layout?.OUTDOOR_PLACES||[])add(p.center,p.id,p.name,p.type);
  for(const p of ctx.layout?.BUS_STOPS||[])add(p,p.id,p.name||'Bus stop','bus');
  for(const p of railStops)add(p,p.id,p.name+' tram stop','tram');
  for(const [i,p] of (ctx.furniture?.seats||[]).entries())add(p,'seat-'+i,
    p.kind==='parkbench'||p.kind==='busstop'?'Bench':'Seat','seat',p.place||null);
  return cells;
}
function nearby(ctx,n,cells,room,boxes,cash){
  if(!present(n))return [];
  const p=n.position,x=Math.floor(p.x/radius),z=Math.floor(p.z/radius);
  const rows=[],ids=new Set();
  let occupied;
  const add=(id,label,kind,d,actions)=>{
    if(ids.has(id))return;
    ids.add(id);
    const offers=[];
    if(Object.hasOwn(ctx.econ?.shops||{},id)){
      const served=!ctx.staffing?.isDesk?.(id)||ctx.staffing.present(id).length>0;
      actions=!open(ctx,id)||ctx.npcs?.fireClosed?.(id)?['Closed']:room!==id?['Enter']:!served?['No one at the till']:['Browse'];
      if(room===id&&actions[0]==='Browse'){
        for(const buy of purchases(ctx,[id],cash))offers.push({id:buy.item,name:ITEMS[buy.item].name,price:buy.amount,stock:ctx.econ.stock(id,buy.item)});
        if(offers.length)actions.push('Buy');
      }
    }
    rows.push({id,name:label,kind,metres:round(d),actions,offers});
  };
  if(room)add(room,name(ctx,room),'inside',0,['Leave']);
  for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
    for(const a of cells.get(i+','+j)||[]){
      if(a.room!==room||distance(p,a.p)>radius||!clear(ctx,p,a.p,boxes))continue;
      let actions=['Visit'];
      if(a.kind==='tram'||a.kind==='bus')actions=['Wait for transport'];
      if(a.kind==='woodland')actions=['Read the gate register'];
      if(a.kind==='seat'){
        if(!occupied){
          occupied=[];
          for(const q of ctx.npcs?.list||[]){
            if(valid(q.spot))occupied.push(q.spot);
            if(valid(q.bench))occupied.push(q.bench);
            if(q.animMode==='sit'&&valid(q.position))occupied.push(q.position);
          }
        }
        if(occupied.some(s=>distance(s,a.p)<.46))continue;
        actions=['Sit'];
      }
      add(a.id,villageText(a.name),a.kind,distance(p,a.p),actions);
    }
  }
  rows.sort((a,b)=>a.metres-b.metres);
  let seats=0;
  return rows.filter(r=>r.kind!=='seat'||++seats<=2).slice(0,6);
}

export class Awareness {
  constructor(ctx){this.ctx=ctx;}
  room(n){return here(this.ctx,n);}
  share(a,b){return share(this,a,b);}
  spoken(speaker,other,event){return spoken(this,speaker,other,event);}
  snack(n,r){return snack(this.ctx,n,r);}
  // A fleeting event needs attention as well as a clear line. Hearing a
  // commotion never identifies its cause or the faces involved.
  sense(n,target,{sight=9,detail=4,hearing=0,boxes,peripheral=1.8}={}){
    const ctx=this.ctx,t=ctx.time;
    if(t.paused||t.hold||!present(n)||!present(target)||n===target||
      n.departed||n.life?.hospital||n.life?.collapsed||n.life?.holiday?.away||
      n.animMode==='sleep'||n.plan?.some(b=>b.kind==='sleep'&&b.s<=t.hour&&t.hour<b.e))return null;
    const p=n.position,q=target.position,d=distance(p,q);
    if(d>Math.max(sight,hearing)||Math.abs((p.y||0)-(q.y||0))>1.45)return null;
    const room=here(ctx,n);
    if(room!==here(ctx,target))return null;
    const storm=!room&&ctx.world?.weather==='storm';
    const visibility=(!room&&(t.hour<6||t.hour>=21)?.72:1)*(storm?.7:1);
    const clearView=clear(ctx,p,q,boxes||ctx.world?.nearColliders?.(p.x,p.z,d+.2));
    const facing=Number.isFinite(n.yaw)&&n!==ctx.player&&d>peripheral?
      (Math.sin(n.yaw)*(q.x-p.x)+Math.cos(n.yaw)*(q.z-p.z))/d:1;
    if(sight>0&&clearView&&d<=sight*visibility&&facing>-.35){
      const distracted=n.chatWith||n.talkingToPlayer||n.animMode==='read'||n.needs?.energy<.2;
      return d<=detail*visibility*(distracted?.65:1)&&facing>=0?'seen':'glimpse';
    }
    return hearing>0&&d<=hearing*(clearView?1:.35)*(storm?.65:1)?'heard':null;
  }
  // A visible event in a street may be further away than a conversation.
  canSeePoint(n,p,boxes){
    return present(n)&&!here(this.ctx,n)&&clear(this.ctx,n.position,p,boxes);
  }
  canSee(n,other,boxes,range=radius){
    if(n===other||!present(n)||!present(other)||distance(n.position,other.position)>range)return false;
    const ctx=this.ctx,p=n.position;
    return here(ctx,n)===here(ctx,other)&&clear(ctx,p,other.position,boxes||ctx.world?.nearColliders?.(p.x,p.z,range));
  }
  clearFixture(n,m,fixture,boxes){
    return clear(this.ctx,n.position,fixture,boxes,fixture.id)&&clear(this.ctx,m.position,fixture,boxes,fixture.id);
  }
  snapshot(n){
    const ctx=this.ctx;
    if(typeof n==='string')n=ctx.npcs.get(n);
    if(!n)return null;
    const p=n.position,room=here(ctx,n),hour=ctx.time.hour;
    const cash=ctx.econ?.account?.(n.id)?.balance??0;
    const boxes=present(n)?ctx.world?.nearColliders?.(p.x,p.z,radius):null;
    const people=[];
    if(present(n))for(const m of [...(ctx.npcs?.list||[]),ctx.player]){
      if(!this.canSee(n,m,boxes))continue;
      people.push({id:m===ctx.player?'player':m.id,name:m===ctx.player?'the player':
        n.rel?.has?.(m.id)||m.chatWith===n?m.name:'another resident',metres:round(distance(p,m.position))});
    }
    people.sort((a,b)=>a.metres-b.metres);
    const r=ctx.town?.agency?.of?.(n.id),plan=r?.plan;
    const history=ctx.commitments?.history?.(n)||[];
    const recent=(r?.log||[]).filter(x=>x.outcome==='done'||['done','failed','effect','joint','group'].includes(x.type))
      .map(x=>({at:x.t,text:x.text,status:x.outcome||x.type}));
    const agreements=[];
    const participant=id=>id==='player'?'the player':ctx.npcs.get(id)?.name||'another resident';
    for(const h of history){
      const {status,summary,reason,deadline,spent}=h;
      const parties=participant(h.npc)+' for '+participant(h.requester);
      if(status==='done'&&reason)recent.push({at:h.updated,text:reason,status});
      else if(['done','cancelled','expired','failed','declined'].includes(status))
        recent.push({at:h.updated,text:[parties,summary,reason].filter(Boolean).join(' · '),status});
      else agreements.push({status,summary,reason,deadline,parties,spent});
    }
    const now=ctx.lives?.currentBlock?.(n)||n.plan?.find(b=>b.s<=hour&&b.e>hour);
    const next=n.plan?.filter(b=>b.s>hour).sort((a,b)=>a.s-b.s)[0];
    const needs={};
    for(const k of ['hunger','energy','stress','social'])if(Number.isFinite(n.needs?.[k]))needs[k]=Math.round(n.needs[k]*100)/100;
    return {place:location(ctx,n,room),inside:room,
      now:block(ctx,now),next:block(ctx,next),carrying:bag(ctx,n),cash,needs,people:people.slice(0,6),
      nearby:nearby(ctx,n,this.cells??=points(ctx),room,boxes,cash),agreements,
      plan:plan?{goal:plan.goal,status:plan.status,reason:plan.block||plan.wait||plan.motive}:null,
      recent:recent.sort((a,b)=>b.at-a.at).slice(0,4)};
  }
  describe(n){
    const s=this.snapshot(n);if(!s)return '';
    const {now,next}=s;
    return [
      (s.inside?'Inside ':'Location · ')+s.place+(now?'. Scheduled for '+now.act:'')+(next?'. Then '+next.act+(next.place?' at '+next.place:'')+' '+clock(next.start):''),
      ...s.agreements.slice(0,2).map(a=>'Agreement ('+a.status+') '+a.parties+' · '+a.summary+' '+(a.reason||'')),
      'Own funds £'+s.cash.toFixed(2)+', carrying '+(s.carrying.map(i=>i.qty+' × '+i.name+(i.reserved?' ('+i.reserved+' promised)':'')).join(', ')||'no goods'),
      'Needs (0–1) '+Object.entries(s.needs).map(([k,v])=>k+' '+v).join(', '),
      s.people.length?'In sight '+s.people.map(p=>p.name).join(', '):'',
      ...s.nearby.slice(0,3).map(p=>p.name+' · '+p.actions.join('/')+
        (p.offers.length?' '+p.offers.map(o=>o.name+' £'+o.price.toFixed(2)).join(', '):'')),
      s.plan?'Plan ('+s.plan.status+') '+s.plan.goal:'',
      ...s.recent.slice(0,2).map(a=>a.status+' · '+a.text)
    ].filter(Boolean).join('. ').slice(0,950);
  }
}
