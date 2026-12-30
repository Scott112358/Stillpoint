import { rainy } from '../npc/umbrella.js';

// The umbrella lives in the bag. The packed flag goes through ordinary
// inventory saves, and a purchase never changes the player's clothing.
export function playerUmbrella(ctx) {
  const p = ctx.player;
  if (!rainy(ctx.world.weather) || p.sitting ||
      p.driving || p.riding || p.carrying || p.resting || p.poseOverride ||
      p.state === 'down' || p.state === 'carry' || ctx.pursuits?.cycling) return null;
  const item = p.inventory?.get?.('umbrella');
  if (!item || item.packed) return null;
  const indoors = ctx.rooms?.indoorAt ? ctx.rooms.indoorAt(p.position) : ctx.world.playerIndoors;
  return indoors ? null : '#234760';
}

export function toggleUmbrella(ctx, item) {
  item.packed = !item.packed;
  const text = item.packed ? 'Umbrella packed away.' : playerUmbrella(ctx) ?
    'You put up your umbrella.' : 'Ready to open outside in the rain when your hands are free.';
  ctx.ui?.toast?.(text, { icon: item.icon });
  ctx.bus.emit('inventory:change', {});
  return true;
}
