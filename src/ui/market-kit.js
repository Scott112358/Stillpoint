import { add,btn,pounds,room } from './keepsake-kit.js';
import { pitchNumber,stallArt } from '../pixel/art/market-stall.js';

export { add,btn,pounds,room,pitchNumber };
export const hours=h=>[Math.floor(h),Math.round(h*60)%60].map(x=>String(x).padStart(2,'0')).join(':');
export const duration=row=>row.type==='lease'?'7 days':'day';
export const period=t=>'Day '+(Math.floor(t/86400)+1)+' · '+hours((t%86400)/3600);
export const rowName=row=>row.name||(row.type==='casual'?'Day pitch':'Lease available');
export const vacancies=row=>['lease','casual'].includes(row.type)&&!row.owner;
export const traders=(ctx,id)=>id==='player'?'You':ctx.npcs.get(id)?.name;
export function tile(el,v) {
  const c=stallArt(v).canvas;
  c.setAttribute('aria-hidden','true');el.append(c);
}
export function field(parent,label,value,opts={}) {
  const line=add(parent,'label','','mh-input');
  add(line,'span',label);
  const control=add(line,opts.options?'select':'input');
  control.setAttribute('aria-label',label);
  if(opts.options)for(const [key,text] of Object.entries(opts.options))add(control,'option',text).value=key;
  else Object.assign(control,opts);
  control.value=value;
  return control;
}
export function ask(el,title,body,fn) {
  const area=add(el,'div','','mh-ask');
  function reset(){
    area.replaceChildren();
    btn(area,title,()=>{
      area.replaceChildren();
      add(area,'p',body);btn(area,'Cancel',reset).focus();btn(area,'Confirm · '+title,fn,'mh-go');
    });
  }
  reset();
}
export function heading(root,title,sub) {
  const header=add(root,'div','','mh-sub');
  add(header,'b',title);
  if(sub)add(header,'small',sub);
}
