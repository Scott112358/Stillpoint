import { paintVehicle } from '../../src/pixel/art/vehicles.js';
const w = document.createElement('div'); w.style.cssText='display:flex;gap:4px;padding:4px'; document.body.appendChild(w);
for (const [k,o,d] of [['hatch',{},0],['hatch',{},4],['police',{},0],['bus',{},0]]) { const s = paintVehicle(k,o); const c=document.createElement('canvas'); c.width=s.fw;c.height=s.fh;c.style.width=s.fw*(k==='bus'?2:5)+'px'; const g=c.getContext('2d'); g.fillStyle='#5a5d66';g.fillRect(0,0,s.fw,s.fh); const f=s.frames[d]; g.drawImage(s.canvas,f.x,f.y,f.w,f.h,0,0,f.w,f.h); w.appendChild(c);} window.__done=true;
