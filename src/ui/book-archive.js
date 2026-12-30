// The retired collection is available in the building, including old
// local titles which no longer appear in the lending index.
export function archiveAtDesk(body,lib) {
  const reserve=lib.referenceList();
  if(!reserve.length)return;
  const row=(parent,tag,cls,text)=>{
    const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
  };
  const box=row(body,'details','br-note','');
  const heading=row(box,'summary','','Reference archive · '+reserve.length);
  heading.style.cursor='pointer';
  row(box,'p','','Read retired editions here during opening hours. They cannot be borrowed.');
  if(!lib.loans.here() || !lib.loans.open())return;
  const search=row(box,'input','','');
  search.type='search';search.placeholder='Search by title or author';search.setAttribute('aria-label',search.placeholder);
  const list=row(box,'div','','');
  const render=()=>{
    list.replaceChildren();
    const query=search.value.trim().toLocaleLowerCase('en-GB');
    for(const entry of reserve) {
      if(![entry.title,entry.author].some(s=>String(s).toLocaleLowerCase('en-GB').includes(query)))continue;
      const card=row(list,'details','br-note','');
      row(card,'summary','',entry.title+' · '+entry.author).style.cursor='pointer';
      const pages=row(card,'div','','');
      card.ontoggle=()=>{
        pages.replaceChildren();
        if(!card.open)return;
        const b=lib.reference(entry.id);
        if(!b){pages.textContent='Visit the library during opening hours.';return;}
        for(const [i,text] of b.pages.entries()){
          row(pages,'small','','Page '+(i+1)+' of '+b.pages.length);
          const p=row(pages,'p','',text);
          Object.assign(p.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',font:'17px/1.65 Georgia,serif'});
        }
      };
    }
    if(!list.childElementCount)row(list,'p','','No matching titles.');
  };
  search.oninput=render;render();
}
