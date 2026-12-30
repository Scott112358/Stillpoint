// Use the same case as the menu. Never infer clinical findings or
// consent to treatment from a symptom someone types into chat.
function reason(text) {
  if (/\b(?:if|hypothetically|pretend|tomorrow|yesterday|no longer|didn'?t|never|visiting|refuse|decline|rather not|no thanks|last time|someone else|my (?:friend|mum|son|dad|wife|daughter|husband))\b/i.test(text)) return;
  if (/\bi (?:don'?t feel|am not feeling) (?:well|right)\b/i.test(text)) return 'ill';
  if (/\b(?:don'?t|not)\b/i.test(text)) return;
  if (/\b(?:i need (?:urgent|emergency) (?:help|care)|it'?s an emergency|i(?:'m| am) getting worse)\b/i.test(text)) return 'urgent';
  if (/\b(?:i(?:'ve| have)? (?:fell|fallen|hurt|cut|injured|broke|broken|twisted|sprained|crashed|was hit|had (?:a|an) (?:fall|crash|accident))|i(?:'m| am) (?:hurt|injured|bleeding)|my [a-z]+ (?:is (?:broken|hurt|sore|bleeding)|hurts|aches)|i(?:'ve| have)? got (?:a |an )?(?:injury|cut|sprain))\b/i.test(text)) return 'injury';
  if (/\b(?:i (?:feel|am)|i'?m|i(?:'ve| have)? got|i have) (?:really |very |a |an )?(?:sick|ill|unwell|poorly|dizzy|headache|fever|cough|cold|flu|stomach ache|in pain)\b/i.test(text)) return 'ill';
  if (/\b(?:check me in|i(?:'d like| want| need) (?:a check[- ]?up|to (?:check in|see (?:a|the) (?:nurse|doctor))))\b/i.test(text)) return 'review';
}

export function deskChat(ctx,n,visit,ready,get,reasons) {
  const staff=visit.staff();
  const key = Object.keys(staff).find(k=>staff[k]===n && visit.at(k));
  if (!key) return;
  const r = get(ctx.player);
  const next = ['What happens next?', 'Is the pharmacy open?', 'Thanks, goodbye.'];
  const options = [reasons.injury,reasons.ill,reasons.review];
  const history=()=>{
    const last=r.lastVisit;
    if (!last || r.case || ctx.time.worldSeconds-last.time>=48*3600) return '';
    return 'You were discharged after '+last.assessment.toLowerCase()+'. '+
      (visit.referral() ? visit.directions() : 'Your current health is '+Math.round(r.health)+'%.');
  };
  const answer = (say,suggestions=next) => ({say,suggestions,settled:true});
  return {
    greeting: history() || (visit.active() || key!=='reception' ? visit.directions() : 'Hello, what brings you to St Agnes today?'),
    suggestions: visit.active() || key!=='reception' ? next : options,
    reply(input) {
      if (get(ctx.player)!==r || !ready(key) || visit.staff()[key]!==n)
        return answer('I can’t see you here just now. Please try the desk again.',[]);
      const text = String(input).replaceAll('’',"'");
      const c=r.case;
      if (/\b(?:visit(?:ing)?|someone else|my (?:friend|mum|son|dad|wife|daughter|husband))\b/i.test(text))
        return answer('For a ward visit, choose “I’m visiting someone” at reception.');
      if (/\b(?:discharge|physio|recover(?:y|ing)?|my (?:last )?(?:appointment|treatment)|how am i)\b/i.test(text))
        return answer(history() || visit.directions());
      if (/\b(?:pharmacy|chemist|plasters|paracetamol|medicine)\b/i.test(text))
        return answer(ctx.econ?.inHours?.('hospital') ?
          'The pharmacy is open. Choose “Visit the pharmacy” at reception.' : 'The pharmacy is closed. A&E is still open.');
      if (/\b(?:what (?:happens|do i do) next|where (?:now|do i go)|how long|my turn|am i checked in)\b/i.test(text))
        return answer(history() || visit.directions());
      const kind=reason(text);
      if (!kind) {
        if (/\b(?:goodbye|bye|cheerio|see you)\b/i.test(text)) return {say:'Take care.',action:'end',settled:true};
        return answer(c || key!=='reception' ? visit.directions() : 'Tell me what’s wrong, or choose a reason at the desk.',c ? next : options);
      }
      if (key==='reception' && (!c?.station || kind==='urgent' && c.phase==='Waiting for triage' && !c.urgent)) {
        visit.admit(r,c?.reason || reasons[kind],kind==='urgent' || c?.phase==='Awaiting ambulance',true);
        return answer('You’re checked in. '+visit.directions());
      }
      if (key==='triage' && c?.phase==='Waiting for triage' && !visit.minutes(c)) {
        visit.assess(r,c,true);
        return answer(r.case.assessment+'. '+visit.directions());
      }
      return answer(visit.directions());
    }
  };
}
