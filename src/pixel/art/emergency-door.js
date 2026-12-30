import { text, textW } from './buildings-kit.js';
import { Img, sprite } from './tiles-img.js';

// Front elevation lives on the wall layer, so the whole entrance cuts
// away with the ward. Keep the pavement and its light outside the room.
export function emergencyDoor(B,x,y){
  const {P,G}=B;
  const navy='#1d3346',silver='#b9cbd2',ivory='#fff8e4',red='#c31134';
  const block=(dx,dy,w,h,c,glow=0)=>{
    P.rect(x+dx,y+dy,w,h,c);
    G.rect(x+dx,y+dy,w,h,glow);
  };
  // Recessed reveal with illuminated sidelights and four glazing panels.
  block(-69,-46,138,46,navy);
  block(-64,-42,128,42,'#647d88');
  for(const side of [-1,1]){
    const post=side<0?-68:58;
    block(post,-42,10,42,silver);
    block(post+1,-41,3,40,'#eff5ec');
    block(post,-6,10,6,'#566576');
    block(post+3,-29,4,13,ivory,'#ffedbd');
    for(let i=0;i<3;i++){
      const pane=side<0?-18-19*i:1+19*i;
      block(pane,-40,18,39,'#d2e4de');
      block(pane+1,-39,16,37,navy);
      block(pane+2,-38,14,33,i?'#436379':'#729baa',i?'#373231':'#665640');
      block(pane+2,-37,14,4,'#284761','#4d4138');
      block(pane+2,-24,14,10,i?'#527888':'#92bac0',i?'#41382e':'#645139');
      block(pane+2,-20,14,2,'#f6f1dc','#eae6c9');
      block(pane+2,-17,14,1,'#005eb8');
      block(pane+2,-8,14,3,'#95aeb6');
      for(let k=0;k<9;k++)block(pane+4+k,-27-k,2,1,'#c7e3e4','#a9bba7');
      if(!i){
        // Arrows slide out from the centre line. Green motion sensor above.
        for(let j=-2;j<=2;j++)block(pane+8+side*(2-Math.abs(j)),-13+j,2,1,ivory,'#fbf6dc');
      }
    }
  }
  block(-19,-2,38,2,silver);
  block(-5,-41,10,4,navy);
  block(-1,-40,2,1,'#7cfe9c','#78ffaa');
  // Cantilevered canopy, folded edge, deep red illuminated fascia.
  block(-87,-85,174,44,navy);
  block(-85,-84,170,12,'#90a6b5');
  block(-85,-83,170,2,'#fffef7');
  for(let i=-82;i<85;i+=12)block(i,-81,1,8,'#c9dce0');
  block(-86,-73,172,28,'#870f2a','#510723');
  block(-85,-72,170,25,red,'#83152b');
  block(-85,-72,170,1,'#fa5360','#e62d41');
  block(-14,-67,1,16,'#ffb1ac','#ef9f8a');
  for(const surface of [P,G]){
    text(surface,x-72,y-67,'A&E','#ffffff',{scale:3});
    text(surface,x+38-Math.floor(textW('EMERGENCY',2)/2),y-65,'EMERGENCY','#ffffff',{scale:2});
  }
  for(const s of [-1,1])for(const k of [14,46,72])block(s*k-5,-44,10,2,ivory,'#fffadc');
}

export function emergencyPath(){
  const im=new Img(96,49);
  im.rect(0,0,96,49,'#687883');
  for(let y=0;y<49;y+=12)for(let x=0;x<96;x+=16)
    im.rect(x,y,15,11,((x/16+y/12)%2)?'#a6a69f':'#b6b6ab');
  im.rect(25,0,46,49,'#6d3543');
  im.rect(27,0,42,49,'#a23440');
  for(const x of [29,65])im.rect(x,0,2,49,'#fff5d3');
  im.rect(32,0,32,9,'#324553');
  for(let y=1;y<9;y+=2)im.hline(33,y,30,'#526371');
  for(const y of [17,31])for(let x=-7;x<=7;x++)
    im.vline(48+x,y+Math.abs(x),3,'#fff6d9');
  for(const x of [8,72]){
    im.rect(x,6,16,7,'#d7b769');
    for(let k=0;k<15;k+=3)for(const y of [7,10])im.rect(x+k+1,y,2,2,'#f4db8a');
  }
  return sprite(im,48,0);
}
