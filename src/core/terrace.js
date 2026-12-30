// Local coordinates in metres. Addressed front doors define the party walls.
// A shared outbuilding without its own address has just one entrance.
export function terracePlots(west,east,doors) {
  const xs=doors?.length?[...doors].sort((a,b)=>a-b):[(west+east)/2];
  return xs.map((door,i)=>({
    left:i?(xs[i-1]+door)/2:west,
    right:i+1<xs.length?(door+xs[i+1])/2:east,
    door,
  }));
}
