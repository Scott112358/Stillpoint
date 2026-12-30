// Reading room texts for a class, a study group or independent study.
// The figures are exercises. They never refer to a particular resident's balance.
export const textbooks=[
  {
    key:'text_pay',title:'Understanding Your Payslip',author:'Merrowby Workers’ Education Circle',category:'politics',
    tags:['wages','income tax','money','payroll','hours','living costs','deductions','arrears','pay rise','economy','maths'],
    blurb:'Calculate gross pay, deductions and arrears from a bakery timesheet and check a proposed pay rise.',
    pages:[
      '1   Gross pay\n\nMultiply the paid hours by the agreed hourly rate. Use the current rate at the workplace. A handbook may give an older figure if staff have negotiated an increase or the council has changed the minimum wage.\n\nExample. A baker works from 05.00 to 13.00 at £12.50 per hour. For eight paid hours, the gross wage is 8 × £12.50 = £100. Enter that amount in the column headed “due”. Enter the money actually received in a second column.',
      '2   Deductions\n\nFor a £100 payment in Merrowby, the income tax deduction is 18%, or £18. Net pay is £82. Regular living costs take 40% of that £82, which comes to £32.80. The amount remaining from the payment is £49.20 before further household bills and purchases.\n\nCheck the sum. £18 + £32.80 + £49.20 = £100. The first two amounts pass into the reserve. Keep both entries when comparing the payslip with your balance.',
      '3   If the employer pays only part\n\nA baker earns £100 but receives £60. The outstanding claim is £40. Calculate tax on £60. After £10.80 tax, £49.20 remains. Living costs take £19.68, leaving £29.52.\n\nKeep the £40 in a separate column until it is paid. When the balance arrives, deductions apply to that payment. If the baker has changed jobs in the meantime, the original employer still owes the balance.',
      '4   Comparing a raise with a one-off payment\n\nAt a base rate of £12.50 an hour, ten percentage points of base pay add £1.25 per hour. With eight paid hours that is £10 extra gross for each turn. After four such turns the gross increase totals £40. A one-off £40 payment reaches the same figure once.\n\nFor a fair comparison, state the number of turns you expect to work and check whether a wage floor already covers some of the proposed increase.',
      '5   Check your figures\n\nFor a £100 shift the baker receives £75 today. Find the tax, the regular living costs, the amount left and the balance still owed.\n\nAnswers\nTax on £75 is £13.50. Net pay is £61.50. Living costs are £24.60. The payment leaves £36.90 and the baker has a £25 claim. Only the £36.90 is available from that shift today.'
    ],
    lesson:'Gross wages are hours worked times the current rate. In Merrowby, 18% tax comes off the payment and regular living costs take 40% of the remainder.',
    takeaways:['The original employer still owes any arrears after a worker changes jobs.','A pay rise calculated from base pay may overlap a wage floor. Compare it with current pay.','A £100 payment leaves £49.20 before further household bills and purchases.']
  },
  {
    key:'text_time',title:'Timetables and Shift Arithmetic',author:'Merrowby Academy',category:'science',
    tags:['arithmetic','maths','math','time','night shifts','rota','staffing','bus','work','timetables','school'],
    blurb:'Work out overlaps, overnight hours and staffing gaps using the No. 7 bus and the fire station watches.',
    pages:[
      '1   Hours and minutes\n\nThe early turn on the No. 7 starts at 05.45 and ends at 14.30. Count fifteen minutes to six, then eight hours to two, then half an hour. The total is eight hours and forty-five minutes.\n\nTo use this figure in a wage calculation, divide the minutes by sixty. Forty-five minutes is 0.75 of an hour, so the shift lasts 8.75 hours. Writing 8.45 hours would give you eight hours and twenty-seven minutes.',
      '2   Overlap\n\nThe late driver starts at 14.15. To find the common time, use the later starting time and the earlier finishing time. Both drivers are on the rota from 14.15 to 14.30, an overlap of fifteen minutes.\n\nIf the first driver has ten minutes of work left away from the second driver, only five minutes remain for a conversation. The rota shows the upper limit of the time they can spend together.',
      '3   Crossing midnight\n\nThe night watch at Merrowby Fire Station runs from 18.00 to 08.00 the next morning. Split it at midnight. Six hours fall on the first date and eight on the second. Write fourteen hours against the watch that began on the first date.\n\nFor a weekly total, use the same convention at both ends of the week. Count each turn exactly once.',
      '4   A staffing problem\n\nTwo firefighters are required for a fourteen-hour watch. The requirement is 28 hours of work. Suppose one firefighter covers all fourteen hours and a second arrives at 20.00. Which interval lacks cover?\n\nAnswer. Between 18.00 and 20.00 only one is present. A longer turn tomorrow cannot fill those two hours. For each handover compare the names on duty immediately before and after it.'
    ],
    lesson:'Divide minutes by sixty before multiplying hours by a rate. Count an overnight watch from its starting day.',
    takeaways:['The No. 7 drivers’ scheduled overlap is 14.15 to 14.30.','Covering a fourteen-hour watch with two firefighters takes 28 staff hours, with both present throughout.']
  },
  {
    key:'text_sources',title:'Checking a Local Story',author:'The Merrowby Reading Room',category:'local',
    tags:['reporting','journalism','newspaper','local history','rumours','writing','research','interviews','evidence','community'],
    blurb:'Trace a report to its source, compare independent accounts and write a correction for a village newspaper.',
    pages:[
      '1   Write the claim precisely\n\nConsider the statement “The bakery has closed.” It might mean the blind was down when somebody passed, the shop shut early for the day, or the business has ceased trading. Each possibility requires different evidence.\n\nBegin with the narrowest question. On which date and at what time was the entrance shut? Record the answer and the name of the person who saw it.',
      '2   Count independent sources\n\nA customer tells a neighbour, who repeats the news to two friends. Four people now have an account, but all four accounts depend on one observation. Draw a line from each speaker to the person they heard it from. Count how many lines end at separate first-hand observations.\n\nAsk a second witness what they saw before describing what the first person said.',
      '3   Compare the records\n\nA notice gives an intended opening time. A receipt records a sale. A dated photograph records how the shop looked at that moment. Each answers a different question.\n\nIn this exercise a photograph shows the blind down at six and a receipt records a loaf sold at seven. Rise normally opens at half past six. Both sources fit an ordinary morning. Neither establishes that a business has closed for good.',
      '4   Print a correction\n\nName the original claim, identify what was wrong and give the corrected account. Put the date beside it. If some part is still disputed, say which part and who is in a position to settle it.\n\nExample. “In Monday’s edition we said Rise had stopped trading. Our photograph was taken before opening time. We have since seen a receipt for bread sold there that morning. We withdraw the claim.”',
      '5   From an article to a book\n\nFor a local history, preserve the sequence of reports and corrections. Credit the people who gave permission to be quoted. Label a recollection as a recollection. In a memoir you can describe the effect a rumour had on you even if the rumour later proved false.\n\nGive the lending desk a sentence about the question your book examines. A later reader searching for the bakery should be able to find both the first account and the correction.'
    ],
    lesson:'Trace reports back to first-hand observations before treating repeated news as independent confirmation.',
    takeaways:['A shop notice gives intended hours. A receipt documents an actual sale.','A correction should identify the original claim, the new evidence and what remains uncertain.','Distinguish recollection from verified events when writing local history.']
  }
];
