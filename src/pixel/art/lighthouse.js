// The marina light. Row heights follow the curvature of the masonry,
// including the daymark, gallery, threshold and the weathering at the foot.
const chalk = ['#fffbed','#f6eddc','#e4dfd5','#cbc8c8','#a4a8b2','#7a8397'];
const oxide = ['#ff966a','#eb664a','#cc4937','#a93731','#872f32','#612638'];
const granite = ['#d2c1a6','#bcaa93','#a59989','#877e78','#6d6c70','#525364'];
const iron = '#212f3f', brass = '#e3ab4d';

export function lighthouse(B) {
  const {P,G} = B, cx = Math.round(B.x0 + B.Wpx/2), ground = B.yG-5;
  const deck = ground-91, lens = deck-12;
  const arc = (x,r) => Math.round(Math.sqrt(Math.max(0,r*r-x*x))*.24);
  const face = (u) => u<-.9?2:u<-.7?1:u<-.23?0:u<.23?1:u<.47?2:u<.73?3:u<.92?4:5;
  for(let x=-26;x<=26;x++) {
    const foot=ground-6+arc(x,26), c=cx+x;
    for(let y=foot;y>=deck-2;y--) {
      const h=foot-y, r=h<7?26:h<9?25:Math.round(24-.098*(h-9));
      if(Math.abs(x)>r) continue;
      const tone=face(x/r), course=h%5, mark=(123*h+43*x+9*x*x+37*h*h)&255;
      const seam=!course||(x+40+((h/5|0)%2)*5)%11===0;
      let col=h<8?granite:h>=47&&h<65?oxide:chalk;
      let dim=Number((h<8&&seam)||h===8||h===64||mark<5||h>82||seam&&mark<52);
      if(h>85)dim++;
      P.set(c,y,col[Math.min(5,tone+dim)]);
    }
  }
  // Recessed arched windows with a pale stone key and salt-stained sill.
  for(const [dx,dy] of [[-7,36],[5,74]]) {
    const x=cx+dx,y=ground-dy;
    P.rect(x-4,y-5,9,11,granite[1]); P.rect(x-3,y-6,7,2,granite[1]);
    P.rect(x-2,y-6,5,11,iron); P.rect(x-3,y-4,7,9,iron);
    P.rect(x-2,y-4,5,8,'#42728a'); P.vline(x-2,y-4,7,'#93cccf');
    P.hline(x-2,y-1,5,iron); P.rect(x-1,y-7,3,2,chalk[0]);
    P.hline(x-5,y+6,11,granite[4]); P.hline(x-5,y+5,11,chalk[1]);
    G.rect(x-1,y-3,3,2,'#ffc277'); G.rect(x-1,y,3,3,'#ee9f58');
  }
  // Heavy blue planked door built into the drum, steps on the paving.
  const top=ground-25;
  P.rect(cx-8,top,17,23,granite[3]); P.rect(cx-7,top,15,23,granite[0]);
  P.rect(cx-6,top+1,13,21,iron); P.rect(cx-5,top+2,11,20,'#305576');
  for(let x=-4;x<6;x+=3)P.vline(cx+x,top+2,19,'#1e415c');
  for(const y of [top+5,top+17])P.hline(cx-5,y,5,iron);
  P.rect(cx+3,top+11,2,2,brass); P.set(cx+3,top+11,chalk[0]);
  P.rect(cx-10,top-2,21,3,granite[2]); P.hline(cx-10,top-2,21,chalk[0]);
  for(let i=0;i<3;i++){
    P.rect(cx-8-i,ground-3+i*3,17+2*i,3,granite[4]);
    P.hline(cx-8-i,ground-3+i*3,17+2*i,granite[0]);
  }
  // Cast-iron gallery with a shallow curved underside and front rails.
  for(let x=-22;x<=22;x++){
    const y=deck+arc(x,22)-3;
    P.vline(cx+x,y,4,iron); P.set(cx+x,y+1,'#627482');
    if(Math.abs(x)<20)P.vline(cx+x,y+4,2,granite[3]);
  }
  for(let x=-14;x<=14;x++) {
    const c=cx+x,u=x/14,y=lens-10;
    P.vline(c,y,21,iron);
    if(x%7!==0){
      P.vline(c,y+2,16,'#407b90'); P.vline(c,y+2,6,'#76b8c4');
      if((x+13)%7===0)P.vline(c,y+3,11,'#c0e6dd');
    }
    if(Math.abs(x)<6){
      const height=Math.round(7-3*u*u);
      P.vline(c,lens-height,height*2+1,'#f19940');
      G.vline(c,lens-height,height*2+1,'#ffbf6c');
    }
  }
  for(let y=-5;y<=5;y+=2)P.hline(cx-4,lens+y,9,'#ffd679');
  P.rect(cx-2,lens-4,5,9,'#fffbd7'); G.rect(cx-3,lens-5,7,11,'#fff7c7');
  B.out.beacon={x:cx,y:lens};
  for(let x=-22;x<=22;x++){
    const y=deck+arc(x,22)-3;
    if(x%5===0||Math.abs(x)===22)P.vline(cx+x,y-8,8,iron);
    P.set(cx+x,y-8,iron); P.set(cx+x,y-9,'#738690');
    P.set(cx+x,y-4,'#354453');
  }
  // Ribbed cap, ventilator and a brass lightning finial.
  for(let x=-17;x<=17;x++) {
    const u=x/17,y=lens-11-Math.round(10*Math.sqrt(1-u*u));
    P.vline(cx+x,y,lens-9-y,oxide[face(u)]);
    P.set(cx+x,lens-10,iron); P.set(cx+x,lens-9,iron);
    if(x%8===0)P.vline(cx+x,y+1,Math.max(0,lens-11-y),oxide[4]);
  }
  P.rect(cx-3,lens-25,7,5,iron); P.rect(cx-4,lens-26,9,2,oxide[2]);
  P.vline(cx,lens-33,7,iron); P.rect(cx-1,lens-31,3,3,brass);
}
