// Merrowby under glass. Plots are [column, row, street side, position, frontage, depth].
// Keep fronts facing the streets. Both the pixel painters and collision builders use these.
export const BLOCK_TYPES = [
  ['residential', 'station', 'market', 'infirmary'],
  ['residential', 'park', 'civic', 'residential'],
  ['residential', 'green', 'residential', 'harbour'],
];

export function plots(P) {
  return [
    P('home', 'home', 'Flat 3, Alma Terrace', 0, 2, 'S', 0.15, 16, 14, 11, { enterable: true, owner: 'player' }),
    P('cafe', 'cafe', 'Kettle & Crumb', 1, 2, 'S', 0.18, 18, 16, 9, { enterable: true }),
    P('bakery', 'shop', 'Rise Bakery', 1, 2, 'S', 0.96, 14, 14, 9, { enterable: true }),
    P('cornershop', 'shop', "Patel's Corner Shop", 0, 2, 'N', 0.9, 14, 14, 9, { enterable: true }),
    P('pub', 'pub', 'The Stopped Clock', 0, 1, 'E', 0.5, 22, 20, 10, { enterable: true }),
    P('bank', 'bank', 'Merrowby Savings Bank', 0, 0, 'W', 0.5, 30, 24, 12, { enterable: true }),
    P('office', 'office', 'Calder & Finch', 2, 2, 'W', 0.55, 18, 16, 10),
    P('townhall', 'civic', 'Village Hall & Clock Tower', 2, 1, 'W', 0.5, 34, 30, 18, { landmark: 'clocktower' }),
    P('police', 'police', 'Merrowby Police Station', 2, 0, 'E', 0.11, 30, 24, 12),
    P('hospital', 'hospital', 'St Agnes Hospital', 3, 0, 'S', 0.5, 50, 34, 16),
    P('library', 'civic', 'Merrowby Library', 2, 0, 'W', 0.11, 30, 26, 12, { enterable: true }),
    P('station', 'station', 'Merrowby Central', 1, 0, 'S', 0.5, 52, 30, 14, { landmark: 'station' }),
    P('market', 'shop', 'Covered Market', 2, 0, 'S', 0.5, 40, 28, 12, { enterable: true }),
    P('gym', 'shop', 'Ironworks Gym', 0, 1, 'W', 0.5, 24, 22, 10),
    P('nell_home', 'home', "Nell's flat, Rope Walk", 3, 1, 'N', 0.05, 16, 14, 10, { owner: 'nell' }),
    P('vet', 'shop', 'Harbour Vets', 2, 2, 'E', 0.5, 14, 14, 8),
    P('school', 'school', 'Merrowby Academy', 0, 0, 'E', 0.5, 40, 30, 12, { enterable: true }),
    P('church', 'church', "St Brendan's Church", 3, 1, 'W', 0.5, 24, 34, 14, { enterable: true }),
    P('firestation', 'fire', 'Merrowby Fire Station', 3, 1, 'N', 0.92, 26, 22, 10),
    P('arcade1','shop','Market Arcade · Unit 1',2,0,'S',1/56,12,14,8,{enterable:true,arcade:true}),
    P('arcade2','shop','Market Arcade · Unit 2',2,0,'S',55/56,12,14,8,{enterable:true,arcade:true}),
  ];
}

export function shops(P, sea) {
  return [
    P('newsagent', 'newsagent', 'Merrowby News', 1, 2, 'S', 0.59, 12, 13, 8.5),
    { id: 'chippy', type: 'chippy', name: 'The Golden Haddock', h: 5.2, x: -20, z: sea - 21, w: 12, d: 9, facing: 0, side: 'S', entrance: { x: -20, z: sea - 15.3 }, block: null },
    P('supermarket', 'supermarket', 'Tidemark Supermarket', 2, 2, 'N', 0.5, 32, 18, 7.6),
    P('boutique', 'clothes', 'Driftwood Clothing', 1, 2, 'N', 0.72, 14, 14, 9),
    P('outfitters', 'clothes', 'Quayside Outfitters', 0, 2, 'E', 0.5, 14, 14, 9),
    P('hospiceshop', 'charity', 'Merrowby Hospice Shop', 0, 1, 'S', 0.125, 12, 12, 8.5),
    P('lifeboatshop', 'charity', 'Harbour Lifeboat Shop', 2, 2, 'S', 0.5, 12, 16, 9),
  ];
}

// Anticlockwise service. Each stop sits on the inside kerb of the circuit.
export const BUS_ROUTE = ['I_0_1', 'I_4_1', 'I_4_3', 'I_0_3'];
export function stops(X, Z, kerb) {
  const stop = (id, name, x, z, road) => ({ id: 'stop_' + id, name, x, z, road });
  return [
    stop('highst', 'High Street', -39, Z[3] - kerb, 'Rx_1_3'),
    stop('ropewalk', 'Marina', X[4] - kerb, 90, 'Rz_4_2'),
    stop('police', 'Rope Walk', X[4] - kerb, 0, 'Rz_4_1'),
    stop('hospital', 'St Agnes', 132, Z[1] + kerb, 'Rx_3_1'),
    stop('market', 'Covered Market', 45, Z[1] + kerb, 'Rx_2_1'),
    stop('station', 'Station Road', -42, Z[1] + kerb, 'Rx_1_1'),
    stop('millane', 'Mill Lane', X[0] + kerb, 0, 'Rz_0_1'),
    stop('alma', 'Alma Terrace', X[0] + kerb, 95, 'Rz_0_2'),
  ];
}
