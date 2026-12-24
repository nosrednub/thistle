// Small animals in a spot of trouble. A seeker who stops to help one is thanked with a hint, never
// an answer: each ends a good few steps wide of whoever is hiding. The referee moves them, so
// everybody sees the same bird in the same place, and a hider can watch it coming.
import { stream } from "./world.js";
const { hypot, min, max, sin, cos, atan2, PI } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
export const FRIENDS = {
  robin: { say: "Free the robin", busy: "Untangling the robin", need: 2.4, done: "The robin is free. Follow it!" },
  jar: { say: "Open the jar", busy: "Opening the jar", need: 1.6, done: "The fireflies drift off. See which way they go" },
  squirrel: { say: "Help the squirrel dig", busy: "Digging for its acorn", need: 3, done: "The squirrel dashes off. Listen for it chattering" },
};
export const HELP = 2.6;
// Where they are is settled by the island and the round. A few are always within reach of the meeting place.
export function friendsFor(w, round, from) {
  const r = stream(w.seed, "friends", round), out = [], clear = (q) => out.every((o) => flat(o, q) > 48) && flat(q, from) > 26, dry = (q) => w.water(q.x, q.z) <= w.height(q.x, q.z);
  const beside = (o, gap) => { for (let k = 0; k < 10; k++) { const a = r.next() * 2 * PI, x = o.x + cos(a) * gap, z = o.z + sin(a) * gap, y = w.height(x, z), q = { x, y, z }; if (dry(q) && Math.abs(y - o.y) < 1.4 && !w.col.touches(x, y + 0.85, z, 0.42) && !w.bushes.some((b) => flat(b, q) < b.r + 0.6) && w.col.slope(x, z)[1] > 0.82) return q; } };
  const take = (kind, list, gap, n, reach) => { let left = n; for (const o of r.shuffle(list.filter((q) => flat(q, from) < reach))) { if (!left) break; const q = gap ? beside(o, gap(o)) : { x: o.x, y: o.y, z: o.z }; if (q && clear(q)) out.push({ kind, ...q }), left--; } };
  const bushes = w.bushes.filter((b) => !b.heap), trees = w.flora.filter((f) => f.k.tree && f.k.kind !== "pine"), odd = w.spots.filter((q) => !q.added && !["bush", "grass", "tall grass"].includes(q.owner));
  // Underground there are no birds, and nobody waits out on the hillside.
  if (w.deep) { const below = (q) => hypot(q.x, q.z) < 230 && w.col.ray(q.x, q.y + 1.6, q.z, 0, 1, 0, 90); take("squirrel", trees.filter(below), () => 2.3, 4, 600); take("jar", odd.filter(below), null, 5, 600); }
  else for (const [reach, n] of [[230, 1], [600, 2]]) { take("robin", bushes, (b) => b.r + 0.95, n, reach); take("squirrel", trees, () => 2.3, n, reach); take("jar", odd, null, n, reach); }
  return out.map((q, id) => ({ id, ...q, yaw: r.next() * 6.28, state: "stuck", t: 0 }));
}
// A place near somebody, but not on top of them
const wide = (h, rng, lo, hi) => { const a = rng() * 2 * PI, d = lo + rng() * (hi - lo); return { x: h.x + cos(a) * d, z: h.z + sin(a) * d }; };
export function thank(w, f, by, h, rng) {
  Object.assign(f, { state: "off", t: 0, by });
  if (!h) return (f.goal = null); // nobody to be felt: it is simply glad to go
  if (f.kind === "robin") f.goal = wide(h, rng, 9, 15);
  else if (f.kind === "jar") { const q = wide(h, rng, 4, 12), d = max(1, flat(q, f)), l = min(d, 75); f.goal = { x: f.x + ((q.x - f.x) / d) * l, z: f.z + ((q.z - f.z) / d) * l }; }
  else {
    const near = w.flora.filter((q) => q.k.tree && flat(q, h) > 7 && flat(q, h) < 45), t = near[Math.floor(rng() * near.length)], g = t ? { x: t.x, z: t.z, up: 4 } : wide(h, rng, 10, 18);
    Object.assign(f, { x: g.x, z: g.z, y: (t ? t.y : max(w.height(g.x, g.z), w.water(g.x, g.z), h.y - 3)) + (g.up || 0.2), goal: { x: g.x, z: g.z }, state: "sing" });
  }
  f.goal.y = h.y;
}
// Once freed. leader is where the one who helped is now. True when it has gone for good.
export function lead(w, f, leader, dt) {
  // Over open sky there is no floor, so it keeps to the height of whoever it is looking for
  f.t += dt; const floor = (x, z) => { const y = max(w.under ? w.under(x, z, f.y + 3) : w.height(x, z), w.water(x, z)); return y > -20 ? y : f.goal.y - 2; };
  if (!f.goal) { f.y += dt * 4; return f.t > 5; }
  if (f.kind === "squirrel") return f.t > 75;
  const d = flat(f, f.goal), bird = f.kind === "robin";
  if (f.state === "off" && d < 1.5) (f.state = "sing"), (f.t = 0), (f.at = 0);
  if (f.state === "sing") {
    if (!bird) return f.t > 6;
    f.at += dt * 0.9; const x = f.goal.x + cos(f.at) * 5, z = f.goal.z + sin(f.at) * 5, k = 1 - Math.exp(-2 * dt); f.yaw = atan2(x - f.x, z - f.z); f.x += (x - f.x) * k; f.z += (z - f.z) * k; f.y += (floor(f.x, f.z) + 5 - f.y) * k; return f.t > 40;
  }
  // The robin waits for whoever freed it, and gives up only after a long while
  const waits = bird && (!leader || flat(f, leader) > 21); f.waits = waits;
  if (f.t > (bird ? 260 : 40)) return true;
  if (!waits) { const v = (bird ? 7.4 : 4.2) * dt; f.yaw = atan2(f.goal.x - f.x, f.goal.z - f.z); f.x += ((f.goal.x - f.x) / d) * min(d, v); f.z += ((f.goal.z - f.z) / d) * min(d, v); }
  const ahead = floor(f.x + sin(f.yaw) * 6, f.z + cos(f.yaw) * 6), want = max(floor(f.x, f.z), waits ? -99 : ahead) + (bird ? (waits ? 2.4 : 4) : 1.8); f.y += (want - f.y) * (1 - Math.exp(-(want > f.y ? 5 : 2) * dt));
  return false;
}
