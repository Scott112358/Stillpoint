// Listen from the jar towards the back of the room or out through the sash.
// Rotate the room into the same right/back coordinates as the street mixer.
export function cottageSounds(pose,day,rain,weight=1){
  const {yaw=0,x=0,z=0}=pose;
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const position=(X,Z)=>[(X-x)*c-(Z-z)*s,(X-x)*s+(Z-z)*c];
  const window=position(0,-1.79);
  const fire=position(0,6.98);
  return (listener,emit)=>{
    const room=listener.room;
    emit('cottage:grate','fire',...fire,{room,radius:22,level:(.45-.21*c)*weight,tone:7600-3800*c});
    emit('cottage:leaves','leaves',...window,{room,radius:8,level:.12*weight,tone:3000});
    if(rain>.04)emit('cottage:rain','window',...window,{room,radius:8,level:.27*rain*weight});
    else if(day>.12)emit('cottage:tree','birds',...position(-1.7,-2.8),{room,radius:10,level:.21*day*weight,tone:4800});
    else emit('cottage:grass','crickets',...window,{room,radius:9,level:.13*weight,tone:4300});
  };
}
