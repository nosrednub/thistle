// Sky islands: a world in the air. The tops of all the islands share one height field, so turf,
// grass and ponds are drawn exactly as they are on an ordinary island. A second field, the brink,
// says how far inside the nearest edge each point is; below zero there is nothing but air. Under
// every top hangs a mesh of rock. A wind above the clouds brings back whoever falls.
import { Collider, Shape, strike } from "./collide.js";
import { N, S, HALF, erode } from "./land.js";
import { MAKE, make, C, tint } from "./kinds.js";
import { MORE, VARIETY, makeMore, slung } from "./skykit.js";
import { Sculpt, MAT, normals } from "./sculpt.js";
import { leaning } from "./things.js";
import { extras } from "./extras.js";
import { MOODS, FLORA, GRASS, EACH, settle, ropeAt, idx } from "./world.js";
import { stream, Noise, clamp, mix, smooth } from "./num.js";
const { sqrt, abs, max, min, floor, ceil, PI, hypot } = Math, cos = (a) => Math.fround(Math.cos(a)), sin = (a) => Math.fround(Math.sin(a)), TAU = 6.28318;
const far = (a, b) => sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2), xyz = ({ x, y, z }) => ({ x, y, z });
export const VOID = -60, WIND = 13; // no land here; the height at which the wind takes hold
const SHELL = 1.7; // how deep under the turf the land still pushes up

// ---- Collision: land with edges, and air underneath ------------------------------------------
const AROUND = [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]];
export class SkyCollider extends Collider {
  constructor(h, brink) { super(h, N, S); this.brink = brink; this.some = new Uint8Array(N * N); for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i; this.some[k] = max(brink[k], brink[k + 1], brink[k + N], brink[k + N + 1]) > 0 ? 1 : 0; } }
  fork() { const c = Object.assign(Object.create(SkyCollider.prototype), this); c.movers = new Map(); c.mark = new Uint32Array(this.all.length); c.tick = 0; return c; }
  // How far inside the edge, read the same way as the height
  over(x, z) { x = (x + HALF) / S; z = (z + HALF) / S; if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1) return -99; const b = this.brink, i = floor(x), j = floor(z), u = x - i, v = z - j, k = j * N + i, B = b[k + 1], C = b[k + N]; return u + v < 1 ? b[k] + (B - b[k]) * u + (C - b[k]) * v : b[k + N + 1] + (C - b[k + N + 1]) * (1 - u) + (B - b[k + N + 1]) * (1 - v); }
  field(x, z) { return super.height(x, z); }
  height(x, z) { return this.raw || this.over(x, z) >= 0 ? super.height(x, z) : VOID; }
  slope(x, z) { return this.raw || this.over(x, z) > -0.3 ? super.slope(x, z) : [1, 0, 0]; }
  ground(cx, cy, cz, r, fn) {
    const o = this.over(cx, cz); if (o < -r - 1) return; const top = super.height(cx, cz);
    if (cy <= top) { if (o < 0 || cy < top - SHELL) return; const [x, y, z] = super.slope(cx, cz); return fn(x, y, z, (top - cy) * y + r, 0, top); }
    if (cy - r * 6 > top) return;
    this.raw = true; super.ground(cx, cy, cz, r, (nx, ny, nz, d, tag, py) => { const k = r - d; if (this.over(cx - nx * k, cz - nz * k) >= 0) fn(nx, ny, nz, d, tag, py); }); this.raw = false;
  }
  shoot(ox, oy, oz, dx, dy, dz, most) {
    const { h, some } = this, sx = Math.sign(dx), sz = Math.sign(dz), tx = dx ? S / abs(dx) : Infinity, tz = dz ? S / abs(dz) : Infinity; let i = floor((ox + HALF) / S), j = floor((oz + HALF) / S), t = 0;
    const o = this.over(ox, oz); if (o >= 0) { const top = super.height(ox, oz); if (oy < top && oy > top - SHELL) return dy > 0 ? most : 1e-4; }
    let nx = dx ? ((i + (sx > 0 ? 1 : 0)) * S - HALF - ox) / dx : Infinity, nz = dz ? ((j + (sz > 0 ? 1 : 0)) * S - HALF - oz) / dz : Infinity;
    while (t < most) {
      const e = min(nx, nz, most), k = j * N + i;
      if (i >= 0 && j >= 0 && i < N - 1 && j < N - 1 && some[k]) {
        const a = oy + dy * t, b = oy + dy * e, p = h[k], q = h[k + 1], r = h[k + N], s = h[k + N + 1];
        if (min(a, b) <= max(p, q, r, s) && max(a, b) >= min(p, q, r, s) - 0.01) for (let w = 0; w < 2; w++) { this.tri(i, j, w, V); const d = strike(V, 0, ox, oy, oz, dx, dy, dz); if (d >= 0 && d < most && d <= e + 0.01 && this.over(ox + dx * d, oz + dz * d) >= 0) return d; }
      } else if ((i < 0 && sx <= 0) || (j < 0 && sz <= 0) || (i >= N && sx >= 0) || (j >= N && sz >= 0)) return most;
      t = e; if (nx < nz) (i += sx), (nx += tx); else (j += sz), (nz += tz); if (t === Infinity) break;
    }
    return most;
  }
  tri(i, j, w, out) {
    if (!out) return super.tri(i, j, w); const h = this.h, k = j * N + i, x = i * S - HALF, z = j * S - HALF;
    if (w) { out[0] = x + S; out[1] = h[k + N + 1]; out[2] = z + S; out[3] = x + S; out[4] = h[k + 1]; out[5] = z; out[6] = x; out[7] = h[k + N]; out[8] = z + S; } else { out[0] = x; out[1] = h[k]; out[2] = z; out[3] = x; out[4] = h[k + N]; out[5] = z + S; out[6] = x + S; out[7] = h[k + 1]; out[8] = z; }
  }
}
const V = new Float32Array(9);

// ---- The lie of the islands ------------------------------------------------------------------
const NAMES = {
  vale: ["Larkrise", "Butterhigh", "Hayward Holm", "The Hanging Meadow"], peaks: ["The Crown", "Frostcomb", "Old Whitehead", "The Last Step"], deepwood: ["Hushwood Aloft", "The Rooted Isle", "Owlholm", "Elderlight"],
  blossom: ["Petalholm", "Blushing Holm", "Cherrydrift", "The Pink Isle"], birch: ["Silverholm", "Paperleaf", "Goldenholm", "The Pale Isle"], glen: ["Toadstool Holm", "Glimmercap", "Moonspore Isle", "The Umbrella Isle"],
  heath: ["Wanderer's Isle", "Ravenholm", "The Quiet Isle", "Curlew Holm"], mesa: ["Redstep", "Emberholm", "The Broken Table", "Sunscar Isle"], marsh: ["Mirrormere", "Reedholm", "The Brimming Isle", "Frogmother's Isle"], coast: ["Gullholm", "Farewell Head", "Windward", "The Lookout Isle"],
};
const SMALL = ["Crumb", "Thimble", "Button", "Pennywhistle", "Dandelion", "Teacup", "Acorn", "Feather", "Bellflower", "Snail", "Lantern", "Sparrow"], TAILS = ["Rock", "Isle", "Holm", "Perch", "Rest"];
// The plan of the whole sky. at(i, n) gives a place for each of the great islands and how high it
// stands, from 0 to 1; whatever overlaps is pushed apart afterwards.
const PLANS = [
  { name: "The great stair", at: (i, n, r, a) => { const t = i / (n - 1), d = mix(330, 20, t), b = a + t * 7.4; return [cos(b) * d, sin(b) * d, t]; } },
  { name: "A ring in the sky", at: (i, n, r, a) => { if (i === n - 1) return [0, 0, 1]; const b = a + (i / (n - 1)) * TAU; return [cos(b) * 235, sin(b) * 235, 0.12 + 0.62 * abs(((i / (n - 1)) * 2 + 0.25) % 2 - 1)]; } },
  { name: "The long chain", at: (i, n, r, a) => { const t = i / (n - 1), u = mix(-350, 350, t), v = 150 * sin(t * 6.6) + r.range(-30, 30); return [cos(a) * u - sin(a) * v, sin(a) * u + cos(a) * v, t]; } },
  { name: "Two courts", at: (i, n, r, a) => { const k = i < n / 2 ? -1 : 1, m = i % ceil(n / 2), b = a + m * 1.7 + (k > 0 ? 0.8 : 0), d = m ? 125 : 0; return [cos(a) * 200 * k + cos(b) * d, sin(a) * 200 * k + sin(b) * d, k < 0 ? 0.05 + m * 0.13 : i === n - 1 ? 1 : 0.4 + m * 0.12]; } },
  { name: "The scattered isles", at: (i, n, r, a) => { const b = i * 2.39996 + a, d = 120 * sqrt(i + 0.3); return [cos(b) * d + r.range(-40, 40), sin(b) * d + r.range(-40, 40), i === n - 1 ? 1 : r.next() * 0.85]; } },
];
// How far inside its edge a point is: a stretched, ragged disc, with bites and wells taken out
function edge(q, x, z) {
  const dx = x - q.x, dz = z - q.z, u = (dx * q.c + dz * q.s) / q.long, v = (dz * q.c - dx * q.s) * q.long, n = q.n;
  let e = q.r - sqrt(u * u + v * v) + q.r * q.rag * n.fbm(x / (q.r * 0.95), z / (q.r * 0.95), 3) + min(3, q.r * 0.13) * n.fbm(x / 10, z / 10, 2);
  for (const o of q.gone) e = min(e, sqrt((x - o.x) ** 2 + (z - o.z) ** 2) - o.r + (o.rag || 0) * n.at(x / 9 + 5, z / 9)); return e;
}
// The outermost edge looking from the middle of q towards a point, and which way it faces there
function rim(q, x, z) { const l = sqrt((x - q.x) ** 2 + (z - q.z) ** 2) || 1, ux = (x - q.x) / l, uz = (z - q.z) / l; let d = q.r * 2.1; while (d > 0 && edge(q, q.x + ux * d, q.z + uz * d) < 0) d -= 0.5; return lip(q, q.x + ux * d, q.z + uz * d); }
function lip(q, x, z) { const E = 0.8, gx = edge(q, x + E, z) - edge(q, x - E, z), gz = edge(q, x, z + E) - edge(q, x, z - E), l = sqrt(gx * gx + gz * gz) || 1; return { x, z, nx: -gx / l, nz: -gz / l, q }; }
const HILL = {
  vale: (n, x, z) => 5 + 11 * n.fbm(x / 62, z / 62, 3), blossom: (n, x, z) => 8 + 26 * n.fbm(x / 58, z / 58, 2), deepwood: (n, x, z) => 7 + 20 * n.fbm(x / 60, z / 60, 4) + 6 * n.ridge(x / 50, z / 50, 3), birch: (n, x, z) => 7 + 20 * n.fbm(x / 56, z / 56, 4),
  glen: (n, x, z) => { const v = n.fbm(x / 42, z / 42, 3); return 6 + 34 * v * abs(v) * 1.7 + 8 * n.fbm(x / 80, z / 80, 2); }, heath: (n, x, z) => 6 + 13 * n.fbm(x / 50, z / 50, 4) + 8 * n.ridge(x / 70, z / 70, 3), marsh: (n, x, z) => 2.4 + 5 * n.fbm(x / 26, z / 26, 3), coast: (n, x, z) => 9 + 13 * n.fbm(x / 50, z / 50, 4),
  mesa: (n, x, z) => { const v = clamp(0.5 + n.fbm(x / 48, z / 48, 3) * 1.2, 0, 0.999) * 3.4, f = v - floor(v); return 7.5 * (floor(v) + smooth(0.68, 0.95, f)) + f * 1.6; }, peaks: (n, x, z, e, q) => { const k = clamp(e / (q.r * 0.86), 0, 1), v = n.ridge(x / 105, z / 105, 6); return 6 + 62 * v * sqrt(v) * k * (1.25 - 0.25 * k) + 15 * k * k; },
};
const top = (q, x, z, e) => q.y - 1.5 * smooth(5, 0, e) + (q.size === "stone" ? 0.55 * smooth(0, q.r, e) + 0.25 * q.n.fbm(x / 5, z / 5, 2) : smooth(0.5, q.r * 0.34 + 4, e) * HILL[q.kind](q.n, x, z, e, q) * q.hill + 0.9 * q.n.fbm(x / 15, z / 15, 3));
// Where its rock ends below: a cliff, then an upside-down mountain
const under = (q, x, z, e) => { const u = clamp(e / (q.r * 0.8), 0, 1.15), v = q.n.ridge(x / (q.r * 0.7) + 40, z / (q.r * 0.7), 4), y = q.y - 1.5 - q.cliff - q.deep * (0.3 * sqrt(u) + 0.7 * u) * (0.42 + 0.95 * v), o = q.room; if (!o) return y; const d = sqrt((x - o.x) ** 2 + (z - o.z) ** 2); return min(y, mix(o.y - 8, y, smooth(10, 26, d))); }; // always a floor to the room inside

// What stands on each kind of great island: [kind, variety, room it needs, name]
const SITES = {
  vale: [["village", 0, 29], ["burrow", 0, 9, "A burrow"], ["lodge", 1, 8, "The Beekeeper's"]], peaks: [["ruin", 0, 13, "The Hall Above the Clouds"], ["tower", 0, 7, "The Last Watchtower"], ["cave", 0, 12, "The Frozen Rooms"], ["spires", 0, 10, "The Sentinels"], ["pile", 0, 6]],
  deepwood: [["elder", 0, 13, "Grandmother of the Sky"], ["treehouse", 0, 6, "A treehouse"], ["treehouse", 1, 6, "A treehouse"], ["cave", 0, 12, "Rootcellar Cave"], ["pile", 1, 6]], blossom: [["hamlet", 0, 18], ["stones", 0, 12, "The Listening Stones"], ["treehouse", 1, 6, "A treehouse"], ["pile", 0, 6]],
  birch: [["ruin", 0, 13, "The Leaning Chapel"], ["burrow", 1, 9, "A burrow"], ["camp", 0, 7, "A camp"], ["treehouse", 0, 6, "A treehouse"], ["pile", 1, 6]], glen: [["lodge", 4, 8, "The Mushroom Picker's"], ["burrow", 0, 9, "A burrow"], ["cave", 2, 12, "Glowwater Cave"], ["stones", 0, 12, "The Fairy Court"], ["pile", 0, 6]],
  heath: [["stones", 0, 12, "The Ring of Nine"], ["ruin", 0, 13, "The Fallen Hall"], ["tower", 2, 7, "The Cloud Mill"], ["camp", 0, 7, "A camp"], ["pile", 1, 6]], mesa: [["arch", 1, 11, "Sunset Arch"], ["spires", 1, 10, "Red Chimneys"], ["cave", 1, 12, "Red Hollow"], ["camp", 0, 7, "A camp"], ["pile", 2, 6]],
  marsh: [["lodge", 2, 8, "The Fen Cottage"], ["ruin", 0, 13, "The Drowned Chapel"], ["camp", 0, 7, "A camp"], ["pile", 0, 6]], coast: [["tower", 1, 7, "The Cloud Light"], ["arch", 0, 11, "Gull Arch"], ["lodge", 1, 8, "The Keeper's Cottage"], ["camp", 0, 7, "A camp"], ["pile", 1, 6]],
};
const LONE = [["lodge", 3, 8, "The Hermit's Rock"], ["stones", 0, 10.5, "The Sky Altar"], ["ruin", 0, 12, "The Temple of the Winds"], ["tower", 2, 7, "The Lonely Mill"], ["tower", 0, 7, "The Far Tower"], ["burrow", 1, 8.5, "A burrow"], ["camp", 0, 7, "A camp"], ["treehouse", 0, 6, "A treehouse"], ["elder", 1, 12, "The Tree at the Edge"], ["arch", 0, 10, "The Keyhole"], ["cave", 0, 12, "The Bear's Pantry"], ["pile", 1, 6]];

function* chart(seed) {
  const r = stream(seed, "sky"), plan = r.pick(PLANS), a0 = r.next() * TAU, n = r.int(2) ? 9 : 8, isles = [], kinds = ["vale", ...r.shuffle(["deepwood", "blossom", "birch", "glen", "heath", "mesa", "marsh", "coast"]).slice(0, n - 2), "peaks"];
  if (r.next() < 0.7) { const k = 1 + r.int(n - 2); [kinds[0], kinds[k]] = [kinds[k], kinds[0]]; }
  const isle = (size, kind, x, z, y, R) => { const i = isles.length, t = r.next() * TAU, q = { i, size, kind, x, z, y, r: R, c: cos(t), s: sin(t), long: size === "stone" ? r.range(1, 1.15) : r.range(1, 1.3), rag: size === "great" ? r.range(0.45, 0.75) : size === "small" ? 0.42 : 0.3, n: new Noise(seed, "isle", i), gone: [], hill: size === "great" ? 1 : 0.42, links: [] }; isles.push(q); return q; };
  for (let i = 0; i < n; i++) { const [x, z, t] = plan.at(i, n, r, a0), kind = kinds[i]; isle("great", kind, x, z, mix(46, 86, t) + (i < n - 1 ? r.range(-5, 5) : 0), kind === "peaks" ? r.range(70, 78) : kind === "vale" ? r.range(68, 76) : r.range(48, 74)); }
  // Push apart what overlaps, and draw in whatever drifts too far from company
  const settleDown = (list, gap, apart) => { for (let t = 0; t < 160; t++) for (const a of list) { let near = 1e9, to = null; for (const b of isles) { if (a === b) continue; const d = far(a, b) || 1, w = (a.r * a.long + b.r * b.long) * 1.04 + gap; if (d < w) { const k = ((w - d) / d) * 0.3; a.x += (a.x - b.x) * k; a.z += (a.z - b.z) * k; } if (d - w < near) (near = d - w), (to = b); } if (near > apart) (a.x += (to.x - a.x) * 0.02), (a.z += (to.z - a.z) * 0.02); const l = sqrt(a.x * a.x + a.z * a.z), most = 462 - a.r * 1.3; if (l > most) (a.x *= most / l), (a.z *= most / l); } };
  const great = isles.slice(); settleDown(great, 16, 14);
  // Smaller islands in the gaps between, each about as high as its neighbours
  for (let t = 0; t < 900 && isles.length < n + 11; t++) {
    const a = r.pick(great), R = r.range(15, 25), g = r.next() * TAU, d = a.r * a.long * 1.05 + R * 1.2 + r.range(12, 34), x = a.x + cos(g) * d, z = a.z + sin(g) * d; if (x * x + z * z > 440 * 440 || isles.some((b) => far(b, { x, z }) < b.r * b.long * 1.08 + R * 1.25 + 11)) continue;
    const near = great.slice().sort((p, q) => far(p, { x, z }) - far(q, { x, z }))[1]; isle("small", r.next() < 0.5 ? a.kind === "peaks" ? "heath" : a.kind : r.pick(["birch", "blossom", "heath", "deepwood", "glen"]), x, z, mix(a.y, near.y, r.range(0.2, 0.7)) + r.range(-3, 9), R);
  }
  for (const q of isles) { q.cliff = q.size === "great" ? r.range(9, 13) : r.range(5.5, 8); q.deep = min(q.r * (q.size === "great" ? 0.72 : 1.05), q.y - 24 - q.cliff); if (q.size === "great" && r.next() < 0.45) { const g = r.next() * TAU, d = q.r * r.range(1.0, 1.2); q.gone.push({ x: q.x + cos(g) * d, z: q.z + sin(g) * d, r: q.r * r.range(0.4, 0.55), rag: 6 }); } }
  yield 0.02;
  // ---- Surprises. Which of them, and where, is different every time
  const secrets = r.shuffle(["heart", "well", "falls", "ship", "gate", "drums"]).slice(0, 5), clearIsle = (test) => r.shuffle(great.filter((q) => !q.secret && test(q)))[0], use = (kind, test) => { const q = secrets.includes(kind) && clearIsle(test); if (q) q.secret = kind; return q || null; };
  // A room in the heart of an island, with a hole in the turf above it and a mouth in the cliff
  const heart = use("heart", (q) => !["vale", "peaks", "marsh"].includes(q.kind) && q.deep > 26); let room = null;
  if (heart) { const g = r.next() * TAU, d = heart.r * 0.34, x = heart.x + cos(g) * d, z = heart.z + sin(g) * d; heart.room = room = { x, z, y: heart.y - 17, sx: x + cos(g + 2) * 3.5, sz: z + sin(g + 2) * 3.5 }; heart.gone.push({ x: room.sx, z: room.sz, r: 3.1 }); }
  // A hole clean through an island, with a gale in it
  const well = use("well", (q) => !["vale", "peaks", "marsh"].includes(q.kind) && q !== heart); if (well) { const g = r.next() * TAU, d = well.r * 0.3; well.well = { x: well.x + cos(g) * d, z: well.z + sin(g) * d, r: 7.5 }; well.gone.push({ ...well.well, rag: 2 }); }
  // ---- Who is joined to whom: the shortest way to reach everybody, and then some more
  const pairs = []; for (const a of isles) for (const b of isles) if (b.i > a.i && far(a, b) < (a.r + b.r) * 1.35 + 110) { const p = rim(a, b.x, b.z), q = rim(b, a.x, a.z), gap = far(p, q); pairs.push({ a, b, p, q, gap, dy: b.y - a.y, cost: gap + abs(b.y - a.y) * 0.9 }); }
  pairs.sort((u, v) => u.cost - v.cost); const root = isles.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i]; return i; }, links = [], join = (w, must) => { w.must = must; w.how = []; links.push(w); w.a.links.push(w); w.b.links.push(w); };
  for (const w of pairs) if (find(w.a.i) !== find(w.b.i)) (root[find(w.a.i)] = find(w.b.i)), join(w, true);
  for (const w of pairs) if (!links.includes(w) && w.gap < 66 && w.a.links.length < 5 && w.b.links.length < 5 && links.length < isles.length * 1.7) join(w, false);
  // ---- Stepping stones, near enough to jump. On the harder ones you catch the edge and climb.
  const free = (x, z, R, but) => isles.every((q) => but.includes(q) || abs(x - q.x) > q.r * 2 + R + 4 || abs(z - q.z) > q.r * 2 + R + 4 || edge(q, x, z) < -R - (q.size === "stone" ? 3 : 4.5));
  let drums = secrets.includes("drums"), stones = 0;
  for (const w of links) {
    const { a, b, p, q, gap, dy } = w; if (gap < 8.5 || gap > 62 || stones > 46 || (!w.must && r.next() < 0.3)) continue; w.roll = r.next(); if (gap < 30 && abs(dy) / gap < 0.32 && w.roll < 0.45) { w.span = true; continue; }
    const R0 = drums && abs(dy) > 5 && gap < 44 ? 2.5 : 3.1, near = R0 < 3 ? 2.6 : 3.4, m = max(1, Math.round((gap - near) / (2 * R0 + near))), g = (gap - m * 2 * R0) / (m + 1), rise = dy / (m + 1), bounce = R0 < 3 && abs(rise) > 0.8 && abs(rise) < 5; if (g > 4.7 || abs(rise) > (bounce ? 4.2 : 3.4)) continue;
    const line = [], ux = (q.x - p.x) / gap, uz = (q.z - p.z) / gap, bend = r.range(-1, 1) * min(7, gap * 0.16); let ok = true;
    for (let i = 0; i < m && ok; i++) { const d = g + R0 + i * (2 * R0 + g), u = d / gap, o = bend * sin(u * PI) + r.range(-0.6, 0.6), R = R0 * r.range(0.9, 1.12); const x = p.x + ux * d - uz * o, z = p.z + uz * d + ux * o; ok = free(x, z, R, [a, b]) && edge(a, x, z) < -R - 1.6 && edge(b, x, z) < -R - 1.6; line.push([x, z, mix(a.y, b.y, (i + 1) / (m + 1)) - 0.6 + (bounce ? 0 : r.range(-0.35, 0.35)), R]); }
    if (!ok) continue; w.stones = line.map(([x, z, y, R]) => { const o = isle("stone", (abs(y - a.y) < abs(y - b.y) ? a : b).kind, x, z, y, R); o.cliff = R * r.range(0.7, 1.1); o.deep = R * r.range(1.2, 2.2); o.way = w; return o; }); stones += m; w.how.push(bounce ? "drums" : "stones"); if (bounce) (w.drums = true), (drums = false);
  }
  // Lonely ones high above the rest, for whoever goes looking
  const perches = []; for (let t = 0; t < 300 && perches.length < 4; t++) { const a = r.pick(great), g = r.next() * TAU, d = a.r * a.long + r.range(16, 34), R = r.range(6.5, 9), x = a.x + cos(g) * d, z = a.z + sin(g) * d; if (x * x + z * z > 450 * 450 || !free(x, z, R, [])) continue; const o = isle("stone", a.kind === "peaks" ? "heath" : a.kind, x, z, a.y + r.range(14, 24), R); o.cliff = R * 0.8; o.deep = R * r.range(1.4, 2); o.perch = a; perches.push(o); }
  return { r, plan, isles, great, links, room, heart, well, secrets, perches, a0 };
}

// ---- One island's rock, as a single skin -----------------------------------------------------
function rock(q, col, seed) {
  const step = q.size === "great" ? 1.7 : q.size === "small" ? 1 : clamp(q.r * 0.14, 0.45, 0.9), R = q.size === "stone" ? q.r * 1.35 + 2 : q.r * 1.75 + 4, g = step, M = ceil((R * 2) / g) + 2, x0 = q.x - R, z0 = q.z - R, E = new Float32Array(M * M), T = new Float32Array(M * M), B = new Float32Array(M * M), n = q.n; let lo = 1e9, hi = -1e9, ax = 1e9, bx = -1e9, az = 1e9, bz = -1e9;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = x0 + i * g, z = z0 + j * g, k = j * M + i, e = (E[k] = edge(q, x, z)); T[k] = e > -4 ? col.field(x, z) : q.y - 1.5; B[k] = min(T[k] - 1.2, under(q, x, z, e)); if (e > -1.5) (lo = min(lo, B[k])), (hi = max(hi, T[k])), (ax = min(ax, x)), (bx = max(bx, x)), (az = min(az, z)), (bz = max(bz, z)); }
  const big = q.size === "great" ? 1 : q.size === "small" ? 0.6 : 0.24, a1 = 8.5 * big + 1.2, a2 = 2.6 * big + 0.8, amp = 1.7 * big + 0.12, bed = 5.2 * big + 0.9, sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
  const skin = (X, Y, Z) => {
    const x = X + q.x, y = Y + q.y, z = Z + q.z, u = clamp((x - x0) / g, 0, M - 1.001), v = clamp((z - z0) / g, 0, M - 1.001), i = floor(u), j = floor(v), k = j * M + i, p = u - i, s = v - j, w0 = (1 - p) * (1 - s), w1 = p * (1 - s), w2 = (1 - p) * s, w3 = p * s, e = E[k] * w0 + E[k + 1] * w1 + E[k + M] * w2 + E[k + M + 1] * w3, t = T[k] * w0 + T[k + 1] * w1 + T[k + M] * w2 + T[k + M + 1] * w3, b = B[k] * w0 + B[k + 1] * w1 + B[k + M] * w2 + B[k + M + 1] * w3;
    const side = -(e + 0.6), low = (b - y) * 0.62, lid = y - t + 0.14 + 0.5 * smooth(0.3, 1.5, e), rough = max(side, low, lid) < amp * 3 && lid > -90 ? 1 : 0; let w = 0;
    // Beds of rock stand out and fall back; big faces swell between them
    if (rough) { const fade = smooth(0, 2.2 * big + 0.5, -lid), a = n.at3(x / a1, y / (a1 * 0.7), z / a1), c = n.at3(x / a2 + 7, y / a2, z / a2), f = (y + a * bed * 0.5) / bed, h = f - floor(f); w = fade * (amp * 0.8 * a + amp * 0.34 * c + amp * 0.62 * (abs(h - 0.5) * 2 - 0.55)); }
    return sm(sm(side + w, low + w * 0.8, 3 * big + 0.3), lid, 0.12);
  };
  const s = new Sculpt("under" + q.i); s.amp = amp * 1.6; s.v = [{ f: skin, k: 0.01, cut: false, mat: 0, c: null }];
  if (q.room) { const o = q.room, x = o.x - q.x, y = o.y - q.y, z = o.z - q.z, way = rim(q, o.x * 2 - q.x, o.z * 2 - q.z), mx = way.x + way.nx * 6 - q.x, mz = way.z + way.nz * 6 - q.z; o.mouth = way; const hall = (a, b, c) => { const p = (a - x) / 8, r = (b - y - 1.5) / 6, t = (c - z) / 7.4, l = sqrt(p * p + r * r + t * t); return max((l - 1) * 6, y - b); }, bore = (ax, ay, az, bx, by, bz, w) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz; return (a, b, c) => { const t = clamp(((a - ax) * dx + (b - ay) * dy + (c - az) * dz) / l2, 0, 1); return sqrt((a - ax - dx * t) ** 2 + (b - ay - dy * t) ** 2 + (c - az - dz * t) ** 2) - w; }; }; s.cut(hall, 1.2).cut(bore(o.sx - q.x, y + 4, o.sz - q.z, o.sx - q.x, y + 30, o.sz - q.z, 2.5), 1).cut(bore(x, y + 2.7, z, mx, y + 2.7, mz, 2.6), 1); lo = min(lo, o.y - 5); }
  for (const o of q.nooks || []) s.cut((X, Y, Z) => { const a = X + q.x - o.x, c = Z + q.z - o.z, x = abs(a * o.nz - c * o.nx), y = Y + q.y - o.y, z = a * o.nx + c * o.nz; return min(max(x - 1.75, abs(y - 0.8) - 1.25, -4.5 - z), max(x - 3.5, abs(y - 1.7) - 1.75, -0.9 - z)); }, 0.3);
  const { pos, idx } = s.mesh([ax - q.x - 2.5 * big - 1, lo - q.y - amp * 2 - 1, az - q.z - 2.5 * big - 1, bx - q.x + 2.5 * big + 1, hi - q.y + 0.6, bz - q.z + 2.5 * big + 1], step);
  // Nobody ever sees the skin just under the turf: leave it out
  const at = (x, z) => { const u = clamp((x + q.x - x0) / g, 0, M - 1.001), v = clamp((z + q.z - z0) / g, 0, M - 1.001), k = floor(v + 0.5) * M + floor(u + 0.5); return [E[k], T[k] - q.y]; }, count = pos.length / 3, hid = new Uint8Array(count), id = new Int32Array(count).fill(-1), P = [], I = [];
  for (let i = 0; i < count; i++) { const [e, t] = at(pos[i * 3], pos[i * 3 + 2]); if (e > 1.9 + step && pos[i * 3 + 1] > t - 1.1 - step * 0.5) hid[i] = 1; }
  for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]]; if (t.every((k) => hid[k])) continue; for (const k of t) { if (id[k] < 0) (id[k] = P.length / 3), P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); I.push(id[k]); } }
  const nor = normals(P, I), m = P.length / 3, colr = new Float32Array(m * 3), mat = new Float32Array(m), red = q.kind === "mesa", r = stream(seed, "stone", q.i), base = red ? C.red : tint(r.pick([C.rock, C.rock, C.pale]), r.range(0.82, 0.98)), turf = red ? tint(C.red, 1.1) : C.turf;
  for (let i = 0; i < m; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2], [, t] = at(x, z), green = b > 0.66 && y < t + 0.4 && (!q.room || y > q.room.y - q.y + 6 || y < q.room.y - q.y - 2); let ao = 1;
    for (const [h, k] of [[1.4 * big + 0.3, 0.42], [4.5 * big + 0.6, 0.4]]) ao -= k * clamp(1 - s.d(x + a * h, y + b * h, z + c * h) / h, 0, 1);
    const band = 0.9 + 0.2 * n.at3(x / 40 + 3, (y + q.y) / (2.2 * big + 0.5), z / 40), k = max(0.18, ao) * (green ? 1 : band), o = green ? turf : base; colr[i * 3] = o[0] * k; colr[i * 3 + 1] = o[1] * k; colr[i * 3 + 2] = o[2] * k; mat[i] = green ? MAT.turf : MAT.rock;
  }
  q.mesh = { pos: Float32Array.from(P), nor, col: colr, mat, idx: Uint32Array.from(I) }; q.shape = new Shape(q.mesh.pos, q.mesh.idx); q.body = col.add(q.shape, q.x, q.y, q.z);
}

export function* growSky(seed) {
  seed = String(seed); const plan = yield* chart(seed), { isles, great, links, room, well, secrets, perches } = plan, r = stream(seed, "world"), mood0 = MOODS[[0, 0, 0, 1, 1, 1, 2, 2, 2, 4, 3][r.int(11)]], mood = { ...mood0, ground: mood0.night ? 0x31425e : 0xb9b4ae }, small = isles.filter((q) => q.size === "small");
  const h = new Float32Array(N * N).fill(-1), brink = new Float32Array(N * N).fill(-50), wet = new Float32Array(N * N), path = new Float32Array(N * N), biome = new Uint8Array(N * N), own = new Int16Array(N * N).fill(-1), base = new Float32Array(N * N).fill(1e4), n = new Noise(seed, "plants");
  // ---- Regions: every great and small island is one; stones belong to the nearest
  const regions = [], used = new Set(), pickName = (list) => { const t = r.pick(list.filter((t) => !used.has(t))); used.add(t); return t; };
  for (const q of [...great, ...small]) { q.region = regions.length; q.name = q.size === "great" ? pickName(NAMES[q.kind]) : `${pickName(SMALL)} ${r.pick(TAILS)}`; regions.push({ i: q.region, kind: q.kind, x: q.x, z: q.z, name: q.name, small: q.size === "small" }); }
  const around = (q, R, fn) => { for (let j = max(0, ceil((q.z - R + HALF) / S)); j <= min(N - 1, (q.z + R + HALF) / S); j++) for (let i = max(0, ceil((q.x - R + HALF) / S)); i <= min(N - 1, (q.x + R + HALF) / S); i++) fn(j * N + i, i * S - HALF, j * S - HALF); };
  for (const q of isles) around(q, q.size === "stone" ? q.r * 1.3 + 24 : q.r * 1.75 + 24, (k, x, z) => { const e = edge(q, x, z); if (e > brink[k] && e > -24) (brink[k] = e), (own[k] = q.i), (h[k] = top(q, x, z, e)); });
  for (let k = 0; k < N * N; k++) { const x = (k % N) * S - HALF, z = floor(k / N) * S - HALF, q = own[k] >= 0 ? isles[own[k]] : null; if (q?.region != null) { biome[k] = q.region; continue; } let d = 1e9; for (const g of regions) { const o = isles[g.i], e = far(g, { x, z }) - o.r; if (e < d && (!q || g.kind === q.kind || e < 60)) (d = e), (biome[k] = g.i); } }
  yield 0.08;
  yield* (function* () { for (const p of erode(h, stream(seed, "rain"))) yield 0.08 + (p - 0.36) * 0.4; })();
  for (let t = 0; t < 5; t++) for (let k = N + 1; k < N * N - N - 1; k++) { if (brink[k] < -8) continue; const near = (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) * 0.17 + (h[k - N - 1] + h[k - N + 1] + h[k + N - 1] + h[k + N + 1]) * 0.08, d = h[k] - near; if (d > 0.55) h[k] = near + 0.55 + (d - 0.55) * 0.12; else if (d < -0.8) h[k] = near - 0.8 + (d + 0.8) * 0.2; }
  for (let k = 0; k < N * N; k++) { const q = isles[own[k]]; if (q && (q.size === "stone" || brink[k] < 3)) { const y = top(q, (k % N) * S - HALF, floor(k / N) * S - HALF, brink[k]); h[k] = q.size === "stone" ? y : mix(y, h[k], smooth(-1, 3, brink[k])); } }
  const flat = new SkyCollider(h, brink), height = (x, z) => flat.field(x, z), over = (x, z) => flat.over(x, z);
  // ---- Ponds, each spilling over the edge
  const ponds = [], falls = [], wants = r.shuffle(great.filter((q) => ["marsh", "vale", "blossom", "glen", "heath", "deepwood", "birch", "coast"].includes(q.kind))).sort((a, b) => (b.kind === "marsh") - (a.kind === "marsh")).slice(0, 4);
  for (const q of wants) {
    let best = null, score = -1e9; const R = q.kind === "marsh" ? 17 : r.range(9, 13); for (let t = 0; t < 90; t++) { const x = q.x + r.range(-1, 1) * q.r, z = q.z + r.range(-1, 1) * q.r, e = edge(q, x, z); if (e < R + 4 || e > R + 22) continue; const v = -abs(height(x, z) - q.y) - abs(e - R - 9) * 0.3; if (v > score) (score = v), (best = { x, z }); } if (!best) continue;
    const p = lip(q, best.x, best.z); let x = best.x, z = best.z; for (let d = 0; d < 80 && edge(q, x, z) > 0; d += 0.5) (x += p.nx * 0.5), (z += p.nz * 0.5); const e = lip(q, x, z), L = q.y - 1.35, len = far(best, e); if (links.some((w) => (w.a === q && far(w.p, e) < 9) || (w.b === q && far(w.q, e) < 9))) continue;
    around(q, q.r * 1.75, (k, x, z) => {
      if (brink[k] < -5 || own[k] !== q.i) return; const d = far({ x, z }, best) + 4 * n.fbm(x / 13, z / 13, 2), u = clamp(((x - best.x) * (e.x - best.x) + (z - best.z) * (e.z - best.z)) / (len * len), 0, 1.4), c = sqrt((x - best.x - (e.x - best.x) * u) ** 2 + (z - best.z - (e.z - best.z) * u) ** 2);
      if (d < R + 16) h[k] = d < R ? min(h[k], L - 0.35 - 3 * smooth(R, R * 0.45, d)) : clamp(h[k], L + 0.35, L + 0.4 + (d - R) * 0.55);
      if (c < 12 && d >= R - 2) h[k] = c < 1.9 ? min(h[k], L - 0.62) : clamp(h[k], c < 6 ? L + 0.35 : h[k], L + 0.5 + (c - 1.9) * 0.6); if ((d < R + 2.5 || c < 2.6) && h[k] < L + 0.6) wet[k] = L;
    });
    ponds.push({ x: best.x, z: best.z, r: R, y: L, q }); falls.push({ x: e.x, z: e.z, y: L, nx: e.nx, nz: e.nz, w: 3.2 });
  }
  yield 0.26;
  // ---- Where landmarks stand
  const sites = [], pick = (q, [kind, v, R, label]) => {
    const s = stream(seed, "site", q.i, kind, sites.length); let best = null, score = -1e9;
    for (let t = 0; t < 260; t++) { const x = q.x + s.range(-1.2, 1.2) * q.r, z = q.z + s.range(-1.2, 1.2) * q.r, e = edge(q, x, z), more = q.size === "small" ? 1.2 : 4; if (e < R + more || ponds.some((p) => far(p, { x, z }) < p.r + R + 5) || falls.some((p) => far(p, { x, z }) < R + 5)) continue; const gap = min(...sites.map((o) => far(o, { x, z }) - o.r - R), 60); if (gap < 5) continue; const y = height(x, z); let tilt = 0; for (let a = 0; a < 6; a++) tilt = max(tilt, abs(height(x + cos(a) * R, z + sin(a) * R) - y)); const w = -(tilt / R) * 24 + min(gap, 40) * 0.1 + (["tower", "ruin", "stones"].includes(kind) ? y * 0.35 : 0) + s.next() * 3; if (w > score) (score = w), (best = { x, z }); }
    if (!best) return null; let y = 0; for (let a = 0; a < 12; a++) y += height(best.x + cos(a * 0.5236) * R * 0.6, best.z + sin(a * 0.5236) * R * 0.6) / 12;
    const k = 1.7; around(best, R * k, (i, x, z) => { if (own[i] === q.i && wet[i] < 0.05) h[i] = mix(h[i], y, smooth(R * k, R, far(best, { x, z })) * smooth(-1, 5, brink[i])); }); const o = { id: kind + sites.length, kind, v, r: R, label, ...best, y, region: q.region, q, yaw: s.next() * TAU }; sites.push(o); return o;
  };
  for (const q of great) for (const w of SITES[q.kind]) pick(q, w);
  const lone = r.shuffle(LONE.slice()); for (const q of small) { const w = lone.find((w) => w[2] < q.r * 0.86) || LONE[11]; lone.splice(lone.indexOf(w), 1); lone.push(w); if (!pick(q, w)) pick(q, LONE[11]); }
  // ---- Trails from every way in to whatever there is to see
  const tread = (q, a, b) => { const L = far(a, b), m = ceil(L / 2), o = r.range(-1, 1) * L * 0.16; let y0 = null; for (let i = 0; i <= m; i++) { const u = i / m, s = o * 4 * u * (1 - u) + 3 * n.at(u * L / 14, a.x), x = mix(a.x, b.x, u) - ((b.z - a.z) / L) * s, z = mix(a.z, b.z, u) + ((b.x - a.x) / L) * s; if (edge(q, x, z) < 0.6 || ponds.some((p) => p.q === q && far(p, { x, z }) < p.r + 3)) { y0 = null; continue; } const y = height(x, z); y0 = y0 == null ? y : mix(y0, y, 0.5); around({ x, z }, 5, (k, X, Z) => { const w = smooth(3.9, 0.9, far({ x, z }, { x: X, z: Z })); if (w > path[k] && own[k] === q.i && wet[k] < 0.05) (h[k] = mix(h[k], y0, (w - path[k]) * 0.5)), (path[k] = w); }); } };
  for (const q of [...great, ...small]) { const here = sites.filter((s) => s.q === q), ends = links.filter((w) => w.a === q || w.b === q).map((w) => (w.a === q ? w.p : w.q)).map((p) => ({ x: p.x - p.nx * 2.2, z: p.z - p.nz * 2.2 })); for (const e of ends) { const to = here.slice().sort((a, b) => far(a, e) - far(b, e))[0]; if (to) tread(q, e, to); } for (let i = 1; i < here.length; i++) tread(q, here[i], here.slice(0, i).sort((a, b) => far(a, here[i]) - far(b, here[i]))[0]); }
  yield 0.3;
  const rims = (q, m) => Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU + q.i, p = rim(q, q.x + cos(a) * 100, q.z + sin(a) * 100); p.y = height(p.x, p.z); return p; });
  // Ledges under the edges, with hollows behind them. Chosen now, so that the rock can make room.
  const hung = [], ledges = stream(seed, "ledges"); for (const q of [...great, ...small]) { q.nooks = []; if (q.room) q.mouth = rim(q, q.room.x * 2 - q.x, q.room.z * 2 - q.z); for (const p of ledges.shuffle(rims(q, q.size === "great" ? 40 : 16))) { if (q.nooks.length >= (q.size === "great" ? 4 : 1)) break; if (edge(q, p.x - p.nx * 7, p.z - p.nz * 7) < 4 || hung.some((o) => far(o, p) < 11.5) || falls.some((o) => far(o, p) < 10) || (q.mouth && far(q.mouth, p) < 9) || links.some((w) => far(w.p, p) < 7.5 || far(w.q, p) < 7.5)) continue; hung.push(p); q.nooks.push({ x: p.x + p.nx * 0.9, y: p.y - 5.45, z: p.z + p.nz * 0.9, yaw: Math.atan2(p.nx, p.nz), nx: p.nx, nz: p.nz }); } }
  // ---- The rock beneath
  const col = new SkyCollider(h, brink); let done = 0; for (const q of isles) { rock(q, col, seed); if (q.size !== "stone" || done % 6 === 0) yield 0.3 + (done / isles.length) * 0.26; done++; }
  for (const q of isles) around(q, q.r * 1.75, (k, x, z) => { if (own[k] === q.i && brink[k] > -1) base[k] = under(q, x, z, max(0, brink[k])); });
  // ---- One of each thing
  const kit = {}, kinds = Object.keys(MAKE).filter((k) => !["isle", "bridge", "wreck", "palm", "jetty"].includes(k)), all = [...kinds, ...Object.keys(MORE)]; done = 0;
  for (const kind of all) { kit[kind] = []; for (let v = 0; v < (VARIETY[kind] || EACH[kind] || (kind === "tower" ? 3 : 1)); v++) { const q = MORE[kind] ? makeMore(kind, seed, v) : make(kind, seed, v); q.id = kind + v; if (!q.soft) { const y = q.mesh.pos; q.shape = new Shape(y, q.mesh.idx, q.bounce ? (i, ny) => q.bounce(y[i * 3 + 1], ny, y[i * 3], y[i * 3 + 2]) : null); } kit[kind].push(q); } yield 0.56 + (++done / all.length) * 0.34; }
  const things = [], spots = [], lights = [], anchors = [], spins = [], places = [], items = [], ropes = [], updrafts = [], surprises = [], goods = stream(seed, "goods"), turn = (q, p) => { const c = Math.cos(q.yaw), s = Math.sin(q.yaw); return { x: q.x + (p.x * c + p.z * s) * q.s, y: q.y + p.y * q.s, z: q.z + (p.z * c - p.x * s) * q.s }; };
  const lay = (k, x, y, z, yaw = 0, s = 1, at = null) => {
    const q = { k, x, y, z, yaw, s, at }; things.push(q); if (k.shape) q.body = col.add(k.shape, x, y, z, yaw, s);
    for (const p of k.spots) spots.push({ ...turn(q, p), kind: p.kind, yaw: yaw + p.yaw, at: at?.label || null, owner: k.kind }); for (const p of k.lights) lights.push({ ...turn(q, p), c: p.c, r: p.r * s }); for (const p of k.anchor || []) anchors.push({ ...turn(q, p), q, kind: k.kind }); if (k.spin) spins.push({ mesh: k.spin.mesh, ...turn(q, k.spin), yaw });
    for (const p of k.doors || []) items.push({ id: items.length, kind: "door", ...turn(q, p), yaw, s: p.s || 1, open: goods.next() < 0.35 ? (goods.next() < 0.5 ? 1 : -1) : 0 });
    for (const p of k.climb || []) { const [a, b] = [p.a, p.b].map(([x, y, z]) => turn(q, { x, y, z })); ropes.push({ a: xyz(a), b: xyz(b), sag: 0, steep: true, fast: true, bare: true, face: [Math.sin(yaw + p.face), Math.cos(yaw + p.face)] }); }
    if (k.ladder) { const a = turn(q, { x: k.ladder.x, z: k.ladder.z, y: k.ladder.y1 }), y0 = height(a.x, a.z) + 0.3; ropes.push({ a: { x: a.x, y: y0, z: a.z }, b: a, sag: 0, steep: true }); } return q;
  };
  const put = (kind, v, ...rest) => { const list = kit[kind]; return lay(list[((v % list.length) + list.length) % list.length], ...rest); };
  const drop = (kind, x, z, yaw, y = height(x, z)) => items.push({ id: items.length, kind, x, y, z, yaw }), on = (x, z, m = 1.5) => over(x, z) > m && wet[idx(x, z)] < 0.05, litter = (q, d, m) => { for (let i = 0; i < m; i++) { const a = r.next() * 6.28, e = d * r.range(0.8, 1.15), x = q.x + cos(a) * e, z = q.z + sin(a) * e; if (on(x, z) && !col.touches(x, height(x, z) + 0.75, z, 0.62)) drop(r.pick(["crate", "barrel", "basket"]), x, z, r.next() * 6); } };
  for (const q of small) places.push({ name: q.name, x: q.x, y: q.y, z: q.z, kind: "small" });
  for (const q of sites) {
    const { x, y, z, yaw } = q, at = (a, d) => [x + sin(a) * d, z + cos(a) * d]; if (q.label && !q.label.startsWith("A ")) { const o = places.find((p) => p.kind === "small" && far(p, q) < 24); if (o) places.splice(places.indexOf(o), 1); places.push({ name: q.label, x, y, z, kind: q.kind }); }
    if (q.kind === "village" || q.kind === "hamlet") {
      const big = q.kind === "village", count = big ? 7 : 4, R = big ? 20 : 11.5; if (big) (q.label = q.q.name + " Village"), places.push({ name: q.label, x, y, z, kind: "village" }); else q.label = q.q.name + " Hamlet";
      for (let i = 0; i < count; i++) { const a = yaw + (i / count) * TAU + r.range(-0.12, 0.12), [u, v] = at(a, R + r.range(-1.5, 2.4)); if (over(u, v) > 5) put("cottage", i, u, height(u, v), v, a + PI + r.range(-0.35, 0.35), 1, q); }
      put(big ? "well" : "post", 0, x, y, z, 0, 1, q); if (big) { for (let i = 0; i < 3; i++) { const a = yaw + 0.5 + i * 2.1, [u, v] = at(a, 7.5); put("stall", 0, u, y, v, a + PI, 1, q); } const [u, v] = at(yaw + 1.6, 11); put("cart", 0, u, y, v, r.next() * 6, 1, q); }
      for (let i = 0; i < (big ? 6 : 2); i++) { const [u, v] = at(yaw + 0.45 + (i / (big ? 6 : 2)) * TAU, R * 0.62); put("post", 0, u, height(u, v), v, r.next() * 6, 1, q); }
      for (let i = 0; i < (big ? 14 : 5); i++) { const a = r.next() * 6.28, [u, v] = at(a, R * r.range(1.42, 1.62)); if (on(u, v, 2.4) && path[idx(u, v)] < 0.2) put("fence", 0, u, height(u, v), v, a, 1); }
      for (let i = 0; i < 3; i++) { const [u, v] = at(r.next() * 6.28, R * 1.35); if (on(u, v, 3) && !col.touches(u, height(u, v) + 1, v, 2)) put("hay", i, u, height(u, v), v, r.next() * 6, 1, q); } litter(q, R * 0.75, big ? 6 : 3);
    } else if (q.kind === "camp") { put("tent", 0, x, y, z, yaw, 1, q); const [u, v] = at(yaw + 2.2, 5); put("tent", 0, u, height(u, v), v, yaw - 0.8, 1, q); litter(q, 5.6, 4); }
    else if (q.kind === "lodge") { put("cottage", q.v, x, y, z, yaw, 1, q); litter(q, 7.2, 2); }
    else { put(q.kind, q.v, x, y, z, yaw, q.kind === "pile" ? r.range(0.85, 1.2) : q.kind === "cave" ? 0.84 : q.kind === "elder" && q.q.size === "small" ? 0.72 : ["stones", "ruin"].includes(q.kind) && q.q.size === "small" ? 0.9 : 1, q); if (["tower", "ruin", "burrow"].includes(q.kind)) litter(q, q.r * 0.95, 3); }
  }
  for (const q of [...great, ...small]) for (const o of q.nooks) put("nook", q.kind === "mesa" ? 3 : r.int(3), o.x, o.y, o.z, o.yaw, 1);
  // ---- Bridges
  const hold = (p, d = 0.4) => { const x = p.x - p.nx * d, z = p.z - p.nz * d; return { x, y: height(x, z), z }; };
  for (const w of links) if (w.span) { const a = hold(w.p, 0.9), b = hold(w.q, 0.9), k = slung(stream(seed, "span", w.a.i, w.b.i), a, b); k.shape = new Shape(k.mesh.pos, k.mesh.idx); let ok = true; const L = far(a, b); for (let d = 2.5; d < L - 2.5; d += 1) { const u = d / L, y = mix(a.y, b.y, u) - 4 * min(2.2, L * 0.05) * u * (1 - u); if (col.touches(mix(a.x, b.x, u), y + 1.1, mix(a.z, b.z, u), 0.8)) ok = false; } if (!ok) continue; lay(k, a.x, a.y, a.z, k.yaw); w.how.push("bridge"); }
  // ---- Surprises
  const wonder = (kind, name, x, y, z) => (surprises.push({ kind, name, x, y, z }), places.push({ name, x, y, z, kind: "secret" }));
  if (room) { const q = plan.heart, o = room, y = o.y; for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4, x = o.x + cos(a) * 6, z = o.z + sin(a) * 5.4, g = col.ray(x, y + 2, z, 0, -1, 0, 5); if (g) put("glowcaps", 0, x, g.y, z, a * 3, 1.1); } for (const a of [0.9, 2.3, 3.8, 5.4]) spots.push({ x: o.x + cos(a) * 5.2, y: y + 0.4, z: o.z + sin(a) * 4.8, kind: "heart of the island", yaw: a, at: null, owner: "heart" }); updrafts.push({ x: o.sx, z: o.sz, y: y + 0.5, r: 2.3, h: q.y + 9 }); put("boulder", 1, o.x - cos(1.6) * 5, y - 0.2, o.z - sin(1.6) * 4.6, 1, 0.8); wonder("heart", "The Heart of " + q.name, o.x, y, o.z); }
  if (well) { const o = well.well; updrafts.push({ x: o.x, z: o.z, y: 26, r: 5.2, h: well.y + 46, gale: true }); wonder("well", "The Well of Winds", o.x, well.y, o.z); }
  for (const w of links) if (w.drums) { const list = w.b.y > w.a.y ? w.stones : w.stones.slice().reverse(); list.forEach((o, i) => put("toadstool", i, o.x, height(o.x, o.z) - 0.1, o.z, r.next() * 6, 1)); const lo = w.b.y > w.a.y ? w.p : w.q, e = hold(lo, 3); put("toadstool", 0, e.x, e.y - 0.1, e.z, 0, 1); const m = list[list.length >> 1]; wonder("drums", "The Drumming Steps", m.x, m.y, m.z); }
  const free = falls.filter((f) => !well || far(f, well.well) > 30); if (free.length && secrets.includes("falls")) { const f = r.pick(free); f.up = true; updrafts.push({ x: f.x + f.nx * 4.6, z: f.z + f.nz * 4.6, y: 20, r: 3.4, h: f.y + 17, gale: true }); wonder("falls", "The Falls That Fall Up", f.x, f.y, f.z); }
  if (secrets.includes("ship")) for (const p of r.shuffle(great.flatMap((q) => rims(q, 10)))) { const x = p.x + p.nx * 13, z = p.z + p.nz * 13, y = p.y + 2.5; if (over(x, z) > -11 || [-7, 0, 7].some((d) => over(x - p.nz * d, z + p.nx * d) > -7 || col.touches(x - p.nz * d, y + 4, z + p.nx * d, 6)) || falls.some((f) => far(f, p) < 14)) continue; put("skyship", 0, x, y, z, Math.atan2(-p.nz, p.nx), 1, { label: "a ship in the sky" }); wonder("ship", r.pick(["The Becalmed", "The Late Swallow", "The Patient Wind"]), x, y, z); break; }
  // Lonely perches: one has a doorway on it, the others a nest or a stand of rock
  perches.forEach((q, i) => { const y = height(q.x, q.z); if (i === 0 && secrets.includes("gate")) { put("gate", 0, q.x, y, q.z, r.next() * 6, 1); wonder("gate", "The Door to Nowhere", q.x, y, q.z); } else if (i % 2) put("nest", 0, q.x, y - 0.1, q.z, 0, 1.1); else put("pile", i, q.x, y, q.z, r.next() * 6, 0.62); });
  // ---- Rising air. A column of it beside an edge must have nothing in its way.
  const flue = (x, z, y0, y1, w = 1.9) => { for (let y = y0 + 1.5; y < y1; y += 2.6) if (col.touches(x, y, z, w)) return false; return true; }, standing = (x, z) => { const y = height(x, z); return on(x, z, 1.2) && col.slope(x, z)[1] > 0.8 && !col.touches(x, y + 1, z, 0.7) && col.clear(x, y + 1, z, x, y + 7, z) ? { x, y, z } : null; };
  // Where the wind sets people down: up a clear column, then over the edge onto level ground
  const havens = []; for (const q of [...great, ...small]) { let m = 0; for (const p of rims(q, q.size === "great" ? 22 : 10)) { if (m >= (q.size === "great" ? 7 : 3) || havens.some((o) => far(o, p) < 22)) continue; const x = p.x + p.nx * 5.5, z = p.z + p.nz * 5.5; if (over(x, z) > -3.6 || falls.some((f) => far(f, p) < 9)) continue; const to = [4, 6, 8.5, 11].map((d) => standing(p.x - p.nx * d, p.z - p.nz * d)).find((o) => o && AROUND.every(([a, b]) => col.slope(o.x + a, o.z + b)[1] > 0.93)); if (!to || !flue(x, z, 4, p.y + 8, 2) || !col.clear(x, to.y + 4.5, z, to.x, to.y + 4.5, to.z)) continue; havens.push({ x, z, y: to.y, to, q }); m++; } }
  const lift = (x, z, y, h) => updrafts.every((u) => far(u, { x, z }) > 7) && updrafts.push({ x, z, y, r: 3.4, h });
  // From the lower of two islands, high enough to glide across
  const lane = (w, from, p, to) => { const need = to.y + 7 + (w.gap + 12) / 5.5; for (const o of [0, 5, -5, 10, -10, 16, -16, 24, -24, 34, -34]) { const e = rim(from, p.x - p.nz * o, p.z + p.nx * o), y = height(e.x, e.z); for (const d of [4.6, -5]) { const x = e.x + e.nx * d, z = e.z + e.nz * d; if (d > 0 ? over(x, z) > -3 : !standing(x, z)) continue; const y0 = d > 0 ? y - 16 : height(x, z); if (!flue(x, z, y0, need, 1.7)) continue; if (!lift(x, z, y0, need) && !updrafts.some((u) => far(u, { x, z }) < 7 && u.h >= need - 3)) continue; return true; } } return false; };
  for (const w of links) { const solid = w.how.includes("stones") || w.how.includes("bridge"), up = w.dy >= 0 ? [w.a, w.p, w.b] : [w.b, w.q, w.a]; if (!solid || w.dy * w.dy > 60 || w.how.includes("drums")) { if (lane(w, ...up)) w.how.push("wind"); } if (!solid && abs(w.dy) < w.gap / 6 + 3 && lane(w, up[2], w.dy >= 0 ? w.q : w.p, up[0])) w.how.push("wind back"); }
  perches.forEach((q) => { const p = rim(q.perch, q.x, q.z), w = { gap: far(p, q), how: [] }; lane(w, q.perch, p, q); });
  yield 0.91;
  // ---- Ropes from edge to edge. Two ways, always.
  const steps = isles.filter((q) => q.way), strung = [], clearRope = (a, b, sag) => { let p = null; for (let i = 0; i <= 24; i++) { const q = ropeAt({ a, b, sag }, mix(0.05, 0.95, i / 24)); if (steps.some((o) => q.y > o.y - 3 && q.y < o.y + 6.5 && far(o, q) < o.r + 2.2)) return false; // it would catch whoever jumps there
      if (over(q.x, q.z) > 0 && q.y - 2.1 < height(q.x, q.z) + 0.3 && q.y > height(q.x, q.z) - 3) return false; if (p && (!col.clear(p.x, p.y, p.z, q.x, q.y, q.z) || !col.clear(p.x, p.y - 1.2, p.z, q.x, q.y - 1.2, q.z))) return false; p = q; } return true; };
  const mast = (q, x, z, face) => { const y = height(x, z); return on(x, z, 0.9) && col.slope(x, z)[1] > 0.82 && !col.touches(x, y + 1.6, z, 1.0) ? { x, y: y + 2.6, z, isle: q, mast: { x, y, z, yaw: face } } : null; };
  const tie = (a, b) => { const L = hypot(a.x - b.x, a.y - b.y, a.z - b.z), sag = clamp(L * 0.045, 0.6, 5); if (L < 16 || L > 170 || abs(a.y - b.y) / max(1, far(a, b)) > 0.85 || !clearRope(a, b, sag)) return false; for (const p of [a, b]) if (p.mast) { put("mast", 0, p.mast.x, p.mast.y, p.mast.z, p.mast.yaw, 1); p.mast = null; } ropes.push({ a: xyz(a), b: xyz(b), sag, from: a.isle?.i, to: b.isle?.i }); strung.push(a, b); return true; };
  const byEdge = (q, p, d, o) => { const e = rim(q, p.x - p.nz * o, p.z + p.nx * o); return mast(q, e.x - e.nx * d, e.z - e.nz * d, Math.atan2(e.nx, e.nz) + PI); }, tried = [0, 6, -6, 11, -11, 17, -17, 24, -24];
  const rope = (w) => { for (const o of tried) for (const d of [1.7, 2.8]) { const a = byEdge(w.a, w.p, d, o); if (!a) continue; for (const o2 of tried) { const b = byEdge(w.b, w.q, d, o2); if (b && tie(a, b)) return true; } } return false; };
  for (const w of links) if (w.must || w.how.length < 2 || r.next() < 0.5) if (rope(w)) w.how.push("rope");
  // Whoever still has no way across gets a wind, wherever it will fit
  // From high places on the islands to their neighbours, for the view
  const taken = (p) => strung.includes(p); for (const a of anchors) { if (taken(a) || (a.kind === "elder" && r.next() < 0.5)) continue; const near = anchors.filter((b) => b.q !== a.q && !taken(b) && far(a, b) < 150).sort((p, q) => far(a, p) - far(a, q)).slice(0, 4); if (near.some((b) => tie(a, b))) continue; for (let t = 0; t < 16; t++) { const g = r.next() * 6.28, d = r.range(26, 95), b = mast(null, a.x + cos(g) * d, a.z + sin(g) * d, g + PI / 2); if (b && tie(a, b)) break; } }
  // ---- The undersides: ledges with hollows, curtains of root, hanging rooms
  const apart = (x, z, d) => hung.every((o) => far(o, { x, z }) > d) && havens.every((o) => far(o, { x, z }) > 6.5 && far(o.to, { x, z }) > 5.5) && updrafts.every((o) => far(o, { x, z }) > o.r + 5) && falls.every((o) => far(o, { x, z }) > 9) && links.every((w) => far(w.p, { x, z }) > 6 && far(w.q, { x, z }) > 6), roped = (x, y, z, R) => ropes.some((q) => !q.steep && [0.02, 0.06, 0.1, 0.9, 0.94, 0.98].some((u) => { const p = ropeAt(q, u); return hypot(p.x - x, p.z - z) < R; }));
  for (const q of [...great, ...small]) {
    const G = q.size === "great", red = q.kind === "mesa"; let roots = 0, scars = 0; for (const p of r.shuffle(rims(q, G ? 40 : 16))) {
      if (edge(q, p.x - p.nx * 7, p.z - p.nz * 7) < 4 || !apart(p.x, p.z, 11.5) || roped(p.x, p.y, p.z, 7)) continue; const yaw = Math.atan2(p.nx, p.nz);
      if (roots < (G ? 4 : 2)) { roots++; put("roots", r.int(3), p.x + p.nx * 1.4, p.y, p.z + p.nz * 1.4, yaw, 1); hung.push(p); } else if (scars < 9) scars++, hung.push({ ...p, scar: yaw, g: q.region, red });
    }
    if (!G || q.deep < 24) continue; for (let t = 0; t < 40; t++) { const a = r.next() * TAU, d = q.r * r.range(0.3, 0.62), x = q.x + cos(a) * d, z = q.z + sin(a) * d, e = edge(q, x, z); if (e < 12 || (q.room && far(q.room, { x, z }) < 24)) continue; const y = under(q, x, z, e), g = col.ray(x, y - 30, z, 0, 1, 0, 50); if (!g || g.y < 44 || g.y > q.y - 8) continue; const o = lip(q, x, z), yaw = Math.atan2(o.nx, o.nz), s = 0.86; put("pendant", red ? 2 : r.int(2), x, g.y + 1.6, z, yaw, s); const by = g.y + 1.6 - 9.7 * s, u = 9.6 * s; if (flue(x + o.nx * u, z + o.nz * u, by - 9, by + 3, 1.2)) updrafts.push({ x: x + o.nx * u, z: z + o.nz * u, y: by - 9, r: 2.8, h: by + 5 }); break; }
  }
  // Cliffs below the lip, wherever nothing else hangs
  const flora = []; for (const p of hung) if (p.scar != null) { const s = r.range(0.75, 1.3), list = kit.scar, v = p.red ? 4 + r.int(2) : r.int(4), q = { k: list[v], x: p.x - p.nx * 0.9 * s, y: p.y - r.range(6.2, 8.4) * s - 0.4, z: p.z - p.nz * 0.9 * s, yaw: p.scar + r.range(-0.2, 0.2), s, g: p.g, t: r.next(), scar: true }; flora.push(q); q.body = col.add(q.k.shape, q.x, q.y, q.z, q.yaw, s); }
  for (const w of anchors.filter((a) => a.kind === "pendant" && !taken(a))) for (let t = 0; t < 70; t++) { const q = r.pick([...great, ...small]), p = rim(q, w.x + r.range(-60, 60), w.z + r.range(-60, 60)); if (far(p, w) > 120 || far(p, w) < 18) continue; const b = byEdge(q, p, 1.8, 0); if (b && tie(w, b)) break; }
  yield 0.93;
  // ---- Woods, scrub and scattered stone
  const lines = ropes.filter((q) => !q.steep).map((q) => ({ q, dx: q.b.x - q.a.x, dz: q.b.z - q.a.z })), below = (x, z, y, k, s) => lines.some(({ q, dx, dz }) => { const u = clamp(((x - q.a.x) * dx + (z - q.a.z) * dz) / (dx * dx + dz * dz), 0, 1), p = ropeAt(q, u); return hypot(p.x - x, p.z - z) < k.shape.r * s * 0.85 + 0.5 && y + k.shape.hi[1] * s > p.y - 2.3 && p.y > y - 3; }), bushes = [], blocked = (x, z, m) => sites.some((q) => far(q, { x, z }) < q.r * (q.kind === "village" || q.kind === "hamlet" ? 1 : 0.85) + m) || havens.some((o) => far(o.to, { x, z }) < 2.6 + m * 0.4) || (well && far(well.well, { x, z }) < 9 + m) || (room && hypot(room.sx - x, room.sz - z) < 5 + m) || updrafts.some((u) => far(u, { x, z }) < u.r + m) || links.some((w) => far(w.p, { x, z }) < 5 + m || far(w.q, { x, z }) < 5 + m);
  for (const q of [...great, ...small]) {
    const f = FLORA[q.kind], total = f.mix.reduce((a, q) => a + q[1], 0), R = q.r * 1.7, gap = f.gap * ({ vale: 0.8, heath: 0.8, coast: 0.82, mesa: 0.85, peaks: 0.85 }[q.kind] || 0.92), m = ceil(R / gap), s = stream(seed, "flora", q.i);
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
      const x = q.x + (i + s.range(-0.45, 0.45)) * gap, z = q.z + (j + s.range(-0.45, 0.45)) * gap, roll = s.next(), pick = s.next() * total, size = s.next(), yaw = s.next() * 6.28, k = idx(x, z), e = over(x, z); if (e < 1.2 || own[k] !== q.i || path[k] > 0.12) continue; const y = height(x, z); if (y < wet[k] + 0.5) continue;
      if (roll > f.fill * (q.size === "small" ? 1.3 : 1.15) + n.fbm(x / 40, z / 40, 3) * 1.1) continue; let kind = f.mix[0][0], c = pick; for (const [q, w] of f.mix) { if (c < w) { kind = q; break; } c -= w; }
      const ny = col.slope(x, z)[1]; if (ny < (kind === "boulder" ? 0.5 : kind === "pine" ? 0.62 : 0.74) || (y > 134 && kind !== "boulder") || (e < 2.6 && !["bush", "boulder"].includes(kind))) continue; if (kind === "palm") kind = "bush";
      const wide = kind === "mushroom" || kind === "log" ? 5 : 2.4; if (e < wide - 1 || blocked(x, z, wide)) continue; const grow = { oak: mix(0.8, 1.5, size * size), pine: mix(0.7, 1.45, size), birch: mix(0.8, 1.25, size), mushroom: mix(0.8, 1.3, size), boulder: mix(0.5, 2.3, size * size * size), bush: mix(0.8, 1.5, size), log: 1, hay: 1 }[kind] ?? mix(0.85, 1.25, size), v = s.int(9);
      if (kind !== "bush" && (wide === 5 ? col.touches(x, y + 3.4, z, 2.6) : col.touches(x, y + 1.9, z, 1.1))) continue; const list = kit[kind], shape = list[kind === "boulder" ? (q.kind === "mesa" ? 4 + (v % 2) : v % 4) : v % list.length]; if (kind !== "bush" && below(x, z, y, shape, grow)) continue;
      const o = { k: shape, x, y: y - (kind === "boulder" ? 0.25 * grow : 0.05), z, yaw, s: grow, g: q.region, t: size }; flora.push(o); if (kind === "bush") bushes.push({ x, y, z, r: grow * 1.15 }); else o.body = col.add(o.k.shape, o.x, o.y, o.z, yaw, grow);
      if (o.k.spots.length && (kind === "log" || kind === "hay" || s.next() < 0.22)) for (const p of o.k.spots) spots.push({ ...turn(o, p), kind: p.kind, yaw, at: null, owner: kind }); else if (kind === "bush" && s.next() < 0.1) spots.push({ x, y, z, kind: "bush", yaw, at: null, owner: "bush" });
    }
  }
  // Now and then a stepping stone has a bush on it, or a small tree
  for (const q of isles) if (q.size === "stone" && !q.perch && !q.way?.drums && r.next() < 0.4) { const x = q.x + r.range(-1, 1), z = q.z + r.range(-1, 1), y = height(x, z), kind = r.next() < 0.6 ? "bush" : r.pick(["birch", "pine"]), s = kind === "bush" ? 0.9 : 0.62, k = kit[kind][r.int(kit[kind].length)]; if (kind !== "bush" && below(x, z, y, k, s)) continue; const o = { k, x, y: y - 0.05, z, yaw: r.next() * 6, s, g: biome[idx(x, z)], t: r.next() }; flora.push(o); if (kind === "bush") bushes.push({ x, y, z, r: 1 }); else o.body = col.add(k.shape, x, o.y, z, o.yaw, s); }
  // Goods by doors and in corners, ladders left leaning, a boat on any pond that has room
  for (const q of things.slice()) {
    for (const p of q.k.stock || []) { if (goods.next() > 0.78) continue; const { x, z } = turn(q, { x: p.x + goods.range(-0.12, 0.12), z: p.z + goods.range(-0.1, 0.1), y: 0 }), h = col.ray(x, q.y + 1.7, z, 0, -1, 0, 3.2); if (!h || h.ny < 0.8 || col.touches(x, h.y + 0.64, z, 0.55)) continue; const kind = goods.pick(["crate", "crate", "barrel", "basket"]); drop(kind, x, z, q.yaw + goods.range(-0.3, 0.3), h.y); if (p.two && kind === "crate" && goods.next() < p.two + 0.2 && !col.touches(x, h.y + 1.7, z, 0.55)) drop(goods.pick(["crate", "basket"]), x, z, q.yaw + goods.range(-0.4, 0.4), h.y + 1.065); }
    if (q.k.lean && goods.next() < 0.75) for (const p of q.k.lean) { const { x, z } = turn(q, { ...p, y: 0 }); if (!on(x, z, 1)) continue; const at = leaning(col, { x, y: height(x, z), z, yaw: q.yaw + p.yaw }); if (at) { items.push({ id: items.length, kind: "ladder", ...at }); break; } }
  }
  for (const p of ponds) if (p.r > 10) { const a = goods.next() * TAU, x = p.x + cos(a) * p.r * 0.35, z = p.z + sin(a) * p.r * 0.35; if (p.y - height(x, z) > 1 && !col.touches(x, p.y + 0.5, z, 1.4)) items.push({ id: items.length, kind: "boat", x, y: p.y - 0.35, z, yaw: a + PI }); }
  yield 0.97;
  for (const q of sites) if (q.kind === "village" || q.kind === "hamlet") { const R = q.kind === "village" ? 13 : 7; around(q, R, (k, x, z) => { const d = far(q, { x, z }) + 5 * n.at(((x + HALF) / S) / 2.3, ((z + HALF) / S) / 2.3); path[k] = max(path[k], smooth(R, R * 0.45, d) * 0.92); }); }
  // ---- Grass, right up to the edge and a little over it
  const grass = new Float32Array(N * N), rg = stream(seed, "reeds"); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, x = i * S - HALF, z = j * S - HALF, y = h[k]; if (brink[k] < -6 || y < wet[k] + 0.25 || y > 126) continue; const q = isles[own[k]], g = q.kind, e = brink[k] > 0 ? max(abs(h[k + 1] - h[k - 1]), abs(h[k + N] - h[k - N])) / 4 : 0, thick = GRASS[g] + (q.size === "stone" ? 0.25 : 0) + n.fbm(x / 24, z / 24, 2) * 0.6 - smooth(0.55, 0.95, e) - path[k] * 1.4; if (thick <= 0.12) continue; const tall = smooth(0.14, 0.28, n.fbm(x / 34 + 70, z / 34, 2)) * (g === "marsh" ? 1.15 : ["vale", "heath", "coast"].includes(g) ? 0.95 : 0.3); grass[k] = clamp(0.3 + thick * 0.28, 0.2, 0.6) + tall * 0.75; }
  for (const q of sites) if (!["pile", "arch", "spires"].includes(q.kind)) around(q, q.r * 0.8, (k, x, z) => { if (far(q, { x, z }) < q.r * (q.kind === "village" ? 0.75 : 0.8)) grass[k] *= q.kind === "village" || q.kind === "hamlet" ? 0.45 : ["cave", "burrow", "tower", "elder", "lodge", "ruin"].includes(q.kind) ? 0 : 0.5; });
  for (const q of things) if (["cottage", "tower", "cave", "burrow", "elder", "tent", "stall", "ruin", "gate"].includes(q.k.kind)) around(q, q.k.shape.r * q.s + S, (k, x, z) => { if (grass[k] > 0 && col.ray(x, h[k] + 0.3, z, 0, 1, 0, 9, false)) for (const o of [k, k - 1, k + 1, k - N, k + N]) grass[o] = 0; });
  for (let t = 0, c = 0; t < 9000 && c < 18; t++) { const x = rg.range(-440, 440), z = rg.range(-440, 440); if (grass[idx(x, z)] > 1.05 && on(x, z, 2)) (c++, spots.push({ x, y: height(x, z), z, kind: "tall grass", yaw: 0, at: null, owner: "grass" })); }

  const peak = great.find((q) => q.kind === "peaks"), pond = ponds[0], land = { lay: plan.plan.name, sites, lake: pond ? { x: pond.x, z: pond.z, r: pond.r, y: pond.y } : { x: 0, z: 0, r: 0, y: VOID }, isles: [], rivers: [], bridges: [], trails: [], regions, h };
  const w = { seed, mood, land, h, wet, path, biome, regions, lake: { x: peak.x, y: peak.y, z: peak.z, r: 0 }, grass, col, kit, things, flora, bushes, lights, ropes, updrafts, spins, places, items, limit: 506, surprises, height: (x, z) => col.height(x, z), field: height,
    // Without a height, the water in this column. With one, only water that is not on an island overhead
    water: (x, z, y) => { const v = level(wet, x, z); return y != null && v - y > 9 ? VOID * 9 : v; }, regionAt: (x, z) => regions[biome[idx(x, z)]], grassAt: (x, z) => (over(x, z) < 0 ? 0 : bilinear(grass, x, z)),
    // What the ground is for somebody at this height: nothing, if it is the island above them
    under: (x, z, y) => (over(x, z) < 0 || y < max(base[idx(x, z)], height(x, z) - (over(x, z) < 9 ? 3 : 9)) ? VOID : height(x, z)) };
  w.sky = { isles, brink, base, falls, havens, links, ponds, sites, any: (i, j, c) => { for (let b = 0; b <= c; b++) for (let a = 0; a <= c; a++) if (brink[(j + b) * N + i + a] > -0.5) return true; return false; } };
  updrafts.back = rescue(havens);
  for (const o of havens.filter((o, i) => i % 3 === 0)) if (updrafts.length < 46) lift(o.x, o.z, 18, o.y + 9);
  // ---- Keep only hiding places a curled-up body truly fits in, and share out the charms
  w.items = items.filter((q) => q.kind); w.items.forEach((q, i) => (q.id = i));
  w.spots = spots.map((s) => settle(col, s)).filter((s) => s && s.y > w.water(s.x, s.z, s.y) - 0.2 && s.y > 16); w.spots.forEach((s, i) => { s.id = i; s.region = w.regionAt(s.x, s.z).name; });
  const s = stream(seed, "charms"), odd = s.shuffle(w.spots.filter((q) => !["bush", "tall grass"].includes(q.owner)).slice()), charms = []; for (const q of odd) if (charms.length < 34 && charms.every((o) => far(o, q) > 26 || abs(o.y - q.y) > 12)) charms.push({ x: q.x, y: q.y + 0.55, z: q.z, kind: ["frost", "echo", "feather"][charms.length % 3] }); w.charms = charms;
  const starts = stream(seed, "home").shuffle(sites.filter((q) => ["village", "hamlet", "camp", "stones", "ruin", "lodge", "burrow", "tower"].includes(q.kind) && q.q.size === "great")), gather = (home) => { const out = []; for (let ring = home.kind === "village" || home.kind === "hamlet" ? 4 : home.r * 0.9; out.length < 8 && ring < 40; ring += 1.6) for (let i = 0; i < 12 && out.length < 8; i++) { const a = i * 0.5236 + ring, x = home.x + sin(a) * ring, z = home.z + cos(a) * ring, y = height(x, z); if (!on(x, z, 2) || abs(y - home.y) > 9 || col.slope(x, z)[1] < 0.82 || col.touches(x, y + 0.75, z, 0.55) || !col.clear(x, y + 1, z, x, y + 9, z) || out.some((q) => far(q, { x, z }) < 1.6)) continue; out.push({ x, y: y + 0.05, z, yaw: a }); } return out; };
  for (const q of [...starts, ...sites]) { w.home = q; w.spawns = gather(q); if (w.spawns.length === 8) break; }
  extras(w, seed, put, gather); 
  // The wind sets nobody down on somebody's barrel, in a tree, on a rope, or beside the fire's stones
  const lined = (x, z, y0, y1) => ropes.some((q) => { for (let i = 0; i <= 40; i++) { const p = ropeAt(q, i / 40); if (p.y > y0 && p.y < y1 && hypot(p.x - x, p.z - z) < 3) return true; } return false; });
  const tidy = havens.filter(({ x, z, to }) => !lined(x, z, 0, to.y + 8) && !lined((x + to.x) / 2, (z + to.z) / 2, to.y, to.y + 8) && !lined(to.x, to.z, to.y, to.y + 7) && ![...things, ...w.items].some((q) => far(q, to) < (q.k ? 3.2 : 1.7)) && !col.touches(to.x, to.y + 0.8, to.z, 0.72) && [2.5, 4.4, 6.2].every((y) => [0.05, 0.35, 0.7, 1].every((t) => !col.touches(to.x + (x - to.x) * t, to.y + y + t, to.z + (z - to.z) * t, 1)))); if (tidy.length > 20) havens.splice(0, havens.length, ...tidy);
  w.vista = view(w); yield 1; return w;
}
const bilinear = (f, x, z) => { x = clamp((x + HALF) / S, 0, N - 1.001); z = clamp((z + HALF) / S, 0, N - 1.001); const i = floor(x), j = floor(z), u = x - i, v = z - j, k = j * N + i; return (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) + (f[k + N] * (1 - u) + f[k + N + 1] * u) * v; };
function level(wet, x, z) { x = clamp((x + HALF) / S, 0, N - 1.001); z = clamp((z + HALF) / S, 0, N - 1.001); const i = floor(x), j = floor(z), k = j * N + i; let s = 0, m = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = wet[k + a + b * N]; if (v > 0.05) { const w = (1 - abs(x - i - a)) * (1 - abs(z - j - b)) + 1e-4; s += v * w; m += w; } } return m ? s / m : VOID * 9; }

// ---- The wind above the clouds ---------------------------------------------------------------
// Whoever drops this far is swept along to the nearest clear column, up it, and set down on level
// ground, slowly enough that the room believes it (see Room.state). Called on every step by the controller; what it returns counts as rising air.
function rescue(havens) {
  const held = {};
  return (s) => {
    if (s.mode !== "air" && s.mode !== "glide") return (s.gust = null); let g = s.gust;
    if (!g) { if (s.y > WIND) return null; let best = null, d = 1e9; for (const o of havens) { const e = hypot(o.x - s.x, o.z - s.z) + o.y * 0.45; if (e < d) (d = e), (best = o); } if (!best) return null; g = s.gust = { to: best, part: 0, t: 0, v: clamp(hypot(best.x - s.x, best.z - s.z) / 1.7, 12, 50) }; }
    const { to } = g, k = 0.17, push = (vx, vy, vz, q = k) => { s.vx += (vx - s.vx) * q; s.vy += (vy - s.vy) * q; s.vz += (vz - s.vz) * q; }; g.t += 1 / 60; if (g.t > 16) return (s.gust = null);
    if (g.part === 0) { const dx = to.x - s.x, dz = to.z - s.z, d = hypot(dx, dz), v = min(g.v, 4 + d * 4); if (d < 1.6 && s.y > 4) g.part = 1; push((dx / (d || 1)) * v, (WIND - 3 - s.y) * 2.5, (dz / (d || 1)) * v); }
    else if (g.part === 1) { const up = to.y + 4.8 - s.y; if (up < 0.4) g.part = 2; push((to.x - s.x) * 3, clamp(up * 3.2, 6, 25), (to.z - s.z) * 3); }
    else { const dx = to.to.x - s.x, dz = to.to.z - s.z, d = hypot(dx, dz), v = min(9.5, 1 + d * 2.5); push((dx / (d || 1)) * v, d < 2.5 ? -5 : 0.5, (dz / (d || 1)) * v); if (d < 0.7 || (d < 2.5 && s.y < to.y + 0.8) || g.t > 14) s.gust = null; return null; }
    held.h = s.y + 4; held.y = s.y - 5; return held;
  };
}
// Somewhere near an edge with other islands beyond it, for the title page
function view(w) {
  const { col, sky } = w; let best = null, top = -1e9; for (const q of sky.isles.filter((q) => q.size === "great")) for (let i = 0; i < 26; i++) for (const inn of [5, 9, 14]) {
    const a = (i / 26) * TAU, p = rim(q, q.x + cos(a) * 99, q.z + sin(a) * 99), x = p.x - p.nx * inn, z = p.z - p.nz * inn, y = w.height(x, z); if (y < 0 || w.water(x, z) > y || col.slope(x, z)[1] < 0.95 || col.touches(x, y + 1, z, 0.9)) continue;
    for (const o of sky.isles) { if (o === q || o.size === "stone") continue; const dx = o.x - x, dz = o.z - z, d = hypot(dx, dz), ux = dx / d, uz = dz / d; if (d - o.r < 75 || d > 400 || ux * p.nx + uz * p.nz < 0.35) continue; const cx = x - ux * 4.1, cz = z - uz * 4.1, cy = y + 1.35; if (w.height(cx, cz) > y + 0.6 || w.height(cx, cz) < y - 2 || col.touches(cx, cy, cz, 0.6) || w.bushes.some((b) => hypot(b.x - cx, b.z - cz) < b.r + 2.4)) continue;
      let v = -w.grassAt(x, z) * 3 - w.grassAt(cx, cz) * 3 + (o.size === "great" ? 5 : 0); for (const e of sky.isles) if (e !== q) { const l = hypot(e.x - x, e.z - z), k = ((e.x - x) * ux + (e.z - z) * uz) / l; if (k > 0.86 && l < 420 && e.y > y - 55) v += e.size === "great" ? 5 * min(1, 170 / l) : e.size === "small" ? 2.5 : 0.7; } v -= abs(o.y - y + 6) * 0.05;
      for (const [t, up] of [[0, 0.05], [0.2, 0.06], [-0.2, 0.06], [0.4, 0.08], [-0.4, 0.08], [0, 0.2]]) { const c = Math.cos(t), s = Math.sin(t), h = col.ray(cx, cy, cz, ux * c - uz * s, up, uz * c + ux * s, 45); if (h) v -= 5 * (1 - h.d / 60); } if (v > top) (top = v), (best = { x, y, z, yaw: Math.atan2(-ux, -uz) }); }
  }
  return best;
}
