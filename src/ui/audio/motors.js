// Recording, pitch ratio, low-pass ceiling (Hz). Keep the same vehicle's
// character when it moves from passing traffic to the driver's seat.
const models={
  hatch:['petrol',1.08,9800], estate:['petrol',.92,5800], police:['petrol',1.02,7600],
  van:['diesel',.96,6200], taxi:['diesel',1.08,4200], ambulance:['diesel',.86,5100],
  fire:['diesel',.75,3600], bus:['bus',1,5200], tractor:['tractor',1,6800],
  car:['car',1,7200],
};

export function motor(v,model=v.model||v.kind){
  const [clip,pitch,hz]=models[model]||models.car;
  let seed=0;
  for(const c of String(v.id))seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  // Spread adjacent fleet numbers apart, without touching the world RNG.
  const tune=(Math.imul(seed,2654435761)>>>0)/4294967296-.5;
  return {clip,pitch:pitch*(1+.08*tune),tone:hz*(1-.28*tune)};
}

// Driving publishes unsigned speed, even in reverse. Project velocity onto
// the same forward axis as player/driving.js, ignoring sideways slip.
export function reversing(v){
  return v.speed<0 || (v.vx||0)*Math.sin(v.yaw)+(v.vz||0)*Math.cos(v.yaw)<-.1;
}

const gears=[0,4.2,8.5,13,18.5,24];
export function revs(speed,reverse,throttle=0){
  const v=Math.abs(speed||0),power=Math.max(0,reverse?-throttle:throttle);
  if(reverse)return .76+.68*Math.min(1,v/5)+.14*power;
  let gear=1;
  while(gear<5&&v>gears[gear])gear++;
  const band=Math.min(1,(v-gears[gear-1])/(gears[gear]-gears[gear-1]));
  return (gear===1 ? .76 : 1.01)+band*(gear===1 ? .68 : .41)+.14*power;
}
