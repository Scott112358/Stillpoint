// Common vocabulary for the street survey, resident choices and field guide.
const decor={
  flowers:'window flowers',herbs:'herb box',ivy:'climbing ivy',lights:'porch lights',
  bunting:'bunting',wreath:'door wreath',paint:'painted trim',birdbox:'bird box',
  chalk:'chalk drawing',mosaic:'mosaic'
};
const issues={litter:'litter',crack:'broken window',weeds:'weeds',graffiti:'street painting'};
const shared={
  mural:'wall painting',garden:'community garden',books:'book exchange',lanterns:'festival lights',
  gallery:'open-air gallery',memorial:'memorial',habitat:'wildlife refuge',market:'produce stand',
  rain:'rain garden',stage:'outdoor stage'
};
export const streetLabels=Object.freeze({...decor,...issues,...shared});
export const streetLimits={decor:3,issue:2,public:1};
export const streetGroup=kind=>typeof kind!=='string'?null:Object.hasOwn(decor,kind)?'decor':
  Object.hasOwn(issues,kind)?'issue':Object.hasOwn(shared,kind)?'public':null;
export const styles=['coral and gold','teal and cream','violet and lilac','leaf green and yellow','vermilion and ivory','blue and turquoise'];
const motifs=['sailboat','waves','moon and stars','wildflowers','lighthouse','flying gull'];
export const isPainting=k=>k==='graffiti'||k==='mural';
export function streetTitle(i){
  if(i.mount==='board')return (i.protected?'preserved ':'')+'art board · '+
    (i.kind==='graffiti'&&!i.painted?'tag':motifs[i.style]);
  if(i.kind==='graffiti'&&!i.painted)return i.protected?'preserved tag':'painted tag';
  if(i.kind==='graffiti'||i.kind==='mural')return (i.protected?'preserved ':'')+streetLabels[i.kind]+' · '+motifs[i.style];
  if(i.kind==='memorial'&&i.dedication)return 'memorial to '+i.dedication;
  return streetLabels[i.kind];
}
export const material=kind=>({
  flowers:'gardener',garden:'gardener',herbs:'gardener',ivy:'gardener',rain:'gardener',habitat:'gardener',
  lights:'electrician',lanterns:'electrician',wreath:'florist',bunting:'tailor',litter:'cleaner',
  mosaic:'artist',graffiti:'artist',paint:'plasterer',mural:'artist',gallery:'artist',chalk:'artist'
})[kind]||'joiner';
export const attractionOf={
  flowers:'gardens',herbs:'gardens',ivy:'gardens',garden:'gardens',rain:'gardens',market:'gardens',
  birdbox:'coast',habitat:'coast',books:'books',gallery:'arts',mural:'arts',stage:'arts',mosaic:'arts',graffiti:'arts'
};
