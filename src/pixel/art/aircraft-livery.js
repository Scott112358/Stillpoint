import { signLetters } from './sign-letters.js';
// aircraft-livery.js: ramps, liveries, fin logos and the 3×5 title font for the airliner (aircraft-jet.js).
// Three fictional British regional airlines, one per apron stand. Every colour is a 5-step ramp (dark → light);
// tone 3 is a lit top surface, 2 a side in daylight, 0–1 shade, 4 the sun-catching highlight.
import { RAMP } from './palette.js';
import { C } from './people-px.js';

const R = (a) => a.map(C);
export const RAMPS = {
  paper: R(['#7a7488', '#a8a1aa', '#d0c9c0', '#eee7da', '#fffaf0']),
  cream: R(['#8a7a68', RAMP.cream[1], RAMP.cream[2], RAMP.cream[3], RAMP.cream[4]]),
  wing: R(['#5d6375', '#878d9b', '#adb3bb', '#cfd3d6', '#eceee8']),
  lead: R(['#5d656f', '#8a939d', '#aeb6bd', '#d3d9dc', '#f4f6f2']),           // bare-metal leading edge, intake lip
  metal: R(RAMP.metal),
  ink: R(['#0d1016', RAMP.ink[0], RAMP.ink[1], RAMP.ink[2], '#565c70']),
  glass: R(['#121a26', RAMP.glass[0], RAMP.glass[1], RAMP.glass[2], RAMP.glass[3]]),
  teal: R(RAMP.teal), navy: R(RAMP.navy), gold: R(RAMP.gold), rust: R(RAMP.rust), slate: R(RAMP.slate),
  terra: R(RAMP.terracotta), stone: R(RAMP.stone),
};

// crown / cheatline / pinstripe / belly / fin / logo colours / cowls / tailplane / title / nose cone
export const LIVERIES = [
  { name: 'MERROWBY AIR', crown: 'paper', cheat: 'teal', pin: 'gold', belly: 'slate', fin: 'teal', cowl: 'teal', stab: 'paper', title: 'teal', nose: 'paper', logo: 'sun', l1: 'gold', l2: 'paper', cap: 'gold' },
  { name: 'KITTIWAKE', crown: 'paper', cheat: 'rust', pin: 'ink', belly: 'stone', fin: 'rust', cowl: 'rust', stab: 'paper', title: 'ink', nose: 'stone', logo: 'gull', l1: 'paper', l2: 'ink', cap: 'ink' },
  { name: 'GANNET', crown: 'cream', cheat: 'navy', pin: 'gold', belly: 'navy', fin: 'navy', cowl: 'navy', stab: 'cream', title: 'navy', nose: 'cream', logo: 'star', l1: 'gold', l2: 'cream', cap: 'gold' },
];

// Fin logo. f = px forward of the logo centre (nose-ward, so birds fly forward on both sides), u = px up.
// Returns null (fin colour) | 'l1' | 'l2' | 'cap'.
export function logoAt(kind, f, u) {
  if (kind === 'sun') {                       // a setting sun over three waves
    const r = Math.hypot(f, u - 2);
    if (u <= -9 && u >= -13 && Math.abs(Math.sin((f + 3) * 0.32) * 1.6 - (u + 11)) < 1.2 && Math.abs(f) < 19) return 'l2';
    if (r < 15 && u > 2) return 'l1';
    if (r < 15 && u <= 2 && u > -8) { const b = Math.floor((2 - u) / 2.5); return (b & 1) ? null : 'l1'; }
    return null;
  }
  if (kind === 'gull') {                      // a kittiwake gliding: two arched wings, a small head
    const af = Math.abs(f + 1), g = -0.045 * (af - 11) * (af - 11) + 5;
    if (af < 22 && u < g + 1.6 && u > g - 1.6 - (af < 8 ? 1 : 0)) return af > 18 ? 'l2' : 'l1';
    if (Math.hypot(f - 3, u + 1.5) < 2.6) return 'l1';
    if (f > 5 && f < 8 && Math.abs(u + 1.5) < 0.8) return 'cap';
    return null;
  }
  // 'star': a gold four-point compass star with a sea line beneath
  const s = Math.sqrt(Math.abs(f) / 1.15) + Math.sqrt(Math.abs(u - 1));
  if (s < 3.6) return 'l1';
  if (u < -14 && u > -17) return 'l2';
  return null;
}

// 3×5 font (M and W are 5 wide). '#' = ink.
const G = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], I: ['#', '#', '#', '#', '#'], K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'], O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'], T: ['###', '.#.', '.#.', '.#.', '.#.'], W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], ' ': ['..', '..', '..', '..', '..'],
};
// rasterised title: { w, at(col,row) -> bool }
const tcache = new Map();
export function title(text) {
  const sign=signLetters(text,116);
  if(sign){
    const ink=new Uint8Array(116*5);
    const target={set(x,y){if(x>=0&&x<116&&y>=0&&y<5)ink[y*116+x]=1;},
      rect(x,y,w,h){for(let i=0;i<w;i++)for(let j=0;j<h;j++)this.set(x+i,y+j);}};
    sign(target,58,0,'#ffffff');
    return {w:116,at:(c,r)=>c>=0&&c<116&&r>=0&&r<5&&ink[r*116+c]};
  }
  let t = tcache.get(text); if (t) return t;
  const cols = [];
  for (const ch of text) { const g = G[ch] || G[' ']; for (let c = 0; c < g[0].length; c++) cols.push(g.map((r) => r[c] === '#')); cols.push([false, false, false, false, false]); }
  t = { w: cols.length - 1, at: (c, r) => c >= 0 && c < cols.length && r >= 0 && r < 5 && cols[c][r] };
  tcache.set(text, t); return t;
}
