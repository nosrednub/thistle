// Things that belong under a mountain. Made the same way as everything in kinds.js, but kept
// apart so that an ordinary island neither makes them nor changes because of them.
import { Sculpt, Joiner, MAT, merge, ball, egg, limb, crag, frame } from "./sculpt.js";
import { MAKE, make } from "./kinds.js";
import { stream, clamp, mix } from "./num.js";
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2), { cos, sin, PI, sqrt, abs, max, min } = Math, TAU = PI * 2, DRY = 128;
const tint = (c, k) => c.map((v) => clamp(v * k, 0, 1)), wob = (r, a) => r.range(-a, a);
const C = { wood: hex(0x80634a), dark: hex(0x4d392b), iron: hex(0x45474a), rust: hex(0x6a4a38), rock: hex(0x8f867a), bone: hex(0xc9bda2), rope: hex(0xa58c62), glow: hex(0xffc46a), paper: hex(0xd8c9a4) };
export const HUES = [["#8fd4ff", 0x86c8ea], ["#c9a6ff", 0xb79be0], ["#9fe8c0", 0x8fd6ae], ["#ffc18f", 0xeab08a]], CAPS = [["#59e0cf", 0x3fd6c2, 0x1d6a66], ["#8fa8ff", 0x7f9bff, 0x3a4690], ["#ffb060", 0xffa850, 0x8a4a1e]];
const out = (s, box, S, { join, far = 2.2, dry = true, ...rest } = {}) => { const near = merge(s.finish(box, S), join), low = far ? merge(s.finish(box, S * far), join) : near; if (dry) for (const m of [near, low]) for (let i = 0; i < m.mat.length; i++) if (m.mat[i] < DRY) m.mat[i] += DRY; return { mesh: near, far: low, spots: s.spots, lights: s.lights, ...rest }; };
const joined = (j, spots = [], lights = [], rest = {}) => { const m = merge(j); return { mesh: m, far: m, spots, lights, ...rest }; };

const OWN = {
  // Spears of dripstone standing close together, with room for one behind them
  mite(r, v) {
    const s = new Sculpt("mit" + r.int(1e6)), n = 5 + (v % 3), H = [1.9, 3.1, 4.4][v % 3], c = tint(C.rock, r.range(0.8, 1.05));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU * 0.8 + 0.6, d = i ? r.range(1.1, 1.75) : 0.1, h = H * (i ? r.range(0.35, 0.8) : 1), x = i ? cos(a) * d : -0.9, z = i ? sin(a) * d : -0.6, R = 0.2 + h * r.range(0.12, 0.16); s.add(limb([x, -0.5, z], [x + wob(r, 0.12), h, z + wob(r, 0.12)], R, 0.05), MAT.rock, tint(c, r.range(0.85, 1.12)), 0.35).add(egg(x, h * 0.3, z, R * 1.02, 0.2, R * 1.02), MAT.rock, c, 0.2); }
    s.add(egg(0, -0.15, 0, 2.2, 0.35, 2), MAT.rock, c, 0.5).cut(egg(0.35, 0.75, 0.35, 0.72, 0.7, 0.72), 0.1).weather(0.05, 0.34, 0.03, 0.13).spot("among the stalagmites", 0.35, 0.12, 0.35);
    return out(s, [-2.8, -0.6, -2.6, 2.8, H + 0.3, 2.8], 0.12);
  },
  crystals(r, v) {
    const j = new Joiner(), [css, h] = HUES[v % 4], c = hex(h), big = v > 3; for (let i = 0; i < (big ? 15 : 11); i++) { const a = i * 2.4 + wob(r, 0.3), d = i < 3 ? 0.35 : r.range(0.7, 1.9), L = (big ? 4.6 : 2.4) * (i < 3 ? r.range(0.75, 1.05) : r.range(0.2, 0.55)), w = i < 3 ? 0.24 : 0.5; j.crystal(cos(a) * d, -0.25, sin(a) * d, cos(a) * w, 1, sin(a) * w, L + 0.25, 0.09 + L * 0.1, MAT.crystal, tint(c, r.range(0.65, 1.1))); }
    return joined(j, [{ kind: "among the crystals", x: 1.05, y: 0.05, z: 1.15, yaw: 0.8 }], [{ x: 0, y: big ? 2.4 : 1.4, z: 0, c: css, r: big ? 13 : 9 }]);
  },
  // Small mushrooms that light themselves
  caps(r, v) {
    const j = new Joiner(), [css, glow, body] = CAPS[v % 3]; for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 0.16 + sqrt(i) * 0.24, h = r.range(0.14, 0.75) * (i < 4 ? 1.35 : 0.8), R = h * r.range(0.3, 0.46), x = cos(a) * d, z = sin(a) * d, bx = wob(r, 0.12); j.tube([[x, -0.1, z, R * 0.2], [x + bx, h * 0.6, z, R * 0.13], [x + bx, h, z, R * 0.15]], MAT.cap, hex(0xcfc6b0), 6, false).tube([[x + bx, h - R * 0.12, z, R * 0.94], [x + bx, h, z, R], [x + bx, h + R * 0.3, z, R * 0.82], [x + bx, h + R * 0.52, z, R * 0.42], [x + bx, h + R * 0.58, z, 0.004]], MAT.crystal, hex(glow), 10, false).tube([[x + bx, h - R * 0.1, z, R * 0.9], [x + bx, h - R * 0.02, z, R * 0.1]], MAT.glow, tint(hex(body), 0.8), 10, false); }
    return joined(j, [], [{ x: 0, y: 0.8, z: 0, c: css, r: 7 }], { soft: true });
  },
  // Four metres of narrow railway, along z
  track(r) { const j = new Joiner(); for (let i = 0; i < 5; i++) j.slab(wob(r, 0.05), 0.05, -1.6 + i * 0.8, 0.78, 0.055, 0.12, MAT.wood, tint(C.dark, r.range(0.8, 1.2)), { yaw: wob(r, 0.07) }); for (const x of [-0.45, 0.45]) j.slab(x, 0.15, 0, 0.035, 0.05, 2.03, MAT.wood, C.rust); return joined(j, [], [], { soft: true }); },
  cartbox(r, v) {
    const j = new Joiner(), c = v % 2 ? C.wood : tint(C.rust, 1.1); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { j.slab(s * (0.62 + i * 0.045), 0.62 + i * 0.24, 0, 0.035, 0.115, 1.02, MAT.wood, tint(c, r.range(0.8, 1.15)), { roll: -s * 0.18 }); j.slab(0, 0.62 + i * 0.24, s * 1.0, 0.66 + i * 0.045, 0.115, 0.035, MAT.wood, tint(c, r.range(0.8, 1.15))); } for (const z of [-0.6, 0.6]) { const p = []; for (let i = 0; i <= 12; i++) p.push([s * 0.47, 0.36 + sin((i / 12) * TAU) * 0.2, z + cos((i / 12) * TAU) * 0.2, 0.05]); j.tube(p, MAT.wood, C.iron, 5, false).tube([[s * 0.42, 0.36, z, 0.1], [s * 0.54, 0.36, z, 0.08]], MAT.wood, C.iron, 7); } for (const z of [-0.75, 0.75]) j.slab(s * 0.8, 0.98, z, 0.03, 0.5, 0.06, MAT.wood, C.iron, { roll: -s * 0.18 }); }
    j.slab(0, 0.5, 0, 0.64, 0.05, 1.0, MAT.wood, C.dark).slab(0, 0.36, 0, 0.3, 0.07, 1.15, MAT.wood, C.dark); return joined(j, [{ kind: "ore cart", x: 0, y: 0.57, z: 0, yaw: 0 }]);
  },
  // Two posts and a lintel, with a lamp. Made five metres wide.
  prop(r) { const j = new Joiner(), c = tint(C.wood, 0.85); for (const x of [-2.5, 2.5]) j.tube([[x * 1.06, -0.6, 0, 0.2], [x, 3.6, wob(r, 0.08), 0.17]], MAT.bark, c, 8).tube([[x * 1.0, 2.5, 0, 0.09], [x * 0.66, 3.5, 0, 0.09]], MAT.wood, C.dark, 6); j.tube([[-2.95, 3.68, 0, 0.2], [0, 3.6, 0, 0.19], [2.95, 3.7, 0, 0.2]], MAT.bark, tint(c, 0.9), 8).tube([[0.7, 3.5, 0, 0.012], [0.7, 3.05, 0, 0.012]], MAT.wood, C.iron, 4).tube([[0.7, 3.06, 0, 0.12], [0.7, 2.98, 0, 0.03]], MAT.wood, C.iron, 7).tube([[0.7, 2.98, 0, 0.09], [0.7, 2.76, 0, 0.1]], MAT.glow, C.glow, 7); return joined(j, [], [{ x: 0.7, y: 2.8, z: 0, c: "#ffb45c", r: 10 }]); },
  // A tall bookcase. The bottom shelf has been emptied by somebody of about your size.
  shelf(r) {
    const j = new Joiner(), w = 1.5, H = 3.3, dye = [0x7a2f2a, 0x2f4a5c, 0x4c5a30, 0x8a6a2e, 0x5a3a56, 0x3a3230].map(hex); for (const x of [-w, w]) j.slab(x, H / 2, 0, 0.06, H / 2, 0.42, MAT.wood, C.dark); j.slab(0, H / 2, -0.4, w, H / 2, 0.03, MAT.wood, tint(C.dark, 0.7)).slab(0, H + 0.05, 0, w + 0.12, 0.07, 0.48, MAT.wood, C.wood);
    for (const y of [0.05, 1.12, 1.82, 2.52]) j.slab(0, y, 0, w, 0.035, 0.4, MAT.wood, C.wood); for (const y of [1.155, 1.855, 2.555]) for (let x = -w + 0.12; x < w - 0.12; ) { const t = r.range(0.035, 0.075), h = r.range(0.2, 0.29); if (r.next() < 0.1) { x += 0.2; continue; } j.slab(x + t, y + h, 0.06 + wob(r, 0.04), t, h, 0.2, MAT.cloth, tint(r.pick(dye), r.range(0.8, 1.3)), { roll: r.next() < 0.1 ? 0.16 : 0, soft: 0.06 }); x += t * 2 + 0.012; }
    for (let i = 0; i < 4; i++) j.slab(-1.15 + wob(r, 0.05), 0.13 + i * 0.09, 0.08, 0.2, 0.04, 0.26, MAT.cloth, r.pick(dye), { yaw: wob(r, 0.4) }); return joined(j, [{ kind: "behind the books", x: 0.35, y: 0.1, z: 0, yaw: 0 }]);
  },
  // Something green that hangs from the edge of a hole in the roof
  vine(r, v) { const j = new Joiner(), puffs = [], L = [4, 6.5, 9][v % 3]; for (let i = 0; i < 4; i++) { const a = i * 1.7, x = cos(a) * 0.5, z = sin(a) * 0.5, l = L * r.range(0.6, 1), p = []; for (let k = 0; k <= 5; k++) p.push([x + sin(k + i) * 0.12, 0.4 - (k / 5) * l, z + cos(k * 1.3 + i) * 0.12, 0.035 - k * 0.004]); j.tube(p, MAT.bark, hex(0x4d4a2c), 4); for (let y = 0.2; y > -l; y -= 0.85) puffs.push({ x: x + wob(r, 0.2), y, z: z + wob(r, 0.2), r: r.range(0.32, 0.55) * (1 + y / l / 2.5), droop: true }); } return { mesh: merge(j), far: null, spots: [], lights: [], puffs, soft: true, dense: 0.8 }; },
  // Ferns: a crown of long fronds close to the ground
  fern(r) {
    const j = new Joiner(), leaf = (p, q, u, v, c) => { for (const s of [1, -1]) { const o = j.n; for (const k of [p, q, v, u]) j.put(k, [0.2 * s, 0.95, 0.1], c, MAT.leaf + DRY); s > 0 ? j.idx.push(o, o + 1, o + 2, o, o + 2, o + 3) : j.idx.push(o, o + 2, o + 1, o, o + 3, o + 2); } };
    for (let i = 0; i < 17; i++) { const a = i * 2.4, L = r.range(0.7, 1.3), c = tint(hex(0x64803a), r.range(0.6, 1.25)), rise = r.range(0.45, 1.05), P = (u, w) => [cos(a) * L * u - sin(a) * w, L * rise * (u * 1.6 - u * u * 1.3) - abs(w) * 0.35, sin(a) * L * u + cos(a) * w]; for (let k = 0; k < 9; k++) { const u = 0.08 + k * 0.1, w = 0.24 * L * sin(PI * min(1, 0.22 + u * 0.78)); for (const s of [-1, 1]) leaf(P(u, 0), P(u + 0.075, 0), P(u + 0.05, w * s), P(u + 0.1, w * s * 0.96), tint(c, 0.7 + u * 0.5)); } }
    return joined(j, [], [], { soft: true });
  },
  // One stride of a hanging bridge: two boards and a bit of rail
  plank(r) { const j = new Joiner(); for (const z of [-0.27, 0.25]) j.slab(wob(r, 0.04), 0, z, 0.78, 0.045, 0.22, MAT.wood, tint(C.wood, r.range(0.7, 1.15)), { yaw: wob(r, 0.05) }); const rail = new Joiner(); for (const x of [-0.82, 0.82]) rail.tube([[x, 1.0, -0.52, 0.035], [x, 0.98, 0.52, 0.035]], MAT.cloth, C.rope, 5).tube([[x, 0, 0, 0.02], [x, 1, 0, 0.02]], MAT.cloth, C.rope, 4).tube([[x, 0.02, -0.52, 0.04], [x, 0.02, 0.52, 0.04]], MAT.cloth, C.rope, 5); return { mesh: merge(j), trim: merge(rail), far: merge(j, rail), spots: [], lights: [] }; },
  // A lantern on a long cord. y = 0 is where it is tied.
  lamp(r, v) { const j = new Joiner(), L = [2.2, 3.8, 6][v % 3], c = [C.glow, hex(0xff9a5a), hex(0xffdc8a)][v % 3]; j.tube([[0, 0.5, 0, 0.014], [0, -L, 0, 0.014]], MAT.cloth, C.rope, 4).tube([[0, -L + 0.02, 0, 0.05], [0, -L - 0.05, 0, 0.17], [0, -L - 0.09, 0, 0.15]], MAT.wood, C.dark, 8).tube([[0, -L - 0.09, 0, 0.14], [0, -L - 0.24, 0, 0.2], [0, -L - 0.42, 0, 0.13]], MAT.glow, tint(c, 0.9), 9).tube([[0, -L - 0.42, 0, 0.14], [0, -L - 0.48, 0, 0.09]], MAT.wood, C.dark, 8); return joined(j, [], [{ x: 0, y: -L - 0.3, z: 0, c: "#ffb45c", r: 10 }], { soft: true }); },
  // Something enormous swam here when the mountain was the floor of a sea
  whale(r) {
    const s = new Sculpt("wha" + r.int(1e6)), c = C.bone, spine = (z) => 3.1 + 1.0 * cos(z / 9) - max(0, -z - 6) * 0.17; for (let i = 0; i < 26; i++) { const z = 9 - i * 1.05, k = z > 6 ? 0.8 : max(0.35, 1 - max(0, -z) / 24); s.add(egg(sin(z / 7) * 1.2, spine(z), z, 0.42 * k, 0.45 * k, 0.4), MAT.stone, tint(c, r.range(0.85, 1.05)), 0.12).add(limb([sin(z / 7) * 1.2, spine(z), z], [sin(z / 7) * 1.2, spine(z) + 0.95 * k, z - 0.25], 0.16 * k, 0.09), MAT.stone, c, 0.1); }
    for (let i = 0; i < 10; i++) { const z = 6.6 - i * 1.35, w = 3.1 * sqrt(max(0.12, 1 - ((i - 4) / 7.2) ** 2)), y = spine(z), x = sin(z / 7) * 1.2; for (const k of [-1, 1]) { if ((i * 7 + k) % 9 === 4) continue; s.add(limb([x, y, z], [x + k * w * 0.85, y - 0.5, z - 0.2], 0.25, 0.23), MAT.stone, c, 0.1).add(limb([x + k * w * 0.85, y - 0.5, z - 0.2], [x + k * w, y - 2.1, z - 0.35], 0.23, 0.2), MAT.stone, c, 0.12).add(limb([x + k * w, y - 2.1, z - 0.35], [x + k * w * 0.72, -0.3, z - 0.5], 0.2, 0.13), MAT.stone, c, 0.12); } }
    s.add(egg(1.2, 1.9, 12.6, 2.1, 1.75, 3.4), MAT.stone, c, 0.4).add(egg(1.0, 1.2, 16, 1.0, 0.8, 2.4), MAT.stone, c, 0.8).cut(egg(1.2, 1.2, 12.6, 1.45, 1.15, 2.5), 0.25).cut(egg(-0.7, 1.9, 13.6, 0.9, 0.62, 0.7), 0.15).cut(egg(3.1, 1.9, 13.6, 0.9, 0.62, 0.7), 0.15).cut(limb([1.2, 0.8, 11], [1.2, 0.8, 8.4], 0.85), 0.2).weather(0.07, 0.8, 0.03, 0.2);
    s.spot("skull of the stone whale", 1.2, 0.15, 12.4).spot("ribs of the stone whale", -1.4, 0.05, 2.2); return out(s, [-4.6, -0.5, -19, 5, 5.8, 19], 0.2);
  },
  // A stone the size of a cottage, broken open
  geode(r, v) {
    const s = new Sculpt("geo" + r.int(1e6)), j = new Joiner(), [css, h] = HUES[v % 4]; s.add(crag(r, 0, 1.9, 0, 4.2, 3.7, 4, 16, 0.8, frame(r, 0.6)), MAT.rock, tint(C.rock, 0.8)).cut(egg(0, 1.75, 0.6, 2.9, 2.4, 2.9), 0.15, MAT.stone, tint(hex(h), 0.35)).cut(egg(0.6, 1.5, 4, 1.5, 1.75, 2.4), 0.3).cut(limb([-2, 0.6, 0], [-5, 0.6, -1.5], 0.7), 0.2).weather(0.08, 0.6);
    for (let i = 0; i < 70; i++) { const a = r.next() * TAU, u = r.range(-0.1, 0.98), q = sqrt(1 - u * u), x = cos(a) * q, z = sin(a) * q; if (z > 0.35 && u < 0.75 && abs(x) < 0.75) continue; if (x < -0.6 && u < 0.1) continue; const L = r.range(0.35, 1.05); j.crystal(x * 2.85, 1.75 + u * 2.35, 0.6 + z * 2.85, -x + wob(r, 0.3), -u + 0.15, -z + wob(r, 0.3), L, 0.07 + L * 0.13, MAT.crystal, tint(hex(h), r.range(0.6, 1.15))); }
    s.light(0, 1.9, 0.6, css, 13).spot("inside the geode", -0.5, 0.05, -0.3); return out(s, [-4.8, -0.6, -4.8, 4.8, 6, 4.8], 0.2, { join: j });
  },
};
// Only what this world uses is made, the first time it is asked for.
export function kitOf(seed, Shape) {
  const kit = {}, get = (kind, v = 0) => { const l = (kit[kind] ||= []), had = l.find((q) => q.v === v); if (had) return had; const q = OWN[kind] ? { kind, v, ...OWN[kind](stream(seed, kind, v), v) } : make(kind, seed, v); q.id = kind + v; if (!q.soft) { const y = q.mesh.pos; q.shape = new Shape(y, q.mesh.idx, q.bounce ? (i, ny) => q.bounce(y[i * 3 + 1], ny) : null); } l.push(q); return q; };
  return { kit, get, known: (k) => k in OWN || k in MAKE };
}
