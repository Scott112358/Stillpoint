import { interest, roll } from './street-works-ideas.js';

// A move is a new offer of space. The destination must still be suitable
// when the accepting resident replies, when the street votes and at payment.
export function canHost(S,d,item,site){
  if(!site||item?.mount!=='board'||item.home===site.home||S.area(site.home)?.id!==d.id)return false;
  const resident=S.U.npc(site.id);
  return S.valid(resident,site.home)&&S.canPlace(site.home,item.kind)&&
    !S.items(site.home).some(i=>i.group==='public')&&S.mount(site.home,item.kind,true)==='board';
}

export function boardReview(S,d,n,item){
  const options={leave:'Leave the board alone for now'},sites={};
  const care=interest(S,d,n,item.kind,item);
  if(item.protected)options.adopt='Preserve the board where it stands and look after it';
  else options.protect='Preserve the board where it stands and seal the painting (£4)';
  if(item.condition<80)options.restore='Repair the board and painting in place (£6)';
  options.remove='Dismantle the board and clear the site (£4)';
  const day=S.U.day();
  const candidates=S.people(d).filter(m=>S.available(m)&&canHost(S,d,item,m))
    .sort((a,b)=>roll(S,item.id,day,a.id)-roll(S,item.id,day,b.id));
  const offered=new Set();
  for(const m of candidates){
    if(offered.has(m.home))continue;
    offered.add(m.home);
    const key='move'+offered.size;
    sites[key]={id:m.id,home:m.home,name:m.name,address:S.U.placeName(m.home)};
    options[key]='Move the board to '+sites[key].address+' with '+m.name+'’s agreement (£5)';
    if(offered.size===3)break;
  }
  // A resident may like the work but want their garden back. A busy site
  // or an offer to care for an unattended board can make moving preferable.
  const crowded=S.items(item.home).some(i=>i!==item&&i.group==='public');
  const unattended=!S.valid(S.U.npc(item.keeper),item.home);
  const chance=8+(crowded?40:0)+(unattended?16:0)+(care<4?12:0);
  let fallback=care<-7?'remove':care<4?'leave':item.condition<67?'restore':item.protected?'adopt':'protect';
  if(sites.move1&&care>=-18&&roll(S,n.id,item.id,day,'relocate')<chance)fallback='move1';
  return {options,sites,fallback};
}

export function requestSite(works,d,st,p){
  const {S,U}=works,guest=U.npc(p.site.id),item=S.get(p.target);
  if(!S.available(guest)||guest.override||guest.talkingToPlayer)return;
  const keen=interest(S,d,guest,p.kind,item);
  const willing=keen+U.aff(guest.id,p.host)*.25>4;
  S.choose(guest,'streetHost','Would you host this art board outside your home and look after it? The street would still need to vote.',
    {accept:'Offer my frontage',decline:'Decline the move'},willing?'accept':'decline',
    {proposed:'Move the board from '+U.placeName(p.home)+' to '+p.site.address,artist:item.name,
      protected:item.protected,condition:item.condition,proposer:p.name},(key,source)=>{
      if(!works.valid(d,st,p)||p.accepted||guest.override||guest.talkingToPlayer)return false;
      p.via=source===p.source?source:'mixed';
      if(key!=='accept'){
        works.close(st,p,guest.name+' declined the move.',[guest.id]);
        return;
      }
      p.accepted=true;
      S.record(p.home,guest,source,guest.name+' offered to host the board at '+p.site.address+'.',item,[p.host]);
    });
}
