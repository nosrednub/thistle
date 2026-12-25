// The course for the Three Ways Race: over the water, across the land and through the air. It is worked
// out from the finished island and changes nothing on it, so an island that people like stays as it was,
// and the same island always gives the same course and the same time to beat.
//
// It is planned backwards. First a column of rising wind with a campfire within easy gliding reach, which every
// animal can ride. Then a way on foot to that wind from the shore of the lake. Then a way
// across the lake to that shore, with room for eight boats at the far end of it.
import { stream } from "./world.js";
const { hypot, min, max, abs, sin, cos, atan2, round, PI } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => min(b, max(a, v));
const C = 2, B = 4; // metres to a cell, on land and on water
export const LANES = 8;

// Nearest first
class Heap {
  constructor() { this.q = []; }
  add(k, v) { const { q } = this; let i = q.length; q.push([k, v]); while (i) { const p = (i - 1) >> 1; if (q[p][0] <= q[i][0]) break; [q[p], q[i]] = [q[i], q[p]]; i = p; } }
  take() { const { q } = this, top = q[0], last = q.pop(); if (q.length) { q[0] = last; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < q.length && q[c][0] < q[m][0]) m = c; if (m === i) break; [q[m], q[i]] = [q[i], q[m]]; i = m; } } return top; }
}
// Points every so often along a line, each with how far along it lies and which way it heads
function along(pts) {
  const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + flat(pts[i], pts[i - 1]));
  const at = (d) => { d = clamp(d, 0, s.at(-1)); let i = 1; while (i < pts.length - 1 && s[i] < d) i++; const a = pts[i - 1], b = pts[i], u = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: atan2(b.x - a.x, b.z - a.z) }; };
  return { long: s.at(-1), at };
}
// The same way with the corners cut wherever there is nothing in between
function pull(pts, free) {
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) { let j = min(pts.length - 1, i + 40); while (j > i + 1 && !free(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}

// Every place that can be walked to from the foot of the wind, and how far that is
function walks(w, from, most) {
  // Round caves and houses rather than through them, and never through a wall between two cells
  const solid = w.things.filter((q) => ["cave", "cottage", "tower", "ruin", "wreck", "elder", "burrow", "hut", "barn", "mill"].includes(q.k.kind) && flat(q, from) < most).map((q) => ({ x: q.x, z: q.z, r: q.k.shape.r * (q.s || 1) * 0.92 }));
  const ground = new Map(), key = (i, j) => i * 4096 + j, cell = (i, j) => {
    const k = key(i, j); if (ground.has(k)) return ground.get(k);
    const x = i * C, z = j * C, y = w.height(x, z), wet = w.water(x, z) - y; let v = null;
    if (hypot(x, z) < 480 && !solid.some((q) => abs(q.x - x) < q.r && abs(q.z - z) < q.r && hypot(q.x - x, q.z - z) < q.r) && wet < 0.95 && w.col.slope(x, z)[1] > 0.76 && !w.col.touches(x, y + 0.95, z, 0.6)) v = { x, y, z, wet, cost: (w.path[(round((z + 512) / 2)) * 513 + round((x + 512) / 2)] > 0.3 ? 0.8 : 1) * (wet > 0.1 ? 1.7 : 1) };
    ground.set(k, v); return v;
  };
  const i0 = round(from.x / C), j0 = round(from.z / C), seen = new Map(), h = new Heap(); let first = null;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = cell(i0 + a, j0 + b); if (q && (!first || flat(q, from) < flat(first, from))) first = Object.assign(q, { i: i0 + a, j: j0 + b }); }
  if (!first) return null;
  h.add(0, { i: first.i, j: first.j, from: null, long: 0, q: first });
  while (h.q.length) {
    const [d, n] = h.take(), k = key(n.i, n.j); if (seen.has(k)) continue; seen.set(k, n); if (n.long > most) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (seen.has(key(n.i + a, n.j + b))) continue; const q = cell(n.i + a, n.j + b); if (!q) continue;
      const l = hypot(a, b) * C, up = abs(q.y - n.q.y) / l; if (up > 0.85 || (a && b && (!cell(n.i + a, n.j) || !cell(n.i, n.j + b)))) continue;
      if (!w.col.clear(n.q.x, n.q.y + 0.7, n.q.z, q.x, q.y + 0.7, q.z)) continue;
      h.add(d + l * q.cost * (1 + up * 0.9), { i: n.i + a, j: n.j + b, from: n, long: n.long + l, q });
    }
  }
  return seen;
}

// Across the lake from this landing: how far each place is by boat, and the way back
function rows(w, level, landing) {
  const moored = w.items.filter((q) => abs(q.y - level) < 3 && flat(q, w.lake) < w.lake.r + 80), memo = new Map(), key = (i, j) => i * 4096 + j, open = (x, z) => abs(w.water(x, z) - level) < 0.2 && moored.every((q) => abs(q.x - x) > 4.5 || abs(q.z - z) > 4.5) && level - w.height(x, z) > 1.3 && !w.col.touches(x, level + 0.4, z, 1.5), cell = (i, j) => { const k = key(i, j); if (!memo.has(k)) memo.set(k, open(i * B, j * B) && open(i * B + 2, j * B) && open(i * B - 2, j * B) && open(i * B, j * B + 2) && open(i * B, j * B - 2)); return memo.get(k); };
  const i0 = round(landing.x / B), j0 = round(landing.z / B); let a = null, near = 22;
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = (i0 + i) * B, z = (j0 + j) * B, d = flat({ x, z }, landing); if (d < near && cell(i0 + i, j0 + j) && w.col.clear(x, level - 0.3, z, landing.x, level + 0.3, landing.z)) (near = d), (a = { i: i0 + i, j: j0 + j, x, z, d: 0, from: null }); }
  if (!a) return null;
  const seen = new Map(), h = new Heap(); h.add(0, a);
  while (h.q.length) { const [d, n] = h.take(), k = key(n.i, n.j); if (seen.has(k)) continue; n.d = d; seen.set(k, n); if (d > 300) continue; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = n.i + p, j = n.j + q; if (!seen.has(key(i, j)) && cell(i, j) && (!p || !q || (cell(n.i + p, n.j) && cell(n.i, n.j + q)))) h.add(d + hypot(p, q) * B, { i, j, x: i * B, z: j * B, from: n }); } }
  const free = (p, q) => { const l = flat(p, q); for (let s = 0; s <= l; s += 2) for (const o of [-2.4, 0, 2.4]) { const u = s / (l || 1), x = p.x + (q.x - p.x) * u + ((q.z - p.z) / (l || 1)) * o, z = p.z + (q.z - p.z) * u - ((q.x - p.x) / (l || 1)) * o; if (!open(x, z)) return false; } return true; };
  return { seen, open, free };
}
// Two rows of four boats, all with open water ahead
function grid(q, yaw, open) { const out = []; for (let i = 0; i < LANES; i++) { const side = (i % 4) * 3.8 - 5.7, back = i < 4 ? 0 : 7, x = q.x + cos(yaw) * side - sin(yaw) * back, z = q.z - sin(yaw) * side - cos(yaw) * back; for (const d of [-2.4, 0, 3]) if (!open(x + sin(yaw) * d, z + cos(yaw) * d)) return null; out.push({ x, z, yaw }); } return out; }

function water(w, level, landing) {
  const lake = rows(w, level, landing); if (!lake) return null;
  const from = [...lake.seen.values()].filter((n) => n.d > 105 && n.d < 235).sort((a, b) => b.d - a.d);
  for (let t = 0; t < from.length; t += 1 + (t >> 2)) {
    const back = []; for (let n = from[t]; n; n = n.from) back.push({ x: n.x, z: n.z });
    const way = pull(back, lake.free), line = along(way), start = grid(way[0], line.at(1).yaw, lake.open), ahead = line.at(min(line.long, 26)); if (!start || !start.every((q) => lake.free(q, ahead))) continue;
    // Three hoops under water, as near the landing as it is deep enough
    for (let s = line.long - 26; s > max(60, line.long - 95); s -= 4) {
      const hoops = [0, 12, 24].map((d, i) => { const q = line.at(s + d), bed = level - w.height(q.x, q.z), y = level - min(i === 1 ? 4 : 3, bed - 2.5); return { k: "dive", x: q.x, y, z: q.z, r: 2.3, yaw: q.yaw, bed }; });
      if (hoops.some((q) => q.bed < 5 || w.col.touches(q.x, q.y, q.z, 2)) || hoops.some((q, i) => i && !w.col.clear(hoops[i - 1].x, hoops[i - 1].y, hoops[i - 1].z, q.x, q.y, q.z))) continue;
      const end = s - 9, gates = [0.36, 0.7, 1].map((u) => { const q = line.at(end * u); return { k: "row", x: q.x, y: level, z: q.z, r: 6.5, yaw: q.yaw }; });
      return { start: start.map((q) => ({ ...q, y: level })), way, gates: [...gates, ...hoops.map(({ bed, ...q }) => q)], long: line.long };
    }
  }
  return null;
}

// The part of the walk where leaving the path pays best: along a rope, or up on a gust of wind that only blows
// for the race. The gate in between is taken away, so that either way round is fair.
function shortcut(w, line, gates) {
  let best = null, top = 0; const spots = gates.map((g) => g.s);
  for (let i = 0; i + 2 < gates.length; i++) {
    const a = gates[i], b = gates[i + 2], long = spots[i + 2] - spots[i];
    for (const q of w.ropes) if (!q.steep) for (const [p, o] of [[q.a, q.b], [q.b, q.a]]) { const foot = w.height(p.x, p.z); if (p.y - foot > 3 || flat(a, p) > 45) continue; const save = long - flat(a, p) - flat(p, o) * 0.8 - flat(o, b); if (save > top + 8) (top = save), (best = { drop: i + 1, rope: true, at: { x: p.x, y: foot, z: p.z } }); }
  }
  for (let i = 0; i + 2 < gates.length; i++) {
    const a = gates[i], b = gates[i + 2], long = spots[i + 2] - spots[i], base = Math.max(a.y, b.y);
    for (const d of [9, 13, 17]) for (const o of [0, 5, -5, 9, -9]) {
      const q = line.at(a.s + d), x = q.x + cos(q.yaw) * o, z = q.z - sin(q.yaw) * o, y = w.height(x, z), h = max(y + 24, b.y + flat({ x, z }, b) / 5 + 9);
      if (w.water(x, z) > y - 0.2 || h - y > 46 || w.col.touches(x, y + 1.6, z, 1.3) || !w.col.clear(x, y + 1, z, x, h + 1, z) || w.updrafts.some((u) => flat(u, { x, z }) < 12)) continue;
      if (![-2, 0, 2].every((k) => w.col.clear(x + k, h - 4, z, b.x + k, b.y + 3, b.z))) continue;
      const save = long - flat({ x, z }, b) * 0.75 - 22 + (base - a.y) * 0.4; if (save > top) (top = save), (best = { drop: i + 1, gust: { x, y, z, r: 3.2, h }, at: { x, y, z } });
    }
  }
  return best && { ...best, save: round(top) };
}

function build(w, level, up, fire) {
  const land = walks(w, up, 470); if (!land) return null;
  const shores = [...land.values()].filter((n) => n.q.wet > 0.35 && n.q.wet < 0.92 && abs(w.water(n.q.x, n.q.z) - level) < 0.2 && n.long > 150).sort((a, b) => abs(a.long - 330) - abs(b.long - 330)), tried = [];
  for (const n of shores) {
    if (tried.length > 5) break; if (tried.some((q) => flat(q, n.q) < 26)) continue; tried.push(n.q);
    const lake = water(w, level, n.q); if (!lake) continue;
    const path = []; for (let q = n; q; q = q.from) path.push({ x: q.q.x, y: q.q.y, z: q.q.z });
    const line = along(path), high = (q) => ({ ...q, y: w.height(q.x, q.z) }), count = max(3, round(line.long / 62)); let gates = [];
    const clear = (s) => { const q = line.at(s); return !w.bushes.some((b) => flat(b, q) < b.r + 2.6) && !w.flora.some((b) => b.k.shape && flat(b, q) < 2.6 + min(1, b.k.shape.r * 0.2)); };
    for (let i = 0; i < count; i++) { const at = (line.long * i) / count, s = i ? at + ([0, 4, -4, 8, -8, 12, -12, 16, -16].find((o) => clear(at + o)) ?? 0) : 0; gates.push({ k: i ? "land" : "shore", s, ...high(line.at(s)), r: 6 }); }
    gates.push({ k: "wind", s: line.long, x: up.x, y: up.y, z: up.z, yaw: line.at(line.long).yaw, r: 4.4 });
    const short = shortcut(w, line, gates); if (short) gates = gates.filter((_, i) => i !== short.drop);
    // Hoops in the air on the way down. They are a bonus: each gives speed and a little height.
    const yaw = atan2(fire.x - up.x, fire.z - up.z), d = flat(fire, up), rings = [];
    for (const u of [0.24, 0.46, 0.68]) { const s = d * u, q = { x: up.x + sin(yaw) * s, y: up.h - 5 - s * 0.15, z: up.z + cos(yaw) * s, yaw, r: 4.2 }; if (q.y - w.height(q.x, q.z) > 7 && !w.col.touches(q.x, q.y, q.z, 4)) rings.push(q); }
    const all = [...lake.gates, ...gates.map(({ s, ...q }) => q), { k: "fire", x: fire.x, y: fire.y, z: fire.z, r: 5.5, yaw }];
    return { gates: all, rings, start: lake.start, row: lake.way, land: path, up: { x: up.x, y: up.y, z: up.z, h: up.h, r: up.r }, gust: short?.gust || null, guide: short ? { ...short.at, rope: !!short.rope } : null, fire: fire.id, long: { water: round(lake.long), land: round(line.long), air: round(d) } };
  }
  return null;
}

// The course of this island, or null if there is no room for one here.
export function course(w) { return (w.course ??= [plan(w)])[0]; }
function plan(w) {
  if (w.sky || w.deep || !w.lake || !w.kit.boat) return null; // their pools are too small to row across
  const level = w.items.filter((q) => q.kind === "boat").map((q) => w.water(q.x, q.z)).find((y) => abs(y - w.lake.y) < 1) ?? w.lake.y, r = stream(w.seed, "race"), pairs = [];
  const sky = (q, y, r, most) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].filter(([a, b]) => !w.col.clear(q.x + a, q.y + 2.4, q.z + b, q.x + a, y, q.z + b)).length <= most; // nothing hangs over it
  for (const u of w.updrafts) {
    const off = flat(u, w.lake) - w.lake.r; if (off > 300 || w.water(u.x, u.z) > u.y + 0.2 || !sky(u, u.h, 1.8, 0)) continue;
    for (const f of w.hearths) {
      const d = flat(u, f), top = u.h - 7, drop = top - f.y; if (d < 85 || d > 215 || drop < d / 5 + 5 || drop > d / 5 + 70 || !sky(f, max(top, f.y + 40), 2.5, 1)) continue;
      if (![-3, 0, 3].every((o) => w.col.clear(u.x + o, top, u.z, f.x + o, f.y + 5, f.z) && w.col.clear(u.x + o, top, u.z, f.x + o, max(f.y + 5, top - d * 0.16), f.z))) continue;
      pairs.push({ u, f, v: abs(d - 160) * 0.5 + abs(off - 90) * 0.4 + r.next() * 60 });
    }
  }
  pairs.sort((a, b) => a.v - b.v); const dead = new Set();
  for (const { u, f } of pairs) { if (dead.has(u)) continue; if (dead.size > 6) break; const c = build(w, level, u, f); if (c) return c; dead.add(u); }
  return null;
}
