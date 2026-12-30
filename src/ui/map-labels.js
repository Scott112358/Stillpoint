// Map label placement with collision avoidance. Candidates are placed highest priority first; each tries a handful of
// offsets around its anchor (below, above, right, left, corners) and is dropped when none is free. Low zoom drops the
// low-priority labels outright. `avoid` boxes (pins, the player marker) are never covered by a label.
// cand: { text, x, y, r, pri, col, font?, force? }   r = clearance radius of the thing labelled (its pin).
// Priorities: 5 hovered/waypoint, 4 planned meets + quests, 3 venues + named outdoor places, 2 homes, 1.5 other
// buildings, 1 bus stops.
export function minPriFor(s) { return s < 0.95 ? 3 : s < 1.5 ? 2 : 0; }

export function layoutLabels(g, cands, { W, H, s, fontPx, avoid = [] }) {
  const min = minPriFor(s), placed = avoid.map((b) => b.slice()), out = [];
  const hit = (b) => placed.some((p) => !(b[2] <= p[0] || b[0] >= p[2] || b[3] <= p[1] || b[1] >= p[3]));
  const order = cands.filter((c) => c.force || c.pri >= min).sort((a, b) => b.pri - a.pri);
  for (const c of order) {
    if (c.x < -60 || c.y < -60 || c.x > W + 60 || c.y > H + 60) continue;
    g.font = c.font || `600 ${fontPx}px Inter,sans-serif`;
    const w = g.measureText(c.text).width + 7, h = fontPx + 4, r = c.r || 0, gap = 2;
    const spots = [[0, r + h / 2 + gap], [0, -(r + h / 2 + gap)], [r + w / 2 + gap, 0], [-(r + w / 2 + gap), 0],
      [r * 0.7 + w / 2, r * 0.7 + h / 2], [-(r * 0.7 + w / 2), r * 0.7 + h / 2], [r * 0.7 + w / 2, -(r * 0.7 + h / 2)], [-(r * 0.7 + w / 2), -(r * 0.7 + h / 2)],
      [0, r + h * 1.5 + gap], [0, -(r + h * 1.5 + gap)]];
    if(c.force){
      // Look just outside dense clusters before dropping a label. Never
      // draw over the player's name, the clock or a neighbouring marker.
      for(const side of [1,-1])for(const up of [1,-1]){
        spots.push([side*(w/2+r+gap),up*(r+h/2+gap)],[side*(w/2+r+gap),up*(r+1.5*h+gap)]);
      }
    }
    let pick = null;
    for (const [dx, dy] of spots) {
      const cx = c.x + dx, cy = c.y + dy, b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
      if (b[0] < 3 || b[2] > W - 3 || b[1] < 3 || b[3] > H - 3) continue;
      if (!hit(b)) { pick = { cx, cy, b }; break; }
    }
    if (!pick) continue;
    placed.push(pick.b); out.push({ text: c.text, x: pick.cx, y: pick.cy, col: c.col, font: g.font, big: c.big });
  }
  return out;
}

export function drawLabels(g, list) {
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const l of list) { g.font = l.font; g.lineWidth = 3; g.strokeStyle = 'rgba(12,15,19,.9)'; g.strokeText(l.text, l.x, l.y); g.fillStyle = l.col; g.fillText(l.text, l.x, l.y); }
}
