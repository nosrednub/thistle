// The camera must be easy on the stomach: no jolts, no whipping round, no zooming, whatever you run into.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Chase } from "../client/chase.js";
import { createBody, step, DT } from "../shared/controller.js";
import { makeWorld } from "../shared/world.js";
const w = makeWorld("Amber"), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }, { sin, cos, atan2, hypot, abs, asin } = Math, wrap = (a) => atan2(sin(a), cos(a)), mix = (a, b, k) => a + (b - a) * k;
// Walks a real body about with the camera steering, and measures what the eye would see
function walk({ from, yaw = 0, secs = 10, hz = 60, keys, o = {}, look = () => [0, 0], each }) {
  const s = createBody(from), c = new Chase(); c.reset(s); let y = yaw, p = 0.2, acc = 0, prev = { ...s }, was = false, t = 0, a = null, va = null; const R = { n: 0, jolts: 0, turn: 0, fov: [99, 0], worst: 0 };
  for (let i = 0; i < secs * hz; i++) {
    const dt = 1 / hz, [f, r, jump] = keys(t); t += dt; acc += dt; let hit = 0;
    while (acc >= DT) { acc -= DT; prev = { x: s.x, y: s.y, z: s.z }; step(s, { x: sin(y) * f - cos(y) * r, z: cos(y) * f + sin(y) * r, f, r, jump: !!jump, jumpPressed: !!jump && !was }, DT, env); was = !!jump; if (s.events.includes("land")) hit = s.impact; }
    if (hit) c.dip = Math.min(0.3, hit * 0.014); const k = acc / DT, v = { ...s, x: mix(prev.x, s.x, k), y: mix(prev.y, s.y, k), z: mix(prev.z, s.z, k) }, y0 = y;
    [y, p] = c.step(dt, v, y, p, { body: s, col: w.col, world: w, size: 1, low: v.h < 1, tucked: false, climbing: s.mode === "climb", f, r, look: look(t), follow: "soft", lively: false, sky: null, ...o });
    const q = [c.at.x, c.at.y, c.at.z]; assert.ok([...q, y, p].every(Number.isFinite)); if (a && t > 0.6) { const u = q.map((e, j) => (e - a[j]) / dt); R.n++; R.turn = Math.max(R.turn, abs(wrap(y - y0)) / dt); R.fov = [Math.min(R.fov[0], c.fov.at), Math.max(R.fov[1], c.fov.at)]; if (va) { const j = hypot(...u.map((e, i) => e - va[i])); R.worst = Math.max(R.worst, j); if (j > 1.5) R.jolts++; } va = u; } a = q; each?.(t, y, s, c, p, v);
  }
  return R;
}
const ways = { "running": () => [1, 0], "hopping": (t) => [1, 0, t % 2 > 0.1 && t % 2 < 0.4], "turning about": (t) => [[1, 0], [1, 1], [0, 1], [1, -1], [0, -1]][Math.floor(t / 1.6) % 5], "running sideways": () => [0, 1] };
for (const [name, keys] of Object.entries(ways)) test(`${name} through every kind of place, the view hardly ever jolts and never whips round`, () => {
  let jolts = 0, n = 0; for (const [i, h] of w.hearths.entries()) { const R = walk({ from: h.spots[0], yaw: i * 1.3, keys }); jolts += R.jolts; n += R.n; assert.ok(R.turn < 1.1, `turned at ${R.turn.toFixed(2)} a second`); assert.ok(R.fov[1] - R.fov[0] < 0.01, "no zoom"); }
  assert.ok((jolts / n) * 3600 < 55, `${((jolts / n) * 3600).toFixed(0)} jolts a minute`); // the camera before this one: 96 to 203 on average. One of these walks goes off a high cliff
});

test("a hop leaves the picture still, and a long fall is kept in it", () => {
  const c = new Chase(), col = { ray: () => null, clear: () => true }, flat = { height: () => -50, water: () => -99 }, base = { col, world: flat, size: 1, low: false, tucked: false, climbing: false, f: 1, r: 0, look: [0, 0], follow: "soft", lively: false, sky: null };
  const run = (path, mode) => { const s = createBody({ x: 0, y: path(0), z: 0 }); c.reset(s); let lo = 1e9, hi = -1e9, away = 0; for (let t = 0; t < 2.6; t += DT) { const y = path(t); s.vy = (y - s.y) / DT; s.y = y; s.mode = mode(t); c.step(DT, s, 0, 0.2, { ...base, body: s }); lo = Math.min(lo, c.eye.y); hi = Math.max(hi, c.eye.y); away = Math.max(away, abs(c.eye.y - 1.1 - y)); } return { move: hi - lo, away }; };
  const T = 0.7, hop = run((t) => (t < T ? 4 * 1.5 * (t / T) * (1 - t / T) : 0), (t) => (t < T ? "air" : "ground")); assert.ok(hop.move < 0.75, `moved ${hop.move.toFixed(2)} m for a hop of 1.5`);
  const fall = run((t) => 200 - (t < 1.3 ? 13 * t * t : 22 + 34 * (t - 1.3)), () => "air"); assert.ok(fall.away < 4, `${fall.away.toFixed(1)} m behind a long fall`);
});
test("it comes round behind you, waits when you look about yourself, and can be told not to", () => {
  const from = { x: 0, y: 0, z: 0 }, col = { ray: () => null, clear: () => true }, world = { height: () => -9, water: () => -99 }, s = { ...createBody(from), mode: "ground", vx: 6, vz: 0 }, o = { body: s, col, world, size: 1, low: false, tucked: false, climbing: false, f: 1, r: 0, lively: false, sky: null };
  const after = (follow, secs, look = () => [0, 0]) => { const c = new Chase(); c.reset(s); let y = 0.2, p = 0.2, x = 0; for (let t = 0; t < secs; t += DT) (x += 6 * DT), ([y, p] = c.step(DT, { ...s, x }, y, p, { ...o, look: look(t), follow })); return abs(wrap(Math.PI / 2 - y)); };
  assert.ok(after("soft", 5) < 0.12); assert.ok(after("quick", 1) < after("soft", 1) - 0.2); assert.ok(after("off", 5) > 1.3); assert.ok(after("soft", 5, () => [1e-3 * 1, 0.001]) > 1.3, "never fights the hand");
});
test("the same at 30, 60 and 120 pictures a second", () => { const end = [30, 60, 120].map((hz) => { let e; walk({ from: w.hearths[0].spots[0], secs: 4, hz, keys: () => [0, 0], look: (t) => [0, 0], each: (t, y, s, c) => (e = c.at) }); return e; }); for (const e of end) assert.ok(hypot(e.x - end[1].x, e.y - end[1].y, e.z - end[1].z) < 0.05); });
