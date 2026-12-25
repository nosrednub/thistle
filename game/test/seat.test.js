import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, fitsLow } from "../shared/world.js";
import { hanging } from "../shared/seat.js";
// Whisperisle 101 has a bridge where the river falls too fast; Fern22 has steep mountains and logs on hillsides
for (const seed of ["Fern22", "Whisperisle 101", "Asp1"]) test(`${seed}: things stand where they should`, () => {
  const w = makeWorld(seed), { col } = w;
  for (const q of w.things.filter((q) => q.k.kind === "bridge")) {
    const c = Math.cos(q.yaw), s = Math.sin(q.yaw); let last = null;
    for (const [i, way] of [-1, 1].entries()) { const d = q.ends[i].d + 1.2, x = q.x + way * d * c, z = q.z - way * d * s; assert.ok(w.height(x, z) > w.water(x, z), "it ends on dry land"); }
    for (let d = -q.ends[0].d - 1.2; d <= q.ends[1].d + 1.2; d += 0.25) { const x = q.x + d * c, z = q.z - d * s, h = col.ray(x, q.y + 9, z, 0, -1, 0, 30); assert.ok(h.y > w.water(x, z), "and never dips into the river"); if (last != null) assert.ok(Math.abs(h.y - last) < 0.3, `no step of ${(h.y - last).toFixed(2)} m on it`); last = h.y; assert.ok(!col.touches(x, h.y + 0.9, z, 0.45), "with nothing in the way"); }
  }
  for (const q of w.things.filter((q) => q.k.kind === "hearth")) { const { pos } = q.k.mesh, c = Math.cos(q.yaw), s = Math.sin(q.yaw), low = {}; for (let i = 0; i < pos.length; i += 3) { if (Math.hypot(pos[i], pos[i + 2]) < 1.8) continue; const k = Math.round(Math.atan2(pos[i + 2], pos[i]) * 8), g = q.y + pos[i + 1] - w.height(q.x + pos[i] * c + pos[i + 2] * s, q.z + pos[i + 2] * c - pos[i] * s); low[k] = Math.min(low[k] ?? 9, g); } assert.ok(Math.max(...Object.values(low)) < 0.3, "logs lie on the ground"); }
  for (const q of w.flora) if (q.k.shape && !q.k.soft) assert.ok(hanging(w, q) < (q.k.kind === "log" ? 1.1 : 0.85), `a ${q.k.kind} hangs in the air at ${q.x | 0}, ${q.z | 0}`);
  for (const [i, p] of w.spots.entries()) { assert.equal(p.id, i); if (p.owner === "log" || p.owner === "hay") assert.ok(fitsLow(col, p.x, p.y + 0.01, p.z), "somebody still fits in it"); }
});
