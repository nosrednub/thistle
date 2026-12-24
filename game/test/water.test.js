// Diving, the caves under water, and rolling out of a fall.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, DT, TUNE, ROLL } from "../shared/controller.js";
import { makeWorld } from "../shared/world.js";
import { starfield } from "../shared/extras.js";
import { tune, CAST } from "../shared/cast.js";
import { POOL } from "../shared/drowned.js";
const NONE = { ray: () => null, touches: () => false, contacts: () => [], clear: () => true };
const worlds = (process.env.SEEDS || "Amber,Willow").split(",").map((s) => makeWorld(s)), still = { x: 0, z: 0, f: 0, r: 0 };
const lake = (w) => { for (let i = 0; i < w.h.length; i += 7) { const x = (i % 513) * 2 - 512, z = Math.floor(i / 513) * 2 - 512, y = w.water(x, z); if (y - w.height(x, z) > 7 && Math.hypot(x, z) < 440 && w.pockets.every((q) => Math.hypot(q.x - x, q.z - z) > 14) && !w.col.touches(x, y - 3, z, 2.5) && !w.col.touches(x, y - 0.5, z, 2)) return { x, y, z }; } };
const run = (b, u, n, env, T = TUNE) => { const seen = []; for (let i = 0; i < n; i++) { step(b, typeof u === "function" ? u(b, i) : u, DT, env, T); seen.push(...b.events); } return seen; };
const float = (w, kind = 0) => { const p = lake(w), T = tune(kind), env = { col: w.col, water: w.water, limit: w.limit }, b = createBody({ ...p, y: p.y - 0.86 }); b.frame = T.frame; run(b, still, 60, env, T); assert.equal(b.mode, "swim"); return { b, env, T, p }; };

test("swimming stays on top until you dive; hold down to sink and up to surface", () => {
  const { b, env, T, p } = float(worlds[0]); assert.ok(!b.dive && Math.abs(p.y - 0.86 - b.y) < 0.1); const e = run(b, (_, i) => ({ ...still, rise: -1, divePressed: i === 0 }), 90, env, T); assert.ok(e.includes("dive")); assert.ok(b.dive && b.y < p.y - 3);
  const y = b.y; run(b, still, 60, env, T); assert.ok(Math.abs(b.y - y) < 1, "hovers"); assert.ok(run(b, { ...still, rise: 1 }, 240, env, T).includes("surface")); assert.ok(!b.dive); run(b, still, 60, env, T); assert.ok(Math.abs(p.y - 0.86 - b.y) < 0.1, "and floats again");
});
test("out of breath you float up, unharmed, and a frog never is", () => {
  const { b, env, T } = float(worlds[0]); let up = false; const e = run(b, (s, i) => ({ ...still, rise: -1, divePressed: i === 0 }), Math.round((T.breath + 6) / DT), env, T); up = e.includes("surface"); assert.ok(e.includes("gasp") && up); assert.ok(!b.gasp || b.air > 0);
  const f = float(worlds[0], 5); run(f.b, (s, i) => ({ ...still, rise: s.y < f.p.y - 4 ? 0 : -1, divePressed: i === 0 }), 60 * 60, f.env, f.T); assert.ok(f.b.dive && f.b.air === 1);
});
test("everybody can swim into every cave under water, climb out onto its ledge, and leave again", () => {
  for (const w of worlds) { assert.ok(w.pockets.length >= 3, w.seed); for (const q of w.pockets) for (let kind = 0; kind < CAST.length; kind++) {
    const T = tune(kind), env = { col: w.col, water: w.water, limit: w.limit }, b = createBody({ ...q.mouth }); Object.assign(b, { frame: T.frame, mode: "swim", dive: true, wet: 5 }); const who = `${w.seed} cave ${q.id} ${CAST[kind].name}`;
    const to = (at, rise) => (s) => { const dx = at.x - s.x, dz = at.z - s.z, l = Math.hypot(dx, dz); return { ...still, f: 1, x: l > 0.15 ? dx / l : 0, z: l > 0.15 ? dz / l : 0, rise: rise ?? Math.max(-1, Math.min(1, (at.y - s.y) * 2)) }; };
    run(b, to({ ...q.pool, y: q.y + 0.35 }), 170, env, T); assert.equal(w.pocket(b.x, b.y, b.z), q, who + " in"); run(b, to(q.pool, 1), 90, env, T); assert.ok(!b.dive, who + " breathes"); run(b, to(q.ledge), 140, env, T); assert.ok(b.y > q.y + POOL && b.mode === "ground", `${who} on the ledge: ${b.mode}`); assert.ok(b.air === 1);
    run(b, to(q.pool), 60, env, T); run(b, still, 70, env, T); assert.equal(b.mode, "swim", who); run(b, (s, i) => ({ ...to({ ...q.pool, y: q.y + 0.2 })(s), rise: -1, divePressed: i === 0 }), 60, env, T); run(b, to({ ...q.mouth, y: q.y + 0.35 }), 170, env, T); assert.ok(!w.pocket(b.x, b.y, b.z), who + " out"); assert.ok(run(b, { ...still, rise: 1 }, 600, env, T).includes("surface"), who + " up");
  } }
});
test("two of the twelve stars are under water, where they can be reached", () => { for (const w of worlds) { const at = w.hearths.find((h) => w.pockets.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < 220)); if (!at) continue; const s = starfield(w, at); assert.equal(s.length, 12); assert.equal(s.filter((q) => q.how === "cave").length, 1); assert.equal(s.filter((q) => q.how === "bed").length, 1); } });
test("only the air inside a cave differs: the rest of the lake is as it was", () => { for (const w of worlds) for (const q of w.pockets) { assert.equal(w.water(q.x, q.z), q.top); assert.equal(w.water(q.x, q.z, q.y + 1), q.y + POOL); assert.equal(w.water(q.mouth.x, q.mouth.z, q.mouth.y), w.water(q.mouth.x, q.mouth.z)); } });
test("landing hard while going forwards is a roll; standing still it is a stumble", () => {
  const w = worlds[0]; let p; for (let i = 0; i < w.h.length && !p; i += 13) { const x = (i % 513) * 2 - 512, z = Math.floor(i / 513) * 2 - 512, y = w.height(x, z); if (Math.hypot(x, z) < 400 && y > 4 && w.water(x, z) < y && [0, 2, 4, 6].every((d) => w.col.slope(x + d, z)[1] > 0.98 && w.col.clear(x + d, w.height(x + d, z) + 0.5, z, x + d, w.height(x + d, z) + 16, z))) p = { x, y, z }; }
  const fall = (u) => { const b = createBody({ ...p, y: p.y + 11 }), e = []; let pace = 0; b.leaf = false; for (let i = 0; i < 110; i++) { step(b, u, DT, { col: w.col, water: w.water }, TUNE); e.push(...b.events); if (b.roll > 0.2) pace = Math.max(pace, Math.hypot(b.vx, b.vz)); } return [e, pace]; };
  const [on, pace] = fall({ x: 1, z: 0, f: 1, r: 0 }); assert.ok(on.includes("roll")); assert.ok(pace > TUNE.run, `comes out of it running, ${pace}`); assert.ok(!fall(still)[0].includes("roll"));
});
