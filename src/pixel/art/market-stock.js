// Small dioramas, drawn directly into each stall's 60 px frontage.
const dark='#362630',light='#fff1c4',brass='#ecb44f',red='#bf493c',blue='#4699ac',
  green='#5a9752',oak='#ac6237',glass='#b8d4cc',navy='#264663',pink='#df7e87';

function product(p,x,id,trade,i) {
  const r=(u,v,w,h,c)=>p.rect(x+u,43+v,w,h,c);
  const box=(u,v,w,h,c)=>{r(u,v,w,h,dark);r(u+1,v+1,w-2,h-2,c);};
  const colour=[red,blue,green][i];
  r(-7,0,14,2,'#714328');
  if(id==='fish'||trade==='fish'){
    box(-8,-7,16,8,blue);
    for(const v of [-6,-3]){r(-6,v,10,2,glass);r(-6,v,1,1,navy);r(4,v-1,2,4,light);}
  }else if(trade==='jewellery'||['locket','ring','medal','brooch','pocketwatch','thimble'].includes(id)){
    box(-8,-4,16,5,navy);
    if(id==='ring'){
      box(-5,-11,10,9,brass);r(-3,-9,6,5,navy);box(-3,-13,6,4,glass);
    }else if(id==='thimble'){
      box(-4,-11,8,9,glass);r(-4,-4,8,1,navy);
      for(const u of [-2,0,2])r(u,-9,1,4,blue);
    }else{
      box(-5,-15,10,13,navy);
      for(let j=0;j<=3;j++){r(-4+j,j-14,1,1,brass);r(3-j,j-14,1,1,brass);}
      box(-3,-10,6,6,brass);r(-1,-9,2,3,light);
    }
  }else if(trade==='preserves'){
    box(-5,-11,10,12,id==='berryjam'?'#962f48':id==='chutney'?'#9c4e2b':'#d88a36');
    r(-6,-12,12,3,light);for(let k=-5;k<5;k+=3)r(k,-12,1,3,red);
    r(-4,-8,1,6,pink);r(-2,-7,6,4,light);r(0,-6,2,2,green);
  }else if(['scarf','smock','cardigan','jacket','coat','jumper'].includes(id)||trade==='vintage'){
    r(-1,-15,2,3,brass);r(-6,-13,12,1,dark);
    if(id==='scarf'){
      box(-4,-13,6,14,red);box(1,-13,4,10,oak);
      for(let v=-11;v<-3;v+=3)r(-3,v,7,1,light);
    }else{
      box(-7,-12,14,7,colour);box(-5,-12,10,13,colour);
      r(-2,-12,4,2,light);r(-1,-10,1,10,dark);for(let v=-9;v<0;v+=3)r(0,v,1,1,brass);
    }
  }else if(id==='camera'||id==='service'||id==='radio'){
    box(-4,-11,6,4,navy);box(-7,-9,14,10,id==='service'?glass:navy);
    r(-6,-8,12,2,light);box(-3,-7,7,7,blue);r(-1,-5,2,2,dark);
    if(id==='service')r(3,-8,2,1,red);
  }else if(id==='toyboat'){
    r(-7,-4,14,3,navy);r(-5,-1,10,2,red);r(0,-15,1,12,oak);
    for(let j=0;j<8;j++)r(-1-j*.75,-14+j,1+j*.75,1,light);
    r(1,-15,4,2,red);
  }else if(id==='trainset'){
    box(-8,-7,16,5,green);box(1,-12,7,9,red);r(3,-10,3,3,light);
    r(-6,-9,2,4,dark);r(-7,-10,4,2,dark);for(const u of [-7,-2,3])box(u,-3,4,4,brass);
  }else if(id==='rocker'){
    box(-5,-13,10,9,oak);box(-3,-11,6,6,light);box(-6,-6,12,4,oak);
    r(-5,-2,2,3,dark);r(3,-2,2,3,dark);r(-7,0,14,1,oak);
  }else if(id==='blocks'){
    box(-7,-6,7,7,red);box(0,-6,7,7,blue);box(-3,-12,7,7,brass);
  }else if(trade==='repairs'){
    if(id==='drivers')for(const u of [-5,0,5]){r(u,-13,2,12,navy);box(u-1,-6,4,7,red);}
    else {box(-4,-12,8,6,oak);box(-8,-8,16,9,red);r(-7,-5,14,1,dark);r(-1,-6,2,3,brass);}
  }else if(trade==='photography'||trade==='art'||id==='album'||id==='sampler'){
    box(-7,-13,14,14,brass);box(-6,-12,12,12,blue);
    if(trade==='photography'||id==='album'){
      r(-3,-9,6,6,oak);r(-2,-8,4,4,light);r(-4,-4,8,3,colour);
    }else{
      r(-4,-10,3,3,light);r(-5,-5,10,4,navy);r(1,-9,1,6,light);
      for(let j=0;j<4;j++)r(1-j,-9+j,j+1,1,light);r(-4,-4,8,1,red);
    }
  }else if(trade==='gardening'||id==='flowers'){
    box(-4,-6,8,7,oak);r(-5,-7,10,2,brass);
    for(const [u,v] of [[-4,-11],[0,-15],[4,-12]]){
      r(u,v,1,-6-v,green);r(u-2,v,5,3,green);r(u-1,v-1,3,3,id==='flowers'?pink:'#91b75d');
      r(u,v,1,1,light);
    }
  }else if(trade==='books'||id==='recipebook'||id==='novel'){
    for(let k=0;k<3;k++){
      const v=-3-4*k,u=-7+k%2*2;
      box(u,v,13,5,[navy,red,green][(i+k)%3]);r(u+4,v+1,8,2,light);r(u+1,v+1,1,3,brass);
    }
  }else if(id==='teddy'){
    box(-6,-13,5,5,oak);box(1,-13,5,5,oak);box(-6,-10,12,8,oak);
    box(-4,-3,8,4,red);r(-3,-8,1,2,dark);r(2,-8,1,2,dark);r(-2,-6,4,2,light);
  }else if(id==='musicbox'||trade==='gifts'){
    box(-6,-10,12,11,colour);r(-1,-10,2,10,brass);r(-6,-7,12,2,brass);
    r(-4,-13,8,3,brass);r(-1,-13,2,3,light);
  }else if(id==='tea'||id==='teapot'){
    box(3,-7,5,6,oak);box(-5,-9,10,10,oak);r(-2,-11,4,2,dark);
    r(-7,-7,3,4,oak);r(-8,-8,3,2,dark);r(-3,-8,2,3,light);
  }else if(id==='cheese'){
    box(-7,-7,14,8,brass);box(-6,-12,9,6,light);
    for(const u of [-4,0,3])r(u,-5,2,2,oak);
  }else if(id==='bread'||trade==='food'){
    for(const u of [-7,-2,3]){
      box(u,id==='bread'?-12:-7,5,id==='bread'?13:8,brass);
      r(u+1,-6,2,1,light);r(u+2,-4,2,1,light);
      if(trade==='food')r(u+1,-11,1,3,glass);
    }
  }else{
    box(-8,-7,16,8,oak);
    for(let j=0;j<6;j++){
      const u=-6+j%3*4,v=-9+Math.floor(j/3)*4;
      box(u,v,5,5,id==='banana'?brass:id==='apple'||id==='strawberries'?red:id==='pear'?green:colour);
      r(u+1,v+1,1,1,light);r(u+2,v-1,1,1,green);
    }
  }
}

export function displayGoods(p,trade,products) {
  const count=Math.min(products.length,3);
  for(let i=0;i<count;i++){
    const x=30+(2*i-count+1)*(count===2?11:9);
    product(p,x,products[i],trade,i);
    p.rect(x-4,43,8,4,light);p.rect(x-3,44,3,1,dark);p.rect(x+1,44,2,2,red);
  }
}

export function dressing(p,trade) {
  const r=(...a)=>p.rect(...a);
  const box=(x,y,w,h,c)=>{r(x,y,w,h,dark);r(x+1,y+1,w-2,h-2,c);};
  // Keep the centre gap open where a standing trader's face appears.
  if(trade==='jewellery'){
    r(4,33,52,12,navy);r(4,34,52,1,brass);
    for(const x of [9,49]){
      r(x+1,19,1,5,dark);box(x-3,23,9,5,brass);
      r(x,25,3,3,light);r(x+1,29,1,2,light);
    }
    r(17,24,1,5,light);r(15,26,5,1,light);
  }else if(trade==='woodwork'||trade==='repairs'){
    box(4,19,16,13,trade==='woodwork'?oak:navy);
    for(const x of [7,12,16]){
      r(x,22,1,7,glass);r(x-1,23,3,3,x===12?red:brass);
    }
    r(5,21,5,2,dark);r(7,23,1,6,brass);r(15,27,3,2,light);
    if(trade==='woodwork')for(let j=0;j<3;j++)box(41+j,23+j*3,15,4,brass);
    else {box(43,22,12,11,glass);box(46,25,6,6,blue);r(51,23,2,1,red);}
  }else if(trade==='photography'||trade==='art'){
    for(const x of [4,38]){
      r(x,20,17,1,dark);
      for(const u of [x+1,x+9]){
        r(u,21,7,8,light);r(u+1,22,5,4,blue);r(u+2,23,2,2,brass);r(u+3,20,1,2,oak);
      }
    }
    if(trade==='photography')for(let x=4;x<55;x+=5)r(x,33,3,2,navy);
  }else if(trade==='vintage'){
    for(const x of [4,42]){
      r(x,21,14,1,navy);for(let i=0;i<4;i++)box(x+i*3,22,4,9,[pink,green,brass,blue][i]);
    }
  }else if(trade==='gardening'||trade==='preserves'){
    for(const x of [4,41])for(let i=0;i<7;i++){
      const v=19+i%3;
      r(x+i*2,v,3,4,green);r(x+i*2,v,2,1,'#a8c45b');
      if(i%2)r(x+i*2,v+3,2,3,trade==='gardening'?pink:red);
    }
  }else if(trade==='books'||trade==='gifts'){
    for(const x of [5,39])for(let i=0;i<5;i++){
      box(x+3*i,21+i%3,4,10-i%3,[green,blue,red,brass,pink][i]);r(x+i*3,27,3,1,light);
    }
  }else if(trade==='food'){
    box(4,22,16,10,navy);
    for(const x of [6,11,16])r(x,24,2,6,red);
    for(const x of [45,50,54]){r(x,20,1,9,dark);r(x-1,26,3,4,glass);}
  }
}
