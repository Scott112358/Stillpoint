// A single nine-pixel printing block for the counter, arcade and keepsakes.
const blocks={
  Clover:['0110110','1110111','0111110','0011100','0111110','1110111','0110110'],
  Sunrise:['0001000','0100010','0001000','1011101','0111110','1111111','0011100'],
  Swallow:['1000001','1100011','0110110','0111111','0011100','0110000','1010000'],
  Sail:['0001000','0011000','0111010','1111011','0001000','1111111','0111110'],
  Apple:['0001010','0001100','0110110','1111111','1111111','0111110','0010100']
};
export function seal(p,x,y,brand){
  if(!brand||!Object.hasOwn(blocks,brand.motif))return;
  p.rect(x,y,9,9,brand.paper);
  blocks[brand.motif].forEach((row,j)=>{
    for(let i=0;i<7;i++)if(row[i]==='1')p.rect(x+i+1,y+j+1,1,1,brand.ink);
  });
}
export function labelGraphic(parent,brand){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=9;
  canvas.style.cssText='width:36px;height:36px;image-rendering:pixelated;vertical-align:middle;margin-right:8px';
  const ctx=canvas.getContext('2d');
  if(ctx)seal({rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}},0,0,brand);
  canvas.setAttribute('aria-label',brand.motif+' label');
  parent.append(canvas);
}
