import { adult } from '../town/circles.js';

const css = [
  '.hall-form{display:grid;grid-template-columns:2fr minmax(140px,1.2fr) minmax(120px,1fr);gap:12px;margin:18px 0}',
  '.hall-form label{font:13px/1.5 var(--sans)}',
  '.hall-form input,.hall-form select{display:block;box-sizing:border-box;width:100%;padding:9px;border-radius:7px;color:inherit;background:#141b24;border:1px solid var(--glass-b);font:14px var(--sans);margin-top:5px}',
  '.hall-wide{grid-column:1/-1}',
  '.hall-invite{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px;margin-top:10px;max-height:120px;overflow:auto}',
  '.hall-form input[type=checkbox]{display:inline;width:auto;margin:0 6px 0 0;accent-color:var(--gold)}',
  '.hall-time{font:12px var(--mono);opacity:.9;margin-bottom:6px}',
  '.hall-row{margin:10px 0;overflow-wrap:anywhere}',
  '.hall-row .sp-btn{margin-top:0}',
  '@media(max-width:680px){.hall-form{grid-template-columns:1fr 1fr}.hall-form label:first-child{grid-column:1/-1}}'
].join('\n');
const reply = {yes:'coming',no:'declined',sent:'sent',waiting:'queued',read:'read',unreached:'unreached',late:'read too late'};
function add(parent,tag,cls='',text='') {
  const e=document.createElement(tag); e.className=cls; e.textContent=text; parent.append(e); return e;
}
export function registerHall(ctx,ui,reg) {
  add(document.head,'style','',css);
  let registered=false;
  ctx.bus.on('game:start',()=>{
    const spots=ctx.world?.interiors?.townhall?.spots.filter(s=>s.tag==='queue');
    if (!spots?.length || !ctx.interact || registered) return;
    registered=true;
    for(const [i,s] of spots.entries()) ctx.interact.register({
      id:'hall_calendar_'+i,kind:'item',radius:2.5,height:1.4,priority:3,
      getPosition:o=>o.set(s.x,s.y,s.z),
      actions:()=>ui.modalOpen || ui.dialogueOpen ? [] : [{key:'E',label:'Village Hall bookings',run:()=>ui.openPanel('hall')}]
    });
  });
  reg('hall',{title:'Village Hall',render(){
    const body=this.body, h=ctx.town.society.hall, U=h.U, today=U.day();
    body.replaceChildren();
    const upcoming=h.calendar(), desk=h.nearRoom('player','queue'), clerk=h.clerk('player');
    add(body,'div','vl-head','Side room   ·   10 seats   ·   no charge');
    add(body,'p','vl-note','Any faith, philosophy or shared interest is welcome. Book one hour per day, up to a week ahead. The side room is just south of the enquiries desk, through the door beside the counter.');
    const list=add(body,'div');
    add(list,'div','vl-head','Room calendar');
    if(!upcoming.length) add(list,'p','vl-note','No bookings yet. The room is free every day from 09:00 to 22:00.');
    for(const b of upcoming) {
      const row=add(list,'div','vl-card hall-row');
      add(row,'div','hall-time',h.when(b));
      if (b.host!=='player' && !b.visitors) {
        add(row,'b','','Private booking · invitation only');
        continue;
      }
      add(row,'b','',b.title);
      const started = U.at(b.day,b.start) <= U.now();
      const visitor=b.guests.find(g=>g.id==='player' && g.visitor);
      const welcome=b.visitors?'Visitors welcome · '+h.spaces(b)+' places free':'Private · invitation only';
      add(row,'p','',(b.host==='player'?'Your booking · ':'')+welcome);
      if(b.host!=='player') {
        const reserved=visitor?.reply==='yes';
        add(row,'p','',reserved?(visitor.arrived?'You’ve attended this gathering.':'Your place is reserved. Walk into the side room during the booking.'):
          visitor?'You left this gathering.':'Free to visit. No membership or future invitations.');
        if(!visitor || reserved) {
          const action=add(row,'button','sp-btn',reserved?(visitor.arrived?'Leave gathering':'Cancel my place'):'Reserve a seat');
          action.disabled=ctx.time.paused || (!reserved && (!h.spaces(b)||h.closed()));
          action.onclick=()=>{
            if(!h.visit(b.id,!reserved)){ui.toast('Unable to change your reservation. Check the time and available seats.');return;}
            ui.toast(reserved?'Your place is free again.':'Seat reserved. Visit the side room to attend.',{secs:5});this.render();
          };
        }
      }
      if (started) {
        const count=b.guests.filter(g=>g.arrived).length;
        add(row,'p','',h.closed()?'The Hall is temporarily closed.':count+' seen in the room so far.'+
          (b.host==='player'&&!b.guests[0].arrived?' Walk into the side room to attend.':''));
      } else if (b.host==='player') {
        add(row,'p','',b.guests.some(g=>['waiting','sent','read'].includes(g.reply))?
          'Close the calendar to let your guests read and reply.':'Walk into the side room during your booking to attend.');
      }
      if(b.host==='player' && b.guests.length>1)
        add(row,'p','',b.guests.slice(1).filter(g=>!g.visitor).map(g=>U.name(g.id)+' · '+(g.arrived?'attended':reply[g.reply])).join('   /   '));
      if (b.host==='player' && U.at(b.day,b.start)-U.now()>=3600 && !ctx.time.paused) {
        const cancel=add(row,'button','sp-btn','Cancel booking');
        cancel.onclick=()=>{
          cancel.textContent='Confirm cancellation';
          cancel.onclick=()=>{ if(h.cancel(b.id,'player')) {
            ui.toast('Booking cancelled. The room is free again.',{secs:5});this.render();
          }};
        };
      }
    }
    const previous=h.data.bookings.filter(b=>b.ended && b.host==='player')
      .sort((a,b)=>b.day-a.day || b.start-a.start).slice(0,3);
    if(previous.length)add(body,'div','vl-head','Your recent gatherings');
    for (const b of previous) {
      const row=add(body,'div','vl-card hall-row');
      add(row,'div','hall-time',h.when(b));
      add(row,'b','',b.title);
      const seen=b.guests.filter(g=>g.arrived);
      const visitors=seen.filter(g=>g.visitor).length;
      add(row,'p','',seen.length?'Seen in the room · '+seen.filter(g=>!g.visitor).map(g=>U.name(g.id)).concat(visitors?[visitors+' visiting']:[]).join(', '):
        b.observed?'Nobody was seen in the room.':'No attendance recorded.');
      const absent=b.guests.filter(g=>g.id!=='player' && !g.visitor && !g.arrived && g.reply==='yes');
      if(b.observed && absent.length)add(row,'p','','Accepted but not seen · '+absent.map(g=>U.name(g.id)).join(', '));
    }
    add(body,'div','vl-head','Enquiries   ·   Mon to Fri   ·   09:00–17:00');
    const blocked=ctx.time.paused ? 'Let time run to make a booking.' : !clerk ? 'The desk is unattended. Try during staffed hours.' : '';
    add(body,'p','vl-note',blocked || (desk ? clerk.name+' is taking bookings at the desk.' :
      'Call '+clerk.name+' or visit the enquiries desk. The organiser sends the invitations once the booking is confirmed.'));
    const form=add(body,'form','hall-form');
    const name=add(add(form,'label','','Group or gathering'),'input');
    name.type='text'; name.placeholder='Name on the calendar'; name.maxLength=48; name.required=true;
    name.onkeydown=e=>{if(e.code==='Escape') ui.closePanel();};
    const day=add(add(form,'label','','Day'),'select'), hour=add(add(form,'label','','Time'),'select');
    for(let d=today;d<=today+7;d++) {
      const o=add(day,'option','',U.dayName(d)+' · '+d); o.value=d;
      o.disabled=!h.slots(d).length || h.organised('player',d);
    }
    day.selectedIndex=Array.from(day.options).findIndex(o=>!o.disabled);
    const update=()=>{
      hour.replaceChildren();
      for(const t of h.slots(+day.value)) add(hour,'option','',String(t).padStart(2,'0')+':00–'+(t+1)+':00').value=t;
    };
    update(); day.onchange=update;
    const opt=add(form,'label','hall-wide'), welcome=add(opt,'input');
    welcome.type='checkbox'; opt.append('Welcome visitors · list the title and time on the noticeboards. Leave unticked for invitation only.');
    const guests=U.list().filter(n=>adult(n) && n.metPlayer && U.phone(n.id)).sort((a,b)=>a.name.localeCompare(b.name));
    const invite=add(form,'div','hall-wide');
    add(invite,'div','vl-head','Invite people you’ve met');
    const checks=add(invite,'div','hall-invite');
    if(!guests.length) add(invite,'div','vl-note','Talk to people around the village to add them here. You can also book just for yourself.');
    for (const n of guests) {
      const label=add(checks,'label'), box=add(label,'input');
      box.type='checkbox'; box.value=n.id; label.append(n.name);
    }
    const controls=add(form,'div','hall-wide');
    const send=add(controls,'button','sp-btn gold',desk?'Book at the desk':'Phone to book');
    send.disabled=!!blocked || !hour.value;
    if(day.selectedIndex<0)add(controls,'p','vl-note','You have no free booking days this week.');
    const status=add(controls,'p','vl-note'); status.role='status';
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled) return;
      send.disabled=true;
      const ids=Array.from(checks.querySelectorAll('input:checked'),box=>box.value);
      const result=await h.request('player',name.value,+day.value,+hour.value,ids,null,welcome.checked);
      if(!result.ok){ status.textContent=result.text; send.disabled=false; return; }
      ui.toast(result.text,{secs:5}); this.render(); body.scrollTop=0;
    };
  }});
}
