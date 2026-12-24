// What is added once an island stands: campfires where people meet, and more places to hide.
// It draws on its own random numbers and comes last, so every island keeps its shape and name.
import { stream } from "./num.js";
const { sin, cos, PI, hypot, max, min, floor, abs } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
const N = 513, S = 2, HALF = 512; export const cell = (x, z) => min(N - 1, max(0, floor((z + HALF) / S + 0.5))) * N + min(N - 1, max(0, floor((x + HALF) / S + 0.5)));

// Nothing that is already here may be buried: hiding places, charms, ends of ropes, rising air.
export const taken = (w, x, y, z, r) => { const q = { x, z }, by = (o, k = 0) => flat(o, q) < r + k && abs(o.y - y) < 4; return w.spots.some((o) => by(o, 0.6)) || w.charms.some((o) => by(o, 0.8)) || w.spawns.some((o) => by(o, 1)) || w.ropes.some((o) => by(o.a, 1.2) || by(o.b, 1.2)) || w.updrafts.some((o) => flat(o, q) < r + o.r); };
// Is there level, dry, open ground of this size here?
export function open(w, x, z, r, tall = 9, level = 0.9) {
  const { col } = w, y = w.height(x, z); if (hypot(x, z) > 470 || y < max(0, w.water(x, z)) + 0.7) return null;
  for (let i = 0; i < 9; i++) { const u = x + (i ? cos(i * 0.785) * r : 0), v = z + (i ? sin(i * 0.785) * r : 0), h = w.height(u, v); if (abs(h - y) > r * 0.24 + 0.12 || col.slope(u, v)[1] < level || col.touches(u, h + 0.75, v, 0.5) || col.touches(u, h + 1.7, v, 0.5)) return null; }
  if (!col.clear(x, y + 1, z, x, y + tall, z) || w.items.some((q) => flat(q, { x, z }) < r + 0.9) || taken(w, x, y, z, r)) return null;
  return { x, y, z };
}
const around = (r, q, a, b) => { const t = r.next() * 2 * PI, d = r.range(a, b); return [q.x + sin(t) * d, q.z + cos(t) * d]; };
const HOMELY = ["village", "hamlet", "camp", "lodge", "ruin", "stones", "tower", "burrow", "elder", "arch", "treehouse"];

export function extras(w, seed, put, gather) {
  const r = stream(seed, "extras"), { land, col } = w, sites = land.sites;
  // ---- Campfires. The first is close to where everybody starts, the rest spread over the island.
  w.hearths = []; w.lilies = [];
  const name = (q) => (q.label && !q.label.startsWith("A ") ? q.label : `${w.regionAt(q.x, q.z).name.replace(/^The /, "")} ${q.kind === "treehouse" ? "treehouse" : q.kind}`);
  const kindle = (q) => {
    for (let t = 0; t < 200; t++) {
      const [x, z] = around(r, q, q.kind === "village" ? 3 : q.r * 0.5, q.r + 5 + t * 0.32), at = open(w, x, z, 2.7, 9, t < 110 ? 0.9 : 0.84); if (!at || w.path[cell(x, z)] > 0.85 && q.kind !== "village" || w.bushes.some((b) => flat(b, at) < 4)) continue;
      const spots = gather({ ...at, r: 3.2, kind: "hearth" }); if (spots.length < 8) continue;
      put("hearth", 0, x, at.y, z, r.next() * 6, 1, { label: "the campfire" }); w.hearths.push({ id: w.hearths.length, ...at, name: name(q), spots });
      for (let j = floor((z - 4 + HALF) / S); j <= (z + 4 + HALF) / S + 1; j++) for (let i = floor((x - 4 + HALF) / S); i <= (x + 4 + HALF) / S + 1; i++) { const d = hypot(i * S - HALF - x, j * S - HALF - z), k = j * N + i; if (d < 4.4) (w.grass[k] = 0), (w.path[k] = max(w.path[k], 0.75 * (1 - d / 6))); }
      return true;
    }
  };
  kindle(w.home);
  const rest = r.shuffle(sites.filter((q) => HOMELY.includes(q.kind) && q.isle == null && q !== w.home && q.y > 2));
  for (const gap of [230, 170, 130]) for (const q of rest) if (w.hearths.length < 9 && w.hearths.every((o) => flat(o, q) > gap)) kindle(q);
  // Nowhere level by the start? Then the nearest fire is where everybody meets first.
  w.hearths.sort((a, b) => flat(a, w.home) - flat(b, w.home)).forEach((h, i) => (h.id = i));
  w.hearths.forEach((h) => w.lights.push({ x: h.x, y: h.y + 0.9, z: h.z, c: "#ff9a4a", r: 11 }));
  // ---- Giant nests on the tops of things: hard to reach, and a long way to look up
  const tops = r.shuffle(w.things.filter((q) => ["spires", "arch", "pile", "ruin", "snag", "tower"].includes(q.k.kind))); let n = 0;
  for (const q of tops) {
    if (n > 5) break; let best = null; const R = q.k.shape.r * q.s;
    for (let t = 0; t < 26; t++) { const [x, z] = around(r, q, 0, R * 0.8), h = col.ray(x, q.y + 60, z, 0, -1, 0, 70); if (!h || h.ny < 0.72 || h.y < q.y + 5 || (best && h.y < best.y)) continue; if ([0, 1, 2, 3].every((i) => { const g = col.ray(x + cos(i * 1.57) * 0.8, h.y + 1.5, z + sin(i * 1.57) * 0.8, 0, -1, 0, 3); return g && abs(g.y - h.y) < 0.8; })) best = { x, y: h.y, z }; }
    if (best && !taken(w, best.x, best.y, best.z, 2.2)) put("nest", 0, best.x, best.y - 0.12, best.z, r.next() * 6, r.range(0.9, 1.1), null), n++;
  }
  // ---- Hollow pumpkins in the fields, washing by the cottages, heaps of leaves in the woods
  const region = (...kinds) => w.regions.filter((q) => kinds.includes(q.kind)), scatter = (list, count, size, lay) => { let m = 0; for (let t = 0; t < 420 && m < count && list.length; t++) { const g = list[t % list.length], [x, z] = around(r, g, 0, 130), at = open(w, x, z, size, 4, 0.86); if (!at || !["vale", "heath", "coast", "blossom", "birch", "deepwood", "glen"].includes(w.regionAt(x, z).kind) || w.path[cell(x, z)] > 0.25 || w.hearths.some((q) => flat(q, at) < 9)) continue; lay(at); m++; } };
  scatter(region("vale", "heath", "blossom"), 7, 2.1, (q) => { put("pumpkin", r.int(9), q.x, q.y - 0.1, q.z, r.next() * 6, r.range(0.85, 1.25), null); });
  scatter(region("birch", "deepwood", "blossom"), 16, 1.5, (q) => { const s = r.range(0.9, 1.3); put("heap", 0, q.x, q.y - 0.05, q.z, r.next() * 6, s, null); w.bushes.push({ x: q.x, y: q.y, z: q.z, r: 1.5 * s, heap: true }); w.spots.push({ x: q.x, y: q.y, z: q.z, kind: "leaf heap", yaw: 0, at: null, owner: "leaf heap" }); });
  for (const q of sites.filter((q) => ["village", "hamlet", "lodge"].includes(q.kind))) for (let t = 0, m = 0; t < 60 && m < (q.kind === "village" ? 3 : 1); t++) { const [x, z] = around(r, q, q.r * 0.45, q.r + 3), at = open(w, x, z, 2.3, 5); if (!at || w.hearths.some((h) => flat(h, at) < 8)) continue; put("washing", 0, x, at.y, z, r.next() * 6, 1, q); m++; }
  // ---- Lily pads in the shallows. Duck under and only bubbles give you away.
  for (let t = 0, m = 0; t < 600 && m < 14; t++) {
    const [x, z] = t % 3 ? around(r, land.lake, land.lake.r * 0.35, land.lake.r * 1.15) : around(r, { x: 0, z: 0 }, 40, 420), y = w.water(x, z); if (y < 0.3 || y - w.height(x, z) < 1.1 || y - w.height(x, z) > 5 || w.lilies.some((q) => flat(q, { x, z }) < 22) || col.touches(x, y, z, 2.6) || w.items.some((q) => flat(q, { x, z }) < 6)) continue;
    if ([0, 1, 2, 3].some((i) => w.water(x + cos(i * 1.57) * 3, z + sin(i * 1.57) * 3) - w.height(x + cos(i * 1.57) * 3, z + sin(i * 1.57) * 3) < 0.5)) continue;
    put("lily", 0, x, y, z, r.next() * 6, r.range(0.9, 1.2), null); w.lilies.push({ x, y, z, r: 2.7 }); m++;
  }
  w.spots.forEach((s, i) => { s.id ??= i; s.region ??= w.regionAt(s.x, s.z).name; });
}

// Twelve stars that come down around a fire: some along the way, some on top of things, some in
// the wind and along the ropes. The same fire always has the same ones, so a time can be beaten.
export function starfield(w, at, salt = 0) {
  const r = stream(w.seed, "stars", at.id, salt), out = [], near = (q, a, b) => { const d = flat(q, at); return d >= a && d <= b; }, add = (p) => p && out.every((q) => hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 13) && !w.col.touches(p.x, p.y, p.z, 0.25) && out.push(p);
  const fill = (list, n, make) => { for (const q of r.shuffle(list.slice())) { if (n <= 0) return; if (add(make(q))) n--; } };
  // One in a cave under water, and one on the bed of a lake or the sea
  fill((w.pockets || []).filter((q) => near(q, 0, 230)), 1, (q) => ({ ...q.star, y: q.ledge.y + 1, x: q.ledge.x, z: q.ledge.z, how: "cave" }));
  for (let t = 0, want = out.length + 1; w.pockets?.length && t < 400 && out.length < want; t++) { const [x, z] = around(r, at, 20, 190), y = w.height(x, z), d = w.water(x, z) - y; if (d > 3.5 && d < 13 && hypot(x, z) < 460) add({ x, y: y + 1, z, how: "bed" }); }
  fill(w.ropes.filter((q) => !q.steep && near({ x: (q.a.x + q.b.x) / 2, z: (q.a.z + q.b.z) / 2 }, 0, 200)), 2, ({ a, b, sag }) => { const u = r.range(0.35, 0.65); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - 4 * sag * u * (1 - u) - 1, z: a.z + (b.z - a.z) * u, how: "rope" }; });
  fill(w.updrafts.filter((q) => near(q, 0, 230)), 2, (q) => ({ x: q.x, y: q.y + min(26, (q.h - q.y) * 0.62), z: q.z, how: "wind" }));
  fill([...w.things, ...w.flora].filter((q) => !q.added && q.k.shape && !q.k.soft && q.k.kind !== "isle" && near(q, 12, 170) && q.k.shape.hi[1] * q.s > 3.4), 4, (q) => { const up = w.headroom ? w.headroom(q) : 70, h = w.col.ray(q.x, q.y + up, q.z, 0, -1, 0, up + 10); return h && h.y > q.y + 3 && h.ny > 0.35 ? { x: q.x, y: h.y + 1, z: q.z, how: "top" } : null; });
  fill(w.spots.filter((q) => !q.added && near(q, 14, 190) && !["bush", "grass"].includes(q.owner)), 12 - out.length, (q) => ({ x: q.x, y: q.y + 0.75, z: q.z, how: "nook" }));
  return out.slice(0, 12).map(({ x, y, z, how }) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, z: Math.round(z * 100) / 100, how }));
}
