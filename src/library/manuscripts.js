// Local short editions of the eight stories a resident can work on in a
// notebook. Only writing-session totals go into the public author's note.
import { freeWindows } from '../lives/ambitions-plan.js';
import { isOpen } from '../npc/schedule.js';
import { walkHours } from './visits.js';

const stories = {
  'The Tide Clock': [
    'The clock above the fish counter had no numbers. It had a picture of a bicycle at the top, a pair of boots on the right and a boat at the bottom. At the end of each shift Ivy looked up to see how she was getting home.',
    'One Friday the hand came loose. Ivy took her bicycle out across the sands. Halfway home, she saw her father rowing towards her, his shirt buttoned all wrong. She had never seen him in such a hurry.',
    'They carried the bicycle between them, one wheel sticking out of either side of the boat. On Monday she put a little picture of her father on the clock. You could see him at every hour.'
  ],
  'Salt in the Mortar': [
    'Kit was eleven when the sea began to come through the dining room wall. A white line grew across the wallpaper, level with the tops of the chairs. Her gran fetched a pencil.',
    'Each winter they marked the highest point and put the year beside it. When Kit came home to sell the house, the paper was peeling. There were two dozen little dates and, at the very bottom, a name.',
    'She put the chairs back and stood on tiptoe. Of course. It was her own name. All those years the sea and Kit had been racing to see who could grow the fastest.'
  ],
  'Last Bus from Merrowby': [
    'The last bus out carried a woman with a folding ladder, a boy in a silver suit and a cake. The cake had paid full fare. Its owner had got off at the last stop to buy a paper and the driver had quite forgotten him.',
    'At the next stop they turned round. The woman got down and stood her ladder against the shelter. From the top she could see an open shop door and a man in a paper crown running down the hill.',
    'The boy opened the box. In the icing, a tiny silver astronaut stood on a white moon. “That’s me,” he said. And there was his grandad, just in time to light the sun.'
  ],
  'The Herring Girls': [
    'On the first day of the season three sisters came to pack the catch. The youngest brought a green suitcase. At the end of the day she opened it and turned the handle of a gramophone.',
    'The men on the quay laughed until the eldest took the foreman by the hands and showed him where to put his feet. By dusk the whole shed was dancing. Even the scales were jumping.',
    'That winter the shed came down. At the auction each sister bought a section of the floor. On Sundays they pushed the kitchen tables back, laid the boards together and sent somebody for the suitcase.'
  ],
  'A Pier in Winter': [
    'The winter job was to count the bolts under the pier. The summer job, it turned out, was to count the people going over it. Nell preferred the bolts. They stayed where you put them.',
    'In February, at the end of the third row, she found an extra one. A brass ring hung from it, and on the ring somebody had threaded a little key.',
    'It fitted the shutter of the ice cream kiosk. Inside, on a stool, lay a notebook in her predecessor’s hand. “Winter visitors,” it said. She wrote her name on the first line.'
  ],
  'What the Gulls Saw': [
    'From the roof it looked like a theft. First a man carried a red bench out of the park. Then he came back for a tree in a tub. By lunchtime he had taken the ducks as well.',
    'One gull followed him down the street. At the hospital he went round the back and pushed the bench through a gate. The tree went beside it. The ducks went straight for a shallow tin bath.',
    'A window opened on the first floor. An old lady in a blue dressing gown leaned out. “You’ve forgotten the gulls,” she said. The gull stepped forward.'
  ],
  'Brass and Bladderwrack': [
    'Once a year the village band marched down the slipway and played until the tide came in. The smallest member stood on a box. The tallest carried the drum.',
    'The year the drummer broke his ankle they put the drum on a little raft. At the first swell it drifted away, rolling gently, the beater bouncing on the skin.',
    'A fishing boat brought it back three days later, green with weed. The drummer listened carefully to the tapping of the loose ropes. “Keep that bit,” he said. “It’s better.”'
  ],
  'The Quiet Season': [
    'In October the landlady put a sign in the window. ONE ROOM LEFT. In fact all twelve were empty. She liked the thought of eleven other people upstairs.',
    'The first visitor wanted a quiet room. The second wanted one beside the stairs. Neither liked the idea of breakfast alone, so she put them at the same table.',
    'By Christmas the house was full. She took the sign down, turned it over and wrote on the back. ONE CHAIR LEFT. Then she carried a plate into the dining room and sat down.'
  ]
};

export function offerManuscript(L,id,{title,pages,sessions}) {
  const author=L.ctx.npcs?.get?.(id);
  if (!author || author.despawned || author.life?.dead || !Object.hasOwn(stories,title) ||
      !Number.isInteger(pages) || pages<1 || !Number.isInteger(sessions) || sessions<1) return false;
  const queue=L.state.manuscripts ??= {};
  const existing=[...L.store.list(),...L.store.archived,...L.state.pending,...Object.values(queue)];
  const same=b=>b.title.toLowerCase()===title.toLowerCase();
  if (existing.some(b=>same(b)&&b.authorId===id)) return true;
  const name=existing.some(same) ? title+' ('+author.name+')' : title;
  if (existing.some(b=>b.title===name)) return true;
  const bookId=L.newId();
  const note='A short edition of my '+pages+' handwritten pages. I finished the manuscript on day '+L.ctx.time.day+
    ' after '+sessions+' recorded writing '+(sessions===1?'session':'sessions')+'.\n\n'+author.name;
  queue[bookId]={id:bookId,title:name,authorId:id,category:'fiction',blurb:stories[title][0].split('. ')[0]+'.',
    pages:[...stories[title],note],finished:L.ctx.time.day};
  L.mem(author,'I finished “'+name+'”. I want to take a copy to the library computer.',{kind:'library_write'});
  return true;
}

export function planSubmissions(L) {
  const ctx=L.ctx, now=ctx.time.worldSeconds, from=ctx.time.hour+.04;
  for(const book of Object.values(L.state.manuscripts||{})){
    const n=ctx.npcs.get(book.authorId);
    if (!n || n.despawned || n.life?.dead || L.store.get(book.id) || L.state.pending.some(b=>b.id===book.id)){
      delete L.state.manuscripts[book.id];continue;
    }
    if(now<(book.retry||0))continue;
    book.retry=now+900;
    const t=n.life?.today;
    if (n.override || n.carried || n.onBus || n.driving || n.life?.hospital || n.life?.collapsed ||
        t?.sick || t?.holiday || t?.caring || n.life?.holiday?.away || n.goalBlock?.place==='library' ||
        n._promise || ctx.justice?.isHeld?.(n.id)) continue;
    const until=from+Math.max(1.6,Math.min(2.75,walkHours(L,n)+1.1)),wd=(ctx.time.day-1)%7;
    if (!isOpen('library',until-.1,wd===6,wd)) continue;
    if(!freeWindows(n.plan,from,until).some(([a,b])=>a===from&&b===until) ||
       ctx.town?.society?.reserved?.(n.id,from,until))continue;
    if(ctx.lives?.divert?.(n.id,{kind:'leisure',place:'library',tag:'computer',from,until,reason:'publishing my book'}))
      book.retry=now+7200;
  }
}

export function submitManuscript(L,n,book) {
  if(!L.api.computerReady(n))return false;
  const queue=L.state.manuscripts;
  L.publish(book,n).then(r=>{
    if(r.ok||r.queued)delete queue[book.id];
  }).catch(e=>console.warn('[library] manuscript submission failed',e));
  return true;
}
