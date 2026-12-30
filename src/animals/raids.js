import { adult } from '../town/circles.js';
import { DAY } from '../town/util.js';
import { checkHerd, livestock } from '../rural/husbandry.js';
import { consider, guardOffer, install, inspect, release } from './raid-response.js';

const produce={
  coop:['eggs'],allotments:['fruit','apple','pear','veg'],
  orchard:['apple','pear','fruit'],farm:['veg','potato','wheat'],vegetables:['veg','potato'],wheat:['wheat']
};
const fruit=new Set(['fruit','apple','pear']);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const result=text=>({success:false,food:0,text});
const unit={eggs:'egg',fruit:'piece of fruit',apple:'apple',pear:'pear',
  wheat:'portion of wheat',veg:'vegetable',potato:'potato',scraps:'helping of kitchen scraps'};
const near=(ctx,n,t,r)=>n?.position&&!n.inside&&!n.hidden&&!n.carried&&!n.onBus&&!n.driving&&
  distance(n.position,t)<=r&&ctx.awareness?.canSee?.(n,{position:t})!==false;
const eligible=(R,n)=>adult(n)&&!n.life?.collapsed&&!R.U.sick(n)&&!R.U.asleep(n);

export class Raids {
  constructor(ctx){this.ctx=ctx;this.load();}
  get R(){return this.ctx.town?.rural;}
  get now(){return this.ctx.time.worldSeconds;}
  serialize(){return structuredClone(this.state);}
  load(data){
    for(const id of this.pending?.keys()||[])release(this,id);
    this.pending=new Map();
    this.state=structuredClone(data||{sites:{},bins:{},events:[]});
    this.next=0;
  }
  history(){return this.state.events.slice();}
  log(t,kind,text,actor,source='local',family){
    const rows=this.state.events;
    rows.unshift({at:this.now,site:t.id,title:t.name,text,actor,source,kind});
    if(rows.length>48)rows.pop();
    this.ctx.ecologyJev?.record(family||{id:'residents_'+t.id},kind,text,t.name,source);
    if(!family)this.R.note(text,t.id,actor,source);
  }
  // A household can leave just one caddy out, after actually using pantry
  // ingredients. The contents cannot be sold, brought indoors or eaten twice.
  scraps(n){
    if(!adult(n)||!this.R?.s.started||!this.ctx.world?.W?.patios?.some(p=>p.home===n.home))return;
    const b=this.state.bins[n.home]??={};
    b.cook=n.id;
    const s=this.state.sites[n.home];
    if(!b.until&&s?.evidence&&!s.witness&&this.now-s.at<2*DAY)this.report(this.site(n.home),s,n);
    b.until=this.now+12*3600;
    if(s?.lid){
      s.lid=false;s.guard='The fastened lid';s.until=this.now+2*DAY;
      s.last=n.name+' secured the food caddy in the back garden.';
      this.log(this.site(n.home),'installed',s.last,n.id);
    }
  }
  site(id){
    const R=this.R;
    if(!R?.s.started)return;
    const bin=this.state.bins[id];
    if(bin){
      const cook=R.U.npc(bin.cook),p=this.ctx.world?.W?.patios?.find(p=>p.home===id);
      if(!p||!adult(cook)||cook.home!==id)return;
      return {id,lead:cook.id,x:p.x,z:p.z+1,kind:'garden',type:'patio',name:R.name(id)+' garden',
        items:bin.until>this.now?['scraps']:[]};
    }
    const type=R.type(id),lead=R.lead(id);
    if(!Object.hasOwn(produce,type)||!adult(R.U.npc(lead)))return;
    const {x,z}=R.location(id);
    return {id,x,z,lead,kind:type==='coop'?'coop':'garden',type,name:R.name(id),
      items:produce[type].filter(k=>R.stock(id,k)>0)};
  }
  *places(){
    if(!this.R?.s.started)return;
    for(const {id,type} of this.R.sites())if(Object.hasOwn(produce,type))yield id;
    yield* Object.keys(this.state.bins);
  }
  targets(){
    const out=[];
    for(const id of this.places()){
      const t=this.site(id),s=this.state.sites[id];
      if(!t?.items.length||s?.next>this.now)continue;
      const plot=t.type==='patio',coop=t.kind==='coop';
      const diet=coop||plot?['fox']:t.items.some(k=>fruit.has(k))?['fox','hare','deer']:['hare','deer'];
      out.push({...t,diet,food:coop?.9:plot?.13:.54,risk:s?.until>this.now?.97:s?.job?.15:.04});
    }
    return out;
  }
  witnesses(t,r){
    const R=this.R;
    return R.U.list().filter(n=>near(this.ctx,n,t,r)&&eligible(R,n)).sort((a,b)=>distance(a.position,t)-distance(b.position,t));
  }
  aborted(family,actor,target,reason){
    // A failed route leaves neither tracks at the gate nor an eyewitness.
    const t=this.site(target?.id);
    if(!t||!actor?.position||!near(this.ctx,actor,t,3))return;
    const s=this.state.sites[t.id]??={};
    if(s.next>this.now)return;
    s.next=this.now+1800;
    this.log(t,'retreat','Turned back at '+t.name+' · '+reason,actor.id,'local',family);
  }
  attempt(f,a,target){
    const {ctx,R,now}=this,t=this.site(target?.id);
    if(!t||!a||!f||ctx.animals.get(a.id)!==a||a.alive===false||a.young||a.familyId!==f.id||
        !f.members.includes(a.id)||f.species!==a.species||!ctx.ecology.families.includes(f)||
        !near(ctx,a,t,1.8)||ctx.world?.isIndoors?.(a.position.x,a.position.z))return result('Could not reach the food.');
    const item=t.items.find(k=>a.species==='fox'?k==='eggs'||k==='scraps'||fruit.has(k):
      (a.species==='deer'||a.species==='hare')&&k!=='eggs'&&k!=='scraps');
    if(!item)return result('No suitable food left at '+t.name+'.');
    const s=this.state.sites[t.id]??={};
    if(s.next>now)return result('Already checked '+t.name+'.');
    const witnesses=this.witnesses(t,7),guard=witnesses.find(n=>distance(n.position,t)<2.6);
    const byPlayer=!ctx.observer?.active&&ctx.player?.state!=='down'&&near(ctx,ctx.player,t,2.6);
    const blocked=s.until>now;
    s.next=now+3*3600;
    if(blocked||guard||byPlayer){
      const why=blocked?s.guard:guard?.name||'The player';
      const text=why+' kept the '+a.species+' out at '+t.name+'. No food lost.';
      this.log(t,'protected',text,a.id,'local',f);
      s.saved=(s.saved||0)+1;s.last=text;
      if(guard)R.U.remember(guard.id,text,{kind:'project'});
      return result(text);
    }
    // Only live farm batches are eligible. A dispatched order has already
    // moved into its own sealed bin, even before the van leaves the yard.
    if(item==='scraps')this.state.bins[t.id].until=0;
    else if(!R.take(t.id,item,1))return result('The stores were empty.');
    if(item==='eggs'){
      checkHerd(R,t.id,'coop');
      const herd=R.s.production.herds[t.id];
      herd.health=Math.max(0,(herd.health??100)-8);
    }
    const text='A '+a.species+' took one '+unit[item]+' at '+t.name+'.'+
      (item==='eggs'?' Hens unsettled, welfare '+livestock(R,t.id).welfare+'%.':'');
    this.log(t,'loss',text,a.id,'local',f);
    s.at=now;s.losses=(s.losses||0)+1;s.last=text;
    s.evidence=(item==='eggs'?'Broken eggshells and pawprints':item==='scraps'?'An overturned caddy':'Nibbled produce and tracks')+
      ' at '+t.name+'. One '+unit[item]+' missing.';
    s.witness=null;
    if(witnesses[0])this.report(t,s,witnesses[0],text);
    if(!ctx.observer?.active&&near(ctx,ctx.player,t,8))R.U.toast(text,'info');
    return {success:true,food:item==='eggs'?.42:item==='scraps'?.09:.24,text};
  }
  report(t,s,n,report=s.evidence){
    if(!report||s.witness)return;
    const R=this.R;
    s.witness=n.id;s.report=report;s.reportAt=this.now;
    if(n.id!=='player')R.U.remember(n.id,report,{kind:'project'});
    s.last=(n.id==='player'?'You':n.name)+' reported '+report[0].toLowerCase()+report.slice(1);
    this.log(t,'evidence',s.last,null,n.id==='player'?'player':'local');
  }
  update(){
    if(!this.R?.s.started||this.ctx.time.paused||this.ctx.time.hold)return;
    const now=this.now,scan=now>=this.next;
    if(!scan&&!this.pending.size)return;
    if(scan)this.next=now+90;
    for(const [id,s] of Object.entries(this.state.sites)){
      if(!scan&&!this.pending.has(id))continue;
      const t=this.site(id);
      if(!t){release(this,id);delete this.state.sites[id];continue;}
      if(s.at!=null&&!s.witness&&now-s.at<DAY*2){
        const n=this.witnesses(t,3.9)[0];
        if(n)this.report(t,s,n);
      }
      consider(this,t,s);
    }
    if(scan)for(const [id,b] of Object.entries(this.state.bins)){
      const s=this.state.sites[id];
      if(!(b.until>now||s?.until>now||now-s?.at<DAY*2))delete this.state.bins[id];
    }
  }
  needsBoard(site){
    const s=this.state.sites[site];
    return s?.job==='brace'&&s.deadline>=this.now&&s.owner===this.R.lead(site)&&!!this.site(site)&&this.R.balance(site)>=6.5;
  }
  offer(site,n){return guardOffer(this,site,n);}
  install(site,n,job,plan,step){return install(this,site,n,job,plan,step);}
  inspect(site){return inspect(this,site);}
}
