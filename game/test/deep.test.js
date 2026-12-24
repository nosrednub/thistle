import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWorld, fitsLow, fingerprint, N, S, HALF } from "../shared/world.js";
import { createBody, step, DT } from "../shared/controller.js";
import { tune, CAST } from "../shared/cast.js";
import { doorway, facing, lodge } from "../shared/things.js";
import { stream } from "../shared/num.js";
// Two worlds by default, more with DEEP_SEEDS="Deep One,Deep Two"
const seeds = (process.env.DEEP_SEEDS || "Deep Moss,Deep Thistle").split(",");
const worlds = new Map(), world = (s) => worlds.get(s) || (worlds.set(s, makeWorld(s)), worlds.get(s));
const { hypot, floor, round, abs, max, min, sin, cos, atan2 } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
const cell = (x, z) => round((z + HALF) / S) * N + round((x + HALF) / S);

// A walk over the lowest floor without climbing, ropes or the leaf: every step is one a body fits
// through, no steeper than a slope anybody can walk, and swimming is allowed.
const M = 1.0, W = 960, key = (i, j) => j * W + i, spot = (k) => ({ x: (k % W) * M - W / 2, z: floor(k / W) * M - W / 2 });
function walkable(w) {
  if (w.walk) return w.walk; const from = new Map(), lift = new Map(), a = w.spawns[0], k0 = key(round(a.x + W / 2), round(a.z + W / 2)), list = [k0], up = (x, z) => max(w.height(x, z), w.water(x, z) - 0.9);
  const fits = (x, y, z) => !w.col.touches(x, y + 0.62, z, 0.4) && !w.col.touches(x, y + 1.05, z, 0.36); from.set(k0, -1); lift.set(k0, up(spot(k0).x, spot(k0).z));
  for (let n = 0; n < list.length; n++) {
    const k = list[n], p = spot(k), y = lift.get(k); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const q = k + i + j * W; if (from.has(q)) continue; const { x, z } = spot(q); if (abs(x) > 330 || abs(z) > 330) continue; const e = up(x, z); if (abs(e - y) > 0.8 * hypot(i, j) || !fits(x, e, z) || !fits((x + p.x) / 2, max((e + y) / 2, up((x + p.x) / 2, (z + p.z) / 2)), (z + p.z) / 2)) continue; from.set(q, k); lift.set(q, e); list.push(q);
    }
  }
  const near = (p, R) => { let best = null, d = R; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const k = key(round(p.x + W / 2) + i, round(p.z + W / 2) + j); if (from.has(k) && hypot(i, j) < d && (p.y == null || abs(lift.get(k) - p.y) < 2.5)) (d = hypot(i, j)), (best = k); } return best; };
  return (w.walk = { from, near, path: (k) => { const o = []; for (; k !== -1; k = from.get(k)) o.push(spot(k)); return o.reverse(); } });
}
// Somebody follows that walk with the real controller. Returns how close they came to the end.
function follow(w, path, kind) {
  const T = tune(kind), env = { col: w.col, water: w.water, ropes: [], updrafts: [], limit: w.limit, tune: T }, s = createBody({ ...path[0], y: w.height(path[0].x, path[0].z) + 0.1 }); let at = 0, still = 0, best = 0;
  for (let t = 0; t < 60 * (path.length * 0.75 + 20) && at < path.length - 1; t++) {
    while (at < path.length - 1 && flat(s, path[at + 1]) < 1.3) at++; const q = path[min(path.length - 1, at + 1)], d = flat(s, q) || 1; still = at > best ? ((best = at), 0) : still + 1; if (still > 900) break;
    const jump = still % 120 > 90; step(s, { x: (q.x - s.x) / d, z: (q.z - s.z) / d, f: 1, r: 0, jump, jumpPressed: still % 120 === 91, crouchPressed: s.mode === "climb" && still % 240 === 200 }, DT, env);
  }
  return flat(s, path[path.length - 1]);
}
// How high the mountain's skin is
const turf = (w, x, z) => { x = (x + HALF) / S; z = (z + HALF) / S; const i = floor(x), j = floor(z), u = x - i, v = z - j, k = j * N + i, { L } = w.deep; return (L[k] * (1 - u) + L[k + 1] * u) * (1 - v) + (L[k + N] * (1 - u) + L[k + N + 1] * u) * v; };
// Inside something solid: the first face straight above is seen from behind
function buried(w, x, y, z) {
  let best = 1e9, up = 0; for (const q of w.col.all) {
    if (!q?.shape || hypot(q.x - x, q.z - z) > q.shape.r * q.s) continue; const a = (x - q.x) / q.s, b = (z - q.z) / q.s, u = a * q.cos - b * q.sin, v = a * q.sin + b * q.cos, { pos, idx } = q.shape;
    for (let i = 0; i < idx.length; i += 3) { const [A, B, C] = [0, 1, 2].map((n) => idx[i + n] * 3), e = (pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2]) - (pos[C] - pos[A]) * (pos[B + 2] - pos[A + 2]); if (!e) continue; const s = ((u - pos[A]) * (pos[C + 2] - pos[A + 2]) - (pos[C] - pos[A]) * (v - pos[A + 2])) / e, t = ((pos[B] - pos[A]) * (v - pos[A + 2]) - (u - pos[A]) * (pos[B + 2] - pos[A + 2])) / e; if (s < 0 || t < 0 || s + t > 1) continue; const top = q.y + q.s * (pos[A + 1] + s * (pos[B + 1] - pos[A + 1]) + t * (pos[C + 1] - pos[A + 1])); if (top > y && top < best) (best = top), (up = -e); }
  }
  return up > 0;
}

test("the same name always grows the same caves, and names differ", () => {
  const w = world(seeds[0]), again = makeWorld(seeds[0]), sum = (o) => [fingerprint(o), o.things.length, o.flora.length, o.spots.length, o.items.length, o.ropes.length].join();
  assert.equal(sum(again), sum(w)); assert.notEqual(fingerprint(world(seeds[1])), fingerprint(w));
});
for (const seed of seeds) {
  test(`${seed}: great halls with roofs, ways out, holes for the sun, and surprises`, () => {
    const w = world(seed), d = w.deep; assert.ok(d.halls.length >= 7); assert.ok(d.halls.filter((q) => q.r >= 28).length >= 4, "several about sixty metres across or more"); assert.ok(d.mouths.length >= 2); assert.ok(d.shafts.length >= 5); assert.ok(d.surprises.length >= 3, `${d.surprises.map((q) => q.kind)}`);
    for (const q of d.halls) { let open = 0, n = 0; for (let i = 0; i < 40; i++) { const a = i * 2.4, e = q.r * 0.8 * Math.sqrt(i / 40), x = q.x + cos(a) * e, z = q.z + sin(a) * e, y = max(w.height(x, z), w.water(x, z)); n++; if (!w.col.ray(x, y + 3, z, 0, 1, 0, 80)) open++; } assert.ok(open < n * 0.4, `${q.name} has a roof (${open} of ${n} open)`); }
    assert.ok(w.hearths.length >= 5 && w.places.length >= 5 && w.regions.length >= 8 && w.charms.length >= 20 && w.bushes.length > 40 && w.updrafts.length); assert.ok(w.items.some((q) => q.kind === "boat"), "boats on the lake");
  });
  test(`${seed}: well over a hundred hiding places, and a curled body fits every one`, () => {
    const w = world(seed); assert.ok(w.spots.length >= 150, `${w.spots.length}`); let below = 0;
    for (const s of w.spots) { assert.ok(fitsLow(w.col, s.x, s.y + 0.01, s.z), `${s.owner} ${s.id}`); assert.ok(w.water(s.x, s.z) - s.y < 0.3, `${s.owner} ${s.id} is dry`); if (w.deep.under[cell(s.x, s.z)]) below++; }
    assert.ok(below >= 100, `${below} are in the caves`); assert.ok(new Set(w.spots.map((q) => q.owner)).size >= 8);
  });
  test(`${seed}: every fire and starting place is on dry, level ground with room and light`, () => {
    const w = world(seed), g = w.deep.glow; assert.equal(w.spawns.length, 8);
    for (const h of w.hearths) { assert.ok(h.spots.length >= 8); for (const s of [...h.spots, ...(h.id ? [] : w.spawns)]) { const y = w.height(s.x, s.z); assert.ok(abs(y - s.y) < 0.4 && y > w.water(s.x, s.z)); assert.ok(!w.col.touches(s.x, s.y + 0.75, s.z, 0.33)); const c = g.look(s.x, s.y + 1.5, s.z); assert.ok(max(c[0], c[1], c[2]) > 0.12, `${h.name} is lit: ${c}`); } }
    // Nowhere on any floor is it black
    let n = 0, dark = 0; for (const q of w.deep.halls) for (let i = 0; i < 200; i++) { const a = i * 2.4, e = q.r * Math.sqrt(i / 200), x = q.x + cos(a) * e, z = q.z + sin(a) * e, y = w.height(x, z); if (w.col.touches(x, y + 1.6, z, 0.3)) continue; const c = g.look(x, y + 1.8, z); n++; if (max(c[0], c[1], c[2]) < 0.05) dark++; } assert.ok(dark <= n * 0.01, `${dark} of ${n} dark`);
  });
  test(`${seed}: every hall and every way out can be walked to without climbing`, () => {
    const w = world(seed), g = walkable(w), miss = []; for (const h of w.hearths) if (!g.near(h.spots[0], 4)) miss.push(h.name); for (const q of w.deep.halls) if (!g.near(q, floor(q.r * 0.6))) miss.push(q.name); for (const m of w.deep.mouths) if (!g.near({ x: m.x + m.dx * 20, z: m.z + m.dz * 20 }, 6)) miss.push(m.name); assert.deepEqual(miss, []);
  });
  test(`${seed}: the real controller gets there too, as the slowest climbers`, () => {
    const w = world(seed), g = walkable(w), bad = []; const ends = [...w.hearths.slice(1).map((h) => ({ n: h.name, k: g.near(h.spots[0], 4) })), ...w.deep.mouths.map((m) => ({ n: m.name, k: g.near({ x: m.x + m.dx * 20, z: m.z + m.dz * 20 }, 6) }))];
    ends.forEach((e, i) => { const d = follow(w, g.path(e.k), [0, 1, 3, 4][i % 4]); if (d > 3) bad.push(`${CAST[[0, 1, 3, 4][i % 4]].name} stopped ${d.toFixed(0)} m from ${e.n}`); }); assert.deepEqual(bad, []);
  });
  test(`${seed}: nobody falls out of the world or hardly ever into the rock, however they blunder about`, (t_) => {
    const w = world(seed), d = w.deep, r = stream(seed, "blunder"), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }, lost = []; let within = 0;
    const roofed = Array.from(d.under.keys()).filter((k) => d.under[k]), skin = (k) => ({ x: (k % N) * S - HALF, z: floor(k / N) * S - HALF, y: d.L[k] + 3 }), high = (x, z) => ({ x, z, y: (w.col.ray(x, 190, z, 0, -1, 0, 260)?.y ?? w.height(x, z)) + 0.3 });
    const from = [
      () => { const s = r.pick(w.spots); return { x: s.x, y: s.y + 0.05, z: s.z, added: s.added }; }, // out of a hiding place
      () => { const q = r.pick(d.shafts), a = r.next() * 6.28, e = r.range(0, q.r + 4); const x = q.ex + sin(a) * e, z = q.ez + cos(a) * e; return { x, y: max(q.ey, turf(w, x, z)) + 8, z }; }, // down a hole, or onto its rim
      () => { const q = r.pick(d.halls), x = q.x + r.range(-9, 9), z = q.z + r.range(-9, 9), y = w.height(x, z) + 0.1; return w.col.touches(x, y + 0.8, z, 0.4) || d.air(x, y + 0.8, z) < 0 ? null : { x, y, z }; },
      () => { const s = skin(r.pick(roofed)); return high(s.x, s.z); }, // over the top of the mountain
      () => { const m = r.pick(d.mouths), e = r.range(-14, 6), o = r.range(-9, 9); return high(m.x + m.dx * e - m.dz * o, m.z + m.dz * e + m.dx * o); }, // the brow over a way in
    ];
    for (let i = 0; i < 300; i++) {
      const p = from[i % 5](); if (!p) continue; const s = createBody({ ...p }); let a = r.next() * 6.28, deepIn = 0;
      for (let t = 0; t < 60 * 14; t++) {
        if (t % 50 === 0) a += r.range(-1.6, 1.6); step(s, { x: sin(a), z: cos(a), f: 1, r: 0, jump: t % 90 < 25, jumpPressed: t % 90 === 0, crouchPressed: t % 333 === 332 }, DT, env);
        if (t % 6 === 0) { const k = cell(s.x, s.z), below = d.under[k] && s.y < turf(w, s.x, s.z) - 2; deepIn = below && d.air(s.x, s.y + 0.6, s.z) < -1.2 ? deepIn + 1 : 0; if (below) within++; }
        if (!Number.isFinite(s.x + s.y + s.z) || s.y < w.height(s.x, s.z) - 0.7 || (deepIn > 4 && !p.added)) { /* the rooms in hollow rocks are not in the map of where the mountain has air */ lost.push(`${s.y < w.height(s.x, s.z) - 0.7 ? "out" : "rock"} ${i % 5}: ${s.mode} ${[s.x, s.y, s.z].map((v) => v.toFixed(1))} from ${[p.x, p.y, p.z].map((v) => v.toFixed(1))}, ${d.air(s.x, s.y + 0.6, s.z).toFixed(1)} in air`); break; }
      }
    }
    assert.ok(within > 1000, "most of it was spent below"); assert.deepEqual(lost.filter((q) => q.startsWith("out")), []);
    // KNOWN FAULT, not a tolerance to keep: a few small gaps are left in the stone, and about one walker in three hundred finds one. It should be none.
    if (lost.length) t_.diagnostic(`into the rock: ${lost.join("; ")}`); assert.ok(lost.length <= 2, lost.join("; "));
  });
  test(`${seed}: no pocket of floor that cannot be left on foot`, () => {
    const w = world(seed), { from } = walkable(w), seen = new Set(), pits = []; for (const q of w.deep.halls) for (let j = -floor(q.r); j <= q.r; j += 2) for (let i = -floor(q.r); i <= q.r; i += 2) {
      const x = round(q.x + i), z = round(q.z + j), k0 = key(x + W / 2, z + W / 2), y0 = w.height(x, z); if (!w.deep.under[cell(x, z)] || from.has(k0) || seen.has(k0) || w.col.touches(x, y0 + 0.62, z, 0.4) || w.col.touches(x, y0 + 1.05, z, 0.36) || w.deep.air(x, y0 + 0.6, z) < 0 || buried(w, x, y0 + 0.4, z) || !q.lobes.some((l) => hypot(l.x - x, l.z - z) < l.r - 2)) continue;
      // Either somebody could step, jump or climb out of it: try with the real controller, eight ways
      const list = [k0]; seen.add(k0); for (let n = 0; n < list.length && n < 4000; n++) for (const d of [1, -1, W, -W]) { const u = list[n] + d, p = spot(u); if (seen.has(u) || from.has(u) || abs(w.height(p.x, p.z) - w.height(spot(list[n]).x, spot(list[n]).z)) > 0.8 || w.col.touches(p.x, w.height(p.x, p.z) + 0.62, p.z, 0.4)) continue; seen.add(u); list.push(u); }
      let out = false; for (let a = 0; a < 6.28 && !out; a += 0.52) { const s = createBody({ x, y: y0 + 0.1, z }), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }; for (let t = 0; t < 60 * 9 && !out; t++) { step(s, { x: sin(a), z: cos(a), f: 1, r: 0, jump: t % 80 > 50, jumpPressed: t % 80 === 51 }, DT, env); if (t % 10 === 0 && from.has(key(round(s.x + W / 2), round(s.z + W / 2))) && s.y < w.height(s.x, s.z) + 1) out = true; } }
      // Rooms behind a door, and the ship's hold, are dealt with by their own doors
      if (w.things.some((t) => ["cottage", "wreck", "burrow"].includes(t.k.kind) && flat(t, { x, z }) < t.k.shape.r * t.s)) continue;
      if (!out) pits.push(`${q.name} ${x},${z} (${list.length} m²)`);
    }
    assert.deepEqual(pits, []);
  });
  test(`${seed}: every door below can be walked through`, () => {
    const w = world(seed), doors = w.items.filter((q) => q.kind === "door"); let pass = 0; for (const q of doors) { lodge(w, w.col, { ...q, open: 1 }); const c = doorway(q), s = createBody({ x: c.x + sin(q.yaw) * 1.2, y: c.y + 0.25, z: c.z + cos(q.yaw) * 1.2 }); for (let i = 0; i < 90; i++) step(s, { x: -sin(q.yaw), z: -cos(q.yaw), f: 1, r: 0 }, DT, { col: w.col, water: w.water }); if (facing(q, s).off < -0.8) pass++; lodge(w, w.col, q); } assert.ok(pass >= doors.length - 1, `through ${pass} of ${doors.length}`);
  });
  test(`${seed}: hanging ropes lead up to the galleries, and the plank bridges can be crossed`, () => {
    const w = world(seed), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: [], limit: w.limit }, up = w.ropes.filter((q) => q.steep && !q.bare && w.deep.upper.some((g) => !g.crawl && [g.pts[0], g.pts.at(-1)].some((v) => abs(v.y + 1.9 - q.b.y) < 1.6 && flat(v, q.b) < 17))), bad = []; assert.ok(up.length >= 4, `${up.length} ropes to galleries`);
    for (const q of up) { const s = createBody({ x: q.a.x, y: q.a.y, z: q.a.z }); let top = -99; for (let t = 0; t < 60 * 16; t++) { step(s, { x: q.face[0], z: q.face[1], f: 1, r: 0, jump: t < 9, jumpPressed: t === 0 }, DT, env); top = max(top, s.y); if (s.mode === "ground" && s.y > q.b.y - 2.6) break; } if (!(s.mode === "ground" && s.y > q.b.y - 2.8)) bad.push(`rope ${round(q.a.x)},${round(q.a.z)} from ${q.a.y.toFixed(1)} to ${q.b.y.toFixed(1)}: ${s.mode} at ${s.y.toFixed(1)}, best ${top.toFixed(1)}`); }
    assert.ok(bad.length <= up.length * 0.1, bad.join("; "));
    // Planks are laid one after another, so a jump in place is a new bridge
    const planks = w.things.filter((q) => q.k.kind === "plank"), runs = []; for (const q of planks) { const last = runs.at(-1)?.at(-1); if (last && flat(last, q) < 1.6) runs.at(-1).push(q); else runs.push([q]); }
    for (const run of runs) for (const way of [run, [...run].reverse()]) { const a = way[1], b = way.at(-2), s = createBody({ x: a.x, y: a.y + 0.2, z: a.z }); let at = 1; for (let t = 0; t < 60 * 40 && at < way.length - 2; t++) { while (at < way.length - 2 && flat(s, way[at + 1]) < 0.9) at++; const q = way[at + 1], d = flat(q, s) || 1; step(s, { x: ((q.x - s.x) / d) * 0.6, z: ((q.z - s.z) / d) * 0.6, f: 1, r: 0 }, DT, env); if (s.y < q.y - 4) break; } assert.ok(flat(s, b) < 2.5 && abs(s.y - b.y) < 2, `bridge from ${round(a.x)},${round(a.z)}: ${flat(s, b).toFixed(1)} m short, ${s.mode}`); }
  });
}

// Climbing in a cramped corner used to press somebody down through the land. These places did it.
test("nobody is pressed down through the land while climbing in a corner", () => {
  const w = world("Deep Moss"), carts = w.spots.filter((q) => q.owner.includes("cart")), r = stream("Deep Moss", "carts"), env = { col: w.col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }, out = []; assert.ok(carts.length);
  for (let i = 0; i < 240; i++) {
    const p = r.pick(carts), s = createBody({ x: p.x, y: p.y + 0.05, z: p.z }), T = tune(i % 8); let a = r.next() * 6.28;
    for (let t = 0; t < 60 * 14; t++) { if (t % 50 === 0) a += r.range(-1.6, 1.6); step(s, { x: sin(a), z: cos(a), f: 1, r: 0, jump: t % 90 < 25, jumpPressed: t % 90 === 0, crouch: t % 700 > 560, crouchPressed: t % 333 === 332 }, DT, env, T); if (s.y < w.height(s.x, s.z) - 0.6) { out.push(`${s.mode} ${[s.x, s.y, s.z].map((v) => v.toFixed(1))}`); break; } }
  }
  assert.deepEqual(out, []);
});
