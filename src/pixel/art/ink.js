const channels = new Map();
export function mix(a,b,t) {
  const rgb=c=>{
    if(!channels.has(c)) {
      const n=parseInt(c.slice(1),16);
      if(channels.size>512)channels.clear();
      channels.set(c,[n>>16,n>>8&255,n&255]);
    }
    return channels.get(c);
  };
  const v=rgb(b);
  return '#'+rgb(a).map((x,i)=>Math.round(x+(v[i]-x)*t).toString(16).padStart(2,'0')).join('');
}
export const shade=(c,k=.35)=>mix(c,'#1c1324',k);
export const glow=(c,k=.25)=>mix(c,'#fff1ca',k);
export const ink='#291e2a';
export function brushes(g) {
  g.lineCap=g.lineJoin='round';
  function paint(p,fill,edge,width) {
    if(fill){g.fillStyle=fill;g.fill(p);}
    if(edge && width){g.strokeStyle=edge;g.lineWidth=width;g.stroke(p);}
  }
  const path=(d,fill,edge=ink,width=1.35)=>paint(new Path2D(d),fill,edge,width);
  const line=(d,edge,width=1)=>path(d,null,edge,width);
  const oval=(x,y,w,h,c,s=null,b=1)=>{
    const p=new Path2D();p.ellipse(x,y,w,h,0,0,Math.PI*2);paint(p,c,s,b);
  };
  const grad=(x,y,u,v,...stops)=>{
    const p=g.createLinearGradient(x,y,u,v);
    stops.forEach((s,i)=>p.addColorStop(i/(stops.length-1),s));
    return p;
  };
  const cloth=(c,x,y,w,h)=>grad(x,y,x+w,y+h,glow(c,.28),c,shade(c,.14),shade(c,.42));
  const both=fn=>{for(const sign of [-1,1]){g.save();g.scale(sign,1);fn(sign);g.restore();}};
  const clip=(d,fn)=>{g.save();g.clip(new Path2D(d));fn();g.restore();};
  return {g,path,line,oval,grad,cloth,both,clip};
}
