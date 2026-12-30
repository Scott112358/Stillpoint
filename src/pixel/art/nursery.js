// The small world sprite and the family album share the same cut-out.
export function nursery(g,type,skin='#d99e74',hair='#553632'){
  const ink='#392f32',brass='#c69759',oak='#a06240',teal='#38665e',light='#91b5a0';
  const shape=(d,fill,stroke=ink,w=1.35)=>{
    const p=new Path2D(d);
    if(fill){g.fillStyle=fill;g.fill(p);}
    if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(p);}
  };
  const circle=(x,y,r,c,b)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();
    if(b){g.strokeStyle=b;g.lineWidth=1.2;g.stroke();}};
  g.save();g.lineJoin=g.lineCap='round';
  if(type==='toddler'){
    shape('M20 36v7m8-7v7',null,ink,5);
    shape('M21 22Q16 23 16 35Q24 39 32 35L28 22Z','#c4714a');
    shape('M18 25L11 21M29 25L34 30',null,'#de9165',4);
    circle(24,16,9,skin,ink);
    shape('M15 17Q12 7 22 6Q34 4 33 17Q29 16 26 11Q22 16 15 17Z',hair);
    circle(21,17,1,ink);circle(28,17,1,ink);
    shape('M23 21q2 2 4 0',null,ink,1);
    shape('M16 8Q23 -1 32 7L34 11H14Z',teal);
    circle(23,4,3,'#f4d298');
    g.restore();return;
  }
  const crib=type==='crib';
  if(crib){
    shape('M8 31v13m32-13v13',null,oak,4);
    shape('M6 13H42V38H6Z','#e4b078');
    shape('M7 17H41V33H7Z','#f6ddae');
  }else{
    for(const x of [14,37]){circle(x,39,6,ink);circle(x,39,4,'#d0b99b');circle(x,39,2,brass);}
    shape('M14 39L39 24M37 39L10 23L7 13H2',null,ink,3);
    shape('M14 39L39 24M37 39L10 23L7 13H2',null,brass,1.2);
    shape('M10 23Q8 2 24 3Q37 5 36 23Z',teal);
    shape('M16 22Q13 7 24 4Q34 6 36 23Z',light);
    shape('M18 21Q19 8 25 7Q34 8 36 22Z','#2f4846');
  }
  circle(24,crib?20:17,7,skin,ink);
  shape(crib?'M18 19q3-10 11-4q-7-1-11 4':'M18 16q3-10 11-4q-7-1-11 4',hair,hair,1);
  const y=crib?21:18; shape('M21 '+y+'q1 1 2 0m3 0q1 1 2 0',null,ink,1);
  shape('M8 27Q16 20 27 23Q32 17 41 23V32H8Z','#fff2d2');
  if(crib){
    for(let x=6;x<=42;x+=6)shape('M'+x+' 24v13',null,oak,2.5);
    shape('M5 23H43V26H5ZM5 36H43V39H5Z','#d7985d');
    for(const x of [6,42]){shape('M'+x+' 13v26',null,oak,3);circle(x,12,2.6,brass,ink);}
  }else{
    shape('M9 22H45Q43 34 28 33Q13 34 9 22Z',teal);
    shape('M10 23H44',null,'#d8b580',2.2);circle(27,27,2,'#f4cf78');
  }
  g.restore();
}

export function nurseryAsset(type,b){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=24;
  const g=canvas.getContext('2d');g.scale(.5,.5);
  nursery(g,type,b.appearance.skin,b.appearance.hairColor);
  return {canvas,w:24,h:24,ax:12,ay:22};
}
