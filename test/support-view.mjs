import test from 'node:test';
import assert from 'node:assert/strict';
import { Support } from '../src/town/support.js';
import { supportView, supportLink } from '../src/ui/support-view.js';

class Element {
  constructor(){this.children=[];this.dataset={};this.textContent='';}
  append(...children){this.children.push(...children);}
  add(child){this.append(child);}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  read(){return this.all().map(c=>c.textContent).join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(label,id){super();this.textContent=label;this.value=id;}};

function village(){
  const list=['Anna','Bill','Carla','Dot'].map(id=>({id,first:id,name:id,age:30,role:'townsfolk',traits:['kind'],rel:new Map()}));
  const [a,b,c,w]=list;
  w.rel.set(a.id,{aff:40});
  const ctx={npcs:{list,get:id=>list.find(n=>n.id===id)},time:{worldSeconds:36000,day:1},
    awareness:{sense:()=>'seen'},town:{}};
  const s=ctx.town.support=new Support(ctx);
  const row=s.give({id:'first',from:a,to:b,kind:'gift',text:'Shared an apple.',witnesses:[w]});
  const view=(n,v={},roster=list)=>supportView(ctx,n,roster,v);
  return {ctx,s,row,a,b,c,w,view};
}
test('A sighting stays separate from the private exchange and never creates a second village entry',()=>{
  const {ctx,s,a,b,w,view}=village(),before=s.serialize();
  const witness=view(w).read();
  assert.match(witness,/Saw them help/);
  assert.doesNotMatch(witness,/Bill|apple|Helped me/);
  assert.match(view(a).read(),/Help given/);
  assert.match(view(b).read(),/Helped me/);
  const index=view(w,{directory:true});
  assert.equal(index.all().filter(x=>x.dataset.support).length,1);
  assert.doesNotMatch(view(w,{directory:true},[a,w]).read(),/Bill|apple/);
  const link=new Element();
  supportLink(link,ctx,w,'ties');
  assert.equal(link.children[0].dataset.page,'support');
  assert.deepEqual(s.serialize(),before);
});
test('Mutual help stays chronological and links to the exact later receipt',()=>{
  const {ctx,s,row,a,b,view}=village();
  row.status='open';row.until=90000;
  s.thank(b,row.id);
  ctx.time.worldSeconds+=1200;
  s.give({id:'second',from:b,to:a,kind:'gift',text:'Shared water.'});
  const panel=view(b,{support:row.id});
  assert.match(panel.read(),/Helped each other.*Bill said thanks.*Later.*Shared water/);
  assert.doesNotMatch(panel.read(),/In return|passed it on/i);
  assert.ok(panel.all().some(x=>x.dataset.support==='second'&&x.dataset.who===b.id));
  assert.match(view(b,{support:'second'}).read(),/Earlier help from Anna/);
  assert.doesNotMatch(view(a,{support:row.id}).read(),/Shared water/);
});
test('A linked decision can show a real chain, source and outcome, but a plan alone cannot',()=>{
  const {ctx,s,row,b,c,view}=village();
  row.status='open';row.until=90000;
  const need=s.need({knownBy:b,person:c,id:'need',text:'Some company.',kind:'company',until:50000});
  Object.assign(need,{state:'started',source:'jev',inspired:row.id,result:'I sent a message.'});
  assert.match(view(b).read(),/In progress · Jev.*I sent a message/);
  assert.doesNotMatch(view(b,{directory:true,filter:'forward'}).read(),/Anna → Bill → Carla/);
  ctx.time.worldSeconds+=1200;
  s.give({id:'visit',from:b,to:c,kind:'company',text:'Paid a visit.',needId:need.id});
  assert.match(view(b,{directory:true,filter:'forward'}).read(),/Anna → Bill → Carla/);
  assert.match(view(b,{support:row.id}).read(),/Passed on.*Paid a visit.*Followed through · Jev/);
});
