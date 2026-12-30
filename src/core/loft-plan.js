// The converted bays are 12 m by 10 m, with the stair landing at the near end.
// Keep the middle metre free. Each seat has an approach back to this passage.
export function furnishLoft(host,{place,spot,rug,wall,floor,mirror}) {
  const pi=Math.PI;
  floor('carpet',0,0,5.35,3.9);
  wall(0,3.9,5.35,3.9);
  wall(5.35,0,5.35,1.35);
  wall(5.35,2.55,5.35,3.9);
  rug('bedside',3.1,1.95,3.6,.78);
  for(const [i,z] of [.94,2.96].entries()){
    place('bed',1.42,z,2.18,1.15,i);
    spot('bed',1.42,z,-pi/2,'lie',[[2.99,z],[2.99,1.95]]);
    spot('bedside',2.99,z,-pi/2,'idle',[[2.99,1.95]]);
  }
  place('lamp',.61,1.95,.35,.35);
  place('wardrobe',4.26,.61,1.57,.62);
  place('cabinet',4.05,3.43,1.1,.5);
  place('plant',4.91,3.45,.45,.45);

  floor('tile',6.65,0,10.21,3.9);
  wall(6.65,0,6.65,1.42);
  wall(6.65,2.59,6.65,3.9);
  wall(6.65,3.9,12,3.9);
  wall(10.21,0,10.21,1.44);
  wall(10.21,2.56,10.21,3.9);
  place('shower',7.5,.89,1.1,1.18);
  spot('wash',7.5,.89,pi,'idle',[[7.5,2]]);
  place('toilet',9.48,.78,.58,.74);
  spot('toilet',9.48,.78,0,'sit',[[9.48,2]]);
  place('basin',7.48,3.44,.84,.47);
  rug('bath',7.48,2.78,1.05,.6);
  spot('basin',7.48,2.78,0,'idle',[[7.48,2]]);
  place('laundry',9.42,3.21,.88,.84);
  place('pantry',11.08,.67,1.31,.64);
  place('basket',11.08,3.22,.86,.63);

  floor('kitchen',6.65,4,12,6.44);
  place('cooker',7.2,4.57,.88,.79);
  spot('cook',7.2,5.53,pi);
  place('worktop',8.86,4.57,2.36,.79);
  spot('sink',mirror?9.48:8.24,5.53,pi);
  place('fridge',11.24,4.61,.91,.86);
  place('plant',11.5,6.1,.45,.45);
  rug('dining',9.1,8.04,3.73,2.44);
  place('table',9.1,8.04,1.23,1.72);
  for(const sign of [-1,1]){
    const x=9.1+sign;
    for(const z of [7.6,8.48]){
      place('chair',x,z,.52,.52,sign);
      spot('table',x,z,-sign*pi/2,'sit',sign<0?[]:[[10.7,z],[10.7,6.5]]);
    }
  }
  place('sideboard',11.38,8.83,.74,1.26);
  place('lamp',7.03,9.46,.35,.35);

  rug('living',2.85,5.86,4.68,3.04);
  place('sofa',.84,5.9,1.02,2.54);
  for(const z of [5.35,6.45])spot('chair',.94,z,pi/2,'sit',[[1.93,z],[1.93,6.95]]);
  place('lamp',.61,4.39,.35,.35);
  place('coffee',2.91,5.72,1.05,1.14);
  place('tv',4.52,5.58,1.46,.52);
  place('plant',5.09,4.46,.45,.45);
  rug('study',3.82,8.6,2.69,1.95);
  place('desk',3.89,8.01,1.66,.68);
  place('chair',3.89,8.91,.56,.56);
  spot('desk',3.89,8.91,pi,'sit');
  place('lamp',4.99,8.01,.35,.35);
  place(host==='market'?'piano':host==='library'?'books':'fire',1.32,8.13,1.85,.63);
  place(host==='library'?'reading':'plant',.85,9.17,.9,.8);
  place('stack',1.96,9.35,.69,.45);
}
