// A phone callback is a receipt, never permission to act while time is
// stopped. A different save cannot inherit a pending network callback.
const receipts=new WeakMap();
const binding=r=>JSON.stringify([r.id,r.data?.home,r.day,r.start,r.place,r.replied,r.yes]);
export function closeRequest(ctx,record){
  const owner=record.data||record;
  if(owner.sms)ctx.phones?.network?.requests?.delete(owner.sms);
  delete owner.sms;
  receipts.delete(record);
}
export function sendRequest(ctx,record,from,to,text,kind,until){
  const net=ctx.phones.network;
  if(net?.request){
    const owner=record.data||record;
    owner.sms=net.request(from,to,text,kind,until,binding(record));
    return;
  }
  // Lightweight phone adapters without a saved network only support
  // replies in the original running session.
  const attempt={};
  receipts.set(record,attempt);
  const result=ctx.phones.text(from,to,text,{kind,expireH:(until-ctx.time.worldSeconds)/3600});
  Promise.resolve(result).then(r=>{attempt.read=!!r?.read;},()=>{attempt.read=false;});
}
export function readRequest(ctx,record,from,to,kind,until){
  if(ctx.time.paused||ctx.time.hold||ctx.catchingUp)return;
  const t=ctx.time.worldSeconds;
  if(!Number.isFinite(until)||t>=until)return false;
  const net=ctx.phones?.network;
  if(net?.request){
    const m=net.requests.get((record.data||record).sms);
    if(!m||m.from!==from||m.to!==to||m.meta.kind!==kind||m.expire!==until||
        m.ref!==binding(record)||!m.read)return;
    return m.readT>=m.readAt&&m.readT<=t;
  }
  const receipt=receipts.get(record);
  return receipt&&ctx.time.worldSeconds<until?receipt.read:false;
}
export function contactable(ctx,n,other){
  return !!(n&&other&&n!==other&&[n,other].every(p=>p.age>=18&&p.role==='townsfolk'&&
    ctx.npcs.get(p.id)===p&&!p.life?.dead&&!p.departed&&!p.despawned&&ctx.phones?.has?.(p.id))&&
    ctx.phones.text&&ctx.phones.contacts?.(n.id)?.some(p=>p.id===other.id));
}
