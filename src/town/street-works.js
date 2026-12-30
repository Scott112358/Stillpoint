import { boardReview, canHost, requestSite } from './art-boards.js';
import { streetTitle } from './street-catalogue.js';
import { participation } from './street-works-use.js';
import { bids, crafts, cost, dedication, label, opinion, review, roll, theme, attachment } from './street-works-ideas.js';

const actions={move:'Move',build:'Build',protect:'Preserve',remove:'Remove',restore:'Restore',adopt:'Look after'};
function steps(p){
  const {kind:k,action}=p,c=crafts[k];
  if(p.mount==='board'){
    if(action==='build')return [['erect the art board',c[2]],[c[3],c[4]]];
    if(action==='remove')return [['take down the art board',4]];
    if(action==='move')return [['move and refit the board',5]];
    if(action==='restore')return [['restore the art board',6]];
  }
  switch(action){
    case 'build':return [[c[1],c[2]],[c[3],c[4]]];
    case 'protect':return [['seal the artwork',4]];
    case 'remove':return k==='graffiti'?[['wash the wall',3]]:[['clear the site',4]];
    case 'restore':return [['repair the '+label(k),6]];
    case 'adopt':return [['take on its care',0]];
  }
}
function title(p){
  if(p.mount==='board'){
    const action=p.action==='adopt'||p.action==='protect'?'Preserve in place':actions[p.action];
    return action+' · '+(p.art||'art board')+(p.site?' to '+p.site.address:'');
  }
  return actions[p.action]+' · '+label(p.kind)+(p.dedication?' for '+p.dedication:'');
}
const turn=p=>steps(p)[p.partners.length];
const worked=(p,n)=>p.partners.some(a=>a.id===n.id);
const merge=(a,b)=>a===b?a:'mixed';
const ready=(S,n)=>S.available(n)&&!n.override&&!n.talkingToPlayer;

// Each area has one live campaign. The host consents by proposing the work.
// Other residents can vote against it, back it without paying, or volunteer.
export class StreetWorks {
  constructor(S){this.S=S;this.U=S.U;}
  get state(){return this.S.s.works??={};}
  view(d){
    const p=this.S.s.works?.[d.id]?.plan;
    if(!p)return [];
    const detail=p.site&&!p.accepted?'Waiting for '+p.site.name+' to agree':
      p.votes?p.votes+' · '+p.partners.length+'/'+steps(p).length+
      ' jobs done · £'+turn(p)[1]+' to '+turn(p)[0]:'Waiting for neighbours to vote';
    return [{home:p.home,title:title(p),detail:p.name+' · '+detail+' · closes day '+p.close}];
  }
  tick(day,hour){
    if(hour<9||hour>20)return;
    const S=this.S,areas=S.areas();
    for(const [i,d] of areas.entries()){
      if(9+(i*5+day*7)%12!==hour)continue;
      const st=this.state[d.id]??={};
      if(st.last===day)continue;
      st.last=day;
      participation(S,d,day,hour);
      const locals=S.people(d),p=st.plan;
      if(!p){
        const hosts=locals.filter(n=>ready(S,n));
        if(!hosts.length)continue;
        const issues=S.all(d).filter(a=>this.due(a,day)&&(a.mount==='board'||hosts.some(n=>n.home===a.home)))
          .sort((a,b)=>this.priority(b,day)-this.priority(a,day));
        if(issues.length){
          const item=issues[0],board=item.mount==='board';
          const group=board?hosts:hosts.filter(n=>n.home===item.home);
          const host=(!board&&group.find(n=>n.id===item.keeper))||group[roll(S,item.id,day)%group.length];
          this.consult(d,st,host,item);
        }else if(day>=(st.next||0)&&locals.length>=2){
          const sites=hosts.filter(n=>S.canPlace(n.home,'books'));
          if(sites.length)this.consult(d,st,sites[roll(S,d.id,day)%sites.length]);
        }
        continue;
      }
      if(day>p.close||!this.valid(d,st,p)){
        this.close(st,p,'The proposal lapsed. '+p.partners.length+' jobs had been paid for.');
      }else if(p.site&&!p.accepted)requestSite(this,d,st,p);
      else if(!p.votes)this.poll(d,st,p,locals);
      else this.seek(d,st,p,locals);
    }
  }
  due(a,day){
    if(a.group!=='public'&&a.kind!=='graffiti')return false;
    const fresh=a.kind==='graffiti'&&!a.protected;
    if(day-(a.reviewed??-100)<(fresh?3:6))return false;
    const keeper=this.U.npc(a.keeper);
    const caredFor=this.S.valid(keeper,a.mount==='board'?keeper?.home:a.home)&&
      (a.mount!=='board'||this.S.area(keeper.home)===this.S.area(a.home));
    return fresh||a.condition<67||!caredFor||day-(a.reviewed??a.day)>=(a.mount==='board'?14:21);
  }
  priority(a,day){
    return (a.kind==='graffiti'&&!a.protected?60:0)+day-(a.reviewed??a.day)+100-a.condition;
  }
  valid(d,st,p){
    const S=this.S,item=p.target&&S.get(p.target);
    const from=p.proposerHome||p.home;
    if(st.plan!==p||this.state[d.id]!==st||S.area(p.home)?.id!==d.id||S.area(from)?.id!==d.id||
      !S.valid(this.U.npc(p.host),from))return false;
    if(!p.target)return S.canPlace(p.home,p.kind);
    return item?.home===p.home&&item.kind===p.kind&&!!item.protected===p.protected&&
      item.mount===p.mount&&(p.action!=='move'||canHost(S,d,item,p.site));
  }
  consult(d,st,n,item){
    const S=this.S,U=this.U,day=U.day(),home=item?.home||n.home,proposerHome=n.home;
    let options,fallback,sites;
    const board=item?.mount==='board';
    if(board)({options,fallback,sites}=boardReview(S,d,n,item));
    else if(item)({options,fallback}=review(S,d,n,item));
    else{
      const list=bids(S,d,n,day);
      if(!list.length)return;
      options={leave:'Offer no site this time'};
      for(const {k} of list){
        const desc=k==='mural'&&S.mount(home,k)==='board'?'erect and paint an art board':label(k);
        options[k]=desc+' (£'+cost(k)+' between neighbours)';
      }
      // As frontages fill, local enthusiasm has to outweigh the upkeep.
      // Leave the full slate of affordable proposals available to the model.
      const existing=S.all(d).filter(i=>i.group==='public').length;
      const bar=32+roll(S,day,d.id,'interest')*.43+existing*6;
      fallback=list[0].merit>bar?list[0].k:'leave';
      st.next=day+3;
    }
    const details={street:d.name,identity:d.identity,pressure:d.pressure,address:U.placeName(home),
      existing:S.all(d).filter(i=>i.group==='public').map(i=>label(i.kind)),dedication:dedication(S,n),
      subject:item&&{kind:board?streetTitle(item):label(item.kind),artist:item.name,day:item.day,condition:item.condition,
        protected:item.protected,deliberatePainting:item.painted,priorKeeper:item.keeperName,related:attachment(n,item)}};
    S.choose(n,'streetProposal',board?'What would you nominate for this neighbourhood art board? Consider the site and the painting.':
      item?'What should your street do with this work at your address?':
      'Would you offer your frontage for a shared project? Consider noise, neighbours and costs. A vote follows.',
      options,fallback,details,(key,source)=>{
        if(st.plan||this.state[d.id]!==st||!S.valid(n,proposerHome)||!ready(S,n)||!Object.hasOwn(options,key))return false;
        if(item&&(S.get(item.id)!==item||item.home!==home))return false;
        const site=sites?.[key];
        if(site&&!canHost(S,d,item,site))return false;
        if(key==='leave'){
          if(item)S.change(item,{reviewed:day});
          return;
        }
        if(!item&&!S.canPlace(home,key))return;
        const kind=item?.kind||key;
        const p=st.plan={host:n.id,name:n.name,home,proposerHome,kind,action:site?'move':item?key:'build',source,
          mount:item?item.mount:kind==='mural'?S.mount(home,kind):undefined,
          art:board?streetTitle(item).replace(/^preserved /,''):undefined,site,accepted:site?.id===n.id,
          target:item?.id,protected:!!item?.protected,day,close:day+7,partners:[],asked:{},
          dedication:item?.dedication||(kind==='memorial'?details.dedication:undefined)};
        if(item)S.change(item,{reviewed:day});
        S.record(home,n,source,n.name+' proposed “'+title(p)+'” in '+d.name+'.',item);
      });
  }
  close(st,p,why,witnesses=[]){
    const S=this.S,n=this.U.npc(p.host);
    delete st.plan;
    st.next=this.U.day()+4;
    const host=S.valid(n,p.proposerHome||p.home)?n:null;
    const affected=host?witnesses:p.partners.map(x=>x.id);
    S.record(p.home,host,host?p.source:'world',title(p)+' · '+why,p.target?S.get(p.target):undefined,affected);
  }
  poll(d,st,p,locals){
    const S=this.S,U=this.U,item=p.target?S.get(p.target):undefined;
    const panel=locals.filter(n=>n.id!==p.host&&ready(S,n))
      .sort((a,b)=>roll(S,p.day,a.id)-roll(S,p.day,b.id)).slice(0,6);
    if(!panel.length)return;
    const n=panel[0],position=other=>opinion(S,d,other,p,item);
    S.choose(n,'streetVote','Should the street accept this offer? A yes vote does not commit any money.',
      {yes:'Back it',no:'Object',pass:'Abstain'},position(n)>0?'yes':'no',
      {proposed:title(p),host:p.name,street:d.name,price:steps(p).reduce((s,j)=>s+j[1],0),
        condition:item?.condition,artwork:item?.painted,protected:item?.protected,related:attachment(n,item)},
      (key,source)=>{
        if(!this.valid(d,st,p)||p.votes||!ready(S,n)||S.area(n.home)?.id!==d.id)return;
        const support=[p.host],against=[];
        for(const m of panel){
          if(!S.valid(m,m.home)||S.area(m.home)?.id!==d.id)continue;
          const vote=m===n?key:position(m)>0?'yes':'no';
          if(vote==='yes')support.push(m.id);
          if(vote==='no')against.push(m.id);
        }
        p.votes=support.length+' in favour, '+against.length+' against';
        p.support=support;
        const ballot=panel.length>1?merge(source,'local'):source;
        p.via=merge(p.via||p.source,ballot);
        if(source==='model')p.source=source;
        const ids=[...support.slice(1),...against];
        if(support.length<2||support.length<=against.length)return this.close(st,p,'No agreement · '+p.votes,ids);
        S.record(p.home,n,ballot,title(p)+' · '+p.votes+'.',item,ids.filter(id=>id!==n.id).concat(p.host));
        if(!turn(p)[1])this.finish(d,st,p,this.U.npc(p.host));
      });
  }
  seek(d,st,p,locals){
    const S=this.S,U=this.U,day=U.day(),[job,fee]=turn(p),index=p.partners.length;
    const donors=locals.filter(n=>p.support.includes(n.id)&&!worked(p,n)&&ready(S,n)&&
      !p.asked[n.id]&&U.balance(n.id)>=fee);
    if(!donors.length){p.asked={};return;}
    const n=donors[roll(S,d.id,day)%donors.length];
    p.asked[n.id]=day;
    const afford=U.balance(n.id)>fee+(U.has(n,'frugal')?120:35);
    const keen=opinion(S,d,n,p,p.target?S.get(p.target):undefined)>0||n.id===p.host;
    S.choose(n,'streetSponsor','Pay a local supplier for this particular job? Earlier jobs are already paid for.',
      {pay:'Spend £'+fee+' to '+job,pass:'Keep my money'},afford&&keen?'pay':'pass',
      {work:title(p),street:d.name,host:p.name,balance:U.balance(n.id),backedBy:p.partners.map(x=>x.name)},
      (key,source)=>{
        if(key!=='pay'||!this.valid(d,st,p)||p.partners.length!==index||worked(p,n)||!ready(S,n)||
          !S.valid(n,n.home)||S.area(n.home)?.id!==d.id||U.balance(n.id)<fee)return;
        const fitting=p.mount==='board'&&(p.action==='move'||p.action==='remove'||p.action==='build'&&!index);
        if(!S.pay(n,fee,'Street project · '+job,fitting?'board':p.kind))return;
        p.partners.push({id:n.id,name:n.name,paid:fee,day,job,source,shop:S.s.orders[0]?.shop});
        p.via=merge(p.via||p.source,source);
        p.asked={};
        if(source==='model')p.source=source;
        const line=n.name+' paid £'+fee+' to '+job+' in '+d.name+'.';
        if(!turn(p))this.finish(d,st,p,n,line);
        else S.record(p.home,n,source,line,undefined,[p.host]);
      });
  }
  finish(d,st,p,n,line=''){
    const S=this.S,U=this.U,day=U.day(),host=U.npc(p.site?.id||p.host);
    let a=p.target?S.get(p.target):undefined;
    const former=a?.keeper!==host.id?a?.keeperName:null;
    const care={keeper:host.id,keeperName:host.name,reviewed:day,tended:day};
    if(p.action==='build'){
      a=S.add(p.home,p.kind,host,roll(S,p.home,p.day,p.kind)%6,p.source,
        {...care,via:p.via,partners:p.partners,dedication:p.dedication});
    }else if(p.action==='move'){
      S.moveBoard(a,p.site.home);
      S.change(a,{...care,originalHome:a.originalHome||p.home,movedFrom:p.home,movedDay:day,
        moves:(a.moves||0)+1,moveSponsor:p.partners[0]});
    }else if(p.action==='remove')S.remove(a);
    else if(p.action==='protect')S.change(a,{...care,protected:true,keptSince:day,condition:100,
      partners:[...(a.partners||[]),...p.partners]});
    else if(p.action==='restore')S.change(a,{...care,condition:100,restored:(a.restored||0)+1});
    else S.change(a,care);
    delete st.plan;
    st.next=day+5;
    if(p.action!=='remove'){
      const changes=[...(a.milestones||[]),{day,action:p.action,keeper:host.name,via:p.via||p.source,
        ...(p.site?{from:p.home,to:p.site.home,paidBy:p.partners[0].name}:{})}];
      if(changes.length>12)changes.splice(1,1);
      S.change(a,{milestones:changes,via:p.via||p.source});
    }
    const succession=former&&p.action!=='remove'?
      ' '+host.name+' took over from '+former+'.':'';
    const witnesses=p.support.filter(id=>id!==n.id&&S.valid(U.npc(id),U.npc(id)?.home));
    if(p.site&&!witnesses.includes(host.id)&&host.id!==n.id)witnesses.push(host.id);
    const first=U.npc(p.partners[0]?.id);
    if(p.partners.length===2&&S.valid(first,first?.home))U.bond(first.id,n.id,2);
    S.T.districts?.signal?.(d.id,p.action==='remove'?'help':theme(p.kind));
    S.record(p.home,n,p.via||p.source,(line?line+' ':'')+'Completed in '+d.name+' · '+title(p)+'.'+succession,a,witnesses);
  }
}
