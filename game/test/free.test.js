// Nobody gets stuck in a wall or a roof, and whoever does is put on open ground.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, fits, DT } from "../shared/controller.js";
import { Watch, buried, canLeave, outside } from "../shared/free.js";
import { makeWorld, stream } from "../shared/world.js";
const worlds = new Map(), world = (n) => worlds.get(n) || worlds.set(n, makeWorld(n)).get(n), envOf = (w) => ({ col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit });
const { sin, cos, hypot } = Math, looks = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
// Somewhere to stand in or beside a thing, in the open and not inside its wood or stone
const begin = (w, t, r, k = 0.8) => { const R = t.k.shape.r * t.s; for (let j = 0; j < 40; j++) { const a = r.range(0, 6.283), d = r.range(0, R * k), x = t.x + sin(a) * d, z = t.z + cos(a) * d, g = w.col.ray(x, t.y + 1.6, z, 0, -1, 0, 3); if (!g || g.back || g.ny < 0.8 || !fits(w.col, x, g.y + 0.05, z, 1.25) || looks.filter((q) => w.col.ray(x, g.y + 0.4, z, ...q, 11.5, false)?.back).length > 2) continue; const s = createBody({ x, y: g.y + 0.05, z }); if (canLeave(s, envOf(w))) return s; } return null; };
// Climbs, jumps and lets go at random for a while
function scramble(w, s, r, secs, each) {
  const env = envOf(w); let a = 0, hold = 0, up = true, j = false, was = false;
  for (let i = 0; i < secs * 60; i++) {
    if (--hold < 0) (hold = r.range(15, 110)), (a = r.range(0, 6.283)), (up = r.next() < 0.7);
    j = r.next() < (j ? 0.93 : 0.04); const cl = s.mode === "climb";
    step(s, { x: sin(a), z: cos(a), f: cl && !up ? cos(a) : 1, r: cl && !up ? sin(a) : 0, jump: j, jumpPressed: j && !was, dropPressed: r.next() < 0.004 }, DT, env); was = j;
    if (each(s, i)) return;
  }
}
for (const [seed, kinds, n] of [["Sky Honeywold 715", ["cottage"], 12], ["Amber", ["cottage", "tower", "treehouse", "cave", "burrow", "ruin"], 3]])
  test(`${seed}: climbing about in ${kinds.length > 1 ? "buildings" : "huts"} never ends inside a wall or a roof`, () => {
    const w = world(seed), bad = []; let runs = 0;
    for (const [i, t] of w.things.filter((q) => kinds.includes(q.k.kind)).slice(0, 14).entries()) for (let k = 0; k < n; k++) {
      const r = stream(`scramble${i}/${k}`), s = begin(w, t, r); if (!s) continue; runs++;
      scramble(w, s, r, 12, (q, e) => { if (e % 10 === 0 && q.mode !== "mantle" && buried(w.col, q)) return bad.push(`${t.k.kind} ${i}/${k} at ${e}`); });
    }
    assert.ok(runs > 30, `${runs} runs`); assert.deepEqual(bad, []);
  });
test("whoever is inside a roof is put on open ground outside, soon", () => {
  const w = world("Sky Honeywold 715"), env = envOf(w), huts = w.things.filter((q) => q.k.kind === "cottage"); let n = 0;
  for (const t of huts) for (const y of [6.95, 6.4, 5.9, 4.4, 4]) for (const z of [0.67, -0.7]) {
    const c = cos(t.yaw), k = sin(t.yaw), s = createBody({ x: t.x - 1.28 * c + z * k, y: t.y + y, z: t.z + 1.28 * k + z * c }); s.h = 0.72; if (!buried(w.col, s)) continue; n++;
    const o = new Watch(); let at = null; for (let i = 0; i < 60 * 4 && !at; i++) { step(s, { x: 1, z: 0, f: 1, r: 0 }, DT, env); at = o.tick(s, w, env, true, true); }
    if (!at) { assert.ok(!buried(w.col, s), "still inside"); continue; }
    assert.ok(!w.col.ray(at.x, at.y + 1.5, at.z, 0, 1, 0, 25, false), "under the sky"); assert.ok(hypot(at.x - s.x, at.z - s.z) < 19); assert.ok(canLeave(createBody(at), env, undefined, 3));
  }
  assert.ok(n > 3, `${n} tried`);
});
test("the Tag ring: ropes stop at its edge, and nobody outside it hangs in the air", () => {
  const w = world("Redleaf"), ropes = w.ropes.map((q) => ({ q, l: hypot(q.b.x - q.a.x, q.b.z - q.a.z) })).filter((o) => o.l > 25).slice(0, 12); let rides = 0;
  for (const { q } of ropes) for (const [a, b] of [[q.a, q.b], [q.b, q.a]]) {
    const ring = { x: a.x, z: a.z, r: 12 }, env = { ...envOf(w), ring }, s = createBody({ x: a.x, y: a.y, z: a.z }), l = hypot(b.x - a.x, b.z - a.z), x = (b.x - a.x) / l, z = (b.z - a.z) / l, k = 5 / l, from = a === q.a ? k : 1 - k;
    s.mode = "zip"; s.rope = { ...q, u: from, v: 0 }; s.x = a.x + x * 5; s.z = a.z + z * 5; s.y = a.y + (b.y - a.y) * k - 1.5; rides++;
    for (let i = 0; i < 900; i++) { step(s, { x, z, f: 1, r: 0 }, DT, env); assert.ok(hypot(s.x - ring.x, s.z - ring.z) <= ring.r + 0.01, `${s.mode} left the ring`); }
  }
  assert.ok(rides > 5, `${rides} rides`);
  // Far outside, over open ground and with rock in between: they still fall, land and walk back towards it.
  for (const t of w.hearths) for (const far of [130, 200]) for (let i = 0; i < 6; i++) {
    const x = t.x + sin(i), z = t.z + cos(i), a = i * 1.05, ring = { x: x + sin(a) * far, z: z + cos(a) * far, r: 85 }, env = { ...envOf(w), ring }, s = createBody({ x, y: w.height(x, z) + 14, z }), y = s.y; s.mode = "air";
    for (let j = 0; j < 150; j++) step(s, { x: 0, z: 0, f: 0, r: 0 }, DT, env);
    assert.ok(s.y < y - 1, `${t.name} ${far} ${i}: ${s.mode} after ${(y - s.y).toFixed(1)} m`); assert.ok(hypot(s.x - x, s.z - z) < 8, "not pulled across the island");
  }
  const o = new Watch(), ring = { x: w.hearths[2].x, z: w.hearths[2].z, r: 85 }, at = o.found(createBody({ x: 0, y: -500, z: 0 }), { ...w, hearths: w.hearths, height: () => -50, water: w.water }, { ...envOf(w), ring });
  assert.ok(hypot(at.x - ring.x, at.z - ring.z) < ring.r, "put inside the ring");
});
test("leaning on a wall, standing still or hiding is not being stuck", () => {
  const w = world("Amber"), env = envOf(w); let n = 0;
  for (const t of w.things.filter((q) => q.k.kind === "cottage" || q.k.kind === "boulder").slice(0, 14)) for (let k = 0; k < 4; k++) {
    const s = begin(w, t, stream(`lean${n}`), 1.2); if (!s) continue; n++; const o = new Watch(), a = k * 1.57; s.stamina = 0; s.tired = true;
    for (let i = 0; i < 60 * 8; i++) { s.tired = true; s.stamina = 0; step(s, { x: sin(a), z: cos(a), f: 1, r: 0 }, DT, env); assert.equal(o.tick(s, w, env, true, true) ?? null, null, `${t.k.kind} ${k}`); }
  }
  assert.ok(n > 30); const s = begin(w, w.things.find((q) => q.k.kind === "cottage"), stream("wait")), o = new Watch(); for (let i = 0; i < 900; i++) { step(s, { x: 0, z: 0, f: 0, r: 0 }, DT, env); assert.ok(!o.tick(s, w, env, false, true)); }
});
test("asking for help inside every hut finds open ground outside it", () => { const w = world("Sky Honeywold 715"); for (const t of w.things.filter((q) => q.k.kind === "cottage")) { const s = begin(w, t, stream("help"), 0.5), at = s && outside(w, envOf(w), s); if (s) assert.ok(at && !w.col.ray(at.x, at.y + 1.5, at.z, 0, 1, 0, 25, false)); } });
