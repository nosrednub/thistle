// Caves on the beds of lakes and the sea, with air in them. The mouth is under water: swim in, come
// up inside, and climb onto a dry ledge. Like hideouts.js this comes last and draws on its own
// random numbers, so every world keeps what it had.
import { Sculpt, MAT, Joiner, box, egg, crag, frame } from "./sculpt.js";
import { C, tint, out } from "./kinds.js";
import { stream } from "./num.js";
import { fits } from "./controller.js";
const { PI, abs, max, min, fround } = Math, [sin, cos, hypot] = ["sin", "cos", "hypot"].map((k) => (...a) => fround(Math[k](...a))), flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
// Measured from the floor of the mouth. pool: where the water stands inside. air: the room it is kept out of.
export const POOL = 2, TALL = 6.1, AIR = { x: 2.7, z0: -3.3, z1: 1.75, y0: -0.4, y1: 5.3 }, LEDGE = 2.3;

export function mound(r) {
  const s = new Sculpt("drn" + r.int(1e6)), F = frame(r, 0.3), c = tint(C.rock, r.range(0.85, 1.0)), j = new Joiner(), g = (x, y, z, a, b, d, k) => s.add(crag(r, x, y, z, a, b, d, 14, 0.76, F), MAT.rock, tint(c, k), 0.08);
  g(0, 2.3, -0.8, 4.3, 3.9, 4.1, 1); g(-2.5, 1.2, 0.2, 2.6, 3.0, 2.9, 0.92); g(2.6, 1.4, -0.6, 2.5, 3.3, 3.0, 1.06); g(0.3, 3.2, 1.0, 2.6, 1.9, 1.9, 0.96); g(0, -0.9, -0.6, 5.2, 1.7, 4.9, 0.85);
  const room = box(0, 2.2, -0.75, 2.1, 2.15, 2.2, 1.25), door = box(0, 1.0, 3.1, 0.95, 0.98, 2.6, 0.45); s.fracture(F, 1.1, 0.09, 0.7, 0.035);
  const rough = s.rough; s.rough = (x, y, z) => rough(x, y, z) * min(1, max(0.12, min(room(x, y, z), door(x, y, z)) * 1.6)); // worn smooth inside
  s.add(egg(0, 3.0, -0.9, 3.9, 3.3, 3.8), MAT.rock, tint(c, 0.96), 0.25).cut(room, 0.12).cut(door, 0.25).add(box(0, -0.8, 0.9, 2.6, 0.78, 3.4, 0.2), MAT.rock, tint(c, 0.8), 0.3).add(box(0, LEDGE - 1.6, -2.25, 2.5, 1.6, 0.95, 0.25), MAT.rock, tint(c, 1.05), 0.3);
  // Something to see by, and to see the mouth by from outside
  const glow = [0.35, 0.95, 0.9], stick = (x, y, z, dx, dy, dz, w) => j.tube([[x, y, z, w], [x + dx * 0.7, y + dy * 0.7, z + dz * 0.7, w * 0.85], [x + dx, y + dy, z + dz, 0.01]], MAT.glow, glow, 6);
  for (const [x, y, z, k] of [[-1.6, LEDGE + 0.12, -2.45, 1], [1.55, LEDGE + 0.12, -2.5, -1], [-1.25, 0, 3.0, 1], [1.3, 0, 2.7, -1]]) for (let i = 0; i < 4; i++) stick(x + r.range(-0.15, 0.15), y - 0.05, z + r.range(-0.15, 0.15), k * r.range(-0.1, 0.22), r.range(0.3, 0.7), r.range(-0.1, 0.2), r.range(0.05, 0.09));
  s.light(0, 3.4, -1.6, "#5fe6d8", 9).light(0, 1.2, 3.4, "#5fe6d8", 8);
  return out(s, [-5.7, -2.7, -5.7, 5.7, 6.6, 5.2], 0.25, { join: j, far: 2.4, inner: (x, y, z) => abs(x) < 2.4 && z > -3.1 && z < 1.6 && y > -0.3 && y < 5 });
}
const inFrame = (q, x, z) => { const c = cos(q.yaw), s = sin(q.yaw), dx = x - q.x, dz = z - q.z; return [dx * c - dz * s, dx * s + dz * c]; };
const world = (q, u, v) => { const c = cos(q.yaw), s = sin(q.yaw); return { x: q.x + u * c + v * s, z: q.z + v * c - u * s }; };

export function drown(w, seed, thing, keep = []) {
  const r = stream(seed, "drowned"), dry = w.water, { col } = w; w.pockets = [];
  // The air inside, if this is in it
  w.pocket = (x, y, z) => { for (const q of w.pockets) { if (abs(x - q.x) > 4.5 || abs(z - q.z) > 4.5 || y < q.y + AIR.y0 || y > q.y + AIR.y1) continue; const [u, v] = inFrame(q, x, z); if (abs(u) < AIR.x && v > AIR.z0 && v < AIR.z1) return q; } return null; };
  w.water = (x, z, y) => { if (y != null) { const q = w.pocket(x, y, z); if (q) return q.y + POOL; } return dry(x, z, y); };
  let sea = 0; const span = w.sky ? 0 : 455;
  for (let t = 0; span && t < 30000 && w.pockets.length < 5; t++) {
    const x = r.range(-span, span), z = r.range(-span, span), bed = w.height(x, z), top = dry(x, z), salt = top < 0.1; if ((salt && w.deep) || top - bed < TALL + 0.9 || top - bed > 17 || hypot(x, z) > 470 || (salt && sea >= 2) || w.pockets.some((q) => flat(q, { x, z }) < 70)) continue;
    // The sea is wide. Only where land is close enough to swim from
    if (salt && ![0, 1, 2, 3, 4, 5, 6, 7].some((i) => w.height(x + sin(i * 0.785) * 45, z + cos(i * 0.785) * 45) > 0.5)) continue;
    if (keep.some((o) => flat(o, { x, z }) < 9) || w.items.some((q) => flat(q, { x, z }) < 5)) continue;
    const a0 = r.next() * 2 * PI; for (let k = 0; k < 8; k++) {
      const q = { x, z, yaw: a0 + k * 0.785 }; let lo = 99, hi = -99, foot = -99;
      for (let u = -4.8; u <= 4.8; u += 1.2) for (let v = -5; v <= 7; v += 1.2) { const p = world(q, u, v), h = w.height(p.x, p.z); if (abs(u) < 2.5 && v > -3.6) foot = max(foot, h); if (v < 4.4) (lo = min(lo, h)), (hi = max(hi, h)); }
      const y = foot + 0.02; if (y - lo > 2.1 || hi - y > 1.6 || top - y < TALL + 0.8) continue;
      let bad = false; for (let u = -4.5; !bad && u <= 4.5; u += 1.5) for (let v = -4.5; !bad && v <= 7.5; v += 1.5) for (let e = 0.9; !bad && e < 6; e += 1.5) { const p = world(q, u, v); if (col.touches(p.x, y + e, p.z, 0.7) && w.height(p.x, p.z) < y + e - 0.8) bad = true; } if (bad) continue;
      if ([4, 6, 8, 10].some((v) => { const p = world(q, 0, v); return dry(p.x, p.z) - w.height(p.x, p.z) < 2.4 || w.height(p.x, p.z) > y + 0.9; })) continue; // a way to the mouth
      thing("mound", 0, { x, y, z }, q.yaw); const cave = { id: w.pockets.length, x, y, z, yaw: q.yaw, top };
      const at = (u, v, h) => ({ ...world(cave, u, v), y: y + h }); Object.assign(cave, { ledge: at(0, -2.1, LEDGE + 0.05), pool: at(0, 0.4, POOL - 0.86), mouth: at(0, 4.6, 0.8), star: at(0, 0.2, 1.1) });
      const f = col.ray(cave.ledge.x, y + 3.6, cave.ledge.z, 0, -1, 0, 3); if (f) cave.ledge.y = f.y + 0.03;
      w.pockets.push(cave); if (fits(col, cave.ledge.x, cave.ledge.y, cave.ledge.z, 0.72)) w.spots.push({ ...cave.ledge, kind: "drowned cave", yaw: cave.yaw, at: null, owner: "drowned cave", id: w.spots.length, region: w.regionAt(x, z).name, added: true, drowned: true });
      if (salt) sea++; break;
    }
  }
}
