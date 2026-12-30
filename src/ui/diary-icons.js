// Small stroke icons (24x24 viewBox) for diary items, one per kind, plus weather. No emoji font needed.
const P = {
  meet: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M17 10a2.5 2.5 0 100-5M17.5 14.7c2.2.4 3.5 2.2 3.5 5.3',
  fire: 'M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z',
  emergency: 'M6 18v-5a6 6 0 0112 0v5M4 18h16M12 3v2M3.5 7l1.5 1M20.5 7L19 8',
  shop: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 016 0v2',
  money: 'M15.5 7.5c-.5-1.5-1.8-2.3-3.2-2.3-2 0-3.3 1.4-3.3 3.3 0 1.2.5 2.3.5 3.5 0 1.3-.8 2.3-1.8 3H17.5M8 12.5h6.5',
  closed: 'M5 5h14v14H5zM9 9l6 6M15 9l-6 6',
  health: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5',
  town: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2',
  dream: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  rumour: 'M4 5h16v10H10l-4 4v-4H4z',
  stranger: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
  work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  misc: 'M20 4c-8 0-13 5-14 13l-2 3M20 4c0 8-5 13-13 13M9 14h5',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  rain: 'M7 14a4 4 0 010-8 5 5 0 019.6 1A3.5 3.5 0 0117 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3',
  fog: 'M5 9h14M3 13h18M6 17h12',
  storm: 'M7 13a4 4 0 010-8 5 5 0 019.6 1A3.5 3.5 0 0117 13zM12 13l-2 4h3l-2 4',
  pin: 'M12 21s6-5.6 6-10a6 6 0 10-12 0c0 4.4 6 10 6 10zM12 8.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  prev: 'M14 6l-6 6 6 6', next: 'M10 6l6 6-6 6',
};
export const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k] || P.misc}"/></svg>`;
export const wxIcon = (w) => icon(w === 'rain' ? 'rain' : w === 'fog' ? 'fog' : w === 'storm' ? 'storm' : 'sun');
