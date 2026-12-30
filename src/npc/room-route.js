// Planning uses the player's geometry, with two local exceptions. The
// house has floor-specific solids. Only an assigned operator has the key
// to the sliding gate in the signal box. No world colliders are changed.
export function roomGeometry(world,id,operator){
  const house=id==='home'&&world.W?.house;
  const gate=id==='signals'&&operator&&world.interiors?.signals?.staffGate;
  if(!house&&!gate)return world;
  const extra=house&&house.cols.filter(c=>c.y0<house.K+1&&c.y1>house.K+.3);
  return {nearColliders(x,z,r,out){
    const found=world.nearColliders(x,z,r,out);
    if(extra)return found.concat(extra);
    const i=found.indexOf(gate.barrier);
    if(i<0)return found;
    const cols=found.slice();
    cols.splice(i,1,{...gate.barrier,maxX:gate.x-.72},{...gate.barrier,minX:gate.x+.72});
    return cols;
  }};
}

export function railOperator(n,block=n.goalBlock){
  return n.jobKey==='station'&&n.spot?.place==='signals'&&n.spot.tag==='rail'&&
    block?.kind==='work'&&block.section==='signals';
}
