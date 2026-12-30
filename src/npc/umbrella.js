// A rain decision belongs to one spell of wet weather. The wardrobe only
// tells us whether an umbrella is available, not whether it is in use.
export const rainy = w => w === 'rain' || w === 'storm';

export function exposed(n) {
  return !n.despawned && !n.inside && !n.hidden && !n.extHidden && !n.sheltering &&
    !n.carried && !n.driving && !n.onBus && !n.life?.dead && n.animMode !== 'lie';
}

export function umbrellaOpen(n,weather) {
  return !!n.look?.umbrella && rainy(weather) && exposed(n) && n.rainDecision?.key === 'umbrella' && !n.indoorPlace?.();
}

// Sprites are about 16 pixels per metre, but the camera projects just 12
// per vertical metre. Allow for the crown, tip and bounce of a running pose.
export function aboveUmbrella(n,weather,height) {
  if (!umbrellaOpen(n,weather)) return height;
  return Math.max(height, (n.look.H || 1.7) * 1.65 + .1);
}
