// A tiny raster brush for the valley. Each leaf keeps its own centre,
// rotation, colour and radii. Blend coverage only at the soft outline,
// then transfer the entire canopy in a single canvas operation.
export function leaves(g,top,bottom){
  const w=g.canvas.width,h=bottom-top,image=g.getImageData(0,top,w,h),data=image.data;
  const pixels=new Uint32Array(data.buffer);
  const colours=new Map();
  function paint(css){
    let c=colours.get(css);
    if(!c){
      const value=parseInt(css.slice(1,7),16);
      c=[value>>16,(value>>8)&255,value&255,css.length===9?parseInt(css.slice(7),16)/255:1];
      c[4]=new Uint32Array(new Uint8Array([c[0],c[1],c[2],255]).buffer)[0];
      colours.set(css,c);
    }
    return c;
  }
  function blend(i,c,a){
    if(a>=1){pixels[i>>2]=c[4];return}
    const under=data[i+3]*(1-a)/255,opacity=a+under;
    for(let k=0;k<3;k++)data[i+k]=(c[k]*a+data[i+k]*under)/opacity;
    data[i+3]=255*opacity;
  }
  function rect(x,y,width,height,css){
    const c=paint(css),u=Math.round(x),v=Math.round(y)-top;
    const right=Math.min(w,u+Math.ceil(width)),end=Math.min(h,v+Math.ceil(height));
    for(let j=Math.max(0,v);j<end;j++)for(let i=Math.max(0,u);i<right;i++)blend((j*w+i)*4,c,c[3]);
  }
  function oval(x,y,rx,ry,css,angle=0){
    const c=paint(css),a=Math.cos(angle),b=Math.sin(angle);
    const ex=angle?Math.sqrt((rx*a)**2+(ry*b)**2):rx,ey=angle?Math.sqrt((rx*b)**2+(ry*a)**2):ry;
    const l=Math.max(0,Math.floor(x-ex)),r=Math.min(w,Math.ceil(x+ex));
    const e=Math.min(h,Math.ceil(y+ey)-top);
    const sx=a/rx,sy=b/rx,tx=-b/ry,ty=a/ry,k=Math.min(rx,ry);
    const solid=Math.max(0,1-.5/k)**2,clear=(1+.5/k)**2;
    for(let j=Math.max(0,Math.floor(y-ey)-top);j<e;j++){
      const v=j+top-y+.5;
      for(let i=l;i<r;i++){
        const u=i-x+.5,d=(u*sx+v*sy)**2+(u*tx+v*ty)**2;
        if(d<solid)pixels[j*w+i]=c[4];
        else if(d<clear)blend((j*w+i)*4,c,.5+(1-Math.sqrt(d))*k);
      }
    }
  }
  return {oval,rect,finish:()=>g.putImageData(image,0,top)};
}
