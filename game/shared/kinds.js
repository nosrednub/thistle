// Everything that stands on the land. Each maker sculpts one thing around the origin, facing
// +z, and marks its hiding places. A world makes a few of each and places them many times.
import { Sculpt, Joiner, MAT, merge, ball, egg, limb, box, drum, ring } from "./sculpt.js";
import { stream, clamp, mix } from "./num.js";
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2), { cos, sin, PI, sqrt, abs, max, min } = Math, TAU = PI * 2;
const tint = (c, k) => c.map((v) => clamp(v * k, 0, 1));
const C = { rock: hex(0x8f897f), red: hex(0xb5714a), pale: hex(0xc9c2b2), stone: hex(0xa79f8f), wood: hex(0x8a5f3c), dark: hex(0x5b3d28), bark: hex(0x6e5140), birch: hex(0xd9d3c4), thatch: hex(0xb08a4a), plaster: hex(0xe2d3b4), turf: hex(0x5f8236), glow: hex(0xffc46a), rope: hex(0xc2a26a), iron: hex(0x4a4c50), sand: hex(0xd8c393), straw: hex(0xd9b45a), mush: hex(0xeadfc8) };
// Turf settles wherever a surface faces the sky.
const mossy = (over = 0.72, c = C.turf, under = 99) => (x, y, z, a, b, d, m) => (y < under && b > over && (m.mat === MAT.rock || m.mat === MAT.stone || m.mat === MAT.bark) ? { mat: MAT.turf, c } : null);
const out = (s, bounds, S, extra = {}) => { const { dress, join, far = 2.3, keep, ...rest } = extra; const near = s.finish(bounds, S, dress); return { mesh: merge(near, join), far: far ? merge(s.finish(bounds, S * far, dress), keep) : null, spots: s.spots, lights: s.lights, ...rest }; };
const wob = (r, a) => r.range(-a, a);

export const MAKE = {
  // A cottage: bulging walls, a roof that sags along its ridge, a loft, a hearth
  cottage(r, v = 0) {
    const s = new Sculpt("cot" + r.int(1e6)), j = new Joiner(), tall = v % 3 === 1, hx = r.range(3.5, 4.3), hz = r.range(2.9, 3.4), H = tall ? 5.1 : 2.75, top = H + r.range(3.1, 3.7), sag = r.range(0.35, 0.7), over = 0.85, lean = wob(r, 0.35);
    const wall = tint(r.pick([C.plaster, hex(0xd9b48f), hex(0xcfd3c0), hex(0xe5c0a0), hex(0xb9c4c4)]), 1), roofC = r.pick([C.thatch, hex(0x9a7440), hex(0x7c6b4a), hex(0x8a4f3a), hex(0x4f6a68)]), roofM = MAT.thatch;
    const slope = (x, y, z) => { const u = min(1.4, abs(z - lean * clamp((y - H) / 3, 0, 1)) / (hz + over)), ry = top + sag * ((x / hx) ** 2 - 0.4); return (y - (ry - (ry - H + 0.55) * (u * 0.78 + 0.22 * u * u))) * 0.62; };
    const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
    const shell = box(0, H / 2 + 1.6, 0, hx, H / 2 + 2.4, hz, 0.75), room = box(0, H / 2 + 1.7, 0, hx - 0.34, H / 2 + 1.55, hz - 0.34, 0.45), lid = box(0, top - 1.2, 0, hx + 0.75, 4, hz + over, 0.5);
    s.add((x, y, z) => { const b = 0.16 * sin(y * 1.1 + 0.4) * clamp(y / 2, 0, 1); return sm(shell(x, y, z) - b, slope(x, y, z) + 0.15, 0.2); }, MAT.plaster, wall)
      .add(box(0, 0.1, 0, hx + 0.16, 0.75, hz + 0.16, 0.6), MAT.stone, C.stone, 0.25);
    const wing = v % 3 === 2 || r.next() < 0.35, wx = (hx + 1.1) * (r.next() < 0.5 ? 1 : -1);
    if (wing) s.add(egg(wx, 0.7, -0.4, 2.1, 2.5, 2.2), MAT.plaster, wall, 0.7).add(egg(wx * 1.02, 1.9, -0.4, 2.5, 1.7, 2.6), roofM, roofC, 0.15);
    s.add((x, y, z) => { const d = slope(x, y, z); return sm(sm(d, -(d + 0.42), 0.12), lid(x, y, z), 0.3); }, roofM, roofC, 0.08)
      .add(limb([-(Math.sign(wx) || 1) * (hx - 0.3), 0, -0.9], [-(Math.sign(wx) || 1) * (hx + 0.05), top + 0.9, -0.8 + lean], 0.72, 0.42), MAT.stone, tint(C.stone, 0.85), 0.2);
    s.cut((x, y, z) => sm(room(x, y, z), slope(x, y, z) + 0.62, 0.3), 0.08, MAT.plaster, tint(wall, 0.9));
    if (wing) s.cut(egg(wx * 0.98, 1.0, -0.4, 1.75, 1.15, 1.75), 0.2, MAT.plaster, tint(wall, 0.85)).cut(limb([wx * 0.6, 0.9, -0.4], [wx, 0.9, -0.4], 0.72), 0.1);
    s.cut(box(0, 1.0, hz, 0.66, 1.15, 0.9, 0.6), 0.1, MAT.wood, C.wood);
    const wins = [[-2.1, 1.55, hz, 0], [2.1, 1.55, hz, 0], [1.4, 1.5, -hz, PI], [-1.7, 1.5, -hz, PI]]; if (tall) wins.push([0, 4.1, hz, 0], [-1.6, 4, -hz, PI], [1.7, 4, hz, 0]);
    for (const [x, y, z, a] of wins) s.cut(egg(x, y, z, 0.52, 0.58, 0.75), 0.06, MAT.wood, C.wood);
    s.cut(egg(hx * 0.98, H + 1.5, lean * 0.4, 0.8, 0.5, 0.5), 0.05, MAT.wood, C.wood);
    s.weather(0.05, 1.3);
    // Frames, beams, furniture
    const arch = (x, y, z, w, h, t) => { const p = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI; p.push([x + cos(a) * w, y + sin(a) * w * 0.8, z, t]); } j.tube([[x + w, y - h, z, t], ...p, [x - w, y - h, z, t]], MAT.wood, C.dark); };
    arch(0, 1.45, hz + 0.06, 0.68, 1.4, 0.1);
    for (const [x, y, z, a] of wins) { const q = [], o = z > 0 ? 0.08 : -0.08; for (let i = 0; i <= 14; i++) q.push([x + cos((i / 14) * TAU) * 0.54, y + sin((i / 14) * TAU) * 0.6, z + o, 0.07]); j.tube(q, MAT.wood, C.dark, 6, false); j.slab(x, y - 0.68, z + o * 3.2, 0.62, 0.05, 0.2, MAT.wood, C.wood); if (r.next() < 0.6) for (let i = 0; i < 5; i++) j.tube([[x - 0.45 + i * 0.22, y - 0.6, z + o * 3.4, 0.03], [x - 0.45 + i * 0.22 + wob(r, 0.06), y - 0.38, z + o * 3.6, 0.07]], MAT.leaf, r.pick([hex(0xd6455c), hex(0xf2c14e), hex(0xe9e4f2), hex(0x7a62c9)]), 5); }
    for (const x of [-hx + 0.05, hx - 0.05]) for (const z of [hz, -hz]) j.tube([[x, 0, z * 0.99, 0.13], [x * 1.01, H * 0.5, z * 1.05, 0.11], [x * 0.99, H + 0.1, z * 0.99, 0.12]], MAT.wood, C.dark);
    for (const z of [hz + 0.04, -hz - 0.04]) { j.tube([[-hx, H - 0.35, z, 0.1], [0, H - 0.42, z * 1.02, 0.1], [hx, H - 0.35, z, 0.1]], MAT.wood, C.dark); if (tall) j.tube([[-hx, 2.75, z, 0.1], [hx, 2.7, z, 0.1]], MAT.wood, C.dark); }
    j.slab(-0.98, 0.98, hz + 0.6, 0.6, 1.0, 0.05, MAT.wood, r.pick([hex(0x8c3b2e), hex(0x2f6a6a), hex(0x44683a), hex(0x3c4f7a)]), { yaw: 1.05 });
    j.slab(0, 0.1, 0, hx - 0.3, 0.07, hz - 0.3, MAT.wood, C.wood);
    const loft = tall ? 2.72 : 2.45, back = -0.2; for (let i = 0; i < 9; i++) j.slab(mix(-hx + 0.6, hx - 0.6, i / 8), loft, tall ? -0.5 : back - hz * 0.42, (hx - 0.35) / 9, 0.06, tall ? hz - 0.95 : hz * 0.5, MAT.wood, tint(C.wood, r.range(0.8, 1.1)));
    j.tube([[hx - 1.3, 0.1, hz - 1.3, 0.05], [hx - 1.3, loft + 0.5, tall ? hz - 1.35 : 0.1, 0.05]], MAT.wood, C.dark).tube([[hx - 0.75, 0.1, hz - 1.3, 0.05], [hx - 0.75, loft + 0.5, tall ? hz - 1.35 : 0.1, 0.05]], MAT.wood, C.dark);
    j.slab(-hx + 1.35, 0.95, -hz + 1.15, 0.85, 0.09, 0.6, MAT.cloth, r.pick([hex(0xa8433b), hex(0x3f6f8f), hex(0xc99b3d)])); for (const [a, b] of [[-0.8, -0.5], [0.8, -0.5], [-0.8, 0.5], [0.8, 0.5]]) j.slab(-hx + 1.35 + a, 0.5, -hz + 1.15 + b, 0.06, 0.42, 0.06, MAT.wood, C.dark);
    j.slab(0.9, 0.85, -0.4, 0.75, 0.06, 0.55, MAT.wood, C.wood); j.tube([[0.9, 0.1, -0.4, 0.2], [0.9, 0.5, -0.4, 0.1], [0.9, 0.85, -0.4, 0.22]], MAT.wood, C.dark);
    const cx = hx - 0.85, cz = -hz + 1.0; for (const [x, y, z, a, b, c] of [[0, 1.05, -0.55, 0.5, 0.95, 0.05], [-0.5, 1.05, 0, 0.05, 0.95, 0.55], [0, 2.02, 0, 0.55, 0.05, 0.6], [0.28, 1.05, 0.55, 0.24, 0.95, 0.05]]) j.slab(cx + x, y, cz + z, a, b, c, MAT.wood, C.dark);
    j.tube([[0.95, 1.95, hz + 0.1, 0.03], [0.95, 2.05, hz + 0.45, 0.03]], MAT.wood, C.iron, 5).tube([[0.95, 1.95, hz + 0.45, 0.1], [0.95, 1.7, hz + 0.45, 0.13]], MAT.glow, C.glow, 7);
    j.tube([[0, loft + (tall ? 1.6 : 0.9), 0.8, 0.09], [0, loft + (tall ? 1.35 : 0.65), 0.8, 0.12]], MAT.glow, C.glow, 7);
    s.light(0, 2.0, 0.6, "#ffb45c", 8).light(0.95, 1.9, hz + 0.8, "#ffb45c", 7);
    s.spot("loft", -1.4, loft + 0.08, -hz * 0.55).spot("under the bed", -hx + 1.35, 0.18, -hz + 1.15).spot("wardrobe", cx + 0.05, 0.18, cz).spot("behind the chimney", -(Math.sign(wx) || 1) * (hx - 1.0), top + 0.1, lean + 0.05);
    if (wing) s.spot("pantry", wx * 1.05, 0.12, -0.5);
    const w = hx + (wing ? 4 : 1.4);
    return out(s, [-w, -0.8, -hz - 1.7, w, top + 1.8, hz + 1.7], 0.21, { join: j, dress: (x, y, z, a, b, c, m) => (m.mat === MAT.thatch && b > 0.5 && s.n.at3(x * 0.6, y * 0.6, z * 0.6) > 0.35 ? { mat: MAT.turf, c: tint(C.turf, 0.9) } : null) });
  },
  // A home under a hill, with a round door at each end
  burrow(r) {
    const s = new Sculpt("bur" + r.int(1e6)), j = new Joiner(), h = r.range(3.8, 4.5);
    s.add(egg(0, 0.2, 0, 8.2, h, 6.6), MAT.turf, C.turf).add(egg(-4, 0.1, 2.5, 4.5, 3, 4), MAT.turf, C.turf, 1.5).add(egg(3.6, 0, -3.4, 4.6, 2.9, 3.6), MAT.turf, C.turf, 1.5).add(limb([2.6, 2.6, 1], [2.8, h + 1.6, 1.1], 0.5, 0.34), MAT.stone, C.stone, 0.2);
    s.cut(egg(0, 1.15, 0.4, 3.2, 1.75, 2.4), 0.3, MAT.plaster, C.plaster).cut(egg(-4.4, 1.0, 0.9, 1.9, 1.4, 1.8), 0.3, MAT.plaster, C.plaster).cut(egg(3.9, 1.0, -2.2, 1.9, 1.35, 1.7), 0.3, MAT.plaster, C.plaster)
      .cut(limb([0, 0.95, 0], [0, 1.0, 8], 0.86), 0.15, MAT.wood, C.wood).cut(limb([-1, 0.85, 0.5], [-4.4, 0.85, 0.9], 0.74), 0.2, MAT.plaster, C.plaster).cut(limb([1, 0.85, 0], [3.9, 0.85, -2.2], 0.74), 0.2, MAT.plaster, C.plaster).cut(limb([3.9, 0.75, -2.2], [6.3, 0.75, -7.5], 0.7), 0.15, MAT.rock, C.dark);
    for (const x of [-2.1, 2.1]) s.cut(limb([x, 1.6, 1], [x * 1.25, 1.9, 7], 0.46), 0.1, MAT.wood, C.wood);
    s.weather(0.16, 2.2, 0.05, 0.7);
    const hoop = (x, y, z, R, t, yaw = 0) => { const p = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * TAU; p.push([x + cos(a) * R * cos(yaw), y + sin(a) * R, z - cos(a) * R * sin(yaw), t]); } j.tube(p, MAT.wood, C.dark, 7, false); };
    hoop(0, 0.98, 6.2, 0.92, 0.12); j.slab(-1.35, 0.95, 6.8, 0.75, 0.75, 0.06, MAT.wood, r.pick([hex(0x3d7a46), hex(0xb8862e), hex(0x326a86)]), { yaw: 0.9, soft: 0.3 });
    j.slab(1.4, 0.7, -0.9, 0.9, 0.06, 0.5, MAT.wood, C.wood).tube([[1.4, 0, -0.9, 0.18], [1.4, 0.7, -0.9, 0.12]], MAT.wood, C.dark);
    j.slab(-4.7, 0.8, 0.3, 0.9, 0.08, 0.55, MAT.cloth, hex(0x8f4f6a)); for (const a of [-0.8, 0.8]) j.slab(-4.7 + a, 0.4, 0.3, 0.06, 0.4, 0.5, MAT.wood, C.dark);
    j.tube([[0, 2.3, 0.6, 0.12], [0, 2.05, 0.6, 0.14]], MAT.glow, C.glow, 7).tube([[1.3, 1.7, 6.3, 0.1], [1.3, 1.45, 6.3, 0.12]], MAT.glow, C.glow, 7);
    s.light(0, 1.9, 0.6, "#ffb45c", 8).light(1.3, 1.6, 6.7, "#ffb45c", 6).spot("burrow bed", -4.7, 0.05, 0.3).spot("pantry", 4.4, 0.05, -1.4).spot("back tunnel", 4.9, 0.05, -4.4);
    return out(s, [-9.5, -1, -8.5, 9.5, h + 2.2, 8], 0.3, { join: j });
  },
  // A tower with a stair winding up inside: lighthouse, mill or watchtower
  tower(r, v = 0) {
    const s = new Sculpt("tow" + r.int(1e6)), j = new Joiner(), H = r.range(15, 19) + (v === 1 ? 5 : 0), R = 3.7, R1 = 2.75, wall = v === 1 ? hex(0xe8e2d4) : v === 2 ? hex(0xd3b98f) : C.stone, mat = v ? MAT.plaster : MAT.stone;
    s.add(drum(0, 0, -1, H, R, R1, 0.3), mat, wall).add(drum(0, 0, -1, 1, R + 0.5, R + 0.2, 0.4), MAT.stone, C.stone, 0.5).add(drum(0, 0, H - 0.8, H + 0.35, R1 + 0.5, R1 + 1.15, 0.2), MAT.stone, tint(C.stone, 0.9), 0.5).add(ring(0, H + 0.9, 0, R1 + 0.95, 0.22), MAT.stone, C.stone, 0.4);
    s.cut(drum(0, 0, 0, H + 3, R - 0.5, R1 - 0.42, 0.1), 0.05, MAT.plaster, tint(C.plaster, 0.8));
    s.add(drum(0, 0, H + 0.02, H + 0.36, R1 - 0.3, R1 - 0.3, 0.05), MAT.wood, C.wood, 0.1);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; s.add(limb([cos(a) * (R1 - 0.1), H, sin(a) * (R1 - 0.1)], [cos(a) * (R1 - 0.2), H + 2.9, sin(a) * (R1 - 0.2)], 0.24), MAT.wood, C.dark, 0.15); }
    const roofC = v === 1 ? hex(0xb8462f) : C.thatch;
    s.add((x, y, z) => { const q = sqrt(x * x + z * z), t = clamp((y - H - 2.6) / 4.2, 0, 1), w = (R1 + 1.3) * (1 - t) ** 1.25 + 0.05; return max(q - w, H + 2.6 - y + 0.12 * q, y - H - 7) * 0.7; }, MAT.thatch, roofC, 0.2).cut(egg(0, H + 2.3, 0, R1, 1.5, R1), 0.2, MAT.wood, C.dark);
    s.cut(box(0, 1.05, R, 0.72, 1.2, 1.2, 0.6), 0.1, MAT.wood, C.wood);
    const holeA = 2.2; s.cut(drum(cos(holeA) * 1.4, sin(holeA) * 1.4, H - 1, H + 1.2, 0.95), 0.05);
    for (let i = 0; i < 6; i++) { const a = i * 2.1 + 0.7, y = 3.2 + i * ((H - 5) / 6), q = mix(R, R1, y / H); s.cut(egg(cos(a) * q, y, sin(a) * q, 0.6, 0.62, 0.6), 0.08, MAT.wood, C.wood); }
    s.weather(0.07, 1.6);
    const steps = Math.ceil((H + 0.1) / 0.29), a0 = holeA + 0.45 - steps * 0.235;
    for (let i = 0; i < steps; i++) { const y = 0.29 * (i + 1) * ((H + 0.3) / (steps * 0.29)), a = a0 + i * 0.235, w = mix(R - 0.5, R1 - 0.42, y / H); j.slab(cos(a) * (w - 0.62), y - 0.09, sin(a) * (w - 0.62), 0.66, 0.09, 0.3, MAT.wood, tint(C.wood, r.range(0.75, 1.1)), { yaw: -a }); }
    j.tube([[0, 0, 0, 0.26], [0.1, H * 0.5, 0, 0.22], [0, H, 0, 0.24]], MAT.wood, C.dark, 9);
    const lamp = v === 1; j.tube([[0, H + 0.4, 0, lamp ? 0.5 : 0.14], [0, H + (lamp ? 1.7 : 0.8), 0, lamp ? 0.55 : 0.18]], MAT.glow, lamp ? hex(0xfff0b8) : C.glow, 10);
    s.light(0, H + 1.4, 0, lamp ? "#fff0b0" : "#ffb45c", lamp ? 24 : 9).light(0, 2.2, 1, "#ffb45c", 7).spot("top of the tower", -1.4, H + 0.42, -1.2).spot("under the stair", cos(a0 + 1.4) * 2.2, 0.05, sin(a0 + 1.4) * 2.2).spot("tower roof", 0.9, H + 5.0, 0.2);
    let spin = null;
    if (v === 2) { const m = new Joiner(); m.tube([[0, 0, -0.9, 0.24], [0, 0, 0.35, 0.3]], MAT.wood, C.dark, 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, u = [cos(a), sin(a)], p = [-sin(a), cos(a)]; m.tube([[0, 0, 0, 0.14], [u[0] * 8, u[1] * 8, 0, 0.07]], MAT.wood, C.dark, 6); for (let k = 0; k < 9; k++) { const d = 2 + k * 0.72; m.tube([[u[0] * d, u[1] * d, 0, 0.035], [u[0] * d + p[0] * 1.5, u[1] * d + p[1] * 1.5, 0.14, 0.035]], MAT.wood, C.wood, 4); } m.slab(u[0] * 4.9 + p[0] * 0.78, u[1] * 4.9 + p[1] * 0.78, 0.09, 3.0, 0.7, 0.02, MAT.cloth, hex(0xe6d9bd), { roll: a }); } spin = { mesh: merge(m), x: 0, y: H - 1.6, z: R1 + 1.75 }; }
    return out(s, [-5, -1.2, -5, 5, H + 7.4, 5], 0.27, { join: j, spin, anchor: [{ x: 0, y: H + 2.4, z: R1 + 1.3 }] });
  },
  // A tree as big as a hill. Hollow at the root, with a shaft up to a knot-hole.
  elder(r) {
    const s = new Sculpt("eld" + r.int(1e6)), H = r.range(25, 30), puffs = [], c = r.pick([C.bark, hex(0x7b6350), hex(0x5f4a3d)]), lx = wob(r, 2.5), lz = wob(r, 2.5), anchor = [], j = new Joiner();
    s.add(limb([0, -1, 0], [lx * 0.4, H * 0.45, lz * 0.4], 5.2, 3.2), MAT.bark, c).add(limb([lx * 0.4, H * 0.4, lz * 0.4], [lx, H, lz], 3.3, 1.5), MAT.bark, c, 1.2);
    const roots = 8; for (let i = 0; i < roots; i++) { const a = (i / roots) * TAU + wob(r, 0.2), L = r.range(9, 13), y = r.range(2.8, 4.5); if (abs(((a + PI / 8) % TAU) - PI / 2) < 0.3) continue; s.add(limb([cos(a) * 3, y, sin(a) * 3], [cos(a) * L * 0.62, y * 0.32, sin(a) * L * 0.62], 1.5, 0.95), MAT.bark, c, 1.6).add(limb([cos(a) * L * 0.6, y * 0.32, sin(a) * L * 0.6], [cos(a + 0.25) * L, -0.7, sin(a + 0.25) * L], 0.95, 0.35), MAT.bark, c, 0.7); }
    const B = 8; for (let i = 0; i < B; i++) {
      const a = i * 2.399 + wob(r, 0.3), y = mix(H * 0.46, H * 0.94, i / (B - 1)), L = mix(16, 8, i / (B - 1)) * r.range(0.9, 1.1), k = y / H, ox = lx * k, oz = lz * k, m = [ox + cos(a) * L * 0.55, y + L * 0.13, oz + sin(a) * L * 0.55], e = [ox + cos(a + 0.2) * L, y + L * 0.32, oz + sin(a + 0.2) * L];
      s.add(limb([ox, y - 1, oz], m, 1.35, 0.85), MAT.bark, c, 1.3).add(limb(m, e, 0.85, 0.3), MAT.bark, c, 0.5);
      if (i % 2 === 0) { s.add(egg(m[0], m[1] + 0.75, m[2], 1.7, 0.75, 1.7), MAT.thatch, C.straw, 0.3).cut(egg(m[0], m[1] + 1.35, m[2], 1.25, 0.9, 1.25), 0.1, MAT.thatch, tint(C.straw, 0.8)); s.spot("nest", m[0], m[1] + 0.52, m[2]); }
      anchor.push({ x: m[0] + cos(a) * 1.6, y: m[1] + 2.5, z: m[2] + sin(a) * 1.6 });
      for (let q = 0; q < 5; q++) puffs.push({ x: e[0] + wob(r, 3.6), y: e[1] + r.range(0.4, 3.6), z: e[2] + wob(r, 3.6), r: r.range(2.6, 4.0) }); puffs.push({ x: m[0], y: m[1] + 4.6, z: m[2], r: 2.8 });
    }
    for (let q = 0; q < 9; q++) puffs.push({ x: lx + wob(r, 5), y: H + r.range(1, 5), z: lz + wob(r, 5), r: r.range(3, 4.4) });
    s.cut(egg(0, 2.4, 0, 3.7, 4.2, 3.7), 0.6, MAT.wood, tint(C.wood, 0.7)).cut(limb([0, 1.0, 1], [0, 1.1, 9], 1.05), 0.5, MAT.wood, C.dark).cut(limb([-1, 0.6, -1], [-6.5, 0.7, -5], 0.7), 0.3, MAT.wood, C.dark).cut(limb([lx * 0.1, 5, lz * 0.1], [lx * 0.42, H * 0.46, lz * 0.42], 1.35, 1.0), 0.6, MAT.wood, tint(C.wood, 0.7)).cut(limb([lx * 0.42, H * 0.46, lz * 0.42], [lx * 0.42 + 4.5, H * 0.46 + 0.5, lz * 0.42 - 2], 0.95), 0.3, MAT.wood, C.dark);
    // Shelf fungus: a stair for anyone who looks
    for (let i = 0; i < 15; i++) { const a = 1.0 + i * 0.52, y = 2.4 + i * 0.95, q = mix(5.0, 3.1, y / (H * 0.45)); s.add(egg(cos(a) * q, y, sin(a) * q, 1.05, 0.17, 1.05), MAT.cap, hex(0xd9a25c), 0.12); }
    for (let i = 0; i < 7; i++) { const a = i * 0.9, y = 1.2 + (i % 3) * 0.9; j.tube([[cos(a) * 3.3, y, sin(a) * 3.3, 0.05], [cos(a) * 2.9, y + 0.2, sin(a) * 2.9, 0.04]], MAT.wood, C.mush, 5).tube([[cos(a) * 2.9, y + 0.16, sin(a) * 2.9, 0.22], [cos(a) * 2.88, y + 0.32, sin(a) * 2.88, 0.04]], MAT.glow, hex(0x6fe0d0), 8); }
    s.weather(0.24, 1.5, 0.12, 0.6).light(0, 2.4, 0, "#6fe0d0", 10).spot("hollow of the great tree", -2.1, 0.05, 1.2).spot("knot-hole", lx * 0.42 + 2.2, H * 0.46 - 0.55, lz * 0.42 - 1.0);
    return out(s, [-17, -1.4, -17, 17, H + 3, 17], 0.52, { join: j, far: 2, dress: mossy(0.6, C.turf, 14), puffs, anchor, cards: 2.6 });
  },
  // A hill with rooms inside it and more than one way in
  cave(r, v = 0) {
    const s = new Sculpt("cav" + r.int(1e6)), j = new Joiner(), c = v === 1 ? C.red : r.pick([C.rock, tint(C.rock, 0.85), C.pale]), R = r.range(11, 13), H = r.range(8.5, 11);
    s.add(egg(0, 0, 0, R, H, R * 0.86), MAT.rock, c); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + wob(r, 0.4), d = R * r.range(0.6, 0.85); s.add(egg(cos(a) * d, r.range(0, 2), sin(a) * d, r.range(4, 6.5), r.range(4, 7.5), r.range(4, 6.5)), MAT.rock, c, 1.6); }
    const rooms = [[0, 1.6, 0, 4.4, 3.2, 3.8], [-6.2, 1.3, 2.4, 2.9, 2.2, 2.7], [5.6, 1.5, -2.8, 3.1, 2.6, 2.8], [1.5, 5.4, -2.2, 2.6, 1.6, 2.3]], cr = r.pick(["#7fe3ff", "#d79bff", "#9dffb0", "#ffc27a"]), crc = hex(parseInt(cr.slice(1), 16));
    for (const [x, y, z, a, b, d] of rooms) s.cut(egg(x, y, z, a, b, d), 0.8, MAT.rock, tint(c, 0.8));
    const way = (a, b, w) => s.cut(limb(a, b, w), 0.5, MAT.rock, tint(c, 0.8));
    way([0, 1.1, 0], [-6.2, 1.0, 2.4], 1.2); way([0, 1.1, 0], [5.6, 1.1, -2.8], 1.2); way([1, 1.1, 1], [2.5, 1.25, R + 6], 1.5); way([-6.2, 0.55, 2.4], [-R - 6, 0.5, -2], 0.66); way([5.6, 1.1, -2.8], [8, 1.1, -R - 6], 1.15); way([3.8, 2.2, -2.4], [1.8, 5, -2.2], 1.05); way([1.5, 5.3, -2.2], [-2, H + 5, -4.5], 0.95);
    s.weather(0.42, 2.6, 0.16, 0.8);
    for (let i = 0; i < 16; i++) { const q = rooms[i % 3], a = r.next() * TAU, x = q[0] + cos(a) * q[3] * 0.82, z = q[2] + sin(a) * q[5] * 0.82, h = r.range(0.4, 1.5); j.tube([[x, -0.2, z, 0.05 + h * 0.13], [x + wob(r, 0.2), h * 0.7, z + wob(r, 0.2), 0.05 + h * 0.1], [x + wob(r, 0.4), h, z + wob(r, 0.4), 0.01]], MAT.crystal, crc, 5); }
    s.light(0, 2.2, 0, cr, 12).light(5.6, 1.8, -2.8, cr, 9).light(-6.2, 1.8, 2.4, cr, 8).spot("side chamber", -7.4, 0.05, 3.2).spot("crystal room", 6.6, 0.05, -1.4).spot("gallery above the cave", 2.6, 4.15, -2.6).spot("crawl hole", -R + 0.6, 0.02, -0.4);
    return out(s, [-R - 5, -1.6, -R - 5, R + 5, H + 4, R + 5], 0.42, { join: j, dress: mossy(0.66, v === 1 ? tint(C.red, 1.1) : C.turf) });
  },
  arch(r, v = 0) {
    const s = new Sculpt("arc" + r.int(1e6)), c = v ? C.red : r.pick([C.rock, C.pale]), W = r.range(8, 11), H = r.range(9, 13), pts = []; for (let i = 0; i <= 7; i++) { const a = PI * (i / 7); pts.push([cos(a) * W, sin(a) * H - 0.8, sin(i * 1.7) * 1.1]); }
    for (let i = 0; i < 7; i++) s.add(limb(pts[i], pts[i + 1], mix(3.1, 1.7, sin((PI * i) / 7)), mix(3.1, 1.7, sin((PI * (i + 1)) / 7))), MAT.rock, c, 1.4);
    s.add(egg(W + 2, 0, 1.5, 4, 3.4, 4), MAT.rock, c, 1.2).cut(egg(-W, 2.4, 2.4, 1.3, 1.0, 1.9), 0.4).cut(egg(W + 2.4, 0.6, 4.4, 1.4, 1.0, 2.0), 0.4).weather(0.4, 2.3, 0.14, 0.7);
    s.spot("niche in the arch", -W, 1.55, 1.9).spot("under the arch", W + 2.4, 0.05, 3.7).spot("top of the arch", 0, H + 0.9, 0.4);
    return out(s, [-W - 5, -1.5, -6, W + 7, H + 3, 7], 0.42, { dress: mossy(0.75, v ? tint(C.red, 1.1) : C.turf) });
  },
  spires(r, v = 0) {
    const s = new Sculpt("spi" + r.int(1e6)), c = v ? C.red : r.pick([C.rock, C.pale]), anchor = [];
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + r.next(), d = i ? r.range(5.5, 8) : 0, x = cos(a) * d, z = sin(a) * d, h = i ? r.range(6, 11) : r.range(14, 19), w = i ? 1.7 : 2.6; s.add(limb([x, -1, z], [x + wob(r, 1), h, z + wob(r, 1)], w * 1.35, w * 0.72), MAT.rock, c, 1.2).add(egg(x, h + 0.3, z, w * 1.5, 1.2, w * 1.4), MAT.rock, tint(c, 1.1), 0.8); if (!i) { s.cut(egg(x, h * 0.55, z + 2, 1.35, 0.95, 1.9), 0.3).cut(egg(x, h + 1.75, z, 1.7, 0.9, 1.6), 0.3); s.spot("ledge in the spire", x, h * 0.55 - 0.85, z + 1.3).spot("crown of the spire", x, h + 0.95, z); anchor.push({ x, y: h + 3.2, z }); } }
    s.weather(0.3, 1.9, 0.16, 0.6); s.rough = ((f) => (x, y, z) => f(x, y, z) + 0.13 * sin(y * 2.4 + 0.6 * s.n.at3(x * 0.3, 0, z * 0.3)))(s.rough); s.amp += 0.13;
    return out(s, [-11.5, -1.5, -11.5, 11.5, 22, 11.5], 0.42, { dress: mossy(0.8, v ? tint(C.red, 1.12) : C.turf), anchor });
  },
  boulder(r, v = 0) {
    const s = new Sculpt("bou" + r.int(1e6)), c = v > 3 ? C.red : tint(C.rock, r.range(0.85, 1.15)); s.add(egg(0, 0.5, 0, 1.6, 1.25, 1.35), MAT.rock, c).add(egg(0.8, 0.3, 0.5, 1.1, 0.9, 1.2), MAT.rock, c, 0.5).add(egg(-0.7, 0.7, -0.3, 0.9, 1.1, 0.9), MAT.rock, c, 0.4).weather(0.2, 0.9, 0.07, 0.35);
    return out(s, [-2.6, -1.2, -2.6, 2.6, 2.8, 2.6], 0.2, { dress: mossy(0.82), far: 2 });
  },
  // Fallen boulders leaning together, with crawlways underneath
  pile(r, v = 0) {
    const s = new Sculpt("pil" + r.int(1e6)), c = v ? C.red : tint(C.rock, r.range(0.9, 1.15)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + wob(r, 0.2); s.add(egg(cos(a) * 3.3, r.range(0.9, 1.5), sin(a) * 3.3, r.range(1.9, 2.4), r.range(1.7, 2.5), r.range(1.9, 2.4)), MAT.rock, tint(c, r.range(0.9, 1.1)), 0.12); }
    s.add(egg(0.3, 3.5, 0.2, 3.5, 1.5, 3.1), MAT.rock, c, 0.12).cut(egg(0, 0.7, 0, 2.0, 1.25, 1.9), 0.3).cut(limb([0, 0.5, 0], [6, 0.5, 2], 0.62), 0.2).cut(limb([0, 0.5, 0], [-5, 0.5, -4], 0.62), 0.2).weather(0.22, 1.2, 0.08, 0.5).spot("under the boulders", -0.6, 0.02, 0.5).spot("top of the boulders", 0.3, 4.85, 0.2);
    return out(s, [-6.5, -1.2, -6.5, 6.5, 5.8, 6.5], 0.29, { dress: mossy(0.78, v ? tint(C.red, 1.1) : C.turf) });
  },
  // A great hall long fallen in
  ruin(r) {
    const s = new Sculpt("rui" + r.int(1e6)), c = r.pick([C.stone, C.pale, hex(0xb3a58a)]), L = 9, W = 5.5, H = 7.5;
    for (const x of [-W, W]) s.add(box(x, H / 2 - 1, 0, 0.75, H / 2 + 1, L, 0.3), MAT.stone, c, 0.2); s.add(box(0, H / 2, -L, W, H / 2 + 1.5, 0.8, 0.3), MAT.stone, c, 0.2).add(box(0, -0.3, 0, W + 1.4, 0.5, L + 1.4, 0.3), MAT.stone, tint(c, 0.9), 0.3).add(box(0, -0.1, L + 0.9, 3.4, 0.6, 1.6, 0.3), MAT.stone, c, 0.2);
    for (const x of [-W, W]) for (let i = 0; i < 4; i++) { const z = -6.4 + i * 4.3; s.cut(box(x, 2.0, z, 1.6, 2.1, 1.15, 1.1), 0.12).cut(egg(x, 5.7, z, 1.6, 0.8, 0.8), 0.1); s.add(limb([x * 1.16, -0.5, z + 2.15], [x * 1.05, H * 0.8, z + 2.15], 0.75, 0.4), MAT.stone, tint(c, 0.95), 0.4); }
    s.cut(egg(0, 6.3, -L, 1.9, 1.9, 2), 0.1).cut(box(0, 1.6, -L, 0.95, 1.7, 2, 0.9), 0.1);
    for (let i = 0; i < 4; i++) for (const x of [-2.7, 2.7]) { const h = r.next() < 0.45 ? r.range(1.2, 3.4) : 6.2; s.add(drum(x, -6 + i * 4, 0, h, 0.55, 0.46), MAT.stone, tint(c, 1.05), 0.1).add(drum(x, -6 + i * 4, 0, 0.5, 0.85, 0.75), MAT.stone, c, 0.12); if (h > 6) s.add(egg(x, h, -6 + i * 4, 0.95, 0.4, 0.95), MAT.stone, c, 0.3); }
    for (const x of [-2.7, 2.7]) s.add(box(x, 6.55, -4, 0.55, 0.35, 3.2, 0.2), MAT.stone, c, 0.2);
    // Collapse
    for (const [x, y, z, q] of [[-W, 8.6, 6, 4.2], [W, 9, 2.5, 3.6], [W, 8, 9, 5], [2.7, 8, 2, 2.4]]) s.cut(ball(x + wob(r, 1), y, z + wob(r, 1), q), 0.5);
    for (let i = 0; i < 9; i++) s.add(egg(wob(r, W), 0.3, r.range(0, L), r.range(0.4, 1.1), r.range(0.4, 0.8), r.range(0.4, 1.1)), MAT.stone, tint(c, r.range(0.8, 1.1)), 0.1);
    // A crypt under the far end
    s.add(box(0, 0.9, -6.6, 2.0, 1.1, 1.7, 0.3), MAT.stone, tint(c, 0.92), 0.1).cut(box(0, 0.95, -5.6, 1.3, 0.72, 2.1, 0.5), 0.1);
    s.weather(0.13, 1.7, 0.07, 0.5).spot("crypt", 0, 0.28, -6.8).spot("top of the ruined wall", -W, H + 0.02, -3).spot("beam between the pillars", -2.7, 6.92, -4).spot("behind the fallen stones", W - 1.3, 0.25, -7.6);
    return out(s, [-8.5, -1.2, -11, 8.5, 9.8, 12.5], 0.3, { dress: mossy(0.8) });
  },
  // Standing stones around a sunken bowl
  stones(r) {
    const s = new Sculpt("sto" + r.int(1e6)), c = C.rock, j = new Joiner(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, h = r.range(3.2, 5.2), x = cos(a) * 8.5, z = sin(a) * 8.5; if (i === 4) s.add(limb([x, 0.4, z], [x + 4, 0.5, z + 2.4], 0.95, 0.7), MAT.stone, c, 0.1); else s.add(box(x, h / 2 - 0.5, z, 0.95, h / 2 + 0.6, 0.55, 0.4, -a + PI / 2 + wob(r, 0.2)), MAT.rock, tint(c, r.range(0.85, 1.15)), 0.1); }
    for (const i of [0, 6]) { const a = ((i + 0.5) / 9) * TAU; s.add(box(cos(a) * 8.4, 4.5, sin(a) * 8.4, 3.6, 0.5, 0.75, 0.35, -a + PI / 2), MAT.rock, c, 0.2); }
    s.add(box(0, 0.75, 0, 2.2, 0.3, 1.4, 0.2), MAT.rock, tint(c, 1.1), 0.1).add(box(-1.6, 0.2, 0, 0.35, 0.6, 1.0, 0.2), MAT.rock, c, 0.1).add(box(1.6, 0.2, 0, 0.35, 0.6, 1.0, 0.2), MAT.rock, c, 0.1).weather(0.14, 1.1, 0.06, 0.4).spot("under the altar", 0, 0.02, 0).spot("behind a standing stone", 9.4, 0.02, 0.2);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; j.tube([[cos(a) * 1.1, 1.05, sin(a) * 0.6, 0.07], [cos(a) * 1.1, 1.3, sin(a) * 0.6, 0.05]], MAT.glow, C.glow, 6); } s.light(0, 1.8, 0, "#ffc46a", 8);
    return out(s, [-14, -1, -11, 12, 6, 11.5], 0.28, { join: j, dress: mossy(0.8) });
  },
  // A ship that did not make it
  wreck(r) {
    const s = new Sculpt("wre" + r.int(1e6)), j = new Joiner(), t = 0.24; const q = (f) => (x, y, z) => f(x * cos(t) + y * sin(t), y * cos(t) - x * sin(t), z), c = hex(0x75583f);
    s.add(q(egg(0, 2.6, 0, 3.6, 4.2, 11)), MAT.wood, c).cut(q(egg(0, 3.2, 0, 3.15, 4.1, 10.3)), 0.1, MAT.wood, tint(c, 0.8)).cut(q((x, y, z) => 4.1 + 0.02 * z * z * 0.7 - y), 0.15); s.v[2].cut = true; s.v[2].f = q((x, y, z) => 3.9 + 0.014 * z * z - y);
    s.add(q((x, y, z) => max(abs(y - 2.9 - 0.008 * z * z) - 0.13, sqrt((x / 3.2) ** 2 + (z / 10.3) ** 2) * 3 - 3, -(z + 1.5))), MAT.wood, tint(C.wood, 0.9), 0.05).add(q(box(0, 4.3, -8, 2.4, 1.4, 1.9, 0.5)), MAT.wood, c, 0.3).cut(q(box(0, 4.3, -7.8, 2.0, 1.1, 1.6, 0.4)), 0.05).cut(q(box(0, 4.1, -6, 0.6, 0.95, 1, 0.4)), 0.1).cut(ball(4, 1.2, 3, 1.7), 0.2).cut(egg(-3, 1.2, -4, 1.4, 1, 1.5), 0.2).weather(0.06, 0.9);
    for (let i = 0; i < 7; i++) { const z = -5 + i * 2, w = 3.3 * sqrt(1 - (z / 11) ** 2), p = []; for (let k = 0; k <= 8; k++) { const a = PI + (k / 8) * PI, x = cos(a) * w * 1.02, y = 3 + sin(a) * 4 + (k === 0 || k === 8 ? 1.4 : 0); p.push([x * cos(t) - y * sin(t), x * sin(t) + y * cos(t), z, 0.13]); } j.tube(p, MAT.wood, C.dark, 6); }
    j.tube([[-0.8, 1, 1, 0.3], [-3.4, 9, 1.4, 0.2], [-4.6, 13, 1.6, 0.11]], MAT.wood, C.dark, 8).tube([[-6.2, 8.4, -1.6, 0.09], [-2.4, 10, 4.6, 0.09]], MAT.wood, C.dark, 6).slab(-4.0, 7.2, 1.9, 2.4, 1.6, 0.03, MAT.cloth, hex(0xcdbf9f), { yaw: 1.1, pitch: 0.2 });
    s.light(-0.6, 1.4, 4, "#8fe0ff", 7).spot("ship's hold", -0.9, 0.35, -2.5).spot("captain's cabin", -1.2, 3.55, -8.2).spot("bow", -0.8, 1.2, 7.4);
    return out(s, [-7, -1.6, -12, 7, 7.5, 12], 0.27, { join: j, keep: merge(j) });
  },
  // Land that floats
  isle(r) {
    const s = new Sculpt("isl" + r.int(1e6)), j = new Joiner(), R = r.range(8, 10), puffs = [], c = tint(C.rock, 0.95);
    s.add((x, y, z) => { const q = sqrt(x * x + z * z), a = Math.atan2(z, x), w = R * (1 + 0.14 * sin(a * 3 + 1) + 0.08 * sin(a * 5)); return max(q - w * (1 - clamp(-y / 12, 0, 1) ** 0.72), y - 0.5 - 0.5 * cos(q * 0.4)) * 0.62; }, MAT.rock, c).add(egg(R * 0.4, 0.6, -R * 0.35, 2.6, 2.6, 2.3), MAT.rock, c, 0.8).cut(egg(R * 0.4 - 1.2, 1.2, -R * 0.35 + 1.4, 1.4, 1.0, 1.8), 0.3).cut(egg(-R * 0.45, -2.6, R * 0.6, 2.3, 1.3, 2.6), 0.4);
    s.add(limb([-3, 0, -2], [-3.6, 5.4, -2.4], 0.6, 0.35), MAT.bark, C.bark, 0.5).add(limb([-3.4, 4, -2.3], [-1, 6.4, -1.4], 0.34, 0.16), MAT.bark, C.bark, 0.2).weather(0.3, 1.8, 0.1, 0.6); for (let i = 0; i < 9; i++) puffs.push({ x: -3 + wob(r, 2.6), y: 6.4 + wob(r, 1.3), z: -2 + wob(r, 2.6), r: r.range(1.4, 2.1) });
    for (let i = 0; i < 9; i++) { const a = i * 0.7, d = R * 0.72; j.tube([[cos(a) * d, -1.5, sin(a) * d, 0.09], [cos(a) * d * 1.05, -r.range(4, 8), sin(a) * d * 1.05, 0.03]], MAT.leaf, tint(C.turf, 0.8), 5); }
    s.spot("hollow on the floating isle", R * 0.4 - 0.9, 0.4, -R * 0.35 + 0.8).spot("nook under the isle", -R * 0.45, -3.75, R * 0.5);
    return out(s, [-R * 1.35, -13, -R * 1.35, R * 1.35, 7.5, R * 1.35], 0.4, { join: j, dress: mossy(0.66), puffs, anchor: [{ x: 0, y: 2.6, z: R * 0.6 }] });
  },
  mushroom(r, v = 0) {
    const s = new Sculpt("mus" + r.int(1e6)), h = [2.2, 5, 9][v % 3] * r.range(0.9, 1.15), w = [1.7, 3.4, 5.4][v % 3] * r.range(0.9, 1.1), c = r.pick([hex(0xc8452f), hex(0x3f6fc4), hex(0x9a4fb8), hex(0xe09236), hex(0x3aa08c)]), bx = wob(r, h * 0.12);
    s.add(limb([0, -0.5, 0], [bx, h, 0], w * 0.27, w * 0.17), MAT.cap, C.mush).add(egg(bx, h, 0, w, w * 0.52, w), MAT.cap, c, 0.1).cut(egg(bx, h - w * 0.32, 0, w * 0.96, w * 0.5, w * 0.96), 0.12, MAT.cap, tint(C.mush, 0.9)).add(limb([bx * 0.5, h * 0.5, 0], [bx, h + 0.1, 0], w * 0.2, w * 0.17), MAT.cap, C.mush, 0.2).weather(0.04, 0.9);
    return out(s, [-w * 1.25, -0.8, -w * 1.25, w * 1.25, h + w * 0.7, w * 1.25], [0.17, 0.27, 0.4][v % 3], { far: 2, bounce: (y, ny) => ny > 0.55 && y > h + w * 0.1 });
  },
  log(r) {
    const s = new Sculpt("log" + r.int(1e6)), L = r.range(4.5, 6.5), R = r.range(1.15, 1.35); s.add(limb([-L, R * 0.62, 0], [L, R * 0.75, 0.5], R, R * 0.92), MAT.bark, C.bark).cut(limb([-L - 3, R * 0.62, 0], [L + 3, R * 0.75, 0.5], R * 0.72, R * 0.66), 0.1, MAT.wood, tint(C.wood, 0.7)).cut(box(-L - 1, 1, 0, 1.1, 3, 3), 0.1).cut(box(L + 1, 1, 0, 1.1, 3, 3), 0.1).cut(egg(L * 0.3, R * 1.6, 0.2, 0.7, 0.8, 0.6), 0.1).add(limb([L * 0.5, R * 1.3, 0], [L * 0.75, R * 2.4, -1], 0.35, 0.16), MAT.bark, C.bark, 0.3).weather(0.12, 0.8, 0.05, 0.3).spot("hollow log", -1.2, 0.05, 0.15);
    return out(s, [-L - 0.8, -0.9, -2.2, L + 0.8, 3.6, 2.2], 0.17, { dress: mossy(0.7), far: 2 });
  },
  // ---- Trees. Limbs broad enough to sit in, crowns thick enough to vanish into.
  oak(r) { const H = r.range(5, 6.4), s = new Sculpt("oak" + r.int(1e6)), puffs = [], c = C.bark; s.add(limb([0, -0.8, 0], [0.2, H, 0.1], 0.85, 0.55), MAT.bark, c); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + wob(r, 0.3); s.add(limb([0, 0.6, 0], [cos(a) * 1.9, -0.5, sin(a) * 1.9], 0.5, 0.25), MAT.bark, c, 0.6); const L = r.range(3, 4.2), e = [cos(a) * L, H + r.range(1, 2.4), sin(a) * L]; s.add(limb([0.2, H - 0.3, 0.1], e, 0.42, 0.16), MAT.bark, c, 0.5); for (let k = 0; k < 3; k++) puffs.push({ x: e[0] + wob(r, 1.3), y: e[1] + r.range(0, 1.6), z: e[2] + wob(r, 1.3), r: r.range(1.5, 2.1) }); } for (let k = 0; k < 5; k++) puffs.push({ x: wob(r, 1.8), y: H + r.range(2.2, 4), z: wob(r, 1.8), r: r.range(1.7, 2.3) }); s.cut(egg(0.2, H + 0.75, 0.1, 0.75, 0.62, 0.75), 0.2).weather(0.09, 0.6).spot("fork of an oak", 0.2, H + 0.16, 0.1); return out(s, [-4.6, -1.2, -4.6, 4.6, H + 3, 4.6], 0.24, { puffs, tree: true, far: 2.2 }); },
  pine(r) { const H = r.range(13, 19), s = new Sculpt("pin" + r.int(1e6)), puffs = [], w = r.range(0.42, 0.55); s.add(limb([0, -0.8, 0], [wob(r, 0.4), H, wob(r, 0.4)], w, 0.1), MAT.bark, hex(0x6b4a38)); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; s.add(limb([0, 0.5, 0], [cos(a) * 1.2, -0.5, sin(a) * 1.2], 0.34, 0.16), MAT.bark, hex(0x6b4a38), 0.4); } s.weather(0.05, 0.5); return out(s, [-1.6, -1.1, -1.6, 1.6, H + 0.4, 1.6], 0.24, { puffs, pine: { h: H, w: H * 0.21 + 0.6 }, tree: true, far: 2.2 }); },
  birch(r) { const H = r.range(8.5, 11), s = new Sculpt("bir" + r.int(1e6)), puffs = [], bx = wob(r, 0.8), bz = wob(r, 0.8); s.add(limb([0, -0.8, 0], [bx * 0.5, H * 0.6, bz * 0.5], 0.36, 0.25), MAT.bark, C.birch).add(limb([bx * 0.5, H * 0.58, bz * 0.5], [bx, H, bz], 0.25, 0.08), MAT.bark, C.birch, 0.1); for (let i = 0; i < 6; i++) { const a = i * 2.4, y = H * mix(0.45, 0.88, i / 5), L = r.range(1.4, 2.2), e = [bx * (y / H) + cos(a) * L, y + 1.1, bz * (y / H) + sin(a) * L]; s.add(limb([bx * (y / H), y, bz * (y / H)], e, 0.12, 0.05), MAT.bark, C.birch, 0.1); puffs.push({ x: e[0], y: e[1] + 0.3, z: e[2], r: r.range(1.0, 1.5) }, { x: e[0] * 0.6, y: e[1] + 0.9, z: e[2] * 0.6, r: r.range(0.9, 1.3) }); } puffs.push({ x: bx, y: H + 0.4, z: bz, r: 1.2 }); return out(s, [-2.9, -1.1, -2.9, 2.9, H + 1.2, 2.9], 0.2, { puffs, tree: true, far: 2.2 }); },
  willow(r) { const H = r.range(5, 6.2), s = new Sculpt("wil" + r.int(1e6)), puffs = []; s.add(limb([0, -0.8, 0], [0.5, H, 0.2], 0.95, 0.5), MAT.bark, tint(C.bark, 0.9)); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, L = r.range(2.8, 3.8); s.add(limb([0.4, H - 0.4, 0.2], [cos(a) * L, H + 1.6, sin(a) * L], 0.34, 0.12), MAT.bark, C.bark, 0.4); puffs.push({ x: cos(a) * L * 0.8, y: H + 2, z: sin(a) * L * 0.8, r: 1.7 }); for (let k = 0; k < 4; k++) puffs.push({ x: cos(a + k * 0.24) * (L + 0.7), y: H + 0.9 - k * 1.15, z: sin(a + k * 0.24) * (L + 0.7), r: 0.95, droop: true }); } s.cut(egg(0.4, H + 0.6, 0.2, 0.75, 0.6, 0.75), 0.2).weather(0.12, 0.7).spot("behind the willow's curtain", 1.6, 0.02, 0.5); return out(s, [-4.4, -1.1, -4.4, 4.4, H + 2.4, 4.4], 0.25, { puffs, tree: true, far: 2.2 }); },
  palm(r) { const H = r.range(6, 9), s = new Sculpt("pal" + r.int(1e6)), b = r.range(1, 2.6); s.add(limb([0, -0.8, 0], [b * 0.35, H * 0.55, 0], 0.34, 0.24), MAT.bark, hex(0x9a7c58)).add(limb([b * 0.35, H * 0.53, 0], [b, H, 0], 0.25, 0.2), MAT.bark, hex(0x9a7c58), 0.2); return out(s, [-1, -1.1, -1, 3.4, H + 0.5, 1], 0.17, { puffs: [], palm: { x: b, y: H }, tree: true, far: 2.2 }); },
  snag(r) { const H = r.range(5, 8), s = new Sculpt("sna" + r.int(1e6)); s.add(limb([0, -0.8, 0], [wob(r, 0.8), H, wob(r, 0.8)], 0.7, 0.22), MAT.bark, tint(C.bark, 0.75)); for (let i = 0; i < 5; i++) { const a = i * 2.4, y = H * mix(0.35, 0.9, i / 4); s.add(limb([0, y, 0], [cos(a) * 2.1, y + 1.3, sin(a) * 2.1], 0.2, 0.06), MAT.bark, tint(C.bark, 0.75), 0.2); } s.cut(egg(0.6, 1.0, 0.4, 0.6, 0.9, 0.6), 0.2).weather(0.1, 0.5); return out(s, [-2.8, -1.1, -2.8, 2.8, H + 1.6, 2.8], 0.19, { puffs: [], tree: true, far: 2.2 }); },
  // A house in the branches
  treehouse(r) {
    const s = new Sculpt("trh" + r.int(1e6)), j = new Joiner(), D = r.range(8, 10.5), puffs = [], c = C.bark, anchor = [], roofC = r.pick([C.thatch, hex(0x4f6a68), hex(0x8a4f3a)]);
    s.add(limb([0, -1, 0], [0.3, D + 7, 0], 1.9, 0.9), MAT.bark, c); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.add(limb([0, 1.5, 0], [cos(a) * 4, -0.6, sin(a) * 4], 0.9, 0.35), MAT.bark, c, 0.9).add(limb([0, D - 3, 0], [cos(a) * 3.6, D - 0.3, sin(a) * 3.6], 0.35, 0.2), MAT.bark, c, 0.4); const e = [cos(a + 0.4) * 5, D + 7.5, sin(a + 0.4) * 5]; s.add(limb([0.2, D + 4.5, 0], e, 0.5, 0.2), MAT.bark, c, 0.5); for (let k = 0; k < 4; k++) puffs.push({ x: e[0] + wob(r, 1.7), y: e[1] + r.range(-0.4, 2.4), z: e[2] + wob(r, 1.7), r: r.range(1.8, 2.6) }); } for (let k = 0; k < 6; k++) puffs.push({ x: wob(r, 2.5), y: D + r.range(9, 11.5), z: wob(r, 2.5), r: r.range(2, 2.8) });
    const hx = -2.5, hz = -1.2; s.add(egg(hx, D + 1.3, hz, 2.3, 2.0, 2.2), MAT.wood, C.wood, 0.1).add((x, y, z) => { const q = sqrt((x - hx) ** 2 + (z - hz) ** 2), t = clamp((y - D - 1.9) / 2.9, 0, 1); return max(q - 2.9 * (1 - t) ** 1.2 - 0.05, D + 1.9 - 0.12 * q - y) * 0.7; }, MAT.thatch, roofC, 0.1).cut(egg(hx, D + 1.35, hz, 1.95, 1.75, 1.85), 0.1, MAT.wood, tint(C.wood, 0.8)).cut(limb([hx, D + 0.95, hz], [hx + 0.6, D + 0.95, hz + 4], 0.62), 0.1).cut(egg(hx - 2.2, D + 1.4, hz, 0.7, 0.45, 0.45), 0.05).weather(0.08, 0.9);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU; j.slab(cos(a) * 2.95, D, sin(a) * 2.95, 1.75, 0.07, 0.42, MAT.wood, tint(C.wood, r.range(0.75, 1.1)), { yaw: -a }); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (i % 3 === 0 && i !== 6) continue; j.tube([[cos(a) * 4.5, D, sin(a) * 4.5, 0.07], [cos(a) * 4.6, D + 0.95, sin(a) * 4.6, 0.06]], MAT.wood, C.dark, 6); }
    j.tube([[hx + 1.4, D + 2.0, hz + 2.2, 0.1], [hx + 1.4, D + 1.75, hz + 2.2, 0.13]], MAT.glow, C.glow, 7); s.light(hx + 1.4, D + 2, hz + 2.4, "#ffb45c", 8).spot("treehouse", hx - 0.5, D + 0.12, hz - 0.5).spot("treehouse roof", hx, D + 4.2, hz + 0.45);
    for (const a of [0, -PI / 2]) anchor.push({ x: cos(a) * 4.7, y: D + 2.35, z: sin(a) * 4.7 });
    return out(s, [-6.2, -1.4, -6.2, 6.2, D + 9, 6.2], 0.29, { join: j, puffs, anchor, ladder: { x: 0, z: 5.0, y0: 0.4, y1: D + 1.9 }, far: 2.2, dress: mossy(0.65, C.turf, 5) });
  },
  // A stone bridge, humped in the middle. Spans about 20 m along x.
  bridge(r) {
    const s = new Sculpt("bri" + r.int(1e6)), c = C.stone, y = (x) => 1.7 * cos(clamp(x / 10.5, -1, 1) * PI * 0.5) ** 1.1 + 0.2; s.add((a, b, d) => max(abs(d) - 1.75, b - y(a), -(b + 2.4), abs(a) - 11.5) * 0.85, MAT.stone, c).cut((a, b, d) => sqrt(a * a * 0.5 + (b + 2.6) ** 2 * 1.9) - 5.1, 0.1); for (const z of [-1.75, 1.75]) s.add((a, b, d) => max(abs(d - z) - 0.2, b - y(a) - 0.7 - 0.08 * sin(a * 2.2), y(a) - 0.6 - b, abs(a) - 10.6) * 0.85, MAT.stone, tint(c, 1.08), 0.1); s.weather(0.07, 1.1).spot("under the bridge", 7.6, -0.9, 0); return out(s, [-12.4, -3.2, -2.8, 12.4, 3.6, 2.8], 0.25, { dress: mossy(0.9) });
  },
  // ---- Village things
  hay(r) { const s = new Sculpt("hay" + r.int(1e6)); s.add(egg(0, 0.4, 0, 1.8, 2.3, 1.7), MAT.thatch, C.straw).add(egg(1.0, 0.2, 0.5, 1.4, 0.9, 1.3), MAT.thatch, C.straw, 0.5).cut(egg(-0.1, 0.4, 1.5, 0.75, 0.72, 1.5), 0.2).weather(0.12, 0.5).spot("haystack", -0.1, 0.02, 0.5); return out(s, [-2.7, -0.6, -2.6, 3, 3.2, 2.8], 0.18, { far: 2 }); },
  cart(r) { const j = new Joiner(); for (let i = 0; i < 5; i++) j.slab(-0.72 + i * 0.36, 0.95, 0, 0.17, 0.05, 1.5, MAT.wood, tint(C.wood, r.range(0.8, 1.1))); for (const x of [-0.92, 0.92]) { j.slab(x, 1.25, 0, 0.05, 0.28, 1.5, MAT.wood, C.wood, { roll: x * -0.15 }); const p = []; for (let i = 0; i <= 14; i++) p.push([x * 1.22, 0.62 + sin((i / 14) * TAU) * 0.6, cos((i / 14) * TAU) * 0.6, 0.07]); j.tube(p, MAT.wood, C.dark, 6, false); for (let i = 0; i < 4; i++) j.tube([[x * 1.22, 0.62 - sin(i * 0.785) * 0.6, -cos(i * 0.785) * 0.6, 0.035], [x * 1.22, 0.62 + sin(i * 0.785) * 0.6, cos(i * 0.785) * 0.6, 0.035]], MAT.wood, C.dark, 5); j.tube([[x * 0.6, 0.9, 1.4, 0.06], [x * 0.6, 0.25, 3.3, 0.05]], MAT.wood, C.dark, 6); } j.tube([[-1.15, 0.62, 0, 0.07], [1.15, 0.62, 0, 0.07]], MAT.wood, C.dark, 6); const m = merge(j); return { mesh: m, far: m, spots: [{ kind: "under the cart", x: 0, y: 0.02, z: -0.7, yaw: 0 }], lights: [] }; },
  well(r) { const s = new Sculpt("wel" + r.int(1e6)), j = new Joiner(); s.add(drum(0, 0, -0.5, 0.95, 1.25, 1.15, 0.2), MAT.stone, C.stone).cut(drum(0, 0, 0.05, 2, 0.85, 0.85), 0.05).weather(0.06, 0.6); for (const x of [-1.05, 1.05]) j.tube([[x, 0.6, 0, 0.09], [x * 1.02, 2.7, 0, 0.08]], MAT.wood, C.dark, 6); j.slab(0, 2.95, 0.55, 1.5, 0.06, 0.75, MAT.thatch, hex(0x8a4f3a), { pitch: 0.6 }).slab(0, 2.95, -0.55, 1.5, 0.06, 0.75, MAT.thatch, hex(0x8a4f3a), { pitch: -0.6 }).tube([[-1.1, 2.3, 0, 0.07], [1.1, 2.3, 0, 0.07]], MAT.wood, C.wood, 7); s.spot("inside the well", 0, 0.08, 0); return out(s, [-1.7, -0.7, -1.7, 1.7, 1.5, 1.7], 0.15, { join: j, far: 2, keep: merge(j) }); },
  stall(r) { const j = new Joiner(), c = r.pick([hex(0xc8503c), hex(0x3f7f8c), hex(0xd9a23a)]); for (const x of [-1.5, 1.5]) for (const z of [-0.9, 0.9]) j.tube([[x, 0, z, 0.07], [x, z > 0 ? 2.1 : 2.6, z, 0.06]], MAT.wood, C.dark, 6); for (let i = 0; i < 6; i++) j.slab(-1.45 + i * 0.58, 2.42, 0.05, 0.29, 0.04, 1.25, MAT.cloth, i % 2 ? c : hex(0xeee3cc), { pitch: 0.25 }); j.slab(0, 0.95, 0.5, 1.55, 0.05, 0.5, MAT.wood, C.wood).slab(0, 0.5, 0.95, 1.55, 0.42, 0.04, MAT.wood, tint(C.wood, 0.85)); for (let i = 0; i < 9; i++) j.tube([[-1.2 + i * 0.3, 1.02, 0.45 + (i % 2) * 0.2, 0.09], [-1.2 + i * 0.3, 1.14, 0.45 + (i % 2) * 0.2, 0.07]], MAT.leaf, r.pick([hex(0xd6452f), hex(0xe6a52c), hex(0x6fa03c)]), 6); const m = merge(j); return { mesh: m, far: m, spots: [{ kind: "behind the market stall", x: 0.4, y: 0.02, z: 0.45, yaw: 0 }], lights: [] }; },
  tent(r) { const s = new Sculpt("ten" + r.int(1e6)), j = new Joiner(), c = r.pick([hex(0xb8584a), hex(0xc9a04a), hex(0x5c7f8f)]), f = (k) => (x, y, z) => max(abs(x) * 0.82 + y * 0.57 + 0.09 * Math.sin(min(2.4, max(0, y)) * 1.3) - 1.46 * k + 0.02 * z * z, abs(z) - 2.1 * (k < 1 ? 1.4 : 1)) * 0.95; s.add(f(1), MAT.cloth, c).cut(f(0.8), 0.02, MAT.cloth, tint(c, 0.8)).weather(0.02, 0.8); j.tube([[0, 0, 2.05, 0.05], [0, 2.7, 2.05, 0.05]], MAT.wood, C.dark, 6).tube([[0.7, 0.2, 3.6, 0.12], [-0.6, 0.25, 3.9, 0.12]], MAT.bark, C.dark, 6).tube([[0.5, 0.2, 4, 0.12], [-0.3, 0.3, 3.5, 0.12]], MAT.bark, C.dark, 6).tube([[0, 0.25, 3.75, 0.22], [0, 0.95, 3.75, 0.02]], MAT.glow, hex(0xff8a3a), 7); s.light(0, 1, 3.8, "#ff8a3a", 9).spot("tent", 0, 0.03, -0.9); return out(s, [-2.4, -0.4, -2.5, 2.4, 2.9, 2.5], 0.12, { join: j, far: 2, keep: merge(j) }); },
  boat(r) { const s = new Sculpt("boa" + r.int(1e6)), c = r.pick([C.wood, hex(0x4f7480), hex(0x9a4a3a)]); s.add(egg(0, 0.75, 0, 0.95, 0.85, 2.5), MAT.wood, c).cut(egg(0, 0.95, 0, 0.8, 0.82, 2.25), 0.04, MAT.wood, tint(c, 0.8)).cut(box(0, 1.9, 0, 3, 1, 4), 0.05).add(box(0, 0.72, 0.6, 0.8, 0.05, 0.16, 0.04), MAT.wood, C.wood, 0.03).spot("rowing boat", 0, 0.2, -0.6); return out(s, [-1.4, -0.4, -2.9, 1.4, 1.5, 2.9], 0.12, { far: 2 }); },
  fence(r) { const j = new Joiner(); for (let i = 0; i < 4; i++) j.tube([[i * 1.3 - 1.95, -0.4, 0, 0.09], [i * 1.3 - 1.95 + wob(r, 0.06), 0.95, wob(r, 0.05), 0.07]], MAT.wood, C.wood, 6); for (const y of [0.4, 0.75]) j.tube([[-2.1, y, 0.05, 0.05], [0, y + wob(r, 0.08), 0.08, 0.05], [2.1, y + wob(r, 0.06), 0.05, 0.05]], MAT.wood, tint(C.wood, 0.9), 6); const m = merge(j); return { mesh: m, far: m, spots: [], lights: [] }; },
  post(r) { const j = new Joiner(); j.tube([[0, -0.5, 0, 0.11], [0.05, 2.3, 0, 0.08]], MAT.wood, C.dark, 7).tube([[0, 2.2, 0, 0.05], [0.55, 2.35, 0, 0.04]], MAT.wood, C.dark, 5).tube([[0.5, 2.2, 0, 0.13], [0.5, 1.9, 0, 0.15]], MAT.glow, C.glow, 8); const m = merge(j); return { mesh: m, far: m, spots: [], lights: [{ x: 0.5, y: 2, z: 0, c: "#ffb45c", r: 9 }] }; },
  // Where a rope is tied off: a leaning post with a little deck
  mast(r) { const j = new Joiner(); j.tube([[0, -0.8, 0, 0.2], [0, 2.75, 0, 0.14]], MAT.wood, C.dark, 8).tube([[0, 0, -1.2, 0.09], [0, 2.3, 0, 0.08]], MAT.wood, C.dark, 6); for (let i = 0; i < 5; i++) j.slab(-0.72 + i * 0.36, 0.12, 0.5, 0.17, 0.06, 1.1, MAT.wood, tint(C.wood, r.range(0.8, 1.1))); const m = merge(j); return { mesh: m, far: m, spots: [], lights: [], anchor: [{ x: 0, y: 2.6, z: 0 }] }; },
  bush(r) { const j = new Joiner(), puffs = []; j.tube([[0, -0.2, 0, 0.06], [0.1, 0.6, 0, 0.03]], MAT.bark, C.bark, 5); for (let i = 0; i < 5; i++) { const a = i * 1.257; puffs.push({ x: cos(a) * 0.55, y: 0.6 + (i % 2) * 0.25, z: sin(a) * 0.55, r: 0.75 }); } puffs.push({ x: 0, y: 1.05, z: 0, r: 0.7 }); return { mesh: merge(j), far: null, spots: [], lights: [], puffs, soft: true, dense: 2.4 }; },
  // ---- Things you can pick up and hide under
  crate() { const j = new Joiner(), c = C.wood; for (const [x, z, y] of [[0, 0.5, 0], [0, -0.5, 0], [0.5, 0, PI / 2], [-0.5, 0, PI / 2]]) for (let i = 0; i < 3; i++) j.slab(x, 0.18 + i * 0.33, z, 0.52, 0.155, 0.04, MAT.wood, tint(c, 0.85 + 0.12 * ((i * 7 + x * 5) % 2)), { yaw: y }); j.slab(0, 1.02, 0, 0.56, 0.045, 0.56, MAT.wood, tint(c, 0.9)); for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) j.slab(x, 0.5, z, 0.08, 0.5, 0.08, MAT.wood, C.dark); const m = merge(j); return { mesh: m, far: m, spots: [], lights: [], carry: true }; },
  barrel() { const s = new Sculpt("bar"), j = new Joiner(); s.add((x, y, z) => max(sqrt(x * x + z * z) - 0.52 + 0.32 * (y - 0.56) ** 2, abs(y - 0.56) - 0.56) * 0.9, MAT.wood, C.wood); for (const y of [0.2, 0.92]) { const p = []; for (let i = 0; i <= 14; i++) p.push([cos((i / 14) * TAU) * 0.5, y, sin((i / 14) * TAU) * 0.5, 0.035]); j.tube(p, MAT.wood, C.iron, 5, false); } return { ...out(s, [-0.65, -0.1, -0.65, 0.65, 1.25, 0.65], 0.09, { join: j, far: 2 }), carry: true }; },
  basket() { const s = new Sculpt("bas"); s.add(egg(0, 0.45, 0, 0.62, 0.62, 0.62), MAT.thatch, C.straw).add(ring(0, 0.62, 0, 0.55, 0.07), MAT.thatch, tint(C.straw, 0.75), 0.05).cut((x, y) => y - 0.0, 0.05).weather(0.03, 0.2); return { ...out(s, [-0.8, -0.1, -0.8, 0.8, 1.25, 0.8], 0.09, { far: 2 }), carry: true }; },
};
export function make(kind, seed, v = 0) { return { kind, v, ...MAKE[kind](stream(seed, kind, v), v) }; }
