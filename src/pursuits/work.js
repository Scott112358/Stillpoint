import { villageText } from '../core/village-name.js';
// The council library and the village shops hire relief staff. Rates, payers and
// tax follow the same catalogue as the NPC payroll. All amounts here are pounds.
import { WAGES, INCOME_TAX } from '../econ/catalog.js';

const jobs = [
  {
    id: 'office', place: 'office', title: 'Office assistant', close: 17.5, hours: '09:00 to 17:30, Mon to Fri',
    tasks: [
      ['The client owes £180. Their payment of £125 has cleared. What balance goes on the statement?', '£55', '£125', '£305'],
      ['Two invoices have the same number, date and amount. What goes in the payments file?', 'Flag the duplicate for review', 'Approve both', 'Delete both'],
      ['A client asks for another firm’s payroll by mistake. How do you handle it?', 'Check the recipient and send only their records', 'Forward both files', 'Print the other firm’s payroll'],
    ],
  },
  {
    id: 'barista', place: 'cafe', title: 'Barista', close: 17, hours: '07:00–17:00',
    course: 'Café service', fee: 0,
    lesson: 'Read the drink and the milk back to each customer. When several orders arrive at once, label the cups before filling them.',
    exam: ['Two flat whites, one with oat milk. How do you keep track?', 'Mark the oat cup first', 'Wait until the drinks are poured', 'Judge by colour'],
    tasks: [
      ['The next order is two teas and a coffee. A tea costs £2.20 and a coffee £3.10. How much goes on the till?', '£7.50', '£6.40', '£8.40'],
      ['The school run is over. Five people are waiting and the next table is covered in crumbs.', 'Wipe the table and seat the first group', 'Seat the last arrivals first', 'Leave the table until closing'],
      ['One ticket says decaf, one says regular. The labels have come loose.', 'Make a fresh pair with new labels', 'Pick whichever smells strongest', 'Serve both as regular'],
    ],
  },
  {
    id: 'baker', place: 'bakery', title: 'Baker', close: 16, hours: '06:30–16:00',
    course: 'Bread making', fee: 4,
    lesson: 'Bakers measure water as a percentage of the flour weight. At 60% hydration, 100 g of flour takes 60 g of water. Leave dough to rise before baking.',
    exam: ['Your loaf uses 500 g of flour. How much water gives 60% hydration?', '300 g', '60 g', '600 g'],
    tasks: [
      ['The first loaves have hardly risen. The next tray is ready to shape.', 'Give the first batch a longer rise', 'Bake the first batch immediately', 'Add flour to flatten it'],
      ['A school order needs 36 rolls. The trays hold eight each. How many trays do you need?', 'Five', 'Four', 'Six'],
      ['Three 400 g batches of flour need 60% hydration. Weigh out the water.', '720 g', '600 g', '1,200 g'],
    ],
  },
  {
    id: 'librarian', place: 'library', title: 'Library assistant', close: 17, hours: '09:00–17:00, Mon–Sat',
    course: 'Library skills', fee: 5,
    lesson: 'File novels by author surname, then title. For a non-fiction shelf mark, compare the numbers as decimals. For example, 942.12 comes before 942.2.',
    exam: ['Which book goes between 641.12 and 641.2?', '641.16', '641.3', '641.09'],
    tasks: [
      ['Which novelist belongs between Christie and Dickens?', 'Dahl', 'Eliot', 'Austen'],
      ['Which local history book goes between 942.7 and 942.9?', '942.81', '942.64', '943.01'],
      ['A reader wants books by the same novelist. Which catalogue field should you use?', 'Author', 'Publisher', 'Publication year'],
    ],
  },
];

const money = n => '£' + n.toFixed(2);
const round = n => Math.round(n * 100) / 100;
const incomeTax = gross => Math.round(Math.round(gross * 100) * Math.round(INCOME_TAX * 100) / 100) / 100;
const rank = n => n >= 6 ? 'Senior' : n >= 3 ? 'Regular' : 'Trainee';
const role = id => jobs.find(j => j.id === id);

export function workState() {
  return { job: null, courses: [], attendance: {}, reputation: {}, shifts: {}, paid: 0, lastDay: 0, owed: {} };
}

export function makeWork(api) {
  const { ctx, pick, toast, visit, spend, passTime, adjust } = api;
  const state = () => api.state.work;
  const qualified = j => state().courses.includes(j.id);
  const rate = j => {
    const rep = state().reputation[j.id] || 0;
    return round((ctx.econ?.payRate?.(j.id) ?? WAGES[j.id][0]) * (1 + Math.floor(rep / 3) * 0.1 + (qualified(j) ? 0.05 : 0)));
  };
  async function question(title, [text, ...answers], seed) {
    const options = answers.map((label, value) => ({ label, value }));
    const offset = seed % options.length;
    const choice = await pick(title, text, [...options.slice(offset), ...options.slice(0, offset)]);
    return choice == null ? null : choice === 0;
  }
  function staffed(place) {
    const p=ctx.player.position;
    if(ctx.world.isIndoors && ctx.world.isIndoors(p.x,p.z,p.y)!==place){
      toast('Go inside '+villageText(ctx.layout.place(place).name)+' and try again.','info');
      return false;
    }
    const desk=ctx.staffing?.desk?.(place);
    if(!desk || desk.state==='staffed')return true;
    if(desk.state==='unstaffed'){
      const n=desk.coming || ctx.staffing.ring?.(place)?.coming;
      toast(n ? n.name+' is coming. Try again when they reach the counter.' :
        'Nobody is free to supervise.'+(desk.backAt?' Next shift at '+desk.backAt+'.':''),'info');
    }else toast('The desk is closed. Try another day.','warn');
    return false;
  }
  async function study() {
    const s = state();
    const id = await pick('Library classes', villageText('Study at Merrowby Library, Monday to Saturday from 09:00 to 17:00. Pass the short assessment for a 5% pay rise in that trade.'), jobs.filter(j=>j.course).map(j => ({
      label: j.course, value: j.id,
      hint: qualified(j) ? 'Certificate earned · review lesson' : '30 minutes · ' + (s.attendance[j.id] || !j.fee ? 'Free' : money(j.fee)) + ' · ' + j.title,
    })));
    const j = role(id); if (!j) return;
    if (qualified(j)) return pick(j.course, j.lesson, [{ label: 'Close', value: true }]);
    if (!visit('library', 17, 0.5) || !staffed('library')) return;
    const fee = s.attendance[id] ? 0 : j.fee;
    if (!await pick(j.course, j.lesson, [{ label: 'Study for 30 minutes' + (fee ? ' · ' + money(fee) : ''), value: true }])) return;
    if (s!==state() || !staffed('library')) return;
    const blocked = ctx.ui.waitBlocked?.();
    if (blocked) return toast(blocked, 'warn');
    if (fee && !spend('council', fee, 'Tuition')) return;
    s.attendance[id] = true;
    if (!await passTime(30, j.course, 'library')) return;
    const passed = await question(j.course, j.exam, ctx.time.day + id.length);
    if (passed && s === state()) {
      s.courses.push(id); adjust('mood', 6);
      toast(j.course + ' certificate earned. ' + j.title + ' shifts now pay ' + money(rate(j)) + '/hour.');
    } else if (passed === false) toast('Try the lesson again for free. ' + j.lesson, 'warn');
  }
  function settle(j) {
    const s = state(), due = s.owed[j.id] || 0;
    if (!due) return 0;
    const payer = WAGES[j.id][1];
    if (!ctx.econ.pay(payer, 'player', due, 'Relief wages · ' + j.title)) return 0;
    delete s.owed[j.id];
    const tax = incomeTax(due);
    if (tax) ctx.econ.pay('player', 'outside', tax, 'Income tax');
    s.paid = round(s.paid + due - tax);
    return round(due - tax);
  }
  function onSite() {
    const p = ctx.player.position;
    return !ctx.time.paused && ctx.world.isIndoors(p.x,p.z,p.y) === 'office' &&
      !ctx.life?.dispatch?.fx?.closed?.('office') && !ctx.town?.society?.isClosed?.('office') && ctx.econ.inHours('office');
  }
  function supervisor() {
    return ctx.staffing?.present('office').find(n => n.inside && n.settled && n.spot?.kind === 'counter' &&
      !n.carried && !n.override && !n.hidden && !n.despawned);
  }
  function budget(j) {
    const cash = ctx.econ.account?.(WAGES[j.id][1])?.balance ?? Infinity;
    return round(cash - (state().owed[j.id] || 0));
  }
  async function office() {
    const s = state(), j = role('office'), who = supervisor();
    if (!onSite()) {
      api.pin('office');
      return toast('Visit Calder & Finch reception Monday to Friday, 09:00 to 17:30.','info');
    }
    if (!who) {
      const n = ctx.staffing.ring('office')?.coming;
      return toast(n ? n.name + ' is coming to reception. Try again when they reach the counter.' :
        'Nobody is free to supervise right now. Try again after lunch or on the next working day.','info');
    }
    const hired = s.job === j.id, funded = budget(j) >= rate(j) && ctx.econ.hiring('office');
    const rows = [];
    if (funded) rows.push({label:hired ? 'Clock in · Office assistant' : 'Apply for office relief work',value:'work',
      hint:!hired && s.job ? 'Replaces your current job as ' + role(s.job).title + '.' : 'One shift a day · Choose 1, 2 or 4 hours.'});
    if (s.owed.office) rows.push({label:'Collect unpaid wages',value:'due'});
    rows.push({label:'Local recruitment notices',value:'ads',hint:'Vacancies, applicants and appointments across town.'});
    const choice = await pick('Calder & Finch · Reception',who.name + ' · ' + j.hours +
      '\n' + (funded ? 'Office assistant · ' + money(rate(j)) + ' per hour before tax.' : 'We can’t fund another relief shift today.'),rows);
    if (!choice || s !== state() || !onSite() || supervisor() !== who) return;
    if (choice === 'due') {
      const net = settle(j);
      return toast(net ? money(net) + ' after tax.' : 'Your wages are still owed.');
    }
    if (choice === 'ads') {
      const notices = ctx.econ.recruitment.view().slice(0,5);
      const lines = notices.map(a => a.label + ' · ' + (a.active ? 'Open' : 'Closed') + ' · ' +
        a.applicants + ' applied · ' + a.hires + ' hired');
      return pick('Local recruitment',lines.join('\n\n') ||
        'There are no council recruitment notices at the moment. For relief work try Village life, then Work.',
        [{label:'Close',value:null}]);
    }
    if (!funded || budget(j) < rate(j) || !ctx.econ.hiring('office')) return;
    if (!hired) {
      s.job = j.id;
      who.remember?.('I signed the visitor up for relief work at Calder & Finch.',
        {about:'player',kind:'work',rel:1,key:'office:hire'});
      toast('Hired as an office assistant. Clock in here for each shift.');
    }
    return shift(j,who);
  }
  async function shift(j, manager) {
    const s = state(), day = ctx.time.day;
    if (s.lastDay === day) return toast('You’ve already worked today. Come back tomorrow.');
    const trading=ctx.econ?.tradingHours?.(j.place), close=trading?.open[1]??j.close;
    if(ctx.econ?.ceased?.(j.place))return toast('The business has closed. You can still collect any pay owed.','warn');
    if(trading&&ctx.time.hour<trading.open[0])return toast('Reduced hours · '+ctx.econ.business(j.place).hours,'warn');
    if (!visit(j.place, close, 1) || (!manager && !staffed(j.place))) return;
    const stats = ctx.player.stats;
    if (stats.energy < 15 || stats.hunger < 10) return toast('Eat and rest before you clock in.', 'warn');
    const pay = rate(j);
    const options = [1, 2, 4].filter(n => n + ctx.time.hour <= close && stats.energy > 8 * n && stats.hunger > 6.2 * n &&
      round(n * pay) <= budget(j)).map(value => ({
      label: value + (value === 1 ? ' hour' : ' hours'), value,
      hint: money(round(value * pay) - incomeTax(value * pay)) + ' after tax',
    }));
    if (!options.length) return toast('No funded shift fits before closing. Try again tomorrow.');
    const hours = await pick(j.title + ' · ' + money(pay) + '/hour', 'One shift a day. Choose your hours, then handle a task. Stopping early means part pay and a lost reputation point.', options);
    if (!hours) return;
    const n = s.shifts[j.id] || 0;
    const good = await question(j.title + ' · on duty', j.tasks[n % j.tasks.length], day + n);
    if (good == null || s !== state()) return;
    if (manager && (!onSite() || supervisor() !== manager) || round(hours * pay) > budget(j)) return toast('That shift is no longer available.');
    if (!manager && !staffed(j.place)) return;
    const start = ctx.time.worldSeconds;
    const done = await passTime(hours * 60, j.title + ' shift', j.place);
    if (s !== state()) return;
    const worked = done ? hours : Math.min(hours, Math.floor((ctx.time.worldSeconds - start) / 60) / 60);
    if (worked <= 0) return;
    const before = s.reputation[j.id] || 0;
    s.lastDay = day;
    s.shifts[j.id] = n + 1;
    const rep = s.reputation[j.id] = Math.min(6, Math.max(0, before + (done && good ? 1 : -1)));
    adjust('energy', -worked * 2); adjust('mood', good && done ? 5 : -3);
    s.owed[j.id] = round((s.owed[j.id] || 0) + worked * pay);
    const net = settle(j);
    if (manager && !manager.despawned && !manager.life?.dead) manager.remember?.(
      done && good ? 'My colleague did a good job on the office paperwork.' : 'I had to review the paperwork from the relief shift.',
      {about:'player', kind:'work', rel:done && good ? 3 : -1, key:'office:shift:'+day});
    const result = !done ? 'Left early.' : good ? 'Good work.' : 'Your supervisor stepped in.';
    toast(result + ' ' + (net ? money(net) + ' after tax.' : money(s.owed[j.id]) + ' owed. Retry from Work.') + ' ' + rank(rep) + ' · reputation ' + rep + '/6.');
  }

  async function menu() {
    const s = state(), j = role(s.job);
    const options = [];
    if (j) options.push({ label: 'Clock in · ' + j.title, value: 'shift', hint: (ctx.econ?.ceased?.(j.place)?'Closed':ctx.econ?.business?.(j.place)?.hours||j.hours) + ' · ' + money(rate(j)) + '/hour' });
    options.push({ label: j ? 'Change jobs' : 'Find a job', value: 'apply', hint: 'Relief shifts at village workplaces' });
    if (Object.keys(s.owed).length) options.push({ label: 'Collect outstanding wages', value: 'due' });
    if (j) options.push({ label: 'Leave this job', value: 'quit' });
    const rep = s.reputation[s.job] || 0;
    const v = await pick('Work', (j ? rank(rep) + ' · reputation ' + rep + '/6 · pay rises at 3 and 6. ' : '') + money(s.paid) + ' earned after tax.', options);
    if (v === 'shift' && j) return j.id === 'office' ? office() : shift(j);
    if (v === 'quit') { s.job = null; return toast('You’ve resigned. Your experience stays on record.'); }
    if (v === 'due') {
      const total = jobs.reduce((n, r) => n + settle(r), 0);
      return toast(total ? money(total) + ' paid after tax.' : 'Your employer is still short of cash.', total ? 'good' : 'warn');
    }
    if (v !== 'apply') return;
    const id = await pick('Village vacancies', 'Rates are before tax. Choose an eligible job to accept it, then clock in inside the workplace.', jobs.filter(r=>ctx.econ?.hiring?.(r.place)!==false).map(r => ({
      label: r.title + ' · ' + money(rate(r)) + '/hour', value: r.id,
      hint: r.id === 'office' ? 'Apply at Calder & Finch reception · ' + r.hours :
        r.id !== 'barista' && !qualified(r) ? 'Study ' + r.course + ' first' : villageText(ctx.layout.place(r.place).name) + ' · ' + r.hours,
    })));
    const next = role(id); if (!next||ctx.econ?.hiring?.(next.place)===false) return;
    if (id === 'office') return office();
    if (id !== 'barista' && !qualified(next)) return study();
    s.job = id; api.pin(next.place); toast('Hired as ' + next.title + '. Clock in at ' + villageText(ctx.layout.place(next.place).name) + '.');
  }
  return { menu, study, office, title: () => role(state().job)?.title || 'Find a job' };
}
