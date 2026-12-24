// The movement controller. Fixed 60 Hz steps, no rendering, no DOM.
// Position p is the point between the feet. Everything tunable lives in TUNE.
import { TAG } from "./collide.js";

export const DT = 1 / 60;
// Come down harder than this while going forwards and you tumble through it, without losing a step.
export const ROLL = { fall: 13, pace: 2.8, time: 0.62 };
export const TUNE = {
  run: 5.6, sprint: 9, crouch: 2.6, swim: 4.2, breath: 30,
  accel: 42, brake: 48, turnBrake: 74, airAccel: 17,
  jump: 8.6, gravityUp: 22, gravityDown: 31, gravityCut: 58,
  coyote: 0.11, buffer: 0.14,
  row: 7.5, climb: 3.3, leap: 8, wallKick: 6.6,
  slideFriction: 5.2, slideBoost: 1.6,
  glideFall: 1.75, glideSpeed: 12.5, bounce: 16.5, zip: 11, updraft: 9.5,
  climbDrain: 0.062, hangDrain: 0.004, glideDrain: 0.028, leapCost: 0.09, regen: 0.5,
};
const R = 0.33, STAND = 1.25, LOW = 0.72, WALK = 0.64;
// h on a body says standing or low. How much room that takes depends on who it is: see frame() in cast.js.
const MID = { r: R, tall: STAND, low: LOW };
const REACH = 2.05; // highest ledge the paws can catch, from the feet

export function createBody(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z, vx: 0, vy: 0, vz: 0, yaw: spawn.yaw || 0,
    mode: "air", h: STAND, frame: MID, stamina: 1, air: 1, dive: false, wet: 0, under: 0, gasp: false, tired: false, coyote: 0, buffer: 0, release: 0,
    nx: 0, ny: 0, nz: 1, gx: 0, gy: 1, gz: 0, leap: 0, lx: 0, ly: 0, lz: 0, stun: 0, shut: 0, sticky: false,
    travel: 0, leaf: true, runT: 0, push: 0, airT: 0, roll: 0, ropeWait: 0, loose: 0, duck: false, rope: null, w: null, lost: 0, mantle: null, cut: false, events: [],
  };
}

const centers = (h, { r, tall, low } = MID) => (h > 1 ? [r, tall / 2, Math.max(r, tall - r)] : [r, Math.max(r, low - r)]);

export function fits(col, x, y, z, h, slack = 0.03, frame = MID) {
  return !centers(h, frame).some((c) => col.touches(x, y + c + 0.02, z, frame.r - slack));
}

// Room to stand up from a crouch: only what is above counts. On a steep bank the ground beside your feet is no roof.
export function headroom(col, x, y, z, frame = MID) { const low = Math.max(...centers(LOW, frame)); return !centers(STAND, frame).some((c) => c > low + 0.01 && col.touches(x, y + c + 0.02, z, frame.r - 0.06)); }

function clip(s, nx, ny, nz) {
  const d = s.vx * nx + s.vy * ny + s.vz * nz;
  if (d < 0) (s.vx -= d * nx), (s.vy -= d * ny), (s.vz -= d * nz);
}

// Push the capsule out of whatever it overlaps. Returns the best floor found.
function resolve(s, col) {
  let floor = null;
  s.skid = false;
  for (let pass = 0; pass < 5; pass++) {
    let deep = 0.0005, b = null;
    for (const c of centers(s.h, s.frame))
      col.sphere(s.x, s.y + c, s.z, s.frame.r, (nx, ny, nz, depth, tag, py) => {
        if (depth > deep) (deep = depth), (b = { nx, ny, nz, depth, tag, py });
        if (ny > WALK && (!floor || ny > floor.ny)) floor = { nx, ny, nz, tag };
        else if (ny > 0.3) s.skid = true;
      });
    if (!b) break;
    if (b.ny > WALK) {
      s.y += b.depth / b.ny;
      if (s.vy < 0 && b.tag !== TAG.BOUNCE) s.vy = 0;
    } else {
      s.x += b.nx * b.depth;
      s.z += b.nz * b.depth;
      // A grounded body never gets shoved upward by a steep face.
      if (b.ny < 0 || s.mode === "air" || s.dive) s.y += b.ny * b.depth;
      const l = Math.hypot(b.nx, b.nz);
      if (l > 0.2 && s.mode !== "air" && !s.dive) clip(s, b.nx / l, 0, b.nz / l);
      else clip(s, b.nx, b.ny, b.nz);
    }
  }
  return floor;
}

const climbable = (hit) => hit && hit.tag === TAG.NORMAL && hit.ny < 0.68 && hit.ny > -0.62;

// low: only accept a running vault (sprinting hops low obstacles by itself).
function tryMantle(s, col, dx, dz, fromClimb, low) {
  const pace = Math.hypot(s.vx, s.vz);
  for (const f of pace > 4 && !fromClimb ? [0.2, 0.42, 0.75] : [0.2, 0.42]) {
    const x = s.x + dx * (R + f), z = s.z + dz * (R + f);
    const top = col.ray(x, s.y + REACH, z, 0, -1, 0, REACH - 0.4);
    if (!top || top.ny < 0.72 || top.tag === TAG.BOUNCE) continue;
    const rise = top.y - s.y;
    // Is there really a face to climb over, room above it and room on top?
    const face = col.ray(s.x, s.y + rise - 0.14, s.z, dx, 0, dz, R + f + 0.3);
    if (!face || face.ny > 0.55 || face.tag === TAG.SLICK) continue; // a round stone is pushed, not climbed
    if (!fits(col, x, top.y + 0.03, z, LOW, 0.03, s.frame)) continue;
    if (col.ray(s.x, s.y + 0.6, s.z, 0, 1, 0, Math.max(0.1, rise - 0.2))) continue;
    if (!open(col, s.x, top.y + 0.38, s.z, x, z)) continue; // the inside of a roof is no floor
    const speed = pace, vault = !fromClimb && rise < 1.15 && speed > 3.4;
    if (low && !vault) continue;
    s.mantle = {
      x0: s.x, y0: s.y, z0: s.z, x1: x, y1: top.y + 0.01, z1: z, t: 0, dx, dz,
      time: vault ? 0.22 : 0.26 + rise * 0.13, exit: vault ? Math.max(speed, 5.4) : 2.4, vault,
    };
    s.mode = "mantle";
    s.yaw = Math.atan2(dx, dz);
    s.vx = s.vy = s.vz = 0;
    s.events.push(vault ? "vault" : "mantle");
    return true;
  }
  return false;
}

// Can the chest pass level from here to there, with nothing in between?
const open = (col, ax, y, az, bx, bz) => col.clear(ax, y, az, bx, y, bz);

function attach(s, col, dx, dz) {
  if (s.release > 0 || s.tired || s.h < 1) return false;
  for (const up of [0.72, 1.05, 0.35]) {
    const hit = col.ray(s.x, s.y + up, s.z, dx, 0, dz, R + 0.34);
    if (!hit) continue;
    if (hit.tag === TAG.SLICK && hit.ny < 0.6) {
      s.events.push("slick");
      return false;
    }
    if (!climbable(hit) || -(hit.nx * dx + hit.nz * dz) < 0.45) continue;
    s.mode = "climb";
    s.nx = hit.nx; s.ny = hit.ny; s.nz = hit.nz;
    // Arriving with speed carries a little way up the wall.
    s.w = [0, Math.max(0, Math.min(3, s.vy * 0.4)), 0];
    s.vx = s.vy = s.vz = 0;
    s.leap = 0;
    s.lost = 0;
    s.events.push("grab");
    return true;
  }
  return false;
}

function drop(s, wait = 0.3) {
  s.mode = "air";
  s.release = wait;
  s.leap = 0;
}

// What the surface is like under the climber: five feelers, averaged, so a bulging wall, a
// root or a cave mouth reads as one continuous slope instead of a series of facets.
const HOLD = 0.4, HALFWAY = 0.62;
function feel(col, cx, cy, cz, n, t, r, out) {
  let k = 0, x = 0, y = 0, z = 0, d = 0;
  for (const [a, b, w] of [[0, 0, 2], [0.34, 0, 1], [-0.34, 0, 1], [0, 0.24, 1], [0, -0.24, 1]]) {
    const ox = cx + t[0] * a + r[0] * b, oy = cy + t[1] * a + r[1] * b, oz = cz + t[2] * a + r[2] * b;
    const h = col.ray(ox, oy, oz, -n[0], -n[1], -n[2], 1.0);
    if (!h || h.tag !== TAG.NORMAL || h.ny < -0.75) continue;
    k += w; x += h.nx * w; y += h.ny * w; z += h.nz * w; d += h.d * w;
  }
  if (!k) return false;
  const l = Math.hypot(x, y, z) || 1;
  out.nx = x / l; out.ny = y / l; out.nz = z / l; out.d = d / k; out.k = k;
  return true;
}
// Under eaves or a jutting ledge with nowhere to go but up: reach out for the lip and swing over it.
function overLip(s, col, ex, ez) {
  const cx = s.x, cy = s.y + HALFWAY, cz = s.z, roof = col.ray(cx, cy, cz, 0, 1, 0, 1.15);
  if (!roof || roof.ny > -0.25) return false;
  for (const low of [0, 0.45]) for (let o = 0.6; o < 2.6; o += 0.2) {
    if (low && !col.clear(cx, cy, cz, cx, cy - low, cz)) break;
    const x = cx + ex * o, z = cz + ez * o, y = cy - low;
    if (!col.clear(cx, y, cz, x, y, z)) break;
    if (col.touches(x, y, z, 0.3) || col.ray(x, y, z, 0, 1, 0, 2.7 + low)) continue;
    const ix = x - ex * 0.62, iz = z - ez * 0.62, top = open(col, x, cy + 2.6, z, ix, iz) && col.ray(ix, cy + 2.6, iz, 0, -1, 0, 2.6);
    if (!top || top.ny < 0.15 || top.tag !== TAG.NORMAL || top.back) continue;
    // Up, across and in, at the height the chest will really be: the inside of a thick roof looks like a floor.
    const over = top.y + 0.8; if (!col.clear(x, y, z, x, over, z) || !open(col, x, over, z, ix, iz) || !col.clear(ix, over, iz, ix, top.y + 0.1, iz)) continue;
    const stand = top.ny > WALK && fits(col, ix, top.y + 0.03, iz, LOW, 0.03, s.frame), k = stand ? 0 : HOLD;
    const x1 = top.x + top.nx * k, y1 = stand ? top.y + 0.01 : top.y + top.ny * k - HALFWAY, z1 = top.z + top.nz * k;
    if (!stand && (top.ny > 0.68 || col.touches(x1, y1 + HALFWAY, z1, 0.26))) continue;
    s.mantle = { x0: s.x, y0: s.y, z0: s.z, x1, y1, z1, t: 0, dx: -ex, dz: -ez, time: 0.85, exit: 1.6, vault: false, out: { x: cx + ex * o * 1.25, z: cz + ez * o * 1.25 }, hold: stand ? null : [top.nx, top.ny, top.nz] };
    s.mode = "mantle"; s.stamina -= 0.05; s.w = null; s.vx = s.vy = s.vz = 0; s.events.push("mantle");
    return true;
  }
  return false;
}
const F = {};
function climb(s, u, dt, col, T) {
  let n = [s.nx, s.ny, s.nz];
  const flat = Math.hypot(n[0], n[2]) || 1, fx = -n[0] / flat, fz = -n[2] / flat;
  const turn = Math.atan2(fx, fz) - s.yaw;
  s.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-14 * dt));
  if (u.dropPressed || s.stamina <= 0) {
    if (s.stamina <= 0) s.tired = true;
    s.vx = n[0] * 1.5; s.vz = n[2] * 1.5; s.vy = 0;
    return drop(s, 0.45);
  }
  // Up the surface, and to the climber's right along it
  const q = Math.sqrt(1 - n[1] * n[1]) || 1, t = [(-n[1] * n[0]) / q, q, (-n[1] * n[2]) / q], r = [-fz, 0, fx];
  if (u.jumpPressed && s.leap <= 0) {
    s.buffer = 0;
    if (u.f > -0.3 && Math.hypot(u.f, u.r) > 0.3) {
      const l = Math.hypot(u.f, u.r);
      s.leap = 0.34;
      s.lx = (t[0] * u.f + r[0] * u.r) / l; s.ly = (t[1] * u.f) / l; s.lz = (t[2] * u.f + r[2] * u.r) / l;
      s.stamina -= T.leapCost;
      s.events.push("leap");
    } else {
      s.vx = (n[0] / flat) * T.wallKick; s.vz = (n[2] / flat) * T.wallKick; s.vy = T.jump * 0.9;
      s.yaw = Math.atan2(n[0], n[2]);
      drop(s, 0.25);
      s.cut = false;
      s.events.push("walljump");
      return;
    }
  }
  // Limbs have weight: speed builds and settles, and overhangs are slower than slabs.
  const w = s.w || (s.w = [0, 0, 0]);
  if (s.leap > 0) {
    const v = T.leap * Math.min(1, s.leap / 0.18);
    w[0] = s.lx * v; w[1] = s.ly * v; w[2] = s.lz * v;
    s.leap -= dt;
  } else {
    const l = Math.max(1, Math.hypot(u.f, u.r)), v = (T.climb * (n[1] < -0.1 ? 0.7 : 1 + Math.max(0, n[1]) * 0.7)) / l, k = 1 - Math.exp(-11 * dt);
    w[0] += ((t[0] * u.f + r[0] * u.r) * v - w[0]) * k; w[1] += (t[1] * u.f * v - w[1]) * k; w[2] += ((t[2] * u.f + r[2] * u.r) * v - w[2]) * k;
  }
  let cx = s.x, cy = s.y + HALFWAY, cz = s.z, dx = w[0] * dt, dy = w[1] * dt, dz = w[2] * dt, moved = Math.hypot(dx, dy, dz);
  const going = moved > 0.3 * dt;
  s.stamina -= (going ? T.climbDrain * (n[1] > 0.35 ? 0.5 : 1) : T.hangDrain) * dt;
  if (u.f > 0.2 || s.leap > 0) {
    const head = col.ray(cx, cy + 0.6, cz, fx, 0, fz, 0.95);
    if ((!head || head.ny > 0.6) && tryMantle(s, col, fx, fz, true)) return void (s.w = null);
    if (s.leap <= 0 && u.f > 0.2 && overLip(s, col, -fx, -fz)) return;
  }
  if (dy < 0) {
    const g = col.ray(cx, cy, cz, 0, -1, 0, HALFWAY + 0.08);
    if (g && g.ny > WALK) return (s.w = null), drop(s, 0.25);
  }
  const lean = (h, k) => { n = [n[0] + (h.nx - n[0]) * k, n[1] + (h.ny - n[1]) * k, n[2] + (h.nz - n[2]) * k]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); };
  if (going) {
    const mx = dx / moved, my = dy / moved, mz = dz / moved, ahead = col.ray(cx, cy, cz, mx, my, mz, 0.38 + moved);
    if (ahead) {
      // Something juts out: swing onto it if it can be held, or slide along it.
      if (climbable(ahead)) lean(ahead, 1 - Math.exp(-9 * dt));
      else if (ahead.tag === TAG.SLICK) s.events.push("slick");
      const into = dx * ahead.nx + dy * ahead.ny + dz * ahead.nz;
      if (into < 0) (dx -= ahead.nx * into), (dy -= ahead.ny * into), (dz -= ahead.nz * into);
    }
  }
  if (feel(col, cx + dx, cy + dy, cz + dz, n, t, r, F)) (cx += dx), (cy += dy), (cz += dz), (s.travel += Math.hypot(dx, dy, dz));
  else {
    // Past an edge: reach back around it.
    let round = null;
    if (going) {
      const mx = dx / moved, my = dy / moved, mz = dz / moved;
      for (const [a, b] of [[0.5, 0.35], [0.62, 0.75]]) {
        const ox = cx + mx * a - n[0] * b, oy = cy + my * a - n[1] * b, oz = cz + mz * a - n[2] * b;
        if (!col.clear(cx, cy, cz, cx + mx * a, cy + my * a, cz + mz * a)) break;
        round = col.ray(ox, oy, oz, -mx, -my, -mz, a + 0.5);
        if (climbable(round) || (round && round.ny > WALK)) break;
        round = null;
      }
    }
    if (round && round.ny <= WALK) {
      const k = 1 - Math.exp(-13 * dt), gx = round.x + round.nx * HOLD, gy = round.y + round.ny * HOLD, gz = round.z + round.nz * HOLD;
      cx += (gx - cx) * k; cy += (gy - cy) * k; cz += (gz - cz) * k;
      lean(round, k);
      s.nx = n[0]; s.ny = n[1]; s.nz = n[2]; s.x = cx; s.y = cy - HALFWAY; s.z = cz; s.vx = s.vy = s.vz = 0;
      return;
    }
    if (!feel(col, cx, cy, cz, n, t, r, F)) {
      if ((s.lost = (s.lost || 0) + 1) < 5) return;
      s.w = null;
      return drop(s, 0.12);
    }
    w[0] *= 0.5; w[1] *= 0.5; w[2] *= 0.5;
  }
  s.lost = 0;
  lean(F, 1 - Math.exp(-12 * dt));
  const fix = (HOLD - F.d) * (1 - Math.exp(-22 * dt));
  cx += F.nx * fix; cy += F.ny * fix; cz += F.nz * fix;
  let px = 0, py = 0, pz = 0;
  col.sphere(cx, cy, cz, 0.3, (x, y, z, d) => { px += x * d; py += y * d; pz += z * d; });
  cx += px * 0.4; cy += py * 0.4; cz += pz * 0.4;
  s.nx = n[0]; s.ny = n[1]; s.nz = n[2]; s.x = cx; s.y = cy - HALFWAY; s.z = cz;
  s.vx = s.vy = s.vz = 0;
  // The slope has eased enough to stand on
  if (n[1] > 0.67) {
    const g = col.ray(cx, cy + 0.2, cz, 0, -1, 0, 1.5);
    if (g && g.ny > WALK && fits(col, cx, g.y + 0.05, cz, LOW, 0.03, s.frame)) { s.y = g.y + 0.02; s.mode = "ground"; s.h = LOW; s.vx = w[0]; s.vz = w[2]; s.gx = g.nx; s.gy = g.ny; s.gz = g.nz; s.w = null; s.coyote = T.coyote; s.release = 0.3; }
  }
}

function mantle(s, dt, col) {
  const m = s.mantle;
  m.t = Math.min(1, m.t + dt / m.time);
  const ease = (a, b) => {
    const k = Math.min(1, Math.max(0, (m.t - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const up = ease(0, m.vault ? 0.7 : 0.72), on = ease(m.vault ? 0 : 0.4, 1);
  s.x = m.x0 + (m.x1 - m.x0) * on; s.z = m.z0 + (m.z1 - m.z0) * on;
  s.y = m.y0 + (m.y1 - m.y0) * up + (m.vault ? Math.sin(m.t * Math.PI) * 0.12 : 0);
  if (m.out) {
    const k = m.t * m.t * (3 - 2 * m.t), i = 1 - k, a = i * i * i, b = 3 * i * i * k, c = 3 * i * k * k, d = k * k * k;
    s.x = (a * m.x0) + (b + c) * m.out.x + d * m.x1; s.z = (a * m.z0) + (b + c) * m.out.z + d * m.z1; s.y = (a + b) * m.y0 + (c + d) * m.y1;
  }
  s.h = LOW;
  if (m.t < 1) return;
  if (m.hold) {
    [s.nx, s.ny, s.nz] = m.hold; s.mode = "climb"; s.h = STAND; s.lost = 0; s.leap = 0; s.w = [0, 0, 0]; s.mantle = null;
    return;
  }
  s.mode = "ground";
  s.coyote = TUNE.coyote;
  s.vx = m.dx * m.exit; s.vz = m.dz * m.exit; s.vy = 0;
  s.mantle = null;
}

// ---- Ropes. Hand over hand, whichever way you want to go. Steep ones climb like a ladder.
export function ropePoint(q, u, out = {}) {
  out.x = q.a.x + (q.b.x - q.a.x) * u; out.z = q.a.z + (q.b.z - q.a.z) * u; out.y = q.a.y + (q.b.y - q.a.y) * u - 4 * q.sag * u * (1 - u);
  return out;
}
const HANG = 1.6, P0 = {}, P1 = {};
function onRope(s, u, dt, T, col) {
  const q = s.rope, L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y, q.b.z - q.a.z), e = 0.5 / L;
  ropePoint(q, Math.max(0, q.u - e), P0); ropePoint(q, Math.min(1, q.u + e), P1);
  const l = Math.hypot(P1.x - P0.x, P1.y - P0.y, P1.z - P0.z) || 1, tx = (P1.x - P0.x) / l, ty = (P1.y - P0.y) / l, tz = (P1.z - P0.z) / l, h = Math.hypot(tx, tz);
  // Walking onto the top of one means down, until you let go of the stick.
  const held = Math.hypot(u.x, u.z); if (held < 0.2 && Math.abs(u.f) < 0.2) q.down = false;
  const along = q.down ? -held * Math.sign(q.b.y - q.a.y) : q.steep ? u.f * Math.sign(q.b.y - q.a.y) : h > 0.05 ? (u.x * tx + u.z * tz) / h : 0, dir = Math.abs(along) > 0.25 ? Math.sign(along) : 0, rise = dir * ty;
  const top = (!dir ? 0 : q.fast ? 4.6 : q.steep ? 3.1 : rise > 0 ? 3.9 - 2.2 * rise : 4.2 + 11 * -rise) * (T.rope || 1);
  q.v += (dir * Math.min(T.zip, top) * Math.min(1, Math.abs(along) * 1.3) - q.v) * (1 - Math.exp(-(dir ? (rise < 0 ? 2.2 : 7) : 8) * dt));
  q.u += (q.v * dt) / L;
  s.travel += Math.abs(q.v) * dt;
  if (dir && !q.steep) { const d = Math.atan2(tx * dir, tz * dir) - s.yaw; s.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-10 * dt)); }
  const off = u.jumpPressed || u.dropPressed, end = (q.u < 0.012 && dir < 0) || (q.u > 0.988 && dir > 0);
  q.u = Math.min(1 - 0.006, Math.max(0.006, q.u));
  ropePoint(q, q.u, P0);
  // The body swings out behind the hands as it speeds up.
  s.x = P0.x; s.z = P0.z; s.y = P0.y - HANG; s.vx = tx * q.v; s.vy = ty * q.v; s.vz = tz * q.v;
  if (q.steep) { const k = Math.atan2(q.fx ?? 0, q.fz ?? 1); s.yaw = k; }
  s.stamina = Math.min(1, s.stamina + (rise > 0 && dir && !q.fast ? -0.022 : 0.05) * dt);
  // Feet find the ground where the rope runs low.
  const g = col.ray(s.x, s.y + 1.1, s.z, 0, -1, 0, 1.1);
  if (g && g.ny > WALK && dir && !q.steep && g.y > s.y + 0.4 && (dir > 0 ? q.u > 0.15 : q.u < 0.85) && fits(col, s.x, g.y + 0.03, s.z, LOW, 0.03, s.frame)) { s.y = g.y + 0.02; s.rope = null; s.ropeWait = 0.9; s.mode = "ground"; return; }
  if (end || off || s.stamina <= 0) {
    s.rope = null; s.ropeWait = end ? 0.8 : 0.45; s.buffer = 0;
    if (end) {
      // Step across onto whatever the rope is tied to.
      let best = null, score = 9;
      for (const d of [0.7, 1.1, 1.6, 2.1]) for (let i = 0; i < 12; i++) {
        const a = i * 0.5236, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, f = col.ray(x, P0.y + 0.5, z, 0, -1, 0, 3.4);
        if (!f || f.ny < 0.75) continue;
        const v = d * 0.5 + Math.abs(f.y - s.y) * 0.8 - (Math.sin(a) * tx + Math.cos(a) * tz) * dir * 0.25 - (q.steep ? (f.y - s.y) * dir * 0.7 : 0) + (open(col, s.x, P0.y + 0.5, s.z, x, z) ? 0 : 4);
        if (v < score && fits(col, x, f.y + 0.04, z, STAND, 0.05, s.frame)) (score = v), (best = f);
      }
      if (best) { const x = best.x - s.x, z = best.z - s.z, m = Math.hypot(x, z) || 1; s.mantle = { x0: s.x, y0: s.y, z0: s.z, x1: best.x, y1: best.y + 0.01, z1: best.z, t: 0, dx: x / m, dz: z / m, time: 0.42, exit: 1.5, vault: true }; s.mode = "mantle"; s.vx = s.vy = s.vz = 0; s.events.push("mantle"); return; }
      // Nothing flat up there: carry on up the wall or the roof with bare paws.
      if (q.steep && dir * (q.b.y - q.a.y) > 0 && !off) { s.release = 0; s.vy = 0; if (attach(s, col, q.fx ?? 0, q.fz ?? 1)) return; }
    }
    s.vy = u.jumpPressed ? T.jump * 0.8 : 0; s.vx = s.vx * 0.85 + (u.jumpPressed ? u.x * 3 : 0); s.vz = s.vz * 0.85 + (u.jumpPressed ? u.z * 3 : 0);
    s.cut = false;
    drop(s, 0.25);
  }
}
export function nearRope(s, ropes, reach = 1.25) {
  let best = null, least = reach;
  const hy = s.y + HANG - 0.1;
  for (const q of ropes) {
    const dx = q.b.x - q.a.x, dy = q.b.y - q.a.y, dz = q.b.z - q.a.z, l2 = q.steep ? dy * dy : dx * dx + dz * dz;
    const u = Math.min(0.99, Math.max(0.01, (q.steep ? (hy - q.a.y) * dy : (s.x - q.a.x) * dx + (s.z - q.a.z) * dz) / l2));
    ropePoint(q, u, P0);
    const d = Math.hypot(P0.x - s.x, (P0.y - hy) * 0.8, P0.z - s.z);
    if (d < least) (least = d), (best = { q, u, d });
  }
  return best;
}
function grabRope(s, u, env, wish) {
  if (s.ropeWait > 0 || s.release > 0) return false;
  const near = nearRope(s, env.ropes || []);
  if (!near || (near.q.fast && wish < 0.3)) return false; // brushing past a ladder is not climbing it
  let down = false; const { q, u: at } = near, dx = q.b.x - q.a.x, dz = q.b.z - q.a.z, l = Math.hypot(dx, dz) || 1, along = (u.x * dx + u.z * dz) / l, air = s.mode === "air" || s.mode === "glide";
  if (!air) {
    ropePoint(q, at, P0);
    const tx = P0.x - s.x, tz = P0.z - s.z, m = Math.hypot(tx, tz) || 1;
    // On foot: walk into a hanging rope, or walk along one that is within reach and leaving.
    if (q.steep ? m > 0.8 || (u.x * tx + u.z * tz) / m < 0.5 : !((at < 0.16 && along > 0.6) || (at > 0.84 && along < -0.6)) || wish < 0.5) return false;
    if (q.steep) (q.fx = tx / m), (q.fz = tz / m), (down = at > 0.6);
  } else if (q.steep) { const m = Math.hypot(s.vx, s.vz); if (m > 0.5) (q.fx = s.vx / m), (q.fz = s.vz / m); else (q.fx = Math.sin(s.yaw)), (q.fz = Math.cos(s.yaw)); }
  if (q.face) [q.fx, q.fz] = q.face;
  s.rope = { a: q.a, b: q.b, sag: q.sag, steep: q.steep, fast: q.fast, item: q.item, down, fx: q.fx, fz: q.fz, u: at, v: q.steep ? 0 : ((s.vx * dx + s.vz * dz) / l) * 0.7 };
  s.mode = "zip";
  s.h = STAND;
  s.events.push("zip");
  return true;
}

// ---- Boats. The bow comes round towards where you want to go, and the hull keeps its way.
function row(s, u, dt, env, T) {
  const { col } = env, wish = Math.min(1, Math.hypot(u.x, u.z)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), d = wish > 0.2 ? wrap(Math.atan2(u.x, u.z) - s.yaw) : 0, back = Math.abs(d) > 2.3, want = back ? wrap(d + Math.PI) : d;
  s.spin = (s.spin || 0) + ((wish > 0.2 ? Math.max(-1.5, Math.min(1.5, want * 2)) : 0) - (s.spin || 0)) * (1 - Math.exp(-3.2 * dt));
  const goal = wish * (back ? -3 : T.row) * Math.max(0.12, Math.cos(want)), rate = (Math.abs(goal) > Math.abs(s.oar || 0) ? 3.6 : 2.2) * dt;
  s.oar = (s.oar || 0) + Math.max(-rate, Math.min(rate, goal - (s.oar || 0)));
  const yaw = s.yaw + s.spin * dt, x = s.x + Math.sin(yaw) * s.oar * dt, z = s.z + Math.cos(yaw) * s.oar * dt, w = env.water(s.x, s.z);
  const depth = (x, z, a) => Math.min(...[-2, 0, 2].map((l) => { const X = x + Math.sin(a) * l, Z = z + Math.cos(a) * l; return env.water(X, Z) - col.height(X, Z); })), bump = (x, z, a) => [-1.6, 0, 1.6].some((l) => col.touches(x + Math.sin(a) * l, w + 0.4, z + Math.cos(a) * l, 0.72));
  const ok = (x, z, a) => { const n = depth(x, z, a); return (n > 0.42 || n > depth(s.x, s.z, s.yaw)) && (!bump(x, z, a) || bump(s.x, s.z, s.yaw)) && Math.abs(env.water(x, z) - w) < 0.3 && Math.hypot(x, z) < (env.limit || 1e9); };
  s.events.length = 0;
  if (ok(x, z, yaw)) { s.vx = (x - s.x) / dt; s.vz = (z - s.z) / dt; s.x = x; s.z = z; s.yaw = yaw; s.push = 0; }
  else { if (Math.abs(s.oar) > 2) s.events.push("bump"); s.oar *= -0.15; s.spin *= -0.3; s.vx = s.vz = 0; s.push = wish > 0.4 ? s.push + dt : 0; }
  // Keep pulling against the shore and you step out onto it.
  const land = () => [2.4, 3.2, 4].some((l) => { const h = col.ray(s.x + (u.x / wish) * l, w + 2.2, s.z + (u.z / wish) * l, 0, -1, 0, 2.7); return h && h.ny > WALK; });
  if (u.jumpPressed || u.dropPressed || (s.push > 0.45 && land())) (s.push = 0), s.events.push("ashore");
  s.y += (w + 0.1 - s.y) * (1 - Math.exp(-10 * dt)); s.vy = 0; s.h = STAND; s.rope = null; s.stamina = Math.min(1, s.stamina + T.regen * dt); s.tired = false;
}
// Is there a low opening ahead that a crawling rabbit fits and a standing one does not?
function tight(s, col, wx, wz) {
  return [0.36, 0.8].every((d) => {
    const x = s.x + wx * d, z = s.z + wz * d;
    return !fits(col, x, s.y + 0.1, z, STAND, 0.03, s.frame) && fits(col, x, s.y + 0.08, z, LOW, 0.05, s.frame);
  });
}

// u: { x, z } camera-relative wish in world space, { f, r } raw stick, jump/jumpPressed.
// Everything else happens by itself: sprinting after a short run, vaulting, climbing what
// you push against, crawling or sliding under what is low, catching ropes. A press of jump in the
// air opens the leaf until it is let go of; holding on through a jump opens it for as long as you
// hold. drop lets go of a rope, a wall or the leaf.
// Nobody leaves the world or the Tag ring, however they travel. Whoever is outside already can move
// about and come back in, but gets no further away. They are never pulled in from a distance: with rock
// in between that was undone at every step, and they hung in the air for good.
function edge(s, env, x0, y0, z0) {
  const cx = env.ring?.x || 0, cz = env.ring?.z || 0, r = Math.max(env.ring?.r || env.limit || Infinity, Math.hypot(x0 - cx, z0 - cz)), x = s.x - cx, z = s.z - cz, d = Math.hypot(x, z);
  if (d <= r) return;
  if (GUIDED.has(s.mode)) {
    s.x = x0; s.y = y0; s.z = z0; s.vx = s.vy = s.vz = 0;
    if (s.mode !== "row") { s.rope = s.mantle = null; s.ropeWait = 0.9; s.cut = false; drop(s, 0.25); }
  } else { s.x = cx + (x / d) * r; s.z = cz + (z / d) * r; clip(s, -x / d, 0, -z / d); }
}
const chest = (s) => s.y + (s.mode === "climb" ? HALFWAY : 0.36), GUIDED = new Set(["mantle", "zip", "row"]);
export function step(s, u, dt, env, T = TUNE) {
  if (T.frame) s.frame = T.frame;
  const { x, y, z, mode } = s, c = chest(s); move(s, u, dt, env, T); edge(s, env, x, y, z);
  if (GUIDED.has(mode) || GUIDED.has(s.mode)) return;
  // Nobody passes through a surface from its outside. Coming out of one is always allowed.
  const e = chest(s), dx = s.x - x, dy = e - c, dz = s.z - z, l = Math.hypot(dx, dy, dz); if (l < 1e-5) return;
  // A climber squeezed between a wall and the land beneath it is pushed out by both at once, and used to be
  // pressed down through the land. There is nothing below that, so let go of the wall and stand on it.
  if (s.mode === "climb" && e < env.col.height(s.x, s.z) + 0.2) {
    s.x = x; s.z = z; s.y = Math.max(y, env.col.height(x, z)); s.vx = s.vy = s.vz = 0; s.w = null; drop(s, 0.4);
    return;
  }
  const hit = env.col.ray(x, c, z, dx / l, dy / l, dz / l, l, false);
  if (!hit || hit.back) return;
  s.x = x; s.z = z; s.y = c - (chest(s) - s.y); s.vx = s.vy = s.vz = 0; if (s.w) s.w = [0, 0, 0]; s.leap = 0;
}
const rolls = (s, falling, u, T) => falling < -ROLL.fall && !u.crouch && !T.laden && Math.hypot(s.vx, s.vz) > ROLL.pace && u.x * s.vx + u.z * s.vz > 0;
function move(s, u, dt, env, T) {
  const { col } = env;
  s.events.length = 0;
  s.release -= dt;
  s.stun -= dt; s.shut -= dt; s.roll -= dt;
  s.buffer = u.jumpPressed ? T.buffer : s.buffer - dt;
  if (s.mode === "row") return row(s, u, dt, env, T);
  if (s.mode === "mantle") return mantle(s, dt, col);
  if (s.mode === "zip") return onRope(s, u, dt, T, col);
  s.ropeWait -= dt;
  if (s.mode !== "climb" && s.mode !== "slide" && env.ropes && grabRope(s, u, env, Math.hypot(u.x, u.z))) return;
  if (s.mode === "climb") return climb(s, u, dt, col, T);

  // Rising air fills the glider by itself.
  // Air that catches anybody who falls off a world in the sky never takes no for an answer.
  const rescue = env.updrafts?.back?.(s), lift = rescue || env.updrafts?.find((q) => (s.x - q.x) ** 2 + (s.z - q.z) ** 2 < q.r * q.r && s.y > q.y - 2 && s.y < q.h);
  if (lift && (rescue || !(s.shut > 0)) && (s.mode === "air" || (s.mode === "ground" && u.jumpPressed)) && (rescue || !u.crouch)) { s.mode = "glide"; s.sticky = true; s.vy = Math.max(s.vy, 3); s.buffer = 0; s.events.push("updraft"); }
  const wish = Math.min(1, Math.hypot(u.x, u.z)), wx = wish ? u.x / Math.hypot(u.x, u.z) : 0,
    wz = wish ? u.z / Math.hypot(u.x, u.z) : 0;
  const speed = Math.hypot(s.vx, s.vz);

  // Water
  const depth = env.water ? env.water(s.x, s.z, s.y) - s.y : 0;
  if (depth > 0.95 && s.mode !== "swim") {
    s.mode = "swim";
    s.events.push("splash");
  } else if (s.mode === "swim" && depth < 0.7) s.mode = "air";
  // Under water. Going down is a choice, and so is coming up, unless the breath runs out: then you
  // float up by yourself, none the worse. Swimming out of a cave's air puts you straight under.
  if (s.mode !== "swim") s.dive = false;
  else if (!s.dive && (u.divePressed || depth - s.wet > 1.2 && s.wet > 0.4)) { s.dive = true; s.under = 0; s.plunge = !!u.divePressed; if (s.plunge) s.vy = Math.min(s.vy, -2.4); s.events.push("dive"); }
  if (s.dive && (s.under += dt) > 0.5 && depth < 1.1 && (s.gasp || !(u.rise < 0))) { s.dive = false; s.events.push("surface"); }
  s.wet = Math.max(0, depth);
  if (s.dive && depth > 1.2 && !T.gills) s.air = Math.max(0, s.air - dt / T.breath); else s.air = Math.min(1, s.air + dt / 2.5);
  if (s.air <= 0 && !s.gasp) (s.gasp = true), s.events.push("gasp"); if (s.air > 0.3) s.gasp = false;

  const grounded = s.mode === "ground" || s.mode === "slide";
  s.coyote = grounded || s.mode === "swim" ? T.coyote : s.coyote - dt;

  // Posture
  s.airT = grounded ? 0 : s.airT + dt;
  s.runT = s.mode === "ground" && wish > 0.9 && speed > 4.6 ? Math.min(1, s.runT + dt) : s.mode === "ground" ? Math.max(0, s.runT - 5 * dt) : s.runT;
  const wasDuck = s.duck, k0 = wish ? 1 : speed || 1;
  s.duck = s.mode === "ground" || s.mode === "slide" ? (wish > 0.3 || speed > 1) && tight(s, col, wish ? wx : s.vx / k0, wish ? wz : s.vz / k0) : false;
  const crouch = u.crouch || s.duck;
  if (s.mode === "ground" && ((u.crouchPressed && speed > 5.8) || (s.duck && !wasDuck && s.h > 1 && speed > 6.4))) {
    s.mode = "slide";
    const k = (speed + T.slideBoost) / speed;
    (s.vx *= k), (s.vz *= k);
    s.events.push("slide");
  }
  if (s.mode === "slide" && ((!crouch && fits(col, s.x, s.y, s.z, STAND, 0.03, s.frame)) || speed < 2.6)) s.mode = "ground";
  const low = (crouch && s.mode !== "swim") || s.mode === "slide";
  if (low) s.h = LOW;
  // Somebody big has come in where only somebody small can stand.
  else if (s.h === STAND && s.frame.tall > STAND && grounded && !headroom(col, s.x, s.y, s.z, s.frame)) s.h = LOW;
  else if (s.h < STAND && headroom(col, s.x, s.y, s.z, s.frame)) s.h = STAND;

  // Jump, or catch what is in front of us instead
  const wantsWall = wish > 0.3 && !low;
  if (wantsWall && s.mode !== "swim") {
    const air = s.mode === "air" || s.mode === "glide";
    if ((air && s.release <= 0 && s.vy < 5.5) || (grounded && s.buffer > 0)) {
      if (tryMantle(s, col, wx, wz) || attach(s, col, wx, wz)) {
        s.buffer = 0;
        return;
      }
    }
  }
  if (wantsWall && s.mode === "ground") {
    if (speed > 3.8 && tryMantle(s, col, wx, wz, false, true)) return;
    // Lean into something for a moment and the rabbit starts up it.
    const face = [0.72, 0.4].map((up) => col.ray(s.x, s.y + up, s.z, wx, 0, wz, R + 0.2)).find((h) => h && h.ny < 0.6 && -(h.nx * wx + h.nz * wz) > 0.7);
    s.push = face ? s.push + dt : 0;
    if (s.push > 0.14 && s.release <= 0 && (tryMantle(s, col, wx, wz) || attach(s, col, wx, wz))) return void (s.push = 0);
  } else if (s.mode !== "swim") s.push = 0;
  // Out of the water: haul up over an edge, or start up whatever stands in the way.
  if (s.mode === "swim" && wish && (!s.dive || (depth < 1.7 && !(u.rise < 0)))) {
    const face = [0.35, 0.72].map((up) => col.ray(s.x, s.y + up, s.z, wx, 0, wz, R + 0.3)).find((h) => h && h.ny < 0.68);
    s.push = face ? s.push + dt : 0;
    if ((s.buffer > 0 || s.push > 0.12) && (tryMantle(s, col, wx, wz) || (face && attach(s, col, wx, wz)))) return void (s.push = 0);
  }
  if (s.buffer > 0 && s.coyote > 0 && s.stun <= 0 && !s.dive) {
    if (s.h === STAND || s.mode === "slide" || headroom(col, s.x, s.y, s.z, s.frame)) {
      s.vy = s.mode === "swim" ? T.jump * 0.8 : T.jump;
      s.mode = "air";
      s.buffer = s.coyote = 0;
      s.cut = false;
      s.events.push("jump");
    }
  } else if (!u.jump && s.mode === "glide" && !s.sticky && !lift && (s.free = (s.free || 0) + dt) > 0.12) (s.mode = "air"), (s.free = 0);
  else if (s.mode === "air" && s.leaf && !s.tired && !(u.jumpPressed && s.vy < -3 && col.ray(s.x, s.y + 0.3, s.z, 0, -1, 0, 1.3)) && (u.jumpPressed || (u.jump && s.vy < -2.5 && s.airT > 0.3))) {
    s.mode = "glide"; s.sticky = !!u.jumpPressed;
    s.vy = Math.max(s.vy, 1.4);
    s.buffer = 0;
    s.events.push("glide");
  }

  // Horizontal velocity: quick to start, quicker to stop, commitment in the air
  const sprinting = (u.sprint || s.runT > 0.8) && wish > 0.5 && !s.tired && !low;
  let top = s.mode === "swim" ? T.swim * (u.sprint ? 1.4 : 1) * (s.dive ? Math.sqrt(1 - 0.75 * Math.min(1, (u.rise || 0) ** 2)) : 1) : s.mode === "glide" ? T.glideSpeed
    : s.h < 1 ? T.crouch : sprinting ? T.sprint : T.run;
  if (s.stun > 0) top *= 0.45; else if (s.roll > 0) top = Math.max(top, T.run * 1.1);
  if (s.mode === "slide") {
    const l = Math.max(0.01, speed), next = Math.max(0, speed - T.slideFriction * dt);
    s.vx = (s.vx / l) * next + s.gx * 19 * dt + wx * 7 * dt;
    s.vz = (s.vz / l) * next + s.gz * 19 * dt + wz * 7 * dt;
  } else {
    const tx = wx * top * wish, tz = wz * top * wish;
    const along = speed > 0.1 ? (s.vx * wx + s.vz * wz) / speed : 1;
    let rate = s.mode === "ground" ? (!wish ? T.brake : along < 0.2 ? T.turnBrake : T.accel)
      : s.mode === "swim" ? 11 : s.mode === "glide" ? 9 : wish ? T.airAccel : 5;
    // Momentum from a slide, zip or leap bleeds off instead of vanishing.
    if (speed > top && along > 0.6 && wish) rate = s.mode === "ground" ? 13 : 2.5;
    const dx = tx - s.vx, dz = tz - s.vz, l = Math.hypot(dx, dz), k = l ? Math.min(1, (rate * dt) / l) : 0;
    s.vx += dx * k; s.vz += dz * k;
  }
  if (Math.hypot(s.vx, s.vz) > 0.5 && (wish || s.mode === "slide")) {
    const a = s.mode === "slide" ? Math.atan2(s.vx, s.vz) : Math.atan2(wx, wz),
      d = Math.atan2(Math.sin(a - s.yaw), Math.cos(a - s.yaw));
    s.yaw += d * (1 - Math.exp(-(s.mode === "air" ? 7 : s.mode === "glide" ? 4 : 17) * dt));
  }

  // Vertical velocity: hold for height, tap for a hop, fall with weight
  if (s.mode === "swim") {
    // Swimming down or up takes from swimming along. Near the top it slows, so that nobody shoots out. One press takes you well under. Close to the top you drift up.
    const up = s.gasp ? 1 : u.rise ? Math.max(-1, Math.min(1, u.rise)) : s.under < 0.6 && s.plunge ? -0.85 : depth < 1.9 && s.under > 0.6 ? 0.2 : 0, target = s.dive ? Math.min(up * T.swim * (s.gasp ? 1 : 0.85) * (u.sprint ? 1.4 : 1), Math.max(0.6, (depth - 0.8) * 5)) : (depth - 0.86) * 5;
    s.vy += (target - s.vy) * (1 - Math.exp(-(s.dive ? 5 : 7) * dt));
  } else if (s.mode === "glide") {
    const up = lift ? T.updraft * Math.min(1, (lift.h - s.y) / 6 + 0.15) : -T.glideFall;
    s.vy += (up - s.vy) * (1 - Math.exp(-(lift ? 2.4 : 3.4) * dt));
    if (!lift) s.stamina -= T.glideDrain * dt;
    if (u.jump) s.free = 0;
    if (s.stamina <= 0 || u.dropPressed) (s.mode = "air"), (s.shut = 1.2), (s.tired = s.stamina <= 0);
  } else if (s.mode === "air") {
    if (!u.jump && !s.cut && s.vy > 0) s.cut = true;
    const g = s.vy <= 0 ? T.gravityDown : s.cut && s.vy < T.jump ? T.gravityCut : s.vy < 1.4 ? T.gravityUp * 0.62 : T.gravityUp;
    s.vy = Math.max(-34, s.vy - g * dt);
  }

  // Move
  const was = s.mode, falling = s.vy;
  let floor = null;
  const steps = Math.max(1, Math.ceil((Math.hypot(s.vx, s.vy, s.vz) * dt) / 0.12)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const x0 = s.x, y0 = s.y, z0 = s.z, vx = s.vx, vz = s.vz;
    s.x += s.vx * h; s.z += s.vz * h;
    if (grounded && s.mode !== "air") {
      // Follow the slope so running downhill never turns into hopping.
      s.y -= ((s.gx * s.vx + s.gz * s.vz) / s.gy) * h;
    } else s.y += s.vy * h;
    floor = resolve(s, col) || (i ? floor : null);
    const want = Math.hypot(vx, vz) * h;
    if (grounded && s.mode !== "air" && want > 1e-4 && (s.x - x0) * vx + (s.z - z0) * vz < want * want * 0.55 / h) {
      const l = Math.hypot(vx, vz), nx = x0 + (vx / l) * Math.max(want, 0.1), nz = z0 + (vz / l) * Math.max(want, 0.1);
      const tread = col.ray(nx + (vx / l) * R * 0.7, y0 + 0.62, nz + (vz / l) * R * 0.7, 0, -1, 0, 0.6);
      if (tread && tread.ny > 0.7 && tread.tag !== TAG.BOUNCE && tread.y - y0 > 0.03 && fits(col, nx, tread.y + 0.02, nz, s.h, 0.06, s.frame)) {
        s.x = nx; s.y = tread.y + 0.01; s.z = nz; s.vx = vx; s.vz = vz;
        floor = tread;
      }
    }
  }
  // Scrabbling down something too steep: claws out, never a free fall.
  if (s.mode === "air" && s.skid && s.vy < -7) s.vy += (-7 - s.vy) * (1 - Math.exp(-6 * dt));
  if (s.mode === "swim") { if (floor && env.water(s.x, s.z, s.y) - s.y < 0.92 && wish) (s.mode = "ground"), (s.vy = 0), (s.gx = floor.nx), (s.gy = floor.ny), (s.gz = floor.nz); return; }
  // Hold on to the ground over small dips
  if (grounded && s.mode !== "air" && !floor) {
    const g = col.ray(s.x, s.y + 0.4, s.z, 0, -1, 0, 0.72);
    if (g && g.ny > WALK) (s.y = g.y), (floor = g);
    // Balanced on something too steep to stand on: give the feet a few steps to find their place.
    else if ((s.loose = s.loose + 1) < 6 && centers(s.h, s.frame).some((c) => col.touches(s.x, s.y + c - 0.06, s.z, s.frame.r))) floor = { nx: s.gx, ny: s.gy, nz: s.gz, tag: TAG.NORMAL };
  } else if (floor) s.loose = Math.max(0, s.loose - 1);
  if (floor && floor.tag === TAG.BOUNCE && falling <= 0.5) {
    s.vy = u.crouch ? T.bounce * 0.5 : T.bounce;
    s.mode = "air";
    s.cut = false;
    s.events.push("bounce");
  } else if (floor && (grounded ? s.mode !== "air" : falling <= 0.5)) {
    if (was === "air" || was === "glide") {
      s.events.push("land");
      s.impact = -falling;
      if (falling < -19) {
        if (u.crouch && speed > 4) (s.mode = "slide"), s.events.push("slide");
        else if (!T.soft && !rolls(s, falling, u, T)) s.stun = 0.32;
      }
      if (s.mode !== "slide" && rolls(s, falling, u, T)) (s.roll = ROLL.time), s.events.push("roll");
    }
    if (s.mode !== "slide") s.mode = "ground";
    s.gx = floor.nx; s.gy = floor.ny; s.gz = floor.nz;
    s.vy = 0;
  } else if (grounded && s.mode !== "air") {
    s.mode = "air";
    s.vy = 0;
    s.cut = true;
  }

  if (s.mode === "ground" || s.mode === "slide") s.stamina += T.regen * dt;
  s.stamina = Math.min(1, Math.max(0, s.stamina));
  if (s.stamina <= 0) s.tired = true;
  else if (s.stamina > 0.3) s.tired = false;
}
