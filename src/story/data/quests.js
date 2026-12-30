// Quest text. Logic lives in arc.js / mystery.js / events/*.js.
// kind: main | mystery | side | moment
export const MAIN = [
  { id: 'prologue', kind: 'main', title: 'The Kerb', desc: 'A girl in headphones. A bus. Half a second.',
    steps: ['Look around', 'Go to her', 'Move her back to the kerb', 'Let time run again'] },
  { id: 'nell_cafe', kind: 'main', title: 'Kettle & Crumb', desc: 'She said she owed the universe a coffee. Kettle & Crumb opens at seven.',
    steps: ['Find Nell at Kettle & Crumb (7:00–17:00)', 'Talk to Nell at the café (7:00–17:00)'] },
  { id: 'nell_pub', kind: 'main', title: 'The Stopped Clock', desc: 'A drink with Nell at The Stopped Clock. Evenings, from six.',
    steps: ['Meet Nell at The Stopped Clock (18:00–23:30)', 'Talk to Nell at the pub (18:00–23:30)'] },
  { id: 'nell_pier', kind: 'main', title: 'Sunset, Pier', desc: 'Nell wants to walk to the end of the pier and watch the sun go down.',
    steps: ['Meet Nell on the pier (17:00–21:30)', 'Talk to Nell on the pier (17:00–21:30)'] },
  { id: 'nell_far', kind: 'main', title: 'Somewhere Else', desc: "Nell says you've been somewhere else lately. She's not wrong.",
    steps: ['Find Nell on the Promenade', 'Talk to Nell on the Promenade'] },
  { id: 'voice', kind: 'main', title: 'Her Voice', desc: "You can't remember her voice.",
    steps: ['Press play', 'Find Nell'] },
  { id: 'finale', kind: 'main', title: 'The Stillpoint', desc: 'Elias is waiting at the top of the clock tower. Bring the stillness with you.',
    steps: ['Pause, and go to the clock tower', 'Talk to Elias', 'Choose'] },
];

export const MYSTERY = [
  { id: 'chalk', kind: 'mystery', title: 'Someone Else', desc: 'Chalk that only exists while the world is stopped. Somebody else is in here with you.',
    steps: ['Read the chalk (only while paused)', 'Follow the marks: The Stopped Clock', 'Mill Pond Park', 'Merrowby Savings Bank', 'Merrowby Library', 'Clock Square'] },
  { id: 'watchmaker', kind: 'mystery', title: 'The Watchmaker', desc: 'Elias Venn. The town thinks he is a waxwork. He only moves when you stop the world.',
    steps: ['Visit Elias while paused', 'Visit again (after Kettle & Crumb)', 'Visit again (after The Stopped Clock)', 'Visit again (after the pier)'] },
];

// Side quests: one entry per event id (events/*.js). marker is set at runtime.
export const SIDE = {
  flowerpot: { title: 'Window Box', desc: 'A flowerpot is wobbling on a sill above the pavement.', steps: ['Stop it falling on anyone'] },
  bank: { title: 'Merrowby Savings', desc: 'The bank alarm is going. Two men in balaclavas are running out with a holdall.', steps: ['Take the bag (while paused)', 'Leave it at the police station'] },
  biscuit: { title: 'Biscuit', desc: 'Maisie has lost her dog. Small, tan, answers to Biscuit, and to crisps.', steps: ['Find Biscuit', 'Bring him back to Maisie'] },
  roofcat: { title: 'Pumpkin on the Roof', desc: "Mr Patel's cat is on the roof of the corner shop and has opinions about it.", steps: ['Get Pumpkin down (you will need a lot of time)', 'Give her back to Mr Patel'] },
  pickpocket: { title: 'Light Fingers', desc: 'Someone at the station is having a very good morning at someone else’s expense.', steps: ['Take the purse back', 'Slip it back into her bag'] },
  flight: { title: 'The Boat Train', desc: 'A dad at the station has lost the passports. The boat train leaves in a minute.', steps: ['Find the passports', 'Get them back to him'] },
  quiz: { title: 'Pub Quiz', desc: 'Derek runs the quiz at The Stopped Clock. Score four out of five to earn a pie voucher at the bar.', steps: ['Join the quiz', 'Answer five questions'] },
  proposal: { title: 'The Ring', desc: 'Someone is about to propose on the pier. Butterfingers.', steps: ['Catch the ring', 'Give it back'] },
  fire: { title: 'Rise Bakery', desc: 'Smoke is pouring out of Rise Bakery. People are still inside.', steps: ['Carry everyone out (while paused)'] },
  pram: { title: 'Runaway', desc: 'A pram is rolling down the hill toward the road.', steps: ['Stop the pram', 'Bring it back'] },
  comeback: { title: 'The Comeback', desc: 'A van driver has opinions about your walking.', steps: ['Think of something to say'] },
  busker: { title: 'One Chord', desc: 'A busker in Clock Square is playing something lovely.', steps: ['Listen'] },
  wedding: { title: 'Confetti', desc: 'A wedding party is spilling out of the Village Hall.', steps: ['Be there for it'] },
  football: { title: 'Last Minute', desc: 'Jumpers for goalposts in Mill Pond Park. Next goal wins.', steps: ['Watch the shot'] },
};
