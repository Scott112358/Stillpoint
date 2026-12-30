import { villageHTML } from '../core/village-name.js';
import { esc } from './phone-kit.js';

// The same print is generated on every viewing. Only numeric seeds and hex inks
// enter this drawing, never SVG or instructions supplied by a publisher.
export function harbour(art = {}) {
  let seed = Number(art.seed) >>> 0;
  const next = n => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) >>> 8) % n;
  const inks = ['#193746','#437e87','#ed916e','#f8dda7'].map((ink,i) =>
    /^#[0-9a-f]{6}$/i.test(String(art.palette?.[i])) ? String(art.palette[i]) : ink);
  const [ink, sea, red, sun] = inks;
  const x = 22 + next(67), y = 17 + next(15), boat = 28 + next(65);
  let svg = `<svg viewBox="0 0 120 88" role="img" aria-label="Boats beneath the lighthouse on ${villageHTML()} harbour" shape-rendering="crispEdges">`;
  const rect = (x,y,w,h,c) => svg += '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>';
  const path = (d,c) => svg += '<path d="'+d+'" fill="'+c+'"/>';
  rect(0,0,120,88,red);
  svg += '<circle cx="'+x+'" cy="'+y+'" r="'+(10+next(7))+'" fill="'+sun+'"/>';
  for(let i=0;i<11;i++)rect(next(120),next(36),3+next(20),1,sun);
  for(let i=0;i<6;i++)path('M'+next(114)+' '+(6+next(28))+'l3 1 3-1-3 3z',ink);
  path('M0 31l12 2 8 5 15-2 19 9 32-6 14-9 20 6v20H0Z',sea);
  rect(0,47,120,41,sea);
  rect(0,46,120,1,sun);
  for(let i=0;i<96;i++)rect(next(120),48+next(40),1+next(10),1,i%3?ink:red);
  for(let i=0;i<24;i++)rect(x-9+next(17),48+next(40),1+next(7),1,sun);
  path('M0 41L34 48 41 53 59 56 53 61H0Z',ink);
  for(let i=0;i<5;i++){
    const a = 9*i, b = 30+next(8)+i*2;
    rect(a,b,8,53-b,i%2?red:sun);
    path('M'+a+' '+b+'l4-5 5 5z',ink);
    rect(a+2,b+2,2,3,ink);rect(a+5,b+2,2,3,ink);rect(a+2,b+7,2,53-b-7,ink);
  }
  path('M120 35L106 38 99 43 89 44 83 49H120Z',ink);
  path('M100 42l3-23h6l3 23z',sun);
  rect(102,25,8,5,red);rect(101,34,10,5,red);rect(101,18,10,2,ink);
  rect(103,13,6,5,ink);rect(104,14,4,4,sun);path('M101 13l5-5 5 5z',ink);
  for (const [a,b] of [[boat,72],[next(90),83]]) {
    path('M'+a+' '+b+'h22l-5 5h-14z',ink);
    rect(a+9,b-20,1,20,ink);
    path('M'+(a+8)+' '+(b-17)+'v15h-8z',sun);
    path('M'+(a+11)+' '+(b-14)+'l8 12h-8z',red);
  }
  return svg+'</svg>';
}

const glyphs = {
  exchange:'M4 11v9h16v-9M3 8l2-4h14l2 4v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM9 20v-5h6v5',
  book:'M12 6Q8 3 3 5v14q5-2 9 1 4-3 9-1V5q-5-2-9 1v14',
  paper:'M5 20h13q3 0 3-3V7h-4M17 18V4H3v14q0 2 2 2M6 8h8M6 12h3m2 0h3M6 15h3m2 0h3',
  art:'M3 5h18v14H3zM3 17l6-6 4 4 3-3 5 5M16 9h.1',
  app:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
};
export const glyph = kind => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+esc(glyphs[kind] || glyphs.exchange)+'"/></svg>';


