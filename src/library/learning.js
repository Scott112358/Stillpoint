import { interests, inclination } from '../generations/development.js';
import { TRADES } from '../econ/trades.js';
import { affinity } from './writer.js';

const trim=(s,n)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,n);
const current=(L,n)=>L.ctx.town?.agency?.of?.(n.id);
const load=(L,id)=>((L.state.reading??={})[id]??={notes:[],pages:{}});
export const notebook=(L,id)=>L.state.reading?.[id]?.notes||[];
const reader=(L,id)=>id==='player'?id:L.ctx.generations?.s?.people?.[id]?.born??L.ctx.npcs?.get?.(id)?.name;
export function marketSkills(L,id){
  const owner=reader(L,id);
  return notebook(L,id).filter(m=>m.skill&&owner!=null&&m.reader===owner).map(m=>m.skill);
}

// Saves made before the longer handbooks contain only the original
// lesson. A fresh reading can replace that note, never a catalogue refresh.
const earlierEdition=(b,note)=>b.permanent&&b.takeaways?.length&&note&&!note.takeaways;
export const finished=(L,id,b)=>{
  const note=notebook(L,id).find(m=>m.id===b.id);
  return !!note&&!earlierEdition(b,note);
};

// Ask the same catalogue as the human reader. A list of titles isn't
// knowledge. The resident still has to get the copy and finish it.
export function recommend(L,n,query='',indexOnly=false){
  const r=current(L,n),w=affinity(n),notes=new Map(notebook(L,n.id).map(m=>[m.id,m]));
  const subject=L.ctx.econ?.education?.subject?.(n.id);
  const careers=n.age>=14&&n.age<=21?interests[inclination(n)]?.jobs:null;
  const ambitions=L.ctx.lives?.ambitions?.of?.(n.id);
  // A current trader has a reason to pick up practical advice. Keep the
  // ordinary mix of tastes, unfinished books, personal ties and chance.
  const stall=!query&&L.ctx.town?.market?.of?.(n);
  const cue=query||[r?.project?.aim,r?.plan?.block,r?.plan?.goal,ambitions?.title,
    n.persona?.want,...(n.life?.hobbies||[])].filter(Boolean).join(' ');
  const scores=new Map(L.catalogue.rank(cue,{indexOnly}).map(({b,score})=>[b.id,score]));
  const list=[],progress=L.state.reading?.[n.id]?.pages||{};
  for(const b of L.catalogue.shelf){
    if(b.authorId===n.id||L.loans.out(b.id))continue;
    const note=notes.get(b.id);
    if(!earlierEdition(b,note)&&(note||b.readers?.[n.id]&&!progress[b.id]))continue;
    const match=scores.get(b.id)||0;
    if(query&&!match)continue;
    const study=b.job&&b.job===subject?8:careers?.includes(b.job)?2:0;
    const practice=stall&&b.skill?(stall.business==='preserves'&&b.skill==='experiment'?4:3):0;
    const suitable=(w[b.category]||.4)+(n.jobKey&&b.job===n.jobKey?3:0)+study+practice;
    const personal=b.authorId&&(n.rel?.get?.(b.authorId)?.aff||0)>20?3:0;
    const appeal=suitable+personal+Math.min(2,(b.reads||0)*.07)+(progress[b.id]?7:0);
    const score=query?match+Math.min(5,appeal*.35):appeal*(indexOnly?1:.65+L.rnd()*.7)+Math.min(9,match*.42)+(!b.seed?1:0);
    list.push({score,b});
  }
  return list.sort((a,b)=>b.score-a.score).map(row=>row.b);
}

// For a villager's own book retain their actual words, attributed to
// them. It may be hearsay or a story. It cannot grant a trade or a job.
function passage(text){
  const lines=text.split(/(?<=[.!?])\s+|\n+/).filter(s=>s.trim());
  const start=lines.find(s=>s.length>=35&&s.length<=180)||lines[0];
  if(!start)return '';
  return '“'+trim(start,180)+(start?.length>180?'…':'')+'”';
}
// A neighbour's account can suggest a line of work. Require a single
// identifiable trade in the title or blurb. An incidental mention in a
// chapter or the broad genre alone is too little to go on.
const trades = Object.entries(TRADES).map(([key,{label}])=>{
  const alternatives={
    taxi:'taxi|cab driver', childcare:'babysitter|childcare', dogwalker:'dog walker',
    carer:'personal carer', coach:'life coach', cleaner:'window cleaner', gardener:'gardener',
    plumber:'plumber', joiner:'joiner', electrician:'electrician', plasterer:'plasterer',
    scientist:'field scientist', bike:'bike repairs?|bicycle repairs?', tailor:'tailoring|tailor',
    developer:'software development|software developer|app development', author:'self publishing',
    artist:'selling art', paper:'newspaper publishing', banker:'banker', investor:'seed investor',
    trader:'share trading|stock trading'
  };
  return [key,new RegExp('\\b(?:'+label+'|'+(alternatives[key]||label)+')\\b','i')];
});
function tradeIdea(b){
  if(b.permanent)return b.trade;
  if(['fiction','poetry','children','mystery','faith'].includes(b.category))return;
  const title=(b.title+' '+(b.blurb||'')).replace(/[-‐‑]/g,' ');
  const found=trades.filter(([,pattern])=>pattern.test(title));
  if(found.length===1)return found[0][0];
}
export function study(L,n,b,page){
  if(!n||n.life?.dead||b.desk||b.authorId===n.id)return;
  const rec=load(L,n.id);
  if(finished(L,n.id,b)||page!==(rec.pages[b.id]||0))return;
  if(page+1<b.pages.length){
    rec.pages[b.id]=page+1;
    if(Object.keys(rec.pages).length>12)delete rec.pages[Object.keys(rec.pages)[0]];
    return;
  }
  delete rec.pages[b.id];
  const day=L.ctx.time.day;
  // Snapshot the edition actually read. A reprint or withdrawal must not
  // change an earlier reader's knowledge. Sample across a local book.
  const excerpts=b.permanent?[b.lesson,...(b.takeaways||[])]:b.pages.map(passage);
  const [lesson,...rest]=[...new Set(excerpts.filter(Boolean))];
  const takeaways=rest.length<=3?rest:[rest[0],rest[Math.floor(rest.length/2)],rest.at(-1)];
  const m={id:b.id,title:b.title,author:b.author,day,lesson,takeaways};
  if(b.permanent&&b.skill)Object.assign(m,{skill:b.skill,reader:reader(L,n.id)});
  rec.notes=rec.notes.filter(old=>old.id!==b.id);
  rec.notes.unshift(m);rec.notes.length=Math.min(12,rec.notes.length);
  if(n.id==='player')return;
  L.mem(n,'From “'+b.title+'” by '+b.author+' · '+lesson,
    {kind:'library_study',priority:'normal',about:b.authorId?[b.authorId]:[]});
  if(b.permanent&&b.key==='village_press'&&!L.presence.isAware(n.id))L.presence.becomeAware(n,'book');
  L.bus.emit('library:studied',{reader:n.id,book:b.id,title:b.title,author:b.author,
    category:b.category,trade:tradeIdea(b),permanent:!!b.permanent});
}

// Return concise, personally read passages. Keep the last edition even if
// the author subsequently leaves or the library withdraws the copy.
export function evidence(L,id,cue){
  const notes=notebook(L,id);
  if(!notes.length)return [];
  const terms=new Set(trim(cue,320).toLowerCase().match(/[a-z]{4,}/g)||[]);
  const relevance=text=>{
    const words=new Set(text.toLowerCase().match(/[a-z]{4,}/g));
    let score=0;
    for(const term of terms)if(words.has(term))score++;
    return score;
  };
  return notes.map((m,i)=>{
    const subject=[m.title,m.lesson,...(L.catalogue.get(m.id)?.tags||[])].join(' ');
    const detail=(m.takeaways||[]).map(text=>({text,score:relevance(text)})).sort((a,b)=>b.score-a.score)[0];
    return {m,score:(relevance(subject)+(detail?.score||0))*6-i*.45,detail:detail?.text};
  }).sort((a,b)=>b.score-a.score).slice(0,2).map(({m,detail})=>({
    id:'book/'+m.id,day:m.day,kind:'library_study',
    text:'I read “'+m.title+'” by '+m.author+' · '+m.lesson+(detail?' '+detail:'')
  }));
}
export function influence(L,id,steps){
  for(const m of notebook(L,id)){
    if(L.ctx.time.day-m.day>7)continue;
    const b=L.catalogue.get(m.id);
    if(!b?.permanent)continue;
    for(const step of steps){
      const [kind,,recipe]=(step.choice||'').split('/');
      if(b.actions?.includes(step.kind)||b.recipe&&b.recipe===recipe||
        b.project&&(step.lot==='lot-'+b.project||step.lot?.startsWith('lot-'+b.project+'-'))||b.subject&&b.subject===step.subject||
        b.rural==='tractor'&&kind==='tractor'||b.rural==='delivery'&&kind==='drive'||
        b.rural==='contracts'&&['offer','accept','reject','counter'].includes(kind)||
        b.rural==='development'&&['propose','invest','build'].includes(kind.split(':')[0])||
        b.rural==='imports'&&['local','fast'].includes(kind)||b.rural==='export'&&kind==='export'||
        b.rural==='farmshop'&&kind==='farmBuy'||
        b.job&&step.kind==='apply'&&step.job===b.job)
        return {id:'book/'+m.id,day:m.day,kind:'library_study',text:'From “'+m.title+'” · '+m.lesson};
    }
  }
}
