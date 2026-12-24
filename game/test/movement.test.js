import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, DT, TUNE } from "../shared/controller.js";
import { makeWorld, stream } from "../shared/world.js";
const w = makeWorld("Amber"), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit };
const go = (s, u, t, e = env, each) => { for (let i = 0; i < t * 60; i++) { step(s, typeof u === "function" ? u(s, i) : { x: 0, z: 0, f: 0, r: 0, ...u }, DT, e); each?.(s, i); } return s; };
const still = {}, at = (q) => createBody({ ...q });
// Plain ground well away from anything
const open = () => { const r = stream("open"); for (;;) { const x = r.range(-350, 350), z = r.range(-350, 350), y = w.height(x, z); if (y > 4 && w.water(x, z) < y && w.col.slope(x, z)[1] > 0.985 && !w.col.touches(x, y + 1, z, 0.9) && [0, 1, 2, 3].every((i) => !w.col.touches(x + Math.sin(i * 1.57) * 6, w.height(x + Math.sin(i * 1.57) * 6, z + Math.cos(i * 1.57) * 6) + 1.2, z + Math.cos(i * 1.57) * 6, 0.6)) && w.ropes.every((q) => Math.hypot(q.a.x - x, q.a.z - z) > 20)) return { x, y: y + 0.1, z }; } };

test("standing still stays put", () => { const p = open(), s = go(at(p), still, 2); assert.equal(s.mode, "ground"); assert.ok(Math.hypot(s.x - p.x, s.z - p.z) < 0.3); });
test("runs, then sprints by itself", () => { const s = at(open()); go(s, { z: 1, f: 1 }, 0.6); assert.ok(Math.hypot(s.vx, s.vz) > 5); go(s, { z: 1, f: 1 }, 1.2); assert.ok(Math.hypot(s.vx, s.vz) > TUNE.run + 0.5 || s.mode !== "ground"); });
test("a held jump clears more than a metre and a half", () => { const s = go(at(open()), still, 0.5), y = s.y; let top = y; go(s, (_, i) => ({ x: 0, z: 0, f: 0, r: 0, jump: true, jumpPressed: i === 0 }), 0.6, env, (q) => (top = Math.max(top, q.y))); assert.ok(top - y > 1.5, `${top - y}`); });
test("climbs straight up the great cliffs and trees", () => {
  let ok = 0, n = 0;
  for (const k of ["elder", "tower", "spires", "cottage", "arch"]) for (const t of w.things.filter((q) => q.k.kind === k).slice(0, 2)) {
    n++; let best = 0;
    for (const a of [0.4, 1.6, 2.9, 4.4]) { const R = 14, x = t.x + Math.sin(a) * R, z = t.z + Math.cos(a) * R, h = w.col.ray(x, t.y + 1.2, z, -Math.sin(a), 0, -Math.cos(a), R); if (!h) continue; const s = at({ x: h.x + h.nx * 0.6, y: w.height(h.x, h.z) + 0.1, z: h.z + h.nz * 0.6 }), y = s.y; go(s, { x: -h.nx, z: -h.nz, f: 1 }, 8, env, (q) => (best = Math.max(best, q.y - y))); }
    if (best > 2.4) ok++;
  }
  assert.ok(ok >= n - 1, `${ok} of ${n}`);
});
test("overhanging eaves do not stop a climb: nearly every side of a cottage leads to its roof", () => {
  let ok = 0, n = 0;
  for (const t of w.things.filter((q) => q.k.kind === "cottage").slice(0, 6)) for (let a = 0; a < 6.28; a += 0.5) {
    const h = w.col.ray(t.x + Math.sin(a) * 14, t.y + 1.5, t.z + Math.cos(a) * 14, -Math.sin(a), 0, -Math.cos(a), 14); if (!h || Math.abs(h.ny) > 0.3) continue;
    const x = h.x + h.nx * 1.2, z = h.z + h.nz * 1.2, y = w.height(x, z); if (w.col.touches(x, y + 1, z, 0.4)) continue;
    let top = y; go(at({ x, y: y + 0.1, z }), { x: -h.nx, z: -h.nz, f: 1 }, 10, env, (s) => (top = Math.max(top, s.y))); n++; if (top - y > 3) ok++;
  }
  assert.ok(n > 20 && ok >= n * 0.85, `${ok} of ${n}`);
});
test("rising air opens the glider and lifts", () => { let ok = 0; for (const q of w.updrafts) { const s = at({ x: q.x, y: q.y + 3, z: q.z }), y = s.y; let top = y; go(s, still, 6, env, (b) => (top = Math.max(top, b.y))); if (top - y > 12) ok++; } assert.ok(ok / w.updrafts.length > 0.75, `${ok} of ${w.updrafts.length}`); });
test("holding jump in the air glides a long way", () => { const p = open(), s = at({ x: p.x, y: p.y + 45, z: p.z }), a = { x: s.x, z: s.z }, l = Math.hypot(s.x, s.z) || 1; go(s, { x: -p.x / l, z: -p.z / l, f: 1, jump: true }, 12); assert.ok(Math.hypot(s.x - a.x, s.z - a.z) > 60, `${Math.hypot(s.x - a.x, s.z - a.z)}`); });
test("swims in the lake and climbs out onto an isle", () => { const q = w.land.isles[0], s = at({ x: q.x, y: w.lake.y, z: q.z }); for (let d = 0; d < 80; d += 1) { s.x = q.x + d; if (w.water(s.x, s.z) - w.height(s.x, s.z) > 2) break; } s.y = w.lake.y - 0.5; go(s, still, 1); assert.equal(s.mode, "swim"); let top = 0; go(s, { x: -1, f: 1 }, 14, env, (b) => (top = Math.max(top, b.y))); assert.ok(top > w.lake.y + 1, `${top}`); });
test("nobody leaves the island or the Tag ring", () => { const s = at({ x: 480, y: 60, z: 0 }); go(s, { x: 1, f: 1, jump: true }, 12); assert.ok(Math.hypot(s.x, s.z) <= w.limit + 0.1); const p = open(), e = { ...env, ring: { x: p.x, z: p.z, r: 10 } }, b = at(p); go(b, { x: 1, f: 1 }, 6, e); assert.ok(Math.hypot(b.x - p.x, b.z - p.z) <= 10.1); });
// Wander for minutes with random input: never falls through, never gets stuck inside things
for (const seed of [1, 2, 3, 4]) test(`three minutes of unscripted wandering, ${seed}`, () => {
  const r = stream("wander", seed), s = at(w.spawns[seed]); let a = r.next() * 6.28, bad = 0, inside = 0, jump = false, far = 0, press = false;
  go(s, (q, i) => { if (i % 40 === 0) (a += r.range(-1, 1)), (press = r.next() < 0.35), (jump = press); else press = false; if (r.next() < 0.02) jump = false; return { x: Math.sin(a), z: Math.cos(a), f: s.mode === "climb" ? 1 : 1, r: 0, jump, jumpPressed: press }; }, 180, env, (q) => { if (q.y < w.height(q.x, q.z) - 0.6 && q.mode !== "swim") bad++; if (q.mode === "ground" && w.col.touches(q.x, q.y + q.h / 2, q.z, 0.12)) inside++; far = Math.max(far, Math.hypot(q.x - w.spawns[seed].x, q.z - w.spawns[seed].z)); });
  assert.ok(bad < 5, `${bad} frames under the ground`); assert.ok(inside < 5, `${inside} frames inside something`); // Lingering in one house is fine. Being unable to leave is not.
  const out = far > 40 ? 99 : Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const b = createBody({ x: s.x, y: s.y, z: s.z }), g = k * 0.785; go(b, { x: Math.sin(g), z: Math.cos(g), f: 1 }, 6); return Math.hypot(b.x - s.x, b.z - s.z); }));
  assert.ok(out > 15, `went ${far | 0} m, and could only get ${out | 0} m from there`);
});

test("a press in the air opens the leaf until it is let go of", () => {
  const p = open(), s = at({ x: p.x, y: p.y + 60, z: p.z }), air = { x: 0, z: 0, f: 0, r: 0 }; go(s, (_, i) => ({ ...air, jumpPressed: i === 0, jump: i === 0 }), 1.5); assert.equal(s.mode, "glide"); assert.ok(s.vy > -2.2);
  go(s, (_, i) => ({ ...air, dropPressed: i === 0 }), 0.5); assert.equal(s.mode, "air"); assert.ok(s.vy < -8);
  const u = w.updrafts[0], q = at({ x: u.x, y: u.y + 12, z: u.z }); go(q, air, 0.5); assert.equal(q.mode, "glide"); go(q, (_, i) => ({ ...air, dropPressed: i === 0 }), 0.5); assert.equal(q.mode, "air", "rising air does not snatch it open again at once");
});
test("shift lets go of a rope and of a wall", () => { const q = w.ropes.find((q) => !q.steep && Math.min(q.a.y, q.b.y) > 6), s = at({ x: (q.a.x + q.b.x) / 2, y: 0, z: (q.a.z + q.b.z) / 2 }); s.mode = "zip"; s.rope = { ...q, u: 0.5, v: 0 }; go(s, { x: 0, z: 0, f: 0, r: 0 }, 0.3); assert.equal(s.mode, "zip"); go(s, (_, i) => ({ x: 0, z: 0, f: 0, r: 0, dropPressed: i === 0 }), 0.15); assert.equal(s.mode, "air"); });
test("a number that is not one never freezes the page", () => { for (const a of [[NaN, 5, 0, 0, -1, 0, 9], [0, 5, 0, NaN, 0, 0, 40], [0, 5, 0, 0, -1, 0, NaN]]) assert.equal(w.col.ray(...a), null); assert.equal(w.col.clear(NaN, 1, 0, 5, 1, 0), true); });
