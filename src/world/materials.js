// World uniforms the pixel view reads (world.uniforms: night, street lamps, wetness) and the ground
// surface ids (SURF) that the ground mesher writes and pixel/groundmap.js bakes into tiles.
export const U = {
  uNight: { value: 0 }, // 0 day .. 1 deep night
  uLamps: { value: 0 }, // 0..1 street lamps (eased on sim time)
  uWet: { value: 0 },   // 0..1 rain wetness
};

export const SURF = { ASPHALT: 0, PAVING: 1, GRASS: 2, LAWN: 3, GRAVEL: 4, SETTS: 5, CONCRETE: 6, SAND: 7, DECK: 8, STONE: 9, RUNWAY: 10, SOIL: 11, PROM: 12, WOODFLOOR: 13, TILEFLOOR: 14 };
