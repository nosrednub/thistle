import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, stream } from "../shared/world.js";

// Flood a grid of capsule-sized cells that stay within reach of a surface. The rabbit
// climbs, jumps and crawls, so a connected cell is a place it can physically get to.
function flood(w) {
  const S = 0.34, R = 0.33, { col } = w, seen = new Map(), start = w.spawns[0];
  const key = (i, j, k) => (i + 200) * 160000 + (j + 200) * 400 + k + 200;
  const q = [[Math.round(start.x / S), Math.round((start.y + 0.7) / S), Math.round(start.z / S)]];
  seen.set(key(...q[0]), true);
  while (q.length) {
    const [i, j, k] = q.pop();
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const x = i + a, y = j + b, z = k + c, id = key(x, y, z);
      if (seen.has(id) || Math.hypot(x * S, z * S) > 43 || y * S > 34) continue;
      if (col.touches(x * S, y * S, z * S, R * 0.85) || !col.touches(x * S, y * S, z * S, 1.15)) {
        seen.set(id, false);
        continue;
      }
      seen.set(id, true);
      q.push([x, y, z]);
    }
  }
  return (s) => {
    for (let i = -1; i <= 1; i++) for (let j = 0; j <= 2; j++) for (let k = -1; k <= 1; k++)
      if (seen.get(key(Math.round(s.x / S) + i, Math.round((s.y + 0.3) / S) + j, Math.round(s.z / S) + k))) return true;
    return false;
  };
}
const seeds = (process.env.SEEDS || "Amber,Moss,Redleaf,Bellwater").split(",");
for (const seed of seeds)
  test(`${seed}: spots are roomy, reachable and varied`, () => {
    const w = makeWorld(seed), ok = flood(w);
    const cut = w.spots.filter((s) => !ok(s)).map((s) => s.id), kinds = new Set(w.spots.map((s) => s.kind));
    const mix = {}; for (const s of w.sites) mix[s.kind] = (mix[s.kind] || 0) + 1;
    console.log(seed, w.mood.name, w.land, "tris", w.col.tags.length, "sites", w.sites.length, "spots", w.spots.length, "zips", w.zips.length, "bridges", w.bridges, JSON.stringify(mix));
    assert.ok(w.sites.length >= 12);
    assert.deepEqual(cut, []);
    assert.deepEqual(w.motes.filter((m) => !ok({ ...m, y: m.y - 0.6 })), [], "every mote can be collected");
    assert.equal(w.lanterns.length, 8);
    assert.deepEqual(w.lanterns.filter((l) => !ok(l)), [], "every lantern can be reached");
    for (const k of ["crate", "barrel", "leaves", "bough"]) assert.ok(w.items.some((q) => q.kind === k), `has a ${k}`);
    assert.ok(w.spots.length >= 50 && kinds.size >= 8, `${w.spots.length} spots, ${kinds.size} kinds`);
    assert.ok(w.zips.length + w.bridges >= 2);
  });
test("the same seed is the same world, a different seed is not", () => {
  const a = makeWorld("x1"), b = makeWorld("x1"), c = makeWorld("x2");
  assert.deepEqual(a.spots, b.spots);
  assert.deepEqual(a.col.t, b.col.t);
  assert.notDeepEqual(a.sites, c.sites);
  assert.notEqual(stream("a", "b").next(), stream("a", "c").next());
});
