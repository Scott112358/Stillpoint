// Small fixed landmarks that survive the change from sprite to model.
// Reuse the land batch and the same civic, railway and coastal footprints.
export function landmarks(s,L,world,shadow){
 const {box,tower,ball}=s,cream='#fff1ca',iron='#283c3b',gold='#eab240',sea='#27695f';
 const b=L.buildRect(2,1),x=b.x1-16,z=b.z0+9;
 tower('#96725a',x,0,0,5,5,.7,16);tower('#efd0a2',x,.7,0,5.1,5.1,.62,16);
 tower('#50c4c6',x,1.32,0,4.3,4.3,.1,16);tower('#bc9069',x,1.4,0,1.4,.76,2.25);
 tower(cream,x,3.65,0,1.55,2.55,.7);tower('#a4e1cf',x,4.35,0,2.1,2.1,.1);
 ball(cream,x,4.72,0,.73);
 box('#796653',x,0,z,5,1,5);box('#e4c297',x,1,z,4,2.3,4);tower('#dfba89',x,3.3,z,1.9,1.18,4.2,4);
 tower(iron,x,7.5,z,1.45,.25,1,4);
 shadow(x,z,4,4,8);
 // Octagonal park bandstand, open to the paths.
 const bx=-24,bz=-18;
 shadow(bx,bz,9,9,8);tower('#944f41',bx,0,bz,5.6,5.6,1.1);
 tower(cream,bx,1.1,bz,5.9,5.9,.35);
 for(let i=0;i<8;i++)box(iron,bx+4.94*Math.cos(i*Math.PI/4),1.4,bz+4.94*Math.sin(i*Math.PI/4),.41,5,.41);
 tower(cream,bx,6,bz,6.23,6.23,.6);tower(sea,bx,6.6,bz,6.4,1.14,3);
 tower('#48957b',bx,9.6,bz,1.9,.2,1.7);ball(gold,bx,11.45,bz,.47);
 for(const p of world?.benches||[]){
   if(Math.abs(p.x)>190||Math.abs(p.z)>170||!Number.isFinite(p.x+p.z))continue;
   s.axis(p.x,0,p.z,p.rotY||0);
   box('#9e4d31',0,.58,0,3.2,.4,.94);box('#633a2e',0,0,-.46,3.2,1.7,.27);
   if(p.shelter){
     const {x,z,rot}=p.shelter;
     s.axis(x,0,z,rot);
     for(const a of [-1,1])box(iron,a*2,0,-.52,.18,3.7,.18);
     box('#314751',0,3.55,0,4.6,.24,2.2);box('#738082',0,3.79,0,4.6,.15,2.2);
     box(iron,1.66,.38,-.2,.92,2.85,.2);box('#bce4df',1.66,.66,-.06,.71,2.4,.07);
   }
 }
 s.axis();
 // The same collider sizes identify the red street furniture in pixel/statics.js.
 for(const c of world?.W?.colliders||[]){
   if(c.country)continue;
   const w=c.maxX-c.minX,x=c.minX+w*.5,z=(c.minZ+c.maxZ)*.5;
   if(x*x+z*z>285*285)continue;
   if(Math.abs(w-1.1)<.02&&Math.abs(c.h-2.8)<.05){
     shadow(x,z,1.36,1.36,3.85);
     s.axis(x,0,z);
     box('#aa171f',0,0,0,1.37,3.74,1.37);box('#d53022',0,3.74,0,1.46,.23,1.46);
     for(const sign of [-1,1]){
       box('#fff1c9',0,3.16,.69*sign,1.12,.32,.07);
       for(let i=0;i<4;i++)box('#83a4a9',0,.55+i*.61,.69*sign,1,.44,.06);
       box('#b52223',0,.39,.74*sign,.12,2.6,.1);
     }
     s.axis();
   }else if(Math.abs(w-.64)<.02&&Math.abs(c.h-1.7)<.05){
     shadow(x,z,.95,.95,2.21);
     tower(iron,x,0,z,.52,.52,.52);tower('#bd1524',x,.52,z,.48,.48,1.62);
     tower('#ee432d',x,2.14,z,.64,.5,.29);box(iron,x,1.74,z+.46,.5,.17,.09);
   }
 }
 const station=L.PLACES.find(p=>p.id==='station');
 for(const p of world?.rail?.platforms||[]){
   const nx=(p.x0+p.x1)/2,nz=(p.z0+p.z1)/2,w=p.x1-p.x0,d=p.z1-p.z0;
   box('#b39c84',nx,0,nz,w,.96,d);
   box('#ffcd41',nx,.96,p.z0>L.RAIL_Z?p.z0+.59:p.z1-.59,w,.09,.63);
   const first=station.x-23;
   for(let i=0;i<6;i++)box(iron,first+i*9,.9,nz,.46,5.4,.46);
   box(sea,station.x,6.3,nz,54,.65,6);box(cream,station.x,6.02,nz,54,.3,6.2);
   for(let i=0;i<12;i++)box('#7aa79c',first+i*4,6.95,nz,.34,.13,6);
   shadow(station.x,nz,54,6,6);
 }
 const {basins}=world?.marina||{};
 if(basins?.length>=2){
   const cx=(basins[0].x1+basins[1].x0)/2,cz=basins[0].z1-1;
   tower('#b9483d',cx,0,cz,2.15,1.67,6);tower(cream,cx,6,cz,1.67,1.32,5);
   tower(iron,cx,11,cz,2.3,2.3,.8);tower(gold,cx,11.8,cz,1.52,1.52,2);
   tower('#b9483d',cx,13.8,cz,2.2,.23,1.7);
   shadow(cx,cz,3.8,3.8,14);
 }
 for(const p of world?.lamps||[]){
   if(p.z>=169||Math.hypot(p.x,p.z)>=280)continue;
   const x=p.baseX??p.x,z=p.baseZ??p.z,h=p.h||5;
   shadow(x,z,.46,.46,h);
   box(iron,x,0,z,.28,h-.48,.28);box(iron,x,0,z,.8,.9,.8);
   if(p.baseX!=null)box(iron,(x+p.x)/2,h-.53,(z+p.z)/2,Math.abs(x-p.x)+.28,.28,Math.abs(z-p.z)+.28);
   box('#ffe8a7',p.x,h-.5,p.z,.77,.86,.77);
   tower(iron,p.x,h+.35,p.z,.72,.12,.53,4);
 }
}
