// The shelf categories of Merrowby Library: a proper public-library set. Pure data (imported by the world
// for shelf signage and by the library module / book reader).
export const CATEGORIES = [
  { id: 'fiction', name: 'Fiction', blurb: 'Novels and short stories', color: '#c2593b' },
  { id: 'poetry', name: 'Poetry', blurb: 'Verse, old and new', color: '#b8405e' },
  { id: 'local', name: 'Local History & Merrowby', blurb: 'The town, its streets and its people', color: '#8a6a4a' },
  { id: 'science', name: 'Science & Nature', blurb: 'Tides, birds, weather and wonder', color: '#2f8f5b' },
  { id: 'health', name: 'Health & Wellbeing', blurb: 'Body, mind and getting better', color: '#3a9fb5' },
  { id: 'sport', name: 'Sport & Fitness', blurb: 'Running, football, swimming and more', color: '#d9742a' },
  { id: 'food', name: 'Food & Cooking', blurb: 'Kitchen wisdom and recipes', color: '#e0a93a' },
  { id: 'faith', name: 'Religion & Philosophy', blurb: 'Belief, doubt and the big questions', color: '#7b3f9a' },
  { id: 'politics', name: 'Politics & Society', blurb: 'How we live together', color: '#2d5fa8' },
  { id: 'biography', name: 'Biography & Memoir', blurb: 'Lives told by the people who lived them', color: '#a8794f' },
  { id: 'children', name: "Children's", blurb: 'Stories and facts for young readers', color: '#e46a8a' },
  { id: 'hobbies', name: 'Hobbies & Crafts', blurb: 'Making, mending and tinkering', color: '#5a8a52' },
  { id: 'sea', name: 'Sea & Seafaring', blurb: 'Boats, fishing and life by the water', color: '#3f7f8c' },
  { id: 'mystery', name: 'Mysteries & the Unexplained', blurb: 'Whodunnits, hauntings and odd happenings', color: '#5b4a7a' },
];
// Two extra, virtual shelves (no books of their own)
export const VIRTUAL = [
  { id: 'new', name: 'New Arrivals', blurb: 'The newest books on the shelves' },
  { id: 'popular', name: 'Most Borrowed', blurb: 'What Merrowby is reading' },
];
export const CAT_IDS = CATEGORIES.map((c) => c.id);
export const catName = (id) => CATEGORIES.find((c) => c.id === id)?.name || VIRTUAL.find((c) => c.id === id)?.name || 'Books';
export const SHELF_PLAQUES = [...CATEGORIES, ...VIRTUAL]; // 16 plaques, two per library shelf row
export const MAX_BOOKS = 100, MAX_PAGES = 50;
