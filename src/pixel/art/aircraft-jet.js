// aircraft-jet.js: the Merrowby airliner as a column-voxel model for aircraft-raster.js (~30 m, 28.6 m span).
// airlinerModel(livery) -> { parts, lights, len, wid }. Pure geometry + per-pixel colour rules, no canvas.
// Model space (metres): +x starboard, +z forward (nose at +15), y up from the apron, origin = ground centre.
// Low wing with 25° sweep, panel lines (slat, spoilers, flaps, ailerons), flap-track fairings, winglets,
// wing-root fairing, two underwing turbofans (lit intake lip, fan, exhaust collar and plug), tapered nose with a
// cockpit window band, tail cone, swept fin with a dorsal fillet and logo, tailplanes. Doors are outlined,
// windows are 2 px at a 5 px pitch, titles are a 3×5 pixel font above the window line.
import { RAMPS, logoAt, title } from './aircraft-livery.js';
import { C } from './people-px.js';
import { LIGHT } from './palette.js';

const WIN_GLOW = C(LIGHT.window), COCKPIT_GLOW = C('#34506a');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const foil = (c) => Math.sqrt(Math.max(0, c)) * (1 - c) / 0.385;              // airfoil thickness, max 1 at c = 1/3
const dfoil = (c) => (foil(Math.min(1, c + 0.02)) - foil(Math.max(0, c - 0.02))) / (Math.min(1, c + 0.02) - Math.max(0, c - 0.02));
const T = (r, t) => r[clamp(t, 0, 4)];

// ── fuselage section at z: half-width w, centre height yc, half-height rh ──
const R0 = 1.85, H0 = 1.9, Y0 = 3.05, ZN = 15, ZT = -15.2, ZA = 8.6, ZB = -5.5;
function fusCalc(z) {
  if (z > ZA) { const s = Math.min(1, (z - ZA) / (ZN - ZA)), p = Math.pow(Math.max(0, 1 - Math.pow(s, 2.2)), 0.55); return { w: R0 * p, yc: Y0 - 0.5 * s * s, rh: H0 * p }; }
  if (z < ZB) {
    const s = Math.min(1, (ZB - z) / (ZB - ZT)), bot = Y0 - H0 + Math.pow(s, 1.3) * (2 * H0 - 0.6), top = Y0 + H0 - 0.4 * s * s;
    return { w: R0 * (1 - 0.8 * Math.pow(s, 1.5)), yc: (top + bot) / 2, rh: (top - bot) / 2 };
  }
  return { w: R0, yc: Y0, rh: H0 };
}
const FQ = 64, FN = Math.ceil((ZN - ZT) * FQ) + 1, FW = new Float32Array(FN), FYC = new Float32Array(FN), FRH = new Float32Array(FN);
for (let i = 0; i < FN; i++) { const f = fusCalc(ZT + i / FQ); FW[i] = f.w; FYC[i] = f.yc; FRH[i] = f.rh; }
const fi = (z) => clamp(Math.round((z - ZT) * FQ), 0, FN - 1);
const DOORS = [[10.15, 0.86, -26, 40], [-10.4, 0.8, -22, 38], [1.05, 0.5, -1, 25], [-0.05, 0.5, -1, 25]];
const nearDoor = (z) => { for (let k = 0; k < 4; k++) if (Math.abs(z - DOORS[k][0]) < DOORS[k][1] / 2 + 0.12) return true; return false; };
const isWin = (z, t) => t > 7.5 && t < 14.5 && z > -9.6 && z < 9.3 && (((Math.floor(z * 16) % 5) + 5) % 5) < 2 && !nearDoor(z);

// ── wing planform (|x| = ax) ──
const WR = 1.6, WT = 14.2;
const LE = (ax) => 4.2 - (ax - WR) * 0.53;
const TE = (ax) => (ax < 5.8 ? -2.7 + (ax - WR) * 0.05 : -2.49 - (ax - 5.8) * 0.16);
const YW = (ax) => 1.7 + (ax - WR) * 0.085;
const TH = (ax) => 0.5 - ((ax - WR) / (WT - WR)) * 0.34;
const CANOES = [3.9, 7.0, 9.8];
// ── engines ──
const EX = 5.0, EY = 1.28, EZ1 = 4.9;
function nacR(z) {
  if (z > EZ1) return 0;
  if (z > 4.55) return 0.8 + ((EZ1 - z) / 0.35) * 0.1;
  if (z > 1.0) return 0.9 - 0.18 * Math.pow((4.55 - z) / 3.55, 2);
  if (z > 0.15) return 0.72 - (1.0 - z) * 0.12;
  if (z > -0.95) return 0.42 * (z + 0.95) / 1.1;
  return 0;
}
// ── fin (side profile) and tailplanes ──
const FY1 = 9.7;
const fLE = (y) => (y < 5.5 ? -7.2 - (y - 4.6) * 2.66 : -9.6 - (y - 5.5) * 0.7);
const fTE = (y) => -14.45 - (y - 4.6) * 0.11;
const sLE = (ax) => -10.7 - (ax - 0.5) * 0.566, sTE = (ax) => -13.9 - (ax - 0.5) * 0.2075, sY = (ax) => 3.95 + (ax - 0.5) * 0.1, sTH = (ax) => 0.3 - (ax - 0.5) * 0.03;

export function airlinerModel(liv) {
  const M = (k) => RAMPS[liv[k]] || RAMPS.paper;
  const crown = M('crown'), cheat = M('cheat'), pin = M('pin'), belly = M('belly'), finR = M('fin'), cowl = M('cowl'), stabR = M('stab'), ttl = M('title'), noseR = M('nose');
  const W = RAMPS.wing, LEAD = RAMPS.lead, MET = RAMPS.metal, INK = RAMPS.ink, GL = RAMPS.glass;
  const TXT = title(liv.name), TZ0 = 7.0, TZS = TZ0 - TXT.w / 16;

  const fuselage = {
    bb: [-R0, R0, ZT, ZN, Y0 + H0], castTop: true,
    span(x, z, o) { const i = fi(z), w = FW[i]; if (Math.abs(x) >= w) return false; const k = Math.sqrt(1 - (x / w) ** 2); o[0] = FYC[i] - FRH[i] * k; o[1] = FYC[i] + FRH[i] * k; return true; },
    shade(q) {
      const i = fi(q.z), fw = FW[i], fyc = FYC[i], ex = q.x / fw, ey = clamp((q.y - fyc) / Math.max(FRH[i], 0.06), -1, 1);
      const a = fi(q.z + 0.05), b = fi(q.z - 0.05), dz = (a - b) / FQ || 1, dw = (FW[a] - FW[b]) / dz, dTop = (FYC[a] + FRH[a] - FYC[b] - FRH[b]) / dz, dBot = (FYC[a] - FRH[a] - FYC[b] + FRH[b]) / dz;
      const nz = -dw * Math.abs(ex) - dTop * Math.max(ey, 0) + dBot * Math.max(-ey, 0);
      const tn = q.tone.dith(ex, ey, nz, q.sx, q.sy), t = Math.atan2(ey, Math.abs(ex)) * 57.2958;
      // cockpit window band and nose cone
      if (q.z > 12.55 && q.z < 13.6 + Math.max(0, 40 - t) * 0.012 && t > 16 && t < 64) {
        const ax = Math.abs(q.x); if (ax < 0.07 || Math.abs(ax - 0.5) < 0.07 || Math.abs(ax - 1.02) < 0.06) return T(crown, tn - 1);
        return T(GL, t > 44 ? 2 : 1);
      }
      if (q.z > 14.25) return T(noseR, tn);
      // doors (outlined), then windows
      for (let k = 0; k < 4; k++) {
        const dz = DOORS[k][0], dwid = DOORS[k][1], t0 = DOORS[k][2], t1 = DOORS[k][3], d = Math.abs(q.z - dz);
        if (d <= dwid / 2 && t > t0 - 1 && t < t1 + 1 && (d > dwid / 2 - 0.07 || t < t0 + 2.2 || t > t1 - 2.2)) return T(crown, tn - 2);
      }
      const sh = q.z < -7 ? (-7 - q.z) * 6.5 : 0;
      let m = crown;
      if (t < -14 + sh) m = belly; else if (t < -4 + sh) m = cheat; else if (t < -1.5 + sh) m = pin;
      if (isWin(q.z, t)) return T(GL, 1);
      if (m === crown) {                                   // titles above the window line (reads nose→tail on port)
        const u = 16 * Math.abs(q.x) - 12 * (q.y - fyc), row = Math.floor(u - 15.5);
        if (row >= 0 && row < 5) { const col = q.x < 0 ? Math.floor((TZ0 - q.z) * 16) : Math.floor((q.z - TZS) * 16); if (TXT.at(col, row)) return T(ttl, Math.min(tn, 2)); }
      }
      return T(m, tn);
    },
    glow(q) {
      const i = fi(q.z), ey = clamp((q.y - FYC[i]) / Math.max(FRH[i], 0.06), -1, 1), t = Math.atan2(ey, Math.abs(q.x / FW[i])) * 57.2958;
      if (q.z > 12.55 && q.z < 13.6 + Math.max(0, 40 - t) * 0.012 && t > 16 && t < 64) return COCKPIT_GLOW;
      if (isWin(q.z, t)) return WIN_GLOW;
      return 0;
    },
  };

  const wing = {
    bb: [1.0, WT, TE(WT) - 0.8, LE(1.0), YW(WT) + 0.6], sym: true,
    span(x, z, o) {
      const ax = Math.abs(x); if (ax < 1.0 || ax > WT) return false;
      const te = TE(ax), le = LE(ax), y = YW(ax);
      if (z < te) { for (const c of CANOES) if (Math.abs(ax - c) < 0.14 && z > te - 0.75) { o[0] = y - 0.14; o[1] = y + 0.08; return true; } return false; }
      if (z > le) return false;
      const c = (le - z) / (le - te); o[0] = y; o[1] = y + TH(ax) * (0.3 + 0.7 * foil(c)); return true;
    },
    shade(q) {
      const ax = Math.abs(q.x), sg = Math.sign(q.x) || 1, le = LE(ax), te = TE(ax), ch = le - te, c = (le - q.z) / ch;
      if (q.z < te) return T(W, q.tone(0, 1, 0) - 1);
      if (q.dTop > 0 && (c < 0.05 || c > 0.95 || ax > WT - 0.1)) { // edge faces seen from the south (not the 1 px airfoil steps)
        if (ax > WT - 0.08) return T(W, q.tone(sg, 0, 0));
        return c < 0.4 ? T(LEAD, q.tone(sg * 0.53, 0, 1)) : T(W, q.tone(0, 0, -1) - 1);
      }
      const th = TH(ax), nz = th * 0.7 * dfoil(c) / ch, tn = q.tone(-sg * 0.085, 1, nz), dl = c * ch, d2 = ch - dl, hw = q.hw;
      if (dl < 0.24) return T(LEAD, Math.min(4, tn + 1));
      const dark = T(W, tn - 2), soft = T(W, tn - 1);
      if (Math.abs(dl - 0.46) < hw && ax > 2.0 && ax < WT - 0.3) return soft;                         // slat
      const fl = 0.27 * ch;
      if (ax > 1.9 && ax < 12.9 && Math.abs(d2 - fl) < hw) return dark;                                // flap / aileron hinge
      if (d2 < fl && [5.8, 10.3, 12.9].some((b) => Math.abs(ax - b) < hw)) return dark;                // flap / aileron ends
      if (ax > 2.8 && ax < 10.1) {                                                                       // spoiler panels
        if (Math.abs(d2 - 0.44 * ch) < hw) return soft;
        if (d2 > fl && d2 < 0.44 * ch && Math.abs(((ax - 2.8) % 1.45)) < hw * 1.2) return soft;
      }
      if (ax > 10.3 && ax < 12.9 && d2 < fl) return T(W, tn);                                           // aileron
      return T(W, tn);
    },
  };

  const fairing = {
    bb: [-2.3, 2.3, -4.0, 5.0, 2.45],
    span(x, z, o) { const s = (z - 0.5) / 4.5; if (Math.abs(s) >= 1) return false; const ww = 2.3 * Math.sqrt(1 - s * s); if (Math.abs(x) >= ww) return false; const k = Math.sqrt(1 - (x / ww) ** 2); o[0] = 1.15 + 0.25 * (1 - k); o[1] = 1.15 + 1.3 * k; return true; },
    shade(q) { const s = (q.z - 0.5) / 4.5, ww = 2.3 * Math.sqrt(Math.max(0.01, 1 - s * s)); return T(belly, q.tone.dith(q.x / ww, 0.9, s * 0.4, q.sx, q.sy)); },
  };

  const nacelle = {
    bb: [EX - 0.95, EX + 0.95, -0.95, EZ1, EY + 0.95], sym: true,
    span(x, z, o) { const r = nacR(z); if (!r) return false; const dx = Math.abs(x) - EX; if (Math.abs(dx) >= r) return false; const k = Math.sqrt(1 - (dx / r) ** 2); o[0] = EY - r * k; o[1] = EY + r * k; return true; },
    shade(q) {
      const r = nacR(q.z) || 0.01, dx = Math.abs(q.x) - EX, dy = q.y - EY, rho = Math.sqrt((dx) * (dx) + (dy) * (dy)) / r;
      if (q.z > EZ1 - 0.07) {                                           // intake face: lip, fan, spinner
        if (rho > 0.8) return T(LEAD, 4);
        if (rho > 0.28) return T(INK, ((Math.floor((Math.atan2(dy, dx) + 4) * 2.2)) & 1) ? 1 : 2);
        return T(MET, 3);
      }
      const dr = (nacR(q.z + 0.05) - nacR(q.z - 0.05)) / 0.1, tn = q.tone.dith(dx / r, dy / r, -dr, q.sx, q.sy);
      if (q.z > 4.55) return T(LEAD, Math.min(4, tn + 1));
      if (q.z > 1.0) return Math.abs(q.z - 2.7) < q.hw ? T(cowl, tn - 2) : T(cowl, tn);
      if (q.z > 0.15) return q.z < 0.24 && rho > 0.66 ? T(INK, 0) : T(MET, tn);
      return T(MET, tn - 1);
    },
  };
  const pylon = {
    bb: [EX - 0.12, EX + 0.12, -1.4, 3.3, YW(EX) + 0.1], sym: true,
    span(x, z, o) { if (Math.abs(Math.abs(x) - EX) >= 0.12 || z <= -1.4 || z >= 3.3) return false; o[0] = EY + 0.5; o[1] = YW(EX) + 0.06; return true; },
    shade(q) { return q.dTop === 0 ? T(W, q.tone(0, 1, 0)) : T(W, q.tone(Math.sign(q.x), 0, 0) - 1); },
  };

  const fin = {
    bb: [-0.13, 0.13, -15.05, -7.2, FY1],
    span(x, z, o) {
      if (Math.abs(x) > 0.13 || z > -7.2) return false;
      const top = Math.min(FY1, z >= -9.6 ? 4.6 + (-7.2 - z) / 2.66 : 5.5 + (-9.6 - z) / 0.7);
      const bot = z < -14.45 ? 4.6 + (-14.45 - z) / 0.11 : 4.3;
      o[0] = bot; o[1] = top; return bot < top;
    },
    shade(q) {
      const capR = M('cap');
      if (q.dTop === 0) return q.y > 9.3 ? T(capR, 4) : T(finR, Math.min(4, q.tone(0, 0.6, 0.8) + 1));
      const tn = q.tone(Math.sign(q.x) || 1, 0, 0);
      if (q.y > 9.32) return T(capR, tn);
      if (Math.abs(q.z - fTE(q.y) - 1.15) < q.hw && q.y > 5.0) return T(finR, tn - 1);       // rudder hinge
      const lg = logoAt(liv.logo, (q.z + 12.95) * 16, (q.y - 7.2) * 12);
      return T(lg ? M(lg) : finR, tn);
    },
    glow(q) { if (q.dTop === 0 || q.y < 5.4) return 0; const lg = logoAt(liv.logo, (q.z + 12.95) * 16, (q.y - 7.2) * 12); return lg ? T(M(lg), 1) : T(finR, 0); },
  };

  const stab = {
    bb: [0.3, 5.8, sTE(5.8), sLE(0.3), 4.6], sym: true,
    span(x, z, o) { const ax = Math.abs(x); if (ax < 0.3 || ax > 5.8) return false; const le = sLE(ax), te = sTE(ax); if (z > le || z < te) return false; const c = (le - z) / (le - te); o[0] = sY(ax); o[1] = sY(ax) + sTH(ax) * (0.3 + 0.7 * foil(c)); return true; },
    shade(q) {
      const ax = Math.abs(q.x), le = sLE(ax), te = sTE(ax), ch = le - te, dl = le - q.z, tn = q.tone(-Math.sign(q.x) * 0.1, 1, 0.1);
      if (q.dTop > 0 && (dl < 0.08 || dl > ch - 0.08)) return dl < ch * 0.4 ? T(LEAD, q.tone(0, 0, 1)) : T(stabR, tn - 2);
      if (dl < 0.16) return T(LEAD, Math.min(4, tn + 1));
      if (Math.abs(ch - dl - 0.3 * ch) < q.hw && ax > 0.9) return T(stabR, tn - 2);
      return T(stabR, tn);
    },
  };

  const yT = YW(WT) + 0.08, wLE = LE(WT) - 0.12, wTE = TE(WT) + 0.05;
  const winglet = {
    bb: [WT - 0.09, WT + 0.09, wTE - 0.5, wLE, 4.4], sym: true,
    span(x, z, o) {
      if (Math.abs(Math.abs(x) - WT) > 0.09) return false;
      const top = Math.min(4.4, yT + (wLE - z) / 0.9), bot = Math.max(yT - 0.1, z < wTE ? yT + (wTE - z) / 0.28 : 0);
      o[0] = bot; o[1] = top; return bot < top;
    },
    shade(q) { return q.dTop === 0 ? T(finR, 4) : T(finR, q.tone(Math.sign(q.x), 0, 0)); },
  };

  const yL = YW(WT) + 0.15;
  const lights = [
    { k: 'red', x: -WT - 0.05, z: LE(WT) - 0.35, y: yL }, { k: 'green', x: WT + 0.05, z: LE(WT) - 0.35, y: yL },
    { k: 'strobe', x: -WT - 0.05, z: TE(WT) + 0.3, y: yL }, { k: 'strobe', x: WT + 0.05, z: TE(WT) + 0.3, y: yL },
    { k: 'tail', x: 0, z: ZT - 0.05, y: 4.45 }, { k: 'beacon', x: 0, z: 0.6, y: Y0 + H0 + 0.05 }, { k: 'beacon', x: 0, z: 1.6, y: 1.1 },
    { k: 'taxi', x: 0, z: ZN - 0.1, y: Y0 - 0.55 }, { k: 'land', x: -2.3, z: LE(2.3) - 0.1, y: YW(2.3) + 0.1 }, { k: 'land', x: 2.3, z: LE(2.3) - 0.1, y: YW(2.3) + 0.1 },
  ];
  return { parts: [stab, wing, fairing, pylon, nacelle, fuselage, fin, winglet], lights, len: 30.2, wid: 28.6 };
}
