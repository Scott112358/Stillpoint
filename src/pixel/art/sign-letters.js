import { villageText } from '../../core/village-name.js';
import { makeCanvas } from './palette.js';
import { text, textW, hasGlyph, cint } from './buildings-kit.js';

// Tiny signs keep their destination ("PIER", "CENTRAL", etc.) even when
// the village needs shortening. Leave the original painters alone by default.
export function signLetters(label,width,height=5,big=false) {
  const custom=villageText(label);
  if(custom===label) return null;
  const s=custom.toUpperCase(), w=Math.max(1,Math.floor(width)), h=Math.max(1,Math.floor(height));
  const native=[...s].some(ch=>ch!==' '&&!hasGlyph(ch));
  let value=s;
  // Draw the entire run together for joining scripts and combining marks.
  if(native){
    const {g}=makeCanvas(w,h);
    g.font=(h>10?'500 ':'bold ')+Math.min(15,h)+'px sans-serif';
    g.textAlign='center'; g.textBaseline='middle'; g.fillStyle='#fff';
    const parts=label.toUpperCase().split('MERROWBY');
    if(g.measureText(value).width>w*1.55&&parts.length===2) {
      const room=w*1.55-g.measureText(parts[0]+'…'+parts[1]).width;
      let prefix='';
      const name=s.slice(parts[0].length,s.length-parts[1].length);
      const chunks=typeof Intl.Segmenter==='function'?new Intl.Segmenter().segment(name):name;
      for(const ch of chunks){
        const next=prefix+(ch.segment??ch);
        if(g.measureText(next).width>room&&prefix)break;
        prefix=next;
      }
      value=parts[0]+prefix+'…'+parts[1];
    }
    g.fillText(value,w/2,h*.55,w);
    const pixels=g.getImageData(0,0,w,h).data;
    return (P,x,y,c)=>{
      const left=Math.round(x-w/2);
      const fg=cint(c);
      for(let k=0;k<w*h;k++){
        const alpha=pixels[k*4+3];
        if(!alpha)continue;
        const u=left+k%w,v=y+Math.floor(k/w);
        const bg=P.get?.(u,v);
        if(!bg){if(alpha>=76)P.set(u,v,c);continue;}
        const mix=i=>Math.round(((fg>>>i&255)*alpha+(bg>>>i&255)*(255-alpha))/255);
        P.set(u,v,0xff000000|mix(16)<<16|mix(8)<<8|mix(0));
      }
    };
  }
  if(textW(value)>w){
    const [start,end]=label.toUpperCase().split('MERROWBY');
    let prefix='';
    for(const ch of s.slice(start.length,s.length-end.length)) {
      if(textW(start+prefix+ch+'..'+end)>w)break;
      prefix+=ch;
    }
    value=start+prefix+'..'+end;
    if(textW(value)>w)value=end.trim();
    while(textW(value)>w)value=value.slice(0,-1);
  }
  const scale=big&&h>=10&&textW(value,2)<=w?2:1;
  return (P,x,y,c,shadow)=>text(P,Math.round(x-textW(value,scale)/2),y+Math.floor((h-5*scale)/2),value,c,{scale,shadow});
}
