// The public footways keep their original route and junction identifiers.
// Endpoints follow their junctions even when the street grid moves.
const bends={
  // Pairs are chainage along the original 90 m plot and lateral offset.
  Rz_1_0:[[32,6.7],[72,2]],
  Rz_2_0:[[17,1.5],[55,-6.9]],
  Rz_1_1:[[21,-1.6],[61,6.9]],
  Rz_2_1:[[34,-7.4],[75,1.8]],
  Rx_0_2:[[17,2.6],[52,-6.7],[74,-4]],
  Rx_1_2:[[24,6.6],[61,-2.3],[79,-1]],
  Rx_2_2:[[16,-1.2],[40,1.9],[70,-7.1]],
  Rz_1_2:[[36,7.5],[71,-1.6]],
  Rz_2_2:[[18,-5],[57,4],[75,2.6]],
  Rz_3_2:[[21,1.6],[58,-7.4]],
};
export const walkIds=new Set(Object.keys(bends));
const ease=t=>t*t*(3-2*t);
export function walkOffset(r,s,a,b){
  const across=r.axis==='x'?'z':'x',u=a[across]-r.fixed,v=b[across]-r.fixed;
  const along=s*90/(r.end-r.start);
  let x=0,y=u;
  for(const [next,value] of bends[r.id]){
    if(along<=next)return y+(value-y)*ease((along-x)/(next-x));
    x=next;y=value;
  }
  return y+(v-y)*ease((along-x)/(90-x));
}
