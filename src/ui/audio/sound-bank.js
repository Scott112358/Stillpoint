// One compressed copy per clip in the bundle. Decode only where a sound
// is audible. Playing sources retain their own buffers after LRU eviction.
const embedded=typeof __SP_CLIPS__==='undefined'?{}:__SP_CLIPS__;
export function soundBank(engine,low,files=embedded){
  const cache=new Map(),pending=new Map(),failed=new Set();
  const limit=(low?12:22)*1024*1024;
  let bytes=0;
  const size=b=>4*b.length*b.numberOfChannels;
  function get(name){
    // A damaged or omitted engine recording must not leave a silent vehicle.
    if((name==='diesel'||name==='petrol')&&(failed.has(name)||!Object.hasOwn(files,name)))name='car';
    if(cache.has(name)){
      const b=cache.get(name);cache.delete(name);cache.set(name,b);
      return b;
    }
    if(pending.has(name)||failed.has(name)||pending.size>=3)return null;
    if(!Object.hasOwn(files,name)){failed.add(name);return null;}
    const task=Promise.resolve().then(()=>{
      const str=atob(files[name]),data=new Uint8Array(str.length);
      for(let i=0;i<str.length;i++)data[i]=str.charCodeAt(i);
      return engine.ac.decodeAudioData(data.buffer);
    }).then(b=>{
      while(bytes+size(b)>limit&&cache.size){
        const first=cache.keys().next().value;
        bytes-=size(cache.get(first));cache.delete(first);
      }
      cache.set(name,b);bytes+=size(b);
    }).catch(()=>{failed.add(name);console.warn('Cannot decode village sound',name);})
      .finally(()=>pending.delete(name));
    pending.set(name,task);
    return null;
  }
  return {get,stats:()=>({bytes,limit,compressedClips:Object.keys(files).length,
    decoded:[...cache.keys()],pending:pending.size,failed:[...failed]})};
}
