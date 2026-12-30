import { market, relative } from './move-options.js';
import { homePlaces } from './roster.js';
import { housing, reviewRisk, saving, shelter } from './housing.js';

const ids=list=>list.map(n=>n.id);
const names=list=>list.map(n=>n.name).join(', ');

export function createMoves(G){
  const {ctx}=G;
  const stays=()=>G.s.stays||[];
  const history=()=>G.s.moves||[];
  const guest=id=>stays().find(s=>s.ids.includes(id));
  const reserved=h=>stays().some(s=>s.returnHome===h);
  const busy=h=>reserved(h)||stays().some(s=>s.to===h);
  const address=h=>ctx.layout.place?.(h)?.name||h;
  const pending=new WeakMap();
  function fact(id){
    const n=G.get(id);
    if(!n)return '';
    if(shelter(n.home))return n.home==='park'?'You are homeless, sleeping rough in '+address(n.home)+'.':
      'You are in temporary accommodation at '+address(n.home)+' while looking for a permanent home.';
    const target=saving(G,id);
    const ready=target&&ctx.econ.account?.(id)?.balance>=target;
    const goal=target?(ready?'You can cover':'You are saving towards')+' a £'+target.toFixed(2)+' deposit, subject to affordability and the owner agreeing. ':'';
    const s=stays().find(x=>x.to===n.home);
    if(s)return 'Temporary guests at '+address(s.to)+' include '+names(s.ids.map(G.get).filter(Boolean))+
      '. They plan to move to '+address(s.returnHome)+' on day '+s.until+'.';
    const d=G.s.people[id];
    if(!d?.previousHome)return goal;
    return goal+'Current home is '+address(n.home)+'. Previous address was '+address(d.previousHome)+'.';
  }
  function move(movers,babies,from,to,kind,source,reason,sale,stay,terms={}){
    const hosts=G.people().filter(x=>x.home===to);
    if(G.s.risk&&!G.people().some(n=>n.home===from&&!movers.includes(n)))delete G.s.risk[from];
    for(const n of movers){
      n.home=to;
      const d=G.person(n);
      d.previousHome=from;d.lastMove=G.day;
    }
    for(const b of babies){
      b.home=to;b.assigned=null;
      const today=G.get(b.guardian)?.life?.today;
      if(today?.youngCare?.home===from)today.youngCare.home=to;
    }
    // Lose old flatmate links in both directions, leaving kinship intact.
    for(const n of G.people())if(n.home===to||n.home===from)
      n.kin.flatmates=n.kin.flatmates.filter(id=>G.get(id)?.home===n.home);
    for(const x of hosts)for(const y of movers){
      if(x.age<18||y.age<18||relative(x,y)||relative(y,x))continue;
      for(const [a,b] of [[x,y],[y,x]])if(!a.kin.flatmates.includes(b.id))a.kin.flatmates.push(b.id);
    }
    G.sync();
    // Keep booked shifts, lessons and appointments. Replace home blocks by
    // identity so a resident already walking to the old door changes course.
    for(const n of movers){
      if(!n.plan?.length||!ctx.lives.planned){ctx.npcs.replan(n.id);continue;}
      n.plan=n.plan.map(b=>b.place===from&&['home','sleep','stroll'].includes(b.kind)?{...b,place:to}:b);
      ctx.lives.planned(n);
    }
    const who=names(movers);
    const detail=stay?' until day '+stay.until+', then on to '+address(stay.returnHome):
      hosts.length?' with '+names(hosts):'';
    const text=(sale?G.get(sale.owner).name+' sold '+address(from)+'. ':'')+
      who+(stay?' moved in with '+names(hosts)+' at ':kind==='return'?' moved on to ':
        kind==='temporary'?' took temporary accommodation at ':kind==='homeless'?' became homeless and slept rough in ':
        kind==='rehouse'?' found a permanent home at ':kind==='retirement'?' moved into retirement housing at ':
        kind==='social'?' accepted a social tenancy at ':kind==='commission'?' moved into their newly built home at ':
        kind==='rent'||kind==='leave'||kind==='couple'?' rented ':' moved to ')+address(to)+detail+'.';
    const rows=G.s.moves??=[];
    rows.unshift({day:G.day,from,to,ids:ids(movers),kind,text,source,reason,sale,...terms});
    rows.length=Math.min(30,rows.length);
    G.record('home',text,ids([...movers,...hosts]),to,{kind,movers:ids(movers),hosts:ids(hosts)});
  }
  function settle(p,source){
    const {facts:f,movers,babies,reason}=p;
    if(f.sale&&!ctx.econ.mortgages.sell(f.from,f.sale.owner,source))return false;
    const stay=f.kind==='stay'?{from:f.from,to:f.to,returnHome:f.returnHome,ids:ids([...movers,...babies]),until:G.day+7}:null;
    if(stay)(G.s.stays??=[]).push(stay);
    const terms=['share','rent'].includes(f.kind)?{previousRent:f.previousRent,rentAfter:f.rentAfter,cheaperShare:f.cheaperShare}:{};
    move(movers,babies,f.from,f.to,f.kind,source,reason,f.sale,stay,terms);
    return true;
  }
  // The reservation is made at the start. No second ballot or forced sale
  // is needed to leave on the agreed day, even across a save and reload.
  function returns(){
    for(const s of [...stays()]){
      const movers=s.ids.map(G.get).filter(n=>n?.home===s.to);
      if(!movers.some(n=>n.age>=18)){G.s.stays.splice(stays().indexOf(s),1);continue;}
      if(G.day<s.until||movers.some(n=>n.life.dead||n.life.hospital||n.life.collapsed))continue;
      const babies=G.s.young.filter(b=>b.home===s.to&&s.ids.includes(b.id));
      const due=G.s.expecting.filter(p=>s.ids.includes(p.mother||p.parents[0]));
      const places=homePlaces(G),count=movers.length+babies.length+due.length;
      if(places.has(s.returnHome)||!G.availableHomes().includes(s.returnHome)||count>G.beds(s.returnHome))continue;
      // A death during the visit must not leave a child without an adult.
      if(places.get(s.to)>count&&!G.people().some(x=>x.home===s.to&&x.age>=18&&!x.life.dead&&!s.ids.includes(x.id)))continue;
      G.s.stays.splice(stays().indexOf(s),1);
      move(movers,babies,s.to,s.returnHome,'return','local','agreement');
    }
  }

  function ballot(p){
    const state=G.s,day=G.day,{facts:f,voters}=p;
    const votes=[];
    const cases=voters.map(n=>{
      const moving=p.movers.includes(n);
      const close=p.movers.some(x=>relative(n,x)||relative(x,n));
      const areas=ctx.town?.districts;
      const gain=(areas?.preference?.(n,f.to)??0)-(areas?.preference?.(n,n.home)??0);
      const willing=p.reason==='neighbourhood'?gain>0:f.kind==='wedding'||moving&&(p.reason==='bills'||
        f.kind==='commission'&&f.landlord===n.id)||close||
        G.seed('consent:'+n.id+':'+f.to+':'+Math.floor(day/7))%100<(n.traits?.includes('shy')?40:82);
      const question=f.kind==='commission'?
        'Would you agree to this house move into the completed home? Construction is already paid for. No new loan is required.':
        'Would you agree to this house move? Everyone asked may decline. A sale gives up the original home. A stay lasts seven days.';
      return {n,question,
        details:{...f,origin:address(f.from),destination:address(f.to),
          yourOwnBuild:f.kind==='commission'&&f.landlord===n.id,
          movingTogether:p.movers.map(x=>x.name),
          buyerDepositIfLaterOffered:!['social','retirement','homeless','temporary','commission'].includes(f.kind)?
            ctx.econ.mortgages?.quote(f.to)?.deposit:undefined,role:moving?'moving':n.home===f.to?'hosting':'remaining',motivation:p.reason,
          currentArea:areas?.describe?.(n.home),proposedArea:areas?.describe?.(f.to),preferenceChange:gain,
          workplace:n.workPlace,currentDailyRent:ctx.econ.bill?.(n.home)?.rent},
        options:{agree:'Agree to the whole proposal',decline:'Keep current arrangements'},
        reasons:['bills','work','family','friends','independence','privacy','risk','neighbourhood'],
        fallback:willing?'agree':'decline',reason:willing?p.reason:'privacy',
        apply:(pick,source)=>votes.push({pick,source})};
    });
    const finish=()=>{
      pending.set(state,pending.get(state)-1);
      if(state!==G.s||G.day!==day||votes.length!==voters.length||votes.some(v=>v.pick!=='agree')||
          voters.some(n=>G.get(n.id)!==n))return false;
      const now=market(G).proposal(p.n,f.to,f.kind,f.returnHome);
      if(!now||JSON.stringify(now.facts)!==JSON.stringify(f))return false;
      return settle({...now,reason:p.reason},votes.every(v=>v.source==='ai')?'ai':'local');
    };
    pending.set(state,(pending.get(state)||0)+1);
    if(!ctx.econ.decide)for(const c of cases)c.apply(c.fallback,'local');
    const result=ctx.econ.decide?.(cases);
    return result?result.then(finish):finish();
  }
  function wedding(a,b){
    for(const [n,x] of [[a,b],[b,a]]){
      const p=market(G).proposal(n,x.home,'wedding');
      if(p)return ballot({...p,reason:'family'});
    }
  }
  function update(){
    returns();
    if(!ctx.econ.mortgages||G.hour<10||G.s.moveDay===G.day||pending.get(G.s))return;
    reviewRisk(G);
    G.s.moveDay=G.day;
    const p=market(G).candidates()[0];
    if(p)return ballot(p);
  }
  return {update,wedding,reserved,busy,guest,fact,shelter,saving:id=>saving(G,id),
    view:()=>structuredClone({stays:stays(),history:history(),housing:housing(G),pending:!!pending.get(G.s)})};
}
