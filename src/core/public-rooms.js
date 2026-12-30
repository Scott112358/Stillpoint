import { clinicalDesks, hospitalAisles, hospitalWorker } from './hospital-plan.js';
// Shared plan in local metres, front door on +z. The solid fittings and the cutaway use the
// same coordinates. All work points are for scheduled residents, never synthetic occupants.
export function annexType(b) {
  if (b.kind !== 'civic' || b.placeId) return null;
  if (b.blockType === 'infirmary') return b.minX < 130 ? 'ward' : 'physio';
  if (b.blockType === 'station') return b.minX < -70 ? 'parcels' : b.minX < -50 ? 'mess' : b.minX < -37 ? 'signals' : 'stores';
  return null;
}
export function patientBed(ctx, id) {
  const beds = ctx.world?.interiors?.hospital?.beds;
  const patients = ctx.npcs?.list?.filter(n => n.life?.hospital && !n.despawned);
  const index = patients?.findIndex(n => n.id === id) ?? -1;
  if (!beds || index < 0) return null;
  if (index < beds.length) return beds[index];
  const p = ctx.layout.place('hospital'), extra = index - beds.length;
  if (extra >= 12) return null;
  return { x: p.x - p.w / 2 + 8 + (extra % 3 - 1) * 4.2,
    z: p.z - p.d / 2 - 13 - 10 + Math.floor(extra / 3) * 5, y: ctx.layout.KERB_H + 0.55, place: 'ward' };
}

const navy = '#354766', clay = '#934f39', honey = '#ab794e', sage = '#41756b', blue = '#417da1';
const files = ['#9d5244', '#d8b981', '#e9dec4', '#537678', '#4e6280'];
const meds = ['#dbece3', '#f6f2de', '#6699b9', '#4f9981', '#f2c988'];

export function publicRoom(id, I) {
  const { hw: X, hd: Z } = I;
  const at = (kind, x, z, w, d, px = {}) => I.at(kind, x, z, w, d, px);
  const chair = (x, z, rot = Math.PI, col = navy, tag) => at('chair', x, z, 0.48, 0.48, { col, rot, tag });
  const desk = (x, z, tag, col = honey) => {
    at('workstation', x, z, 1.85, 0.85, { col, h: 0.74, sideways: id === 'police' || id === 'office' });
    chair(x, z + 0.88, Math.PI, navy, tag);
  };
  const stand = (x, z, tag, rot = 0) => I.work?.(x, z, rot, tag);
  const multi = (x, z, count, col, tag) => {
    for (let k = 0; k < count; k++) chair(x + 0.86 * k, z, Math.PI, col, tag);
  };
  const bench = (x, z, col) => at('bench', x, z, 3.4, 0.6, { col, rot: Math.PI });
  const print = (x, z) => at('copier', x, z, 1.1, 0.85);
  const tea = (x, z) => at('cabinet', x, z, 2.5, 0.8, { col: sage, top: '#dcd4bb', deco: id === 'office' ? ['kettle'] : ['sink', 'kettle'], h: 0.9 });
  const plant = (x, z) => at('plant', x, z, 0.52, 0.52);
  const screen = (x, z, col, tag) => {
    at('counter', x, z, 3.5, 0.9, { col, top: '#d9cfb0', deco: id === 'police' || id === 'office' ? ['monitor'] : ['monitor', 'papers'] });
    stand(x, z - 1.1, tag);
  };
  const meeting = (x, z, col, count = 3) => {
    at('table', x, z, count * 1.2, 1.35, { col, deco: 'papers' });
    for (let i = 0; i < count; i++) for (const side of [-1, 1]) chair(x + (i - (count - 1) / 2) * 1.15, z + side * 1.13, side === -1 ? 0 : Math.PI);
  };
  const divider = (x, lo, hi, gap) => I.part(x - 0.12, lo, x + 0.12, hi,
    gap == null ? [] : [[x - 0.12, gap - 1, x + 0.12, gap + 1]], { frame: true });
  const screenWall = (x0, x1, z) => I.part(x0, z - 0.12, x1, z + 0.12);
  const style = (floor, col, accent) => {
    I.style.inner = '#ede4ce'; I.style.dado = accent;
    I.floor(floor, col);
  };
  const ward = (x, z, count, step) => {
    for (let i = 0; i < count; i++) {
      const u = x + step * i;
      at('clinic', u, z, 1.15, 2.15, { blanket: i % 2 ? '#b9ded1' : '#aacddd', h: 0.55 });
      at('monitorCart', u + 1.3, z - 0.52, 0.8, 0.7);
      stand(u + 1.3, z + 1.22, 'nursing', -Math.PI / 2);
    }
  };
  switch (id) {
    case 'ward':
      style('lino', '#d6e4da', sage);
      for (const z of [-10, -5, 0, 5]) ward(-4.2, z, 3, 4.2);
      screen(-3, 9.3, blue, 'nursing'); desk(4, 9, 'medical'); plant(-6, 11);
      I.wall('board', 0, 5, { title: 'WEST WARD' });
      break;
    case 'physio':
      style('wood', '#bc9568', sage);
      I.floor('lino', '#bed1c4', [-X, 6.5, X, Z]);
      I.wall('board', 0, 6, { title: 'PHYSIOTHERAPY' });
      for (const x of [-5, -2, 2, 5]) {
        at('bike', x, -10, 1, 1.8); at('mat', x, -6, 1.4, 2.6, { col: blue });
        at('exam', x, 0, 1.2, 2); at('armchair', x, 3, 1, 1, { col: sage });
      }
      at('cooler', -6.5, 5, 0.8, 0.8); screen(-4, 9, sage, 'medical'); multi(2, 9, 5, blue);
      break;
    case 'mess':
      style('wood', '#a87a57', clay);
      tea(-4, -Z + 1); at('fridge', -6.6, -Z + 1, 1, 1);
      at('lockers', 3, -Z + 1, 6, 0.8);
      for (const x of [-4, 4]) { meeting(x, -1, honey); at('sofa', x, 5, 3, 0.9, { col: sage, rot: Math.PI }); }
      I.wall('board', 0, 7, { title: 'REST ROOM' });
      break;
    case 'signals':
      style('carpet', '#687780', navy);
      I.wall('board', 0, 7, { title: 'SIGNAL BOX' });
      at('departures', 0, -Z + 1, 7, 0.8);
      for (const z of [-3, 1]) for (const x of [-3.5, 0, 3.5]) desk(x, z, 'rail');
      at('shelf', -X + 1, -.5, 0.8, 6, { items: files }); print(X - 1, 1.5);
      // Public viewing gallery in front of the control desks.
      at('grille', 0, 3.35, 2 * X - .6, .18, { h: 2.2, gateX:4.5 });
      at('noticeboard', 0, 3.8, 4, .4);
      break;
    case 'stores':
    case 'parcels': {
      const post = id === 'parcels', trim = post ? '#aa3b30' : '#256493';
      style(post ? 'concrete' : 'tile', post ? '#b0a692' : '#b8c9ce', trim);
      I.wall('board', 0, 6, { title: post ? 'PARCEL OFFICE' : 'LEFT LUGGAGE' });
      I.rug(-1.3, Z - 2.5, 1.3, Z - .5, trim, '#f5cf86');
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const group = (side > 0 ? 1 : 0) + i * 2;
          at(post ? 'mailRack' : 'lockerBank', side * X / 2, -Z + 2.1 + i * 2.64, X - 2, .85, { group, h: 1.95 });
        }
        for (let x = 2; x < X - 2; x += 2)
          at(post ? 'parcel' : 'suitcase', side * x, .6, 1.4, 1.15, { colour: 2 + side * x / 2 });
      }
      screen(-X / 2, Z - 3, trim, 'rail'); at('scales', X / 2, Z - 3, 0.8, 0.8);
      if (!post) at('lockers', X - 0.9, 3.6, 0.7, 4, { col: trim });
      else print(X - 2, 3.5);
      break;
    }
    case 'office':
      style('carpet', '#71808d', navy);
      I.floor('wood', '#ae8153', [-X, 2, X, Z]);
      I.rug(-1.2, 2.2, 1.2, Z - 0.45, navy, '#ddbf83');
      divider(2, -Z, 2, -1.5); screenWall(2, X, 2);
      for (const z of [-5.5, -2.5, 0.5]) for (const x of [-6.8, -3.6, -0.4]) desk(x, z, 'office');
      for (const x of [-6, -2, 5.3]) at('books', x, -Z + 0.8, 3.7, 0.68);
      meeting(5.5, -3, honey, 3); at('noticeboard', 5.3, 1, 3, 0.45);
      screen(-4, 4.7, navy, 'office'); print(-7.7, 3.5); tea(6.6, 3);
      at('sofa', 5.6, 5.8, 2.85, 0.86, { col: sage, rot: Math.PI });
      plant(-7, 6.7); plant(8, 6.7);
      break;
    case 'police':
      style('lino', '#b7c7cb', navy);
      I.floor('carpet', '#697e8d', [-X, -Z, X, 1.5]);
      I.floor('flags', '#cbbea1', [-X, 7, X, Z]);
      for (const side of [-1, 1]) {
        divider(side * 6.5, -Z, 1.5, -2.5);
        screenWall(side * 6.5, side * X, 1.5);
        for (const z of [-8.6, -4.6, -0.5]) desk(side * 3.4, z, 'police', '#81909a');
        if (side < 0) at('lockers', -10.8, -10.9, 5.6, 0.8, { col: navy });
        for (const x of [3.6, 7.4]) screen(x * side, 6.6, navy, 'police');
        bench(side * 5.4, 9.4, navy);
        plant(side * 13.8, 10.5);
      }
      at('noticeboard', 0, -11, 4.8, 0.5);
      meeting(-10.6, -5, honey); at('noticeboard', -10.6, -0.1, 3.8, 0.5);
      // Three single cells opening onto the custody corridor, facing south in world space.
      for (const z of [-9.55, -5.25, -0.95]) {
        I.floor('tile', '#b7b9b1', [9.15, z - 2.15, X, z + 2.15]);
        at('bed', 13.2, z - 1, 2.15, 1, { blanket: '#849aa4' });
        at('basin', 14, z + 1.2, 0.65, 0.55);
        at('grille', 9.15, z, 0.18, 4.25, { h: 2.2 });
        if (z < -1) screenWall(9.15, X, z + 2.15);
        I.cell?.(11, z);
      }
      at('cooler', 12.5, 8.4, 0.9, 0.75);
      at('shelf', -13.8, 4.9, 0.7, 4.6, { items: files }); print(-11, 3.3);
      break;
    case 'hospital':
      style('lino', '#dee6d9', sage);
      I.floor('tile', '#bcdada', [-X, -Z, X, -3]);
      I.floor('tile', '#b5d2dc', [-1.6, -Z, 1.6, Z]);
      I.floor('tile', '#b5d2dc', [-X, -2.7, X, 0.3]);
      I.floor('tile','#cadaeb',[-6.1,8.7,-1.45,14.8]);
      I.floor('tile','#c2e1d5',[2.3,4.1,9.5,10.3]);
      I.wall('board', 0, 6, { title: 'ST AGNES', lines: ['WARD A   WARD B'], bg: sage, h: 1.7 });
      for(const key of clinicalDesks){
        const person=hospitalWorker(key);
        const x=person.x-135,z=person.z+73;
        at('counter',x,z+1.1,3.7,.9,{col:key==='triage'?sage:blue,top:'#edf1e5',deco:['monitor','papers']});
      }
      plant(-5.9,11);plant(-1.25,10.8);
      at('shelf',-4.2,8.55,3.8,.65,{items:files,h:1.15});
      at('counter',-10,8,3.4,.9,{col:sage,top:'#e1d7c8',deco:['monitor','papers']});
      stand(-10,6.9,'nursing');
      at('basin',8.6,5.2,.7,.6);
      at('monitorCart',3.2,5.6,.8,.7);
      at('exam',6,5.1,2.4,1);
      divider(2.35,4,8.5);
      divider(9.5,4,9.5);
      screenWall(2.35,9.5,4);
      screenWall(2.35,4,9.9);
      screenWall(7.6,9.5,9.9);
      at('chair',8.6,9,.48,.48,{col:sage,rot:Math.PI,tag:'triage'});
      for (const side of [-1, 1]) {
        const cx = side * 13;
        const aisle=hospitalAisles[side<0?0:1];
        I.floor('tile','#abd4d6',[aisle-1.4,-Z,aisle+1.4,-2.7]);
        const beds=side<0?[-23.1,-20,-14.5,-10.35,-6.2]:[4,8,12,19.1,22.65];
        for (const z of [-13.5, -7.5])for(const x of beds)ward(x,z,1,0);
        for (const x of beds.slice(0,-1))divider(x+2,-16.5,-12);
        screenWall(cx-11.8,aisle-1.6,-3.5);screenWall(aisle+1.6,cx+11.8,-3.5);
        at('basin', cx - 10.8, -4.8, 0.65, 0.5);
        at('shelf', cx + 7, -4.35, 4.3, 0.65, { items: meds, h: 1.38 });
        I.wall('window', cx, 4);
        divider(side * 14, 0.5, Z, 6.5);
        at('exam', side * 19, 3, 2.4, 1);
        stand(side * 19, 4.1, 'medical', Math.PI);
        at('monitorCart', side * 21.2, 3, 0.8, 0.7); at('basin', side * 23, 2, 0.65, 0.5);
        desk(side * 21, 7, 'medical', '#87a8b6');
        at('shelf', side * 23.8, 8, 0.7, 6, { items: meds });
        screenWall(side * 14, side * 21, 10.5);
        at('cabinet', side * 19.2, 14, 6, 0.9, { col: sage, top: '#eaf3ef', deco: 'sink' });
        // Keep the opening under TRIAGE clear from reception. Bring the
        // east bank of seats forward, leaving a direct walk to the nurse.
        for (const z of (side<0?[11.7,13.7]:[13.7,15.7]))
          for (const x of side<0?[8,11.5]:[5.5,10]) multi(side*x-1.29,z,4,blue,'waiting');
        at('cooler', side * 12.5, 15, 0.8, 0.65); plant(side<0?-3.8:3.1,15.5);
        desk(side * 6.5, 2, 'medical'); desk(side * 10.2, 2, 'nursing');
      }
      break;
    case 'station':
      style('flags', '#c7bca9', '#722e33');
      I.floor('check', '#d7bf9c', [-X, -Z, X, -6]);
      I.floor('tile', '#ae8470', [-1.6, -Z, 1.6, Z]);
      I.wall('board', -10, 8, { title: 'MERROWBY CENTRAL', lines: ['PARCEL OFFICE'], bg: navy, h: 1.7 });
      I.wall('board', 10, 8, { title: 'WOODLAND TRAM', lines: ['NORTH EXIT'], bg: navy, h: 1.7 });
      for (const side of [-1, 1]) {
        I.wall('clock', side * 6, 1); I.wall('window', side * 17, 6);
        for (const x of [5, 9, 13]) {
          const pos = x * side;
          screen(pos, -8, '#883c37', 'rail');
          desk(pos, -12.6, 'rail');
          at('rope', pos, -4.6, 2.1, 0.25);
        }
        at('lockers', side * 20, -13.8, 7, 0.8, { col: sage });
        for (const x of [6, 12, 18]) for (const z of [2.5, 6, 9.5]) bench(x * side, z, honey);
        at('departures', side * 10, -1.4, 6.7, 0.7);
        for (const z of [0, 2, 4]) at('ticket', side * 24, z, 1.35, 1);
        at('noticeboard', side * 21, -6.5, 4.8, 0.4); plant(side * 22.5, 11);
        at('cooler', side * 23.5, 7.5, 0.7, 0.7);
        stand(side * 2.6, 1, 'rail'); plant(side * 4, 13);
      }
      return { shop: false, doorW: 3, gaps: [[-1.5,-Z,1.5,-Z+.3]] };
    case 'firestation':
      style('concrete', '#979692', clay);
      I.floor('concrete', '#c5bdab', [-X, 4, X, Z]);
      I.floor('lino', '#c8bea8', [6, -Z, X, 4]);
      I.part(-X, 3.8, X, 4, [[-1.5, 3.8, 1.5, 4]]);
      divider(6, -Z, 4, -1);
      for (const x of [-9.2, -3.4, 2.4]) {
        for (const s of [-1, 1]) I.floor('concrete', '#ecb85a', [x + s * 2.15 - 0.07, -7, x + s * 2.15 + 0.07, 10]);
        at('kitRack', x, -9.8, 3.9, 0.75);
        at('hose', x, -7.8, 1.6, 0.85);
        stand(x, -6.7, 'crew', Math.PI);
      }
      at('lockers', -12, -2, 0.7, 5.4, { col: clay });
      desk(9.4, -3.8, 'crew'); tea(11, 2.9);
      at('noticeboard', 11.5, -4.5, 1.6, 0.45);
      break;
  }
  return { shop: false, doorW: 3 };
}
