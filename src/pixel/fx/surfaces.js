// Surface tags live in the existing scene data attachment. Ground materials
// occupy 0..19, portrait IDs 128..169. Keep the alpha and blue channels intact.
export const surface = {
  canopy:32, roof:33, masonry:34, glazing:35, body:36, lamp:37,
  drape:38, interior:39, cloth:40, board:41, boat:42, trim:43, wall:44, walker:45, waterbird:46,
  street:47,
};
export function spriteSurface(key, kind) {
  if (typeof key !== 'string') return 0;
  if (key.startsWith('tree:')) return surface.canopy;
  if (/^(cafe_table|a_board|tub:door|bus_shelter|garden):/.test(key)) return surface.street;
  if (key.startsWith('bld:')) {
    if (/_(pier_deck|marina_basin)$/.test(key)) return surface.board;
    if (/_(seawall|prom_rail|pier_rails|pier_arch)$/.test(key)) return surface.trim;
    return surface.masonry;
  }
  if (key.startsWith('walls:')) return surface.masonry;
  if (key.startsWith('roof:')) return surface.roof;
  if (key.startsWith('veh:')) return surface.body;
  if (key.startsWith('cloth:')) return surface.drape;
  if (key.startsWith('int:')) {
    if (/:walls$|:front$/.test(key)) return surface.wall;
    return /sofa|bed|chair|seat|stool/.test(kind) ? surface.cloth : surface.interior;
  }
  if (/^lamp|^bollard|^belisha/.test(key) && !key.startsWith('lamp-pool:')) return surface.lamp;
  return 0;
}

export const SURFACE_IDS = Object.entries(surface).map(([name,n])=>'const float S_'+name+' = '+n+'.0;').join('\n');
