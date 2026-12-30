import { clamp, money } from './util.js';

const harms={
  arrears:'Our household fell behind on bills.',short:'My pay came up short.',
  refusal:'Our workplace turned down a pay request.',strike:'I took unpaid strike action.',
  jobLoss:'I lost my job.',closure:'My workplace closed.',hours:'Our opening hours were cut.',
  petition:'There was a joint pay request at work.',backpay:'I received back pay.',
  payRise:'Our workplace agreed a pay rise.',award:'Our workplace paid a bonus.'
};
const tradeIssues=['refusal','strike','jobLoss','closure','hours','petition','payRise','award'];
const work=['short','refusal','strike','jobLoss','petition'];
export const eligible=n=>n&&n.age>=18&&!n.life?.dead&&!n.despawned&&n.role!=='story';
const labels={'publicPay:raise':'council wage supplement','publicPay:cut':'council pay restraint','rent:cap':'household rent bill','pay:floor':'gross wages','tax:cut':'household council tax','tax:levy':'rental levy'};

export class Priorities {
  constructor(T){
    this.T=T;this.U=T.U;
    const bus=this.U.ctx.bus;
    const on=(event,fn)=>bus.on(event,e=>{if(e&&!e.sim)fn(e);});
    on('econ:arrears',e=>this.note(e.members,'arrears'));
    on('econ:wagesShort',e=>this.note([e.npc],'short'));
    on('econ:backpay',e=>this.note([e.npc],'backpay'));
    on('econ:trade',e=>{
      if(tradeIssues.includes(e.kind))this.note(e.ids,e.kind);
    });
    on('econ:impact',e=>this.impact(e));
  }
  get state(){return this.T.council.state;}
  note(ids,kind){
    for(const id of ids||[]){
      const n=this.U.npc(id);if(!eligible(n))continue;
      const rows=this.state.notes[id]??=[];
      const last=rows.at(-1),day=this.U.day();
      if(last?.kind===kind&&day===last.day)continue;
      rows.push({day,kind});if(rows.length>10)rows.shift();
    }
  }
  impact({pid,ids,amount}){
    if(!Number.isFinite(amount)||!amount||!labels[pid])return;
    const m=this.T.election.mayorRec,day=this.U.day();
    for(const id of ids){
      if(!eligible(this.U.npc(id)))continue;
      const byIssue=this.state.effects[id]??={};
      let item=byIssue[pid];
      if(!item||item.since!==m?.since||item.by!==m?.npcId)
        item=byIssue[pid]={by:m?.npcId,since:m?.since,pence:0};
      item.pence+=Math.round(amount*100);item.day=day;
    }
  }
  record(n){
    const m=this.T.election.mayorRec;
    return Object.entries(this.state.effects[n.id]||{}).filter(([,x])=>
      x.by===m?.npcId&&x.since===m?.since&&x.pence).map(([pid,x])=>{
      const value=x.pence/100;
      const label=pid==='rent:cap'&&value<0?'rental income (estimated)':labels[pid];
      return {pid,value,text:label+' · '+(value>0?'+':'−')+money(Math.abs(value))+' in my budget'};
    });
  }
  profile(n){
    const U=this.U,f=U.ctx.econ?.civic?.(n)||{},day=U.day();
    const rows=(this.state.notes[n.id]||[]).filter(r=>day>=r.day&&day-r.day<56);
    const weight=kinds=>Math.min(1,rows.reduce((v,r)=>v+(kinds.includes(r.kind)?1-(day-r.day)/56:0),0));
    const atRisk=f.behind>0||f.days!=null&&f.days<3;
    const squeezed=atRisk?1:f.days!=null&&f.days<8 ? 0.45:0;
    const strain=weight(['arrears','jobLoss','short']);
    const labour=weight(work)*(1-.6*weight(['backpay','payRise','award']));
    const values=this.T.society?.thoughts?.strength(n.id,'solidarity')||0;
    const care=clamp(values+(U.has(n,['kind','generous']) ? 0.3:0));
    const cost=U.has(n,['frugal','careful']) ? 0.16:0;
    const owner=f.properties>0,low=f.basePay>0&&f.basePay<12.5;
    const stakes={
      'publicPay:cut':f.publicWorker?-.9:cost-care*.3,
      'publicPay:raise':f.publicWorker ? .8:care*.3-cost,
      'rent:cap':(f.rent ? 0.08+squeezed*.53+Math.min(.3,(f.rentRise||0)*.12)+strain*.25:0)+care*.24-(owner ? 0.85:0),
      'tax:levy':care*.42+strain*.18+(f.behind>0 ? 0.14:0)-(owner ? 0.95:0),
      'tax:cut':cost+squeezed*.32+(owner ? 0.42:0)-care*.14,
      'pay:floor':(low ? 0.3+.26*squeezed+Math.min(.2,Math.max(0,f.gap||0)/35):0)+labour*.37+care*.3-(f.shop ? 0.6:0),
      'rates:cut':(f.shop ? 0.22:0)+weight(['closure','hours'])*.45,
      'rates:raise':-(f.shop ? 0.2:0)-weight(['closure','hours'])*.4,
    };
    const effects=this.record(n);
    for(const {pid,value} of effects)stakes[pid]=(stakes[pid]||0)+clamp(value/100,-.32,.32);
    const ranked=Object.entries(stakes).filter(([pid])=>!pid.startsWith('publicPay:')).sort((a,b)=>b[1]-a[1]);
    const why=pid=>{
      if(pid==='pay:floor'){
        const issue=rows.slice().reverse().find(r=>work.includes(r.kind));
        if(issue)return harms[issue.kind];
        if(low)return 'My own job starts below £12.50 an hour.';
      }
      if(pid==='rent:cap'&&f.rent){
        if(f.behind)return 'We have fallen behind on household bills.';
        if(f.rentRise>0)return 'Higher prices have pushed up the going rent.';
        if(squeezed)return 'We have little left to cover the next few bills.';
      }
      if(pid==='tax:cut'&&owner)return 'I let a home here and want to keep local taxes low.';
      if(pid==='tax:cut')return 'A pound a day adds up on the council tax bill.';
      if(pid==='rates:cut')return f.shop?'I know what it costs to run a business here.':'I have seen trade suffer at work.';
      return 'I want neighbours to be able to afford to stay here.';
    };
    const [lead,score]=ranked[0];
    return {stakes,ranked,lead,score,why,effects,
      memories:rows.slice(-3).map(r=>'Day '+r.day+' · '+harms[r.kind]),
      facts:{...f,solidarity:care}};
  }
}
