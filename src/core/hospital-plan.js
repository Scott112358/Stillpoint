// St Agnes. Interaction points are on the visitor's side of each counter.
// The same points anchor furniture, staff, signs and navigation.
export const hospitalStations={
  reception:{x:131.6,z:-60.6},triage:{x:140.8,z:-63.7},ward:{x:132,z:-72},
  exit:{x:135,z:-55},emergency:{x:131.6,z:-60.6}
};
export const clinicalDesks=['reception','triage','ward'];
export const hospitalWings=[
  {id:'ward',name:'West ward',x:118,z:-103,w:16,d:26,h:16},
  {id:'physio',name:'Physiotherapy',x:152,z:-103,w:16,d:26,h:12}
];
export const hospitalArea=id=>id==='hospital'||id==='ward'||id==='physio';
export const hospitalAisles=hospitalWings.map(p=>p.x-135);
export const hospitalWorker=key=>({x:hospitalStations[key].x,z:hospitalStations[key].z-2.4});
