import { memKey, salience } from './store.js';

// A resident's own notes are the only evidence. Rebuild associations from the
// surviving notes, so changing save slots, fading or forgetting cannot leak facts.
const subjects = {
  health:/\b(ill|illness|unwell|flu|doctor|nurse|sick|ambulance|hospital|injur\w*|surgery|ward|hurt|st agnes|chemist)\b/i,
  safety:/\b(police|stole|stolen|assault\w*|theft|arrest\w*|crime|attack\w*|robbed|missing|witness\w*)\b/i,
  work:/\b(work\w*|shift\w*|staff|job\w*|payday|wages?|vacanc\w*|promotion|colleague\w*)\b/i,
  money:/£|\b(money|loan|lent|rent|bills?|debt|cash|owe\w*|wages?|afford|arrears|paid|pay)\b/i,
  food:/\b(food|meal\w*|hungry|bread|bak\w+|pie|lunch|dinner|cooking|groceries|loaf|cake|pastry)\b/i,
  water:/\b(water|bottles?|thirst\w*|parched|drink)\b/i,
  pets:/\b(dogs?|puppy|vet\w*|cats?|pets?|terrier|rescue dog)\b/i,
  books:/\b(books?|novel|publish\w*|library|writer|writing)\b/i,
  music:/\b(music|guitar|sing\w*|band|gig|open mic)\b/i,
  exercise:/\b(fit|fitness|gym|10k|running|bike|cycling|swim\w*)\b/i,
  garden:/\b(allotment|marrow\w*|gardening|vegetables?|plants?|veg)\b/i,
  travel:/\b(bus|buses|tram|train|station|car|driving|holiday|pedestrian|traffic)\b/i,
  weather:/\b(rain|storm|umbrella|lightning|thunder|downpour)\b/i,
  wildlife:/\b(ducks?|pigeons?|gulls?|bird|wildlife)\b/i,
  civic:/\b(election|council|voting|stood for|hustings|pledges|candidate)\b/i,
  family:/\b(mum|dad|wife|husband|partner|family|brother|sister|son|daughter|children|kids)\b/i,
  friends:/\b(friends?|company|lonely|fell out|friendship|reconcile|helped|neighbour)\b/i,
  art:/\b(sketch\w*|paint\w*|art|gallery)\b/i,
};
const thematic = {dog:'pets',fit:'exercise',bike:'exercise',book:'books',instrument:'music',paint:'art',
  newjob:'work',promotion:'work',bake:'food',stall:'food',veg:'garden',friend:'friends',holiday:'travel'};
const routine = new Set(['chat','work','routine','seen','advert','snippet']);
const shock = new Set(['crime','rescue','uncanny','accident','argument','hospital']);
const tokens = s=>Object.keys(subjects).filter(k=>subjects[k].test(s));
const words = s=>(s.toLowerCase().match(/[a-zà-ž]{4,}/g)||[]).filter(w=>!stop.has(w));
const stop=new Set('this that remember what have would will were could about then from there with when they them their your went said into days after something someone today really where been should like much know told going only some stranger just back'.split(' '));
const time=m=>m.lastT??m.t;
const key=m=>m.kind==='gist'?'gist/'+m.day+'/'+m.text:memKey(m);
const colourKind = row=>row.surprise?'event':row.close?'people':row.work?'work':row.ordinary?'detail':'other';
function caption(m,tags) {
  if(m.source==='Profile')return m.kind;
  if(m.kind==='insight')return 'Reflection';
  if(m.kind==='justice')return 'Police';
  if(m.kind==='crime')return /stole|theft/i.test(m.text)?'Theft':'Incident';
  if(m.kind==='promise' && /shaken/.test(m.text))return 'Shock';
  if(m.kind==='advert')return m.source;
  if(['talk','snippet'].includes(m.kind))return 'Talk';
  return tags[0]||m.kind;
}

export class Links {
  constructor(M){this.M=M;this.cache=new WeakMap();}
  tags(m){
    const prev=this.cache.get(m);
    if(prev?.text===m.text)return prev.tags;
    const tags=tokens(m.text);
    this.cache.set(m,{text:m.text,tags});
    return tags;
  }
  describe(n,m,now){
    const M=this.M, tags=this.tags(m), anchors=[], why=[];
    let close=0, family=false,work=m.kind==='work'||m.kind==='career';
    for(const id of new Set([...(m.about||[]),...(m.heardFrom||[]).slice(0,1)])){
      if(id===n.id)continue;
      const rel=n.rel?.get(id);
      if(rel?.kind==='family'||rel?.kind==='partner'||n.kin?.partner===id){family=true;close=1;}
      else if(id==='player'||rel)close=Math.max(close,M.closeness(n.id,id),rel?.aff>=25 ? .65 :0);
      if(n.workPlace && (id===n.workPlace||M.npc(id)?.workPlace===n.workPlace))work=true;
      anchors.push('id:'+id);
    }
    for(const tag of tags)anchors.push('topic:'+tag);
    if (m.sid)anchors.push('story:'+m.sid);
    const surprise=shock.has(m.kind)||Math.abs(m.valence)>=.6||/unexpected|suddenly|short.hand|didn.t turn up|out of stock|never seen/i.test(m.text);
    const ordinary=routine.has(m.kind)&&!surprise&&m.priority!=='high';
    const age=Math.max(0,(now-time(m))/86400);
    const hearsay=m.kind==='rumour'||m.heardFrom?.length>0||m.kind==='snippet';
    const confidence=m.account?.confidence ?? (/debunked|resolved/i.test(m.drift||'') ? .22:hearsay ? .7:1);
    const personal=(close*1.15+(work ? .75:0)+(surprise?1.1:0)+Math.abs(m.valence||0)*.5);
    const score=(.25+salience(m)+(m.priority==='high' ? .95:0)+personal)*
      (ordinary ? .36/Math.sqrt(m.n||1):1)*confidence*(.23+.77*Math.exp(-age/(ordinary?2:5+personal*3)));
    if(family)why.push('Family');else if(close>=.55)why.push('Close connection');
    if(work)why.push('Work');
    if(surprise)why.push('Out of the ordinary');
    if(ordinary)why.push(m.n>1?'Routine ×'+m.n:'Everyday detail');
    if(m.account){
      why.push(m.source,Math.round(confidence*100)+'% confident');
      if(m.account.corrected)why.push('Corrected');
      else if(m.account.conflict)why.push('Conflicting accounts');
      if(m.account.private)why.push('Private');
    } else if(hearsay)why.push('Heard from someone');
    if(!why.length)why.push(m.priority==='high'?'Important':'Personal');
    return {m,anchors,why,close,work,surprise,ordinary,confidence,score,age};
  }
  // Inverted lists avoid comparing every pair. Spread attention once, from a
  // cue or a recent significant event, without converting hearsay into fact.
  rank(id,{cue='',gists=false,accounts=false}={}){
    const M=this.M,n=M.npc(id),f=M.file(id);
    if(!n||!f)return [];
    const now=M.now().t, rows=[], buckets=new Map(), query=new Set(tokens(cue)), terms=new Set(words(cue));
    const notes=gists?[...f.gists,...f.mems]:f.mems;
    const pool=accounts?[...notes,...this.accountNotes(id)]:notes;
    for(const m of pool){
      const r=this.describe(n,m,now);
      if(cue){
        const matches=this.tags(m).filter(t=>query.has(t)).length;
        const exact=new Set(words(m.text).filter(t=>terms.has(t))).size;
        const hit=(m.about||[]).some(k=>{const name=M.first(k);return name && name.length>=3 && cue.toLowerCase().includes(name.toLowerCase());});
        r.cue=Math.min(6,2.4*matches+2.2*exact+(hit?3:0));
        if(r.cue){r.score+=r.cue*r.confidence;r.why.push('Asked about now');}
      }
      for(const k of r.anchors){if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(r);}
      rows.push(r);
    }
    const leads=rows.filter(r=>r.cue || (!r.ordinary && r.age<2 && r.score>=1.5))
      .sort((a,b)=>b.score-a.score).slice(0,4);
    for(const a of leads)for(const k of a.anchors){
      const group=buckets.get(k);
      const boost=Math.min(1.8,a.score*.48)*(k.startsWith('topic:') ? .72:1)/Math.sqrt(Math.max(1,group.length/5));
      for(const b of group)if(a!==b && boost>(b.boost||0)){
        b.boost=boost; b.via=k;
      }
    }
    for(const r of rows)if(r.boost){
      r.score+=r.boost*r.confidence;
      r.why.push('Linked by '+this.label(r.via));
    }
    return rows.sort((a,b)=>b.score-a.score||time(b.m)-time(a.m));
  }
  label(k){
    const v=k.slice(k.indexOf(':')+1);
    if(k.startsWith('story:reflection/'))return 'evidence for this view';
    return k.startsWith('id:')?this.M.first(v)||v:k.startsWith('story:')?'the same story':v;
  }
  recall(id,o={}){
    const has=(v,x)=>!v || (Array.isArray(v)?v:[v]).includes(x);
    return this.rank(id,{...o,accounts:false}).filter(({m})=>has(o.kind,m.kind)&&(!o.about||m.about?.some(a=>has(o.about,a)))&&
      (o.minPriority!=='high'||m.priority==='high')).slice(0,o.n??5).map(r=>r.m);
  }
  // Only the Observer graph includes these rows. Do not turn a disputed
  // report into an ordinary memory in a prompt, a gist or a shop decision.
  accountNotes(id){
    return (this.M.knowledge?.list(id)||[]).map(a=>{
      const source=a.mode==='seen'?(a.partial?'Glimpsed':'Saw') :
        a.mode==='inferred'?'Inferred':a.source==='self'?'Heard':a.source==='council'?'Community notice':'Told by '+(this.M.first(a.source)||'someone');
      const label=a.corrected?'Corrected':a.doubted?'Doubted':a.conflict?'Disputed':a.partial?'Partial':'';
      const about=[...new Set([...(a.sharedAbout||a.about),a.place].filter(Boolean))];
      return {account:a,kind:a.kind,about,source,day:a.day,t:a.t,valence:a.valence,heardFrom:a.chain,
        sid:a.event,key:'account/'+a.event+'/'+a.version+'/'+(a.chain.at(-1)||id),
        text:[label,source,a.text].filter(Boolean).join(' · ')};
    });
  }
  review(id,since,until){
    const f=this.M.file(id), n=this.M.npc(id);
    if(!f||!n)return [];
    return f.mems.filter(m=>time(m)>since && time(m)<=until).map(m=>{
      const row=this.describe(n,m,until);
      return {...row,id:key(m)};
    });
  }
  graph(id,selected){
    const all=this.rank(id,{gists:true,accounts:true}), n=this.M.npc(id);
    // Reference notes use current facts and are never presented as past events.
    if(n){
      const fact=(topic,text,about=[])=>{
        if(!text)return;
        const m={text,about,kind:topic,source:'Profile',t:0,day:0,key:'profile/'+topic};
        const r=this.describe(n,m,this.M.now().t);
        r.why=['Current fact']; r.score=.35;
        all.push(r);
      };
      for(const r of this.M.ctx.town?.society?.thoughts?.of(id)||[]){
        const m={kind:'insight',source:'Reflection',text:r.text,day:r.day,t:(r.day-1)*86400+22*3600,
          about:r.via?[r.via]:[],key:'insight:'+r.topic+':'+r.day};
        const row=this.describe(n,m,this.M.now().t);
        row.score=.5+r.strength*1.4;
        row.why=['Personal view',r.topic];
        for(const e of r.evidence){
          // A first retelling can allocate a story ID after the reflection.
          const source=all.find(({m})=>m.account && key(m)===e.id || m.text===e.text && (key(m)===e.id ||
            (m.sid && !m.heardFrom?.length && m.day===e.day && memKey({...m,sid:null})===e.id)));
          if(!source)continue;
          const link='story:reflection/'+m.key+'/'+e.id;
          source.anchors.push(link);
          row.anchors.push(link);
        }
        all.push(row);
      }
      const family=[...(n.rel||[])].filter(([,r])=>['partner','family'].includes(r.kind)).map(([k])=>k).filter(k=>this.M.npc(k));
      if(family.length)fact('family','Family · '+family.map(k=>this.M.npc(k).name).join(', '),family);
      if(n.workPlace)fact('work',n.job+' · '+this.M.first(n.workPlace),[n.workPlace]);
      const goal=this.M.ctx.lives?.ambitions?.of?.(n.id);
      if(goal?.title || n.persona?.want)fact('goal',goal?.title||n.persona.want);
      const mates=[...(n.rel||[])].filter(([,r])=>r.aff>=25&&!['family','partner'].includes(r.kind))
        .sort((a,b)=>b[1].aff-a[1].aff).slice(0,5).map(([k])=>k).filter(k=>this.M.npc(k));
      if(mates.length)fact('friends','Friends · '+mates.map(k=>this.M.npc(k).name).join(', '),mates);
    }
    all.sort((a,b)=>b.score-a.score);
    const first=all.find(r=>key(r.m)===selected)||all[0];
    if(!first)return {nodes:[],edges:[],count:0};
    const related=all.filter(r=>r!==first && first.anchors.some(k=>r.anchors.includes(k)));
    const rows=[...new Set([first,...related.slice(0,6),...all.slice(0,9),...all.filter(r=>r.ordinary).slice(0,3)])].slice(0,15);
    const nodes=rows.map(r=>({id:key(r.m),text:r.m.text,day:r.m.lastDay??r.m.day,t:time(r.m),
      why:r.why,kind:colourKind(r),weight:Math.round(r.score*100)/100,source:r.m.source,
      people:(r.m.about||[]).filter(k=>k!==id && this.M.npc(k)),topic:caption(r.m,this.tags(r.m))}));
    const edges=[];
    for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
      const via=rows[i].anchors.filter(k=>rows[j].anchors.includes(k));
      if(via.length)edges.push({i,j,via:via.map(k=>this.label(k)).slice(0,2)});
    }
    const archive=all.map(r=>({id:key(r.m),text:r.m.text,day:r.m.lastDay??r.m.day}));
    return {nodes,edges,count:all.length,archive};
  }
  motivation(id){
    const out={}, thoughts=this.M.ctx.town?.society?.thoughts;
    for(const goal of ['friend','project','volunteer'])if(thoughts?.motive(id,goal))out[goal]=.8;
    for(const r of this.rank(id).slice(0,12)){
      if(r.age>14||r.confidence<.5)continue;
      for(const [goal,topic] of Object.entries(thematic))if(this.tags(r.m).includes(topic)){
        const force=Math.min(.75,r.score*.14)*(r.ordinary ? .28:1);
        out[goal]=Math.max(out[goal]||0,force);
      }
    }
    return out;
  }
}
