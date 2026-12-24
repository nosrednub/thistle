// Deep caves: a mountain with great halls inside it, winding ways between them and daylight falling in.
//
// How rock can hang over your head when the ground is only a height map. The height map is the LOWEST
// floor in every column, never the mountain above it: collision pushes a body up out of anything below
// that map, and rays, water, camera, campfires, grass and the map all take it for the floor. So under
// the mountain the map drops to the floors of the caves, and everything with air beneath it is made
// separately: roofs, walls, ledges and upper galleries are one solid volume cut into cubes (carve.js),
// and the turf and snow over the caves are a second sheet of ground that ends where the rock breaks out.
// Everything that already works on a floor goes on working, levels can still lie over each other, and
// only the cubes near you are drawn. A world made of voxels throughout would have needed new water,
// grass, paths, prints and hiding rules, and a flat roof map could not overhang.
import { Collider, Shape } from "./collide.js";
import { at, erode, N, S, HALF } from "./land.js";
import { Rock, Glow, reach, gallery, dome, tube, WIDE } from "./carve.js";
import { limb, egg, MAT } from "./sculpt.js";
import { stream, Noise, clamp, mix, smooth } from "./num.js";
import { settleIn } from "./deeplife.js";
import { each } from "./pieces.js";
const { sqrt, abs, max, min, floor, ceil, hypot } = Math, cos = (a) => Math.fround(Math.cos(a)), sin = (a) => Math.fround(Math.sin(a)), TAU = Math.fround(Math.PI * 2);
const far = (a, b) => sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2), cell = (x, z) => clamp(floor((z + HALF) / S + 0.5), 0, N - 1) * N + clamp(floor((x + HALF) / S + 0.5), 0, N - 1);

// What each hall is, how big, and roughly how high its floor lies. r and h are metres across half and up.
export const ROLES = {
  gate: { r: [28, 33], h: [23, 28], y: [35, 42], kind: "heath", names: ["Welcome Hall", "The Porch of the Mountain", "Firstlight Hall", "The Open Door"], line: "Everybody comes in this way." },
  lake: { r: [45, 54], h: [31, 38], y: [16, 18], kind: "marsh", names: ["Mirrormere", "The Drowned Hall", "Stillwater Deep", "The Lake Under the Hill"], line: "Something large lies at the bottom." },
  garden: { r: [35, 42], h: [34, 41], y: [26, 34], kind: "blossom", names: ["The Hanging Garden", "Sunwell", "The Green Room", "Fernlight"], line: "The roof fell in long ago, and the garden followed." },
  glow: { r: [31, 38], h: [21, 27], y: [15, 24], kind: "glen", names: ["Glimmerhall", "The Lantern Caps", "Toadstool Deep", "The Soft Dark"], line: "The big caps are springy." },
  crystal: { r: [25, 31], h: [25, 32], y: [14, 24], kind: "coast", names: ["The Geode", "Prismhall", "The Singing Stones", "Starquartz"], line: "Mind the points." },
  works: { r: [29, 34], h: [24, 30], y: [30, 42], kind: "mesa", names: ["The Old Workings", "Tinker's Drift", "Candlemine", "The Long Shift"], line: "Whoever dug here left in no hurry." },
  shaft: { r: [17, 21], h: [56, 68], y: [16, 24], kind: "birch", names: ["The Chimney", "Skywell", "The Tall Hall", "Windpipe"], line: "Warm air rises all the way to the sky." },
  secret: { r: [21, 25], h: [18, 22], y: [38, 52], kind: "vale", names: ["Littlewick", "Undercombe", "Hearthhollow", "Nook-under-Hill"], line: "Somebody lives here, and is out." },
};
// Kinds of cave country. Extra halls, and how much larger some of them are.
export const LAYS = [
  { name: "Drowned halls", more: ["lake"], big: { lake: 1.06 }, mouths: 3 },
  { name: "Garden deeps", more: ["garden"], big: { garden: 1.1 }, mouths: 4 },
  { name: "Old workings", more: ["works"], big: { works: 1.14 }, mouths: 4 },
  { name: "Crystal deeps", more: ["crystal"], big: { crystal: 1.18 }, mouths: 3 },
  { name: "Chimney country", more: ["shaft"], big: { shaft: 1.1 }, mouths: 3 },
  { name: "Lantern halls", more: ["glow"], big: { glow: 1.1 }, mouths: 3 },
];
const MOODS = [
  { name: "Honey light", sun: [0.36, 0.86, 0.3], light: 0xffd49a, power: 6.2, sky: [0x4d7fb4, 0xe9d3ae], fog: 0xd3c39c, far: 0x9aaab2, ground: 0x5a5138, fill: 0.95, gain: 1.6 },
  { name: "Silver morning", sun: [-0.34, 0.88, 0.32], light: 0xfff0d2, power: 5.8, sky: [0x4d6f90, 0xc4cdcc], fog: 0xbfc4bb, far: 0x8c9fab, ground: 0x565a3c, fill: 0.9, gain: 1.45 },
  { name: "Rose light", sun: [0.3, 0.85, -0.43], light: 0xffcdb0, power: 5.8, sky: [0x5b7ab4, 0xf0b8a2], fog: 0xd8b3a6, far: 0x9fa3b8, ground: 0x594b42, fill: 0.95, gain: 1.6 },
  { name: "Green noon", sun: [-0.38, 0.85, -0.36], light: 0xfff3c0, power: 6.0, sky: [0x3f7fae, 0xcfe0cc], fog: 0xc2cfb4, far: 0x86a2a4, ground: 0x505a34, fill: 0.9, gain: 1.45 },
];
const OUTSIDE = { deepwood: ["Hushwood", "Elderwood", "Owlshade Forest"], birch: ["Silverleaf", "The Pale Grove", "Goldenbirch"], vale: ["Honeydown Vale", "Larkmeadow", "Butterwick"], blossom: ["Petalfall Hills", "Cherrylight", "Rosebark Rise"], heath: ["Ravenheath", "Wanderer's Heath", "Standing Moor"], coast: ["Saltwind Head", "The White Edge", "Lantern Cape"] };

// ---- The plan: where halls lie and how they are joined ----------------------------------------
export const inside = (h, x, z) => { let d = 1e9; for (const q of h.lobes) d = min(d, sqrt((x - q.x) ** 2 + (z - q.z) ** 2) - q.r); return d; }; // how far outside its walls, negative within
function halls(r, lay) {
  const want = ["lake", "garden", "gate", "works", "glow", ...lay.more, "crystal", "shaft", "secret"], out = [];
  for (const role of want) {
    const q = ROLES[role], k = lay.big[role] || 1, R = r.range(...q.r) * k, H = r.range(...q.h) * mix(1, k, 0.5); let best = null, least = 1e9;
    for (let t = 0; t < 220; t++) {
      const first = !out.length, a = r.next() * TAU, d = first ? r.range(0, 42) : 186 * sqrt(r.next()), x = cos(a) * d, z = sin(a) * d; if (d + R > 206) continue;
      const gap = min(200, ...out.map((o) => far(o, { x, z }) - o.r - R)); if (gap < 19) continue;
      // Close to the others, but not in a neat ring; the way in lies near the edge
      const v = min(...out.map((o) => far(o, { x, z })), first ? 0 : 1e9) * 0.8 + d * (role === "gate" || role === "works" ? -0.5 : 0.35) + r.next() * 26; if (v < least) (least = v), (best = { x, z });
      if (first) break;
    }
    if (!best) { if (out.length >= 7) continue; return null; }
    const h = { i: out.length, role, ...best, r: R, h: H, y: r.range(...q.y), lobes: [{ ...best, r: R * 0.78, h: H }] }, a0 = r.next() * TAU;
    for (let i = 0; i < 4; i++) { const a = a0 + i * 1.571 + r.range(-0.35, 0.35), q = r.range(0.44, 0.6) * R; h.lobes.push({ x: h.x + cos(a) * (R - q), z: h.z + sin(a) * (R - q), r: q, h: H * (role === "shaft" ? r.range(0.25, 0.5) : r.range(0.45, 0.82)) }); }
    out.push(h);
  }
  return out;
}
// A bending line between two halls that keeps clear of everything else, or null
function wander(r, a, b, all, ways, w, tries = 40) {
  const L = far(a, b), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  for (let t = 0; t < tries; t++) {
    const s1 = r.range(-0.42, 0.42) * L, s2 = r.next() < 0.6 ? -s1 * r.range(0.3, 1) : s1 * r.range(0.3, 1), wig = r.range(1.5, 4.5), f = r.next() * 6, n = ceil(L / 2.6), p = [];
    for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u, k1 = 3 * v * v * u, k2 = 3 * v * u * u, side = s1 * k1 + s2 * k2 + wig * sin(f + u * L * 0.13) * smooth(0, 0.2, u) * smooth(1, 0.8, u), along = (k1 * 0.4 + k2 * 0.6 + u * u * u) * L; p.push({ x: a.x + ux * along - uz * side, z: a.z + uz * along + ux * side }); }
    const clear = p.every((q) => hypot(q.x, q.z) < 222 && all.every((h) => h === a || h === b || inside(h, q.x, q.z) > w + 8) && ways.every((o) => (o.box[0] - 14 > q.x || o.box[1] + 14 < q.x || o.box[2] - 14 > q.z || o.box[3] + 14 < q.z) || o.pts.every((v) => far(v, q) > w + v.w + 6.5 || (inside(a, q.x, q.z) < -1 && (o.a === a || o.b === a)) || (b.lobes && inside(b, q.x, q.z) < -1 && (o.a === b || o.b === b)))));
    if (clear) return p;
  }
  return null;
}
const boxed = (o) => { o.box = [1e9, -1e9, 1e9, -1e9]; for (const q of o.pts) (o.box[0] = min(o.box[0], q.x)), (o.box[1] = max(o.box[1], q.x)), (o.box[2] = min(o.box[2], q.z)), (o.box[3] = max(o.box[3], q.z)); return o; };
// Roads to walk abreast in, tall rifts, and low ways where the roof comes down to meet you
const SORT = { road: { w: [2.9, 3.8], h: [6, 7.6] }, rift: { w: [1.9, 2.4], h: [9, 13] }, low: { w: [2.5, 3], h: [4.4, 5.2] } };
function walk(r, a, b, all, ways, sort) {
  const q = SORT[sort], w = r.range(...q.w), h = r.range(...q.h), pts = wander(r, a, b, all, ways, w); if (!pts) return null;
  const f = r.next() * 9; pts.forEach((p, i) => { const k = 0.5 + 0.5 * sin(f + i * 0.31); p.w = w * (1 + (k > 0.8 ? (k - 0.8) * 3.2 : 0)); p.h = h * (1 + (k > 0.8 ? (k - 0.8) * 1.4 : 0)); });
  return boxed({ a, b, sort, pts });
}
function plan(r, lay) {
  const all = halls(r, lay); if (!all) return null;
  const ways = [], links = []; for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) links.push({ a: all[i], b: all[j], gap: far(all[i], all[j]) - all[i].r - all[j].r }); links.sort((p, q) => p.gap - q.gap);
  const group = all.map((_, i) => i), root = (i) => (group[i] === i ? i : root(group[i])), degree = all.map(() => 0), sort = () => r.pick(["road", "road", "rift", "low"]);
  for (const pass of [0, 1]) for (const l of links) {
    const { a, b, gap } = l; if (l.done || (pass ? gap > 74 || ways.length > all.length + 3 || (degree[a.i] > 1 && degree[b.i] > 1 && r.next() < 0.55) : root(a.i) === root(b.i))) continue;
    const q = walk(r, a, b, all, ways, sort()); if (!q) continue; l.done = true; ways.push(q); degree[a.i]++; degree[b.i]++; group[root(a.i)] = root(b.i);
  }
  if (all.some((_, i) => root(i) !== root(0)) || degree.filter((d) => d < 2).length > 1) return null;
  // Ways out. Each runs from a hall near the edge to a cutting in the mountain's foot.
  const mouths = [], edge = all.filter((h) => h.role !== "secret" && h.role !== "shaft").sort((p, q) => (q.role === "gate") * 999 + (q.role === "works") * 90 + hypot(q.x, q.z) - ((p.role === "gate") * 999 + (p.role === "works") * 90 + hypot(p.x, p.z)));
  for (const h of edge) {
    if (mouths.length >= lay.mouths) break; const a0 = Math.atan2(h.z, h.x); let made = null;
    for (let t = 0; t < 26 && !made; t++) {
      const a = a0 + r.range(-0.75, 0.75) * min(1, 0.3 + t * 0.06), d = r.range(205, 217), e = { x: cos(a) * d, z: sin(a) * d }; if (all.some((o) => o !== h && inside(o, e.x, e.z) < 26) || mouths.some((m) => far(m, e) < 95) || far(e, h) > 150) continue;
      const b = { x: cos(a) * (d + 9), z: sin(a) * (d + 9) }, p = wander(r, h, b, all, ways, 4, 8); if (!p) continue; const w = r.range(3.4, 4.6), hh = r.range(6.5, 8.5); p.forEach((q, i) => { q.w = mix(3.2, w, i / p.length); q.h = mix(6.5, hh, i / p.length); });
      made = boxed({ a: h, b: null, sort: "mouth", pts: p }); mouths.push({ i: mouths.length, ...e, dx: cos(a), dz: sin(a), w, h: hh, way: made, hall: h, y: clamp(h.y, 37, 48) }); made.mouth = mouths[mouths.length - 1];
    }
    if (made) ways.push(made); else if (h.role === "gate") return null;
  }
  if (mouths.length < 2) return null;
  // Settle the levels, so that no way is steeper than anybody can stroll. The lake stays where it is.
  for (const q of ways) { let l = 0; for (let i = 1; i < q.pts.length; i++) if (inside(q.a, q.pts[i].x, q.pts[i].z) > 0 && (!q.b || inside(q.b, q.pts[i].x, q.pts[i].z) > 0)) l += far(q.pts[i], q.pts[i - 1]); q.len = l; }
  for (let t = 0; t < 400; t++) for (const q of ways) { const b = q.b || q.mouth, d = b.y - q.a.y, most = 0.36 * max(6, q.len - 7), over = abs(d) - most; if (over <= 0) continue; const s = Math.sign(d) * over * 0.5, ka = q.a.role === "lake" ? 0 : 1, kb = b.role === "lake" ? 0 : 1; if (ka + kb === 0) continue; q.a.y += (s * ka * 2) / (ka + kb); b.y -= (s * kb * 2) / (ka + kb); }
  if (all.some((h) => h.y < 8) || mouths.some((m) => m.y < 30 || m.y > 56)) return null;
  for (const q of ways) {
    const b = q.b || q.mouth; let l = 0; const s = q.pts.map((p, i) => (i && inside(q.a, p.x, p.z) > 0 && (!q.b || inside(q.b, p.x, p.z) > 0) ? (l += far(p, q.pts[i - 1])) : l));
    q.pts.forEach((p, i) => { const e = min(3, l * 0.12), u = clamp((s[i] - e) / max(1, l - 2 * e - (q.mouth ? 5 : 0)), 0, 1); p.y = mix(q.a.y, b.y, u * 0.55 + u * u * (3 - 2 * u) * 0.45); });
  }
  return { lay, halls: all, ways, mouths };
}

// ---- Growing it --------------------------------------------------------------------------------
export function* growDeep(seed, crew = null) {
  const r = stream(seed, "deep"), n = new Noise(seed, "deep hills"), lay = r.pick(LAYS), mood = r.pick(MOODS), sl = hypot(...mood.sun), sun = mood.sun.map((v) => v / sl); let p = null;
  for (let t = 0; t < 60 && !p; t++) { p = plan(r, lay); if (t % 4 === 3) yield 0.02; }
  if (!p) throw new Error("No room for caves in " + seed);
  const { halls, ways, mouths } = p; yield 0.04;
  for (const h of halls) { h.kind = ROLES[h.role].kind; const used = halls.slice(0, h.i).map((o) => o.name); h.name = r.pick(ROLES[h.role].names.filter((q) => !used.includes(q))); }
  // ---- The mountain as anybody sees it from outside, standing on an island of woods and meadows
  const L = new Float32Array(N * N), bumps = r.range(0, 99);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * S - HALF, z = j * S - HALF, c = sqrt(x * x + z * z), base = 40 + 13 * n.fbm(x / 120, z / 120, 4) - 0.05 * max(0, c - 300), rim = c / (440 + 55 * n.fbm(x / 170 + 9, z / 170, 3)), mr = 236 + 30 * n.fbm(x / 140 + bumps, z / 140, 3), up = smooth(mr + 26, mr - 62, c);
    L[j * N + i] = mix(-15, base, smooth(1.05, 0.8, rim)) + up * (30 + 46 * n.ridge(x / 150 + bumps, z / 150, 5) + 22 * (1 - c / 240)) + 1.1 * n.fbm(x / 17, z / 17, 3);
  }
  yield* scaled(erode(L, stream(seed, "rain")), 0.05, 0.2);
  // Thick enough over every room
  const h = new Float32Array(N * N), under = new Uint8Array(N * N), level = new Float32Array(N * N), G = 236, g0 = floor((HALF - G) / S), g1 = ceil((HALF + G) / S), upper = [], need = new Float32Array(N * N).fill(-99);
  climb(r, p, upper);
  const sheds = [...ways.flatMap((q) => q.pts.map((v, i) => ({ ...v, q, i }))), ...upper.flatMap((q) => q.pts.map((v) => ({ ...v, q, high: true })))];
  const bins = new Map(), key = (i, j) => i * 64 + j; for (const v of sheds) { const i = floor((v.x + HALF) / 16), j = floor((v.z + HALF) / 16); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(i + a, j + b); bins.get(k)?.push(v) || bins.set(k, [v]); } }
  for (let j = g0; j <= g1; j++) for (let i = g0; i <= g1; i++) {
    const x = i * S - HALF, z = j * S - HALF, k = j * N + i; let roof = -99, sum = 0, y = 0, near = 99;
    for (const q of halls) {
      const d = inside(q, x, z); near = min(near, d); const w = 1 / (max(0, d) + 0.35) ** 4; sum += w; y += w * q.y;
      if (d < 14) for (const l of q.lobes) { const e = sqrt((x - l.x) ** 2 + (z - l.z) ** 2) / l.r; if (e < 1.3) roof = max(roof, q.y + l.h * (1 - 0.5 * e * e) + 9 - max(0, e - 1) * 30); }
    }
    for (const v of bins.get(key(floor((x + HALF) / 16), floor((z + HALF) / 16))) || []) {
      const d = sqrt((x - v.x) ** 2 + (z - v.z) ** 2), e = d - v.w; near = min(near, e); if (!v.high) { const w = 1 / (max(0, e) + 0.35) ** 4; sum += w; y += w * v.y; }
      if (e < 7) { const m = v.q.mouth, s = m ? (x - m.x) * m.dx + (z - m.z) * m.dz : -99; roof = max(roof, v.y + (v.h + 7) * (m ? smooth(1, -5, s) : 1) - max(0, e) * 1.5); }
    }
    level[k] = y / sum; if (near < 7) under[k] = 1; need[k] = roof; if (roof > -90) L[k] = L[k] > roof ? L[k] : mix(L[k], roof, 0.92);
  }
  yield 0.24;
  // A cutting leads out from every mouth, down or up to the country round about
  for (const m of mouths) for (let j = floor((m.z - 90 + HALF) / S); j <= (m.z + 90 + HALF) / S; j++) for (let i = floor((m.x - 90 + HALF) / S); i <= (m.x + 90 + HALF) / S; i++) {
    const x = i * S - HALF - m.x, z = j * S - HALF - m.z, s = x * m.dx + z * m.dz, o = abs(-x * m.dz + z * m.dx) + 2.4 * n.at(i / 5, j / 5), k = j * N + i; if (s < -34 || s > 88) continue;
    // Behind it the hill climbs away at a slope a goat could manage, instead of a wall
    if (s < 0) { const brow = m.y + 4 - s * 1.15 + max(0, o - m.w - 2) * 0.9; L[k] = max(min(L[k], mix(L[k], brow, smooth(-34, -14, s))), need[k]); continue; }
    const w = m.w + 3 + s * 0.16, k1 = smooth(88, 40, s), floorAt = m.y, bank = floorAt + max(0, o - w) * (s < 14 ? 1.5 : 0.9); let y = L[k]; y = o < w ? mix(y, floorAt, k1) : y > bank ? mix(y, bank, k1) : mix(y, max(y, floorAt - (o - w) * 0.5), k1); L[k] = y;
  }
  for (let t = 0; t < 3; t++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, q = (L[k - 1] + L[k + 1] + L[k - N] + L[k + N]) * 0.25, d = L[k] - q; if (abs(d) > 1.6 && !under[k]) L[k] = q + Math.sign(d) * (1.6 + (abs(d) - 1.6) * 0.3); }
  // ---- Holes in the roof, each looking straight at the sun, so that a beam reaches the floor
  const shafts = [], top = (x, z) => at(L, x, z);
  const pierce = (hall, x, z, w, up = false) => { const [sx, sy, sz] = up ? [0, 1, 0] : sun; for (let t = hall.h * 0.45; t < 150; t += 1.5) { const X = x + sx * t, Y = hall.y + sy * t, Z = z + sz * t; if (hypot(X, Z) > 226) return null; if (Y > top(X, Z) + w * (up ? 0.6 : 0.45) + 1) { const q = { x, y: hall.y, z, r: w, up, len: t, hall, ex: X, ez: Z, ey: top(X, Z) }; if (shafts.some((o) => far({ x: o.ex, z: o.ez }, { x: X, z: Z }) < o.r + w + 9) || mouths.some((m) => far(m, { x: X, z: Z }) < 30)) return null; shafts.push(q); return q; } } return null; };
  const LIGHT = { gate: [[5, 6.5]], garden: [[8.5, 10.5], [5.5, 7]], lake: [[6.5, 8], [4, 5]], works: [[4, 5]], glow: [[2.6, 3.4]], crystal: [[3.4, 4.4]], secret: [[3.4, 4.2]], shaft: [] };
  for (const q of halls) { if (q.role === "shaft") pierce(q, q.x, q.z, 7.5, true); LIGHT[q.role].forEach(([a, b], i) => { for (let t = 0; t < 14; t++) { const g = r.next() * TAU, d = q.r * r.range(i ? 0.35 : 0, i ? 0.6 : 0.35); if (pierce(q, q.x + cos(g) * d, q.z + sin(g) * d, r.range(a, b))) break; } }); }
  // The land gives way under the whole slant of a shaft, not only where it comes out
  for (const q of shafts) for (let t = q.hall.h * 0.4; ; t = min(t + 5, q.len)) {
    const X = q.up ? q.x : q.x + sun[0] * t, Z = q.up ? q.z : q.z + sun[2] * t, R = q.r + 11; for (let j = floor((Z - R + HALF) / S); j <= (Z + R + HALF) / S; j++) for (let i = floor((X - R + HALF) / S); i <= (X + R + HALF) / S; i++) if (hypot(i * S - HALF - X, j * S - HALF - Z) < R) { const k = j * N + i; if (!level[k]) level[k] = q.hall.y; under[k] = 1; } if (t >= q.len) break;
  }
  // ---- Floors
  h.set(L); const wet = new Float32Array(N * N), path = new Float32Array(N * N), grass = new Float32Array(N * N), biome = new Uint8Array(N * N), lakes = halls.filter((q) => q.role === "lake"), pools = [];
  for (const q of lakes) { q.water = q.y - 0.7; const a = r.next() * TAU; q.isles = Array.from({ length: 2 + r.int(2) }, (_, i) => ({ x: q.x + cos(a + i * 2.2) * q.r * r.range(0.2, 0.42), z: q.z + sin(a + i * 2.2) * q.r * r.range(0.2, 0.42), r: r.range(4.5, 7), up: r.range(1.2, 2.6) })); }
  for (const q of halls) if (q.role === "garden" || q.role === "gate" || q.role === "crystal") { const a = r.next() * TAU, d = q.r * 0.45; pools.push({ hall: q, x: q.x + cos(a) * d, z: q.z + sin(a) * d, r: q.role === "garden" ? 9 : 6, y: q.y - 0.35 }); }
  const roadNear = (x, z) => { let d = 99; for (const v of bins.get(key(floor((x + HALF) / 16), floor((z + HALF) / 16))) || []) if (!v.high) d = min(d, hypot(x - v.x, z - v.z) - v.w); return d; };
  for (let j = g0; j <= g1; j++) for (let i = g0; i <= g1; i++) {
    const k = j * N + i; if (!under[k]) continue; const x = i * S - HALF, z = j * S - HALF; let y = level[k];
    for (const q of halls) {
      const d = inside(q, x, z); if (d > 1) continue; const deep = smooth(0, 9, -d), road = smooth(1, 7, roadNear(x, z)); y += (q.role === "gate" ? 0.8 : q.role === "garden" ? 2.6 : 1.7) * n.fbm(x / 21, z / 21, 3) * deep * (0.35 + 0.65 * road);
      if (q.role === "lake") { const shore = d + 7 + 6 * n.fbm(x / 26, z / 26, 2) + 9 * smooth(6, -1, roadNear(x, z)) * smooth(-24, -4, d); y = shore < 0 ? mix(min(y, q.water + 0.7), q.water - 8.5, smooth(-1, -17, shore)) : max(y, q.water + 0.55); for (const o of q.isles) { const e = hypot(x - o.x, z - o.z) / o.r + 0.3 * n.fbm(x / 9, z / 9, 2); if (e < 1.8) y = max(y, q.water - 7 + (7 + o.up) * smooth(1.75, 0.6, e)); } }
    }
    for (const q of pools) { const e = hypot(x - q.x, z - q.z) / q.r + 0.4 * n.fbm(x / 8, z / 8, 2); if (e < 1.9) { y = e < 1 ? mix(q.y + 0.3, q.y - 2.3, smooth(1, 0.3, e)) : mix(max(q.y + 0.4, min(y, q.y + 0.8)), y, smooth(1.1, 1.9, e)); if (e < 1.25) wet[k] = q.y; } }
    h[k] = y; for (const q of lakes) if (y < q.water + 0.5 && inside(q, x, z) < 3) wet[k] = q.water;
  }
  yield 0.3;
  // ---- Rock. Rooms first, then what is left standing in them and the holes in their walls.
  const E = new Float32Array(N * N).fill(99), rim = (x, z) => { x = clamp((x + HALF) / S, 0, N - 1.001); z = clamp((z + HALF) / S, 0, N - 1.001); const i = floor(x), j = floor(z), u = x - i, v = z - j, k = j * N + i; return (E[k] * (1 - u) + E[k + 1] * u) * (1 - v) + (E[k + N] * (1 - u) + E[k + N + 1] * u) * v; };
  const col = new Collider(h, N, S), rock = new Rock(seed, { top, rim, ground: (x, z) => { const i = clamp(floor((x + HALF) / S), 0, N - 2), j = clamp(floor((z + HALF) / S), 0, N - 2), k = j * N + i; return under[k] && under[k + 1] && under[k + N] && under[k + N + 1] ? at(h, x, z) : -99; } }), floorAt = (x, z) => at(h, x, z);
  for (const q of halls) for (const l of q.lobes) rock.open(...dome(rock.n, l.x, q.y, l.z, l.r, l.h, q.role === "shaft" ? 1.2 : 2), 4.5);
  for (const q of ways) for (let i = 0; i < q.pts.length - 1; i++) { const a = q.pts[i], b = q.pts[i + 1]; if ([a, b].every((v) => inside(q.a, v.x, v.z) < -7 || (q.b && inside(q.b, v.x, v.z) < -7))) continue; rock.open(...reach(rock.n, a, b, q.sort === "rift" ? 0.35 : 0.5), 1.6); }
  for (const q of shafts) { const [sx, sy, sz] = q.up ? [0, 1, 0] : sun, a = q.hall.h * (q.up ? 0.5 : 0.4), b = q.len + 9; rock.open(...tube(rock.n, [q.x + sx * a, q.y + sy * a, q.z + sz * a], [q.x + sx * b, q.y + sy * b, q.z + sz * b], q.r, q.r * 1.15, 1.1), 3); }
  for (const q of upper) { if (q.crawl) for (const v of q.pts) v.y = max(v.y, floorAt(v.x, v.z) + 0.25); for (let i = 0; i < q.pts.length - 1; i++) rock.open(...gallery(rock.n, q.pts[i], q.pts[i + 1], q.crawl ? 0.06 : 0.4), q.crawl ? 0.5 : 1, !!q.crawl); }
  const spots = [], air = (x, y, z) => rock.at(x, y, z, rock.near(x, y, z, 12)), roofOver = (x, y, z, most = 90) => { for (let d = 1; d < most; d += 0.7) if (air(x, y + d, z) < 0) return y + d; return null; }, wall = (q, a, y, far_ = 70) => { for (let d = 2; d < far_; d += 0.6) if (air(q.x + cos(a) * d, y, q.z + sin(a) * d) < 0) return d; return null; };
  const nook = (x, y, z, ax, az, deep, kind, lip) => {
    const w0 = r.range(1.05, 1.4), a = { x: x - ax * 1.4, y, z: z - az * 1.4, w: w0 * 0.9, h: 1.75 }, b = { x: x + ax * deep, y, z: z + az * deep, w: w0, h: r.range(1.7, 2.2) }; rock.open(...gallery(rock.n, a, b, 0.08), 0.5, true); clearOf(a, b);
    if (lip) rock.keep(egg(x - ax * 0.5, y - 0.75, z - az * 0.5, 1.9, 0.72, 1.9), x, y - 0.75, z, 2, 0.8);
    spots.push({ x: b.x, y: y + 0.1, z: b.z, kind, yaw: Math.atan2(-ax, -az), at: null, owner: "nook" });
  };
  // The land outside must keep clear of whatever was dug beyond the edge of the rooms, or there would be a hillside standing in it
  const clearOf = (a, b) => { const X = [a, b].map((q) => q.x), Z = [a, b].map((q) => q.z), R = 5; for (let j = floor((min(...Z) - R + HALF) / S); j <= (max(...Z) + R + HALF) / S; j++) for (let i = floor((min(...X) - R + HALF) / S); i <= (max(...X) + R + HALF) / S; i++) { const k = j * N + i; if (under[k] || L[k] < a.y + 6) continue; under[k] = 1; h[k] = min(level[k] || a.y, a.y) - 0.1; } };
  const dug = [], fresh = (x, y, z, gap) => dug.every((o) => hypot(o[0] - x, o[1] - y, o[2] - z) > gap) && dug.push([x, y, z]);
  for (const q of halls) {
    // Niches in the walls, from the floor to far overhead
    const want = 7 + floor(q.r / 5); for (let t = 0, m = 0; t < want * 5 && m < want; t++) { const a = r.next() * TAU, y = q.y + [0.35, 0.35, r.range(2.4, 5), r.range(5, q.h * 0.5)][m % 4], d = wall(q, a, y + 0.8), x = q.x + cos(a) * d, z = q.z + sin(a) * d; if (d == null || y < floorAt(x, z) + 0.12 || roadNear(x, z) < 3.2 || !fresh(x, y, z, 6.5)) continue; nook(x, y, z, cos(a), sin(a), r.range(2.6, 3.6), m % 4 > 1 ? "ledge niche" : "niche in the wall", m % 4 > 1); m++; }
    // Pillars where water has dripped for ages, spears of stone above and below
    const clear = (x, z, e) => roadNear(x, z) > e && inside(q, x, z) < -e && !shafts.some((o) => o.hall === q && hypot(o.x - x, o.z - z) < o.r + e + 1);
    for (let t = 0, m = 0; t < 40 && m < (q.role === "shaft" ? 0 : 2 + floor(q.r / 13)); t++) { const a = r.next() * TAU, d = q.r * r.range(0.3, 0.8), x = q.x + cos(a) * d, z = q.z + sin(a) * d, y = floorAt(x, z), R = r.range(1.1, 2.2); if (!clear(x, z, R + 2.5) || !fresh(x, y, z, 11)) continue; const up = roofOver(x, y, z); if (!up || up - y < 6) continue; const H = up - y, c = r.next() * 9, f = (a1, b1, c1) => { const u = clamp((b1 - y) / H, 0, 1), w1 = R * (0.62 + 1.5 * (u - 0.45) ** 2 * 2 + 0.1 * sin(b1 * 1.3 + c)); return (hypot(a1 - x, c1 - z) - w1) * 0.72; }; rock.keep(f, x, y + H / 2, z, H / 2 + R * 2.4, 1.8); m++; }
    for (let t = 0, m = 0; t < 120 && m < q.r * (q.role === "crystal" ? 0.5 : 0.8); t++) { const a = r.next() * TAU, d = q.r * sqrt(r.next()) * 0.95, x = q.x + cos(a) * d, z = q.z + sin(a) * d, y = floorAt(x, z); if (!clear(x, z, 1.5)) continue; const up = roofOver(x, y, z); if (!up || up - y < 5) continue; m++; const l = min(r.range(2, 7.5), (up - y) * 0.45), R = l * r.range(0.16, 0.26) + 0.25; rock.keep(limb([x, up + 1, z], [x + r.range(-0.2, 0.2), up - l, z], R, 0.12), x, up - l / 2, z, l / 2 + R + 1, 0.9); if (m % 3 === 0 && y > (q.water || 0) + 0.3) { const e = l * r.range(0.3, 0.6); rock.keep(limb([x, y - 1, z], [x, y + e, z], R * 1.3, 0.2), x, y + e / 2, z, e + R + 1, 0.9); } }
  }
  for (const q of ways) for (let i = 6; i < q.pts.length - 6; i += 5) { const p0 = q.pts[i], p1 = q.pts[i + 1]; if (inside(q.a, p0.x, p0.z) < 6 || (q.b ? inside(q.b, p0.x, p0.z) < 6 : i > q.pts.length - 9) || r.next() < 0.25) continue; const l = far(p0, p1), s = r.sign(), ax = (-(p1.z - p0.z) / l) * s, az = ((p1.x - p0.x) / l) * s, high = q.sort === "rift" && r.next() < 0.6, y = p0.y + (high ? r.range(3, 5) : 0.35); let d = 1; while (d < 9 && air(p0.x + ax * d, y + 0.8, p0.z + az * d) > 0) d += 0.4; const x = p0.x + ax * d, z = p0.z + az * d; if (d < 9 && fresh(x, y, z, 7)) nook(x, y, z, ax, az, r.range(2, 2.8), "cleft in the passage", high); }
  yield 0.34;
  // ---- Where air meets the open sky
  const openings = [...shafts.map((q) => ({ x: q.ex, y: q.ey, z: q.ez, r: q.r * 1.4 + 2, hall: q.hall })), ...mouths.map((m) => ({ x: m.x + m.dx * 2, y: m.y + m.h * 0.4, z: m.z + m.dz * 2, r: m.w + 6, mouth: m, hall: m.hall }))];
  for (const o of openings) for (let j = floor((o.z - o.r - 14 + HALF) / S); j <= (o.z + o.r + 14 + HALF) / S; j++) for (let i = floor((o.x - o.r - 14 + HALF) / S); i <= (o.x + o.r + 14 + HALF) / S; i++) {
    const k = j * N + i, x = i * S - HALF, z = j * S - HALF, m = o.mouth; if (!under[k]) continue; let e = clamp(-air(x, L[k], z), -9, 99); if (e > 8.5) e = 99;
    if (m) e += 60 * smooth(2.2, 5, (x - m.x) * m.dx + (z - m.z) * m.dz); E[k] = min(E[k], e);
  }
  // ---- Cut the skin of the rock into cubes
  const tone = { gate: [0.36, 0.3, 0.235], lake: [0.25, 0.27, 0.27], garden: [0.34, 0.31, 0.25], glow: [0.27, 0.25, 0.29], crystal: [0.27, 0.26, 0.33], works: [0.38, 0.265, 0.18], shaft: [0.31, 0.3, 0.28], secret: [0.37, 0.29, 0.21] }, bed = new Noise(seed, "strata");
  const paint = (x, y, z, nx, ny, nz) => {
    let a = 0, b = 0, c = 0, s = 0; for (const q of halls) { const v = 1 / (max(0, inside(q, x, z)) + 3) ** 2, t = tone[q.role]; s += v; a += t[0] * v; b += t[1] * v; c += t[2] * v; }
    const drip = smooth(0.1, 0.75, bed.at3(x / 2.1, y / 21, z / 2.1)) * (1 - abs(ny)), stain = bed.at3(x / 17, y / 12, z / 17), band = bed.at((y + 2.2 * bed.at(x / 33, z / 33)) / 2.7, 3.3) * 0.5 + bed.at((y + 1.6 * bed.at(x / 21, z / 21)) / 0.9, 8.1) * 0.3, k = (1 + band * 0.42 + stain * 0.32 + drip * 0.5 + (ny > 0.6 ? 0.1 : 0)) / s, damp = shafts.some((q) => (q.hall.role === "garden" || q.hall.role === "gate" || q.up) && hypot(x - q.x, z - q.z) < q.r * 2.4) || y > top(x, z) - 5;
    const warm = band * 0.1 + stain * 0.07; return [a * k * (1 + warm), b * k, c * k * (1 - warm + drip * 0.1), damp ? MAT.rock : MAT.rock + 128];
  };
  const list = new Map(); for (const v of rock.air) { const f = (q) => floor(q / WIDE); for (let i = f(v.x - v.r - 1); i <= f(v.x + v.r + 1); i++) for (let j = f(v.y - v.r - 1); j <= f(v.y + v.r + 1); j++) for (let k = f(v.z - v.r - 1); k <= f(v.z + v.r + 1); k++) list.set(i + "," + j + "," + k, [i, j, k]); }
  const at3 = [...list.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]), cubes = (yield* each(crew, "cube", at3.length, (n) => {
    const [i, j, k] = at3[n], c = [i, j, k].map((v) => (v + 0.5) * WIDE), sky = openings.some((o) => hypot(o.x - c[0], o.z - c[2]) < o.r + 12 + WIDE * 0.72) || c[1] + WIDE / 2 > top(c[0], c[2]) - 4; return rock.cube(i, j, k, paint, sky);
  }, 0.35, 0.65)).filter(Boolean); for (const q of cubes) col.add(q.shape, q.x, q.y, q.z);
  // ---- Turf over the caves: one sheet, in pieces, with holes where the rock comes through
  const crust = [], T = 16, hole = (k) => E[k] < 2.4; for (let b = 0; b < N - 1; b += T) for (let a = 0; a < N - 1; a += T) {
    let any = false; for (let j = b; j <= b + T && !any; j++) for (let i = a; i <= a + T; i++) if (under[j * N + i]) { any = true; break; } if (!any) continue;
    const pos = [], all = [], solid = [], id = (i, j) => (j - b) * (T + 1) + i - a; let lo = 1e9, hi = -1e9; for (let j = b; j <= b + T; j++) for (let i = a; i <= a + T; i++) { const y = L[j * N + i]; pos.push(i * S - HALF, y, j * S - HALF); lo = min(lo, y); hi = max(hi, y); }
    for (let j = b; j < b + T; j++) for (let i = a; i < a + T; i++) { const c = [j * N + i, j * N + i + 1, j * N + N + i, j * N + N + i + 1], v = [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)]; for (const t of [[0, 2, 1], [3, 1, 2]]) { if (t.every((q) => hole(c[q]))) continue; const f = t.map((q) => v[q]); all.push(...f); if (c.some((q) => under[q])) solid.push(...f); } }
    const mx = (a + T / 2) * S - HALF, mz = (b + T / 2) * S - HALF, P = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) (P[i] = pos[i] - mx), (P[i + 1] = pos[i + 1]), (P[i + 2] = pos[i + 2] - mz);
    if (solid.length) col.add(new Shape(P, Uint16Array.from(solid), null, 4), mx, 0, mz); crust.push({ x: mx, z: mz, y: (lo + hi) / 2, r: hypot(T * 1.42, (hi - lo) / 2), pos: P, idx: Uint16Array.from(all), i: a, j: b });
  }
  yield 0.66;
  const w = { seed, mood, h, wet, path, biome, grass, col, limit: 480, deep: { halls, ways, mouths, shafts, upper, pools, lay, sun, L, under, E, cubes, crust, openings, worms: [] } };
  // For the tests: how far inside the rock a point is (below nought) under the mountain's skin
  w.deep.air = air;
  return yield* settleIn(w, { seed, r, n, rock, air, roofOver, roadNear, lakes, spots, outside: OUTSIDE, top, G, crew });
}
function* scaled(g, a, b) { for (const v of g) yield mix(a, b, (v - 0.36) / 0.2); }

// Galleries above some of the ways, opening on balconies, and holes only a crouched body can take
function climb(r, p, upper) {
  const airy = (q, x, y, z) => q.lobes.some((l) => ((x - l.x) ** 2 + (z - l.z) ** 2) / (l.r * l.r) + ((y - q.y - l.h * 0.22) / (l.h * 0.78)) ** 2 < 0.86);
  let m = 0; for (const q of r.shuffle(p.ways.filter((q) => q.b && q.sort !== "rift"))) {
    if (m >= 5) break; const up = max(...q.pts.map((v) => v.h)) + 3, pts = q.pts.map((v) => ({ x: v.x, y: v.y + up, z: v.z, w: 1.9, h: 3.8 })); let i = 0, j = pts.length - 1; const a = pts.findIndex((v) => !airy(q.a, v.x, v.y + 1.5, v.z)); for (i = a; i < pts.length && inside(q.a, pts[i].x, pts[i].z) < 0 && airy(q.a, pts[i].x, pts[i].y + 1.5, pts[i].z); i++);
    for (j = pts.length - 1; j > 0 && airy(q.b, pts[j].x, pts[j].y + 1.5, pts[j].z); j--); if (a < 2 || j > pts.length - 3 || j - i < 5 || j - i > 40) continue;
    if (p.halls.some((o) => o !== q.a && o !== q.b && pts.slice(i, j).some((v) => inside(o, v.x, v.z) < 6))) continue; q.over = true; upper.push(boxed({ way: q, a: q.a, b: q.b, pts: pts.slice(i - 2, j + 3) })); m++;
  }
  for (const q of p.ways) {
    if (r.next() < 0.3) continue; const e = q.b && r.next() < 0.5 ? q.b : q.a, pts = e === q.a ? q.pts : q.pts.slice().reverse(), i = pts.findIndex((v) => inside(e, v.x, v.z) > 11); if (i < 0 || i > pts.length - 4) continue;
    const to = pts[i], a0 = Math.atan2(to.z - e.z, to.x - e.x), side = r.sign(); let from = null; for (const da of [0.5, 0.62, 0.75]) { const a = a0 + side * da; let d = e.r * 0.4; while (d < 70 && inside(e, e.x + cos(a) * d, e.z + sin(a) * d) < -1.6) d += 0.5; const v = { x: e.x + cos(a) * d, z: e.z + sin(a) * d, ox: cos(a), oz: sin(a) }; if (p.ways.every((o) => o === q || o.pts.every((u) => far(u, v) > 9))) { from = v; break; } } if (!from || far(from, to) > 34) continue;
    const mid = { x: (from.x + to.x) / 2 + from.ox * 7, z: (from.z + to.z) / 2 + from.oz * 7 }, L = far(from, to), n = ceil(L / 1.7), line = []; for (let t = 0; t <= n; t++) { const u = t / n, v = 1 - u; line.push({ x: v * v * from.x + 2 * v * u * mid.x + u * u * to.x, z: v * v * from.z + 2 * v * u * mid.z + u * u * to.z, y: mix(e.y, to.y, u) + 0.25, w: 1.02, h: 1.42 }); }
    if (p.halls.some((o) => o !== e && line.some((v) => inside(o, v.x, v.z) < 4)) || p.ways.some((o) => o !== q && line.some((v) => o.pts.some((u) => far(u, v) < u.w + 4)))) continue; upper.push(boxed({ way: q, a: e, crawl: true, pts: line }));
  }
}
