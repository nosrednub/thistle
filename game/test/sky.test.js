import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWorld, growWorld, fingerprint, fitsLow, stream } from "../shared/world.js";
import { createBody, step, DT } from "../shared/controller.js";
import { Room } from "../shared/room.js";
import { starfield } from "../shared/extras.js";
import { cross, envOf } from "./walker.js";
const seeds = (process.env.SKY_SEEDS || "Sky Amber,Sky Wren,Sky Clover").split(",");
const worlds = new Map(), world = (s) => worlds.get(s) || (worlds.set(s, makeWorld(s)), worlds.get(s));
const still = { x: 0, z: 0, f: 0, r: 0 }, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test("a sky name always grows the same islands, and another name grows others", () => {
  const w = world(seeds[0]), again = makeWorld(seeds[0]);
  assert.equal(fingerprint(again), fingerprint(w)); assert.notEqual(fingerprint(world(seeds[1])), fingerprint(w));
  assert.ok(new Set(seeds.map((s) => world(s).land.lay)).size > 1, "laid out in different ways");
});
test("an ordinary island is untouched by all this", () => { const grow = (seated) => { const g = growWorld("Amber", null, seated); let q; while (!(q = g.next()).done); return q.value; }, w = grow(false), sat = grow(true), old = (list) => list.filter((q) => !q.added), was = { ...w, things: old(w.things), items: old(w.items), spots: old(w.spots) }; assert.equal(fingerprint(was), 2659519143, "what hideouts.js adds comes on top"); assert.equal(w.sky, undefined); assert.equal(was.spots.length, 462);
  // Setting things down moves none of them to another place
  for (const k of ["things", "items", "hearths", "ropes", "updrafts"]) assert.deepEqual(sat[k].map((q) => [q.x, q.y, q.z]), w[k].map((q) => [q.x, q.y, q.z]), k); assert.deepEqual(sat.h, w.h); assert.ok(sat.spots.length >= w.spots.length - 6); });

for (const seed of seeds) {
  test(`${seed}: many islands, with surprises, charms and places to rest`, () => {
    const w = world(seed), of = (z) => w.sky.isles.filter((q) => q.size === z);
    assert.ok(of("great").length >= 7); assert.ok(of("small").length >= 8); assert.ok(of("stone").length >= 15);
    assert.ok(w.surprises.length >= 3, w.surprises.map((q) => q.name).join(", ")); assert.ok(w.charms.length >= 20); assert.ok(w.hearths.length >= 4); assert.ok(w.vista);
    for (const q of of("great")) assert.ok(q.name && w.regions[q.region], "every great island has a name");
  });
  test(`${seed}: every great and small island can be reached, and left again`, () => {
    const w = world(seed), on = new Map(), off = new Map(), join = (m, a, b) => (m.get(a) || m.set(a, []).get(a)).push(b);
    // The real controller tries each link both ways; what counts is what it managed
    for (const l of w.sky.links) for (const back of [false, true]) { const [a, b] = back ? [l.b, l.a] : [l.a, l.b]; if ([...l.how, "glide"].some((how) => cross(w, l, back, how))) join(on, a.i, b.i), join(off, b.i, a.i); }
    const all = w.sky.isles.filter((q) => q.size !== "stone").length, reach = (m) => { const seen = new Set([w.home.q.i]), todo = [...seen]; while (todo.length) for (const b of m.get(todo.pop()) || []) if (!seen.has(b)) seen.add(b), todo.push(b); return seen.size; };
    assert.equal(reach(on), all, "from the start"); assert.equal(reach(off), all, "and back to it");
  });
  test(`${seed}: a curled-up body fits every hiding place, on every island`, () => {
    const w = world(seed); assert.ok(w.spots.length >= 250, `${w.spots.length}`); assert.ok(new Set(w.spots.map((q) => q.owner)).size >= 12);
    for (const s of w.spots) { assert.ok(fitsLow(w.col, s.x, s.y + 0.01, s.z), `${s.owner} ${s.id}`); assert.ok(w.water(s.x, s.z, s.y) - s.y < 0.3); assert.ok(s.y > 15, "above the clouds"); }
    for (const q of w.sky.isles) if (q.size === "great") assert.ok(w.spots.filter((s) => far(s, q) < q.r * 1.3).length >= 8, `${q.name} has places to hide`);
  });
  test(`${seed}: somebody waiting in a hiding place stays there`, () => {
    const w = world(seed), env = envOf(w); let slid = 0; const list = w.spots.filter((_, i) => i % 4 === 0);
    for (const q of list) { const s = createBody({ x: q.x, y: q.y + 0.05, z: q.z, yaw: q.yaw || 0 }); for (let i = 0; i < 120; i++) step(s, { ...still, crouch: true }, DT, env); if (far(s, q) > 1.5 || Math.abs(s.y - q.y) > 1.5) slid++; }
    assert.ok(slid / list.length < 0.03, `${slid} of ${list.length} moved`);
  });
  test(`${seed}: whoever falls is back on an island within seconds, wherever it happened`, () => {
    const w = world(seed), env = envOf(w), r = stream("fall"); let n = 0, late = 0;
    while (n < 90) {
      const x = r.range(-500, 500), z = r.range(-500, 500); if (w.height(x, z) > 0 || Math.hypot(x, z) > 505) continue; n++;
      const s = createBody({ x, y: r.range(10, 40), z }), u = { ...still, crouch: n % 3 === 1 }; let t = 0, calm = 0, caught = 0;
      for (; t < 60 * 30 && calm < 20; t++) { step(s, u, DT, env); if (s.gust) caught ||= t; assert.ok(s.y > 3, "never out of the world"); calm = !s.gust && Math.hypot(s.vx, s.vy, s.vz) < 1.2 ? calm + 1 : 0; }
      if (calm < 20 || (t - caught) / 60 > 14) late++; else assert.ok(w.col.over(s.x, s.z) > -9, "at an island, not out in the air");
    }
    assert.ok(late <= 2, `${late} of ${n} took longer than fourteen seconds`);
  });
  test(`${seed}: beginnings and campfires stand on firm ground, with room for eight`, () => {
    const w = world(seed), env = envOf(w), firm = (q, what) => { assert.ok(w.col.over(q.x, q.z) > 1, `${what} is on an island`); const s = createBody({ x: q.x, y: q.y + 0.05, z: q.z }); for (let i = 0; i < 60; i++) step(s, still, DT, env); assert.ok(far(s, q) < 1.6 && Math.abs(s.y - q.y) < 1.2, `${what} holds still`); };
    assert.equal(w.spawns.length, 8); w.spawns.forEach((q) => firm(q, "a beginning"));
    for (const h of w.hearths) { const stars = starfield(w, h); assert.ok(stars.length >= 8, `${stars.length} stars`); for (const q of stars) assert.ok(q.y > 16 && Math.hypot(q.x, q.z) < 506, "stars hang within reach"); assert.equal(h.spots.length, 8); h.spots.forEach((q) => firm(q, "a place by the fire")); }
  });
  test(`${seed}: rounds, tag, sardines and the star hunt all begin and run`, () => {
    const w = world(seed);
    for (const mode of ["hide", "tag", "sardines", "stars"]) {
      const got = [], room = new Room((id, m) => got.push(m), { seed, world: w, grow: () => w }); for (let i = 0; i < 3; i++) room.join("p" + i, "P" + i);
      room.receive("p0", { type: "settings", mode, hide: 10, seek: 60 }); assert.equal(room.settings.mode, mode); room.receive("p0", { type: "start" }); assert.notEqual(room.phase, "lobby");
      for (const p of room.players.values()) assert.ok(w.height(p.s.x, p.s.z) > 0, `${mode} begins on an island`);
      for (let i = 0; i < 20 * 30; i++) room.tick(0.05);
    }
  });
}
