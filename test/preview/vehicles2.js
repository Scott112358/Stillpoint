import { paintVehicle } from '../../src/pixel/art/vehicles.js';
const w = document.createElement('div'); w.style.cssText='padding:4px'; document.body.appendChild(w);
const t0=performance.now();
const list=[['train-head',{},1,1],['train-mid',{},1,1],['plane',{livery:{tail:'#c2593b',stripe:'#14181f'}},0,0.5],['plane',{},1,0.5],['ferry',{},2,0.6],['trawler',{},2,2],['motorboat',{},0,3],['motorboat',{color:0xc2593b},1,3],['sailboat',{},0,3],['sailboat',{color:'#2f6f7a',sail:'#e9c98f'},2,3],['dinghy',{},1,3],['lifeboat',{},3,3]];
let row; 
for (const [k,o,d,sc] of list) { const s=paintVehicle(k,o); const fi = k==='ferry'||k==='trawler'||k==='plane' ? d*(8/4)*1 : d*(s.dirs/4); if(!row||sc!==row._sc||k.startsWith('train')){row=document.createElement('div');row._sc=sc;row.style.cssText='display:flex;gap:6px;align-items:flex-end;margin:4px 0;flex-wrap:wrap';w.appendChild(row);} for (const dd of (k.startsWith('train')||k==='plane'||k==='ferry'?[fi]:[0,s.dirs/8,s.dirs/4,s.dirs*3/8,s.dirs/2])) { const c=document.createElement('canvas'); c.width=s.fw;c.height=s.fh;c.style.width=s.fw*sc+'px'; const g=c.getContext('2d'); g.fillStyle='#2c7180';g.fillRect(0,0,s.fw,s.fh); const f=s.frames[dd]; g.drawImage(s.canvas,f.x,f.y,f.w,f.h,0,0,f.w,f.h); row.appendChild(c);} }
const i=document.createElement('div'); i.textContent='ms '+(performance.now()-t0).toFixed(0); document.body.prepend(i);
window.__done=true;
