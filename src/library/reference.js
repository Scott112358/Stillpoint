// Older saves hold archive descriptions only. Keep actual pages from now
// on, without counting a desk reference copy as a second circulating copy.
// Stop taking books out of circulation if the save would grow too far.
const MAX_TEXT=500000;
export function keepReference(L,b) {
  const reserve=L.state.reserve??=[];
  const book={id:b.id,title:b.title,author:b.author,authorId:b.authorId,
    category:b.category,pages:b.pages.slice(),day:L.ctx.time.day};
  if(JSON.stringify(reserve).length+JSON.stringify(book).length+1>MAX_TEXT) {
    if (!L.state.reserveFull) L.notice('The reference archive is full. New work will stay in the queue to protect the existing copies.','discussion');
    L.state.reserveFull=true;
    return false;
  }
  reserve.unshift(book);
  return true;
}

export function reference(L,id) {
  if(!L.loans.here() || !L.loans.open())return null;
  const b=L.state.reserve?.find(book=>book.id===id);
  return b?structuredClone(b):null;
}
