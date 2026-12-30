import { paint, disc, title, ink, cream, oak, honey } from './west-lane.js';

const scarlet='#b94536', dark='#292631', leaf='#476c45', pale='#c9b79c';
export function animal(kind,pose) {
  const hen=kind==='hen', cow=kind==='cow', down=pose===2;
  if(hen) return paint(16,15,p=>{
    p.rect(5,10,2,4,honey); p.vline(pose===1?10:8,10,4,honey);
    p.poly([[1,3],[7,8],[3,10]],ink);
    disc(p,7,8,5,4,oak); disc(p,7,7,4,3,'#d98043');
    disc(p,5,8,3,2,'#fcbd69');
    const y=down?10:5;
    disc(p,11,y,3,3,cream); p.rect(10,y-4,3,2,scarlet); p.set(12,y,ink);
    p.rect(14,y+1,2,2,honey);p.rect(12,y+3,2,2,scarlet);
  });
  const w=cow?46:31, h=cow?29:22;
  return paint(w,h,p=>{
    for(const x of [5,9,w-15,w-11]) {
      const a=x+(pose===1?(x%2?1:-1):0);
      p.rect(a,h-12,3,11,ink); p.rect(a,h-8,2,5,pale);
      if(pose===1&&x%2) p.rect(a,h-2,3,2,0);
    }
    const x=w/2-3, y=cow?12:10;
    const rw=cow?17:11, rh=cow?9:7;
    disc(p,x,y,rw,rh,ink); disc(p,x,y-1,rw-1,rh-1,pale);
    disc(p,x,y-2,rw-2,rh-2,cream);
    if(cow) {
      disc(p,10,10,6,7,ink); disc(p,26,8,6,5,ink);disc(p,20,15,3,4,ink);
      p.vline(2,10,10,ink); p.rect(1,18,3,3,dark);
    } else {
      for(let i=0;i<5;i++) {
        disc(p,5+i*4,6+(i%2),3,3,'#fff8df');
        disc(p,4+i*4,11+(i%2),2,2,cream);
      }
    }
    const a=w-6,b=down?h-6:y-3;
    if(down) disc(p,a-3,b-3,4,4,ink);
    disc(p,a,b,4,5,dark); p.rect(a-7,b-4,6,2,ink);
    p.rect(a+1,b-5,4,2,ink);
    p.rect(a,b-2,2,2,cream);p.set(a+1,b-2,dark);
    if(cow) {disc(p,a+1,b+3,4,2,'#da9982'); p.set(a+3,b+3,ink);}
    else p.rect(a-5,b-4,2,2,honey);
  });
}

export function tractor(red) {
  const body=red?scarlet:'#42734d', edge=red?'#e08247':'#8ea744';
  return paint(74,51,p=>{
    p.rect(4,26,63,15,ink);p.rect(7,22,29,12,body);
    p.rect(8,4,29,23,ink); p.rect(10,6,24,16,'#5f8790');
    p.poly([[11,7],[28,7],[14,21],[11,21]],'#9ac7c8');
    p.rect(22,5,3,20,ink);p.rect(8,19,11,8,ink);
    p.rect(5,2,35,5,ink); p.rect(6,2,33,3,edge);
    p.rect(30,0,6,3,honey); p.rect(44,8,4,18,ink);p.vline(45,9,15,pale);
    p.rect(43,7,6,3,dark);p.rect(36,21,31,15,ink);p.rect(37,22,28,12,body);
    p.rect(38,23,26,2,edge);p.hline(38,28,24,honey);
    for(let i=0;i<5;i++) p.vline(50+i*2,26,6,ink);
    p.rect(63,26,4,4,cream);p.rect(66,34,6,4,dark);
    p.rect(2,16,29,4,body);p.hline(3,16,28,edge);
    for(const [x,y,r] of [[18,34,15],[58,40,9]]) {
      disc(p,x,y,r,r,dark);
      for(let j=0;j<14;j++) p.rect(x+Math.cos(j*.45)*r-1,y+Math.sin(j*.45)*r-1,3,3,'#494449');
      disc(p,x,y,r-5,r-5,honey);disc(p,x,y,r-7,r-7,oak);disc(p,x,y,2,2,cream);
    }
    p.rect(34,37,12,2,pale); p.rect(34,42,12,2,pale);
  });
}
export function coop() {
  return paint(88,64,p=>{
    for(let x of [9,69]) p.rect(x,38,7,25,ink);
    p.rect(5,18,78,34,ink);
    for(let y=20;y<50;y+=5) p.rect(7,y,74,4,scarlet);
    p.rect(26,29,22,23,cream);p.rect(28,31,18,21,ink);
    p.poly([[29,50],[45,50],[49,64],[25,64]],oak);
    for(let y=52;y<64;y+=3) p.hline(28,y,18,honey);
    p.poly([[2,22],[11,1],[78,1],[86,22]],ink);
    for(let i=0;i<5;i++)p.rect(12-i*2,3+i*4,64+i*4,3,'#57606a');
    p.rect(52,28,27,13,ink);title(p,66,32,'EGGS');
  });
}
export function hive() {
  return paint(28,28,p=>{
    p.rect(3,6,22,21,ink);
    for(let y of [7,13,19]) p.rect(4,y,20,5,honey);
    p.rect(8,20,12,2,ink);p.rect(1,23,26,2,cream);
    p.poly([[0,7],[6,1],[22,1],[28,7]],'#516676');
    p.hline(5,1,18,cream);
  });
}
export function board(label) {
  const w=label.length*5+10;
  return paint(w,29,p=>{
    p.rect(w/2-2,4,5,25,ink);p.rect(w/2-1,6,2,22,oak);
    p.rect(1,1,w-2,16,ink);p.rect(2,2,w-4,14,'#285245');
    p.hline(3,3,w-6,honey);p.hline(3,14,w-6,honey);
    title(p,w/2,6,label);
  },Math.floor(w/2));
}

const stone=['#81776c','#938676','#ada18d','#beb097','#d3c7ad'];
export function stonework(vertical,length) {
  return paint(vertical?12:length, vertical?length+15:23,p=>{
    if(vertical) {
      p.rect(1,3,10,length+12,ink);
      for(let y=2;y<length;y+=6) {
        p.rect(2,y,8,6,stone[1]);p.rect(3,y,7,5,stone[2+y%3]);
        p.vline(3,y,5,stone[4]);p.rect(9,y,2,4,stone[0]);
      }
      for(let y=length;y<length+15;y+=4)p.rect(2,y,8,3,stone[y%3]);
    } else {
      p.rect(0,4,length,18,'#574f4b');
      for(let y=7;y<20;y+=4)for(let x=-y%7;x<length;x+=9){
        const k=(x*7+y*3+50)%4;
        p.rect(x,y,8,3,stone[k]);p.hline(x+1,y,6,stone[k+1]);
      }
      for(let x=0;x<length;x+=6){
        p.rect(x,2,5,5,stone[x%4+1]);p.hline(x,2,5,stone[4]);p.hline(x,6,5,stone[0]);
        if(x%5===0)p.rect(x,18,4,3,leaf);
      }
    }
  },vertical?6:length/2,vertical?length+12:19);
}

export function strip(crop,phase,seed) {
  const wheat=crop==='wheat', veg=crop==='veg';
  return paint(64,36,p=>{
    for(let j=0;j<3;j++) {
      const y=14+j*7;
      p.rect(0,y,64,7,'#75503a');p.rect(0,y+1,64,4,'#a5754c');
      for(let i=0;i<17;i++)p.hline((i*31+j*5+seed)%64,y+i%6,3,i%3?'#935e3b':'#bd905c');
      if(!phase)continue;
      for(let i=0;i<(wheat?23:8);i++) {
        const r=Math.abs(Math.sin((i*723+j*61+seed*5)*12.17));
        const x=Math.floor((i*(wheat?2.8:8)+j*4+r*3)%64), k=Math.floor(r*4.9);
        const h=phase===1?3:phase===2?7+k:11+k;
        const ripe=phase===3, a=y+2-h;
        if(wheat) {
          p.vline(x,a,h+2,ripe?'#916637':leaf);p.vline(x+1,a,h,ripe?'#dc9e42':'#7d9943');
          p.rect(x-1,a+2,2,h/3,ripe?k%2?'#f8c958':'#edb657':'#b6c852');
          if(ripe)p.rect(x,a,2,3,k%2?'#ffe692':k===0?'#ce8c3c':'#ffda71');
        } else {
          const r=phase+1;
          disc(p,x,y-r,r,r,leaf);disc(p,x-1,y-r-1,r-1,r-1,k%2?'#7e9f4c':'#9eae44');
          if(ripe&&k>0)p.rect(x,y-r,veg?4:2,veg?4:2,veg?[scarlet,'#df8a3d','#a05163'][seed%3]:cream);
        }
      }
    }
  },32,34);
}

export function wildflowers(seed) {
  return paint(52,25,p=>{
    for(let i=0;i<18;i++) {
      const x=25+Math.round(Math.sin(i*7+seed)*((i*11)%24)), y=6+(i*i+seed*i*3)%14;
      p.vline(x,y,3+i%4,leaf);p.vline(x+1,y+1,3,'#b6b954');
      if(i%2===0){p.rect(x-1,y-2,3,3,[cream,'#daad41','#be5750','#b59ac9'][i%3+seed%2]);p.set(x,y-1,honey);}
    }
  });
}

export function hay() {
  return paint(34,27,p=>{
    p.rect(3,5,28,21,oak);p.rect(7,1,20,25,oak);
    for(let x=11;x<=21;x++)disc(p,x,13,11,12,'#c78a40');
    p.rect(8,3,15,7,'#eabc54');
    for(let i=0;i<16;i++)p.hline(7+(i*7)%18,3+i,4,i%3?honey:oak);
    for(let x of [12,18])p.vline(x,2,22,cream);
    for(let r=11;r>0;r-=2)disc(p,11,13,r,r,r%4===3?'#cb9046':'#ffe27d');
  });
}

export function hayloft() {
  return paint(178,143,p=>{
    p.rect(9,68,160,73,ink);
    p.poly([[3,77],[27,28],[89,2],[151,28],[175,77]],ink);
    p.poly([[8,76],[31,32],[89,8],[147,32],[170,76]],cream);
    p.poly([[12,76],[34,35],[89,12],[144,35],[166,76]],scarlet);
    p.rect(11,76,156,62,scarlet);
    for(let x=15;x<167;x+=5){
      const y=16+Math.round(Math.abs(x-89)*0.42+Math.max(0,Math.abs(x-89)-53)*1.55);
      p.vline(x,y,138-y,'#883e37');p.vline(x+1,y,138-y,'#ca6347');
    }
    for(let y of [74,132])p.rect(10,y,158,4,cream);
    for(let x of [12,161])p.rect(x,75,5,63,cream);
    p.rect(68,31,42,39,cream); p.rect(71,34,36,33,ink);
    for(let i=0;i<4;i++)p.rect(73+i*8,50+(i%3)*2,8,14,honey);
    p.rect(43,79,92,62,ink);
    for(let x of [40,100]){
      p.rect(x,78,38,62,cream);p.rect(x+3,81,32,56,scarlet);
      p.poly([[x+2,81],[x+6,81],[x+36,137],[x+32,137]],cream);
      p.poly([[x+32,81],[x+36,81],[x+6,137],[x+2,137]],cream);
    }
    for(let x of [21,142]){
      p.rect(x,87,15,22,cream);p.rect(x+2,89,11,18,'#4c6672');p.hline(x,98,15,cream);p.vline(x+7,89,18,cream);
    }
  });
}
