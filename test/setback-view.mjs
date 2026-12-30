import test from 'node:test';
import assert from 'node:assert/strict';
import { setbackView, setbackLink } from '../src/ui/setback-view.js';

class Element {
  constructor(){this.children=[];this.dataset={};this.style={};this.textContent='';}
  append(...children){this.children.push(...children);}
  add(child){this.append(child);}
  all(){return [this,...this.children.flatMap(c=>c.all())];}
  read(){return this.all().map(c=>c.textContent).join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(text,id){super();this.textContent=text;this.value=id;}};
function village(){
  const list=Array.from({length:12},(_,i)=>({name:'Resident '+i,first:'Ben',id:'p'+i}));
  const rows=list.map((n,i)=>({domain:'training',id:'lesson/'+i,goal:'Train for work',code:'lesson',
    since:600+i,next:80000,until:90000,updated:5000+i,state:i===0?'waiting':'done',importance:4,
    attempts:1,deferrals:0,determination:72,data:{secret:'private-data'},history:[
      {state:'waiting',code:'lesson',t:600,text:'I missed my lesson.'},
      {state:'waiting',t:3000,action:'adapt',source:'jev',text:'Try a later slot.'}]}));
  const people=new Map(list.map((n,i)=>[n.id,{setbacks:[rows[i]]}]));
  const ctx={npcs:{list},time:{worldSeconds:9000},town:{agency:{of:id=>people.get(id)}}};
  const view=(arg={},roster=list)=>setbackView(ctx,list[0],roster,arg);
  return {list,rows,people,ctx,view};
}
test('Opening a character’s active setback is read-only, with a review gate and separate outcome',()=>{
  const {rows,people,ctx,list,view}=village(),before=structuredClone(people);
  const link=new Element();
  setbackLink(link,ctx,list[0],'day');
  assert.equal(link.children[0].dataset.page,'setbacks');
  const pending=view().read();
  assert.match(pending,/Reconsider from Day 1 · 22:13/);
  assert.match(pending,/Deadline · Day 2 · 01:00/);
  assert.match(pending,/I missed my lesson.*Change approach.*Jev.*Try a later slot/);
  assert.doesNotMatch(pending,/Attended|private-data/);
  assert.deepEqual(people,before);
  rows[0].state='started';
  assert.match(view().read(),/Awaiting the result/);
  rows[0].state='done';
  assert.match(view().read(),/Attended a lesson/);
  assert.doesNotMatch(view().read(),/Deadline/);
});
test('Village index honours the visible roster and links to a specific case across pages',()=>{
  const {list,rows,people,view}=village();
  list[10].life={dead:true};
  people.get('p0').setbacks.unshift({...rows[0],domain:'social',id:'other',state:'done'});
  const roster=list.slice(0,11);
  const directory=opts=>view({directory:true,...opts},roster).all().filter(b=>b.dataset.who);
  const first=directory(),last=directory({offset:8});
  assert.equal(first.length,8);assert.equal(last.length,3);
  assert.equal(first[0].dataset.setback,'lesson/0');
  assert.equal(directory({filter:'active'}).length,1);
  assert.ok(!first.concat(last).some(b=>['p10','p11'].includes(b.dataset.who)));
  assert.match(view({setback:'other'}).read(),/Met in person/);
});
