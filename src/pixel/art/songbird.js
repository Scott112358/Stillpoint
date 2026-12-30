import { paint, disc, ink, cream } from './west-lane.js';

export function gardenBird(species,mode){
  const tit=species==='blue tit',wren=species==='wren';
  const back=tit?'#376392':wren?'#864827':'#735239';
  const breast=tit?'#ffe47c':wren?'#d39c66':'#f87836';
  return paint(16,15,p=>{
    const y=mode==='foraging'?8:5;
    p.poly([[1,wren?3:7],[8,8],[7,11],[1,10]],back);
    p.vline(7,11,3,ink);p.vline(10,11,3,ink);
    disc(p,8,9,5,4,ink);disc(p,8,9,4,3,breast);
    disc(p,10,y,4,4,ink);disc(p,10,y,3,3,back);
    disc(p,11,y+1,2,2,tit?cream:breast);
    disc(p,6,mode==='hopping'?6:9,3,2,back);
    p.hline(13,y+1,3,ink);p.set(11,y,ink);p.set(10,y-1,cream);
  });
}
