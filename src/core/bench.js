// The fountain has purpose-drawn oblique benches. Others retain the four
// existing facings. Both kinds of occupant sit along the painted slats.
export const benchFacing = b => b.radial ? b.rotY : Math.round((b.rotY || 0) / (Math.PI / 2)) * (Math.PI / 2);

export function splitBench(b) {
  const rotY = benchFacing(b), n = (b.width || 1.8) >= 2.5 ? 3 : 2;
  return Array.from({length:n}, (_,i) => {
    const offset = (i - (n - 1) / 2) * 0.62;
    return {...b, rotY, x:b.x + Math.cos(rotY) * offset, z:b.z - Math.sin(rotY) * offset};
  });
}
