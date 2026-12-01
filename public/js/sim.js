
export const PITCH = { HL: 52.5, HW: 34, GOAL_HW: 3.66, GOAL_H: 2.44, GOAL_D: 2.0, BOX_D: 16.5, BOX_HW: 20.16, SIX_D: 5.5, SIX_HW: 9.16, PEN: 11, CIRCLE: 9.15 };
export const BALL_R = 0.11;
const KICK_LEAD = 0.1;
const G = 9.81, DRAG = 0.0135, MAGNUS = 0.010, PLAYER_R = 0.5;
const HUMAN_NAMES_HOME = ['김민채', '이강민', '손흥만', '황희천', '조규선', '정우연', '황인봄', '설영오', '김진서', '조현오', '오현교'];
const HUMAN_NAMES_AWAY = ['Silva', 'Moreau', 'Ruiz', 'Okafor', 'Novak', 'Berg', 'Costa', 'Lindt', 'Duarte', 'Kaine', 'Ivanov'];

const FORMATION = [
  { role: 'GK', x: -50, z: 0, num: 1 },
  { role: 'DF', x: -35, z: -21, num: 2 }, { role: 'DF', x: -38, z: -7, num: 4 }, { role: 'DF', x: -38, z: 7, num: 5 }, { role: 'DF', x: -35, z: 21, num: 3 },
  { role: 'MF', x: -22, z: -14, num: 8 }, { role: 'MF', x: -25, z: 0, num: 6 }, { role: 'MF', x: -22, z: 14, num: 10 },
  { role: 'FW', x: -8, z: -20, num: 7 }, { role: 'FW', x: -4, z: 0, num: 9 }, { role: 'FW', x: -8, z: 20, num: 11 },
];

export const FORMS = {
  '4-3-3': null,
  '4-4-2': [[-50, 0, 'GK'], [-35, -21, 'DF'], [-38, -7, 'DF'], [-38, 7, 'DF'], [-35, 21, 'DF'], [-24, -7, 'MF'], [-24, 7, 'MF'], [-21, 22, 'MF'], [-21, -22, 'MF'], [-5, -5, 'FW'], [-6, 6, 'FW']],
  '4-2-3-1': [[-50, 0, 'GK'], [-35, -21, 'DF'], [-38, -7, 'DF'], [-38, 7, 'DF'], [-35, 21, 'DF'], [-27, -7, 'MF'], [-27, 7, 'MF'], [-14, 0, 'MF'], [-12, -20, 'FW'], [-4, 0, 'FW'], [-12, 20, 'FW']],
  '3-5-2': [[-50, 0, 'GK'], [-26, -26, 'MF'], [-38, -10, 'DF'], [-38, 10, 'DF'], [-26, 26, 'MF'], [-24, -10, 'MF'], [-40, 0, 'DF'], [-24, 10, 'MF'], [-14, 0, 'MF'], [-5, -6, 'FW'], [-5, 6, 'FW']],
  '5-3-2': [[-50, 0, 'GK'], [-32, -25, 'DF'], [-39, -10, 'DF'], [-39, 10, 'DF'], [-32, 25, 'DF'], [-24, -12, 'MF'], [-40, 0, 'DF'], [-24, 12, 'MF'], [-22, 0, 'MF'], [-6, -6, 'FW'], [-6, 6, 'FW']],
};
export const FORM_POS = {
  '4-3-3': ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CDM', 'CM', 'RW', 'ST', 'LW'],
  '4-4-2': ['GK', 'RB', 'CB', 'CB', 'LB', 'CM', 'CM', 'LM', 'RM', 'ST', 'ST'],
  '4-2-3-1': ['GK', 'RB', 'CB', 'CB', 'LB', 'CDM', 'CDM', 'CAM', 'RW', 'ST', 'LW'],
  '3-5-2': ['GK', 'RWB', 'CB', 'CB', 'LWB', 'CM', 'CB', 'CM', 'CAM', 'ST', 'ST'],
  '5-3-2': ['GK', 'RWB', 'CB', 'CB', 'LWB', 'CM', 'CB', 'CM', 'CM', 'ST', 'ST'],
};
const cleanTac = (t) => ({ att: clamp(Math.round(+((t && t.att) || 0)), -1, 1), press: clamp(Math.round(+((t && t.press) || 0)), -1, 1) });
export const SMALL = { '3v3': 3, '5v5': 5, '7v7': 7 };
export const FIELD_ORDER = [9, 6, 2, 3, 5, 7, 8, 10, 1, 4];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const len2 = (x, z) => Math.hypot(x, z);
export function kickAim(players, b, p, type, power, target, curve = 0) {
  const mates = players.filter(q => q.team === p.team && !q.off && !q.gone && q !== p);
  let yaw = p.yaw, el = 0, speed = 10, tgt = target;
  let rcv = -1;
  if ((type === 'pass' || type === 'lob' || type === 'through' || type === 'driven' || type === 'lobthrough' || type === 'loft' || type === 'dthrough' || type === 'dlob' || type === 'hlob' || type === 'dlobthrough') && !tgt) {
    let best = null, bs = 1e9;
    for (const q of mates) {
      const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (d < 3 || d > 55) continue;
      const a = Math.abs(angDiff(Math.atan2(dx, dz), yaw)); if (a > 0.55) continue;
      const s = a * 30 + d * 0.4; if (s < bs) { bs = s; best = q; }
    }
    if (best) {
      rcv = best.i;
      if (type === 'through' || type === 'lobthrough' || type === 'dthrough' || type === 'dlobthrough') { const L = 5 + power * 8; tgt = { x: clamp(best.x + Math.sin(yaw) * L, -PITCH.HL + 2, PITCH.HL - 2), z: clamp(best.z + Math.cos(yaw) * L, -PITCH.HW + 2, PITCH.HW - 2) }; }
      else tgt = { x: best.x + (best.vx || 0) * 0.6, z: best.z + (best.vz || 0) * 0.6 };
    }
  }
  if (type === 'pass') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); speed = clamp(5 + d * 0.62, 7, 25) * (0.85 + power * 0.3); }
    else speed = 8 + 14 * power;
    el = 0.03;
  } else if (type === 'driven') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); speed = clamp(8 + d * 0.78, 12, 30) * (0.9 + power * 0.25); }
    else speed = 14 + 15 * power;
    el = 0.012;
  } else if (type === 'lobthrough') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); el = 0.55; speed = clamp(Math.sqrt(d * G / Math.sin(2 * el)) * 0.95, 8, 28); }
    else { el = 0.55; speed = 10 + 14 * power; }
  } else if (type === 'loft') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); el = 0.24; speed = clamp(Math.sqrt(d * G / Math.sin(2 * el)) * 0.9, 8, 26); }
    else { el = 0.24; speed = 10 + 12 * power; }
  } else if (type === 'dthrough') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); speed = clamp(9 + d * 0.78, 12, 31) * (0.9 + power * 0.25); }
    else speed = 14 + 15 * power;
    el = 0.012;
  } else if (type === 'dlob' || type === 'hlob' || type === 'dlobthrough') {
    el = type === 'hlob' ? 0.95 : 0.42;
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); speed = clamp(Math.sqrt(d * G / Math.sin(2 * el)) * 0.95, 8, 30); }
    else speed = 11 + 15 * power;
  } else if (type === 'lowshot') {
    speed = 14 + 20 * power; el = Math.min(0.03, p.pitch * 0.5);
  } else if (type === 'chip') {
    speed = 9 + 10 * power; el = clamp(0.6 + p.pitch * 0.25, 0.42, 0.85);
  } else if (type === 'through') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); speed = clamp(7 + d * 0.66, 9, 27) * (0.85 + power * 0.3); }
    else speed = 10 + 14 * power;
    el = 0.03;
  } else if (type === 'lob') {
    if (tgt) { yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z); const d = len2(tgt.x - b.x, tgt.z - b.z); el = 0.72; speed = clamp(Math.sqrt(d * G / Math.sin(2 * el)) * 0.93, 8, 28); }
    else { el = 0.7; speed = 10 + 15 * power; }
  } else if (type === 'shot') {
    speed = 13 + 21 * power; el = clamp(p.pitch * 0.9 + 0.05 + power * 0.06, -0.08, 0.75);
  } else if (type === 'header') {
    speed = 7 + 9 * power; el = clamp(p.pitch * 0.8, -0.5, 0.6);
  } else if (type === 'throw') {
    if (!tgt) { let best = null, bs = 1e9; for (const q of mates) { const dx = q.x - b.x, dz = q.z - b.z; const a = Math.abs(angDiff(Math.atan2(dx, dz), yaw)); const d = Math.hypot(dx, dz); if (a < 0.6 && d < 28) { const s = a * 20 + d; if (s < bs) { bs = s; best = q; } } } if (best) tgt = best; }
    if (tgt) yaw = Math.atan2(tgt.x - b.x, tgt.z - b.z);
    speed = 8 + 7 * power; el = 0.32 + p.pitch * 0.3;
  }
  if (p.human && (type === 'shot' || type === 'chip' || type === 'lowshot')) {
    const sy = Math.sin(yaw), gx = sy >= 0 ? PITCH.HL : -PITCH.HL, dx = gx - b.x;
    if (Math.abs(dx) < 38 && Math.abs(sy) > 0.2) {
      const zHit = b.z + dx * Math.cos(yaw) / sy;
      if (Math.abs(zHit) < PITCH.GOAL_HW + 7) {
        const lim = PITCH.GOAL_HW - 0.45, zc = clamp(zHit, -lim, lim), k = Math.abs(curve) > 1.05 ? 0.35 : 0.82;
        yaw += angDiff(Math.atan2(dx, zc - b.z), yaw) * k;
        if (type === 'shot') { const d = Math.hypot(dx, zc - b.z), cap = Math.atan2(PITCH.GOAL_H - 0.55, d) + G * d / (2 * speed * speed); el = Math.min(el, cap); }
      }
    }
  }
  return { yaw, el, speed, rcv, tgt };
}
export function predictKick(players, ball, p, type, power, curve, maxT = 3.2) {
  let { yaw, el, speed } = kickAim(players, ball, p, type, power, null, curve);
  if (type === 'shot' && Math.abs(curve) > 1.05) { speed *= 0.84; el += 0.035; }
  const b = { x: ball.x, y: type === 'throw' ? 2.0 : Math.max(BALL_R, ball.y), z: ball.z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, inGoal: false, netCool: 9 };
  const ch = Math.cos(el); b.vx = Math.sin(yaw) * ch * speed; b.vz = Math.cos(yaw) * ch * speed; b.vy = Math.sin(el) * speed;
  b.wy = curve * (type === 'shot' ? 14 : 8);
  const back = type === 'lob' ? -9 : type === 'shot' ? -2 : 0; b.wx = Math.cos(yaw) * back; b.wz = -Math.sin(yaw) * back;
  const ctx = { ball: b, players: [], emit() {}, netPhys: Sim.prototype.netPhys, netGuard: Sim.prototype.netGuard, boards: Sim.prototype.boards }, pts = [[b.x, b.y, b.z]]; let land = null, t = 0;
  const h = 1 / 120;
  while (t < maxT) {
    const vy0 = b.vy; Sim.prototype.integrateBall.call(ctx, h, false); t += h;
    if (!land && t > 0.05 && b.y <= BALL_R + 0.01 && vy0 < -0.5) land = [b.x, b.z];
    if (Math.abs(b.x) > PITCH.HL + 3 && !b.inGoal && Math.abs(b.z) > PITCH.GOAL_HW) { pts.push([b.x, b.y, b.z]); break; }
    if (Math.abs(b.z) > PITCH.HW + 3) { pts.push([b.x, b.y, b.z]); break; }
    if (Math.abs(b.x) > PITCH.HL + BALL_R && Math.abs(b.z) < PITCH.GOAL_HW && b.y < PITCH.GOAL_H) b.inGoal = true;
    if ((t * 120 | 0) % 6 === 0) pts.push([b.x, b.y, b.z]);
    if (Math.hypot(b.vx, b.vy, b.vz) < 0.4) break;
  }
  return { pts, land };
}
function bodyParts(p) {
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  if (p.downT > 0) return [{ k: 'body', ax: p.x - fx * 0.9, ay: 0.16, az: p.z - fz * 0.9, bx: p.x + fx * 0.8, by: 0.16, bz: p.z + fz * 0.8, r: 0.18, e: 0.3 }];
  const hx = p.x + fx * 0.03, hz = p.z + fz * 0.03;
  return [
    { k: 'leg', ax: p.x, ay: 0.1, az: p.z, bx: p.x, by: 0.85, bz: p.z, r: 0.13, e: 0.42 },
    { k: 'chest', ax: p.x, ay: 0.95, az: p.z, bx: p.x, by: 1.45, bz: p.z, r: 0.19, e: 0.22 },
    { k: 'head', ax: hx, ay: 1.66, az: hz, bx: hx, by: 1.66, bz: hz, r: 0.12, e: 0.6 },
  ].concat(p.slideT > 0 ? [{ k: 'leg', ax: p.x + fx * 0.15, ay: 0.35, az: p.z + fz * 0.15, bx: p.x + fx * 0.8, by: 0.1, bz: p.z + fz * 0.8, r: 0.1, e: 0.3 }] : []);
}
function capClosest(c, x, y, z) {
  const ex = c.bx - c.ax, ey = c.by - c.ay, ez = c.bz - c.az, L = ex * ex + ey * ey + ez * ez;
  const t = L > 1e-9 ? clamp(((x - c.ax) * ex + (y - c.ay) * ey + (z - c.az) * ez) / L, 0, 1) : 0;
  return [c.ax + ex * t, c.ay + ey * t, c.az + ez * t];
}
export function contactReach(p, b, header) {
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), rx = b.x - p.x, rz = b.z - p.z;
  const ahead = rx * fx + rz * fz;
  if (header) {
    const hy = clamp(b.y, 1.66, 2.2), hx = p.x + fx * 0.12, hz = p.z + fz * 0.12;
    const d = Math.hypot(b.x - hx, b.y - hy, b.z - hz);
    return ahead > -0.2 && b.y > 1.25 && d < 0.12 + BALL_R + 0.3;
  }
  if (b.y > 1.25) return false;
  const footX = p.x + fx * 0.35, footZ = p.z + fz * 0.35;
  const reach = 0.72 - Math.max(0, b.y - 0.45) * 0.55;
  return ahead > -0.25 && Math.hypot(b.x - footX, b.z - footZ) < reach;
}
export function assistReach(p, b, header) {
  if (contactReach(p, b, header)) return true;
  const rx = b.x - p.x, rz = b.z - p.z, d = Math.hypot(rx, rz); if (d < 0.05) return !header;
  const cosA = (rx * Math.sin(p.yaw) + rz * Math.cos(p.yaw)) / d;
  if (header) return b.y > 1.1 && b.y < 2.7 && d < 1.3 && cosA > -0.2;
  return b.y < 1.15 && d < 1.6 && cosA > -0.18;
}
export const MOVE = {
  human: { acc: 26, brake: 22, turn: 14, maxS: 8.4 },
  ai: { acc: 20, brake: 22, turn: 9, maxS: 8.4 },
  ref: { acc: 12, brake: 14, turn: 6, maxS: 6.5 },
};
export function cleanStats(st) {
  if (!st || typeof st !== 'object') return null;
  const o = {}; for (const k of ['pac', 'sho', 'pas', 'dri', 'def', 'phy']) { const v = Number(st[k]); o[k] = isFinite(v) ? Math.max(40, Math.min(99, Math.round(v))) : 70; }
  return o;
}
export function statMods(st) {
  const s = st || { pac: 70, sho: 70, pas: 70, dri: 70, def: 70, phy: 70 }, d = (k) => (s[k] - 70);
  return {
    speed: 1 + d('pac') * 0.004,
    accel: 1 + d('pac') * 0.005,
    shotPow: 1 + d('sho') * 0.003,
    shotErr: Math.max(0.35, 1 - d('sho') * 0.012),
    passErr: Math.max(0.35, 1 - d('pas') * 0.012),
    ctrl: d('dri') * 0.005,
    touch: Math.max(0.08, 0.2 - d('dri') * 0.003),
    tackle: Math.max(0.2, Math.min(0.85, 0.5 + d('def') * 0.008)),
    drain: Math.max(0.5, 1 - d('phy') * 0.01),
  };
}
export function aiBrain(p) {
  if (p._br && p._brS === p.stats) return p._br;
  const s = p.stats || { pac: 66, sho: 66, pas: 66, dri: 66, def: 66, phy: 66 }, g = (k) => (s[k] - 70) / 30, sm = statMods(s);
  const ovr = (s.pac + s.sho + s.pas + s.dri + s.def + s.phy) / 6;
  p._br = {
    react: clamp(0.36 - g('def') * 0.07 - (ovr - 70) * 0.004, 0.16, 0.55),
    chase: clamp(7.3 + g('pac') * 1.1, 6.4, 8.4),
    ctrlR: clamp(0.66 + sm.ctrl, 0.55, 0.85),
    keep: clamp(0.45 - g('dri') * 0.22, 0.2, 0.65),
    think: clamp(0.5 - g('pas') * 0.16, 0.28, 0.7),
    tackle: clamp(sm.tackle * 0.82, 0.18, 0.7),
    tackleCd: clamp(0.95 - g('def') * 0.3, 0.55, 1.35),
  };
  p._brS = p.stats; return p._br;
}
function setStats(p, st) {
  p.stats = cleanStats(st); if (!p.human) p.cardStats = p.stats;
  if (p.stats) { const m = statMods(p.stats); p.mvAI = Object.assign({}, MOVE.ai, { maxS: MOVE.ai.maxS * m.speed, acc: MOVE.ai.acc * m.accel }); p.spdK = m.speed; }
  else { p.mvAI = null; p.spdK = 1; }
}
export function locomote(a, tvx, tvz, dt, P) {
  const cs = Math.hypot(a.vx, a.vz), ts = Math.hypot(tvx, tvz);
  if (ts < 0.05) { const dec = P.brake * dt; if (cs <= dec) { a.vx = 0; a.vz = 0; } else { a.vx -= a.vx / cs * dec; a.vz -= a.vz / cs * dec; } return; }
  const tx = tvx / ts, tz = tvz / ts;
  if (cs < 0.35) { const ns = Math.min(ts, cs + P.acc * dt); a.vx = tx * ns; a.vz = tz * ns; return; }
  let hx = a.vx / cs, hz = a.vz / cs;
  const cosA = hx * tx + hz * tz;
  if (cosA < -0.35) { const ns = Math.max(0, cs - P.brake * dt); a.vx = hx * ns; a.vz = hz * ns; return; }
  const ang = Math.atan2(hx * tz - hz * tx, cosA), maxA = P.turn / (1 + cs * 0.2) * dt;
  const r = Math.abs(ang) <= maxA ? ang : Math.sign(ang) * maxA, c = Math.cos(r), sn = Math.sin(r);
  const nhx = hx * c - hz * sn, nhz = hx * sn + hz * c; hx = nhx; hz = nhz;
  const want = ts * (0.55 + 0.45 * Math.max(0, cosA));
  let ns = cs;
  if (want > cs) ns = Math.min(want, cs + P.acc * (1 - 0.55 * Math.min(1, cs / P.maxS)) * dt);
  else ns = Math.max(want, cs - P.brake * dt);
  a.vx = hx * ns; a.vz = hz * ns;
}
export function turnTo(a, ty, dt, rate = 7) {
  let d = ty - a.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const m = rate * dt; a.yaw += Math.abs(d) < m ? d * Math.min(1, dt * 12) + 0 : Math.sign(d) * m;
}
const arriveSpeed = (dd, speed, brake) => Math.min(speed, Math.sqrt(2 * brake * 0.55 * Math.max(0, dd - 0.15)));

const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export function createRng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export class Sim {
  constructor(opts = {}) {
    this.rand = createRng(opts.seed || 12345);
    this.halfSeconds = opts.halfSeconds || 240;
    this.teamNames = opts.teamNames || ['HOME', 'AWAY'];
    this.events = [];
    this.time = 0;
    this.players = [];
    for (let t = 0; t < 2; t++) {
      FORMATION.forEach((f, k) => {
        this.players.push({
          i: this.players.length, k, team: t, num: f.num, role: f.role, fx: f.x, fz: f.z,
          name: (t === 0 ? HUMAN_NAMES_HOME : HUMAN_NAMES_AWAY)[k],
          x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, human: null,
          slideT: 0, slideWon: false, downT: 0, kickT: 9, kickType: 0, noCtrl: 0, stamina: 1,
          yellow: 0, off: false, gone: false, celebrate: 0, dive: 0, diveSide: 0, holdT: 0,
          think: this.rand() * 0.3, plan: null, tp: 0, callT: 9, tx: 0, tz: 0, sprint: false, fat: 0, runT: 0, runX: 0, runZ: 0, skillT: 0, fooled: 0, pressT: 0, jk: false,
        });
      });
    }
    if (Array.isArray(opts.squads)) for (let t = 0; t < 2; t++) { const sq = opts.squads[t]; if (!Array.isArray(sq)) continue;
      this.players.filter(p => p.team === t).forEach((p, k) => { const c = sq[k]; if (!c) return; if (c.name) p.name = String(c.name).slice(0, 14); setStats(p, c.stats); }); }
    this.mode = opts.mode === '1v1' ? '1v1' : opts.mode === 'train' ? 'train' : SMALL[opts.mode] ? opts.mode : '11';
    this.ko = !!opts.knockout; this.offsOn = this.mode === '11'; this.offs = null; this.subs = [0, 0];
    this.fatK = 0.018 / this.halfSeconds;
    this.tac = [0, 1].map(t => cleanTac((opts.tacs || [])[t]));
    for (const p of this.players) { p.fx0 = p.fx; p.fz0 = p.fz; p.role0 = p.role; }
    if (this.mode === '11') for (let t = 0; t < 2; t++) { const F = FORMS[(opts.forms || [])[t]]; if (!F) continue; this.players.filter(p => p.team === t).forEach((p, k) => { p.fx = F[k][0]; p.fz = F[k][1]; p.role = F[k][2]; }); }
    if (SMALL[this.mode]) { const keep = new Set([0, ...FIELD_ORDER.slice(0, SMALL[this.mode] - 1)]); for (const p of this.players) if (!keep.has(p.k)) { p.gone = true; p.x = 0; p.z = -80; } }
    if (this.mode === '1v1') for (const p of this.players) if (p.role !== 'GK' && p.num !== 9) { p.gone = true; p.x = 0; p.z = -80; }
    this.train = { goals: 0, shots: 0, saves: 0, resetT: 0, heldT: 0, spot: 0, me: -1 };
    if (this.mode === 'train') {
      const t0 = this.players.filter(p => p.team === 0 && p.role !== 'GK');
      const me = t0.find(p => p.num === 9) || t0.find(p => p.role === 'FW') || t0.find(p => p.role === 'MF') || t0[0];
      this.train.me = me ? me.i : -1;
      for (const p of this.players) if (p !== me && !(p.team === 1 && p.role === 'GK')) { p.gone = true; p.x = 0; p.z = -80; }
    }
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, lastTouch: -1, lastTeam: 0, inGoal: false };
    this.ref = { x: -6, z: -10, yaw: 0, vx: 0, vz: 0, card: 0, cardT: 0, cardTarget: -1, point: 0, whistleT: 9 };
    this.lines = [{ x: 0, z: PITCH.HW + 1.2, flag: 0, vx: 0 }, { x: 0, z: -PITCH.HW - 1.2, flag: 0, vx: 0 }];
    this.m = { phase: 'kickoff', phaseT: 0, score: [0, 0], clock: 0, half: 1, kickTeam: 0, sp: null, lastGoal: null, msg: '' };
    this.setupKickoff(0, true);
    if (this.mode === 'train') this.trainReset(true);
  }

  trainReset(first) {
    const T = this.train, b = this.ball, P = PITCH, m = this.m, d = this.dir(0);
    const SPOTS = [[20, 0], [17, -9], [17, 9], [26, 0], [22, -14], [22, 14], [12, -4], [30, 6]];
    const [dx, z] = SPOTS[T.spot++ % SPOTS.length];
    const x = d * (P.HL - dx);
    Object.assign(b, { x, y: BALL_R, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, lastTouch: -1, inGoal: false });
    const me = this.players[T.me];
    if (me) { me.yaw = Math.atan2(d * P.HL - x, -z); me.x = x - Math.sin(me.yaw) * 0.9; me.z = z - Math.cos(me.yaw) * 0.9; me.vx = me.vz = 0; me.noCtrl = 0; me.downT = 0; me.tp++; }
    const gk = this.players.find(p => p.team === 1 && p.role === 'GK');
    if (gk) { gk.x = d * (P.HL - 0.6); gk.z = 0; gk.vx = gk.vz = 0; gk.holdT = 0; gk.dive = 0; gk.downT = 0; gk.tp++; }
    m.phase = 'play'; m.phaseT = 0; m.msg = ''; m.sp = null; T.resetT = 0; T.heldT = 0;
    if (!first) this.emit({ type: 'trainReset' });
  }

  dir(team) { return (team === 0 ? 1 : -1) * (this.m.half % 2 === 1 ? 1 : -1); }
  offLine(team) {
    const d = this.dir(team), xs = [];
    for (const q of this.players) if (q.team !== team && this.active(q)) xs.push(q.x * d);
    xs.sort((a, c) => c - a);
    return Math.max(xs.length > 1 ? xs[1] : 0, 0);
  }
  markOffside(p) {
    if (!this.offsOn) return;
    const d = this.dir(p.team), line = Math.max(this.offLine(p.team), this.ball.x * d), fl = [];
    for (const q of this.players) if (q.team === p.team && q !== p && this.active(q) && q.x * d > line + 0.2) fl.push(q.i);
    this.offs = fl.length ? { team: p.team, fl, t: this.time } : null;
  }
  offTouch(p) {
    const o = this.offs; if (!o) return false;
    this.offs = null;
    if (p.team !== o.team || !o.fl.includes(p.i) || this.time - o.t > 7 || this.m.phase !== 'play') return false;
    this.emit({ type: 'whistle', n: 1 }); this.emit({ type: 'offside', p: p.i, team: p.team });
    this.setPiece('freekick', 1 - p.team, clamp(p.x, -PITCH.HL + 1, PITCH.HL - 1), clamp(p.z, -PITCH.HW + 1, PITCH.HW - 1));
    this.m.msg = '오프사이드'; this.lines[p.x > 0 ? 0 : 1].flag = 2.5;
    return true;
  }
  setForm(team, f) {
    if (this.mode !== '11' || !(f in FORMS)) return; const F = FORMS[f];
    this.players.filter(p => p.team === team).forEach((p, k) => { if (F) { p.fx = F[k][0]; p.fz = F[k][1]; if (!p.human) p.role = F[k][2]; } else { p.fx = p.fx0; p.fz = p.fz0; if (!p.human) p.role = p.role0; } });
  }
  setTac(team, t) { this.tac[team] = cleanTac(Object.assign({}, this.tac[team], t)); }
  substitute(i, card) {
    const p = this.players[i]; if (!p || !this.active(p) || p.human || this.subs[p.team] >= 5 || !card) return false;
    const out = p.name; if (card.name) p.name = String(card.name).slice(0, 14); setStats(p, card.stats); p.cardStats = p.stats;
    p.fat = 0; p.stamina = 1; p.yellow = 0; this.subs[p.team]++;
    this.emit({ type: 'sub', p: i, out, team: p.team }); return true;
  }
  skill(p, k, side) {
    const b = this.ball; if (this.m.phase !== 'play' || b.ctrl !== p.i || p.skillT > 0 || p.downT > 0) return false;
    const [fx, fz] = this.face(p), rx = -Math.cos(p.yaw) * side, rz = Math.sin(p.yaw) * side;
    p.skillT = 0.55;
    if (k === 2) { b.vx = -fx * 3.2 + p.vx * 0.2; b.vz = -fz * 3.2 + p.vz * 0.2; }
    else if (k === 3) { b.vx = rx * 3.4 + fx * 1.4; b.vz = rz * 3.4 + fz * 1.4; }
    else if (k === 4) { b.vx = fx * 6.5 + p.vx * 0.3; b.vz = fz * 6.5 + p.vz * 0.3; }
    else if (k === 5) { b.vx = b.vz = 0; b.x = p.x + fx * 0.45; b.z = p.z + fz * 0.45; p.skillT = 0.3; }
    else if (k === 7) { b.vx = fx * 4.2 + p.vx * 0.3; b.vz = fz * 4.2 + p.vz * 0.3; b.vy = 5.2; b.y = Math.max(b.y, 0.3); p.skillT = 0.8; }
    else if (k === 8) { b.vx = rx * 3.0 + fx * 2.0; b.vz = rz * 3.0 + fz * 2.0; }
    else if (k === 9) { b.vx = rx * 1.8 + p.vx * 0.2; b.vz = rz * 1.8 + p.vz * 0.2; }
    else if (k === 10) { b.vx = -fx * 2.2 + rx * 1.2; b.vz = -fz * 2.2 + rz * 1.2; }
    else if (k === 11) { b.vx = rx * 4.2 + fx * 0.6; b.vz = rz * 4.2 + fz * 0.6; }
    else if (k === 12) { b.vx = fx * 1.0 + p.vx * 0.3; b.vz = fz * 1.0 + p.vz * 0.3; b.vy = 3.8; b.y = Math.max(b.y, 0.25); p.skillT = 0.7; }
    else if (k === 13) { b.vx = rx * 2.6 + fx * 0.8; b.vz = rz * 2.6 + fz * 0.8; p.skillT = 0.4; }
    else if (k === 14) { b.vx = fx * 5.5 + p.vx * 0.2; b.vz = fz * 5.5 + p.vz * 0.2; b.vy = 2.2; b.y = Math.max(b.y, 0.2); p.skillT = 0.6; }
    else if (k === 15) { b.vx = -fx * 1.6 + rx * 2.4; b.vz = -fz * 1.6 + rz * 2.4; }
    else if (k === 16) { b.vx = fx * 7.5 + p.vx * 0.2; b.vz = fz * 7.5 + p.vz * 0.2; p.skillT = 0.6; }
    else if (k === 17) { b.vx = -rx * 2.0 + fx * 1.5; b.vz = -rz * 2.0 + fz * 1.5; }
    else if (k === 18) { b.vx = rx * 3.8 + fx * 1.2; b.vz = rz * 3.8 + fz * 1.2; b.vy = 2.6; b.y = Math.max(b.y, 0.2); p.skillT = 0.65; }
    else if (k === 19) { b.vx = fx * 7.5 + p.vx * 0.3; b.vz = fz * 7.5 + p.vz * 0.3; p.skillT = 0.6; }
    else if (k === 20) { b.vx = -rx * 1.4 + fx * 0.6; b.vz = -rz * 1.4 + fz * 0.6; }
    const fr = (k === 1 || k === 6 || k === 17 || k === 20) ? 0.8 : (k === 7 || k === 16) ? 0.6 : 0.45, fd = (k === 6 || k === 20) ? 7 : 4.5;
    for (const q of this.players) if (q.team !== p.team && this.active(q) && !q.human && len2(q.x - p.x, q.z - p.z) < fd) q.fooled = fr;
    this.emit({ type: 'skill', p: p.i, k });
    return true;
  }
  mateRun(p, support) {
    const d = this.dir(p.team); let best = null, bs = 1e9;
    for (const q of this.players) {
      if (q.team !== p.team || q === p || q.human || q.role === 'GK' || !this.active(q) || q.downT > 0) continue;
      const dd = len2(q.x - p.x, q.z - p.z); const sc = support ? dd : dd - (q.x - p.x) * d * 1.5 + (q.role === 'DF' ? 20 : 0);
      if (sc < bs) { bs = sc; best = q; }
    }
    if (!best) return false;
    if (support) { const sd = best.z > p.z ? 1 : -1; best.runX = clamp(p.x + d * 2, -PITCH.HL + 2, PITCH.HL - 2); best.runZ = clamp(p.z + sd * 7, -PITCH.HW + 2, PITCH.HW - 2); }
    else { best.runX = clamp(best.x + d * 16, -PITCH.HL + 4, PITCH.HL - 4); best.runZ = clamp(best.z * 0.7, -PITCH.HW + 3, PITCH.HW - 3); }
    best.runT = 2.4; this.emit({ type: 'run', p: best.i }); return true;
  }
  helper(team) {
    if (!this.players.some(q => q.team === team && q.human && q.pressT > 0)) return null;
    const b = this.ball, c = this.chaser(team); let best = null, bd = 1e9;
    for (const q of this.players) { if (q.team !== team || !this.active(q) || q.human || q.role === 'GK' || q === c || q.downT > 0) continue; const d = len2(b.x - q.x, b.z - q.z); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  soDecided() {
    const s = this.m.so, [g0, g1] = s.g, [n0, n1] = s.n;
    if (!(n0 >= 5 && n1 >= 5)) return g0 > g1 + (5 - n1) || g1 > g0 + (5 - n0);
    return n0 === n1 && g0 !== g1;
  }
  soSpot(p) { return [((p.k % 6) - 2.5) * 1.6, (p.team ? 1 : -1) * (2 + Math.floor(p.k / 6) * 1.6)]; }
  startShootout() {
    const m = this.m; m.so = { g: [0, 0], n: [0, 0], turn: 0, t: 0 };
    this.emit({ type: 'whistle', n: 2 }); this.emit({ type: 'shootout' });
    this.soNext();
  }
  soNext() {
    const m = this.m, s = m.so;
    if (this.soDecided()) { m.phase = 'fulltime'; m.phaseT = 0; m.msg = `승부차기 ${s.g[0]} : ${s.g[1]}`; this.emit({ type: 'whistle', n: 3 }); this.emit({ type: 'fulltime', pens: s.g.slice() }); return; }
    const team = s.turn, d = this.dir(team), x = d * (PITCH.HL - PITCH.PEN), list = this.teamPlayers(team), hum = list.filter(p => p.human);
    const order = hum.length ? hum : [9, 10, 8, 7, 5, 6, 1, 4, 2, 3, 0].map(k => list.find(p => p.k === k)).filter(Boolean);
    const taker = order[s.n[team] % order.length];
    this.setPiece('penalty', team, x, 0);
    m.msg = '승부차기'; m.sp.taker = taker.i; m.sp.timeout = taker.human ? 25 : 14; s.t = 0;
    for (const p of this.players) {
      if (!this.active(p)) continue;
      if (p === taker) { p.x = x - d * 1.3; p.z = 0; p.yaw = d > 0 ? Math.PI / 2 : -Math.PI / 2; p.vx = p.vz = 0; p.tp++; continue; }
      if (p.role === 'GK' && p.team !== team) continue;
      const [cx, cz] = this.soSpot(p); p.x = cx; p.z = cz; p.tx = cx; p.tz = cz; p.vx = p.vz = 0; p.tp++;
    }
  }
  soResult(goal) {
    const m = this.m, s = m.so, t = s.turn;
    if (goal) s.g[t]++; s.n[t]++; s.turn = 1 - t; s.t = 0;
    m.phase = 'goal'; m.phaseT = 0; m.msg = goal ? '성공!' : '실축'; this.ball.ctrl = -1;
    this.emit({ type: 'pen', team: t, goal, g: s.g.slice(), n: s.n.slice() });
  }
  emit(e) { this.events.push(e); }
  active(p) { return !p.off && !p.gone; }
  teamPlayers(t) { return this.players.filter(p => p.team === t && this.active(p)); }
  face(p) { return [Math.sin(p.yaw), Math.cos(p.yaw)]; }

  addHuman(id, team, name, stats, pos) {
    const order = pos === 'GK' ? ['GK', 'FW', 'MF', 'DF'] : ['FW', 'MF', 'DF', 'GK'];
    let cand = null;
    for (const r of order) { cand = this.players.find(p => p.team === team && p.role === r && !p.human && this.active(p) && (r !== 'FW' || p.num === 9)) || this.players.find(p => p.team === team && p.role === r && !p.human && this.active(p)); if (cand) break; }
    if (!cand) return -1;
    cand.human = id; if (name) cand.name = String(name).slice(0, 14); setStats(cand, stats);
    return cand.i;
  }
  removeHuman(id) { for (const p of this.players) if (p.human === id) { p.human = null; setStats(p, p.cardStats || null); } }
  humanIndex(id) { const p = this.players.find(q => q.human === id); return p ? p.i : -1; }
  switchHuman(id, j) {
    const o = this.players[this.humanIndex(id)], n = this.players[j];
    if (!o || !n || n === o || n.human || !this.active(n) || n.team !== o.team || n.downT > 0 || n.off) return -1;
    o.human = null; o.remote = false; n.human = id; n.remote = false; n.see = null;
    return j;
  }
  setHumanState(id, s) {
    const p = this.players[this.humanIndex(id)]; if (!p || p.off || p.slideT > 0) return;
    p.jk = !!s.jk;
    if (!isFinite(s.x) || !isFinite(s.z)) return;
    if (s.tp !== undefined && s.tp !== p.tp) return;
    p.z = clamp(s.z, -PITCH.HW - 2.6, PITCH.HW + 2.6); { const L = Math.abs(p.z) < 5.5 ? PITCH.HL + 4.5 : PITCH.HL + 2.6; p.x = clamp(s.x, -L, L); }
    p.remote = true; p.inT = this.time;
    p.vx = clamp(s.vx || 0, -10, 10); p.vz = clamp(s.vz || 0, -10, 10); p.yaw = s.yaw || 0; p.pitch = clamp(s.pitch || 0, -1.4, 1.4); p.sprint = !!s.sprint;
  }
  humanAction(id, a) {
    {
      const pp = this.players[this.humanIndex(id)];
      if (a && a.a === 'dive') { if (!pp || pp.role !== 'GK' || pp.dive > 0 || pp.downT > 0 || this.ball.held === pp.i) return false;
        const y = pp.yaw, sx = -Math.cos(y) * a.side, sz = Math.sin(y) * a.side;
        pp.dive = 0.9; pp.diveSide = Math.sign(sz) || a.side; pp.vx = sx * 6.5; pp.vz = sz * 6.5; return true; }
    }
    const p = this.players[this.humanIndex(id)]; if (!p || p.off || p.downT > 0) return false;
    if (a.a === 'kick') {
      p.yaw = a.yaw ?? p.yaw; p.pitch = a.pitch ?? p.pitch;
      const type = a.type, power = clamp(a.power || 0.5, 0, 1), curve = clamp(a.curve || 0, -1.6, 1.6);
      if (this.m.phase === 'play' && this.ball.held !== p.i && type !== 'throw' && !p.pendKick) {
        const b = this.ball, header = type === 'header' || b.y > 1.25;
        if (p.noCtrl > 0 || b.held >= 0 || !this.canReach(p, header)) return false;
        p.pendKick = { type, power, curve, t: p.human ? KICK_LEAD + 0.07 : KICK_LEAD };
        p.kickT = 0; p.kickType = { pass: 1, through: 1, driven: 1, dthrough: 1, loft: 3, chip: 2, lowshot: 2, lobthrough: 3, dlobthrough: 3, dlob: 3, hlob: 3, shot: 2, lob: 3, header: 4, throw: 5 }[header ? 'header' : type] || 1;
        return true;
      }
      return this.kick(p, type, power, curve, null);
    }
    if (a.a === 'slide') return this.startSlide(p);
    if (a.a === 'tackle') return this.standTackle(p);
    if (a.a === 'call') { p.callT = 0; return true; }
    if (a.a === 'press') { p.pressT = 0.6; return true; }
    if (a.a === 'retype') { const k = p.pendKick; if (!k) return false; if (a.type === 'timed') { p.timedK = true; return true; } const ok = { pass: ['loft'], through: ['lobthrough'], dthrough: ['dlobthrough'], lob: ['driven'], dlob: ['driven'] }[k.type]; if (ok && ok.includes(a.type)) { k.type = a.type; return true; } return false; }
    if (a.a === 'letrun') { p.noCtrl = Math.max(p.noCtrl, 0.45); return true; }
    if (a.a === 'rush') { const g = this.players.find(q => q.team === p.team && q.role === 'GK' && !q.human && this.active(q)); if (g) g.rushT = 0.5; return !!g; }
    if (a.a === 'run' || a.a === 'support') return this.mateRun(p, a.a === 'support');
    if (a.a === 'skill') return this.skill(p, a.k | 0, a.side < 0 ? -1 : 1);
    return false;
  }

  setupKickoff(team, teleport) {
    this.m.phase = 'kickoff'; this.m.phaseT = 0; this.m.kickTeam = team; this.offs = null;
    const b = this.ball; Object.assign(b, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, inGoal: false });
    this.m.sp = { type: 'kickoff', team, x: 0, z: 0, taker: -1, wait: 2.5, timeout: 12 };
    for (const p of this.players) {
      if (!this.active(p)) continue;
      const d = this.dir(p.team);
      let fx = Math.min(p.fx * 0.95, -1.5);
      let fz = p.fz;
      if (p.team !== team && Math.hypot(fx, fz) < PITCH.CIRCLE + 0.5) { const k = (PITCH.CIRCLE + 1) / Math.max(0.1, Math.hypot(fx, fz)); fx *= k; fz *= k; }
      p.tx = fx * d; p.tz = fz;
      if (teleport || (p.human && Math.abs(p.x * d) > 0 && p.x * d > -0.5)) { p.x = p.tx; p.z = p.tz; p.vx = p.vz = 0; p.yaw = d > 0 ? Math.PI / 2 : -Math.PI / 2; p.tp++; }
      p.slideT = 0; p.downT = 0; p.dive = 0; p.celebrate = 0;
    }
    const fws = this.players.filter(p => p.team === team && this.active(p) && p.role === 'FW');
    const c = fws.find(p => p.num === 9) || fws[0] || this.teamPlayers(team)[1];
    const humanFw = this.players.find(p => p.team === team && p.human && this.active(p));
    const taker = humanFw || c;
    const d = this.dir(team);
    taker.tx = -0.6 * d; taker.tz = 0.2; if (teleport || taker.human) { taker.x = taker.tx; taker.z = taker.tz; taker.yaw = d > 0 ? Math.PI / 2 : -Math.PI / 2; taker.tp++; }
    this.m.sp.taker = taker.i;
  }

  setPiece(type, team, x, z) {
    const b = this.ball; this.m.phase = 'setpiece'; this.m.phaseT = 0; this.offs = null;
    Object.assign(b, { x, y: type === 'throw' ? 2.0 : BALL_R, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, held: -1, ctrl: -1, inGoal: false });
    const cands = this.teamPlayers(team).filter(p => type === 'goalkick' ? true : p.role !== 'GK');
    let taker = null;
    if (type === 'goalkick') taker = cands.find(p => p.role === 'GK');
    const humans = cands.filter(p => p.human && p.downT <= 0);
    if (!taker) { const h = humans.sort((a, c) => len2(a.x - x, a.z - z) - len2(c.x - x, c.z - z))[0]; if (h && len2(h.x - x, h.z - z) < 25) taker = h; }
    if (!taker) taker = cands.filter(p => !p.human).sort((a, c) => len2(a.x - x, a.z - z) - len2(c.x - x, c.z - z))[0] || cands[0];
    this.m.sp = { type, team, x, z, taker: taker ? taker.i : -1, wait: type === 'penalty' ? 3.5 : 2.2, timeout: taker && taker.human && type !== 'throw' ? 35 : 14 };
    this.m.msg = { throw: '스로인', corner: '코너킥', goalkick: '골킥', freekick: '프리킥', penalty: '페널티킥!' }[type] || '';
    if (type === 'throw' && taker && taker.human) {
      const sz = Math.sign(z) || 1;
      taker.x = x; taker.z = sz * (PITCH.HW + 0.55); taker.vx = 0; taker.vz = 0; taker.yaw = sz > 0 ? Math.PI : 0; taker.tp++;
    }
    if (type === 'throw' || type === 'corner' || type === 'goalkick') {
      const li = z > 0 ? 0 : 1; if (type !== 'goalkick') this.lines[li].flag = 2; else this.lines[x > 0 ? 0 : 1].flag = 1.5;
    }
    if (type === 'penalty') {
      const gx = Math.sign(x) * PITCH.HL;
      for (const p of this.players) {
        if (!this.active(p)) continue;
        if (p.role === 'GK' && p.team !== team) { p.tx = gx - Math.sign(gx) * 0.3; p.tz = 0; p.x = p.tx; p.z = p.tz; continue; }
        if (p.human && p.i !== taker.i && Math.abs(p.x) > PITCH.HL - PITCH.BOX_D && Math.abs(p.z) < PITCH.BOX_HW + 1) { p.x = p.tx; p.z = p.tz; p.tp++; }
        if (p.i === taker.i) continue;
        p.tx = Math.sign(gx) * (PITCH.HL - PITCH.BOX_D - 2 - this.rand() * 6); p.tz = (this.rand() - 0.5) * 30;
        if (p.role === 'GK') { p.tx = -gx * 0.9; p.tz = 0; }
      }
    }
    this.emit({ type: 'whistle', n: 1 });
  }

  canReach(p, header) {
    const b = this.ball; const d = len2(b.x - p.x, b.z - p.z);
    if (b.held === p.i) return true;
    if (b.ctrl === p.i && !header && d < 1.1 && b.y < 0.6) return true;
    return p.human ? assistReach(p, b, header) : contactReach(p, b, header);
  }
  kick(p, type, power, curve, target, late) {
    const b = this.ball, m = this.m;
    if (p.noCtrl > 0 && b.held !== p.i) return false;
    if (b.held >= 0 && b.held !== p.i) return false;
    const sp = m.sp;
    const inSet = (m.phase === 'setpiece' || m.phase === 'kickoff');
    if (inSet && (sp.taker !== p.i || m.phaseT < 0.6)) return false;
    if (m.phase === 'goal' || m.phase === 'foul' || m.phase === 'halftime' || m.phase === 'fulltime') return false;
    if (inSet && sp.type === 'throw') type = 'throw';
    if (this.mode === 'train' && p.team === 0 && (type === 'shot' || type === 'header') && !this.train.resetT) this.train.shots++;
    const header = type === 'header' || (type !== 'throw' && b.y > 1.25);
    if (header) type = 'header';
    if (!this.canReach(p, header) && !(inSet && len2(b.x - p.x, b.z - p.z) < 2.2) && !(late && len2(b.x - p.x, b.z - p.z) < (p.human ? 1.8 : 1.25) && (header ? b.y > 1.1 : b.y < 1.3))) return false;
    if (!inSet && this.offTouch(p)) return false;
    if (p.human && !inSet && b.held !== p.i && !contactReach(p, b, header)) { const fx0 = Math.sin(p.yaw), fz0 = Math.cos(p.yaw); if (header) { b.x = p.x + fx0 * 0.3; b.z = p.z + fz0 * 0.3; b.y = Math.max(1.6, Math.min(2.2, b.y)); } else { b.x = p.x + fx0 * 0.55; b.z = p.z + fz0 * 0.55; b.y = Math.max(BALL_R, Math.min(b.y, 0.6)); } }

    const fdx = Math.sin(p.yaw), fdz = Math.cos(p.yaw);
    const sprintErr = p.sprint ? 1.6 : 1;
    let { yaw, el, speed, rcv, tgt } = kickAim(this.players, b, p, type, power, target, curve);
    if ((type === 'through' || type === 'lobthrough' || type === 'dthrough' || type === 'dlobthrough') && rcv >= 0 && tgt) { const q = this.players[rcv]; if (!q.human) { q.runT = 2.6; q.runX = tgt.x; q.runZ = tgt.z; } }
    if (type === 'throw') b.y = 2.0;
    const sm = p.stats ? statMods(p.stats) : null;
    if (sm && (type === 'shot' || type === 'lowshot')) speed *= sm.shotPow;
    const tm = p.timedK ? 0.45 : 1; p.timedK = false;
    const fin = type === 'shot' && Math.abs(curve) > 1.05;
    if (fin) { speed *= 0.84; el += 0.035; }
    const err = tm * (0.012 + 0.05 * power * power) * sprintErr * (type === 'shot' || type === 'lowshot' ? (fin ? 0.55 : 1) : 0.5) * (sm ? (type === 'shot' || type === 'header' ? sm.shotErr : sm.passErr) : 1);
    yaw += (this.rand() - 0.5) * 2 * err; el += (this.rand() - 0.5) * err;
    const ch = Math.cos(el);
    b.vx = Math.sin(yaw) * ch * speed; b.vz = Math.cos(yaw) * ch * speed; b.vy = Math.sin(el) * speed;
    b.wy = curve * (type === 'shot' ? 14 : 8);
    const sideX = Math.cos(yaw), sideZ = -Math.sin(yaw);
    const back = type === 'lob' || type === 'lobthrough' || type === 'chip' || type === 'hlob' || type === 'loft' ? -9 : type === 'dlob' || type === 'dlobthrough' ? -5 : type === 'shot' || type === 'lowshot' ? -2 : 0;
    b.wx = sideX * back; b.wz = sideZ * back;
    if (b.held === p.i) { b.held = -1; b.x = p.x + fdx * 0.5; b.z = p.z + fdz * 0.5; b.y = type === 'throw' ? 2 : 1.0; }
    if (b.y < BALL_R) b.y = BALL_R;
    b.ctrl = -1; b.lastTouch = p.i; b.lastTeam = p.team;
    p.noCtrl = 0.32; p.kickT = late ? KICK_LEAD : 0; p.kickType = { pass: 1, through: 1, driven: 1, dthrough: 1, loft: 3, chip: 2, lowshot: 2, lobthrough: 3, dlobthrough: 3, dlob: 3, hlob: 3, shot: 2, lob: 3, header: 4, throw: 5 }[type] || 1; p.holdT = 0;
    this.emit({ type: 'kick', k: type, power: speed / 34, x: b.x, y: b.y, z: b.z, p: p.i, c: curve || 0 });
    const spType = inSet ? sp.type : '';
    if (inSet) { m.phase = 'play'; m.phaseT = 0; m.msg = ''; this.lastTaker = p.i; this.doubleTouchT = 0.8; }
    if (type !== 'throw' && spType !== 'corner' && spType !== 'goalkick' && spType !== 'throw' && !m.so) this.markOffside(p); else this.offs = null;
    return true;
  }

  startSlide(p) {
    if (p.slideT > 0 || p.downT > 0 || p.role === 'GK' || this.m.phase !== 'play') return false;
    const sp = Math.max(len2(p.vx, p.vz), 4);
    const [fx, fz] = this.face(p);
    p.vx = fx * (sp + 2.0); p.vz = fz * (sp + 2.0); p.slideT = 0.5; p.slideWon = false; p.tackT = 0; p.stamina = Math.max(0, p.stamina - 0.06);
    this.emit({ type: 'slide', p: p.i });
    return true;
  }
  standTackle(p) {
    if (p.downT > 0 || this.m.phase !== 'play') return false;
    const b = this.ball; const c = b.ctrl >= 0 ? this.players[b.ctrl] : null;
    if (!c || c.team === p.team || len2(c.x - p.x, c.z - p.z) > 1.8) return false;
    const r = this.rand(); p.tackT = 0;
    if (r < (p.human ? (p.stats ? statMods(p.stats).tackle : 0.5) : aiBrain(p).tackle * (c.human ? 0.72 : 1))) { b.vx = (p.x - c.x) * 2 + (this.rand() - 0.5) * 4; b.vz = (p.z - c.z) * 2 + (this.rand() - 0.5) * 4; b.ctrl = -1; c.noCtrl = 0.6; c.vx *= 0.55; c.vz *= 0.55; b.lastTouch = p.i; b.lastTeam = p.team; this.emit({ type: 'tackle', p: p.i }); }
    else if (r > 0.88) this.foul(p, c, 0.25);
    p.noCtrl = 0.25;
    return true;
  }

  forfeit(leftTeam) {
    const m = this.m; if (m.phase === 'fulltime') return;
    const w = 1 - leftTeam; m.score[w] = Math.max(m.score[w], m.score[leftTeam] + 3);
    m.phase = 'fulltime'; m.phaseT = 0; m.forfeit = leftTeam; m.msg = '기권승';
    this.emit({ type: 'whistle', n: 3 }); this.emit({ type: 'fulltime' }); this.emit({ type: 'forfeit', team: leftTeam });
  }
  trip(vic, by, sev) {
    if (vic.downT > 0 || vic.off) return;
    const ox = vic.x - by.x, oz = vic.z - by.z, ol = Math.hypot(ox, oz) || 1, push = 2 + sev * 3;
    vic.vx = vic.vx * 0.6 + ox / ol * push; vic.vz = vic.vz * 0.6 + oz / ol * push;
    if (Math.hypot(vic.vx, vic.vz) > 1) vic.yaw = Math.atan2(vic.vx, vic.vz);
    vic.downT = 1.3 + sev; if (this.ball.ctrl === vic.i) this.ball.ctrl = -1; if (this.ball.held === vic.i) { this.ball.held = -1; this.ball.vy = 1.5; }
  }
  foul(off, vic, sev) {
    if (this.mode === 'train') return;
    if (this.m.phase !== 'play') return;
    {
      const ox = vic.x - off.x, oz = vic.z - off.z, ol = Math.hypot(ox, oz) || 1, push = 2 + sev * 3;
      vic.vx = vic.vx * 0.6 + ox / ol * push; vic.vz = vic.vz * 0.6 + oz / ol * push;
      if (Math.hypot(vic.vx, vic.vz) > 1) vic.yaw = Math.atan2(vic.vx, vic.vz);
      vic.downT = 1.6 + sev;
    }
    const m = this.m, b = this.ball;
    const pos = { x: vic.x, z: vic.z };
    const dOff = this.dir(off.team);
    const ownGoalX = -dOff * PITCH.HL;
    const inBox = Math.abs(pos.z) < PITCH.BOX_HW && Math.sign(pos.x) === Math.sign(ownGoalX) && Math.abs(pos.x) > PITCH.HL - PITCH.BOX_D;
    let card = 0;
    const r = this.rand();
    if (sev > 0.8 && r < 0.45) card = 2; else if (sev > 0.45 && r < 0.75) card = 1; else if (sev > 0.3 && r < 0.25) card = 1;
    if (this.mode === '1v1' && card) card = 1;
    if (card === 1) { off.yellow++; if (off.yellow >= 2) card = this.mode === '1v1' ? 1 : 3; }
    m.phase = 'foul'; m.phaseT = 0; m.msg = '파울!';
    m.foul = { off: off.i, vic: vic.i, x: pos.x, z: pos.z, card, team: vic.team, pen: inBox };
    b.ctrl = -1; b.vx *= 0.2; b.vz *= 0.2;
    this.emit({ type: 'whistle', n: 1, strong: true }); this.emit({ type: 'foul', off: off.i, vic: vic.i });
  }

  step(dt) {
    this.time += dt;
    const m = this.m; m.phaseT += dt;
    if (this.doubleTouchT > 0) this.doubleTouchT -= dt;
    if (this.mode === 'train') {
      const T = this.train, b = this.ball;
      if (m.phase !== 'play') { m.phase = 'play'; m.phaseT = 0; }
      if (b.held >= 0 && this.players[b.held] && this.players[b.held].role === 'GK') { T.heldT += dt; if (T.heldT > 0.9 && !T.resetT) { T.saves++; T.resetT = 0.01; this.emit({ type: 'trainRes', r: 'save' }); } }
      if (T.resetT) { T.resetT += dt; if (T.resetT > 1.3) this.trainReset(false); }
    } else
    if (!m.so && (m.phase === 'play' || m.phase === 'setpiece' || m.phase === 'foul')) {
      m.clock += dt * (45 * 60 / this.halfSeconds);
      const end = [0, 2700, 5400, 6300, 7200][m.half] || 7200;
      if (m.clock >= end && m.phase !== 'foul') {
        m.clock = end;
        const tie = m.score[0] === m.score[1];
        if (m.half === 1 || m.half === 3) { m.phase = 'halftime'; m.phaseT = 0; m.msg = m.half === 1 ? '하프타임' : '연장 전반 종료'; this.emit({ type: 'whistle', n: 2 }); this.emit({ type: 'halftime' }); }
        else if (m.half === 2 && this.ko && tie) { m.phase = 'halftime'; m.phaseT = 0; m.msg = '연장전'; this.emit({ type: 'whistle', n: 2 }); this.emit({ type: 'extratime' }); }
        else if (m.half === 4 && tie) this.startShootout();
        else { m.phase = 'fulltime'; m.phaseT = 0; m.msg = '경기 종료'; this.emit({ type: 'whistle', n: 3 }); this.emit({ type: 'fulltime' }); }
      }
    }
    if (m.phase === 'halftime' && m.phaseT > 6) { m.half++; m.msg = ['', '', '후반전', '연장 전반', '연장 후반'][m.half] || ''; this.setupKickoff(m.half % 2 === 0 ? 1 : 0, true); this.emit({ type: 'whistle', n: 1 }); }
    if (m.so) {
      if (m.phase === 'goal' && m.phaseT > 2.2) this.soNext();
      else if (m.phase === 'play') { m.so.t += dt; const b = this.ball; if (b.held >= 0 || m.so.t > 5 || (m.so.t > 0.8 && len2(b.vx, b.vz) < 1.2)) this.soResult(false); }
    } else if (m.phase === 'goal' && m.phaseT > 6) { this.setupKickoff(m.lastGoal === 0 ? 1 : 0, false); m.msg = ''; }
    if (m.phase === 'foul') this.stepFoul();
    if (this.mode === '1v1' && m.phase === 'kickoff' && m.phaseT > 1.4) { m.phase = 'play'; m.phaseT = 0; m.msg = ''; }
    if ((m.phase === 'kickoff' || m.phase === 'setpiece') && m.phaseT > (m.sp.timeout || 30) && m.sp.taker >= 0) {
      const t = this.players[m.sp.taker]; if (t) { t.x = this.ball.x - Math.sin(t.yaw) * 0.6; t.z = this.ball.z - Math.cos(t.yaw) * 0.6; this.aiTakeSetPiece(t, true); }
    }


    for (const p of this.players) {
      if (p.pendKick) { const k = p.pendKick; k.t -= dt; if (k.t <= 0) { p.pendKick = null; if (this.m.phase === 'play') this.kick(p, k.type, k.power, k.curve, null, true); } }
      if (p.runT > 0) p.runT -= dt; if (p.skillT > 0) p.skillT -= dt; if (p.fooled > 0) p.fooled -= dt; if (p.pressT > 0) p.pressT -= dt;
      p.kickT += dt; p.noCtrl -= dt; p.callT += dt; p.recvT = (p.recvT ?? 9) + dt; p.tackT = (p.tackT ?? 9) + dt;
      if (p.celebrate > 0) p.celebrate -= dt;
      if (p.grabCd > 0) p.grabCd -= dt;
      if (p.downT > 0) { p.downT -= dt; const k = Math.exp(-dt * 3.2); p.vx *= k; p.vz *= k; }
      if (p.dive > 0) p.dive -= dt;
      if (p.off && !p.gone) {
        const dx = 0 - p.x, dz = -40 - p.z, d = Math.hypot(dx, dz);
        if (d < 1) p.gone = true; else { p.vx = dx / d * 2.2; p.vz = dz / d * 2.2; p.x += p.vx * dt; p.z += p.vz * dt; p.yaw = Math.atan2(dx, dz); }
        continue;
      }
      if (p.gone) continue;
      if (p.slideT > 0) {
        p.slideT -= dt; p.vx *= 1 - 2.2 * dt; p.vz *= 1 - 2.2 * dt; p.x += p.vx * dt; p.z += p.vz * dt;
        this.slideContact(p);
        continue;
      }
      if (!p.human && p.downT <= 0) this.ai(p, dt);
      if (!p.human) { p.x += p.vx * dt; p.z += p.vz * dt; }
      else if (p.remote && p.downT <= 0 && this.time - (p.inT || 0) < 0.15) { p.x += p.vx * dt; p.z += p.vz * dt; }
      const spd = len2(p.vx, p.vz);
      p.stamina = clamp(p.stamina + (spd > 7 ? -0.05 : 0.04) * dt, 0, 1);
      if (m.phase === 'play') p.fat = Math.min(0.22, p.fat + Math.sqrt(p.vx * p.vx + p.vz * p.vz) * dt * this.fatK);
    }
    this.separate();
    this.stepBall(dt);
    this.stepRef(dt);
    this.checkPlayerAllowed();
  }

  slideContact(p) {
    const b = this.ball;
    const [lfx, lfz] = this.face(p);
    if (!p.slideWon && b.held < 0 && b.y < 0.45 && len2(b.x - (p.x + lfx * 0.6), b.z - (p.z + lfz * 0.6)) < 0.45) {
      const [fx, fz] = this.face(p);
      b.vx = fx * 5 + b.vx * 0.2 + (this.rand() - 0.5) * 3; b.vz = fz * 5 + b.vz * 0.2 + (this.rand() - 0.5) * 3; b.vy = 0.6;
      b.ctrl = -1; b.lastTouch = p.i; b.lastTeam = p.team; p.slideWon = true;
      this.emit({ type: 'tackle', p: p.i });
    }
    for (const q of this.players) {
      if (q.team === p.team || !this.active(q) || q.downT > 0 || q.slideT > 0) continue;
      const dLeg = len2(q.x - (p.x + lfx * 0.35), q.z - (p.z + lfz * 0.35)), dBody = len2(q.x - p.x, q.z - p.z);
      if (dLeg < 0.75 || dBody < 0.7) {
        const sp = len2(p.vx, p.vz) * 0.6;
        if (!p.slideWon) {
          const [qx, qz] = this.face(q); const [fx, fz] = this.face(p);
          const behind = qx * fx + qz * fz;
          const sev = clamp(sp / 10 + (behind > 0.4 ? 0.35 : 0) + this.rand() * 0.25, 0, 1.2);
          this.foul(p, q, sev);
          if (q.downT <= 0) this.trip(q, p, 0.3);
        } else if (sp > 3) this.trip(q, p, 0.1);
        p.slideT = Math.min(p.slideT, 0.12); p.vx *= 0.25; p.vz *= 0.25;
        return;
      }
    }
  }

  separate() {
    const ps = this.players, K = 0.3;
    const refs = [this.ref, ...this.lines];
    for (const o of refs) for (const a of ps) {
      if (!this.active(a)) continue;
      const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz), min = 0.9;
      if (d < min && d > 1e-4) { const k = (min - d) * K / d;
        if (!a.human) { a.x += dx * k; a.z += dz * k; }
        if (o === this.ref) { o.x -= dx * k * (a.human ? 1.5 : 0.6); o.z -= dz * k * (a.human ? 1.5 : 0.6); } else o.x -= dx * k * 0.6; }
    }
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i]; if (!this.active(a) || a.slideT > 0) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const c = ps[j]; if (!this.active(c) || c.slideT > 0) continue;
        const ad = a.downT > 0, cd = c.downT > 0;
        const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), min = (ad ? 0.75 : PLAYER_R) + (cd ? 0.75 : PLAYER_R);
        if (d < min && d > 1e-4) {
          const push = (min - d) * 0.6, nx = dx / d, nz = dz / d;
          let wa = a.human ? 0 : c.human ? 1 : 0.5, wc = c.human ? 0 : a.human ? 1 : 0.5;
          if (ad !== cd) { wa = ad ? 0 : 1; wc = cd ? 0 : 1; } else if (wa === 0 && wc === 0) { wa = 0.5; wc = 0.5; }
          a.x -= nx * push * wa; a.z -= nz * push * wa; c.x += nx * push * wc; c.z += nz * push * wc;
          const rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz;
          if (rv < 0) { if (wa) { a.vx += nx * rv * wa; a.vz += nz * rv * wa; } if (wc) { c.vx -= nx * rv * wc; c.vz -= nz * rv * wc; } }
        }
      }
    }
  }

  checkPlayerAllowed() {
    const m = this.m; if (m.phase !== 'setpiece' && m.phase !== 'kickoff') return;
    const b = this.ball, sp = m.sp;
    for (const p of this.players) {
      if (!this.active(p) || p.human) continue;
      if (p.team !== sp.team) {
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
        const min = sp.type === 'throw' ? 2 : PITCH.CIRCLE;
        if (d < min && d > 0.01 && !(sp.type === 'penalty')) { const step = Math.min(min - d, 4.5 / 60); p.x += dx / d * step; p.z += dz / d * step; }
      }
    }
  }

  stepBall(dt) {
    const b = this.ball, m = this.m;
    if (m.phase === 'foul' || m.phase === 'halftime' || m.phase === 'fulltime') { if (b.held < 0) this.integrateBall(dt, true); return; }
    if (b.held >= 0) {
      const h = this.players[b.held];
      if (!h || !this.active(h)) { b.held = -1; return; }
      const [fx, fz] = this.face(h);
      b.x = h.x + fx * 0.35; b.z = h.z + fz * 0.35; b.y = 1.05; b.vx = b.vy = b.vz = 0;
      return;
    }
    if (m.phase === 'kickoff' || m.phase === 'setpiece') {
      b.vx = b.vy = b.vz = 0;
      if (m.sp.type !== 'throw') b.y = BALL_R;
      else { const t = this.players[m.sp.taker]; if (t && t.human && this.active(t)) { const [fx, fz] = this.face(t); b.x = t.x + fx * 0.3; b.z = t.z + fz * 0.3; b.y = 2.1; } }
      return;
    }
    this.updateControl(dt);
    const sub = 3; for (let s = 0; s < sub; s++) this.integrateBall(dt / sub, false);
    if (m.phase === 'play') this.checkOut();
  }

  updateControl(dt) {
    const b = this.ball;
    if (this.gkCatch()) return;
    if (this.m.so) { b.ctrl = -1; return; }
    const hum = this.players.find(p => p.human && this.active(p) && p.noCtrl <= 0 && p.downT <= 0 && p.slideT <= 0 && len2(b.x - p.x, b.z - p.z) < 0.9);
    if (b.y > 0.7 && !(hum && b.y < 1.3 && b.vy < 3 && len2(b.vx - hum.vx, b.vz - hum.vz) < 14)) { b.ctrl = -1; return; }
    if (b.y > 0.7 && hum && b.ctrl !== hum.i) { b.y = Math.min(b.y, 0.9); b.vy = Math.min(b.vy, 0) * 0.2; hum.recvT = 0; }
    let best = null, bd = 1e9;
    const holder = b.ctrl >= 0 && this.active(this.players[b.ctrl]) ? this.players[b.ctrl] : null, holdD = holder ? len2(b.x - holder.x, b.z - holder.z) : 0;
    for (const p of this.players) {
      if (!this.active(p) || p.noCtrl > 0 || p.downT > 0 || p.slideT > 0 || p.role === 'GK' && p.holdT > 0) continue;
      if (this.doubleTouchT > 0 && p.i === this.lastTaker) continue;
      const d = len2(b.x - p.x, b.z - p.z);
      if (holder && p !== holder && p.team !== holder.team && holder.downT <= 0 && (holder.skillT > 0 || d > (p.jk ? 0.82 : 0.62) || d > holdD - 0.3)) continue;
      if (holder && p === holder && holder.skillT > 0 && d < 2.6) { best = p; bd = -9; continue; }
      const rel = len2(b.vx - p.vx, b.vz - p.vz);
      if (d < (p.i === b.ctrl ? (p.remote ? 1.9 : 1.1) : p.human ? 0.95 + (p.stats ? statMods(p.stats).ctrl : 0) : aiBrain(p).ctrlR) && rel < (p.human ? 16 : 11)) { const score = d + (p.i === b.ctrl ? (p.human ? -0.45 : -0.25) : 0); if (score < bd) { bd = score; best = p; } }
    }
    if (!best) { b.ctrl = -1; return; }
    if (b.ctrl !== best.i) {
      if (this.offTouch(best)) return;
      b.lastTouch = best.i; b.lastTeam = best.team; this.emit({ type: 'touch', p: best.i }); if (len2(b.vx, b.vz) > 3.5 && best.recvT > 1) best.recvT = 0;
      const keep = best.human ? (best.stats ? statMods(best.stats).touch : 0.2) : aiBrain(best).keep;
      b.vx = best.vx + (b.vx - best.vx) * keep; b.vz = best.vz + (b.vz - best.vz) * keep; b.vy *= 0.3; b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3;
    }
    b.ctrl = best.i;
    if (best.skillT > 0) return;
    const sp = len2(best.vx, best.vz);
    let fx, fz;
    if (sp > 0.6) { fx = best.vx / sp; fz = best.vz / sp; } else [fx, fz] = this.face(best);
    const rx = b.x - best.x, rz = b.z - best.z;
    const ahead = rx * fx + rz * fz, lat = rx * -fz + rz * fx;
    const bAlong = b.vx * fx + b.vz * fz;
    if (best.remote) {
      const lead = 0.55 + Math.min(sp, 9) * 0.07, tx = best.x + fx * lead, tz = best.z + fz * lead, k = Math.min(1, dt * 14);
      b.vx += ((tx - b.x) * 9 + best.vx - b.vx) * k; b.vz += ((tz - b.z) * 9 + best.vz - b.vz) * k;
      if (sp > 1.8 && this.time - (best.lastTouchT || 0) > 0.35) { best.lastTouchT = this.time; this.emit({ type: 'dribble', p: best.i }); }
    } else if (sp > 1.8) {
      if (ahead < 0.5 && bAlong < sp * 1.15 && this.time - (best.lastTouchT || 0) > 0.18) {
        const push = best.human ? sp * 1.1 + 0.5 + (best.sprint ? 0.9 : 0) : sp * 1.18 + 0.7 + (best.sprint ? 1.0 : 0);
        b.vx = fx * push - (-fz) * lat * 2.5; b.vz = fz * push - fx * lat * 2.5;
        best.lastTouchT = this.time; this.emit({ type: 'dribble', p: best.i });
      } else {
        b.vx -= (-fz) * lat * 2.0 * dt * 10; b.vz -= fx * lat * 2.0 * dt * 10;
      }
    } else {
      const tx = best.x + fx * 0.5, tz = best.z + fz * 0.5;
      b.vx += ((tx - b.x) * 4 + best.vx - b.vx) * Math.min(1, dt * 8);
      b.vz += ((tz - b.z) * 4 + best.vz - b.vz) * Math.min(1, dt * 8);
    }
  }

  gkCatch() {
    const b = this.ball;
    for (const p of this.players) {
      if (p.role !== 'GK' || !this.active(p) || p.downT > 0 || p.noCtrl > 0) continue;
      const own = -this.dir(p.team) * PITCH.HL;
      const inBox = Math.sign(b.x) === Math.sign(own) && Math.abs(b.x) > PITCH.HL - PITCH.BOX_D && Math.abs(b.z) < PITCH.BOX_HW;
      if (!inBox) continue;
      if (p.trk && p.beaten) continue;
      if (b.ctrl >= 0 && this.players[b.ctrl].team !== p.team && p.dive <= 0) {
        if ((p.grabCd || 0) > 0 || len2(b.x - p.x, b.z - p.z) > 0.95) continue;
        p.grabCd = 1; if (this.rand() > 0.45) continue;
      }
      const reach = p.dive > 0 ? 1.6 + (this.mode === '11' ? 0.3 : SMALL[this.mode] ? 0.2 : 0.1) : b.y < 0.45 ? 0.85 : 0.95;
      const d = len2(b.x - p.x, b.z - p.z);
      if (d < reach && b.y < (p.dive > 0 ? 2.3 : 2.5)) {
        const lt = b.lastTouch >= 0 ? this.players[b.lastTouch] : null;
        if (lt && lt.team === p.team && b.lastTouch !== p.i && b.y < 0.5) continue;
        const sp = Math.hypot(b.vx, b.vy, b.vz);
        const catchP = (sp < 14 ? 0.97 : sp < 24 ? 0.78 : 0.5) * (p.stats ? Math.max(0.75, Math.min(1.2, 1 + (p.stats.def + p.stats.phy - 140) * 0.006)) : 1);
        if (this.rand() < catchP * (p.dive > 0 ? 0.85 : 1)) {
          b.held = p.i; b.ctrl = -1; p.holdT = 0.01; b.lastTouch = p.i; b.lastTeam = p.team;
          if (sp > 12) this.emit({ type: 'save', p: p.i });
        } else {
          const away = -Math.sign(own);
          b.vx = away * (4 + sp * 0.3) * (0.6 + this.rand() * 0.6); b.vz = (this.rand() - 0.5) * sp * 0.8; b.vy = 2 + this.rand() * 4;
          b.lastTouch = p.i; b.lastTeam = p.team; p.noCtrl = 0.6;
          this.emit({ type: 'save', p: p.i, parry: true });
        }
        return true;
      }
    }
    return false;
  }

  integrateBall(dt, simple) {
    const b = this.ball, P = PITCH;
    const v = Math.hypot(b.vx, b.vy, b.vz);
    const onGround = b.y <= BALL_R + 0.005 && Math.abs(b.vy) < 0.6;
    if (!onGround) {
      b.vy -= G * dt;
      b.vx -= DRAG * v * b.vx * dt; b.vy -= DRAG * v * b.vy * dt; b.vz -= DRAG * v * b.vz * dt;
      b.vx += MAGNUS * (b.wy * b.vz - b.wz * b.vy) * dt;
      b.vy += MAGNUS * (b.wz * b.vx - b.wx * b.vz) * dt;
      b.vz += MAGNUS * (b.wx * b.vy - b.wy * b.vx) * dt;
      b.wx *= 1 - 0.3 * dt; b.wy *= 1 - 0.3 * dt; b.wz *= 1 - 0.3 * dt;
    } else {
      b.vy = 0; b.y = BALL_R;
      const h = Math.hypot(b.vx, b.vz);
      if (h > 0) { const dec = Math.min(h, (0.9 + h * 0.18) * dt); b.vx -= b.vx / h * dec; b.vz -= b.vz / h * dec; }
      b.wy *= 1 - 3 * dt;
      if (b.ctrl < 0) { b.wx = b.vz / BALL_R; b.wz = -b.vx / BALL_R; }
    }
    const nSub = simple ? 1 : Math.max(1, Math.min(8, Math.ceil(Math.hypot(b.vx, b.vy, b.vz) * dt / 0.1))), sdt = dt / nSub;
    for (let k = 0; k < nSub; k++) {
      const x0 = b.x, y0 = b.y, z0 = b.z;
      b.x += b.vx * sdt; b.y += b.vy * sdt; b.z += b.vz * sdt;
      if (b.y < BALL_R) {
        b.y = BALL_R;
        if (b.vy < -1.2) { this.emit({ type: 'bounce', v: -b.vy }); b.vy = -b.vy * 0.58; const sx = b.vx + b.wz * BALL_R, sz = b.vz - b.wx * BALL_R; b.vx = (b.vx - sx * 0.2) * 0.95; b.vz = (b.vz - sz * 0.2) * 0.95; b.wx = b.wx * 0.45 + b.vz / BALL_R * 0.25; b.wz = b.wz * 0.45 - b.vx / BALL_R * 0.25; }
        else b.vy = 0;
      }
      if (simple) continue;
      for (const sx of [-1, 1]) {
        const px = sx * (P.HL + 0.06);
        for (const sz of [-1, 1]) {
          const pz = sz * (P.GOAL_HW + 0.06);
          const dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz), r = BALL_R + 0.06;
          if (d < r && b.y < P.GOAL_H + 0.06) {
            const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz;
            if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz; b.x = px + nx * r; b.z = pz + nz * r; this.emit({ type: 'post', v: -vn }); }
          }
        }
        if (Math.abs(b.z) < P.GOAL_HW + 0.06) {
          const dx = b.x - px, dy = b.y - (P.GOAL_H + 0.06), d = Math.hypot(dx, dy), r = BALL_R + 0.06;
          if (d < r) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; b.x = px + nx * r; b.y = P.GOAL_H + 0.06 + ny * r; this.emit({ type: 'post', v: -vn, bar: true }); } }
        }
      }
      if (b.held < 0 && b.y < 2.1) for (const p of this.players) {
        if (!this.active(p) || p.i === b.ctrl || (p.noCtrl > 0 && p.i === b.lastTouch)) continue;
        if (Math.abs(b.x - p.x) > 1.2 || Math.abs(b.z - p.z) > 1.2) continue;
        for (const c of bodyParts(p)) {
          const [cx, cy, cz] = capClosest(c, b.x, b.y, b.z);
          let dx = b.x - cx, dy = b.y - cy, dz = b.z - cz; const d = Math.hypot(dx, dy, dz), r = c.r + BALL_R;
          if (d >= r) continue;
          if (d < 1e-5) { dx = b.x - p.x; dy = 0; dz = b.z - p.z; }
          const dl = Math.hypot(dx, dy, dz) || 1, nx = dx / dl, ny = dy / dl, nz = dz / dl;
          const rvx = b.vx - p.vx, rvy = b.vy, rvz = b.vz - p.vz, vn = rvx * nx + rvy * ny + rvz * nz;
          b.x = cx + nx * r; b.y = Math.max(BALL_R, cy + ny * r); b.z = cz + nz * r;
          if (vn < 0) {
            const j = -(1 + c.e) * vn;
            let tvx = rvx - vn * nx, tvy = rvy - vn * ny, tvz = rvz - vn * nz; const fr = c.k === 'chest' ? 0.45 : 0.75;
            b.vx = p.vx + tvx * fr + (vn + j) * nx; b.vy = tvy * fr + (vn + j) * ny; b.vz = p.vz + tvz * fr + (vn + j) * nz;
            b.wx *= 0.4; b.wy *= 0.4; b.wz *= 0.4;
            b.lastTouch = p.i; b.lastTeam = p.team;
            if (-vn > 6) this.emit({ type: 'block', v: -vn, p: p.i, part: c.k }); else if (-vn > 1.5) this.emit({ type: 'touch', p: p.i, part: c.k });
          }
          break;
        }
      }
      for (const sx of [-1, 1]) { this.netPhys(b, sx, sdt); this.netGuard(b, sx, x0, y0, z0); }
      this.boards(b, x0, z0);
    }
    if (simple) return;
    if (Math.abs(b.z) > P.HW + 5) { b.z = Math.sign(b.z) * (P.HW + 5); b.vz *= -0.4; }
    if (Math.abs(b.x) > P.HL + 5.5) { b.x = Math.sign(b.x) * (P.HL + 5.5); b.vx *= -0.4; }
  }

  netGuard(b, sx, x0, y0, z0) {
    const P = PITCH, inG = (x, y, z) => Math.sign(x) === sx && Math.abs(x) > P.HL && Math.abs(x) < P.HL + P.GOAL_D && Math.abs(z) < P.GOAL_HW && y < P.GOAL_H;
    const was = inG(x0, y0, z0), now = inG(b.x, b.y, b.z);
    if (was === now) return;
    let hit = 0;
    if (!was) {
      if (Math.abs(x0) <= P.HL) return;
      if (Math.abs(z0) >= P.GOAL_HW) { hit = Math.abs(b.vz); b.z = Math.sign(z0) * (P.GOAL_HW + 0.02); b.vz *= -0.15; b.vx *= 0.55; b.vy *= 0.7; }
      else if (y0 >= P.GOAL_H) { hit = Math.abs(b.vy); b.y = P.GOAL_H + 0.02; b.vy *= -0.15; b.vx *= 0.55; b.vz *= 0.55; }
      else { hit = Math.abs(b.vx); b.x = sx * (P.HL + P.GOAL_D + 0.02); b.vx *= -0.15; b.vz *= 0.55; }
    } else {
      if (Math.abs(b.x) <= P.HL) return;
      if (Math.abs(b.z) >= P.GOAL_HW) { hit = Math.abs(b.vz); b.z = Math.sign(b.z) * (P.GOAL_HW - 0.02); b.vz *= -0.15; b.vx *= 0.6; }
      else if (b.y >= P.GOAL_H) { hit = Math.abs(b.vy); b.y = P.GOAL_H - 0.02; b.vy *= -0.15; b.vx *= 0.6; }
      else { hit = Math.abs(b.vx); b.x = sx * (P.HL + P.GOAL_D - 0.02); b.vx *= -0.15; b.vz *= 0.6; b.vy *= 0.8; }
    }
    b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3;
    if (hit > 2.5 && !(b.netCool > 0)) { b.netCool = 0.5; this.emit({ type: 'net', v: hit, nx: 0, ny: 0, nz: 0, x: b.x, y: b.y, z: b.z }); }
  }

  boards(b, x0, z0) {
    const P = PITCH, BX = P.HL + 3.0, BZ = P.HW + 3.0, IN = 0.08 + BALL_R;
    if (b.y > 0.96 + BALL_R) return;
    if (Math.abs(z0) < BZ - IN + 0.001 && Math.abs(b.z) > BZ - IN && Math.abs(b.x) < BX + 0.1) {
      const sz = Math.sign(b.z); b.z = sz * (BZ - IN); if (b.vz * sz > 0) { if (Math.abs(b.vz) > 3) this.emit({ type: 'board', v: Math.abs(b.vz), x: b.x, z: b.z }); b.vz = -b.vz * 0.45; b.vx *= 0.8; b.wx *= 0.5; b.wz *= 0.5; }
    }
    if (Math.abs(x0) < BX - IN + 0.001 && Math.abs(b.x) > BX - IN && Math.abs(b.z) > 5.5 && Math.abs(b.z) < BZ + 0.1) {
      const sx = Math.sign(b.x); b.x = sx * (BX - IN); if (b.vx * sx > 0) { if (Math.abs(b.vx) > 3) this.emit({ type: 'board', v: Math.abs(b.vx), x: b.x, z: b.z }); b.vx = -b.vx * 0.45; b.vz *= 0.8; b.wx *= 0.5; b.wz *= 0.5; }
    }
  }

  netPhys(b, sx, dt) {
    const P = PITCH, ax = Math.abs(b.x);
    if (Math.sign(b.x) !== sx || ax < P.HL) return;
    if (b.netCool > 0) b.netCool -= dt;
    const back = P.HL + P.GOAL_D - 0.04, K = 700, C = 18, MAXP = 0.6;
    const insideBox = Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H;
    const faces = [];
    if (b.inGoal || (insideBox && ax > P.HL + BALL_R)) {
      faces.push([sx, 0, 0, ax + BALL_R - back]);
      faces.push([0, 0, Math.sign(b.z) || 1, Math.abs(b.z) + BALL_R - P.GOAL_HW]);
      faces.push([0, 1, 0, b.y + BALL_R - P.GOAL_H]);
    } else if (ax < back + 0.3) {
      if (b.y < P.GOAL_H && Math.abs(b.z) > P.GOAL_HW && Math.abs(b.z) - BALL_R < P.GOAL_HW && ax > P.HL + 0.1 && ax < back) faces.push([0, 0, -Math.sign(b.z), P.GOAL_HW - (Math.abs(b.z) - BALL_R)]);
      if (b.y > P.GOAL_H && b.y - BALL_R < P.GOAL_H && Math.abs(b.z) < P.GOAL_HW && ax > P.HL + 0.1 && ax < back) faces.push([0, -1, 0, P.GOAL_H - (b.y - BALL_R)]);
      if (ax > back && ax - BALL_R < back && Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H) faces.push([-sx, 0, 0, back - (ax - BALL_R)]);
    }
    for (const [nx, ny, nz, pen] of faces) {
      if (pen <= 0) continue;
      const vn = b.vx * nx + b.vy * ny + b.vz * nz;
      if (vn > 2.5 && !(b.netCool > 0)) { b.netCool = 0.5; this.emit({ type: 'net', v: vn, nx, ny, nz, x: b.x, y: b.y, z: b.z }); }
      let acc = -K * pen - C * Math.max(0, vn) - 3 * Math.min(0, vn);
      b.vx += nx * acc * dt; b.vy += ny * acc * dt; b.vz += nz * acc * dt;
      { const vr = b.vx * nx + b.vy * ny + b.vz * nz; if (vr < -1.2) { const d = -1.2 - vr; b.vx += nx * d; b.vy += ny * d; b.vz += nz * d; } }
      const vn2 = b.vx * nx + b.vy * ny + b.vz * nz, f = Math.max(0, 1 - 7 * dt);
      b.vx = (b.vx - vn2 * nx) * f + vn2 * nx; b.vy = (b.vy - vn2 * ny) * f + vn2 * ny; b.vz = (b.vz - vn2 * nz) * f + vn2 * nz;
      b.wx *= f; b.wy *= f; b.wz *= f;
      if (pen > MAXP) {
        b.x -= nx * (pen - MAXP); b.y -= ny * (pen - MAXP); b.z -= nz * (pen - MAXP);
        const v3 = b.vx * nx + b.vy * ny + b.vz * nz; if (v3 > 0) { b.vx -= nx * v3 * 1.1; b.vy -= ny * v3 * 1.1; b.vz -= nz * v3 * 1.1; }
      }
    }
  }

  checkOut() {
    const b = this.ball, P = PITCH, m = this.m;
    if (this.mode === 'train') {
      const T = this.train;
      if (T.resetT) return;
      if (Math.abs(b.x) > P.HL + BALL_R) {
        const goal = Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H && Math.sign(b.x) === this.dir(0);
        if (goal) { b.inGoal = true; T.goals++; m.score[0] = T.goals; this.emit({ type: 'trainRes', r: 'goal', p: b.lastTouch }); }
        else this.emit({ type: 'trainRes', r: 'miss' });
        T.resetT = 0.01; return;
      }
      if (Math.abs(b.z) > P.HW + BALL_R) { this.emit({ type: 'trainRes', r: 'miss' }); T.resetT = 0.01; }
      return;
    }
    if (Math.abs(b.x) > P.HL + BALL_R) {
      const side = Math.sign(b.x);
      if (Math.abs(b.z) < P.GOAL_HW && b.y < P.GOAL_H) {
        if (m.so) { if (!b.inGoal && m.phase === 'play') { b.inGoal = true; this.soResult(true); } return; }
        if (!b.inGoal) {
          b.inGoal = true;
          const scorer = this.dir(0) === side ? 0 : 1;
          m.score[scorer]++; m.lastGoal = scorer; m.phase = 'goal'; m.phaseT = 0;
          const lt = b.lastTouch >= 0 ? this.players[b.lastTouch] : null;
          const own = lt && lt.team !== scorer;
          m.msg = 'GOAL!'; m.goalInfo = { team: scorer, name: lt ? lt.name : '', num: lt ? lt.num : 0, own, minute: Math.floor(m.clock / 60) + 1 };
          for (const p of this.players) if (p.team === scorer) p.celebrate = 5.5;
          b.ctrl = -1;
          this.emit({ type: 'goal', team: scorer, p: b.lastTouch, own });
        }
        return;
      }
      if (m.so) { if (m.phase === 'play') this.soResult(false); return; }
      this.emit({ type: 'out' });
      const attacking = this.dir(b.lastTeam) === side;
      if (attacking) {
        const def = 1 - b.lastTeam;
        this.setPiece('goalkick', def, side * (P.HL - P.SIX_D), (b.z > 0 ? 1 : -1) * 4.5);
      } else {
        this.setPiece('corner', 1 - b.lastTeam, side * (P.HL - 0.3), Math.sign(b.z || 1) * (P.HW - 0.3));
      }
      return;
    }
    if (Math.abs(b.z) > P.HW + BALL_R) {
      if (m.so) { if (m.phase === 'play') this.soResult(false); return; }
      this.emit({ type: 'out' });
      this.setPiece('throw', 1 - b.lastTeam, clamp(b.x, -P.HL + 1, P.HL - 1), Math.sign(b.z) * (P.HW + 0.25));
    }
  }

  stepFoul() {
    const m = this.m, f = m.foul, r = this.ref;
    if (m.phaseT > 0.9 && f.card && !r.cardT) {
      r.card = f.card === 3 ? 2 : f.card; r.cardT = 0.001; r.cardTarget = f.off;
      const o = this.players[f.off];
      this.emit({ type: 'card', color: r.card === 2 ? 'red' : 'yellow', p: f.off, second: f.card === 3 });
      m.msg = r.card === 2 ? (f.card === 3 ? '경고 누적 퇴장!' : '레드카드!') : '옐로카드';
      if (r.card === 2) { o.pendingOff = true; }
    }
    const done = f.card ? m.phaseT > 4.2 : m.phaseT > 1.8;
    if (done) {
      r.card = 0; r.cardT = 0; r.cardTarget = -1;
      const o = this.players[f.off];
      if (o.pendingOff) { o.off = true; o.pendingOff = false; if (o.human) { const id = o.human; o.human = null; this.addHuman(id, o.team); } if (this.ball.held === o.i) this.ball.held = -1; }
      const d = this.dir(f.team);
      if (f.pen) this.setPiece('penalty', f.team, d * (PITCH.HL - PITCH.PEN), 0);
      else this.setPiece('freekick', f.team, clamp(f.x, -PITCH.HL + 1, PITCH.HL - 1), clamp(f.z, -PITCH.HW + 1, PITCH.HW - 1));
    }
  }

  stepRef(dt) {
    const r = this.ref, b = this.ball, m = this.m;
    let tx, tz;
    if (m.phase === 'foul' && m.foul) { tx = m.foul.x - 3; tz = m.foul.z - 2.5; if (r.cardTarget >= 0) { const o = this.players[r.cardTarget]; tx = o.x - 2.2; tz = o.z - 1.2; } }
    else if (m.phase === 'kickoff') { tx = -4; tz = -9; }
    else { tx = b.x * 0.82 - Math.sign(b.x || 1) * 3; tz = clamp(b.z * 0.4 + (b.z > 0 ? -10 : 10) * 0.6, -26, 26); }
    { const bx = tx - b.x, bz = tz - b.z, bd = Math.hypot(bx, bz); if (bd < 4 && m.phase === 'play') { tx = b.x + (bd > 0.1 ? bx / bd : -1) * 4; tz = b.z + (bd > 0.1 ? bz / bd : 0) * 4; } }
    tx = clamp(tx, -PITCH.HL + 2, PITCH.HL - 2); tz = clamp(tz, -PITCH.HW + 2, PITCH.HW - 2);
    if (r.stx === undefined) { r.stx = tx; r.stz = tz; }
    const kr = 1 - Math.exp(-dt * 1.6); r.stx += (tx - r.stx) * kr; r.stz += (tz - r.stz) * kr;
    { const dx = r.stx - r.x, dz = r.stz - r.z, d = Math.hypot(dx, dz);
      const spd = d > 0.4 ? arriveSpeed(d, d > 10 ? 6.5 : 3.4, MOVE.ref.brake) : 0;
      locomote(r, d > 0.01 ? dx / d * spd : 0, d > 0.01 ? dz / d * spd : 0, dt, MOVE.ref); }
    r.x += r.vx * dt; r.z += r.vz * dt;
    const look = r.cardTarget >= 0 ? this.players[r.cardTarget] : b;
    const rs = Math.hypot(r.vx, r.vz), tyL = Math.atan2(look.x - r.x, look.z - r.z), tyV = Math.atan2(r.vx, r.vz);
    const wv = r.cardTarget >= 0 ? 0 : Math.min(1, Math.max(0, (rs - 2.2) / 1.5));
    turnTo(r, tyL + angDiff(tyV, tyL) * wv, dt, 5);
    if (r.cardT > 0) r.cardT += dt;
    r.point = m.phase === 'setpiece' && m.phaseT < 2.5 ? 1 : 0;
    const defLine = (side) => {
      let xs = this.players.filter(p => this.active(p) && Math.sign(p.x) === side).map(p => Math.abs(p.x)).sort((a, c) => c - a);
      const second = xs[1] || 0; return Math.max(second, Math.abs(b.x) * (Math.sign(b.x) === side ? 1 : 0)) * side;
    };
    const lt = [clamp(defLine(1), 0, PITCH.HL), clamp(defLine(-1), -PITCH.HL, 0)];
    this.lines.forEach((l, i) => {
      if (l.vx === undefined || !isFinite(l.vx)) l.vx = 0;
      const dx = lt[i] - l.x, want = Math.abs(dx) < 0.3 ? 0 : Math.sign(dx) * Math.min(7, Math.sqrt(2 * 9 * 0.55 * Math.abs(dx)));
      const dv = want - l.vx, lim = (Math.abs(want) > Math.abs(l.vx) ? 10 : 14) * dt;
      l.vx += Math.abs(dv) < lim ? dv : Math.sign(dv) * lim; l.x += l.vx * dt;
      if (l.flag > 0) l.flag -= dt;
    });
  }

  ai(p, dt) {
    const m = this.m, b = this.ball, d = this.dir(p.team);
    let tx = p.x, tz = p.z, speed = 0, faceBall = true;
    p.think -= dt;
    if (m.so && m.phase === 'play') { if (p.role === 'GK' && p.team !== m.so.turn) { this.aiGK(p, dt); return; } this.moveTo(p, p.x, p.z, 0, dt); return; }
    if (p.fooled > 0 && m.phase === 'play' && b.ctrl !== p.i) { this.moveTo(p, p.x, p.z, 0, dt); return; }
    if (m.phase === 'goal') {
      if (p.celebrate > 0) { const i = p.i % 5; tx = d * 30 + Math.cos(i) * 8; tz = Math.sign(p.fz || 1) * 28; speed = 6; }
      else { tx = p.x * 0.98; tz = p.z; speed = 1.2; }
    } else if (m.phase === 'halftime' || m.phase === 'fulltime') {
      tx = 0; tz = -39; speed = 1.6;
    } else if (m.phase === 'kickoff' || m.phase === 'setpiece') {
      const sp = m.sp;
      if (sp.taker === p.i) { this.aiSetPieceTaker(p, dt); return; }
      [tx, tz] = this.setPieceSpot(p);
      { const dd = len2(tx - p.x, tz - p.z); speed = dd < 0.6 ? 0 : Math.min(6, 1.2 + dd * 0.5); }
    } else if (m.phase === 'foul') {
      [tx, tz] = this.formationSpot(p); speed = 2.2;
    } else if (p.role === 'GK') {
      this.aiGK(p, dt); return;
    } else if (b.ctrl === p.i) {
      this.aiCarrier(p, dt); return;
    } else {
      const ctrlP = b.ctrl >= 0 ? this.players[b.ctrl] : null;
      const chaser = this.chaser(p.team);
      const tk = this.tac[p.team];
      if (p.runT > 0 && chaser !== p) {
        tx = p.runX; tz = p.runZ; speed = 8.2;
      } else if (ctrlP && ctrlP.team !== p.team && chaser !== p && this.helper(p.team) === p) {
        tx = ctrlP.x; tz = ctrlP.z; speed = 7.6;
        if (len2(ctrlP.x - p.x, ctrlP.z - p.z) < 1.6 && p.think <= 0) { p.think = aiBrain(p).tackleCd + this.rand() * 0.5; this.standTackle(p); }
      } else if (chaser === p) {
        const br = aiBrain(p); p.seeT = (p.seeT || 0) - dt;
        if (!p.see || p.seeT <= 0) { p.see = { x: b.x, z: b.z, vx: b.vx, vz: b.vz, t: this.time }; p.seeT = br.react * (0.7 + this.rand() * 0.6); }
        const age = this.time - p.see.t, sx = p.see.x + p.see.vx * age, sz = p.see.z + p.see.vz * age;
        const t = 0.25 + len2(sx - p.x, sz - p.z) / 14;
        tx = sx + p.see.vx * t; tz = sz + p.see.vz * t; speed = br.chase * (len2(b.x - p.x, b.z - p.z) > 22 ? 0.85 : 1) * (1 + tk.press * 0.1);
        if (ctrlP && ctrlP.team !== p.team) {
          const dd = len2(ctrlP.x - p.x, ctrlP.z - p.z);
          if (dd < 1.6 && p.think <= 0) { p.think = br.tackleCd + this.rand() * 0.5; if (this.rand() < 0.07 && p.stamina > 0.3) this.startSlide(p); else this.standTackle(p); }
        }
        if (b.y > 1.2 && len2(b.x - p.x, b.z - p.z) < 1.0 && b.vy < 0) this.kick(p, 'header', 0.6, 0, { x: d * PITCH.HL, z: 0 });
      } else {
        [tx, tz] = this.formationSpot(p);
        if (ctrlP && ctrlP.team === p.team && (p.role === 'FW' || p.role === 'MF')) tx += d * (p.role === 'FW' ? 5 : 2);
        if (this.offsOn && m.phase === 'play') { const ol = this.offLine(p.team), bx = b.x * d; if (tx * d > ol - 0.8 && tx * d > bx) tx = Math.max(ol - 0.8, bx) * d; }
        const dd = len2(tx - p.x, tz - p.z); speed = dd < 0.8 ? 0 : Math.min(7.0, 1.4 + dd * 0.55);
      }
    }
    this.moveTo(p, tx, tz, speed, dt, faceBall);
  }

  moveTo(p, tx, tz, speed, dt, faceBall = true) {
    if (p.stx === undefined || Math.hypot(tx - p.stx, tz - p.stz) > 12) { p.stx = tx; p.stz = tz; }
    const kk = 1 - Math.exp(-dt * (speed > 7.5 ? 16 : 4)); p.stx += (tx - p.stx) * kk; p.stz += (tz - p.stz) * kk;
    const dx = p.stx - p.x, dz = p.stz - p.z, dd = Math.hypot(dx, dz);
    let tvx = 0, tvz = 0;
    if (dd > 0.2 && speed > 0) { const sp = arriveSpeed(dd, speed * (p.stamina < 0.2 ? 0.75 : 1) * (p.spdK || 1) * (1 - p.fat), MOVE.ai.brake); tvx = dx / dd * sp; tvz = dz / dd * sp; }
    locomote(p, tvx, tvz, dt, p.mvAI || MOVE.ai);
    const sp = Math.hypot(p.vx, p.vz);
    const tyV = Math.atan2(p.vx, p.vz), tyB = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
    const wv = faceBall ? Math.min(1, Math.max(0, (sp - 1.5) / 2.5)) : Math.min(1, Math.max(0, (sp - 0.4) / 0.8));
    turnTo(p, sp < 0.05 && !faceBall ? p.yaw : tyB + angDiff(tyV, tyB) * wv, dt, 6 + sp * 0.3);
  }

  chaser(team) {
    const b = this.ball;
    if (b.held >= 0) return null;
    if (b.ctrl >= 0 && this.players[b.ctrl].team === team) return null;
    const key = team + ':' + Math.floor(this.time * 4);
    if (this._chaseKey && this._chaseKey[team] === key) return this._chase[team];
    let best = null, bd = 1e9;
    for (const p of this.players) {
      if (p.team !== team || !this.active(p) || p.role === 'GK' || p.downT > 0) continue;
      const t = 0.3; const d = len2(b.x + b.vx * t - p.x, b.z + b.vz * t - p.z) + (p.human ? 3 : 0) - (this._chase && this._chase[team] === p ? 2.5 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    if (best && best.human) {
      let b2 = null, bd2 = 1e9;
      for (const p of this.players) { if (p.team !== team || !this.active(p) || p.role === 'GK' || p.human || p.downT > 0) continue; const d = len2(b.x - p.x, b.z - p.z); if (d < bd2) { bd2 = d; b2 = p; } }
      best = bd2 < 14 ? b2 : null;
    }
    this._chaseKey = this._chaseKey || {}; this._chase = this._chase || {};
    this._chaseKey[team] = key; this._chase[team] = best;
    return best;
  }

  formationSpot(p) {
    const b = this.ball, d = this.dir(p.team);
    const bfx = b.x * d;
    const poss = b.lastTeam === p.team;
    let fx = p.fx + 26 + bfx * 0.62 + (poss ? 8 : -4) + this.tac[p.team].att * 5;
    let fz = p.fz * (poss ? 1.05 : 0.8) + b.z * 0.28;
    if (p.role === 'DF') fx = Math.min(fx, bfx + 4, 18); else if (p.role === 'MF') fx = Math.min(fx, 34); else fx = Math.min(fx, 42);
    fx = clamp(fx, -PITCH.HL + 6, PITCH.HL - 4); fz = clamp(fz, -PITCH.HW + 2, PITCH.HW - 2);
    return [fx * d, fz];
  }

  setPieceSpot(p) {
    const m = this.m, sp = m.sp, b = this.ball, d = this.dir(p.team);
    if (m.phase === 'kickoff' || m.so) return [p.tx, p.tz];
    if (sp.type === 'penalty') return [p.tx, p.tz];
    if (sp.type === 'corner') {
      const att = sp.team === p.team; const gx = Math.sign(sp.x) * PITCH.HL;
      if (p.role === 'GK') return att ? [-gx * 0.75, 0] : [gx - Math.sign(gx) * 0.6, 0];
      if (att) { if (p.role === 'DF' && (p.num === 2 || p.num === 3)) return [Math.sign(gx) * 15, p.fz * 0.6]; return [gx - Math.sign(gx) * (6 + (p.i % 6) * 1.8), ((p.i * 7) % 13 - 6) * 1.4]; }
      return [gx - Math.sign(gx) * (4 + (p.i % 5) * 2), ((p.i * 5) % 11 - 5) * 1.6];
    }
    if (sp.type === 'goalkick') {
      const [fx, fz] = this.formationSpot(p); return [fx * 0.75, fz];
    }
    if (sp.type === 'freekick' && sp.team !== p.team) {
      const gx = -this.dir(sp.team) * -PITCH.HL;
      const toGoal = len2(gx - sp.x, -sp.z);
      if (toGoal < 32 && (p.role === 'FW' || p.role === 'MF') && p.i % 3 !== 0) {
        const dx = gx - sp.x, dz = 0 - sp.z, dl = Math.hypot(dx, dz); const k = (p.i % 4) - 1.5;
        return [sp.x + dx / dl * 9.4 - dz / dl * k * 0.65, sp.z + dz / dl * 9.4 + dx / dl * k * 0.65];
      }
    }
    return this.formationSpot(p);
  }

  aiSetPieceTaker(p, dt) {
    const m = this.m, sp = m.sp, b = this.ball, d = this.dir(p.team);
    if (sp.type === 'goalkick' && b.held < 0) {  }
    const aimX = d * PITCH.HL, aimZ = 0;
    let ay = Math.atan2(aimX - b.x, aimZ - b.z);
    if (sp.type === 'throw') ay = Math.atan2(d * 6, -Math.sign(b.z) * 8);
    if (sp.type === 'kickoff') ay = Math.atan2(-d, 0.1);
    const back = sp.type === 'throw' ? 0.3 : 0.75;
    const tx = b.x - Math.sin(ay) * back, tz = b.z - Math.cos(ay) * back;
    this.moveTo(p, tx, tz, 6, dt, false);
    turnTo(p, ay, dt, 8);
    if (len2(tx - p.x, tz - p.z) < 0.45 && m.phaseT > sp.wait) this.aiTakeSetPiece(p, false);
  }

  aiTakeSetPiece(p, forced) {
    const m = this.m, sp = m.sp, b = this.ball, d = this.dir(p.team);
    const gx = d * PITCH.HL;
    const mates = this.teamPlayers(p.team).filter(q => q !== p && q.role !== 'GK');
    const nearest = (ref, filt) => mates.filter(filt || (() => true)).sort((a, c) => len2(a.x - ref.x, a.z - ref.z) - len2(c.x - ref.x, c.z - ref.z))[0];
    const humanMate = mates.find(q => q.human && q.callT < 3);
    const ahead = { x: clamp(b.x + d * 18, -PITCH.HL + 6, PITCH.HL - 6), z: b.z * 0.4 };
    let ok = false;
    if (p.human && forced) {
      const t = nearest(b, q => !q.human) || ahead;
      p.yaw = Math.atan2(t.x - b.x, t.z - b.z); ok = this.kick(p, sp.type === 'throw' ? 'throw' : 'pass', 0.55, 0, t);
      if (!ok && sp.type !== 'throw') { p.x = b.x - Math.sin(p.yaw) * 0.6; p.z = b.z - Math.cos(p.yaw) * 0.6; ok = this.kick(p, 'lob', 0.6, 0, t); }
      return;
    }
    switch (sp.type) {
      case 'kickoff': { const t = nearest({ x: b.x - d * 8, z: b.z }, q => (q.x - b.x) * d < 0); if (!t) { m.phase = 'play'; m.phaseT = 0; m.msg = ''; ok = true; break; } p.yaw = Math.atan2(t.x - b.x, t.z - b.z); ok = this.kick(p, 'pass', 0.4, 0, t); break; }
      case 'throw': { const t = humanMate || nearest(b) || ahead; p.yaw = Math.atan2(t.x - b.x, t.z - b.z); ok = this.kick(p, 'throw', 0.6, 0, t); break; }
      case 'corner': { const tz = (this.rand() - 0.5) * 10, tx = gx - Math.sign(gx) * (6 + this.rand() * 6); p.yaw = Math.atan2(tx - b.x, tz - b.z); ok = this.kick(p, 'lob', 0.7, -Math.sign(b.z) * Math.sign(gx) * 0.5, { x: tx, z: tz }); break; }
      case 'goalkick': { const t = humanMate || mates.filter(q => q.role !== 'DF').sort((a, c) => (c.x - a.x) * d - (this.rand() - 0.5) * 30)[0] || ahead; p.yaw = Math.atan2(t.x - b.x, t.z - b.z); ok = this.kick(p, 'lob', 0.8, 0, t); break; }
      case 'penalty': { const side = this.rand() < 0.5 ? -1 : 1; const tz = side * (2.2 + this.rand() * 1.1); p.yaw = Math.atan2(gx - b.x, tz - b.z); p.pitch = 0.04 + this.rand() * 0.12; ok = this.kick(p, 'shot', 0.78, 0, null); break; }
      case 'freekick': {
        const dg = len2(gx - b.x, b.z);
        if (dg < 30) { const side = this.rand() < 0.5 ? -1 : 1; const tz = side * 2.6; p.yaw = Math.atan2(gx - b.x, tz - b.z) - side * 0.07; p.pitch = 0.16; ok = this.kick(p, 'shot', 0.82, side * 0.8, null); }
        else { const t = humanMate || this.bestPassTarget(p); if (t) { p.yaw = Math.atan2(t.x - b.x, t.z - b.z); ok = this.kick(p, len2(t.x - b.x, t.z - b.z) > 25 ? 'lob' : 'pass', 0.6, 0, t); } }
        break;
      }
    }
    if (!ok && forced) { m.phase = 'play'; m.phaseT = 0; m.msg = ''; }
  }

  bestPassTarget(p, onlyForward) {
    const b = this.ball, d = this.dir(p.team);
    let best = null, bs = -1e9;
    const offX = this.offsOn ? Math.max(this.offLine(p.team), b.x * d) + 0.2 : 1e9;
    for (const q of this.teamPlayers(p.team)) {
      if (q === p || q.role === 'GK' || q.downT > 0 || q.x * d > offX) continue;
      const dx = q.x - b.x, dz = q.z - b.z, dist = Math.hypot(dx, dz);
      if (dist < 6 || dist > 40) continue;
      const prog = dx * d;
      if (onlyForward && prog < 2) continue;
      let open = 99;
      for (const o of this.players) {
        if (o.team === p.team || !this.active(o)) continue;
        const t = clamp(((o.x - b.x) * dx + (o.z - b.z) * dz) / (dist * dist), 0, 1);
        const px = b.x + dx * t - o.x, pz = b.z + dz * t - o.z; open = Math.min(open, Math.hypot(px, pz));
      }
      if (open < 1.8) continue;
      let s = prog * 0.8 + Math.min(open, 6) * 2 - dist * 0.15 + (q.human && q.callT < 2.5 ? 40 : 0) + (q.human ? 4 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    return best;
  }

  aiCarrier(p, dt) {
    const b = this.ball, d = this.dir(p.team);
    const gx = d * PITCH.HL;
    const dGoal = len2(gx - p.x, -p.z);
    let press = 99, presser = null;
    for (const o of this.players) { if (o.team === p.team || !this.active(o)) continue; const dd = len2(o.x - p.x, o.z - p.z); if (dd < press) { press = dd; presser = o; } }
    if (p.think <= 0) {
      p.think = aiBrain(p).think * (0.7 + this.rand() * 0.6);
      const humanCall = this.teamPlayers(p.team).find(q => q.human && q.callT < 1.2 && len2(q.x - p.x, q.z - p.z) < 40);
      if (humanCall) { p.yaw = Math.atan2(humanCall.x - b.x, humanCall.z - b.z); if (this.kick(p, len2(humanCall.x - b.x, humanCall.z - b.z) > 28 ? 'lob' : 'pass', 0.6, 0, humanCall)) { humanCall.callT = 9; return; } }
      const one = this.mode === '1v1';
      if (dGoal < (one ? 28 : 23) && Math.abs(p.z) < 20 && (dGoal < (one ? 18 : 14) || this.rand() < (one ? 0.5 : 0.35))) {
        const side = this.rand() < 0.5 ? -1 : 1; const tz = side * (this.rand() * 3.4);
        p.yaw = Math.atan2(gx - b.x, tz - b.z); p.pitch = 0.02 + this.rand() * 0.14;
        if (this.kick(p, 'shot', clamp(0.55 + dGoal / 45, 0.55, 1), (this.rand() - 0.5) * 0.6, null)) return;
      }
      if (press < 4.5 || this.rand() < 0.12) {
        const t = this.bestPassTarget(p, press > 3);
        if (t) { p.yaw = Math.atan2(t.x - b.x, t.z - b.z); const dist = len2(t.x - b.x, t.z - b.z); if (this.kick(p, dist > 26 ? 'lob' : 'pass', 0.6, 0, t)) return; }
      }
      if (Math.abs(p.z) > 22 && (p.x * d) > PITCH.HL - 20 && this.rand() < 0.5) {
        const tx = gx - d * (7 + this.rand() * 5), tz = (this.rand() - 0.5) * 8; p.yaw = Math.atan2(tx - b.x, tz - b.z);
        if (this.kick(p, 'lob', 0.7, 0, { x: tx, z: tz })) return;
      }
    }
    let dx = gx - p.x, dz = (Math.abs(p.z) > 15 ? -p.z * 0.4 : 0) - p.z * 0.2;
    const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    for (const o of this.players) {
      if (o.team === p.team || !this.active(o)) continue;
      const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz);
      if (od < 7 && od > 0.01) { const w = (7 - od) / 7 * 1.4; dx += ox / od * w; dz += oz / od * w; }
    }
    const l2 = Math.hypot(dx, dz) || 1;
    const sp = press < 5 ? 7.4 : 6.2;
    this.moveTo(p, p.x + dx / l2 * 5, p.z + dz / l2 * 5, sp, dt, false);
  }

  aiGK(p, dt) {
    const b = this.ball, d = this.dir(p.team);
    if (p.rushT > 0 && this.m.phase === 'play' && b.held < 0) { p.rushT -= dt; this.moveTo(p, b.x, b.z, 8.2, dt); return; }
    const gx = -d * PITCH.HL;
    if (b.held === p.i) {
      p.holdT += dt; p.vx *= 0.8; p.vz *= 0.8;
      const t = this.bestPassTarget(p) || this.teamPlayers(p.team).find(q => q.role === 'DF');
      if (t) p.yaw += angDiff(Math.atan2(t.x - p.x, t.z - p.z), p.yaw) * Math.min(1, dt * 5);
      if (p.holdT > 1.8 && t) { const dist = len2(t.x - p.x, t.z - p.z); this.kick(p, dist > 20 ? 'lob' : 'throw', 0.7, 0, t); p.noCtrl = 0.8; }
      else if (p.holdT > 1.8) {
        const tgt = { x: p.x + d * (28 + this.rand() * 10), z: (this.rand() - 0.5) * 24 }; p.yaw = Math.atan2(tgt.x - p.x, tgt.z - p.z);
        this.kick(p, 'lob', 0.75, 0, tgt); p.noCtrl = 0.8; }
      return;
    }
    let tx, tz;
    const towards = b.vx * -d > 0 ? false : true;
    const vToGoal = (gx - b.x) !== 0 ? b.vx / Math.sign(gx - b.x) : 0;
    const skill = (this.mode === '11' ? 0.78 : SMALL[this.mode] ? 0.7 : 0.6) * (p.stats ? clamp(1 + (p.stats.def + p.stats.phy - 140) * 0.004, 0.85, 1.15) : 1);
    if (vToGoal > 8 && Math.abs(b.x - gx) < 35) {
      const t = (p.x - b.x) / b.vx; let zc = b.z + b.vz * Math.max(0, t);
      if (Math.abs(zc) < PITCH.GOAL_HW + 1.2) {
        if (!p.trk) {
          const spd = Math.hypot(b.vx, b.vz), corner = clamp(Math.abs(zc) / PITCH.GOAL_HW, 0, 1), fast = clamp((spd - 12) / 16, 0, 1), spin = Math.abs(b.wy) > 6 ? 0.18 : 0;
          p.trk = true; p.reactT = 0; p.guess = (this.rand() - 0.5) * (1.1 - skill) * 3.2 * (0.5 + fast);
          p.beaten = this.rand() < clamp((1 - skill) * 0.55 + corner * corner * 0.5 * (0.4 + fast) + spin, 0.04, 0.85);
        }
        p.reactT += dt;
        if (p.reactT < 0.36 - skill * 0.22) { p.vx *= 0.85; p.vz *= 0.85; return; }
        zc += p.guess;
        tz = clamp(zc, -PITCH.GOAL_HW, PITCH.GOAL_HW); tx = p.x;
        if (Math.abs(tz - p.z) > 1.0 && p.dive <= 0 && t < 0.7) { p.dive = 0.9; p.diveSide = Math.sign(tz - p.z); }
        const s = p.dive > 0 ? 5.5 + skill * 3 : 4 + skill * 2;
        this.moveTo(p, tx, tz, s, dt, true); return;
      }
    }
    p.trk = false; p.beaten = false;
    const bd = len2(b.x - gx, b.z);
    const inBox = Math.abs(b.x - gx) < PITCH.BOX_D && Math.abs(b.z) < PITCH.BOX_HW;
    const loose = b.ctrl < 0 || this.players[b.ctrl].team !== p.team;
    if (inBox && loose && bd < 13 && (b.ctrl < 0 || len2(b.x - p.x, b.z - p.z) < 6)) { tx = b.x; tz = b.z; this.moveTo(p, tx, tz, 4.5 + skill * 3, dt, true); }
    else {
      const k = clamp(bd / 40, 0.05, 1) * 2.4;
      const ang = Math.atan2(b.z, (b.x - gx) * d);
      tx = gx + d * Math.cos(ang) * (0.6 + k); tz = clamp(Math.sin(ang) * (0.6 + k) * 1.4, -PITCH.GOAL_HW + 0.4, PITCH.GOAL_HW - 0.4);
      this.moveTo(p, tx, tz, 4, dt, true);
    }
  }

  snapshot() {
    const r2 = v => Math.round(v * 100) / 100;
    return {
      p: this.players.map(p => [r2(p.x), r2(p.z), r2(p.vx), r2(p.vz), r2(p.yaw), r2(p.pitch), r2(p.slideT), r2(p.downT), r2(Math.min(p.kickT, 9)), p.kickType, r2(Math.max(0, p.celebrate)), r2(Math.max(0, p.dive)), p.diveSide, (p.off ? 1 : 0) | (p.gone ? 2 : 0), p.yellow, p.human, p.name, r2(p.stamina), r2(Math.min(p.callT, 9)), p.tp, r2(Math.min(p.recvT ?? 9, 9)), r2(Math.min(p.tackT ?? 9, 9)), r2(p.fat), p.role]),
      b: [r2(this.ball.x), r2(this.ball.y), r2(this.ball.z), r2(this.ball.vx), r2(this.ball.vy), r2(this.ball.vz), r2(this.ball.wx), r2(this.ball.wy), r2(this.ball.wz), this.ball.held, this.ball.ctrl, this.ball.lastTouch],
      r: [r2(this.ref.x), r2(this.ref.z), r2(this.ref.vx), r2(this.ref.vz), r2(this.ref.yaw), this.ref.card, r2(this.ref.cardT), this.ref.point],
      l: this.lines.map(l => [r2(l.x), r2(l.z), r2(l.vx || 0), r2(Math.max(0, l.flag))]),
      m: { phase: this.m.phase, phaseT: r2(this.m.phaseT), score: this.m.score, clock: Math.floor(this.m.clock), half: this.m.half, msg: this.m.msg, sp: this.m.sp ? { type: this.m.sp.type, team: this.m.sp.team, taker: this.m.sp.taker, x: r2(this.m.sp.x), z: r2(this.m.sp.z) } : null, goalInfo: this.m.goalInfo || null, so: this.m.so ? { g: this.m.so.g, n: this.m.so.n, turn: this.m.so.turn } : null },
      t: this.time,
    };
  }
}

export function applySnapshot(view, s) {
  s.p.forEach((a, i) => {
    const p = view.players[i];
    [p.x, p.z, p.vx, p.vz, p.yaw, p.pitch, p.slideT, p.downT, p.kickT, p.kickType, p.celebrate, p.dive, p.diveSide] = a;
    p.off = !!(a[13] & 1); p.gone = !!(a[13] & 2); p.yellow = a[14]; p.human = a[15]; p.name = a[16]; p.stamina = a[17]; p.callT = a[18]; p.tp = a[19]; p.recvT = a[20]; p.tackT = a[21]; p.fat = a[22] || 0; if (a[23]) p.role = a[23];
  });
  const b = view.ball; [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz, b.held, b.ctrl, b.lastTouch] = s.b;
  const r = view.ref; [r.x, r.z, r.vx, r.vz, r.yaw, r.card, r.cardT, r.point] = s.r;
  s.l.forEach((a, i) => { const l = view.lines[i]; [l.x, l.z, l.vx, l.flag] = a; });
  Object.assign(view.m, s.m);
}

export function stepHumanMove(p, inp, dt, stats) {
  const sm = statMods(stats || p.stats);
  let fx = 0, fz = 0;
  const sy = Math.sin(inp.yaw), cy = Math.cos(inp.yaw);
  if (inp.f) { fx += sy; fz += cy; } if (inp.b) { fx -= sy; fz -= cy; }
  if (inp.l) { fx += cy; fz -= sy; } if (inp.r) { fx -= cy; fz += sy; }
  const l = Math.hypot(fx, fz); if (l > 0) { fx /= l; fz /= l; }
  const back = inp.b && !inp.f;
  const fwdDot = l > 0 ? fx * sy + fz * cy : 1;
  const canSprint = inp.sprint && p.stamina > 0.05 && fwdDot > 0.5;
  let max = (canSprint ? 8.4 * (0.82 + 0.18 * Math.min(1, (fwdDot - 0.5) / 0.4)) : 5.6 * (0.78 + 0.22 * Math.max(0, fwdDot))) * sm.speed;
  if (inp.carry) max *= canSprint ? 0.93 : 0.96;
  if (back) max = 3.6;
  if (inp.walk && !inp.sprint && !inp.jk) max = back ? 1.1 : 1.4;
  if (inp.jk) max = Math.min(max, 4.6);
  max *= 1 - (p.fat || 0);
  if (canSprint && l > 0) p.stamina = Math.max(0, p.stamina - 0.11 * sm.drain * dt); else p.stamina = Math.min(1, p.stamina + 0.06 * dt);
  locomote(p, fx * max, fz * max, dt, sm.speed === 1 && sm.accel === 1 ? MOVE.human : Object.assign({}, MOVE.human, { maxS: MOVE.human.maxS * sm.speed, acc: MOVE.human.acc * sm.accel }));
  p.x += p.vx * dt; p.z += p.vz * dt; p.yaw = inp.yaw; p.pitch = inp.pitch;
  p.z = clamp(p.z, -PITCH.HW - 2.6, PITCH.HW + 2.6); { const L = Math.abs(p.z) < 5.5 ? PITCH.HL + 4.5 : PITCH.HL + 2.6; p.x = clamp(p.x, -L, L); }
}
