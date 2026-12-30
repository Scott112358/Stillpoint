import { text } from './buildings-kit.js';

const ink='#302639', wood='#945638', oak='#e2a661', salt='#fff4d4', gold='#ffbf55';
const pine='#214637', fern='#619642', lime='#afce58', slate='#525061', stone='#b6ab99';

function board(p,x,y,w,h,a=wood,b=oak){
  p.rect(x,y,w,h,ink); p.rect(x+1,y+1,w-2,h-2,a);
  p.hline(x+1,y+1,w-2,b); p.vline(x+1,y+1,h-2,b);
}

function bulbs(p,g,x,y,c){
  p.rect(x-2,y,5,7,ink); p.rect(x-3,y+1,7,5,c);
  p.rect(x-1,y+1,2,5,salt); p.hline(x-2,y+3,5,gold);
  g.rect(x-2,y+1,5,5,c); g.rect(x-1,y+2,2,3,salt);
}

function kiosk(p,g,c,d,k,bloom){
  const {w,h}=p;
  for(const x of [3,w-7])board(p,x,3,4,h-3);
  if(k==='market'){
    board(p,1,22,w-2,11);
    for(let i=0;i<3;i++){
      const x=3+14*i;
      board(p,x,18,14,8);
      for(let j=0;j<5;j++){
        const u=x+j*2+1, y=15+((j+1)%2)*2;
        p.rect(u,y,4,4,[c,lime,gold][i]); p.set(u+1,y,salt); p.set(u+2,y-1,pine);
      }
      p.hline(x+1,21,12,oak); p.rect(x+4,23,6,4,salt); p.hline(x+5,24,4,ink);
    }
    for(let x=4;x<w;x+=6)p.set(x,30,oak);
  }else{
    board(p,5,6,w-10,24,slate,ink);
    for(let x=6;x<w-5;x+=6)p.vline(x,9,20,ink);
    for(let i=0;i<5;i++)p.hline(5+i,10+i*3,5-i,c);
    for(const x of [4,w-14]){
      p.rect(x,8,10,21,c); p.rect(x+3,9,3,20,'#722c44'); p.hline(x,19,10,gold);
      bulbs(p,g,x+5,10,d);
    }
    for(const x of [14,w-21]){
      board(p,x,22,7,9,slate,stone); p.rect(x+2,25,3,3,ink);
    }
    p.vline(26,17,14,salt); p.rect(24,16,5,3,ink); p.hline(24,16,3,stone);
    p.hline(23,29,7,salt); board(p,1,30,w-2,5);
    for(let x=8;x<w;x+=9)g.hline(x,32,3,gold);
  }
  for(let x=0;x<w;x++){
    const y=Math.max(1,5-Math.min(x,w-1-x));
    p.vline(x,y,10-y,ink);
    p.vline(x,y+1,7-y+(x%6!==0),Math.floor(x/6)%2?c:d);
    p.set(x,y+1,salt);
  }
  if(k==='market')bloom(p,w-6,12,c);
}

export function installation({p,g,s,c,d,r,k,stamp,bloom}){
  const {w,h}=p;
  if(k==='mural'){
    // Seaside panorama with torn paint edges and a maker's mark.
    for(let x=0;x<w;x++){
      const top=1+(x*17%11<2), water=18+Math.round(2*Math.sin(x*.32));
      p.vline(x,top,water-top,r[0]);
      p.vline(x,water,29+(x*7%3)-water,c);
      p.hline(x,water,1,d);
      if(x%5===0)p.hline(x,water+4+x%7,4,salt);
    }
    for(let y=-6;y<=6;y++){
      const u=Math.round(Math.sqrt(39-y*y));
      p.hline(10-u,11+y,2*u+1,d);
    }
    for(let i=0;i<3;i++){
      const x=35+i*5, y=9+(i%2)*3;
      p.hline(x,y,4,salt); p.set(x+4,y+1,salt); p.hline(x+5,y,3,salt);
    }
    stamp(19,6); p.hline(42,25,7,ink); p.rect(45,24,2,3,ink);
    return;
  }
  p.hline(2,h-1,w-3,'#574337');
  if(k==='market'||k==='stage')kiosk(p,g,c,d,k,bloom);
  if(k==='garden'||k==='rain'){
    const right=k==='garden'?w-2:19;
    board(p,1,h-10,right,10);
    p.rect(2,h-9,right-2,3,ink); p.hline(3,h-3,right-4,oak);
    for(let x=4;x<right;x+=3){
      const y=3+(x*7+s*2)%9;
      p.vline(x,y,h-y-6,pine);
      for(let j=y+2;j<h-6;j+=3)p.hline(x-j%4,j,4,j%2?fern:lime);
      bloom(p,x,y,x%2?c:d);
    }
    if(k==='rain'){
      board(p,21,6,16,18,r[1],c);
      for(const y of [7,12,20])p.hline(21,y,16,slate);
      p.rect(23,7,12,2,'#64c4ce'); p.hline(25,7,5,salt);
      p.rect(32,0,3,6,slate); p.vline(32,0,6,stone);
      p.hline(18,17,6,gold); p.vline(18,17,3,gold); p.set(18,21,'#82e8eb');
      p.rect(28,13,2,5,d); p.rect(27,15,4,3,d);
    }else{
      board(p,33,9,13,8,c,d); text(p,36,11,'+',salt);
      p.vline(38,17,6,ink);
    }
  }
  if(k==='lanterns'){
    for(const x of [2,w-6]){
      board(p,x,2,4,h-2,slate,stone); p.rect(x-1,0,6,3,gold);
      board(p,x-2,h-6,8,6,slate,stone);
    }
    for(let x=4;x<w-4;x++){
      const y=3+Math.round(6*Math.sin((x-4)*Math.PI/(w-8)));
      p.set(x,y,ink);
      if(x%8===2){p.vline(x,y,4,ink);bulbs(p,g,x,y+3,(x>>3)%2?d:c);}
    }
  }
  if(k==='gallery'){
    for(const x of [5,w-10])board(p,x,5,5,h-5);
    board(p,0,2,w,22,r[1],c);
    for(let i=0;i<3;i++){
      const x=2+i*15;
      p.rect(x,5,15,16,salt); p.rect(x,6,15,13,ink);
      stamp(x,6,(s+2*i)%6); p.hline(x+5,20,6,wood);
      p.hline(x+5,3,6,gold);g.hline(x+5,3,6,gold);
    }
    p.hline(1,0,47,ink);p.hline(0,1,49,oak);
  }
  if(k==='memorial'){
    board(p,2,27,w-4,5,slate,stone);
    board(p,6,7,20,21,stone,salt); board(p,4,4,24,5,slate,stone);
    p.rect(9,2,14,2,stone); p.hline(11,1,10,salt);
    board(p,9,10,14,11,ink,gold);
    for(const y of [13,15,17])p.hline(12,y,y===17?5:8,gold);
    for(const x of [5,10,23,27])bloom(p,x,26-(x%3),x%2?c:d);
    for(const x of [14,18]){p.rect(x,24,2,4,salt);g.rect(x,22,2,3,gold);p.rect(x,22,2,2,gold);}
  }
  if(k==='books'||k==='habitat'){
    for(const x of [5,w-8])board(p,x,19,4,h-19);
    board(p,2,7,w-4,19,r[1],d); p.rect(5,9,w-10,14,ink);
    for(let i=0;i<8;i++)p.hline(w/2-i*2, i,1+i*4,c);
    p.hline(0,7,w,ink);p.hline(1,8,w-2,d);
    if(k==='books'){
      for(const y of [15,22])for(let x=6;x<19;x+=2){
        const hei=4+((x+y+s)%3);
        p.vline(x,y-hei,hei,[c,d,salt,fern,gold][x%5]); p.set(x,y-2,oak);
        p.hline(5,y,15,oak);
      }
      p.hline(9,5,7,salt);p.rect(12,3,1,4,gold);
    }else{
      for(let x=5;x<23;x+=6)for(let y=10;y<22;y+=6){
        p.rect(x,y,5,5,oak);p.hline(x+1,y+1,3,wood);p.rect(x+2,y+2,2,2,ink);
      }
      p.rect(1,14,5,3,gold);p.vline(3,14,3,ink);p.rect(2,12,2,2,salt);
      bloom(p,24,27,d);
    }
  }
}
