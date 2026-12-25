import { test } from "node:test";
import assert from "node:assert/strict";
import { makeWorld, fingerprint } from "../shared/world.js";
import { course } from "../shared/course.js";
import { passed, RACE } from "../shared/race.js";
import { Room } from "../shared/room.js";
import { CAST } from "../shared/cast.js";

const worlds = ["Amber", "Fern22", "Asp1"].map(makeWorld), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function table(n, w = worlds[0], more = {}) {
  const box = {}; let k = 7; const room = new Room((id, m) => (box[id] ||= []).push(structuredClone(m)), { seed: w.seed, world: w, grow: () => w, rng: () => (k = (k * 16807) % 2147483647) / 2147483647 });
  for (let i = 0; i < n; i++) room.join("p" + i, "P" + i); Object.assign(room.settings, { mode: "race", ...more });
  const run = (t) => { for (let i = 0; i < t * 20; i++) room.tick(0.05); }, of = (id, type, kind) => (box[id] || []).filter((m) => m.type === type && (!kind || m.kind === kind));
  const P = (i) => room.players.get("p" + i), put = (p, q) => { const g = { x: q.x, y: q.k === "dive" ? q.y - 0.6 : q.y, z: q.z }; p.prev = null; p.s = { ...p.s, ...g }; p.moved = room.time; };
  return { room, box, run, of, P, put };
}

test("every island has a course that makes sense, always the same, and it changes nothing on the island", () => {
  for (const w of worlds) {
    const was = fingerprint(w), n = w.items.length, c = course(w); assert.ok(c, w.seed); assert.equal(fingerprint(w), was); assert.equal(w.items.length, n); assert.equal(course(w), c);
    assert.equal(c.start.length, 8); for (const q of c.start) assert.ok(w.water(q.x, q.z) - w.height(q.x, q.z) > 1 && !w.col.touches(q.x, w.water(q.x, q.z) + 0.4, q.z, 0.8), "a boat fits");
    assert.deepEqual([...new Set(c.gates.map((g) => g.k))], ["row", "dive", "shore", "land", "wind", "fire"]);
    for (const g of c.gates) { assert.ok(!["land", "wind", "fire"].includes(g.k) || w.water(g.x, g.z) < g.y + 0.95, "dry gates"); assert.ok(g.k !== "dive" || (g.y - g.r > w.height(g.x, g.z) && g.y + g.r < w.water(g.x, g.z)), "hoops wholly under water"); }
    const f = c.gates.at(-1); assert.ok(c.up.h - 7 - f.y > flat(c.up, f) / 5, "high enough to glide home, for a frog too"); assert.ok(w.col.clear(c.up.x, c.up.h - 7, c.up.z, f.x, f.y + 5, f.z), "nothing in the way");
    for (let i = 1; i < c.land.length; i++) assert.ok(flat(c.land[i], c.land[i - 1]) < 3 && Math.abs(c.land[i].y - c.land[i - 1].y) < 2.6, "a path to walk");
  }
});
test("a gate counts from either side and at any speed, and a hoop only from inside", () => {
  const g = { k: "land", x: 0, y: 0, z: 0, r: 6 }, h = { k: "dive", x: 0, y: -3, z: 0, r: 2 };
  assert.ok(passed(g, { x: -30, y: 0, z: 1 }, { x: 30, y: 0, z: 1 })); assert.ok(!passed(g, { x: -30, y: 0, z: 9 }, { x: 30, y: 0, z: 9 }));
  assert.ok(passed(h, { x: -5, y: -3.6, z: 0 }, { x: 5, y: -3.6, z: 0 })); assert.ok(!passed(h, { x: -5, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }), "over the top is not through");
});
test("everybody starts in a boat, gates count in order, and the first one home wins", () => {
  const t = table(2); t.room.settings.bots = 0; t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "race"); assert.equal([...t.room.players.values()].length, 4, "two computer racers join in");
  for (const p of t.room.players.values()) { assert.equal(p.s.mode, "row"); assert.ok(t.room.items[p.item].race); }
  assert.equal(t.of("p1", "you").at(-1).kind, "boat"); assert.equal(t.of("p1", "race").length, 1); assert.ok(JSON.stringify(t.of("p1", "race")[0]).length < 9000);
  const { gates } = t.room.race; t.put(t.P(0), gates[0]); t.run(1); assert.equal(t.P(0).leg, 0, "not before the start"); t.put(t.P(0), t.room.race.start[0]); t.run(RACE.count);
  t.put(t.P(0), gates[3]); t.run(0.2); assert.equal(t.P(0).leg, 0, "no leaving gates out");
  for (const g of gates.slice(0, 3)) t.put(t.P(0), g), t.run(0.1); assert.equal(t.P(0).leg, 3);
  t.room.receive("p0", { type: "drop" }); assert.equal(t.P(0).item, null); assert.ok(t.room.items.filter((q) => q.race && q.by === "moor").length >= 1, "boats that are done with go away");
  for (const g of gates.slice(3)) t.put(t.P(0), g), t.run(0.1); assert.ok(t.P(0).home > 0); assert.equal(t.room.phase, "race", "the other one is still out"); assert.equal(t.of("p1", "event", "lastcall").length, 1);
  for (const g of gates) t.put(t.P(1), g), t.run(0.1);
  assert.equal(t.room.phase, "results"); const r = t.of("p1", "results")[0]; assert.match(r.why, /P0 won/); assert.equal(r.race, gates.length); assert.ok(r.players.find((q) => q.id === "p1").home > r.players.find((q) => q.id === "p0").home);
  assert.ok(t.room.items.every((q) => !q.race || q.by != null), "no race boats left lying about"); t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "race"); assert.ok(t.room.items.filter((q) => q.race).length <= 8, "the same boats again");
});
test("the last ones have a minute and a half", () => { const t = table(2); t.room.receive("p0", { type: "start" }); t.run(RACE.count + 0.1); for (const g of t.room.race.gates) t.put(t.P(0), g), t.run(0.1); t.run(RACE.last - 2); assert.equal(t.room.phase, "race"); t.run(3); assert.equal(t.room.phase, "results"); });
test("lost or stuck: back to the last gate, in a boat on the first part and on foot after it", () => {
  const t = table(1); t.room.receive("p0", { type: "start" }); t.run(RACE.count + 0.1); const { gates } = t.room.race, p = t.P(0);
  t.put(p, gates[0]); t.run(0.1); t.room.receive("p0", { type: "drop" }); t.put(p, { x: gates[0].x + 30, y: gates[0].y, z: gates[0].z }); t.room.receive("p0", { type: "unstick" }); assert.equal(p.s.mode, "row"); assert.ok(flat(p.s, gates[0]) < 1); assert.equal(t.of("p0", "you").at(-1).kind, "boat");
  t.run(RACE.back + 0.1); while (gates[p.leg].k !== "wind") t.put(p, gates[p.leg]), t.run(0.1); const at = gates[p.leg - 1]; t.put(p, { x: 0, y: 100, z: 0 }); t.room.receive("p0", { type: "unstick" }); assert.ok(flat(p.s, at) < 3); assert.ok(t.of("p0", "place").at(-1).way, "facing the next one"); assert.equal(p.item, null);
});
test("somebody who joins during a race gets a boat and a time of their own", () => { const t = table(1); t.room.receive("p0", { type: "start" }); t.run(30); t.room.join("late", "Late"); const p = t.room.players.get("late"); assert.equal(p.role, "racer"); assert.equal(p.s.mode, "row"); assert.equal(t.of("late", "you").at(-1).kind, "boat"); assert.equal(t.of("late", "race").length, 1); assert.ok(p.from > t.room.race.go + 20); });
test("no race where there is no lake: it says so and nothing begins", () => { const w = Object.create(worlds[0], { course: { value: [null] } }), t = table(1, w); t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "lobby"); assert.equal(t.of("p0", "event", "nocourse").length, 1); assert.equal(t.room.players.size, 1); });
for (const w of worlds) test(`all eight kinds of animal get home by themselves on ${w.seed}`, () => {
  const t = table(1, w, { skill: "tricky", bots: 7 }); for (let i = 0; i < 7; i++) t.room.pals.set("npc" + i, { name: CAST[i + 1].name, kind: i + 1, sought: 0 });
  t.room.receive("p0", { type: "start" }); const r = t.room, all = [...r.players.values()].filter((p) => p.npc); for (let i = 0; i < 20 * 260 && all.some((p) => !p.home); i++) r.tick(0.05);
  assert.deepEqual(all.filter((p) => !p.home).map((p) => `${CAST[p.kind].name} at ${p.leg}`), []); const times = all.map((p) => p.home); assert.ok(Math.min(...times) > 60 && Math.max(...times) < 240, times.join()); assert.equal(r.phase, "race", "the race waits for people, not for them");
});
