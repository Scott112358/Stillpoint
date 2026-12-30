// Small working interiors. Units are metres, origin at the centre.
export function outbuilding(I) {
  const {hw:x,hd:z,spec}=I, k=spec.use;
  const green='#437064', blue='#40617e', rose='#954b4c', brass='#d2ac68';
  const tint=[green,blue,rose][spec.seed%3] || green;
  const at=(kind,a,b,w,d,opt={})=>I.at(kind,a,b,w,d,{col:tint,...opt});
  const shelf=(a,b,w)=>at('shelf',a,b,w,0.5,{seed:spec.seed});
  const window=(a=0,w=1.2)=>I.wall('window',a,w);
  const seat=(a,b)=>I.seat(a,b,Math.PI,{col:tint});
  const desk=(a,b)=>{at('desk',a,b,1.6,0.75,{deco:'papers'});seat(a,b+0.85);};
  I.style.dado=tint;
  I.floor('wood','#b5875f');
  switch(k) {
    case 'utility':
      I.floor('check','#b0c9bd'); window();
      at('cabinet',0,-z+0.62,2.3,0.8,{deco:'sink',top:'#ece0c2'});
      at('rack',-0.8,0.4,0.55,1.4);at('crates',0.8,1.14,0.66,0.76);break;
    case 'larder':
      I.floor('flags','#ad9e83');window(0,0.9);
      shelf(0,-z+0.58,2.3);at('fridge',-0.79,0.25,0.77,0.78);
      at('sacks',0.8,0.98,0.7,1);break;
    case 'store':
      I.wall('clock',0,0.7);at('cabinet',0,-z+0.67,2.2,0.72,{deco:'papers'});
      at('bike',-0.64,0.38,0.8,1.44);at('crates',0.7,0.52,0.8,0.85);break;
    case 'cooperative':
      I.wall('board',0,Math.min(4,2*x-0.6),{title:'SHARE',bg:tint});
      I.floor('flags','#d6c6aa');
      for(let a=-x+1.22;a<x-0.7;a+=2.14)shelf(a,-z+0.67,1.94);
      at('counter',0,-1,Math.min(x*1.35,6),0.8,{deco:['scales','papers']});
      for(const s of [-1,1]){
        at('shelf',s*(x-0.52),1,0.54,3.45);
        at('crates',s*(x-0.85),3.65,1.1,0.8);
        if(x>6){window(s*5,2.6);at('table',s*5,1,3,1.2,{deco:'tea'});seat(s*5,2.1);at('fridge',s*5,-2.2,1,1);}
      }
      I.rug(-0.86,2.8,0.86,4.55,tint,brass);break;
    case 'clock':
      I.floor('flags','#baa981');I.wall('clock',0,1.4);
      for(const s of [-1,1])at('cabinet',s*1.24,-0.9,0.78,1.2,{col:'#8a623b',deco:'papers'});
      at('lamp',0,0,0.56,0.55);at('bench',0,1,2,0.42);break;
    case 'beachhut':
      window();at('bench',0,-1.1,2.87,0.62);at('rack',-1.1,0.42,0.6,1.2);
      at('table',0.96,0.6,0.98,0.8,{deco:'tea'});break;
    case 'shelter':
      I.floor('flags','#d8c5a8');for(const s of [-1,1]){
        window(s*1.86,3);at('bench',s*1.86,-1.67,3.31,0.64);
        at('plant',s*3.46,1.5,0.6,0.6);
      }at('noticeboard',0,-0.12,2,0.5);break;
    case 'harbourmaster':
      window(1.4,2.1);desk(-1.6,-1.26);at('shelf',1.55,-1.78,2.18,0.6);
      at('noticeboard',1.5,0.18,2,0.56);at('crates',-1.8,1.22,1.32,0.93);break;
    case 'lighthouse':
      I.floor('flags','#c6b39a');window(0,2.38);at('lamp',0,-0.52,0.7,0.74);
      for(let i=0;i<5;i++)at('bench',Math.cos(i*0.9)*0.95,Math.sin(i*0.9)*0.98,0.58,0.39,{col:'#826447'});
      break;
    case 'fortune':
      I.floor('carpet','#803e60');I.wall('clock',0,0.76);at('table',0,0,1.38,0.79,{deco:'lamp'});
      I.seat(0,-0.85,0);seat(0,0.85);break;
    case 'pier_kiosk':case 'ices':
      I.floor('check','#f2dcbe');window();at(k==='ices'?'freezer':'fryer',0,-0.98,2*x-0.56,0.76);
      at('counter',0,0.8,2*x-0.45,0.62,{deco:'sweets',col:rose});break;
    case 'pavilion':
      I.floor('darkwood','#986742');I.style.dado=rose;
      I.rug(-9.5,-5.6,9.5,6.2,rose,brass);
      I.wall('board',0,5,{title:'PAVILION',bg:rose});
      at('piano',0,-6.3,2.2,1.2);
      for(const s of [-1,1]){
        window(s*6,4.6);at('plant',s*10.5,-6.2,0.85,0.85);
        at('counter',s*6,-5.6,6,1,{deco:['kettle','sink']});
        for(let i=-1;i<=1;i++)for(const x of [3.2,7.8]){
          const b=1.35+i*3.48;
          at('table',s*x,b,2.45,1.12,{deco:'tea'});seat(s*x,b+1.05);I.seat(s*x,b-1.05,0);
        }
        at('bench',s*6,6.87,5.2,0.52);
      }break;
  }
  return {doorW:Math.min(x,1.65)};
}
