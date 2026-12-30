// A curled, shed leaf from the canopy above the village. Drawn once at 16 px/m.
function paint() {
  const canvas=document.createElement('canvas'), w=64, h=58;
  canvas.width=w; canvas.height=h;
  const g=canvas.getContext('2d');
  const dot=(x,y,c,r=1)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),r,r);};
  for (let y=-20;y<=20;y++) for (let x=-26;x<=26;x++) {
    if (x*x/685+y*y/391<1) dot(33+x,33+y,'#272c205e');
  }
  for (let i=0;i<53;i++) {
    const x=4+i, y=45-i*0.6-5*Math.sin(i/17), spread=i<8?0:Math.pow(Math.sin((i-8)/44*Math.PI),0.79)*16;
    for (let j=-Math.floor(spread);j<=Math.floor(spread);j++) {
      const X=x+j*0.48,Y=y+j;
      const rim=Math.abs(j)>spread-1.2, vein=Math.abs(j)<1 || (i+Math.abs(j)*0.56)%8 < 1.1;
      const colour=rim?'#583f22':vein?'#ffda77':j<0?((j+i)%7?'#dea338':'#f3bc48'):j>spread*0.6?'#93462b':'#bf6a28';
      dot(X,Y,colour,2);
    }
    dot(x,y,'#ffda77');
  }
  return {canvas,w,h,ax:32,ay:30};
}
export function showLeaf(glass,sprites) {
  if (glass?.leaf && !glass.sprite) {
    const asset = sprites.asset('terrarium:leaf',paint);
    glass.sprite = sprites.add(asset,{x:glass.leaf.x,z:glass.leaf.z,y:0.16,bias:0.02});
  }
}
