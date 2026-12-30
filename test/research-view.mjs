import test from 'node:test';
import assert from 'node:assert/strict';
import { researchView, researchLink } from '../src/ui/research-view.js';

class Element {
  constructor(){this.children=[];this.dataset={};this.style={};this.textContent='';}
  append(...children){this.children.push(...children);}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  read(){return this.all().map(c=>c.textContent).join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(text,id){super();this.textContent=text;this.value=id;}};

const at=d=>(d-1)*86400+36000;
const note=(d,mode,text)=>({t:at(d),day:d,event:mode+'/'+d,mode,text});
function example(){
  const [ada,ben,other]=['Ada','Ben','Other'].map((first,i)=>({first,name:first,id:'person'+i,age:26}));
  const origin={...note(1,'seen','A robin by the gate.'),age:12,private:true};
  const study=note(3,'read','Library guide, page 2.');
  const risk={...note(2,'seen','Trees could be lost.'),threat:true};
  const submission=note(4,'submitted','I sent my manuscript.');
  const s={id:'songbird/wood_1',topic:'birds',title:'The robin at Elder Bank',
    started:at(1),last:at(4),origin,study,risk,submission,notes:[submission,study],
    interest:80,expertise:21,days:3,visits:2,readings:1,phase:'exploring',peers:[]};
  const roster=[ada,ben],groups=[],cache=new Map([[ada.id,[s]]]),reads=[];
  const ctx={time:{worldSeconds:at(6)},npcs:{list:[...roster,other]},
    town:{agency:{of(id){reads.push(id);return {research:cache.get(id)};},groups:{list:()=>groups}}}};
  const view=(n=ada,state={})=>researchView(ctx,n,roster,state);
  return {ctx,view,ada,ben,other,cache,roster,groups,s,reads};
}

test('Retained notes stay in date order, including a private origin and an older gate notice',()=>{
  const {view,s}=example(),before=structuredClone(s),tree=view();
  const text=tree.read();
  assert.match(text,/Since day 1/);
  assert.match(text,/Age 12 · Private/);
  assert.equal(text.match(/Library guide/g).length,1);
  assert.ok(text.indexOf(s.origin.text)<text.indexOf(s.risk.text)&&text.indexOf(s.risk.text)<text.indexOf(s.study.text));
  assert.match(text,/Submitted, waiting/);
  assert.doesNotMatch(text,/Published/);
  assert.deepEqual(s,before);
  s.submission.failed=true;
  assert.match(view().read(),/Submission failed, can try again/);
});

test('Only preview the author’s confirmed book without adding a reader',()=>{
  const {view,s,ada,ben,ctx}=example();
  s.publication={...note(5,'published','On the shelf.'),book:'book'};
  const book={published:{day:5},authorId:ben.id,pages:['What I found\n\nBehaviour changed.']};
  ctx.library={get:id=>id==='book'&&book,read:()=>assert.fail('must not record a page turn')};
  assert.doesNotMatch(view().read(),/Behaviour changed/);
  book.authorId=ada.id;
  assert.match(view().read(),/Published.*Behaviour changed/);
});

test('Membership, invitation, mentorship and an actual career change are distinct',()=>{
  const {view,s,ada,ben,cache,groups}=example();
  s.society='group';
  const g={id:s.society,name:'Bird club',members:[ben.id],invited:[],leader:ben.id};
  groups.push(g);
  s.peers.push(ben.id);s.contacts=[{role:'learner',person:ben.id,t:at(3)}];
  cache.set(ben.id,[{...s,id:'songbird/wood_2'}]);
  s.ambition={goal:'newjob',job:'vetnurse',why:'I want to help animals.',started:at(3)};
  assert.doesNotMatch(view().read(),/Achieved|Bird club|Close friend/);
  g.invited.push(ada.id);
  const tree=view();
  assert.match(tree.read(),/Bird club · Invited/);
  assert.match(tree.read(),/Learned from Ben/);
  assert.equal(tree.all().find(b=>b.dataset.who===ben.id).dataset.subject,'songbird/wood_2');
  g.members.push(ada.id);ada.jobKey='vetnurse';
  assert.match(view().read(),/Achieved.*Bird club · Member/);
  ada.jobKey='retired';g.leader=ada.id;
  assert.match(view().read(),/Retired.*Bird club · Chair/);
});

test('The village index stays within the roster, filters by topic and follows a specific subject',()=>{
  const {view,s,ada,ben,other,cache,reads,ctx}=example();
  const sky={...s,id:'sky/park',title:'Sky above the park',topic:'astronomy'};
  cache.set(ada.id,[s,sky]);
  cache.set(other.id,[{...s,title:'Hidden journal'}]);
  const state={field:'astronomy'};
  const tree=view(ben,state);
  assert.doesNotMatch(tree.read(),/Hidden journal|The robin/);
  const target=tree.all().find(b=>b.dataset.who===ada.id);
  assert.equal(target.dataset.subject,sky.id);
  const count=reads.length;
  view(ben,state);
  assert.deepEqual(reads.slice(count),[ben.id]);
  assert.equal(view(ada,{subject:sky.id}).all().find(b=>b.className==='ob-quote').textContent,sky.title);
  assert.ok(!reads.includes(other.id));
  const today=new Element();
  researchLink(today,ctx,ada,true);
  assert.equal(today.children.length,0);
  sky.plan={action:'study',status:'travelling',started:at(5)};
  researchLink(today,ctx,ada,true);
  assert.match(today.read(),/Library study.*On the way.*Sky above the park/);
});
