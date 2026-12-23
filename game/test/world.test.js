import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWorld, fitsLow } from "../shared/world.js";
import { createBody, step, DT } from "../shared/controller.js";
const seeds = (process.env.SEEDS || "Amber,Moss,Redleaf").split(",");
const worlds = new Map(), world = (s) => worlds.get(s) || (worlds.set(s, makeWorld(s)), worlds.get(s));
export { world };
const print = (w) => { let a = 0; for (let i = 0; i < w.h.length; i += 7) a = (a * 31 + Math.round(w.h[i] * 1000)) | 0; for (const t of w.things) a = (a * 31 + Math.round(t.x * 100) + Math.round(t.y * 100)) | 0; return [a, w.flora.length, w.spots.length, w.ropes.length].join(); };

test("the same seed always grows the same world, and another seed does not", () => {
  const w = world(seeds[0]);
  assert.equal(print(makeWorld(seeds[0])), print(w));
  assert.notEqual(print(world(seeds[1])), print(w));
});
for (const seed of seeds) {
  test(`${seed}: a big island with a lake, isles, regions and plenty of places to hide`, () => {
    const w = world(seed); let dry = 0; for (const y of w.h) if (y > 0.3) dry += 4;
    assert.ok(dry > 400000, `${dry} square metres`);
    assert.ok(w.h.reduce((a, b) => Math.max(a, b)) > 120);
    assert.equal(w.land.isles.length, 5);
    for (const q of w.land.isles) assert.ok(w.height(q.x, q.z) > w.lake.y, "the isles stand above the lake");
    assert.ok(new Set(w.regions.map((q) => q.kind)).size >= 9);
    assert.ok(w.spots.length > 250, `${w.spots.length} hiding places`);
    assert.ok(new Set(w.spots.map((q) => q.owner)).size >= 10, "of many kinds");
    assert.equal(w.spawns.length, 8);
  });
  test(`${seed}: a curled-up body fits every hiding place, and none is under water`, () => {
    const w = world(seed);
    for (const s of w.spots) { assert.ok(fitsLow(w.col, s.x, s.y + 0.01, s.z), `${s.owner} ${s.id}`); assert.ok(w.water(s.x, s.z) - s.y < 0.3); }
  });
  test(`${seed}: hiding places are spread over the whole island`, () => {
    const w = world(seed), cells = new Set(w.spots.map((s) => `${Math.floor(s.x / 128)},${Math.floor(s.z / 128)}`));
    assert.ok(cells.size >= 22, `${cells.size} of the 128 m squares`);
    const near = w.spots.filter((s) => Math.hypot(s.x - w.home.x, s.z - w.home.z) < 80).length;
    assert.ok(near / w.spots.length < 0.35, "not all of them by the start");
  });
  test(`${seed}: ropes can be travelled in both directions`, () => {
    const w = world(seed); let ok = 0, n = 0;
    for (const q of w.ropes) for (const [from, to, u0] of [[q.a, q.b, 0.03], [q.b, q.a, 0.97]]) {
      n++;
      const s = createBody({ x: from.x, y: from.y - 1.6, z: from.z }), l = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      s.mode = "zip"; s.rope = { ...q, u: u0, v: 0 };
      const up = Math.sign(to.y - from.y), u = q.steep ? { x: 0, z: 0, f: up, r: 0 } : { x: (to.x - from.x) / l, z: (to.z - from.z) / l, f: 1, r: 0 };
      let near = 99; for (let i = 0; i < 60 * 90 && s.mode === "zip"; i++) { step(s, u, DT, { col: w.col, water: w.water, ropes: w.ropes, limit: w.limit }); near = Math.min(near, Math.hypot(s.x - to.x, s.y + 1.6 - to.y, s.z - to.z)); }
      if (near < 5) ok++;
    }
    assert.ok(ok / n > 0.93, `${ok} of ${n} arrive`);
  });
}
