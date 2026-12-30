// The first three readings come from player stats. The others are wellbeing records.
export const needs = [
  { key:'energy', name:'Energy', low:'TIRED', colour:'#e9c98f',
    path:'M13 2L4 14h6l-1 8 9-12h-6z' },
  { key:'hunger', name:'Food', low:'HUNGRY', colour:'#ffac7c',
    path:'M7 2v7a3 3 0 0 0 2 2.8V22h2V11.8A3 3 0 0 0 13 9V2h-1.5v5h-1V2h-1v5h-1V2zM17 2c-1.7 1.2-2.5 3.5-2.5 6.5V13H17v9h1.5V2z' },
  { key:'mood', name:'Mood', low:'LOW', colour:'#cbb7ff',
    path:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 8a1.4 1.4 0 1 0 .01 0M15.5 8a1.4 1.4 0 1 0 .01 0M6 13q6 12 12 0h-2q-4 7-8 0z' },
  { key:'health', name:'Health', low:'UNWELL', colour:'#ff9f99', wellbeing:true,
    path:'M12 21s-7.5-4.6-9.3-9.2C1.4 8.3 3.6 5 6.8 5c1.9 0 3.5 1 5.2 3 1.7-2 3.3-3 5.2-3 3.2 0 5.4 3.3 4.1 6.8C19.5 16.4 12 21 12 21z' },
  { key:'water', name:'Water', low:'THIRSTY', colour:'#90dce3', wellbeing:true,
    path:'M12 1C9 6 4 10 4 15a8 8 0 0 0 16 0C20 10 15 6 12 1M7 14h2q0 3 3 3v2q-5 0-5-5' },
  { key:'cleanliness', name:'Cleanliness', short:'Clean', low:'WASH', colour:'#afd9b5', wellbeing:true,
    path:'M10 3Q11 11 19 12Q11 13 10 22Q9 13 1 12Q9 11 10 3M18 0Q19 5 23 5Q19 6 18 10Q17 6 13 5Q17 5 18 0M19 15l1 3 3 1-3 1-1 3-1-3-3-1 3-1z' },
];

export function needLevel(need, stats, status) {
  const value = (need.wellbeing ? status : stats)?.[need.key];
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
}
