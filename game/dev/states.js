// Every state worth looking at, played at a fixed step on made-up ground. Used by rabbit.html and gait-check.mjs.
import { who, frame } from "../shared/cast.js";
export const STEP = 1 / 60;
// Flat ground at y 0, a slope climbing towards +z, a wall facing -z at z 0 (tilt > 0 leans over you), and a roof.
export function ground({ slope = 0, wall = null, roof = 0, ledge = 0 } = {}) {
  const planes = []; const n = Math.cos(slope), m = -Math.sin(slope);
  if (wall === null) planes.push([0, 0, 0, 0, n, m]); else planes.push([0, 0, 0, 0, -Math.sin(wall), -Math.cos(wall)]);
  if (roof) planes.push([0, roof, 0, 0, -1, 0]);
  if (ledge) planes.push([0, ledge, 0, 0, 1, 0, 0.35]); // a step up, from z 0.35 on
  return { planes, ray(x, y, z, dx, dy, dz, max) { let b = null; for (const [px, py, pz, nx, ny, nz, from] of planes) { if (from && z < from) continue; const d = dx * nx + dy * ny + dz * nz; if (d > -1e-6) continue; const t = ((px - x) * nx + (py - y) * ny + (pz - z) * nz) / d; if (t >= 0 && t < (b ? b.d : max)) b = { d: t, x: x + dx * t, y: y + dy * t, z: z + dz * t, nx, ny, nz }; } return b; } };
}
// Flat ground that ends at z 0.1, with somebody standing at the edge of it, or a branch 0.4 across
const rim = (branch) => ({ planes: [], ray(x, y, z, dx, dy, dz, max) { if (dy > -0.5 || y < 0 || y > max || (branch ? Math.abs(x) > 0.2 : z > 0.1)) return null; return { d: y, x, y: 0, z, nx: 0, ny: 1, nz: 0 }; } });
const walk = (v, o = {}) => ({ mode: "ground", v, ...o }), jump = (v, o = {}) => ({ v, warm: 1, span: 1.05, ...o, path: (t, s) => { const u = 8.6, g = 24, T = (2 * u) / g; if (t < 0) return; const on = t > T; s.mode = on ? "ground" : "air"; s.y = on ? 0 : u * t - (g * t * t) / 2; s.vy = on ? 0 : u - g * t; } });
// The way controller.js carries a body up and over an edge
const over = (rise, vault) => ({ v: 0, warm: 0.6, span: 0.7, ledge: rise, path: (t, s) => {
  const time = vault ? 0.22 : 0.26 + rise * 0.13, m = Math.min(1, Math.max(0, t / time)), k = (a, b) => { const q = Math.min(1, Math.max(0, (m - a) / (b - a))); return q * q * (3 - 2 * q); };
  s.mode = t < 0 ? "ground" : m < 1 ? "mantle" : "ground"; s.y = rise * k(0, vault ? 0.7 : 0.72) + (vault ? Math.sin(m * Math.PI) * 0.12 : 0); s.z = 0.85 * k(vault ? 0 : 0.4, 1); s.h = m > 0 && m < 1 ? 0.72 : 1.25;
  s.mantle = m > 0 && m < 1 ? { t: m, x1: 0, y1: rise, z1: 0.85, vault } : null;
} });
export const STATES = {
  ledge: over(1.4), lowledge: over(0.9), vault: over(0.9, true),
  idle: walk(0, { span: 3 }), tiptoe: walk(0.9), walk: walk(1.8), jog: walk(3.4), run: walk(5.6), sprint: walk(9),
  crouch: walk(0, { low: 1, span: 1 }), creep: walk(1.6, { low: 1 }), crawl: walk(2.6, { low: 1, roof: "low" }), stoop: walk(2, { roof: 1.6 }),
  uphill: walk(5.6, { slope: 0.5 }), creepup: walk(1.4, { slope: 0.7, low: true }), lieup: walk(0, { slope: 0.7, low: true }), liedown: walk(0, { slope: -0.7, low: true }), downhill: walk(5.6, { slope: -0.5 }), upwalk: walk(1.8, { slope: 0.5 }),
  longrun: { v: 9, warm: 13, span: 7, speed: (t) => Math.max(0, Math.min(9, 9 - t * 48)), mode: "ground" }, start: { v: 9, warm: 1, span: 1.2, speed: (t) => Math.min(9, Math.max(0, t * 42)), mode: "ground" }, stop: { v: 9, warm: 2, span: 0.9, speed: (t) => Math.max(0, Math.min(9, 9 - t * 48)), mode: "ground" },
  turn: { v: 9, warm: 2, span: 0.8, mode: "ground", yaw: (t) => (t < 0 ? 0 : Math.PI * (1 - Math.exp(-9 * t))) },
  jump: jump(0), leap: jump(5.6), bigleap: jump(9), fall: { mode: "air", v: 3, vy: -14, span: 0.6 },
  thud: { v: 2, warm: 1, span: 0.8, path: (t, s) => { s.mode = t < 0 ? "air" : "ground"; s.y = Math.max(0, -t * 19); s.vy = t < 0 ? -19 : 0; } },
  roll: { v: 6, warm: 1, span: 0.75, path: (t, s) => { s.mode = t < 0 ? "air" : "ground"; s.y = Math.max(0, -t * 17); s.vy = t < 0 ? -17 : 0; } },
  sneak: walk(1.7, { low: 1, sneak: true, span: 0.6 }), hush: walk(0, { low: 1, sneak: true, span: 2 }), sneakpot: walk(1.7, { low: 1, sneak: true, carry: true, span: 0.6 }), brink: walk(0, { warm: 0.4, span: 1.2, rim: 1 }), branch: walk(0, { warm: 0.4, span: 1.2, rim: 2 }),
  climb: { mode: "climb", vy: 2.6 }, slowclimb: { mode: "climb", vy: 1 }, sideways: { mode: "climb", vx: 2 }, cling: { mode: "climb", warm: 2.4, span: 4 }, overhang: { mode: "climb", vy: 1.6, wall: 0.5 }, under: { mode: "climb", vy: 0, wall: 0.95, span: 3 }, slab: { mode: "climb", vy: 2, wall: -0.6 }, spent: { mode: "climb", vy: 0.8, stamina: 0.03, span: 2.5 }, spring: { mode: "climb", vy: 7.5, span: 0.4 },
  slide: { mode: "slide", v: 8, low: 1, span: 0.6 }, glide: { mode: "glide", v: 11, vy: -1.75, span: 1.4 },
  zip: { mode: "zip", v: 3.4 }, haste: { mode: "zip", v: 5 }, rush: { mode: "zip", v: 10, span: 1 }, dangle: { mode: "zip", span: 2.4, warm: 1, speed: (t) => (t < 0 ? 4 : 0) }, rope: { mode: "zip", vy: 2.4, steep: true }, ladder: { mode: "zip", vy: 3.6, steep: true, fast: true },
  swim: { mode: "swim", v: 3, span: 1.3 }, tread: { mode: "swim", v: 0, span: 1.3 }, dive: { mode: "swim", dive: true, v: 3.4, span: 1.3 }, sink: { mode: "swim", dive: true, v: 1.4, vy: -3, span: 1.3 }, rise: { mode: "swim", dive: true, v: 1.4, vy: 3, span: 1.3 }, row: { mode: "row", v: 5, span: 1.3 },
  tired: walk(0, { tired: true, stamina: 0.02, span: 1 }), weary: walk(4, { tired: true, stamina: 0.02 }), carry: walk(5, { carry: true }),
  fidget: walk(0, { warm: 4.2, span: 1.8 }), settle: walk(0, { warm: 17.5, span: 3.5 }), resit: walk(0, { warm: 28.5, span: 4 }), stretch: walk(0, { warm: 9.4, span: 3 }), groom: walk(0, { warm: 14.5, span: 1 }), sit: walk(0, { warm: 22, span: 3 }), sleep: walk(0, { warm: 48, span: 3 }), wakeup: { mode: "ground", v: 0, warm: 48, span: 1.4, speed: (t) => (t < 0 ? 0 : 3) },
  napup: walk(0, { e: 4, slope: 0.5 }), napdown: walk(0, { e: 4, slope: -0.5 }), fireup: walk(0, { e: 1, slope: 0.4 }), wokenup: walk(0, { e: 6, slope: 0.4 }),
  fire: walk(0, { e: 1 }), wave: walk(0, { e: 2, span: 0.7 }), dance: walk(0, { e: 3, span: 0.8 }), nap: walk(0, { e: 4, span: 3 }), stir: { mode: "ground", v: 0, warm: 4, span: 2, e: (t) => (t < 0 ? 4 : 5) }, bleary: { mode: "ground", v: 0, warm: 4, span: 5, e: (t) => (t < 0 ? 5 : 6), yaw: (t) => Math.sin(Math.max(0, t) * 1.2) * 0.9 }, tag: walk(5, { reach: true }), tagrun: { mode: "ground", v: 8, warm: 2, span: 0.8, reach: (t) => t > 0 && t < 0.45 }, taglow: walk(1.6, { low: 1, reach: (t) => t > 0 && t < 0.6, span: 0.9 }),
};
// A player for one state. next() moves one step on and returns [body, collider]. t runs from -warm.
export function play(name, kind) {
  const q = STATES[name], z = who(kind).size, wall = q.mode === "climb" ? q.wall || 0 : null, roof = q.roof === "low" ? frame(kind).low : q.roof || 0, col = q.rim ? rim(q.rim > 1) : ground({ slope: q.slope, wall, roof, ledge: q.ledge }), s = { x: 0, y: 0, z: 0, yaw: 0, mode: q.mode || "ground", h: q.low ? 0.72 : 1.25, vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: -1, stamina: q.stamina ?? 1, tired: !!q.tired, carry: !!q.carry, sneak: q.sneak, dive: !!q.dive };
  let t = -(q.warm ?? 2);
  if (q.steep) s.rope = { steep: true, fast: q.fast };
  if (wall !== null) (s.ny = -Math.sin(wall)), (s.nz = -Math.cos(wall)), (s.y = 0), (s.z = -0.4 / Math.cos(wall));
  return { s, col, state: q, get t() { return t; }, next() {
    t += STEP; const v = q.speed ? q.speed(t) : q.v || 0, yaw = q.yaw ? q.yaw(t) : 0; s.yaw = yaw; s.vx = Math.sin(yaw) * v; s.vz = Math.cos(yaw) * v; s.x += s.vx * STEP + (q.vx || 0) * STEP; s.z += s.vz * STEP;
    if (q.path) q.path(t, s); else if (q.vy) (s.vy = q.vy), (s.y += q.vy * STEP);
    if (q.slope) s.y = s.z * Math.tan(q.slope);
    if (wall !== null) s.z = -0.4 / Math.cos(wall) - (s.y + 0.62) * Math.tan(wall);
    if (q.path && t < 0 && name !== "thud" && name !== "roll") (s.mode = "ground"), (s.y = 0);
    s.e = typeof q.e === "function" ? q.e(t) : q.e || 0; if (name === "row") s.stroke = ((s.stroke || 0) + STEP * v * 0.95) % 6.283;
    if (q.reach) s.reach = typeof q.reach === "function" && !q.reach(t) ? null : { x: s.x + 0.5, y: s.y + 0.8, z: s.z + 1.2 };
    return s;
  } };
}
