// A belief is a preference for a response, never a fact about somebody else.
export const causes = {
  safety: {
    idea: 'looking out for each other on the way home',
    thought: 'I’d feel safer if we kept an eye out for each other.',
    line: 'I reckon we should keep an eye out for each other walking home.',
    quiet: 'Walk with someone I know when we’re heading the same way.',
    less: 'I feel a little safer. I can ease off without forgetting what happened.',
    doubt: 'I’m not sure keeping watch would make me feel any safer.',
    private: 'I’d feel happier with a friend beside me on the way home.',
    goal: 'friend',
  },
  care: {
    idea: 'checking on neighbours who are unwell',
    thought: 'It’s easy to miss someone being poorly until they really need you.',
    line: 'Could we check in on people when they’re poorly? Even a short visit helps.',
    quiet: 'Make time for a visit if someone close needs me.',
    less: 'I’m less worried about people being left to cope alone.',
    doubt: 'I’d hate someone to think I was prying.',
    private: 'I think a quiet visit can mean more than a fuss.',
    goal: 'volunteer',
  },
  solidarity: {
    idea: 'sharing what we can when money is tight',
    thought: 'We could help each other stretch the housekeeping a little further.',
    line: 'If we have food to spare, we could share it with neighbours who are short.',
    quiet: 'Share groceries if I have enough to spare.',
    less: 'I’m having second thoughts about how much we should give away.',
    doubt: 'I’m not sure a little help now would go far enough.',
    private: 'I’d sooner give someone a hand without making it public.',
    goal: 'project',
  },
  company: {
    idea: 'making time for people who could use company',
    thought: 'I think making time for a proper chat matters more than I realised.',
    line: 'We ought to make time for a cuppa with people who could use the company.',
    quiet: 'Say yes more often when a friend invites me out.',
    doubt: 'I’m not sure a crowd is what I need just now.',
    private: 'I find it easier to talk to one friend at a time.',
    less: 'I could do with a bit of space before getting people together again.',
    goal: 'friend',
  },
};

// Only events with known meanings count. A rumour, an advert, a transcript, a
// reflection or a retelling of an initiative cannot manufacture an incident.
const kForCase=m=>m.key?.startsWith('incident:') ? m.key : null;
function meaning(m) {
  const bad=m.valence<0, k=m.key||'';
  switch(m.kind) {
    case 'crime': return k.startsWith('culprit:') ? null : ['safety',1];
    case 'accident': return /collapse|taken ill|nasty fall/i.test(m.text) ? ['care',.86] : ['safety',.81];
    case 'rescue': return ['safety',.83];
    case 'justice': return /returned my|caught the person/i.test(m.text) && !bad ? ['safety',-.38] : null;
    case 'health': case 'hospital': return ['care',bad ? 1 : -.56];
    case 'family': if(/ward|hospital|St Agnes|poorly|sick|ill\b/i.test(m.text))return ['care',bad ? .87 : .54]; break;
    case 'help': return ['care',.6];
    case 'kindness': return [/skint|paid|lent/i.test(m.text)?'solidarity':'company',.9];
    case 'shop': if(/^(soldout|short):/.test(k) && m.n>=2)return ['solidarity',.55]; break;
    case 'news': case 'money':
      if(/absent:/.test(k))return ['care',.46];
      if(/wagesShort|arrears|cantAfford|wentWithout/.test(k)||bad && /bills|debts?|skint|afford|payday|wages|cash/i.test(m.text))return ['solidarity',.95];
      break;
    case 'town': if(k.startsWith('gift:'))return ['solidarity',.88]; break;
    case 'promise':
      if(/loan|repay|lent|back £|paid .* back|wrote off/i.test(m.text))return ['solidarity',bad ? -.86 : .91];
      if(/checked (on|in)/i.test(m.text))return [/hospital/i.test(m.text)?'care':'company',.67];
      break;
    case 'initiative':
      if(m.heardFrom?.length)break;
      if(k.startsWith('failed:') && Object.hasOwn(causes,k.split(':')[1]))return [k.split(':')[1],-.72];
      break;
    case 'argument': return ['company',-.65];
    case 'chat': if(m.n>=3 && m.valence>=.21)return ['company',.31]; break;
  }
  return null;
}

export function observations(s,n,since,until) {
  const results={}, {minds}=s.ctx;
  for(const a of minds?.knowledge?.list(n.id)||[]){
    if(a.t<=since||a.t>until||a.private||a.partial||a.corrected||a.conflict||a.doubted||
      a.mode!=='seen'||a.confidence<.7)continue;
    const crime=a.kind==='crime'&&a.version==='identified';
    const broken=a.kind==='street'&&a.topic==='crack'&&a.version==='present'&&['check','avoid'].includes(a.intent);
    const collision=a.topic==='traffic'&&['hit','nearMiss','crash'].includes(a.version);
    if(!crime&&!broken&&!collision)continue;
    const id='account/'+a.event+'/'+a.version+'/'+(a.chain.at(-1)||n.id);
    const weight=a.confidence*(crime?.84:collision?.62:.33);
    (results.safety??=[]).push({id,day:a.day,text:a.text,root:a.event,weight,hops:0});
  }
  const bank=minds?.review?.(n.id,since,until)||[];
  for(const {m,id,close,work,surprise} of bank) {
    if(m.drift || m.heardFrom?.length>2)continue;
    const mapped=meaning(m);
    if(!mapped)continue;
    const [topic,factor]=mapped;
    const via=m.heardFrom?.[0], indirect=!!via;
    const force=.44+(m.priority==='high'?.18:0)+(surprise?.12:0)+.14*(close||0)+(work?.09:0)+.12*Math.abs(m.valence);
    const weight=factor*force*(indirect ? (.35+.33*(minds.closeness?.(n.id,via)||0))/m.heardFrom.length : 1);
    const root=m.sid||kForCase(m)||n.id+'/'+id+'/'+(m.lastDay||m.day);
    (results[topic]??=[]).push({id,day:m.lastDay||m.day,text:m.text,root,weight,via,hops:m.heardFrom?.length||0});
  }
  return results;
}

export function disposition(s,n,topic) {
  const U=s.U, t=U.temper(n);
  let d=t==='self-centred'?-.13:t==='cynical'?-.09:0;
  if(topic==='safety' && t==='anxious')d+=.13;
  if(topic==='company')d+=.18*(U.social(n)-.5)+(n.needs?.social<.35?.09:0);
  if(topic==='solidarity' && n.needs?.money<.3)d+=.08;
  if(U.has(n,['generous','kind'])||['good-natured','gentle'].includes(t))d+=.07;
  return d;
}
