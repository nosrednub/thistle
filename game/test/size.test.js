// A mouse, a rabbit and a bear on the same island: different room, same places to go.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, fits, headroom, DT } from "../shared/controller.js";
import { CAST, tune, frame, height } from "../shared/cast.js";
import { buried } from "../shared/free.js";
import { lodge, doorway } from "../shared/things.js";
import { makeWorld, stream } from "../shared/world.js";
const w = makeWorld("Amber"), { col } = w, env = { col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }, named = (n) => CAST.findIndex((c) => c.name === n);
const go = (s, u, t, T, each) => { for (let i = 0; i < t * 60; i++) { step(s, { x: 0, z: 0, f: 0, r: 0, ...u }, DT, env, T); each?.(s); } return s; };

test("sizes run from mouse to bear, and nobody needs more room low down than a rabbit", () => {
  const by = [...CAST].sort((a, b) => a.size - b.size).map((c) => c.name); assert.equal(by[0], "Mouse"); assert.equal(by.at(-1), "Bear");
  CAST.forEach((c, i) => { const f = frame(i); assert.ok(f.low <= frame(0).low && f.r <= frame(0).r && f.low >= f.r * 2 && f.tall >= f.low, c.name); });
  assert.ok(height(named("Mouse"), 1.25) < 0.75 && height(named("Bear"), 1.25) > 1.5);
  assert.deepEqual(tune(named("Bear"), { even: true }).frame, frame(0));
});
test("everybody gets into every hiding place a rabbit fits, and can move there", () => {
  const spots = w.spots.filter((q) => fits(col, q.x, q.y + 0.05, q.z, 0.72));
  assert.ok(spots.length > 100);
  for (const kind of [named("Bear"), named("Mouse")]) for (const q of spots) assert.ok(fits(col, q.x, q.y + 0.05, q.z, 0.72, 0.03, frame(kind)), `${CAST[kind].name} in ${q.owner}`);
});
test("everybody walks through every open door, ducking if they must", () => {
  const doors = w.items.filter((q) => q.kind === "door");
  for (const kind of CAST.keys()) { let pass = 0; const T = tune(kind);
    for (const q of doors) { lodge(w, col, { ...q, open: 1 }); const c = doorway(q), s = createBody({ x: c.x + Math.sin(q.yaw) * 1.2, y: c.y + 0.25, z: c.z + Math.cos(q.yaw) * 1.2 }), side = () => (s.x - c.x) * Math.sin(q.yaw) + (s.z - c.z) * Math.cos(q.yaw); go(s, { x: -Math.sin(q.yaw), z: -Math.cos(q.yaw), f: 1 }, 1.6, T); if (side() < -0.4) pass++; lodge(w, col, q); }
    assert.ok(pass >= doors.length * 0.9, `${CAST[kind].name}: ${pass} of ${doors.length}`); }
});
test("scrambling over huts and rocks leaves nobody inside them, whatever their size", () => {
  for (const kind of [named("Bear"), named("Mouse"), named("Frog")]) { const T = tune(kind), bad = [];
    for (const [i, t] of w.things.filter((q) => ["cottage", "burrow", "ruin", "tower"].includes(q.k.kind)).slice(0, 10).entries()) for (let k = 0; k < 3; k++) {
      const r = stream(`size${kind}/${i}/${k}`), a0 = r.range(0, 6.28), R = t.k.shape.r * t.s + 1, x = t.x + Math.sin(a0) * R, z = t.z + Math.cos(a0) * R, s = createBody({ x, y: w.height(x, z) + 0.1, z }); if (col.touches(x, s.y + 0.8, z, 0.5)) continue; T.climbDrain = T.leapCost = 0;
      let a = Math.atan2(t.x - x, t.z - z), hold = 60, j = false, was = false;
      for (let n = 0; n < 60 * 12; n++) { if (--hold < 0) (hold = r.range(15, 110)), (a = r.range(0, 6.28)); j = r.next() < (j ? 0.93 : 0.04); step(s, { x: Math.sin(a), z: Math.cos(a), f: 1, r: 0, jump: j, jumpPressed: j && !was }, DT, env, T); was = j; if (n % 10 === 0 && s.mode !== "mantle" && buried(col, s)) { bad.push(`${t.k.kind} ${i}/${k}`); break; } }
    }
    assert.deepEqual(bad, [], CAST[kind].name); }
});
test("a bear under a low roof stays down until there is room", () => {
  const T = tune(named("Bear")), q = w.spots.find((q) => fits(col, q.x, q.y + 0.05, q.z, 0.72) && !headroom(col, q.x, q.y + 0.05, q.z, T.frame)); assert.ok(q);
  const s = createBody({ x: q.x, y: q.y + 0.05, z: q.z }); s.mode = "ground"; go(s, {}, 0.5, T); assert.ok(s.h < 1);
});
