import { interventions } from '../core/terrarium.js';

// Painted at the jar's native resolution, so drops sit on the glass, in front
// of the moss and behind the selection pin. The central village stays clear.
export function droplets(g, damp, frame) {
  const glint = Math.round(3 * Math.sin(frame * 0.04));
  for (const edge of [1,-1]) {
    for (let i=0;i<30;i++) {
      g.fillStyle='rgba(220,254,255,' + (0.08+0.005*i) + ')';
      g.fillRect(180 + edge*(125 + Math.round(Math.sin(i/30*Math.PI)*4)), 155+i+glint, 2, 1);
    }
    for (let i=0;i<damp*72;i++) {
      const x=180+edge*(88+(i*23%41)), y=129+(i*97%181);
      g.fillStyle='#2d5b614d'; g.fillRect(x-1,y,4,4);
      g.fillStyle='#cae7e88f'; g.fillRect(x-1,y-1,3,4);
      g.fillStyle='#edffffd6'; g.fillRect(x-1,y-1,2,1);
    }
  }
}

export function jarActions(ctx,ui,panel,close) {
  const find = c => panel.querySelector(c);
  const extra=find('.jar-tend'), tools=find('.jar-tools'), feed=find('.glass-news');
  const toggle = on => {
    tools.hidden=!on; find('.glass-places').hidden=on;
    extra.textContent=on?'‹  Places':'Tend the jar';
    extra.setAttribute('aria-expanded',String(on));
  };
  extra.onclick=()=>{
    if(!find('.glass-feed').hidden) feed.click();
    toggle(tools.hidden);
  };
  feed.addEventListener('click',()=>{ if (!tools.hidden) { toggle(false); find('.glass-places').hidden=true; } });
  for(const [id,[name,what]] of Object.entries(interventions)) {
    const b=document.createElement('button'), note=document.createElement('small');
    b.dataset.action=id; b.textContent=name; note.textContent=what;
    b.appendChild(note); tools.appendChild(b);
    b.onclick=()=>{
      const e=ctx.glass.act(id);
      if (typeof e==='string') { find('.jar-status').textContent=e; return; }
      if (id==='leaf') ui.setWaypoint({x:e.x,z:e.z,name:'Fallen leaf'});
      close();
      ui.toast(e.text,{secs:4});
    };
  }
  find('.jar-watch').onclick=()=>{
    close(); ctx.observer.open();
  };
  return () => {
    toggle(false);
    find('.jar-status').textContent='Changes happen in village time. People nearby may remember them.';
  };
}
