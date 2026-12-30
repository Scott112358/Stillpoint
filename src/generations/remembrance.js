// Only the generation register can confirm a permanent death. St Agnes
// sometimes brings a patient back, so a mortality flag alone is not enough.
export const serviceHour=14;
export const stoneLabel=i=>(i<10?'Gate':i<16?'Yews':'Chancel')+' '+(i<10?i+1:i<16?i-9:i-15);
const free=new Set(['home','leisure','stroll']);

export function standingPlace(world,stone,seat=0){
  for(let i=0;i<12;i++){
    const a=(i+seat*4)*Math.PI/6;
    const x=stone.x+Math.sin(a)*1.08,z=stone.z+Math.cos(a)*1.08;
    if(!world.blocked?.(x,z,.32)&&!world.isIndoors?.(x,z,stone.y))
      return {x,z,enter:false,graveside:true,face:Math.atan2(stone.x-x,stone.z-z)};
  }
}

export function remembrance(G){
  const {ctx}=G;
  const stones=ctx.world?.interiors?.church?.graves||[];
  const plots=stones.map(()=>[]),records=new Map();
  let today=-1,due=[],pending=[];
  const nextDay=m=>m.day+1;
  const passed=m=>G.day>nextDay(m)||G.day===nextDay(m)&&G.hour>=serviceHour;
  const living=c=>{
    const n=G.get(c.id);
    if(n&&!n.life?.dead&&n.name===c.name&&(c.born==null||c.born===G.s.people[c.id]?.born))return n;
  };
  const family=m=>[m.kin?.partner,...m.kin?.children||[],...m.kin?.parents||[],...m.kin?.siblings||[]];
  function index(m){
    const legacy=!m.entry;
    if(legacy)m.entry=++G.s.parishNumber;
    records.set(m.entry,m);
    if(!m.circle){
      // Old saves retain ancestral links, but not necessarily the living
      // relative. Never infer kinship solely from a reused id or surname.
      m.circle=[];
      for(const id of family(m)){
        const n=G.get(id);
        if(!n||G.get(m.id)||!family(n).includes(m.id))continue;
        m.circle.push({id,name:n.name,born:G.s.people[id]?.born});
      }
    }
    if(!stones.length)return;
    if(!plots[m.stone]){
      let slot=plots.findIndex(list=>!list.length);
      if(slot<0){
        // After the last free stone, add names to family stones or
        // share the shortest inscription. Never reuse an entry number.
        slot=plots.findIndex(list=>list.some(r=>r.circle.some(c=>
          c.id===m.id&&c.name===m.name&&c.born!=null&&c.born===m.born&&!c.friend)));
        if(slot<0)slot=plots.reduce((best,list,i)=>list.length<plots[best].length?i:best,0);
      }
      m.stone=slot;
    }
    plots[m.stone].unshift(m);
    if(legacy&&passed(m))m.buried=nextDay(m);
  }
  function restore(){
    records.clear();today=-1;due=[];pending=[];
    for(const list of plots)list.length=0;
    G.s.parishNumber??=0;
    G.s.memorial??=[];
    for(const m of G.s.memorial)G.s.parishNumber=Math.max(G.s.parishNumber,m.entry||0);
    for(let i=G.s.memorial.length-1;i>=0;i--)index(G.s.memorial[i]);
  }
  function register(m,n,close){
    G.s.parishNumber??=0;
    m.born=G.s.people[m.id]?.born;
    m.job=n.job;
    const kin=family(m);
    m.circle=close.map(x=>({id:x.id,name:x.name,born:G.s.people[x.id]?.born,
      friend:!kin.includes(x.id)&&!n.kin.grandchildren.includes(x.id)}));
    index(m);today=-1;
    if(stones.length)ctx.activities?.news?.add?.(m.name+' · Service tomorrow at 14:00, St Brendan’s churchyard, '+stoneLabel(m.stone)+'.',3,'town');
  }
  function route(tag){
    const [,entry,seat]=tag.split('/');
    const m=records.get(+entry);
    if(m&&stones[m.stone])return standingPlace(ctx.world,stones[m.stone],+seat);
  }
  function remember(n,m,text){
    // A departed resident's old id may later point at somebody else.
    G.soc?.U?.remember?.(n.id,text,{kind:'family',priority:'high',about:[]});
  }
  function visit(m,n){
    if(!m.buried||!n.settled||n.hidden||n.inside||!n.position||n.override)return;
    if(!n.goal?.graveside||!n.goal.block?.tag?.startsWith('grave/'+m.entry+'/'))return;
    const s=stones[m.stone];
    if(Math.hypot(n.position.x-s.x,n.position.z-s.z)>1.65)return;
    const visits=m.visits??=[];
    if(visits.some(v=>v.id===n.id&&v.day===G.day))return;
    const service=G.day===m.buried&&G.hour<serviceHour+1;
    visits.unshift({id:n.id,name:n.name,day:G.day,service});
    visits.length=Math.min(6,visits.length);
    const words=service?'I went to the burial of '+m.name+' at St Brendan’s.':'I visited '+m.name+'’s grave at St Brendan’s.';
    remember(n,m,words+(m.flowers>G.day?' There were wildflowers at the foot of the stone.':''));
    ctx.bus.emit('generations:graveside',{name:m.name,visitor:n.id,service});
  }
  function invite(m,n,seat){
    const life=n.life;
    if(n.age<18||n.override||n.driving||n.onBus||n.talkingToPlayer||n.carried||n.caringFor||
      life?.hospital||life?.collapsed||life?.today?.sick||life?.today?.caring||life?.today?.youngCare)return;
    const from=G.hour+.02,until=Math.min(20,from+2);
    if(!n.plan?.some(b=>b.s<=from&&b.e>=from))return;
    if(n.plan.some(b=>b.s<until&&b.e>from&&(!free.has(b.kind)||b.act||b.escort||b.tag)))return;
    const tag='grave/'+m.entry+'/'+seat;
    if(route(tag))return ctx.lives?.divert?.(n.id,{kind:'leisure',place:'church',from,until,
      reason:'remembering '+m.name,tag});
  }
  function tick(){
    if(!stones.length||ctx.time.paused||ctx.time.hold)return;
    if(today!==G.day){
      today=G.day;
      pending=G.s.memorial.filter(m=>!m.buried);
      due=G.s.memorial.filter(m=>{
        const days=G.day-nextDay(m);
        return days>=0&&(days<=3||days%G.s.rate===0)||m.revisit===G.day;
      });
    }
    for(const m of pending)if(!m.buried&&passed(m)){
      m.buried=nextDay(m);
      ctx.bus.emit('generations:burial',{entry:m.entry,name:m.name,stone:m.stone,day:m.buried});
    }
    if(G.hour<9||G.hour>=20)return;
    let places=4;
    const reserved=new Map();
    for(const m of due){
      let count=0;
      for(const c of m.circle){
        if(living(c)?.plan?.some(b=>b.tag?.startsWith?.('grave/'+m.entry+'/')&&b.e>G.hour))count++;
      }
      reserved.set(m,count);places-=count;
    }
    for(const m of due){
      let booked=reserved.get(m);
      const service=nextDay(m)===G.day;
      for(const c of m.circle){
        const n=living(c);
        if(!n)continue;
        visit(m,n);
        if(places<=0||booked>=(service?3:1)||G.hour>17.75||service&&G.hour<12.75)continue;
        if(m.visits?.some(v=>v.id===c.id&&G.day-v.day<3))continue;
        if(n.plan?.some(b=>b.tag?.startsWith?.('grave/')))continue;
        if(invite(m,n,booked)){booked++;places--}
      }
    }
  }
  function honour(m,kind){
    if(records.get(m.entry)!==m)return;
    if(kind==='flowers')m.flowers=G.day+3;
    else if(kind==='candle')m.candleDay=G.day;
    else m.playerDay=G.day;
    m.revisit=G.day+1;
    if(ctx.time.paused)return;
    const at=kind==='candle'?ctx.activities?.spots?.church?.candles:stones[m.stone];
    for(const c of m.circle){
      const n=living(c);
      if(!n?.position||!at||n.hidden||!!n.inside!==(kind==='candle')||kind==='candle'&&n.at!=='church')continue;
      if(Math.hypot(n.position.x-at.x,n.position.z-at.z)>4)continue;
      if(c.witnessed===G.day&&c.tribute===kind)continue;
      c.witnessed=G.day;c.tribute=kind;
      const action=kind==='flowers'?'lay wildflowers':kind==='candle'?'light a candle':'stand with me';
      remember(n,m,'I saw someone '+action+' in memory of '+m.name+' at St Brendan’s.');
    }
  }
  restore();
  return {stones,plots,records,restore,register,route,tick,honour};
}
