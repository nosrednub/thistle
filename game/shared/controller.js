// The movement controller. Fixed 60 Hz steps, no rendering, no DOM.
// Position p is the point between the feet. Everything tunable lives in TUNE.
import { TAG } from "./collide.js";

export const DT = 1 / 60;
export const TUNE = {
  run: 5.4, sprint: 8.4, crouch: 2.5, swim: 3.4,
  accel: 42, brake: 48, turnBrake: 74, airAccel: 17,
  jump: 8.6, gravityUp: 22, gravityDown: 31, gravityCut: 58,
  coyote: 0.11, buffer: 0.14,
  climb: 2.7, leap: 7.2, wallKick: 6.6,
  slideFriction: 5.2, slideBoost: 1.6,
  glideFall: 1.9, glideSpeed: 9.4, bounce: 14.5, zip: 13,
  climbDrain: 0.105, hangDrain: 0.02, glideDrain: 0.09, leapCost: 0.17, regen: 0.42,
};
const R = 0.33, STAND = 1.25, LOW = 0.72, WALK = 0.64;
const REACH = 2.05; // highest ledge the paws can catch, from the feet

export function createBody(spawn) {
  return {
    x: spawn.x, y: spawn.y, z: spawn.z, vx: 0, vy: 0, vz: 0, yaw: spawn.yaw || 0,
    mode: "air", h: STAND, stamina: 1, tired: false, coyote: 0, buffer: 0, release: 0,
    nx: 0, ny: 0, nz: 1, gx: 0, gy: 1, gz: 0, leap: 0, lx: 0, ly: 0, lz: 0, stun: 0,
    travel: 0, leaf: false, runT: 0, push: 0, airT: 0, zipWait: 0, loose: 0, duck: false, zip: null, mantle: null, cut: false, events: [],
  };
}

const centers = (h) => (h > 1 ? [R, h / 2, h - R] : [R, Math.max(R, h - R)]);

export function fits(col, x, y, z, h, slack = 0.03) {
  return !centers(h).some((c) => col.touches(x, y + c + 0.02, z, R - slack));
}

function clip(s, nx, ny, nz) {
  const d = s.vx * nx + s.vy * ny + s.vz * nz;
  if (d < 0) (s.vx -= d * nx), (s.vy -= d * ny), (s.vz -= d * nz);
}

// Push the capsule out of whatever it overlaps. Returns the best floor found.
function resolve(s, col) {
  let floor = null;
  for (let pass = 0; pass < 5; pass++) {
    let deep = 0.0005, b = null;
    for (const c of centers(s.h))
      col.sphere(s.x, s.y + c, s.z, R, (nx, ny, nz, depth, tag, py) => {
        if (depth > deep) (deep = depth), (b = { nx, ny, nz, depth, tag, py });
        if (ny > WALK && (!floor || ny > floor.ny)) floor = { nx, ny, nz, tag };
      });
    if (!b) break;
    if (b.ny > WALK) {
      s.y += b.depth / b.ny;
      if (s.vy < 0 && b.tag !== TAG.BOUNCE) s.vy = 0;
    } else {
      s.x += b.nx * b.depth;
      s.z += b.nz * b.depth;
      // A grounded body never gets shoved upward by a steep face.
      if (b.ny < 0 || s.mode === "air") s.y += b.ny * b.depth;
      const l = Math.hypot(b.nx, b.nz);
      if (l > 0.2 && s.mode !== "air") clip(s, b.nx / l, 0, b.nz / l);
      else clip(s, b.nx, b.ny, b.nz);
    }
  }
  return floor;
}

const climbable = (hit) => hit && hit.tag === TAG.NORMAL && hit.ny < 0.6 && hit.ny > -0.45;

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
    if (!face || face.ny > 0.55) continue;
    if (!fits(col, x, top.y + 0.03, z, LOW)) continue;
    if (col.ray(s.x, s.y + 0.6, s.z, 0, 1, 0, Math.max(0.1, rise - 0.2))) continue;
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
    s.vx = s.vy = s.vz = 0;
    s.leap = 0;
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

function climb(s, u, dt, col, T) {
  const flat = Math.hypot(s.nx, s.nz) || 1, fx = -s.nx / flat, fz = -s.nz / flat;
  s.yaw = Math.atan2(fx, fz);
  if (u.crouchPressed || s.stamina <= 0) {
    if (s.stamina <= 0) s.tired = true;
    return drop(s);
  }
  // Tangent basis on the surface: t is up the wall, r is to the climber's right.
  const tl = Math.sqrt(1 - s.ny * s.ny) || 1,
    tx = (-s.ny * s.nx) / tl, ty = (1 - s.ny * s.ny) / tl, tz = (-s.ny * s.nz) / tl,
    rx = -fz, rz = fx;
  if (u.jumpPressed && s.leap <= 0) {
    s.buffer = 0;
    if (u.f > 0.3 || Math.abs(u.r) > 0.3) {
      const l = Math.hypot(u.f, u.r);
      s.leap = 0.3;
      s.lx = (tx * u.f + rx * u.r) / l; s.ly = (ty * u.f) / l; s.lz = (tz * u.f + rz * u.r) / l;
      s.stamina -= T.leapCost;
      s.events.push("leap");
    } else {
      s.vx = (s.nx / flat) * T.wallKick; s.vz = (s.nz / flat) * T.wallKick; s.vy = T.jump;
      s.yaw = Math.atan2(s.nx, s.nz);
      drop(s, 0.22);
      s.cut = false;
      s.events.push("walljump");
      return;
    }
  }
  let dx, dy, dz;
  if (s.leap > 0) {
    const v = T.leap * Math.min(1, s.leap / 0.16);
    (dx = s.lx * v * dt), (dy = s.ly * v * dt), (dz = s.lz * v * dt);
    s.leap -= dt;
  } else {
    const l = Math.max(1, Math.hypot(u.f, u.r)), v = (T.climb * dt) / l;
    dx = (tx * u.f + rx * u.r) * v; dy = ty * u.f * v; dz = (tz * u.f + rz * u.r) * v;
  }
  const moved = Math.hypot(dx, dy, dz);
  s.stamina -= (moved > 1e-5 ? T.climbDrain : T.hangDrain) * dt;
  const half = 0.66;
  let cx = s.x, cy = s.y + half, cz = s.z;
  if (dy > 1e-5) {
    const head = col.ray(cx, cy + 0.62, cz, fx, 0, fz, 1);
    if ((!head || head.ny > 0.6) && tryMantle(s, col, fx, fz, true)) return;
    const roof = col.ray(cx, cy, cz, 0, 1, 0, 0.72);
    if (roof && roof.ny < -0.45) dy = 0;
  }
  if (dy < 0) {
    const ground = col.ray(cx, cy, cz, 0, -1, 0, half + 0.06);
    if (ground && ground.ny > WALK) return drop(s, 0.25);
  }
  const place = (hit) => {
    const k = 1 - Math.exp(-16 * dt);
    let nx = s.nx + (hit.nx - s.nx) * k, ny = s.ny + (hit.ny - s.ny) * k, nz = s.nz + (hit.nz - s.nz) * k;
    const l = Math.hypot(nx, ny, nz) || 1;
    s.nx = nx / l; s.ny = ny / l; s.nz = nz / l;
    const gx = hit.x + hit.nx * 0.4, gy = hit.y + hit.ny * 0.4, gz = hit.z + hit.nz * 0.4, m = 1 - Math.exp(-30 * dt);
    // Keep the travel, correct only the distance to the wall.
    const off = (gx - cx) * hit.nx + (gy - cy) * hit.ny + (gz - cz) * hit.nz;
    cx += hit.nx * off * m; cy += hit.ny * off * m; cz += hit.nz * off * m;
  };
  if (moved > 1e-5) {
    // An inside corner: turn onto the wall that blocks the way.
    const ahead = col.ray(cx, cy, cz, dx / moved, dy / moved, dz / moved, 0.42);
    if (ahead) {
      if (climbable(ahead)) {
        s.nx = ahead.nx; s.ny = ahead.ny; s.nz = ahead.nz;
      }
      dx = dy = dz = 0;
      if (ahead.tag === TAG.SLICK) s.events.push("slick");
    }
  }
  let hit = col.ray(cx + dx, cy + dy, cz + dz, -s.nx, -s.ny, -s.nz, 1.05);
  if (climbable(hit)) {
    cx += dx; cy += dy; cz += dz;
    s.travel += Math.hypot(dx, dy, dz);
    place(hit);
  } else {
    if (hit?.tag === TAG.SLICK) s.events.push("slick");
    // An outside corner: look back around the edge we just passed.
    const side = dx * rx + dz * rz;
    if (Math.abs(side) > 1e-5) {
      const k = Math.sign(side),
        wrap = col.ray(cx + rx * k * 0.5 + fx * 0.75, cy, cz + rz * k * 0.5 + fz * 0.75, -rx * k, 0, -rz * k, 0.9);
      if (climbable(wrap)) {
        s.nx = wrap.nx; s.ny = wrap.ny; s.nz = wrap.nz;
        cx = wrap.x + wrap.nx * 0.42; cy = wrap.y; cz = wrap.z + wrap.nz * 0.42;
        s.x = cx; s.y = cy - half; s.z = cz;
        return;
      }
    }
    hit = col.ray(cx, cy, cz, -s.nx, -s.ny, -s.nz, 1.3);
    if (climbable(hit)) place(hit);
    else return drop(s, 0.1);
  }
  s.x = cx; s.y = cy - half; s.z = cz;
  s.vx = s.vy = s.vz = 0;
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
  s.h = LOW;
  if (m.t < 1) return;
  s.mode = "ground";
  s.coyote = TUNE.coyote;
  s.vx = m.dx * m.exit; s.vz = m.dz * m.exit; s.vy = 0;
  s.mantle = null;
}

function rideZip(s, u, dt, T) {
  const z = s.zip, l = Math.hypot(z.b.x - z.a.x, z.b.y - z.a.y, z.b.z - z.a.z);
  z.v = Math.min(T.zip, z.v + 14 * dt);
  z.u += (z.v * dt) / l;
  const dx = (z.b.x - z.a.x) / l, dy = (z.b.y - z.a.y) / l, dz = (z.b.z - z.a.z) / l;
  s.x = z.a.x + dx * l * z.u; s.y = z.a.y + dy * l * z.u - 1.62; s.z = z.a.z + dz * l * z.u;
  s.yaw = Math.atan2(dx, dz);
  if (z.u >= 0.985 || u.jumpPressed || u.crouchPressed) {
    s.vx = dx * z.v * 0.8; s.vz = dz * z.v * 0.8; s.vy = u.jumpPressed ? T.jump * 0.85 : 0;
    s.buffer = 0;
    s.zip = null;
    s.zipWait = 1.2;
    s.cut = true;
    drop(s, 0.25);
  }
}

// Is there a low opening ahead that a crawling rabbit fits and a standing one does not?
function tight(s, col, wx, wz) {
  return [0.36, 0.8].every((d) => {
    const x = s.x + wx * d, z = s.z + wz * d;
    return !fits(col, x, s.y + 0.1, z, STAND) && fits(col, x, s.y + 0.08, z, LOW, 0.05);
  });
}

// u: { x, z } camera-relative wish in world space, { f, r } raw stick, jump/jumpPressed.
// Everything else happens by itself: sprinting after a short run, vaulting, climbing what
// you push against, crawling or sliding under what is low, catching ziplines, gliding while
// jump is held. crouch and sprint can still be forced, for tests and settling.
export function step(s, u, dt, env, T = TUNE) {
  const { col } = env;
  s.events.length = 0;
  s.release -= dt;
  s.stun -= dt;
  s.buffer = u.jumpPressed ? T.buffer : s.buffer - dt;
  for (const l of env.leaves || [])
    if (!s.leaf && Math.hypot(l.x - s.x, l.y - s.y - 0.6, l.z - s.z) < 1.2) {
      s.leaf = true;
      s.events.push("leaf");
    }
  if (s.mode === "mantle") return mantle(s, dt, col);
  if (s.mode === "zip") return rideZip(s, u, dt, T);
  s.zipWait -= dt;
  if (s.zipWait <= 0 && Math.hypot(u.x, u.z) > 0.25) {
    const z = nearZip(s, env.zips || []), l = z && Math.hypot(z.b.x - z.a.x, z.b.z - z.a.z), to = z ? (u.x * (z.b.x - z.a.x) + u.z * (z.b.z - z.a.z)) / l : 0;
    if (z && to > (s.mode === "air" || s.mode === "glide" ? -0.2 : 0.4) && (s.mode !== "ground" || z.u < 0.2)) {
      s.mode = "zip";
      s.zip = { a: z.a, b: z.b, u: z.u, v: 4 };
      s.events.push("zip");
      return;
    }
  }
  if (s.mode === "climb") return climb(s, u, dt, col, T);

  const wish = Math.min(1, Math.hypot(u.x, u.z)), wx = wish ? u.x / Math.hypot(u.x, u.z) : 0,
    wz = wish ? u.z / Math.hypot(u.x, u.z) : 0;
  const speed = Math.hypot(s.vx, s.vz);

  // Water
  const depth = env.water ? env.water(s.x, s.z) - s.y : 0;
  if (depth > 0.95 && s.mode !== "swim") {
    s.mode = "swim";
    s.events.push("splash");
  } else if (s.mode === "swim" && depth < 0.7) s.mode = "air";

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
  if (s.mode === "slide" && ((!crouch && fits(col, s.x, s.y, s.z, STAND)) || speed < 2.6)) s.mode = "ground";
  const low = (crouch && s.mode !== "swim") || s.mode === "slide";
  if (low) s.h = LOW;
  else if (s.h < STAND && fits(col, s.x, s.y, s.z, STAND)) s.h = STAND;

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
  } else s.push = 0;
  if (s.mode === "swim" && s.buffer > 0 && wish && tryMantle(s, col, wx, wz)) return;
  if (s.buffer > 0 && s.coyote > 0 && s.stun <= 0) {
    if (s.h === STAND || s.mode === "slide" || fits(col, s.x, s.y, s.z, STAND)) {
      s.vy = s.mode === "swim" ? T.jump * 0.8 : T.jump;
      s.mode = "air";
      s.buffer = s.coyote = 0;
      s.cut = false;
      s.events.push("jump");
    }
  } else if (!u.jump && s.mode === "glide") s.mode = "air";
  else if (s.mode === "air" && s.leaf && !s.tired && (u.jumpPressed || (u.jump && s.vy < -2.5 && s.airT > 0.3))) {
    s.mode = "glide";
    s.vy = Math.max(s.vy, 1.4);
    s.buffer = 0;
    s.events.push("glide");
  }

  // Horizontal velocity: quick to start, quicker to stop, commitment in the air
  const sprinting = (u.sprint || s.runT > 0.8) && wish > 0.5 && !s.tired && !low;
  let top = s.mode === "swim" ? T.swim * (u.sprint ? 1.4 : 1) : s.mode === "glide" ? T.glideSpeed
    : s.h < 1 ? T.crouch : sprinting ? T.sprint : T.run;
  if (s.stun > 0) top *= 0.45;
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
    const target = u.crouch ? -2.2 : (depth - 0.86) * 5;
    s.vy += (target - s.vy) * (1 - Math.exp(-7 * dt));
  } else if (s.mode === "glide") {
    s.vy += (-T.glideFall - s.vy) * (1 - Math.exp(-3.4 * dt));
    s.stamina -= T.glideDrain * dt;
    if (s.stamina <= 0 || u.crouchPressed) (s.mode = "air"), (s.tired = s.stamina <= 0);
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
      if (tread && tread.ny > 0.7 && tread.tag !== TAG.BOUNCE && tread.y - y0 > 0.03 && fits(col, nx, tread.y + 0.02, nz, s.h, 0.06)) {
        s.x = nx; s.y = tread.y + 0.01; s.z = nz; s.vx = vx; s.vz = vz;
        floor = tread;
      }
    }
  }
  // Nobody glides out of the world.
  const far = Math.hypot(s.x, s.z);
  if (env.limit && far > env.limit) {
    const nx = -s.x / far, nz = -s.z / far;
    s.x = -nx * env.limit; s.z = -nz * env.limit;
    clip(s, nx, 0, nz);
  }
  if (s.mode === "swim") return;
  // Hold on to the ground over small dips
  if (grounded && s.mode !== "air" && !floor) {
    const g = col.ray(s.x, s.y + 0.4, s.z, 0, -1, 0, 0.72);
    if (g && g.ny > WALK) (s.y = g.y), (floor = g);
    // Balanced on something too steep to stand on: give the feet a few steps to find their place.
    else if ((s.loose = s.loose + 1) < 6 && centers(s.h).some((c) => col.touches(s.x, s.y + c - 0.06, s.z, R))) floor = { nx: s.gx, ny: s.gy, nz: s.gz, tag: TAG.NORMAL };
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
        else s.stun = 0.32;
      }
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

export function nearZip(s, zips) {
  for (const z of zips) {
    const dx = z.b.x - z.a.x, dy = z.b.y - z.a.y, dz = z.b.z - z.a.z, l2 = dx * dx + dy * dy + dz * dz,
      u = Math.max(0, ((s.x - z.a.x) * dx + (s.y + 1.5 - z.a.y) * dy + (s.z - z.a.z) * dz) / l2);
    if (u < 0.85 && Math.hypot(z.a.x + dx * u - s.x, z.a.y + dy * u - s.y - 1.5, z.a.z + dz * u - s.z) < 1.35)
      return { ...z, u: Math.max(0.01, u) };
  }
  return null;
}
