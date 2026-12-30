import {Img,sheet} from './tiles-img.js';

// The graves are separate standing sprites, so a person can pass in
// front of a stone without their face being painted into the church.
export function marker(height,kind){
  const p=new Img(21,23),top=17-height;
  p.ell(10,19,8,1.7,'#3c4935');
  p.rect(4,16,13,4,'#514c43').rect(5,16,11,2,'#ad9e82');
  p.rect(5,top,11,height,'#665b51').rect(6,top-1,9,height+1,'#95856d');
  p.rect(6,top,8,height,'#d7c7a7').rect(7,top-1,6,1,'#e8d9bc');
  p.vline(6,top,Math.max(2,height-2),'#f2e3c0');
  p.hline(7,top,6,'#fff1cd');
  p.vline(10,top+1,4,'#887660');p.hline(9,top+2,3,'#887660');
  if(kind){
    p.rect(7,12,7,4,'#5b4837').rect(8,12,5,3,'#a97834');
    p.hline(7,12,7,'#f9d18d');p.hline(8,14,4,'#462e2a');
  }else p.hline(8,15,5,'#968168');
  if(kind===2||kind===3){
    for(const [x,y] of [[3,14],[6,16],[9,13],[12,16],[15,15]]){
      p.line(10,21,x,y,'#335339');p.line(10,20,x+1,y,'#78943d');
      p.rect(x-1,y-1,3,3,'#535932');
      const colour=kind===3?'#cbad76':x%2?'#fff4d4':'#bbc0f6';
      p.hline(x-1,y,3,colour);p.vline(x,y-1,3,colour);p.set(x,y,'#f7b032');
    }
    p.rect(8,19,5,1,'#ec9e67');
  }
  return p;
}

export function drawParish(ctx,book){
  const s=ctx.pixel?.sprites,c=ctx.world.interiors.church?.center;
  if(!s||!c)return;
  const view=ctx.pixel.view,cam=view.cam;
  if(cam&&Math.abs(cam.x-c.x)>22+view.W/32&&Number.isFinite(view.W))return;
  for(let i=0;i<book.stones.length;i++){
    const {x,z,height}=book.stones[i],h=Math.round(height*12);
    const plot=book.plots[i];
    let frame=0;
    for(const m of plot){
      if(!m.buried)continue;
      if(m.flowers>ctx.time.day){frame=m.flowers===ctx.time.day+1?3:2;if(frame===2)break}
      else if(!frame)frame=1;
    }
    const a=s.asset('parish:'+h,()=>sheet([0,1,2,3].map(k=>marker(h,k)),10,18));
    s.draw(a,frame,x,0,z,{bias:-.08});
  }
}
