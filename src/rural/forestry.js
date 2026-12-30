import { parcels } from '../core/woodland.js';

export const woodland = new Map(parcels.map(p => [p.id,p]));
const types = { forestry:'forestry', orchard:'orchard', wheat:'wheat', vegetables:'vegetables',
  hens:'coop', dairy:'dairy', sheep:'sheep', gallery:'gallery', factory:'factory',
  sawmill:'sawmill', workshop:'cabinetry', boathouse:'boathouse' };

export function landType(R,id) {
  const parcel = woodland.get(id);
  if (!parcel || parcel.protected) return null;
  const lot = R.ctx.town?.land?.get(id);
  return lot?.stage==='open' && Object.hasOwn(types,lot.use) ? types[lot.use] : null;
}

// The gate remains the stop on the public walk. Inside the 16 × 12 plot
// the work area extends to the field boundary or the back of the workshop.
export function onPlot(R,id,pos) {
  const p=woodland.get(id);
  return !!(p && pos && Math.abs(pos.x-p.x)<8 && Math.abs(pos.z-p.z)<6 && landType(R,id));
}

function target(R,id,job) {
  if (landType(R,id)!=='forestry') return null;
  const {trees}=woodland.get(id), {cuts}=R.ctx.town.land.get(id);
  const stump=trees.find(t=>cuts[t.index] && cuts[t.index].planted==null);
  // One stump stops all further cuts until a replacement is in the ground.
  if (job==='replant') return stump;
  if (job==='fell' && !stump) return trees.find(t=>!cuts[t.index]);
}

export function treeReason(R,id,job) {
  if (job==='fell' && R.ctx.town?.land?.get(id)?.resting) return 'Resting this grove until the trees mature';
  if (job==='fell' && !target(R,id,job)) return target(R,id,'replant') ?
    'Replant the last clearing first' : 'Allow the saplings to mature';
  if (job==='replant' && !target(R,id,job)) return 'No bare stumps';
}

export function tendTree(R,id,job,worker) {
  const tree=target(R,id,job), {cuts}=R.ctx.town.land.get(id);
  if (job==='fell') cuts[tree.index]={day:R.U.day(),planted:null,worker};
  else Object.assign(cuts[tree.index],{planted:R.U.day(),planter:worker});
  R.ctx.town.land.revision=(R.ctx.town.land.revision||0)+1;
  return {...tree,day:cuts[tree.index].day};
}

export function regrow(R,id) {
  const {cuts}=R.ctx.town.land.get(id);
  for(const [key,cut] of Object.entries(cuts)) {
    if(cut.planted!=null && R.U.day()>=cut.planted+14){
      delete cuts[key];
      R.ctx.town.land.revision=(R.ctx.town.land.revision||0)+1;
    }
  }
}

// Both the player and residents have to be present. Travel reservations
// have no start time and should never start the machinery.
export function forestWork(R,id) {
  const task=R.s.tasks[id];
  if(!task?.job || !Number.isFinite(task.start) || task.until<=R.U.now() || !landType(R,id))return null;
  const {job,start}=task;
  if(task.id==='player'){
    if(R.s.player?.site!==id || !R.near(id))return null;
  }else if(!R.workerAt(id))return null;
  const tree=job==='fell'||job==='replant'?target(R,id,job):null;
  return {job,tree,id:task.id,progress:Math.min(1,Math.max(0,(R.U.now()-start)/1800))};
}

export function forestryPose(R,id){
  const work=forestWork(R,id);
  if(!work?.tree)return;
  const gate=R.location(id),{tree,progress:t}=work;
  const reach=Math.min(1,t*3,(1-t)*4);
  return {x:gate.x+(tree.x-gate.x)*reach,z:gate.z+(tree.z+3.66-gate.z)*reach,reach,work};
}
