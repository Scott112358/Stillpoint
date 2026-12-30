// All distances in metres from the centre of a 16 by 12 plot. The floor plan
// is shared by the renderer, the collision checks and the working residents.
export const buildings = {
  house:['Cottage','terrace',6], sawmill:['Saw mill','industrial',7],
  factory:['Factory','industrial',8], school:['School','school',7],
  university:['University','office',9], power:['Power station','industrial',8],
  data:['Data centre','office',7], wind:['Wind works','industrial',6],
  skatepark:['Skate hall','industrial',6], workshop:['Workshop','shop',6],
  gallery:['Gallery','shop',6], boathouse:['Boat house','industrial',7],
};
export const fields = {
  orchard:'Orchard', vegetables:'Market garden', dairy:'Dairy', hens:'Hen run', sheep:'Sheep', wheat:'Wheat',
};

export function houseUnit(p) {
  return {id:p.id,name:p.name,x0:0,x1:16,z0:0,z1:12,doorX:8,facing:'s',beds:4};
}

export function workplace(k) {
  const pieces=[], spots=[];
  const add=(kind,x,z,w,d,opts={})=>pieces.push({kind,x,z,w,d,opts});
  const chair=(x,z)=>add('chair',x,z,.5,.5,{rot:Math.PI,col:'#4c7163'});
  const desk=(x,z,pc=false)=>{
    add('desk',x,z,2,.88,{deco:pc?'computer':'papers',col:'#976944'});
    chair(x,z+.85);
  };
  const shelf=(x,z,kind='shelf')=>add(kind,x,z,2.9,.64);
  const station=(x,z)=>spots.push({x,z});
  if(k==='school'||k==='university'){
    desk(-2,-4.6,true);
    for(const s of [-1,1]){
      shelf(s*5.3,-5.25,'books');
      for(const x of [2,5.2])for(const z of [-1.7,1.1,3.9])desk(s*x,z,k==='university');
    }
    station(0,-3.5);
  }else if(k==='gallery'){
    for(const s of [-1,1]){
      for(const z of [-4.3,.2])add('easel',s*4,z,2.7,.85,{side:s});
      for(const z of [-2,2.5])add('bench',s*4,z,3,.65);
      add('plant',s*6.9,4.8,.85,.85);
    }
    add('counter',-4.5,4.6,3,.9,{deco:'papers'});
    station(-4.5,3.6);
  }else if(k==='skatepark'){
    for(const s of [-1,1]){
      add('ramp',s*5,-1.8,4.8,5.5,{side:s});
      add('bench',s*5,4.9,3,.65);
    }
    add('rail',0,-2,1,4);
    add('rack',-7,3,.7,2.5);
    station(2,2.9);
  }else{
    const machine={sawmill:'saw',factory:'press',power:'generator',data:'server',wind:'rotor',
      workshop:'tools',boathouse:'dinghy'}[k];
    for(const s of [-1,1]){
      for(const z of [-3.5,.45])add(machine,s*4.1,z,4,1.75);
      station(s*4.1,1.95);
      if(k==='data')add('server',s*4.1,-1.5,4,1.75);
      else shelf(s*5,-5.4,'rack');
    }
    desk(3.1,4.4,true);
    add('cabinet',-3.9,5,3.5,.8,{deco:k==='workshop'?'sink':'papers'});
    if(k!=='data')add('crates',-6.65,4.6,1.5,1.4);
  }
  for(const z of [3,1,-1,-3])station(k==='skatepark'?1.6:0,z);
  return {pieces,spots};
}
