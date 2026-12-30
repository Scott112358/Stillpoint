import {text, textW, ramp} from './buildings-kit.js';

const colours = {parcels:'#bd3032', stores:'#1f67ac', signals:'#ce8a1e', mess:'#298168'};
const cream = '#fff3ca', ink = '#152841', gold = '#efbd64';

function emblem(P, id, x, y, col) {
  P.rect(x-2,y-2,26,26,ink);
  P.rect(x,y,22,22,col);
  if (id === 'parcels') {
    P.rect(x+2,y+5,18,13,cream);
    for (let i=0;i<9;i++) {
      P.set(x+2+i,y+5+i,ink); P.set(x+19-i,y+5+i,ink);
    }
  } else if (id === 'stores') {
    P.rect(x+7,y+3,8,6,cream); P.rect(x+9,y+5,4,2,col);
    P.rect(x+2,y+7,18,12,cream);
    for (const u of [5,15]) {
      P.vline(x+u,y+7,12,col);
      P.rect(x+u-1,y+19,3,2,ink);
    }
  } else if (id === 'signals') {
    P.rect(x+7,y+1,8,17,ink); P.rect(x+10,y+17,2,5,ink);
    for (const [i,c] of ['#f24231','#ffd64c','#46ca8e'].entries()) {
      P.rect(x+9,y+3+i*5,4,4,c); P.set(x+10,y+3+i*5,cream);
    }
  } else {
    P.rect(x+14,y+9,6,6,cream); P.rect(x+15,y+10,4,3,col);
    P.rect(x+4,y+8,12,9,cream); P.hline(x+2,y+18,17,cream);
    for (const u of [6,10,14]) {
      P.vline(x+u,y+2,3,cream); P.vline(x+u+1,y+4,2,cream);
    }
  }
}

// Keep the same door anchor, window spacing and depth as the office shell.
// All the details are either painted on the wall or behind the glass.
export function stationFront(B, S, ly) {
  const col = colours[S.id];
  if (!col) return;
  const {P, G, x0, x1, yG} = B, w = x1-x0, cx = Math.round((x0+x1)/2);
  const R = ramp(col);
  const title = S.name.toUpperCase(), scale = textW(title)*2 < w-64 ? 2 : 1;
  const y = ly-9;
  G.rect(x0+3,y,w-6,16,0);
  P.rect(x0+3,y,w-6,16,ink);
  P.rect(x0+3,y+1,w-6,13,col);
  P.hline(x0+3,y+1,w-6,R[4]);
  P.hline(x0+3,y+13,w-6,R[1]);
  const sx = cx-Math.floor(textW(title)*scale/2);
  text(P,sx,y+3,title,cream,{scale});
  text(G,sx,y+3,title,'#f0c798',{scale});
  for (const x of [x0+18,x1-40]) {
    const v = yG-30;
    G.rect(x-3,v-3,28,28,0);
    emblem(P,S.id,x,v,col);
  }
  for (const u of [x0+5,cx+14]) {
    const width = Math.floor(w/2)-19;
    G.rect(u,yG-6,width,6,0);
    P.rect(u,yG-6,width,6,R[1]); P.hline(u,yG-6,width,R[4]);
  }
  if (S.id !== 'stores' && S.id !== 'parcels') return;
  for (const side of [-1,1]) for (let i=0;i<3;i++) {
    const x = cx + side * (27 + 21*i) - 8, h = [9,15,11][i], v = yG-6-h;
    const post = S.id === 'parcels';
    G.rect(x,v-4,17,h+4,0);
    if (!post) {
      P.rect(x+5,v-4,8,5,cream); P.rect(x+6,v-3,6,3,ink);
    }
    const shade = post ? ['#a96b3c','#c68e51','#dca666'][i] : ['#bc4750','#2c907e','#e09832'][i];
    P.rect(x,v,17,h,ink);
    P.rect(x+1,v+1,15,h-1,shade);
    P.hline(x+1,v+1,15,ramp(shade)[4]);
    if (post) {
      P.rect(x+5,v+1,3,h-1,gold); P.rect(x+10,v+3,5,4,cream);
    } else for (const dx of [4,12]) P.vline(x+dx,v+1,h-1,ink);
  }
}
