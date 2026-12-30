import { traceLane } from '../../core/lanes.js';
import {canvas,random} from './craft.js';
import {buildMarkings} from '../../world/ground.js';

// A repeatable running bond. At a distance only the warm and cool patches remain.
function stone(g,seed,colour,pitch){
 const a=canvas(64),r=random(seed);
 a.fillStyle=colour;a.fillRect(0,0,64,64);
 for(let y=0;y<64;y+=8){
   for(let x=y%16?-8:0;x<64;x+=16){
     a.fillStyle=r()<.5?'#361c1116':'#ffedcc22';a.fillRect(x,y,16,8);
     a.fillStyle='#59423754';a.fillRect(x,y,16,1);a.fillRect(x,y,1,8);
     a.fillStyle='#fffadf66';a.fillRect(x+1,y+1,15,1);
   }
 }
 const tile=g.createPattern(a.canvas,'repeat');
 tile.setTransform(new DOMMatrix().scale(pitch/8));
 return tile;
}

export function paving(g,L,line,rect,ellipse,ctx){
 const civic=L.buildRect(2,1),qx=civic.x1-16;
 rect(stone(g,123,'#d4c3a9',1),civic.x0,civic.z0,civic.x1-civic.x0,civic.z1-civic.z0);
 for(const [size,col] of [[11,'#944e39'],[10.45,'#eace9c'],[10.12,'#bd815e'],[9.6,'#ffe4bb'],[9,stone(g,55,'#d8bd97',1)]]){
   ellipse(col,qx,0,size,size);
 }
 for(const path of L.greenPaths)line('#d6b384',2.6,path);
 for(const path of L.MEWS)line('#c6a073',2,path);
 for(const t of L.FRONTAGES)if(!t.site||ctx?.town?.council?.stage?.(t.site)){
   line(t.lane?.walk?'#cfa97f':'#c4b69e',t.shared?1.6:2.4,[t.start,...(t.via||[]),t.end]);
 }
 const path=r=>traceLane(L,r,2);
 for(const r of L.FOOTPATHS){
   const pts=path(r);
   line('#705b438c',4,pts);line('#ac895f',3.3,pts);
 }
 const rw=L.ROAD_W,pw=rw+2*L.SIDEWALK_W;
 const roads=L.ROADS.map(path),pave=stone(g,334,'#c6cbd1',1.25);
 // Layered carriageway, pavement, gutter and kerbstone. Draw all the arms
 // together before insetting the next layer, including their junctions.
 // Overlap the two half-arcs at each tangent to keep the turf from showing
 // through the antialiased ends of independently stroked road sections.
 g.save();g.lineCap='round';
 for(const [col,w] of [['#44312b66',pw+.8],[pave,pw],['#7e7468',rw+2],['#f6ddb7',rw+1.5],
    ['#413937',rw],['#706863',rw-.75],['#515668',rw-1.9],['#555d70',rw-3.2]]){
   for(const pts of roads)line(col,w,pts);
   for(const {x,z,degree} of L.INTERSECTIONS)if(degree>2)rect(col,x-w/2,z-w/2,w,w);
 }
 g.restore();
 // Use the exact crossings, traffic priorities and yellow bus bays painted
 // in the street view, without needing another scene or an overlay texture.
 let paint;
 const dm={
   setColor(c){paint=c.b<c.r*.5?'#ffda64':'#fff6e7'},
   rectXZ(x,z,X,Z){rect(paint,x,z,X-x,Z-z)},
   quadFacing(a,b,c,d){g.beginPath();for(const [x,,z] of [a,b,c,d])g.lineTo(x,z);g.fillStyle=paint;g.fill()}
 };
 buildMarkings({L,dm,beacons:[]});
}
