import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWorld, fitsLow } from "../shared/world.js";
import { lodge, doorway, facing, rungs } from "../shared/things.js";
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
    assert.ok(new Set(w.regions.map((q) => q.kind)).size >= 7);
    assert.ok(w.spots.length > 250, `${w.spots.length} hiding places`);
    assert.ok(new Set(w.spots.map((q) => q.owner)).size >= 10, "of many kinds");
    assert.equal(w.spawns.length, 8);
  });
  test(`${seed}: a curled-up body fits every hiding place, and none is under water`, () => {
    const w = world(seed);
    for (const s of w.spots) { assert.ok(fitsLow(w.col, s.x, s.y + 0.01, s.z), `${s.owner} ${s.id}`); assert.ok(w.water(s.x, s.z, s.y) - s.y < 0.3); }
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

for (const seed of seeds) test(`${seed}: doors fill their doorways, ladders lead up, boats float, goods stand on something`, () => {
  const w = world(seed), of = (k) => w.items.filter((q) => q.kind === k), col = w.col.fork(); for (const q of w.items) lodge(w, col, q);
  assert.ok(of("door").length >= 12 && of("ladder").length >= 4 && of("boat").length >= 8, `${of("door").length} ${of("ladder").length} ${of("boat").length}`);
  let shut = 0, open = 0; const doors = of("door").filter((q) => !q.open);
  for (const q of doors) { const c = doorway(q), a = Math.sin(q.yaw), b = Math.cos(q.yaw), seen = () => [-0.45, 0, 0.45].some((s) => [0.5, 1.2].some((y) => col.clear(c.x + a * 0.6 + b * s, c.y + y, c.z + b * 0.6 - a * s, c.x - a * 0.6 + b * s, c.y + y, c.z - b * 0.6 - a * s))); if (!seen()) shut++; lodge(w, col, { ...q, open: 1 }); if (seen()) open++; lodge(w, col, q); }
  assert.equal(shut, doors.length); assert.equal(open, doors.length);
  let pass = 0; for (const q of doors) { lodge(w, col, { ...q, open: 1 }); const c = doorway(q), s = createBody({ x: c.x + Math.sin(q.yaw) * 1.2, y: c.y + 0.25, z: c.z + Math.cos(q.yaw) * 1.2 }); for (let i = 0; i < 90; i++) step(s, { x: -Math.sin(q.yaw), z: -Math.cos(q.yaw), f: 1, r: 0 }, DT, { col, water: w.water }); if (facing(q, s).off < -0.8) pass++; lodge(w, col, q); } assert.ok(pass >= doors.length * 0.9, `through ${pass} of ${doors.length}`);
  let up = 0; for (const q of of("ladder")) { const r = rungs(q), f = r.face, s = createBody({ x: q.x - f[0] * 1.2, y: q.y + 0.1, z: q.z - f[1] * 1.2 }); let top = s.y, zip = false; for (let i = 0; i < 60 * 7; i++) { step(s, { x: f[0], z: f[1], f: 1, r: 0 }, DT, { col, water: w.water, ropes: [...w.ropes, r] }); top = Math.max(top, s.y); zip ||= s.mode === "zip"; } if (zip && top > q.y + 3) up++; } assert.ok(up >= of("ladder").length * 0.8, `up ${up} of ${of("ladder").length}`);
  for (const q of of("boat")) { assert.ok(w.water(q.x, q.z) - w.height(q.x, q.z) > 0.3); assert.ok(!w.col.touches(q.x, q.y + 0.75, q.z, 0.7)); }
  for (const q of w.items) if (["crate", "barrel", "basket"].includes(q.kind)) { const c = w.col.fork(); for (const o of w.items) if (o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 2) lodge(w, c, o); const h = c.ray(q.x, q.y + 0.4, q.z, 0, -1, 0, 0.8); assert.ok(h, `${q.kind} in the air`); }
});
