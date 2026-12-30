// Explanations follow the request tiers in BrainService. No probes, no extra model calls.
const roles = [
  ['chat', 'Chat model', 'Writes replies when you talk to someone in person, phone them or send a text. These requests go to the front of the queue.'],
  ['think', 'Thinking model', 'Writes a villager’s private thought when you stop time to read the moment. It also writes longer pieces such as diary entries.'],
  ['ambient', 'Ambient model', 'Covers background conversations you overhear, small changes to villagers’ plans and memory summaries. Busy periods or spending limits can skip these. Sound effects and music have separate controls.'],
  ['decide', 'Jev · decisions', 'Jev weighs short lists of choices, such as whether a dog should come closer or a driver should wait. The game checks safety and consent. If a reply is late or unavailable, built-in rules take over. The provider supplies this model separately from the three writing models.']
];

export function modelRows() {
  return '<div class="sp-hint sp-route" data-route></div>' + roles.map(([key,title,help]) => {
    const id = 'sp-model-' + key;
    const label = key === 'decide' ? '<span>'+title+'</span>' : '<label for="'+id+'">'+title+'</label>';
    const field = key === 'decide' ?
      '<div class="sp-decision"><span id="'+id+'" data-decision></span><small data-availability aria-live="polite"></small></div>' :
      '<input type="text" id="'+id+'" list="sp-models" data-model="'+key+'" autocomplete="off" spellcheck="false">';
    return `<div class="sp-role"><div class="sp-row">
      <div class="sp-role-name">${label}
      <button type="button" class="sp-info" aria-label="About ${title}" aria-controls="${id}-help" aria-expanded="false">i</button></div>
      <div class="ctl">${field}</div></div>
      <p id="${id}-help" class="sp-hint" hidden>${help}</p></div>`;
  }).join('');
}

export function decisionStatus(ctx) {
  const b = ctx.brain, service = ctx.life?.jev;
  if (service?.enabled === false) return 'Switched off for this game';
  if (!b || b.provider === 'offline') return 'Offline · built-in decisions';
  if (b.provider === 'sample') return 'Unavailable in Claude artifacts';
  if (!service || !['openrouter','server'].includes(b.provider)) return 'Unavailable · built-in decisions';
  if (b.provider === 'server' && b.serverInfo?.decide === false) return 'Unavailable on this server';
  if (b.fastForward || b.loadingAway) return 'Waiting for normal play';
  if (!service.available) return 'Unavailable · built-in decisions';
  if (b.stats?.cost > b.sessionBudgetUsd) return 'Session spending limit reached';
  if (b.provider === 'server' && b.serverInfo?.budget > 0 && b.serverInfo.spentToday >= b.serverInfo.budget)
    return 'Server reported its daily limit';
  const via = b.provider === 'server' ? 'server' : 'OpenRouter';
  const count = service.stats?.answered || 0;
  if (count) return 'Now via ' + via + ' · ' + count + (count===1?' reply':' replies') + ' this session';
  if (service.stats?.nulls) return 'No replies yet · built-in decisions';
  return 'Configured via ' + via + ' · no replies yet';
}

export function bindModels(body,ctx) {
  const brain=ctx.brain, fields=[...body.querySelectorAll('[data-model]')];
  const set=(selector,value)=>{
    const node=body.querySelector(selector);
    if(node.textContent!==value)node.textContent=value;
  };
  body.querySelectorAll('.sp-info').forEach(button=>{
    button.addEventListener('click',()=>{
      const help=body.querySelector('#'+button.getAttribute('aria-controls'));
      help.hidden=!help.hidden;
      button.setAttribute('aria-expanded',String(!help.hidden));
    });
  });
  for(const field of fields)field.addEventListener('change',()=>{
    if(field.readOnly)return;
    const key=field.dataset.model;
    brain.saveConfig({models:{[key]:field.value.trim()||undefined}});
    field.value=brain.models[key]||'';
  });
  return ()=>{
    const server=brain.provider==='server', artifact=brain.provider==='sample';
    const models=server?brain.serverInfo?.models:brain.localModels||brain.models;
    set('[data-route]', server ? 'The local server sends requests to OpenRouter. It sets the model names shown here.' :
      artifact ? 'The Claude artifact uses its quick model for all three writing roles.' :
      (brain.provider==='offline'?'Built-in routines are running. ':'')+'These three choices apply when connecting directly to OpenRouter. You can use the same model for each.');
    for(const field of fields){
      field.readOnly=server||artifact;
      const value=artifact?'Claude · quick':models?.[field.dataset.model]||'';
      if(field!==document.activeElement&&field.value!==value)field.value=value;
    }
    set('[data-decision]',models?.decide||(server?'Server choice':'~typesafe/jev-latest'));
    set('[data-availability]',decisionStatus(ctx));
  };
}
