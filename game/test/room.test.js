import test from "node:test";
import assert from "node:assert/strict";
import { Room, KINDLE } from "../shared/room.js";
import { makeWorld } from "../shared/world.js";

// Any world with a tower will do
const world = Array.from({ length: 40 }, (_, i) => "room" + i).map((s) => makeWorld(s)).find((w) => w.sites.some((q) => q.kind === "tower") && w.twist !== "Fog");
function setup(n = 2, opts) {
  const box = {}, room = new Room((id, m) => (box[id] ||= []).push(structuredClone(m)), { world, rng: () => 0.3, ...opts });
  for (let i = 0; i < n; i++) room.join("p" + i, "Player " + i);
  const last = (id, type) => box[id].filter((m) => m.type === type).at(-1);
  const go = (s) => { for (let i = 0; i < s * 20; i++) room.tick(0.05); };
  const put = (id, at) => Object.assign(room.players.get(id).s, { x: at.x, y: at.y, z: at.z, h: at.h || 1.25, vx: 0, vz: 0 });
  const seek = () => { room.receive("p0", { type: "start" }); room.release(); put("p0", { ...world.spawns[0], y: 60 }); };
  return { room, box, last, go, put, seek };
}
const crawl = world.spots.find((s) => s.id === "tower0.crawlspace0"), tower = world.sites.find((s) => s.kind === "tower");
const box = (room, kind = "crate") => room.items.find((q) => q.kind === kind && q.by == null && Math.abs(q.y - world.height(q.x, q.z)) < 0.2 && !room.items.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 3));

test("the seeker's browser never receives a hider during the hiding phase", () => {
  const { room, box, go } = setup();
  room.receive("p0", { type: "start" });
  box.p0.length = 0;
  go(5);
  assert.ok(box.p0.some((m) => m.type === "snap"));
  assert.ok(box.p0.filter((m) => m.type === "snap").every((m) => m.p.length === 0));
});
test("a hider behind solid walls is withheld, one in plain sight is not", () => {
  const { room, last, go, put, seek } = setup();
  seek();
  put("p1", crawl);
  put("p0", { x: tower.x, y: tower.y + 12, z: tower.z });
  go(0.2);
  assert.equal(last("p0", "snap").p.length, 0);
  put("p1", world.spawns[0]);
  put("p0", world.spawns[4]);
  go(0.05);
  assert.equal(last("p0", "snap").p.length, 1);
});
test("arriving is the tag, but never through a floor, and hidden rabbits take a search", () => {
  const { room, put, go, seek } = setup();
  seek();
  put("p1", { ...crawl, h: 0.72 });
  room.receive("p1", { type: "tuck" });
  put("p0", { ...crawl, y: crawl.y + 1.35 });
  go(2);
  assert.equal(room.phase, "seek", "no tag through the floor");
  put("p0", { ...crawl, x: crawl.x + 0.9, h: 0.72 });
  go(0.4);
  assert.equal(room.phase, "seek", "running past is not a search");
  go(0.6);
  assert.equal(room.phase, "results");
});
test("hiders win by lighting lanterns, and waiting loses", () => {
  const { room, put, go, last, seek } = setup();
  seek();
  assert.equal(room.goal, 3);
  assert.equal(room.lamps.length, 5);
  for (const l of room.lamps.slice(0, 3)) {
    assert.equal(room.phase, "seek");
    put("p1", l);
    go(KINDLE + 0.2);
  }
  assert.equal(room.phase, "results");
  assert.equal(last("p1", "results").side, "hiders");
  assert.equal(last("p0", "event").kind === "lit" || last("p0", "results").side === "hiders", true);
  const idle = setup();
  idle.seek();
  idle.put("p1", crawl);
  idle.room.receive("p1", { type: "tuck" });
  idle.go(241);
  assert.equal(idle.last("p1", "results").side, "seekers");
});
test("a lantern does not light for a tucked rabbit or a quick visit", () => {
  const { room, put, go, seek } = setup();
  seek();
  put("p1", room.lamps[0]);
  go(KINDLE - 0.5);
  put("p1", world.spawns[2]);
  go(0.2);
  put("p1", room.lamps[0]);
  room.receive("p1", { type: "tuck" });
  go(KINDLE + 1);
  assert.equal(room.lamps.filter((l) => l.lit).length, 0);
});
test("things can be carried, hidden under, set down and stacked", () => {
  const { room, put, go, last } = setup();
  const a = box(room), at = { x: a.x, y: a.y, z: a.z };
  put("p1", { x: a.x, y: a.y, z: a.z - 1 });
  room.players.get("p1").s.yaw = 0;
  assert.ok(room.col.touches(a.x, a.y + 0.5, a.z, 0.5));
  room.receive("p1", { type: "lift" });
  assert.equal(last("p1", "you").kind, "crate");
  assert.deepEqual(last("p0", "items").items.find((q) => q.id === a.id), { id: a.id, kind: "crate", gone: true }, "nobody is told who has it");
  assert.equal(room.col.movers.has(a.id), false);
  room.receive("p1", { type: "tuck" });
  go(0.1);
  assert.equal(last("p0", "snap").p[0].d, "crate");
  room.receive("p1", { type: "untuck" });
  room.receive("p1", { type: "drop" });
  assert.equal(a.by, null);
  assert.ok(Math.hypot(a.x - at.x, a.z - at.z) < 0.6);
  // Fetch a second and put it on top of the first.
  const b = room.items.find((q) => q.kind === "crate" && q !== a);
  Object.assign(b, { by: "p1" });
  room.players.get("p1").item = b.id;
  room.col.unset(b.id);
  room.receive("p1", { type: "drop" });
  assert.ok(b.y > a.y + 0.8, "stacked");
  room.receive("p1", { type: "lift" });
  const p = room.players.get("p1");
  if (p.item === a.id) assert.ok(b.y < a.y + 0.2, "what was on top comes down");
});
test("a box cannot be put through a wall, and whoever is found lets go of theirs", () => {
  const { room, put, go, seek } = setup();
  seek();
  const p = room.players.get("p1"), q = box(room, "barrel") || box(room);
  put("p1", { x: q.x + 0.9, y: q.y, z: q.z });
  room.receive("p1", { type: "lift" });
  assert.equal(p.item, q.id);
  room.receive("p1", { type: "tuck" });
  put("p0", { x: p.s.x + 1, y: p.s.y, z: p.s.z });
  go(1.2);
  assert.equal(p.role, "seeker");
  assert.equal(q.by, null);
  for (const o of room.items) if (o.by == null) assert.ok(Number.isFinite(o.y));
});
test("sprinting through a pile of leaves scatters it and whoever is inside", () => {
  const { room, put, seek } = setup();
  seek();
  const q = room.items.find((q) => q.kind === "leaves"), p = room.players.get("p1");
  put("p1", { x: q.x + 0.5, y: q.y, z: q.z });
  room.receive("p1", { type: "lift" });
  room.receive("p1", { type: "tuck" });
  put("p0", { x: p.s.x + 0.6, y: p.s.y, z: p.s.z });
  room.tick(0.05);
  assert.ok(p.tucked, "walking past is safe");
  Object.assign(room.players.get("p0").s, { vx: 8 });
  room.tick(0.05);
  assert.equal(p.tucked, false);
  assert.ok(q.flat);
});
test("prints, rustling and acorns reach the seeker as clues", () => {
  const { room, box, put, go, seek, last } = setup();
  seek();
  let at = null;
  for (let a = 0; a < 6.28 && !at; a += 0.05) for (let d = 8; d < 30 && !at; d++) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (world.trail(x, z) > 0.6 && world.water(x, z) < -50) at = { x, y: world.height(x, z), z }; }
  put("p1", at);
  Object.assign(room.players.get("p1").s, { vx: 3 });
  room.tick(0.05);
  put("p1", world.spawns[2]);
  put("p0", { ...at, x: at.x + 5 });
  go(0.5);
  assert.ok(last("p0", "prints").p.length >= 1);
  const n = room.players.get("p1").acorns;
  room.receive("p1", { type: "throw", yaw: 1, pitch: 0.4 });
  assert.equal(room.players.get("p1").acorns, n - 1);
  put("p0", world.spawns[6]);
  put("p1", { ...world.spawns[2], y: 70 });
  go(4);
  assert.ok(box.p0.some((m) => m.kind === "noise" && m.of === "acorn"));
});
test("motes give a hider acorns", () => {
  const { room, put, go, last, seek } = setup();
  seek();
  const m = world.motes[0], p = room.players.get("p1"), n = p.acorns;
  put("p1", { x: m.x, y: m.y - 0.5, z: m.z });
  go(0.1);
  assert.equal(p.acorns, n + 2);
  assert.ok(last("p1", "event").kind === "mote");
});
test("smoke hides whoever is behind it", () => {
  const { room, put, seek } = setup();
  seek();
  put("p0", { x: 0, y: 60, z: 0 });
  put("p1", { x: 10, y: 60, z: 0 });
  assert.ok(room.sees(room.players.get("p0"), room.players.get("p1")));
  room.smokes.push({ x: 5, y: 60.5, z: 0, ends: 1e9 });
  assert.ok(!room.sees(room.players.get("p0"), room.players.get("p1")));
});
test("each level is a new world unless the host stays", () => {
  const { room, go, last } = setup();
  const play = () => { room.receive("p0", { type: "start" }); room.finish("done"); };
  const first = room.settings.seed;
  play();
  go(25);
  assert.equal(room.phase, "lobby");
  assert.notEqual(room.settings.seed, first);
  assert.equal(last("p1", "world").seed, room.settings.seed);
  const next = room.settings.seed;
  room.receive("p0", { type: "start" });
  assert.equal(room.settings.seed, next, "plays the world you just explored");
  room.receive("p0", { type: "stop" });
  room.receive("p0", { type: "settings", stay: true });
  play();
  go(25);
  assert.equal(room.settings.seed, next);
});
test("settling early releases the seeker; time releases it regardless", () => {
  const a = setup(3);
  a.room.receive("p0", { type: "start" });
  a.put("p0", { x: 0, y: 90, z: 0 });
  a.room.receive("p1", { type: "tuck" });
  a.go(2);
  assert.equal(a.room.phase, "hide");
  a.room.receive("p2", { type: "tuck" });
  a.go(2);
  assert.equal(a.room.phase, "seek");
  const b = setup();
  b.room.receive("p0", { type: "start" });
  b.put("p0", { x: 0, y: 90, z: 0 });
  b.go(31);
  assert.equal(b.room.phase, "seek");
});
test("curled up means still; getting up frees you", () => {
  const { room, put, seek } = setup();
  seek();
  put("p1", world.spawns[3]);
  const p = room.players.get("p1"), x = p.s.x;
  room.receive("p1", { type: "tuck" });
  room.receive("p1", { type: "state", s: { ...p.s, x: x + 1 } });
  assert.equal(p.s.x, x);
  room.receive("p1", { type: "untuck" });
  room.receive("p1", { type: "state", s: { ...p.s, x: x + 1 } });
  assert.equal(p.s.x, x + 1);
});
test("seeker rotates, solo play gets practice hiders, junk is ignored", () => {
  const { room, go, put, seek } = setup();
  room.receive("p0", { type: "settings", stay: true });
  seek();
  const first = room.list("seeker")[0].id;
  room.finish("x");
  room.receive("p0", { type: "start" });
  assert.notEqual(room.list("seeker")[0].id, first);
  for (const m of [null, 5, {}, { type: "state" }, { type: "state", s: { x: "a" } }, { type: "throw" }, { type: "throw", yaw: "x" }, { type: "drop" }]) room.receive("p1", m), room.receive("p0", m);
  const solo = setup(1);
  solo.room.receive("p0", { type: "start" });
  solo.go(4);
  assert.equal(solo.room.phase, "seek");
  assert.equal(solo.room.list("hider").length, 3);
  assert.equal(solo.room.goal, 0);
  solo.put("p0", { x: 0, y: 90, z: 0 });
  solo.go(241);
  assert.equal(solo.last("p0", "results").side, null, "running out of time alone is not a win");
});
test("the daily world hides the same rabbits in the same places, whoever plays", () => {
  const where = (rng) => { const { room } = setup(1, { daily: true, rng }); room.receive("p0", { type: "start" }); return room.list("hider").map((p) => [p.s.x, p.s.y, p.s.z, p.item]); };
  assert.deepEqual(where(() => 0.1), where(() => 0.9));
});
test("a long full round still sends a replay in pieces small enough for the network", () => {
  const { room, box, go, put } = setup(8);
  room.receive("p0", { type: "settings", stay: true, seek: 900 });
  room.receive("p0", { type: "start" });
  room.release();
  put("p0", { x: 0, y: 90, z: 0 });
  box.p1.length = 0;
  for (let i = 0; i < 905 * 4; i++) room.tick(0.25);
  const parts = box.p1.filter((m) => m.type === "replay");
  assert.ok(parts.length > 3 && parts.length === parts[0].of);
  for (const m of box.p1) assert.ok(JSON.stringify(m).length < 15500, `${m.type} is ${JSON.stringify(m).length}`);
});
test("someone who joins during the search becomes a seeker and the round goes on", () => {
  const { room, go, last, put, seek } = setup();
  seek();
  put("p1", crawl);
  room.join("p2", "Late");
  go(5);
  assert.equal(room.phase, "seek");
  assert.equal(room.players.get("p2").role, "seeker");
  assert.equal(last("p2", "event").kind, "sense");
});
