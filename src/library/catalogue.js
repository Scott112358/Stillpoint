import { villageText } from '../core/village-name.js';
import { textbooks } from './volumes/textbooks.js';
import { daily } from './volumes/daily.js';
import { JOBS } from '../npc/jobs.js';
import { catName } from './categories.js';
import { occupations } from './volumes/occupations.js';
import { rural } from './volumes/rural.js';
import { trades } from './volumes/trades.js';
import { projects } from './volumes/projects.js';
import { society } from './volumes/society.js';
import { village } from './volumes/village.js';
import { stories } from './volumes/stories.js';
import { fieldGuides } from './volumes/fieldGuides.js';
import { culture } from './volumes/culture.js';

export const editions=[...village,...textbooks,...stories,...daily,...occupations,...trades,...rural,...projects,...society,...fieldGuides,...culture];
export const INDEX='desk_index';
const compare=(a,b)=>a.title.localeCompare(b.title,'en-GB');
const roots = [
  'sci_fi scifi speculative', 'maths math mathematics arithmetic sums numeracy',
  'economy economic economics money finance financial budgeting currency',
  'election elections polling poll mayor mayoral campaigning', 'vote votes voting ballot',
  'politics political', 'event events festival festivals', 'sowing sow sown',
  'farming farm farms farmer agricultural agriculture crops harvest harvesting',
  'baking bake bakery baker bread loaves', 'education academy school schooling pupils',
  'employment occupation occupations job jobs career careers work', 'fictional fiction novels novel stories story',
  'writing write writer writers author authors manuscript', 'publishing publish published', 'delivery deliveries courier logistics haulage',
  'collaborate collaboration together teamwork cooperate group groups joint community organising rally rallying',
  'belief beliefs religion religions faith', 'loans lending borrow borrowing checkout returns',
  'start startup starting enterprise enterprises businesses business venture ventures',
  'science scientific experiments experiment scientist', 'care caring carers carer',
  'crafts craft hobbies hobby making', 'driving drive driver drivers'
];
const normal=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/\b(?:science[\s-]*fiction|sci[\s-]*fi)\b/g,'sci_fi').replace(/\bstart[ -]up\b/g,'startup')
  .replace(/[’']/g,'').replace(/[^a-z0-9_]+/g,' ').trim();
const ignore=new Set('i a an the of about by on in to how do my for is what it where can be me or as at into with want would like learn read some and book books people find get getting merrowby that from their task'.split(' '));
const stem=new Map();
for(const row of roots){
  const terms=row.split(' ');
  for(const term of terms)if(!stem.has(term))stem.set(term,terms[0]);
}
const words=s=>[...new Set(normal(s).split(' ').filter(x=>x&&!ignore.has(x)).map(x=>stem.get(x)||x))];
const printable=s=>String(s||'').replace(/\s+/g,' ').trim();
// One description is shared by the subject search, A to Z, related titles
// and the resident's shortlist. Older manuscripts may have no jacket copy.
export function overview(b){
  const s=printable(b.blurb)||printable(b.pages?.[0]);
  if(!s)return catName(b.category)+' by '+printable(b.author)+'.';
  if(s.length<=160&&b.blurb)return s;
  const first=s.match(/^.{18,158}?[.!?](?=\s|$)/)?.[0];
  return first||(s.length>160?s.slice(0,159).replace(/\s+\S*$/,'')+'…':s);
}
// A subject heading is stronger than a passing mention. Let readers find
// a general introduction first, then branch into specialised accounts.
const headings={
  culture_rota:'volunteering',culture_pitch:'Covered Market',culture_arcade:'arcade',
  culture_antiques:'charity shop',culture_ads:'advertising',culture_trends:'consumer culture',
  village_money:'economy', village_company:'starting a business', village_press:'writing publishing',
  village_mayor:'election', village_school:'school', village_experiment:'science',
  village_watch:'organising', village_sums:'maths', project_festival:'community events',
  recipe_sow:'sowing farming', job_baker:'baking', rural_delivery:'deliveries'
};
const entry=b=>({
  heading:new Set(words(headings[b.key])),
  title:normal(b.title),author:normal(b.author),exact:new Set((b.tags||[]).map(normal)),
  topics:new Set(words([b.title,b.author,...(b.tags||[]),b.job,b.job&&JOBS[b.job]?.label,b.job&&'jobs',b.trade,b.trade&&'starting a business',b.project,b.project&&'joint projects',b.recipe].join(' '))),
  text:new Set(words([catName(b.category),overview(b)].join(' '))),
  body:new Set(words(b.pages.join(' ')))
});

function directory(shelf){
  const pages=['How to find a book\n\nLook up a subject, a title or an author in the index. For a practical question, try the trade as well as the task. Baking will bring up a baker’s working day, recipes and the journey of the flour. For a story, try a genre such as science fiction.\n\nThe following pages list every title from A to Z, with one line about each book. Choose a title to open it. If the copy is on loan, check its due date or try another book on the subject.'];
  const links=[[]],per=Math.max(6,Math.ceil(shelf.length/49));
  for(let i=0;i<shelf.length;i+=per){
    const rows=shelf.slice(i,i+per);
    links.push(rows.map(b=>b.id));
    pages.push(rows.map(b=>b.title+' · '+b.author+'\n'+overview(b)).join('\n\n'));
  }
  return {id:INDEX,title:villageText('The Merrowby Index'),author:villageText('The librarians of Merrowby'),category:'local',
    blurb:'A guide to every shelf, from a first day at school to the last boat home. Updated at the lending desk.',
    pages,links,desk:true,permanent:true,seed:true,readers:{},reads:0};
}

// Only per-save circulation and notes change. The permanent texts never
// enter localStorage, the server's publication quota or the archive queue.
export class Catalogue {
  constructor(L){ this.L=L;this.reset(); }
  reset(){
    this.bound=new Map(editions.map(b=>{
      const id='ref_'+b.key,readers=this.L.state.referenceReads?.[id]||{};
      return [id,{...b,title:villageText(b.title),author:villageText(b.author),blurb:villageText(b.blurb),
        pages:b.pages.map(villageText),id,readers,reads:Object.keys(readers).length,seed:true,permanent:true}];
    }));
    this.version=-1;
  }
  refresh(){
    const store=this.L.store;
    if(this.version===store.version&&this.size===store.count)return;
    this.version=store.version;this.size=store.count;
    this.shelf=[...this.bound.values(),...store.list()].sort(compare);
    this.entries=new Map(this.shelf.map(b=>[b.id,entry(b)]));
    this.index=directory(this.shelf);
  }
  get(id){
    if(id===INDEX){this.refresh();return this.index;}
    return this.bound.get(id)||this.L.store.get(id);
  }
  all(){this.refresh();return [this.index,...this.shelf];}
  rank(query,options={}){
    this.refresh();
    const tokens=words(query).slice(0,24),phrase=normal(query);
    const rows=[];
    for(const b of this.shelf){
      if(options.category&&b.category!==options.category||options.exclude===b.id)continue;
      const e=this.entries.get(b.id);
      let score=phrase&&e.title.includes(phrase)?16:0;
      if(phrase&&e.author.includes(phrase))score+=e.author===phrase?32:3;
      if(e.title===phrase)score+=80;
      if(e.exact.has(phrase))score+=14;
      let matches=0;
      for(const w of tokens){
        const v=e.heading.has(w)?28:e.topics.has(w)?8:e.text.has(w)?4:!options.indexOnly&&e.body.has(w)?1:0;
        if(v){matches++;score+=v;}
      }
      if(!score&&phrase)continue;
      rows.push({b,score:score+(tokens.length>1&&matches===tokens.length?18:0),matches,exact:e.title===phrase||e.author===phrase});
    }
    // For a short request like “taxi driver” avoid listing every driver in
    // the village when complete matches exist. Retain an exact title.
    const narrow=tokens.length>1&&tokens.length<4&&rows.some(r=>r.matches===tokens.length);
    return (narrow?rows.filter(r=>r.matches===tokens.length||r.exact):rows).sort((a,b)=>b.score-a.score);
  }
  related(id){
    const b=this.get(id);if(!b||b.desk)return [];
    const query=b.tags?.join(' ')||b.title+' '+overview(b);
    return this.rank(query,{exclude:id}).slice(0,3).map(row=>row.b);
  }
}
