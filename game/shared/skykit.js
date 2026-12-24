// Things only found in the sky islands: rock that hangs, roots that trail, and a ship that never
// needed the sea. Made the same way as everything in kinds.js, facing +z.
import { Sculpt, Joiner, MAT, merge, ball, egg, limb, box, drum, crag, frame } from "./sculpt.js";
import { C, tint, mossy, out } from "./kinds.js";
import { stream, clamp, mix } from "./num.js";
const { cos, sin, PI, sqrt, abs, max, min } = Math, TAU = PI * 2, wob = (r, a) => r.range(-a, a);
const dark = tint(C.bark, 0.72);
// A root that wanders as it goes, thick to thin
const trail = (j, r, from, to, a, b, sway = 0.35, sides = 6, c = C.bark) => { const p = [], n = 9; let u = 0, v = 0; for (let i = 0; i <= n; i++) { const k = i / n; if (i && i < n) (u = u * 0.6 + wob(r, sway)), (v = v * 0.6 + wob(r, sway)); p.push([mix(from[0], to[0], k) + (i < n ? u : 0), mix(from[1], to[1], k), mix(from[2], to[2], k) + (i < n ? v : 0), mix(a, b, k)]); } j.tube(p, MAT.bark, tint(c, r.range(0.75, 1.1)), sides); };
const tuft = (j, r, x, y, z, n = 5, L = 0.7) => { for (let i = 0; i < n; i++) { const a = r.next() * TAU, d = r.range(0.15, 0.4); j.tube([[x, y, z, 0.03], [x + cos(a) * d, y - L * 0.35, z + sin(a) * d, 0.035], [x + cos(a) * d * 1.4, y - L * r.range(0.8, 1.3), z + sin(a) * d * 1.4, 0.008]], MAT.leaf, tint(C.turf, r.range(0.7, 1.15)), 4, false); } };

export const MORE = {
  // A ledge under the lip of an island with a hollow behind it. Its floor is at y = 0, the lip at
  // about 5.4, and a thick root runs between them.
  nook(r, v = 0) {
    const s = new Sculpt("nok" + r.int(1e6)), j = new Joiner(), F = frame(r, 0.2), c = v === 3 ? C.red : tint(r.pick([C.rock, C.rock, C.pale]), r.range(0.86, 1.04)), m = v % 2 ? -1 : 1;
    s.add(box(0, -0.95, -0.6, 3.7, 0.98, 2.7, 0.55), MAT.rock, c).add(crag(r, wob(r, 0.6), -2.9, -1.6, 3.6, 2.8, 2.9, 14, 0.74, F), MAT.rock, tint(c, 0.93), 0.25).add(crag(r, wob(r, 0.8), -5.4, -2.2, 2.2, 2.6, 2.1, 12, 0.74, F), MAT.rock, tint(c, 0.88), 0.3);
    s.add(crag(r, -2.9 * m, 1.6, -1.5, 1.7, 3.3, 2.3, 13, 0.74, F), MAT.rock, tint(c, 1.06), 0.08).add(crag(r, 2.7 * m, 1.1, -2.1, 1.5, 2.7, 2.0, 13, 0.74, F), MAT.rock, tint(c, 0.95), 0.08).add(crag(r, 0, 3.1, -2.0, 3.5, 1.7, 2.5, 14, 0.74, F), MAT.rock, c, 0.08);
    s.cut(box(0, 0.86, -1.6, 1.45, 0.86, 2.0, 0.6), 0.12, MAT.rock, tint(c, 0.8)).cut(box(-0.9 * m, 0.6, -3.0, 0.85, 0.6, 1.3, 0.45), 0.12, MAT.rock, tint(c, 0.7)).fracture(F, 1.7, 0.16, 0.8, 0.05);
    const x = 2.5 * m; trail(j, r, [x, 6.0, -1.9], [x, 5.55, 0.1], 0.24, 0.2, 0.05); trail(j, r, [x, 5.55, 0.1], [x + 0.15 * m, -0.2, 1.1], 0.2, 0.13, 0.1, 7); trail(j, r, [x - 0.35 * m, 5.6, 0], [x - 0.6 * m, 1.4, 0.9], 0.12, 0.05, 0.14);
    for (let i = 0; i < 9; i++) { const a = -3.3 + i * 0.82 + wob(r, 0.3), y = r.range(4.2, 5.2); trail(j, r, [a, y, 0.1 + wob(r, 0.4)], [a + wob(r, 0.4), y - r.range(1.2, 3), 0.7 + wob(r, 0.4)], 0.06, 0.015, 0.12, 5, C.turf); } for (let i = 0; i < 12; i++) tuft(j, r, wob(r, 3.4), -0.1, 1.9 + wob(r, 0.3), 4, 0.8);
    s.spot("ledge under the edge", -0.9 * m, 0.05, -2.9).spot("hollow in the cliff", 0.4 * m, 0.05, -1.6);
    return out(s, [-5.6, -8.2, -5, 5.6, 5.4, 3], 0.25, { join: j, hang: true, far: 2.5, dress: mossy(0.8, v === 3 ? tint(C.red, 1.1) : C.turf), climb: [{ a: [x, 1.3, 1.45], b: [x, 7.0, 0.55], face: PI }] });
  },
  // A curtain of roots under an edge, hung from y = 0. Two of them are stout enough to climb.
  roots(r, v = 0) {
    const j = new Joiner(), climb = [], L = [9, 12, 15][v % 3];
    for (const k of [-1, 1]) { const x = k * r.range(1.1, 1.8), len = k > 0 ? L : L * r.range(0.6, 0.8); trail(j, r, [x, 0.5, -2.2], [x, 0.18, 0.2], 0.26, 0.2, 0.05); trail(j, r, [x, 0.18, 0.2], [x, -len, 0.9], 0.2, 0.08, 0.12, 7); climb.push({ a: [x, -len + 1.7, 1.1], b: [x, 1.65, 0.55], face: PI }); for (let i = 0; i < len / 1.6; i++) tuft(j, r, x, -1 - i * 1.5, 0.6, 3, 0.45); }
    for (let i = 0; i < 16; i++) { const x = wob(r, 3.6), z = wob(r, 0.5), l = r.range(2, L * 0.7); trail(j, r, [x, 0.15, z - 0.8], [x + wob(r, 0.8), -l, z + 0.5], r.range(0.05, 0.13), 0.012, 0.25, 5, i % 3 ? C.bark : C.turf); }
    const m = merge(j); return { mesh: m, far: null, spots: [], lights: [], soft: true, hang: true, climb };
  },
  // A great tooth of rock under an island, with a room in it and a balcony out over nothing
  pendant(r, v = 0) {
    const s = new Sculpt("pen" + r.int(1e6)), j = new Joiner(), F = frame(r, 0.18), c = v === 2 ? C.red : tint(r.pick([C.rock, C.pale]), r.range(0.82, 1)), glow = [[0.3, 0.75, 0.7], [0.62, 0.42, 0.8], [0.9, 0.6, 0.3]][v % 3], hue = ["#7fe0d2", "#c79af0", "#ffbe78"][v % 3];
    s.add((x, y, z) => { const t = clamp(-y / 21, 0, 1); return (sqrt(x * x + z * z) - mix(6.4, 0.5, t * sqrt(t))) * 0.86 + max(0, y - 1); }, MAT.rock, c).add(crag(r, 2.6, -4, -2, 3.4, 5.4, 3.2, 14, 0.74, F), MAT.rock, tint(c, 0.92), 0.5).add(crag(r, -2.8, -6.5, -1, 2.8, 5.5, 2.9, 14, 0.74, F), MAT.rock, tint(c, 1.05), 0.5).add(box(0, -10.45, 4.3, 2.7, 0.72, 2.7, 0.4), MAT.rock, c, 0.3);
    s.cut(box(0, -8.2, -0.2, 2.9, 1.55, 2.8, 1.1), 0.25, MAT.rock, tint(c, 0.8)).cut(limb([0, -8.6, 1], [0, -8.55, 7.5], 1.15), 0.25).cut(box(-2.9, -8.95, -1.6, 1.0, 0.75, 1.0, 0.5), 0.2).cut(limb([1.5, -7.6, -1.5], [2.2, 1.5, -2.6], 1.0), 0.3).fracture(F, 2.1, 0.24, 0.8, 0.06);
    for (let i = 0; i < 9; i++) { const a = r.next() * TAU, x = cos(a) * 2.3, z = sin(a) * 2.2 - 0.2, L = r.range(0.4, 1.1); if (z > 1.2) continue; j.crystal(x, -9.75, z, -cos(a) * 0.3, 1, -sin(a) * 0.3, L, 0.05 + L * 0.1, MAT.crystal, tint(glow, r.range(0.7, 1.1))); }
    for (let i = 0; i < 12; i++) { const a = r.next() * TAU, y = -r.range(2, 13), q = mix(6.2, 1.4, -y / 19); trail(j, r, [cos(a) * q, y, sin(a) * q], [cos(a) * (q + 0.3), y - r.range(2, 5), sin(a) * (q + 0.3)], 0.07, 0.012, 0.2, 5, i % 2 ? C.bark : C.turf); }
    s.light(0, -7.8, 0, hue, 10).spot("room in the hanging rock", -2.5, -9.6, -1.5).spot("balcony under the island", 1.7, -9.6, -1.6);
    return out(s, [-8, -22, -8, 8, 1.6, 8], 0.4, { join: j, hang: true, far: 2.2, dress: mossy(0.8), anchor: [{ x: 1.6, y: -7.2, z: 5.4 }] });
  },
  // A ship of the air, moored and forgotten: a hull with a hold, and a patched balloon
  skyship(r) {
    const s = new Sculpt("shp" + r.int(1e6)), j = new Joiner(), b = new Joiner(), c = tint(C.wood, 0.92), cloth = [r.pick([[0.42, 0.13, 0.1], [0.12, 0.24, 0.29], [0.44, 0.27, 0.08]]), [0.62, 0.53, 0.38]], L = 8.6;
    const wide = (z) => 2.7 * sqrt(max(0, 1 - (z > 0 ? (z / L) ** 2 : 0.55 * (z / L) ** 2))), rim = (z) => 1.25 + 0.022 * z * z, hull = (t) => (x, y, z) => { const w = wide(z) - t, k = clamp((y + 2.3 - 0.018 * z * z) / 3.4, 0, 1); return max((abs(x) - w * sqrt(k + 0.001)) * 0.72, -2.3 + 0.018 * z * z + t - y, abs(z) - L + t); };
    s.add((x, y, z) => max(hull(0)(x, y, z), y - rim(z)), MAT.planks + 64, c).cut((x, y, z) => max(hull(0.46)(x, y, z), y - 9), 0.04, MAT.wood, tint(c, 0.8)).add((x, y, z) => max(abs(y - 0.12) - 0.1, abs(x) - wide(z) + 0.1, abs(z) - L + 0.2), MAT.wood, tint(C.wood, 0.85), 0.03).cut(box(0.2, 0.2, 2.6, 0.95, 0.8, 1.15, 0.2), 0.03)
      .add(box(0, 1.2, -5.7, 1.95, 1.15, 1.75, 0.35), MAT.wood, c, 0.08).cut(box(0, 1.12, -5.5, 1.65, 0.88, 1.45, 0.3), 0.04, MAT.wood, tint(C.wood, 0.75)).cut(box(0.6, 1.0, -3.9, 0.58, 0.85, 0.8, 0.35), 0.04).weather(0.025, 0.8);
    // The balloon, ribbed where the ropes bite in
    const by = 9.2; s.add((x, y, z) => { const a = Math.atan2(y - by, x), t = z / 8.4, k = sqrt(max(0.02, 1 - t * t)); return max((sqrt(x * x + (y - by) ** 2) - 3.7 * k * (0.965 + 0.035 * abs(cos(a * 6)))) * 0.72, abs(z) - 8.38); }, MAT.cloth, cloth[1]); s.v[s.v.length - 1].k = 0.01;
    for (const z of [-5.4, -1.8, 1.8, 5.4]) { const q = 3.75 * sqrt(1 - (z / 8.4) ** 2), p = []; for (let i = 0; i <= 20; i++) p.push([cos((i / 20) * TAU) * q, by + sin((i / 20) * TAU) * q, z, 0.055]); b.tube(p, MAT.cloth, C.rope, 5, false); for (const k of [-1, 1]) b.tube([[k * q * 0.99, by - 0.3, z, 0.045], [k * (wide(z * 0.8) - 0.05), rim(z * 0.8), z * 0.8, 0.045]], MAT.cloth, C.rope, 5); }
    for (const k of [-1, 1]) for (let i = 0; i < 13; i++) { const z = -7 + i * 1.12; b.tube([[k * (wide(z) - 0.06), rim(z) - 0.1, z, 0.05], [k * (wide(z) - 0.06), rim(z) + 0.62, z, 0.045]], MAT.wood, C.dark, 5); } for (const k of [-1, 1]) { const p = []; for (let i = 0; i <= 14; i++) { const z = -7.2 + i * 1.02; p.push([k * (wide(z) - 0.06), rim(z) + 0.64, z, 0.07]); } b.tube(p, MAT.wood, C.wood, 6); }
    // A rope ladder up one side of the balloon, a rudder, lamps, a coil of rope and a chest
    b.slab(0, 0.5, -9.1, 0.07, 1.9, 1.0, MAT.wood, C.dark).tube([[-1.5, 2.5, -5.7, 0.05], [-1.5, by - 3.4, -5.6, 0.05]], MAT.cloth, C.rope, 5); for (const x of [-0.24, 0.24]) j.tube([[x + 3.0, 0.3, 0, 0.04], [x + 3.85, by, 0, 0.04], [x + 2.6, by + 2.8, 0, 0.04]], MAT.cloth, C.rope, 5); for (let i = 0; i < 26; i++) { const k = i / 25, y = mix(0.7, by, k); j.tube([[mix(3.0, 3.85, k) - 0.26, y, 0, 0.03], [mix(3.0, 3.85, k) + 0.26, y, 0, 0.03]], MAT.wood, C.wood, 5); }
    for (const z of [6.9, -3.6]) j.tube([[0, rim(z) + 1.0, z, 0.1], [0, rim(z) + 0.7, z, 0.13]], MAT.glow, C.glow, 8).tube([[0, rim(z) - 0.8, z, 0.05], [0, rim(z) + 0.7, z, 0.04]], MAT.wood, C.dark, 5); j.slab(-1.2, 0.5, -0.4, 0.55, 0.3, 0.36, MAT.wood, C.dark).slab(-1.2, 0.86, -0.4, 0.58, 0.08, 0.38, MAT.wood, C.wood);
    s.light(0, 2.2, 6.6, "#ffb45c", 9).light(0, -0.8, -1, "#ffb45c", 7).spot("ship's hold", -0.9, -1.75, -2.2).spot("bow of the sky ship", 0.3, -1.4, 5.6).spot("captain's cabin", -0.8, 0.35, -6.2).spot("top of the balloon", 0, by + 3.75, 0);
    return out(s, [-4.6, -2.7, -9, 4.6, 13.4, 9], 0.25, { join: j, beams: b, hang: true, far: 1, keep: merge(j), inner: (x, y, z) => y < 9 && abs(x) < 4, anchor: [{ x: 0, y: 3.1, z: 7.6 }, { x: 0, y: 3.4, z: -7.4 }], climb: [{ a: [3.35, 1.6, 0], b: [2.5, by + 3.9, 0], face: -PI / 2 }], stock: [{ x: 1.3, z: 5.0, two: 0.4 }, { x: -1.2, z: 3.6 }, { x: 1.3, z: -1.6, two: 0.5 }] });
  },
  // A squat toadstool with a cap like a drum. Low enough to hop onto, and it throws you upwards.
  toadstool(r, v = 0) {
    const s = new Sculpt("toa" + r.int(1e6)), c = [[0.42, 0.1, 0.07], [0.1, 0.33, 0.3], [0.5, 0.26, 0.06]][v % 3], w = r.range(1.55, 1.85), ivory = [0.62, 0.55, 0.4];
    s.add(limb([0, -0.5, 0], [0, 0.55, 0], w * 0.42, w * 0.34), MAT.cap, tint(ivory, 0.85)).add((x, y, z) => { const k = sqrt(x * x + z * z), a = max(0, k - w + 0.36), b = max(0, abs(y - 0.8 + k * k * 0.05) - 0.06); return sqrt(a * a + b * b) - 0.34; }, MAT.cap, c, 0.08).cut(egg(0, 0.3, 0, w * 0.9, 0.36, w * 0.9), 0.08, MAT.cap, ivory).add(limb([0, -0.4, 0], [0, 0.6, 0], w * 0.32, w * 0.36), MAT.cap, ivory, 0.15).weather(0.02, 0.9);
    return out(s, [-2.2, -0.8, -2.2, 2.2, 1.6, 2.2], 0.14, { far: 2, bounce: (y, ny, x, z) => ny > 0.5 && y > 0.7 && x * x + z * z < 1.6 } // the rim holds still, so paws can catch it
     );
  },
  // A doorway with nothing on either side of it
  gate(r) {
    const s = new Sculpt("gat" + r.int(1e6)), j = new Joiner(), c = tint(C.stone, r.range(0.9, 1.1));
    s.add(box(0, 1.5, 0, 1.75, 2.0, 0.55, 0.3), MAT.stone, c).add(box(0, 3.5, 0, 2.15, 0.32, 0.72, 0.16), MAT.stone, tint(c, 1.08), 0.1).add(box(0, -0.35, 0.2, 2.5, 0.42, 1.9, 0.25), MAT.stone, tint(c, 0.9), 0.15).add(crag(r, 1.9, 0.2, -1.9, 1.3, 0.9, 1.1, 12), MAT.stone, tint(c, 0.85), 0.1).cut(box(0, 1.1, 0, 0.67, 1.1, 1.2, 0.5), 0.05, MAT.wood, C.wood).weather(0.07, 0.9, 0.05, 0.35);
    for (const x of [-1.25, 1.25]) j.tube([[x, 2.35, 0.62, 0.1], [x, 2.05, 0.62, 0.13]], MAT.glow, C.glow, 7).tube([[x, 2.5, 0.5, 0.03], [x, 2.35, 0.62, 0.03]], MAT.wood, C.iron, 5);
    s.light(0, 2.2, 1.2, "#ffb45c", 9).spot("behind the door to nowhere", 1.0, 0.1, -1.0);
    return out(s, [-3.4, -1.1, -3.4, 3.4, 4.2, 2.6], 0.15, { join: j, dress: mossy(0.82), doors: [{ x: -0.68, y: 0.06, z: 0.42, s: 1.03 }] });
  },
  // Glowing caps for places the sun never finds
  glowcaps(r) {
    const j = new Joiner(), hue = r.pick([[0.35, 0.95, 0.82], [0.55, 0.7, 1], [0.95, 0.62, 0.9]]); for (let i = 0; i < 9; i++) { const a = r.next() * TAU, d = sqrt(r.next()) * 1.1, h = r.range(0.25, 1.0), w = h * r.range(0.28, 0.45), x = cos(a) * d, z = sin(a) * d; j.tube([[x, -0.2, z, 0.05], [x + wob(r, 0.06), h, z + wob(r, 0.06), 0.035]], MAT.wood, [0.6, 0.55, 0.45], 5).tube([[x, h - 0.02, z, w], [x, h + w * 0.35, z, w * 0.75], [x, h + w * 0.6, z, w * 0.15]], MAT.glow, tint(hue, r.range(0.25, 0.5)), 9); }
    const m = merge(j), [a, b, c] = hue.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")); return { mesh: m, far: m, spots: [], lights: [{ x: 0, y: 1.2, z: 0, c: "#" + a + b + c, r: 11 }], soft: true };
  },
};
export const VARIETY = { nook: 4, roots: 3, pendant: 3, toadstool: 3 };
// A bridge of planks slung on ropes from a to b, in its own place in the world
export function slung(r, a, b) {
  const j = new Joiner(), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.ceil(L / 0.43), sag = min(2.2, L * 0.05), at = (u) => [0, u * dy - 4 * sag * u * (1 - u), u * L], side = (u, k, h) => { const p = at(u); return [k * (0.95 + 0.05 * sin(u * 23 + k)), p[1] + h - 0.22 * sin(u * PI * 4) ** 2 * (h > 0.5 ? 1 : 0), p[2]]; };
  for (let i = 0; i <= n; i++) { const u = i / n, p = at(u), q = at(min(1, u + 0.01)), o = at(max(0, u - 0.01)), pitch = -Math.atan2(q[1] - o[1], q[2] - o[2]); j.slab(wob(r, 0.05), p[1] - 0.05 + wob(r, 0.012), p[2], 0.98 + wob(r, 0.07), 0.045, 0.19, MAT.wood, tint(C.wood, r.range(0.66, 1.15)), { yaw: wob(r, 0.05), pitch }); }
  for (const k of [-1, 1]) for (const [h, t] of [[-0.1, 0.055], [0.98, 0.05]]) { const p = []; for (let i = 0; i <= 26; i++) p.push([...side(i / 26, k, h), t]); j.tube(p, MAT.cloth, C.rope, 5); }
  for (const k of [-1, 1]) for (let i = 1; i < L / 1.7; i++) { const u = (i * 1.7) / L; j.tube([[...side(u, k, -0.1), 0.022], [...side(u, k, 0.98), 0.022]], MAT.cloth, C.rope, 4); }
  for (const u of [0, 1]) for (const k of [-1, 1]) { const p = at(u), z = p[2] + (u ? 0.25 : -0.25); j.tube([[k * 1.12, p[1] - 1.5, z, 0.17], [k * 1.08, p[1] + 1.45, z, 0.13]], MAT.wood, C.dark, 8).tube([[k * 1.08, p[1] + 1.1, z, 0.17], [k * 1.08, p[1] + 0.85, z, 0.17]], MAT.cloth, C.rope, 7); }
  const m = merge(j); return { kind: "span", v: 0, mesh: m, far: null, spots: [], lights: [], hang: true, yaw };
}
export const makeMore = (kind, seed, v) => ({ kind, v, ...MORE[kind](stream(seed, kind, v), v) });
