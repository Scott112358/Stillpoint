import { JOBS } from '../../npc/jobs.js';
import { WAGES, INCOME_TAX } from '../../econ/catalog.js';

// Local editions of the careers service worksheet. A base-rate example
// stays useful even in a village where a new pay deal has been agreed.
const handover = {
  office:'Two reports are due by half past five. The second depends on figures from the first. Mark the latest time the first can leave your desk if the second needs ninety minutes. What happens if a colleague is away?',
  banker:'You open with £200, pay out £63 and receive £48. Count the drawer before you check your answer. It should hold £185. A queue of five people outside tells you nothing about that balance.',
  barista:'Set aside the first fifteen minutes for opening. For each table put one ring round the whole order. Cross through a drink as you hand it over. That leaves a legible order for the next person if the rota changes.',
  cafeowner:'Estimate the cost of the last two slices of cake left at closing time. Compare that with what you might have earned by selling one more. Repeat on a wet day before deciding what quantity to order.',
  baker:'Work back from the half past six opening. At five you have ninety minutes. Put deliveries in one column and flour already in the bakery in another. Count only the second column when promising the first batch.',
  bakeshop:'At one o’clock ask how many loaves remain and how many customers are expected before four. If twelve loaves are left and five go in the first hour, how many could you sell in each remaining hour?',
  shopkeeper:'Keep a Sunday page in the stock book. Compare opening stock, deliveries and sales against another Sunday. An empty shelf at noon can conceal an afternoon of disappointed customers.',
  shopassist:'On taking over at three, record what is already missing from the shelves. Add a separate mark for each customer who asks for it. Pass both figures to the shopkeeper at closing.',
  barstaff:'Choose a Wednesday with a quiz. Mark the busiest half hour before the first question and again at the interval. Compare those two counts with a Friday darts evening before planning extra cover.',
  landlord:'Draw a line at four in the afternoon across the duty sheet. Count the names actually on duty just after it. Two people who both leave at four cannot cover the evening rush.',
  clerk:'A visitor needs the bank first and the enquiries desk second. Work backwards from the earlier closing time. Explain where to go first and allow time to cross the square.',
  police:'At the end of briefing, list which calls still require someone to attend. Separate what the caller saw from what a neighbour heard later. Hand over any outstanding enquiry before going off duty.',
  policeLate:'Use the fifteen minutes of overlap to establish who was present, who still needs help and what remains uncertain. A report made twice by the same witness is still one account.',
  policeNight:'On the night sheet write the date beside each time. A call at 00.10 and a handover at 07.00 belong to the morning after the watch began. Check both dates before ordering the reports.',
  nurse:'Make a list of the ward duties that need cover throughout the day. See what happens if one of the three expected nurses is away. Leave a separate line for work still waiting at handover.',
  nurseNight:'Leave room for the seven o’clock round on the night sheet. The next shift starts thirty minutes later. Mark what was completed during that interval and what still needs a name beside it.',
  doctor:'Take two estimates of the wait at reception, one hour apart. Record the number of staff present each time. A shorter queue by itself cannot tell you whether another person came on duty.',
  registrar:'Mark four turns on the weekly sheet and add up the hours. For an evening handover, note the last completed task in each case and the colleague who has agreed to take the next one.',
  hca:'Compare the seven o’clock start with the arrival of the day nurses. Put overnight requests on one sheet and tick off those already answered before the day team arrives.',
  librarian:'Issue a book on Monday and mark the next Monday as the due day. A Wednesday return costs £1. If the copy comes back but the reader cannot pay, shelve the book and keep the balance on the card.',
  station:'For each train, note the scheduled departure and the time the last passenger reached the platform. List missed connections separately. A head count alone leaves them out.',
  trader:'Weigh what arrived from the boats, subtract what you sold and record what had to be cleared. Check Sunday opening before planning the next delivery.',
  trainer:'From the start of the turn to opening there are fifteen minutes. Divide that time between the rooms you expect to use. Ask the desk which bookings are still outstanding before finishing at three.',
  vet:'Lay the surgery rota beside the nursing rota. Shade the hours with both names present. Those are the hours when the expected pair can work together.',
  vetnurse:'Make separate lists for the animals due at the practice and the supplies requested at reception. A sale of cat food belongs on the second list even if nobody has brought a cat in.',
  fryer:'Count the stock before the first order. Keep fish and potatoes on separate lines. A delivery of one can leave the kitchen just as short of the other.',
  newsagent:'At six, count unsold papers before clearing them. Record magazines on a second sheet. They can still sell tomorrow, so including them in today’s waste would exaggerate the loss.',
  gymdesk:'Put water and admission on different lines. Count payments for admission to estimate the use of the gym. A passer-by who buys a bottle and leaves has bought no exercise time.',
  smmanager:'Rule a column for each half hour. Mark the extra pair of hands needed between nine and six. If the early assistant leaves at three, test whether the next name is already on the sheet.',
  smcashier:'Before opening, compare the prices displayed on two staples with the amounts on a sample receipt. Keep the receipt with the date. It gives the next assistant something concrete to check.',
  smlate:'Allow the last fifteen minutes after closing for the count. Reconcile the drawer with the receipts before copying tomorrow’s starting figure into the book.',
  fashmanager:'Group the sales slips into pairs of days to match the normal delivery interval. Which sizes sell out before the second evening? Use those gaps to estimate the value of a larger order.',
  fashassist:'Record the size and cut separately when someone asks for trousers. If a customer tries two pairs but buys one, the sales sheet and the fitting-room tally should differ.',
  outfitter:'Prepare a three-day stock sheet. Mark Sunday as closed before working out how many trading days a delivery must cover. Allow for goods already promised to a customer.',
  outfitassist:'Ask which tools the customer carries and how much time they spend kneeling. Then explain the hammer loop and reinforced knees. Check the size after establishing what the trousers are for.',
  hospicemgr:'Suppose the shop holds £720 on Monday. Set £400 aside for the shop and calculate what is available for St Brigid’s. Check the threshold again if the balance is only £640.',
  lifeboatmgr:'Write the colour as well as the size on the donation slip. Two coats of the same cut may have different owners. Keep the slip with the right garment until it goes on the rail.',
  builder:'Plan backwards from four. Leave half an hour to make a record of what the next crew will find. Mark materials on site separately from goods that have only been ordered.',
  cleaner:'Choose two stretches of pavement. Give each the same length of time and note which needs a second visit. Put the busier one earlier on tomorrow’s round.',
  postie:'Mark deliveries that need a second attempt on the route sheet. At the end of Saturday’s round, work out how long it will be before the usual Monday start.',
  freelance:'Divide a five-hour booking into an hour for the brief, three for the drawing and an hour for changes. If the brief runs over by forty minutes, tell the customer which part must move.',
  teacher:'Work back from the quarter-to-one lesson. Set out a short exercise for the pupils coming in from the yard and a second version for anyone who missed the morning.',
  headteacher:'Set out the classes beside the three teaching posts. If a teacher calls in sick, mark every class left without its usual adult before deciding which parts of the timetable can move.',
  busdriver:'Time one person’s wait from arrival at the stop until boarding. Include a separate mark for anyone who gives up and walks. The passenger count on the bus misses those people.',
  busdriverLate:'The early turn ends at half past two. Use the fifteen minutes of overlap to ask where the longest waits have been. Keep the direction of travel beside the stop name.',
  firefighter:'Lay the two watches end to end. The change comes at six in the evening. Pass on calls still open and the names of colleagues already committed elsewhere.',
  firefighterNight:'Fourteen hours with two people on watch require twenty-eight hours of staff time. If one person leaves an hour early, the last hour is short even if both stayed late yesterday.',
  vicar:'Put the Thursday choir on the weekly sheet separately. There is a gap between the end of the ordinary turn and the gathering. Ask who can be there in the evening before promising a rehearsal.'
};
const other = {
  jobless:[
    'Changing occupations\n\nA course depends on vacancies. Ask about offices, the café, supermarket tills, the outfitters, the newsagent and the corner shop. Check which employers are taking people on before arranging a morning at the library.',
    'An attendance sheet\n\nKeep ten until noon clear on two separate days. Write down the name of the course and tick each date once you have attended. A booking on a day you spent elsewhere leaves the box blank.\n\nIf the employer stops recruiting, ask where else there is a place. A course for a different post starts with a fresh attendance sheet.'
  ],
  stallholder:[
    'First day accounts\n\nA pitch and one batch cost £63 together. At £1.55 apiece, thirty-six sales bring in £55.80. The first batch alone cannot recover the pitch fee. The gap is £7.20 even if every pastry sells.',
    'The second morning\n\nA fresh batch costs another £18. Add yesterday’s £7.20 gap. At the same price, sixteen pastries bring £24.80 and seventeen bring £26.35. The seventeenth sale takes the two days together past break-even.\n\nLeftovers spoil overnight. Four days without a sale can cost you the pitch.'
  ],
  fisher:['The fish account\n\nEnter the number of fishers sharing the order before dividing the receipts. If the market pays £24 to three fishers in equal shares, the working figure is £8 each. Record sales further afield separately. There is no regular hourly rate to add to the catch.'],
  hospicevol:['Morning handover\n\nWrite down the hours you can offer before looking at the weekly sheet. The turn is unpaid. If a customer leaves a bag at one o’clock, there are thirty minutes left to sort it or to tell the next volunteer what remains.'],
  lifeboatvol:['The afternoon rail\n\nKeep the shirts in the order of their sizes and note any gap. Put the original colour on each ticket. The turn is voluntary, so leave wages out of the week’s household budget.']
};
const clock=h=>String(Math.floor(h)%24).padStart(2,'0')+'.'+String(Math.round(h*60)%60).padStart(2,'0');
const patterns={wk:'Monday to Friday',six:'Monday to Saturday',rota:'four days in seven on a staggered rota',all:'every day'};
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const money=n=>'£'+n.toFixed(2);
export function workbook(key){
  if(other[key])return {extra:other[key],takeaways:other[key].map(p=>p.split('\n\n')[1].split(/(?<=[.!?]) /)[0])};
  const job=JOBS[key], rate=WAGES[key]?.[0],exercise=handover[key];
  if(!rate||!job.shift||!exercise)return {extra:[]};
  const [start,end]=job.shift, hours=end-start;
  const pattern=patterns[job.days]||job.days.map(i=>days[i]).join(', ');
  const shift=clock(start)+' to '+clock(end)+(end>=24?' next morning':'')+', '+pattern;
  const pay=money(rate)+' per hour at the base rate';
  const gross=+(hours*rate).toFixed(2);
  const example='For a full turn at the base rate, '+Number(hours.toFixed(2))+' hours × '+money(rate)+' gives '+money(gross)+' before deductions.';
  const sheet='Duty sheet   ·   '+shift+'\n\n'+exercise+'\n\nPay example\n'+example+' Check the hours actually worked and any local pay agreement before using that figure.';
  const extra=[sheet];
  const takeaways=[job.label+' · '+shift+' · '+pay+'.'];
  if(['baker','banker','smcashier','barista','postie'].includes(key)){
    extra.push('Reading a short payslip\n\nSuppose only £50 of the '+money(gross)+' due arrives today. Enter £50 as paid and '+money(gross-50)+' as outstanding. At '+Math.round(INCOME_TAX*100)+'% the tax on this payment is '+money(50*INCOME_TAX)+'. Household costs still have to come out.\n\nKeep the name of the original employer against the unpaid part. A change of job leaves that claim with the same employer. When arrears come through, record the payment against the old entry.');
    takeaways.push('The original employer owes any shortfall after a change of job. Tax is deducted from wages as they are paid.');
  }
  return {extra,takeaways};
}
