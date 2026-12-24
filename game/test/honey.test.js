// Honey Hush: quiet feet, a waking bear, and pots carried out of the ring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../shared/room.js";
import { HONEY, lair, loud, pots } from "../shared/honey.js";
import { makeWorld, stream } from "../shared/world.js";
const amber = makeWorld("Amber"), { sin, cos, hypot } = Math;
function table(n, seed = "honey") {
  const sent = [], r = stream(seed), room = new Room((id, m) => sent.push([id, structuredClone(m)]), { world: amber, rng: () => r.next() }); for (let i = 0; i < n; i++) room.join("p" + i, "P" + i, 0, i);
  const run = (t) => { for (let i = 0; i < t * 20; i++) room.tick(0.05); }, P = (i) => room.players.get("p" + i), put = (i, x, z, v = 0, h = 1.25) => Object.assign(P(i).s, { x, z, y: amber.height(x, z) + 0.02, vx: v, vy: 0, vz: 0, h, mode: "ground" });
  const of = (id, kind) => sent.filter(([q, m]) => q === id && (m.type === kind || m.kind === kind)).map(([, m]) => m);
  room.receive("p0", { type: "settings", mode: "honey" }); room.receive("p0", { type: "start" }); return { room, run, P, put, of };
}
const near = (h) => [h.pile.x, h.pile.z], away = (h, a = 0) => [h.x + sin(a) * (h.r + 2), h.z + cos(a) * (h.r + 2)];
// Lets time pass until the bear is in this mood
const until = (t, mood) => { for (let i = 0; i < 1200 && t.room.honey?.mood !== mood; i++) t.run(0.05); assert.equal(t.room.honey.mood, mood); };

test("the bear lies on open, dry ground near every campfire, with ways in and things to hide behind", () => {
  let found = 0; for (const [i, f] of amber.hearths.entries()) { const r = stream("lair" + i), q = lair(amber, f, () => r.next()); if (!q) continue; found++; const d = hypot(q.x - f.x, q.z - f.z); assert.ok(d > HONEY.ring + 6 && d < 175); assert.ok(amber.water(q.x, q.z) < q.y); }
  assert.equal(found, amber.hearths.length, `${found} of ${amber.hearths.length}`);
});
test("a pot is taken by walking up to it and counts once it is out of the ring", () => {
  const t = table(1), { room } = t, h = room.honey; assert.equal(room.phase, "honey"); assert.equal(h.total, pots(1)); assert.equal(room.players.get("bear").kind, 3);
  t.put(0, ...near(h)); t.run(0.1); assert.ok(t.P(0).honey); assert.equal(h.left, 4); t.run(0.2); assert.equal(h.left, 4, "one at a time");
  t.put(0, ...away(h)); t.run(0.1); assert.equal(t.P(0).stars, 1); assert.ok(!t.P(0).honey);
  for (let i = 0; i < 4; i++) { t.put(0, ...near(h)); t.run(0.1); t.put(0, ...away(h, i)); t.run(0.1); }
  assert.equal(room.phase, "results"); const r = t.of("p0", "results")[0]; assert.match(r.why, /still asleep/); assert.equal(r.honey, 5); assert.equal(r.players.length, 1, "the bear is not in the results");
});
test("whoever moves in its sight is spotted, puts the pot back, and has to leave before trying again", () => {
  const t = table(2), { room } = t, h = room.honey, [x, z] = [h.x + sin(h.yaw) * 3, h.z + cos(h.yaw) * 3]; t.put(1, ...away(h)); t.put(0, ...near(h)); t.run(0.1); assert.ok(t.P(0).honey);
  until(t, "looking"); t.put(0, x, z, 0); t.run(1); assert.ok(t.P(0).honey, "keeping still is safe");
  t.put(0, x, z, 2); t.run(0.1); assert.ok(!t.P(0).honey && t.P(0).shy); assert.equal(h.left, h.total); assert.equal(t.of("p1", "spotted").length, 1);
  t.put(0, ...near(h)); t.run(0.2); assert.ok(!t.P(0).honey, "not until they have been outside"); t.put(0, ...away(h)); t.run(0.1); until(t, "asleep"); t.put(0, ...near(h)); t.run(0.1); assert.ok(t.P(0).honey);
});
test("running close by makes it sleep lightly; crouching makes no sound, and a mouse hardly any", () => {
  const h = { x: 0, y: 0, z: 0 }, s = (v, up = 1.25, x = 4) => ({ x, y: 0, z: 0, vx: v, vz: 0, h: up, mode: "ground" });
  assert.equal(loud(0, s(2.6, 0.72), h), 0); assert.equal(loud(0, s(3), h), 0); assert.ok(loud(0, s(9), h) > loud(0, s(5.6), h)); assert.ok(loud(4, s(9), h) < loud(0, s(9), h) / 2); assert.equal(loud(0, s(9, 1.25, 30), h), 0);
  const wake = (v) => { const t = table(1), h = t.room.honey; t.put(0, h.x + 6, h.z, v); const a = t.room.time; until(t, "stirring"); return t.room.time - a; }; assert.ok(wake(9) < wake(0) * 0.45);
});
test("eight can play with the bear, newcomers join in, and it is gone afterwards", () => {
  const t = table(7); t.room.join("p7", "Late"); assert.equal(t.P(7).role, "sneak"); t.room.join("p8", "Ninth"); assert.equal(t.of("p8", "full").length, 1); assert.equal(t.of("p7", "honey").length > 0, true);
  t.run(HONEY.time + 1); assert.equal(t.room.phase, "results"); t.room.receive("p0", { type: "stop" }); t.run(91); assert.equal(t.room.phase, "lobby"); assert.ok(!t.room.players.has("bear")); assert.equal(t.room.honey, null);
});
