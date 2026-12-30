// Tabletop details are baked into the furniture sprite, so they follow its
// depth, rotation of the footprint and cutaway without adding a draw call.
export function tableware(S, room, seed) {
  const {P,ox,oy,w,d} = S;
  if (w<11 || d<10) return;
  const x=ox+Math.floor(w/2), y=oy+Math.floor(d/2);
  const cream='#fff5da', brown='#703c26', shadow='#986b52', teal='#448484';
  const cup=(a,b,c)=>{
    P.hline(a-2,b+2,5,shadow); P.rect(a-1,b-1,4,3,c);
    P.hline(a-1,b-2,4,cream); P.hline(a,b-1,2,brown); P.vline(a+3,b-1,2,c);
  };
  function pot(a,b){
    P.rect(a-1,b-1,4,4,teal); P.hline(a-2,b-1,6,'#adc7b9');
    P.vline(a,b-5,4,'#497539');P.hline(a-2,b-3,4,'#74a755');
    P.rect(a-1,b-6,2,2,'#b44335');P.rect(a+1,b-5,2,2,'#f9ad38');
  }
  if (room==='cafe' || room==='bakery') {
    if(seed%3===1)pot(x,y);
    else {
      cup(x-2,y-1,teal);
      P.rect(x+1,y+1,4,3,'#debd8a'); P.hline(x+1,y+1,4,brown);
      P.hline(x+2,y,2,'#c24737');
    }
  } else if(room==='pub'){
    const a=x-3,b=y-2;
    P.rect(a-1,b+3,6,2,brown); P.rect(a,b-1,4,5,'#8d4827');P.rect(a+1,b,2,3,'#e2a240');
    P.hline(a,b-1,4,cream);P.vline(a+4,b,2,'#f5d595');
    if(seed%2){P.rect(x+2,y,4,5,'#722639'); P.hline(x+2,y+1,4,cream); P.hline(x+3,y+3,2,cream);}
    else {P.rect(x+2,y+1,3,2,'#f8ce68');P.set(x+2,y,'#7c3b2a');}
  } else if(room==='home' || room==='nell_home'){
    if(w>15)pot(x+1,y-1);
    else cup(x,y,'#a94c37');
  } else if(room==='school'||room==='office'||room==='library'){
    P.rect(x-5,y-3,10,7,seed%2?teal:'#8c3940');P.rect(x-4,y-3,8,6,cream);
    P.vline(x,y-3,6,'#b5a48b');
    for(let i=-2;i<3;i+=2){P.hline(x-3,y+i,2,shadow);P.hline(x+1,y+i,2,shadow);}
  }
}
