// The shape of the island: regions, mountains, a great lake with islands, rivers to the sea,
// level ground for landmarks and trails between them.
import { Noise, stream, clamp, mix, smooth } from "./num.js";
export const N = 513, S = 2, HALF = 512, SHORE = 500;
const { sqrt, max, min, floor, abs } = Math, cos = (a) => Math.fround(Math.cos(a)), sin = (a) => Math.fround(Math.sin(a)), far = (a, b) => sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
export const REGIONS = {
  peaks: { names: ["Greyhorn Peaks", "The Old Giants", "Stormcomb Range", "Winterback", "The Sleeping Teeth"], line: "Climb high. The wind will carry you down." },
  deepwood: { names: ["Hushwood", "The Tanglewood", "Elderwood", "Owlshade Forest", "The Long Dark"], line: "Old trees. Some of them are hollow." },
  mesa: { names: ["Redstep Canyon", "Ember Mesas", "The Broken Stairs", "Sunscar Gorge"], line: "Ledges on ledges, and ropes across the gaps." },
  marsh: { names: ["Reedwhisper Fen", "The Drowsy Marsh", "Lowmist", "Frogmother Fen"], line: "Reeds taller than you are." },
  vale: { names: ["Honeydown Vale", "Appledrift", "Larkmeadow", "Butterwick"], line: "A village with its doors open." },
  glen: { names: ["Glimmercap Glen", "The Under-Umbrella", "Moonspore Hollow", "Toadlight"], line: "The big caps are springy." },
  blossom: { names: ["Petalfall Hills", "Rosebark Rise", "The Blushing Wood", "Cherrylight"], line: "Petals drift, and hide small footprints." },
  coast: { names: ["Gullcry Cliffs", "Saltwind Head", "The White Edge", "Lantern Cape"], line: "Somewhere below, there is a wreck." },
  heath: { names: ["Standing Moor", "Ravenheath", "The Quiet Stones", "Wanderer's Heath"], line: "Not much here. That is the trick of it." },
  birch: { names: ["Silverleaf", "Paperbark Wood", "The Pale Grove", "Goldenbirch"], line: "Bright trees and long shadows." },
};
export const KINDS = Object.keys(REGIONS);
// Kinds of island. "of" is the country around the rim; the lake's size and how far it strays from the middle follow.
const LAYS = [
  { name: "Lake country", of: ["peaks", "deepwood", "mesa", "marsh", "vale", "glen", "blossom", "coast"], lake: [108, 128], off: 40 },
  { name: "Highlands", of: ["peaks", "peaks", "peaks", "deepwood", "vale", "heath", "coast", "glen"], lake: [88, 98], off: 85 },
  { name: "Old forest", of: ["deepwood", "deepwood", "deepwood", "peaks", "vale", "marsh", "coast", "glen"], lake: [88, 104], off: 80 },
  { name: "Canyon country", of: ["mesa", "mesa", "mesa", "peaks", "vale", "coast", "deepwood", "blossom"], lake: [88, 100], off: 80 },
  { name: "Orchard isle", of: ["blossom", "blossom", "vale", "vale", "glen", "deepwood", "peaks", "coast"], lake: [92, 116], off: 70 },
  { name: "Fenland", of: ["marsh", "marsh", "glen", "vale", "coast", "coast", "deepwood", "peaks"], lake: [112, 134], off: 60 },
];

class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; let i = a.length; a.push([k, v]); while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, r = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r; }
}
const M = 129, C = 8; // a coarse grid for finding routes
function route(from, goal, cost) {
  const at = (p) => clamp(floor((p.z + HALF) / C + 0.5), 0, M - 1) * M + clamp(floor((p.x + HALF) / C + 0.5), 0, M - 1), dist = new Float64Array(M * M).fill(Infinity), back = new Int32Array(M * M).fill(-1), q = new Heap(), s = at(from);
  dist[s] = 0; q.push(0, s);
  while (q.a.length) {
    const [d, i] = q.pop(); if (d > dist[i]) continue;
    const x = i % M, z = (i - x) / M;
    if (goal(i, x * C - HALF, z * C - HALF)) { const out = []; for (let k = i; k >= 0; k = back[k]) out.push({ x: (k % M) * C - HALF, z: floor(k / M) * C - HALF }); return out.reverse(); }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = x + a, v = z + b; if ((!a && !b) || u < 1 || v < 1 || u >= M - 1 || v >= M - 1) continue; const j = v * M + u, w = d + cost(i, j) * (a && b ? 1.41421356 : 1); if (w < dist[j]) (dist[j] = w), (back[j] = i), q.push(w, j); }
  }
  return null;
}
function soften(p, times = 2) { for (let t = 0; t < times; t++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); } o.push(p[p.length - 1]); p = o; } return p; }

export function* makeLand(seed, wants) {
  const r = stream(seed, "land"), n = new Noise(seed, "hills"), warp = new Noise(seed, "warp"), h = new Float32Array(N * N), biome = new Uint8Array(N * N), turn = r.next() * 6.28318;
  // ---- Regions: a wheel of eight around the lake country
  // No two islands share a plan: some are mostly mountain, some forest, canyon, fen or orchard
  const lay = r.pick(LAYS), outer = r.shuffle(lay.of.slice()), regions = [];
  outer.forEach((kind, i) => { const a = turn + (i / 8) * 6.28318 + r.range(-0.14, 0.14), d = r.range(285, 335); regions.push({ kind, x: cos(a) * d, z: sin(a) * d }); });
  r.shuffle(["birch", "heath", r.pick(["deepwood", "vale", "blossom"])]).forEach((kind, i) => { const a = turn + 0.5 + (i / 3) * 6.28318, d = r.range(150, 175); regions.push({ kind, x: cos(a) * d, z: sin(a) * d }); });
  regions.forEach((q, i) => { q.i = i; const used = regions.slice(0, i).map((o) => o.name); q.name = r.pick(REGIONS[q.kind].names.filter((t) => !used.includes(t))); });
  const la = r.next() * 6.28318, ld = r.range(0, lay.off), lake = { x: cos(la) * ld, z: sin(la) * ld, r: r.range(lay.lake[0], lay.lake[1]), y: 20 };
  const HILL = {
    vale: (x, z) => 18 + 13 * n.fbm(x / 120, z / 120, 3), heath: (x, z) => 27 + 15 * n.fbm(x / 95, z / 95, 4) + 8 * n.ridge(x / 160, z / 160, 3), birch: (x, z) => 27 + 24 * n.fbm(x / 105, z / 105, 4),
    deepwood: (x, z) => 24 + 30 * n.fbm(x / 115, z / 115, 5) + 10 * n.ridge(x / 90, z / 90, 3), marsh: (x, z) => 2.1 + 6 * n.fbm(x / 34, z / 34, 3),
    coast: (x, z) => 37 + 14 * n.fbm(x / 90, z / 90, 4), blossom: (x, z) => 28 + 40 * n.fbm(x / 95, z / 95, 2),
    glen: (x, z) => { const v = n.fbm(x / 60, z / 60, 3); return 24 + 30 * v * abs(v) * 1.8 + 9 * n.fbm(x / 130, z / 130, 2); },
    mesa: (x, z) => { const v = clamp(0.48 + n.fbm(x / 88, z / 88, 3) * 1.25, 0, 0.999) * 4, f = v - floor(v); return 12 + 15 * (floor(v) + smooth(0.74, 0.97, f)) + f * 2.5; },
    peaks: (x, z, d) => { const k = clamp(1.12 - d / 235, 0, 1), v = n.ridge(x / 215, z / 215, 6); return 30 + 172 * v * sqrt(v) * k * (1.15 - 0.15 * k) + 26 * k; },
  };
  const w = new Float64Array(regions.length);
  for (let j = 0; j < N; j++) {
    if (j % 64 === 0) yield (j / N) * 0.35;
    for (let i = 0; i < N; i++) {
      const x = i * S - HALF, z = j * S - HALF, u = x + 42 * warp.fbm(x / 130, z / 130, 3), v = z + 42 * warp.fbm(x / 130 + 40, z / 130, 3), c = sqrt(x * x + z * z);
      let least = 1e9, top = 0, sum = 0, y = 0;
      for (const q of regions) { const d = sqrt((u - q.x) ** 2 + (v - q.z) ** 2) * (q.kind === "peaks" ? 0.86 : 1); w[q.i] = d; if (d < least) (least = d), (top = q.i); }
      for (const q of regions) { const k = 1 - (w[q.i] - least) / 62; if (k <= 0) continue; sum += k * k; y += k * k * HILL[q.kind](x, z, w[q.i]); }
      y /= sum;
      const rim = c / (438 + 58 * warp.fbm(x / 170 + 9, z / 170 + 9, 3)), cliff = regions[top].kind === "coast" ? 0.95 : regions[top].kind === "peaks" ? 0.84 : 0.76;
      y = mix(-15, y, smooth(1.06, cliff, rim)) + 1.1 * n.fbm(x / 17, z / 17, 3);
      h[j * N + i] = y; biome[j * N + i] = top;
    }
  }
  yield* erode(h, stream(seed, "rain"));
  // Rain leaves the odd needle standing where all the ground beside it has gone: wear those down
  for (let t = 0; t < 5; t++) for (let k = N + 1; k < N * N - N - 1; k++) { const near = (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) * 0.17 + (h[k - N - 1] + h[k - N + 1] + h[k + N - 1] + h[k + N + 1]) * 0.08, d = h[k] - near; if (d > 0.55) h[k] = near + 0.55 + (d - 0.55) * 0.12; else if (d < -0.8) h[k] = near - 0.8 + (d + 0.8) * 0.2; }

  // ---- The lake and its islands
  const isles = Array.from({ length: 5 }, (_, i) => { const a = turn + (i / 5) * 6.28318 + r.range(-0.3, 0.3), d = i ? lake.r * r.range(0.42, 0.66) : 8; return { x: lake.x + cos(a) * d, z: lake.z + sin(a) * d, r: (i ? r.range(15, 23) : 29) * min(1, lake.r / 108), y: i ? r.range(4, 11) : 9 }; });
  const wet = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * S - HALF, z = j * S - HALF, k = j * N + i, d = sqrt((x - lake.x) ** 2 + (z - lake.z) ** 2) + 26 * warp.fbm(x / 60, z / 60, 3);
    if (d > lake.r + 80) continue;
    const bank = lake.y + 1.2 + max(0, d - lake.r) * 0.1 + 1.6 * n.fbm(x / 22, z / 22, 2) * smooth(lake.r, lake.r + 20, d);
    let y = d > lake.r ? mix(max(bank, lake.y + 0.9), max(h[k], lake.y + 1.4), smooth(lake.r + 6, lake.r + 74, d)) : mix(lake.y - 11, lake.y + 1.2, smooth(lake.r * 0.66, lake.r, d));
    for (const q of isles) { const e = sqrt((x - q.x) ** 2 + (z - q.z) ** 2) / q.r + 0.35 * n.fbm(x / 16, z / 16, 3); if (e < 1.5) y = max(y, lake.y - 9 + (9 + q.y) * smooth(1.45, 0.45, e)); }
    h[k] = y;
    if (d < lake.r + 14 && y < lake.y + 0.6) wet[k] = lake.y;
  }
  yield 0.6;
  // ---- Rivers: one feeds the lake from the high ground, two run on to the sea
  const coarse = new Float32Array(M * M), scan = () => { for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) coarse[j * M + i] = h[min(N - 1, j * 4) * N + min(N - 1, i * 4)]; };
  scan();
  const rivers = [], peak = regions.find((q) => q.kind === "peaks"), inLake = (x, z) => sqrt((x - lake.x) ** 2 + (z - lake.z) ** 2) < lake.r - 14;
  const run = (from, goal, lo, w0, w1) => {
    const raw = route(from, goal, (a, b) => 1 + 5 * abs(n.at((b % M) / 7.3 + 3, floor(b / M) / 7.3)) + max(0, coarse[b] - coarse[a]) * 1.6 + max(0, coarse[b] - lo - 6) * 0.05);
    if (!raw || raw.length < 4) return;
    const p = soften(raw); let y = 1e9;
    p.forEach((q, i) => { const k = i / (p.length - 1); q.w = mix(w0, w1, k); y = min(y, max(lo, at(h, q.x, q.z) - 1)); q.y = y; });
    // Long level reaches between falls, rather than one even slope
    for (let i = p.length - 2; i >= 0; i--) if (p[i].y - p[i + 1].y < 1.6) p[i].y = max(p[i + 1].y, p[i].y - 0.02);
    rivers.push(p);
  };
  run({ x: mix(peak.x, 0, 0.12), z: mix(peak.z, 0, 0.12) }, (i, x, z) => inLake(x, z), lake.y, 2.4, 4.2);
  const outs = regions.filter((q) => q.kind === "marsh" || q.kind === "vale" || q.kind === "mesa").slice(0, 2);
  for (const o of outs) { const d = sqrt((o.x - lake.x) ** 2 + (o.z - lake.z) ** 2), e = { x: lake.x + ((o.x - lake.x) / d) * (lake.r - 8), z: lake.z + ((o.z - lake.z) / d) * (lake.r - 8) }; run(e, (i, x, z) => coarse[i] < -3 && x * x + z * z > 300 * 300, 0, 4.5, 7.5); }
  const bed = new Float32Array(N * N).fill(1e9);
  for (const p of rivers) for (let t = 0; t < p.length - 1; t++) {
    const a = p[t], b = p[t + 1], R = 26, l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
    for (let j = max(0, floor((min(a.z, b.z) - R + HALF) / S)); j <= min(N - 1, (max(a.z, b.z) + R + HALF) / S); j++) for (let i = max(0, floor((min(a.x, b.x) - R + HALF) / S)); i <= min(N - 1, (max(a.x, b.x) + R + HALF) / S); i++) {
      const x = i * S - HALF, z = j * S - HALF, u = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l2, 0, 1), d = sqrt((x - a.x - (b.x - a.x) * u) ** 2 + (z - a.z - (b.z - a.z) * u) ** 2), k = j * N + i;
      if (d < bed[k]) { bed[k] = d; T[k] = mix(a.y, b.y, u); W[k] = mix(a.w, b.w, u); }
    }
  }
  for (let k = 0; k < N * N; k++) if (bed[k] < 26) {
    const d = bed[k], y = T[k], q = W[k];
    if (wet[k] === lake.y && y <= lake.y + 0.5) continue; // already lake
    if (d < q) h[k] = min(h[k], y - 1.7 * smooth(q, q * 0.4, d) - 0.25);
    else h[k] = min(h[k], y + 0.5 + (d - q) * 0.55 + max(0, d - q - 7) * 1.4);
    if (d >= q && d < q + 6 && y > 0.4) h[k] = max(h[k], y + 0.35);
    if (d < q + 2.6 && y > 0.05) wet[k] = y;
  }
  yield 0.66;
  // ---- Where landmarks stand
  const sites = [], height = (x, z) => at(h, x, z), regionAt = (x, z) => regions[biome[clamp(floor((z + HALF) / S + 0.5), 0, N - 1) * N + clamp(floor((x + HALF) / S + 0.5), 0, N - 1)]], wetNear = (x, z, d) => { for (let a = 0; a < 8; a++) { const u = x + cos(a * 0.7854) * d, v = z + sin(a * 0.7854) * d, k = clamp(floor((v + HALF) / S), 0, N - 1) * N + clamp(floor((u + HALF) / S), 0, N - 1); if (h[k] < max(wet[k], 0) + 0.4) return true; } return false; };
  for (const q of wants) {
    const s = stream(seed, "site", q.id); let best = null, score = -1e9;
    for (let t = 0; t < 260; t++) {
      let x, z;
      if (q.isle != null) { const o = isles[q.isle % 5]; x = o.x + s.range(-4, 4); z = o.z + s.range(-4, 4); }
      else { const g = s.pick(regions.filter((g) => q.in.includes(g.kind)).concat(q.in.length ? [] : regions)); if (!g) break; x = g.x + s.range(-125, 125); z = g.z + s.range(-125, 125); }
      if (x * x + z * z > 445 * 445 || (q.isle == null && q.in.length && !q.in.includes(regionAt(x, z).kind))) continue;
      const y = height(x, z); if (y < (q.shore ? 0.2 : 1.6) || (q.shore && y > 3.2)) continue;
      if (q.isle == null && !q.shore && wetNear(x, z, q.r + 3)) continue;
      const gap = min(...sites.map((o) => far(o, { x, z }) - o.r - q.r), 90); if (gap < (q.gap ?? 14)) continue;
      let tilt = 0; for (let a = 0; a < 6; a++) tilt = max(tilt, abs(height(x + cos(a) * q.r, z + sin(a) * q.r) - y));
      const v = (q.high ? y * 0.5 : 0) - abs(tilt / q.r - (q.steep || 0)) * 26 + min(gap, 60) * 0.12 + s.next() * 4;
      if (v > score) (score = v), (best = { ...q, x, z });
    }
    if (!best) continue;
    let y = 0; for (let a = 0; a < 12; a++) y += height(best.x + cos(a * 0.5236) * q.r * 0.6, best.z + sin(a * 0.5236) * q.r * 0.6) / 12;
    best.y = q.isle != null ? max(y, lake.y + 2) : max(y, q.shore ? 0.8 : 2.2); best.region = regionAt(best.x, best.z).i; best.yaw = q.face === "sea" ? Math.atan2(best.x, best.z) : q.face === "in" ? Math.atan2(-best.x, -best.z) : s.next() * 6.28;
    const R = q.r * 1.75, k0 = floor((best.x - R + HALF) / S), k1 = floor((best.z - R + HALF) / S);
    if (!q.loose) for (let j = max(0, k1); j <= min(N - 1, k1 + (R * 2) / S + 1); j++) for (let i = max(0, k0); i <= min(N - 1, k0 + (R * 2) / S + 1); i++) { const d = sqrt((i * S - HALF - best.x) ** 2 + (j * S - HALF - best.z) ** 2); if (d < R) h[j * N + i] = mix(h[j * N + i], best.y, smooth(R, q.r, d)); }
    sites.push(best);
  }
  yield 0.72;
  // ---- Trails join neighbouring landmarks, and bridge the rivers they meet
  scan();
  const path = new Float32Array(N * N), wetC = new Uint8Array(M * M), trails = [], bridges = [], hub = sites.filter((q) => q.trail !== false && q.isle == null), linked = [hub[0]], rest = hub.slice(1);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = min(N - 1, j * 4) * N + min(N - 1, i * 4); wetC[j * M + i] = coarse[j * M + i] < max(0, wet[k]) + 0.3 ? 1 : bed[k] < W[k] + 4 ? 2 : 0; }
  const step = (a, b) => { const g = abs(coarse[b] - coarse[a]) / C; return 1 + 1.6 * abs(n.at((b % M) / 5.1, floor(b / M) / 5.1 + 9)) + g * g * 30 + (wetC[b] === 1 ? 14 : wetC[b] === 2 ? 3 : 0); }, links = [];
  while (rest.length) { let d = 1e9, pick = 0, from = linked[0]; rest.forEach((q, i) => { for (const o of linked) { const e = far(q, o); if (e < d) (d = e), (pick = i), (from = o); } }); const q = rest.splice(pick, 1)[0]; linked.push(q); links.push([from, q]); }
  for (const [a, b] of links) {
    const gx = clamp(floor((b.x + HALF) / C + 0.5), 0, M - 1), gz = clamp(floor((b.z + HALF) / C + 0.5), 0, M - 1), raw = route(a, (i) => i === gz * M + gx, step);
    if (!raw || raw.length < 3) continue;
    raw[0] = { x: a.x, z: a.z }; raw[raw.length - 1] = { x: b.x, z: b.z };
    const p = soften(raw); trails.push(p);
    for (let t = 0; t < p.length - 1; t++) {
      const q = p[t], ik = clamp(floor((q.z + HALF) / S + 0.5), 0, N - 1) * N + clamp(floor((q.x + HALF) / S + 0.5), 0, N - 1);
      if (bed[ik] < 3.4 && T[ik] > 0.3 && wet[ik] !== lake.y && !bridges.some((o) => far(o, q) < 34)) { let near = null, d = 1e9; for (const v of rivers) v.forEach((o, i) => { const e = far(o, q); if (e < d && i > 0 && i < v.length - 1) (d = e), (near = [v[i - 1], o, v[i + 1]]); }); if (near) bridges.push({ x: near[1].x, z: near[1].z, y: near[1].y, w: near[1].w, yaw: Math.atan2(near[2].z - near[0].z, -(near[2].x - near[0].x)) }); }
      const y = (at(h, q.x, q.z) + at(h, p[t + 1].x, p[t + 1].z)) / 2;
      for (let j = floor((q.z - 6 + HALF) / S); j <= (q.z + 6 + HALF) / S; j++) for (let i = floor((q.x - 6 + HALF) / S); i <= (q.x + 6 + HALF) / S; i++) { if (i < 0 || j < 0 || i >= N || j >= N) continue; const d = sqrt((i * S - HALF - q.x) ** 2 + (j * S - HALF - q.z) ** 2), k = j * N + i, m = smooth(5, 1.2, d); if (m > path[k]) { if (bed[k] > W[k] + 6 || bed[k] > 1e8) h[k] = mix(h[k], y, (m - path[k]) * 0.55); path[k] = m; } }
    }
  }
  yield 0.78;
  return { lay: lay.name, h, wet, path, biome, regions, lake, isles, rivers, sites, trails, bridges, bed, seed };
}
const T = new Float32Array(N * N), W = new Float32Array(N * N);
export function at(h, x, z) { x = clamp((x + HALF) / S, 0, N - 1.001); z = clamp((z + HALF) / S, 0, N - 1.001); const i = floor(x), j = floor(z), u = x - i, v = z - j, k = j * N + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + N] * (1 - u) + h[k + N + 1] * u) * v; }

// Rain: thousands of drops each carry a little earth downhill, leaving gullies and fans.
export function* erode(h, r) {
  const DROPS = 42000;
  for (let q = 0; q < DROPS; q++) {
    if (q % 7000 === 0) yield 0.36 + (q / DROPS) * 0.2;
    let x = r.range(4, N - 5), z = r.range(4, N - 5), dx = 0, dz = 0, v = 1, water = 1, load = 0;
    for (let t = 0; t < 40; t++) {
      const i = floor(x), j = floor(z), u = x - i, w = z - j, k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1], gx = (b - a) * (1 - w) + (d - c) * w, gz = (c - a) * (1 - u) + (d - b) * u, y = (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
      if (y < 0) break;
      dx = dx * 0.1 - gx * 0.9; dz = dz * 0.1 - gz * 0.9;
      const l = sqrt(dx * dx + dz * dz); if (l < 1e-6) break;
      dx /= l; dz /= l; x += dx; z += dz;
      if (x < 3 || z < 3 || x > N - 4 || z > N - 4) break;
      const fall = at(h, x * S - HALF, z * S - HALF) - y, room = max(-fall, 0.02) * v * water * 5;
      if (load > room || fall > 0) { const s = fall > 0 ? min(fall, load) : (load - room) * 0.3; load -= s; h[k] += s * (1 - u) * (1 - w); h[k + 1] += s * u * (1 - w); h[k + N] += s * (1 - u) * w; h[k + N + 1] += s * u * w; }
      else { const s = min((room - load) * 0.26, -fall) * 0.25; load += s * 4; h[k] -= s; h[k + 1] -= s; h[k + N] -= s; h[k + N + 1] -= s; }
      v = sqrt(max(0, v * v - fall * 3)); water *= 0.97;
    }
  }
}
