// Shared by pasture art, player contact, and the shift board. Coordinates
// mark the feet rather than the centre of a sprite.
export const animals=[];
for(let i=0;i<12;i++)animals.push(['sheep',-244+i%4*5.5,-2+Math.floor(i/4)*6.2]);
for(let i=0;i<4;i++)animals.push(['cow',-244+i*5.5,17]);
for(let i=0;i<10;i++)animals.push(['hen',-244+i%5*4,38+Math.floor(i/5)*4]);
for(let i=0;i<4;i++)animals.push(['hen',-244+i*5,28]);

export function meadowAnimal(i,sim){
  const [kind,a,b]=animals[i],hen=kind==='hen';
  const t=sim*(hen?.93:.35)+i*17,v=Math.cos(t);
  const x=a+Math.sin(t)*(hen?1.5:1.8),z=b+Math.sin(t*.62)*(hen?1.1:1.7);
  return {kind,x,z,frame:Math.abs(v)<.5?2:Math.floor(t*6)%2,flip:v<0};
}

export const herds={dairy:['cow',4],hens:['hen',9],sheep:['sheep',6]};
export function grazingAnimal(p,i,seconds){
  const a=seconds*.002+i*11;
  const x=p.x-4.6+(i%3)*4.6+Math.sin(a)*1.18;
  const z=p.z-1.4+Math.floor(i/3)*2.85+Math.cos(a*.74)*.65;
  return {x,z,frame:Math.sin(a)<-.5?2:Math.floor(seconds*.05+i)%2,flip:Math.cos(a)<0};
}
