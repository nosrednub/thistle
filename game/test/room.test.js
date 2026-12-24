import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, DT } from "../shared/controller.js";
import { doorway, rungs } from "../shared/things.js";
import { Room, within, DEN, SLIP, HEAT, FROST, STONE, LEAD } from "../shared/room.js";
import { makeWorld } from "../shared/world.js";
import { starfield } from "../shared/extras.js";
import { tune, CAST } from "../shared/cast.js";
const amber = makeWorld("Amber"), moss = makeWorld("Moss"), grow = (s) => (s === "Amber" ? amber : moss);
function table(n, opts = {}) {
  const box = {}, room = new Room((id, m) => (box[id] ||= []).push(structuredClone(m)), { seed: "Amber", world: amber, grow, rng: (() => { let k = 7; return () => (k = (k * 16807) % 2147483647) / 2147483647; })(), ...opts });
  for (let i = 0; i < n; i++) room.join("p" + i, "P" + i);
  const run = (t) => { for (let i = 0; i < t * 20; i++) room.tick(0.05); }, of = (id, type, kind) => (box[id] || []).filter((m) => m.type === type && (!kind || m.kind === kind)), clear = () => Object.values(box).forEach((b) => (b.length = 0));
  const put = (p, s) => { p.s = { ...p.s, ...s }; p.moved = room.time; };
  return { room, box, run, of, clear, put, P: (i) => room.players.get("p" + i) };
}
const quick = (t, more = {}) => { t.room.receive("p0", { type: "settings", hide: 10, seek: 300, ...more }); t.room.receive("p0", { type: "start" }); };
const flat = (() => { for (let i = 0; i < amber.h.length; i += 97) { const x = (i % 513) * 2 - 512, z = Math.floor(i / 513) * 2 - 512, y = amber.height(x, z); if (Math.hypot(x, z) < 350 && y > 5 && amber.water(x, z) < y && amber.col.slope(x, z)[1] > 0.99 && amber.grassAt(x, z) < 0.6 && [0, 5, 10, 15, 20, 25, 30].every((d) => amber.col.slope(x + d, z)[1] > 0.96 && !amber.col.touches(x + d, amber.height(x + d, z) + 1, z, 0.8) && amber.grassAt(x + d, z) < 0.6)) return (d) => ({ x: x + d, y: amber.height(x + d, z), z }); } })();

test("a round: hide, seek, outlast the clock and the hiders win", () => {
  const t = table(3); quick(t);
  assert.equal(t.room.phase, "hide"); assert.equal(t.P(0).role, "seeker"); assert.equal(t.P(1).role, "hider");
  t.run(10.2); assert.equal(t.room.phase, "seek");
  t.put(t.P(0), flat(0)); t.run(301);
  const r = t.of("p1", "results")[0]; assert.equal(r.side, "hiders"); assert.match(r.why, /never found/);
});
test("the seeker is told nothing while hiders travel, and nobody is thrown back when the search begins", () => {
  const t = table(2); quick(t); t.clear();
  t.put(t.P(1), flat(4)); t.put(t.P(0), flat(0)); t.run(3);
  assert.ok(t.of("p0", "snap").every((m) => m.p.length === 0)); assert.ok(t.of("p1", "snap").every((m) => m.p.length === 1), "hiders do see a seeker coming");
  const was = [0, 1].map((i) => ({ ...t.P(i).s })); t.run(8); assert.equal(t.room.phase, "seek");
  for (const i of [0, 1]) { assert.equal(t.of("p" + i, "place").length, 0); assert.equal(t.P(i).s.x, was[i].x); assert.equal(t.P(i).s.z, was[i].z); }
});
test("hiders all settled: no need to wait", () => { const t = table(2); quick(t, { hide: 300 }); t.room.receive("p1", { type: "tuck" }); t.run(3); assert.equal(t.room.phase, "hide", "a pause is not settling in"); t.run(1.5); assert.equal(t.room.phase, "seek"); });
test("a position is only sent to a seeker who could see it", () => {
  const t = table(2); quick(t); t.run(10.2);
  t.put(t.P(0), flat(0)); t.put(t.P(1), flat(20)); t.P(1).den = null; t.P(1).slip = 1e9; t.clear(); t.run(0.2); assert.ok(t.of("p0", "snap").some((m) => m.p.length === 1), "in the open");
  const s = amber.spots.find((q) => q.owner === "cave" && !amber.col.clear(q.x, q.y + 0.7, q.z, q.x, q.y + 30, q.z)); t.put(t.P(1), { x: s.x, y: s.y, z: s.z, h: 0.72 }); t.clear(); t.run(0.2);
  assert.ok(t.of("p0", "snap").every((m) => m.p.length === 0), "in a cave"); assert.ok(!JSON.stringify(t.of("p0", "snap")).includes("p1"));
});
test("found on contact in the open, after a search when curled up, never through a wall", () => {
  const t = table(3); quick(t); t.run(10.2);
  t.put(t.P(0), flat(0)); t.put(t.P(1), flat(1.2)); t.put(t.P(2), flat(30)); t.P(1).slip = t.P(2).slip = 1e9; t.run(0.2); assert.equal(t.P(1).role, "seeker"); assert.equal(t.P(1).foundBy, "P0");
  t.put(t.P(1), flat(0)); t.room.receive("p2", { type: "tuck" }); t.put(t.P(0), flat(29)); t.put(t.P(1), flat(0)); t.run(0.5); assert.equal(t.P(2).role, "hider"); t.run(0.6); assert.equal(t.room.phase, "results");
});
test("the wisp warms, cools and says which way it is going", () => {
  const t = table(2); quick(t); t.run(10.2); t.P(1).slip = 0;
  const h = t.P(1), p = t.P(0); t.put(h, flat(0)); h.den = { ...h.s };
  const at = (d) => { t.put(p, { x: h.s.x, y: h.s.y + d, z: h.s.z }); t.clear(); t.run(3.05); return t.of("p0", "event", "sense").at(-1); };
  const seen = [500, 300, 200, 120, 60, 30].map(at); assert.deepEqual(seen.map((e) => e.heat), [0, 1, 2, 3, 4, 5]); assert.ok(seen.slice(1).every((e) => e.trend === 1)); assert.equal(at(300).trend, -1); assert.equal(at(265).trend, 0, "nothing between steps"); assert.equal(HEAT.length, 6);
});
test("frost silences the wisp for a while, and an echo fools it", () => {
  const t = table(2); quick(t); t.run(10.2); const h = t.P(1), p = t.P(0); t.put(h, flat(0)); h.den = { ...h.s }; t.put(p, { x: h.s.x, y: h.s.y + 60, z: h.s.z });
  t.room.receive("p1", { type: "charm", kind: "frost" }); assert.equal(h.charms.frost, 0); t.clear(); t.run(3.1); assert.equal(t.of("p0", "event", "sense").at(-1).heat, -1);
  t.run(1); h.charms.echo = 1; t.room.receive("p1", { type: "charm", kind: "echo" }); t.clear(); t.run(3.1); assert.ok(t.of("p0", "event", "sense").at(-1).heat >= 0, "the echo is felt");
  t.run(FROST + 4); t.clear(); t.run(3.1); assert.equal(t.of("p0", "event", "sense").at(-1).heat, 4, "and then the hider again");
});
test("leaving the den puts up birds; slipping away does not, once a round", () => {
  const t = table(2); quick(t); t.run(10.2); const h = t.P(1); t.put(h, flat(0)); h.den = { ...h.s }; t.put(t.P(0), { ...flat(0), y: 160 }); t.clear();
  t.put(h, flat(DEN - 2)); t.run(1); assert.equal(t.of("p0", "event", "birds").length, 0);
  t.put(h, flat(DEN + 2)); t.run(1); assert.equal(t.of("p0", "event", "birds").length, 1); t.run(5); t.clear();
  t.room.receive("p1", { type: "slip" }); t.put(h, flat(30)); t.run(2); assert.equal(t.of("p0", "event", "birds").length, 0); assert.equal(t.of("p0", "event", "slip").length, 1); assert.equal(h.slips, 0);
  t.run(SLIP); assert.ok(h.den, "settled in a new den"); t.room.receive("p1", { type: "slip" }); assert.ok(h.slip < t.room.time, "not twice");
});
test("the rumour always holds the hider, shrinks, and stays inside the last one", () => {
  const t = table(2); quick(t, { seek: 400 }); t.run(10.2); const h = t.P(1); t.put(h, flat(0)); h.den = { ...h.s }; t.room.rumour(h, 330, true); t.put(t.P(0), { ...flat(0), y: 160 }); let old = { ...h.rumour }, n = 0;
  for (let i = 0; i < 36; i++) { t.run(10); if (t.room.phase !== "seek") break; const r = h.rumour; assert.ok(Math.hypot(r.x - h.s.x, r.z - h.s.z) <= r.r + 1); if (r.r < old.r) { n++; assert.ok(Math.hypot(r.x - old.x, r.z - old.z) <= old.r - r.r + 1); old = { ...r }; } }
  assert.ok(n >= 5, `${n} steps`); assert.ok(old.r < 60, `${old.r}`);
});
test("charms are picked up once, come back later, and never tell a seeker during the hiding", () => {
  const t = table(2); quick(t); const c = amber.charms[1]; t.clear(); t.put(t.P(1), { x: c.x, y: c.y - 0.6, z: c.z }); t.run(0.3);
  assert.equal(t.P(1).charms[c.kind], 1); assert.equal(t.of("p0", "charms").length, 0); assert.equal(t.of("p1", "charms").at(-1).on[1], "1"); t.run(10); assert.equal(t.of("p0", "charms").at(-1).on[1], "1");
});
test("seekers can use an ember, an owl and a gust", () => {
  const t = table(2); quick(t); t.run(10.2); const p = t.P(0), h = t.P(1); t.put(h, flat(0)); h.den = { ...h.s }; t.put(p, { ...flat(0), y: 160 }); p.charms = { frost: 1, echo: 1, feather: 1 }; const r = h.rumour.r;
  for (const k of ["frost", "echo", "feather"]) { t.room.receive("p0", { type: "charm", kind: k }); t.run(0.7); } assert.ok(h.rumour.r < r * 0.6); const e = t.of("p0", "event", "used"); assert.equal(e.length, 3); assert.ok(e[1].way[1] < -0.9);
});
test("lift a crate, hide under it, put it down; others never learn who has it", () => {
  const t = table(2); quick(t); const h = t.P(1), q = t.room.items.find((q) => { if (q.kind !== "crate") return false; const s = { x: q.x + 1, y: q.y, z: q.z, yaw: -Math.PI / 2 }; return within(s, t.room.items) === q && amber.col.clear(s.x, s.y + 0.7, s.z, q.x, q.y + 0.6, q.z); });
  t.put(h, { x: q.x + 1, y: q.y, z: q.z, yaw: -Math.PI / 2 }); t.clear(); t.room.receive("p1", { type: "lift" }); assert.equal(h.item, q.id); assert.equal(t.of("p0", "items").length, 0, "the seeker hears of it later");
  t.room.receive("p1", { type: "tuck" }); assert.ok(h.tucked); t.run(4.5); assert.equal(t.room.phase, "seek"); assert.ok(t.of("p0", "items").at(-1).items.some((i) => i.id === q.id && i.gone && !("by" in i)));
  t.room.receive("p1", { type: "drop" }); assert.equal(h.item, null);
});
test("a found hider joins the search; three of them are searched for in practice", () => { const t = table(1); quick(t); assert.equal(t.room.list("hider").length, 3); t.run(3.2); assert.equal(t.room.phase, "seek"); for (const h of t.room.list("hider")) { assert.ok(Math.hypot(h.s.x - amber.home.x, h.s.z - amber.home.z) > 45); t.put(t.P(0), { x: h.s.x, y: h.s.y, z: h.s.z, h: 0.72 }); t.run(1); } assert.equal(t.room.phase, "results"); });
test("Tag: contact passes it on, whoever is caught is stone for fifteen seconds, least time wins", () => {
  const t = table(3); quick(t, { mode: "tag", tag: 60 }); assert.equal(t.room.phase, "tag"); assert.ok(t.room.ring.r > 40); const it = t.room.list("it")[0], [a, b] = t.room.list("runner"); for (const p of [it, a, b]) assert.ok(Math.hypot(p.s.x - t.room.ring.x, p.s.z - t.room.ring.z) <= t.room.ring.r);
  t.put(it, flat(0)); t.put(a, flat(1.2)); t.put(b, flat(25)); t.run(LEAD - 1); assert.equal(it.role, "it", "a head start"); assert.equal(it.spent || 0, 0, "which costs nothing"); t.run(1.3); assert.equal(a.role, "it"); assert.equal(it.role, "runner"); assert.ok(a.stone > t.room.time + STONE - 1); assert.ok(t.of("p1", "snap").at(-1).p.filter((q) => q.sn).every((q) => q.id === a.id)); t.run(STONE - 1); assert.equal(it.role, "runner", "stone tags nobody"); t.run(1.5); assert.equal(it.role, "it");
  t.put(it, flat(12)); t.run(60); const r = t.of("p1", "results")[0]; assert.match(r.why, /least/); assert.equal(r.side, b.id);
});
test("Tag: a trail to the nearest runner that goes cold close by, and nobody is shown who is out of sight", () => {
  const t = table(2); quick(t, { mode: "tag" }); const it = t.room.list("it")[0], h = t.room.list("runner")[0]; t.run(LEAD + 0.5); t.put(it, flat(0)); t.put(h, flat(25)); t.clear(); t.run(0.6);
  const far = t.of(it.id, "scent").at(-1); assert.ok(!far.near); assert.ok(Math.hypot(far.x - h.s.x, far.z - h.s.z) < 4, "roughly"); assert.equal(t.of(h.id, "scent").length, 0); t.put(h, flat(8)); t.run(0.6); assert.ok(t.of(it.id, "scent").at(-1).near); assert.ok(!("x" in t.of(it.id, "scent").at(-1)));
  const s = amber.spots.find((q) => q.owner === "cave" && !amber.col.clear(q.x, q.y + 0.7, q.z, q.x, q.y + 30, q.z)); t.put(h, { x: s.x, y: s.y, z: s.z, h: 0.72 }); t.clear(); t.run(0.3); assert.ok(t.of(it.id, "snap").every((m) => !m.p.length));
});
test("alone, computer players make up the numbers, and they leave with the round", () => {
  for (const [mode, n] of [["tag", 3], ["sardines", 4]]) { const t = table(1); quick(t, { mode }); assert.equal(t.room.players.size, n, mode); assert.ok([...t.room.players.values()].filter((p) => p.npc).every((p) => p.name)); t.run(20); assert.deepEqual(Object.keys(t.box).filter((id) => id.startsWith("npc")), [], "nothing is sent to them"); t.room.receive("p0", { type: "stop" }); t.run(1); assert.equal(t.room.players.size, 1); }
  const t = table(2); quick(t, { mode: "tag", bots: 3, skill: "tricky" }); assert.equal(t.room.players.size, 5); t.room.receive("p0", { type: "settings", skill: "__proto__" }); assert.equal(t.room.settings.skill, "tricky");
});
test("computer players chase, tag and get away at every level of difficulty", () => { for (const skill of ["easy", "tricky"]) { const t = table(1); quick(t, { mode: "tag", tag: 180, bots: 3, skill }); let turns = 0, was = null; for (let i = 0; i < 90 * 20; i++) { t.room.tick(0.05); const it = t.room.list("it")[0]; if (it && it !== was) (was = it), turns++; if (it && !it.bot && i % 40 === 0) t.room.become(t.room.list("runner")[0], it); } assert.ok(turns > 1, `${skill}: ${turns}`); for (const p of t.room.players.values()) assert.ok(Number.isFinite(p.s.x + p.s.y + p.s.z)); } });
test("another round stays on this island; a new one grows only when the host asks", () => {
  const t = table(2); quick(t); t.room.receive("p0", { type: "stop" }); t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "hide"); assert.equal(t.room.world, amber); t.room.receive("p0", { type: "stop" });
  t.room.receive("p0", { type: "start", fresh: true }); assert.equal(t.room.phase, "load"); t.run(2); assert.equal(t.room.phase, "load"); t.room.receive("p0", { type: "ready" }); assert.equal(t.room.phase, "load"); t.room.receive("p1", { type: "ready" }); assert.equal(t.room.phase, "hide"); assert.equal(t.room.world, moss);
});
test("a player who never finishes loading does not hold everyone up", () => { const t = table(2); t.room.receive("p0", { type: "settings", seed: "Elsewhere" }); t.room.receive("p0", { type: "ready" }); t.run(91); assert.equal(t.room.phase, "lobby"); });
test("joining late, leaving early", () => { const t = table(2); quick(t); t.run(10.2); t.room.join("late", "Late"); assert.equal(t.room.players.get("late").role, "seeker"); t.room.leave("p1"); assert.equal(t.room.phase, "results"); const u = table(2); quick(u); u.room.leave("p0"); assert.equal(u.room.phase, "results"); });
test("no message is too big for the link", () => { const t = table(8); quick(t, { seek: 900 }); t.run(400); t.room.receive("p0", { type: "stop" }); t.room.begin(); t.run(11); t.room.finish("x"); t.room.join("z", "Z"); for (const b of Object.values(t.box)) for (const m of b) assert.ok(JSON.stringify(m).length < 14000, `${m.type} ${JSON.stringify(m).length}`); });
test("nonsense from the network is ignored", () => { const t = table(2); quick(t); for (const m of [null, 1, "x", {}, { type: "state" }, { type: "state", s: { x: NaN } }, { type: "charm", kind: "__proto__" }, { type: "throw" }, { type: "settings", hide: "x" }, { type: "look", look: -5, kind: "a" }]) for (const id of ["p0", "p1", "nobody"]) t.room.receive(id, m); t.run(12); assert.equal(t.room.phase, "seek"); const s = { ...t.P(1).s }; t.room.receive("p1", { type: "state", s: { ...s, x: s.x + 400 } }); assert.equal(t.P(1).s.x, s.x); });
const front = (q, off, side = 0) => { const c = doorway(q); return { x: c.x + Math.sin(q.yaw) * off + Math.cos(q.yaw) * side, y: q.y + 0.05, z: c.z + Math.cos(q.yaw) * off - Math.sin(q.yaw) * side }; };
test("a shut door hides you and stops a seeker's reach; pushing opens it away from you, and it can be heard", () => {
  const t = table(2); quick(t); t.run(10.2); const p = t.P(0), h = t.P(1), q = t.room.items.find((q) => q.kind === "door" && !q.open); h.slip = 1e9; t.P(1).den = null;
  t.put(p, front(q, 1)); t.put(h, front(q, -0.75)); t.run(1); assert.equal(h.role, "hider", "not found through the door"); t.put(p, front(q, 5)); t.clear(); t.run(0.2); assert.ok(t.of("p0", "snap").every((m) => m.p.length === 0), "nor seen");
  t.put(p, front(q, 1.2)); t.clear(); t.room.receive("p0", { type: "door", id: q.id }); assert.equal(q.open, 1); assert.equal(t.of("p1", "event", "noise")[0].of, "door"); assert.equal(t.of("p1", "items")[0].items[0].open, 1);
  t.put(p, front(q, 5)); t.clear(); t.run(0.2); assert.ok(t.of("p0", "snap").some((m) => m.p.length === 1), "now in plain sight");
  t.put(p, front(q, 0.1)); t.put(h, front(q, -1.5)); t.room.receive("p1", { type: "door", id: q.id, shut: true }); assert.equal(q.open, 1, "somebody stands in it"); t.put(p, front(q, 3)); t.room.receive("p1", { type: "door", id: q.id, shut: true }); assert.equal(q.open, 0);
  t.room.receive("p1", { type: "door", id: q.id }); assert.equal(q.open, -1, "outwards from inside"); for (const id of [-1, 1.5, "x", null, 1e9]) t.room.receive("p1", { type: "door", id });
});
test("a ladder can be taken, carried, and leant on a wall; nobody hides under one", () => {
  const t = table(2); quick(t); const h = t.P(1), q = t.room.items.find((q) => q.kind === "ladder"), was = { ...q }; assert.ok(rungs(q));
  t.put(h, { x: q.x - Math.sin(q.yaw) * 0.6, y: q.y, z: q.z - Math.cos(q.yaw) * 0.6, yaw: q.yaw }); t.room.receive("p1", { type: "lift" }); assert.equal(h.item, q.id); assert.equal(rungs(q), null);
  t.room.receive("p1", { type: "tuck" }); assert.ok(!h.tucked); t.room.receive("p1", { type: "drop" }); assert.equal(h.item, null); assert.ok(q.tilt < 0.7, "leaning"); assert.ok(Math.hypot(q.x - was.x, q.z - was.z) < 1.6); assert.ok(rungs(q));
  t.room.receive("p1", { type: "lift" }); t.put(h, flat(0)); t.room.receive("p1", { type: "drop" }); assert.ok(q.tilt > 1.2, "in the open it lies down"); assert.equal(rungs(q), null);
});
test("taking a boat, rowing it and stepping out leaves it afloat where you left it", () => {
  const t = table(2); quick(t); const h = t.P(1), q = t.room.items.find((q) => q.kind === "boat" && amber.water(q.x, q.z) > 5), w = amber.lake.y;
  t.put(h, { x: q.x + 1, y: w - 0.8, z: q.z, mode: "swim" }); t.room.receive("p1", { type: "lift" }); assert.equal(h.item, q.id); t.room.receive("p1", { type: "tuck" }); assert.ok(!h.tucked);
  const b = createBody(h.s); b.mode = "row"; let far = 0; const yaw = q.yaw; for (let i = 0; i < 60 * 12; i++) { step(b, { x: Math.sin(yaw), z: Math.cos(yaw), f: 1, r: 0 }, DT, { col: t.room.col, water: amber.water, limit: 506 }); far = Math.max(far, Math.hypot(b.x - q.x, b.z - q.z)); assert.ok(Math.abs(b.y - (w + 0.1)) < 0.2); } assert.ok(far > 12, `rowed ${far}`);
  t.put(h, { x: b.x, y: b.y, z: b.z }); t.room.receive("p1", { type: "drop" }); assert.ok(Math.hypot(q.x - b.x, q.z - b.z) < 0.01); assert.ok(Math.abs(q.y - (w - 0.35)) < 0.05); assert.ok(t.room.col.touches(q.x, q.y + 0.1, q.z, 0.3), "solid again");
});
test("take the crate from under a stack and the rest comes down", () => {
  const t = table(2); quick(t); const h = t.P(1), top = t.room.items.find((o) => t.room.items.some((q) => q.kind === "crate" && Math.hypot(q.x - o.x, q.z - o.z) < 0.01 && Math.abs(o.y - q.y - 1.065) < 0.01)); assert.ok(top); const low = t.room.items.find((q) => q.kind === "crate" && q !== top && Math.hypot(q.x - top.x, q.z - top.z) < 0.01), y = top.y;
  for (let a = 0; a < 6.3 && h.item == null; a += 0.4) { t.put(h, { x: low.x + Math.sin(a) * 1.1, y: low.y, z: low.z + Math.cos(a) * 1.1, yaw: a + Math.PI }); t.room.receive("p1", { type: "lift" }); if (h.item != null && h.item !== low.id) t.room.receive("p1", { type: "drop" }); } assert.ok(h.item != null); if (h.item === low.id) assert.ok(top.y < y - 0.8, "it fell");
});

// ---- Rounds follow on ----
const spotFar = (from, lo, hi) => amber.spots.find((q) => { const d = Math.hypot(q.x - from.x, q.z - from.z); return d > lo && d < hi; });
test("alone, a new round starts where you stand, with critters around you there", () => {
  const t = table(1); quick(t); t.run(3.2); const s = spotFar(amber.home, 280, 420); t.put(t.P(0), { x: s.x, y: s.y, z: s.z }); t.room.finish("x"); t.clear(); t.room.receive("p0", { type: "start" });
  assert.deepEqual(t.of("p0", "start")[0].spawns, {}); assert.equal(t.P(0).s.x, s.x); assert.equal(t.of("p0", "place").length, 0);
  const seen = new Set(t.room.list("hider").map((h) => `${h.s.x},${h.s.z}`)); for (const h of t.room.list("hider")) { const d = Math.hypot(h.s.x - s.x, h.s.z - s.z); assert.ok(d > 45 && d < 265, `${d}`); }
  t.run(3.2); t.room.finish("x"); t.room.receive("p0", { type: "start" }); assert.ok(t.room.list("hider").every((h) => !seen.has(`${h.s.x},${h.s.z}`)), "in other places than last time");
});
test("the next round begins around the nearest campfire; only somebody far away is brought along", () => {
  const t = table(3), h = amber.hearths[4]; quick(t); t.run(10.2); const near = { x: h.x + 60, y: 40, z: h.z }; t.put(t.P(0), near); t.put(t.P(1), { x: h.x - 40, y: 30, z: h.z }); const f = amber.hearths.find((q) => Math.hypot(q.x - h.x, q.z - h.z) > 300); t.put(t.P(2), { x: f.x, y: f.y, z: f.z });
  t.room.finish("x"); assert.equal(t.room.meet, h); assert.equal(t.of("p0", "room").at(-1).meet, 4); t.clear(); t.room.receive("p0", { type: "start" });
  assert.deepEqual(Object.keys(t.of("p1", "start")[0].spawns), ["p2"]); assert.equal(t.P(0).s.x, near.x); assert.ok(Math.hypot(t.P(2).s.x - h.x, t.P(2).s.z - h.z) < 6);
});
test("a round can begin while somebody climbs, rows, carries or is curled up", () => {
  const t = table(4); quick(t); t.run(10.2); const at = amber.hearths[0], q = t.room.items.find((q) => q.kind === "crate"), b = t.room.items.find((q) => q.kind === "boat");
  t.put(t.P(0), { x: at.x + 9, y: at.y + 20, z: at.z, mode: "zip" }); t.put(t.P(1), { x: at.x, y: at.y, z: at.z + 9 }); t.P(1).item = q.id; q.by = "p1"; t.put(t.P(2), { x: at.x - 9, y: at.y, z: at.z, h: 0.72 }); t.P(2).tucked = true; t.put(t.P(3), { x: at.x, y: at.y, z: at.z - 9, mode: "row" }); t.P(3).item = b.id; b.by = "p3";
  const was = [0, 1, 2, 3].map((i) => t.P(i).s.x); t.room.finish("x"); t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "hide");
  for (const i of [0, 1, 2, 3]) assert.equal(t.P(i).s.x, was[i]); assert.equal(t.P(1).item, q.id, "still carrying"); assert.equal(t.of("p1", "you").at(-1).kind, "crate"); assert.equal(t.P(3).item, b.id, "still afloat"); assert.equal(t.P(2).tucked, false);
});
test("the end of a round, the pause after it and the lobby move nobody", () => { const t = table(2); quick(t); t.run(10.2); t.put(t.P(0), flat(0)); t.put(t.P(1), flat(30)); t.room.finish("x"); t.clear(); t.run(95); assert.equal(t.room.phase, "lobby"); assert.equal(t.of("p0", "place").length + t.of("p1", "place").length, 0); assert.equal(t.P(1).s.x, flat(30).x); });
test("a position the referee doubts is believed once it holds, and one stray message never is", () => {
  const t = table(2); quick(t); t.run(1); const s = { ...t.P(1).s, x: t.P(1).s.x + 300 }; t.room.receive("p1", { type: "state", s }); t.run(0.1); assert.notEqual(t.P(1).s.x, s.x);
  for (let i = 0; i < 24; i++) { t.room.receive("p1", { type: "state", s }); t.run(0.05); } assert.equal(t.P(1).s.x, s.x);
});
test("positions that arrive late are dropped", () => { const t = table(2), p = t.P(1), a = { ...p.s, n: 5 }, b = { ...p.s, x: p.s.x + 1, n: 4 }; t.room.receive("p1", { type: "state", s: a }); t.room.receive("p1", { type: "state", s: b }); assert.equal(p.s.x, a.x); });
test("a dropped player keeps their place for a while, then leaves", () => {
  const t = table(3); quick(t); t.run(10.2); t.put(t.P(1), flat(30)); t.put(t.P(0), { ...flat(0), y: 160 }); t.room.lose("p1"); assert.ok(t.of("p0", "room").at(-1).players.find((p) => p.id === "p1").lost); t.run(10); t.clear(); assert.ok(t.room.back("p1")); const w = t.of("p1", "welcome")[0]; assert.ok(w.back); assert.equal(w.spawn.x, flat(30).x); assert.equal(t.P(1).role, "hider");
  t.room.lose("p1"); t.run(61); assert.equal(t.P(1), undefined); assert.equal(t.room.back("p1"), false);
});
test("travel between campfires, only while nothing is under way", () => { const t = table(2); t.room.receive("p1", { type: "travel", to: 3 }); assert.ok(Math.hypot(t.P(1).s.x - amber.hearths[3].x, t.P(1).s.z - amber.hearths[3].z) < 6); assert.equal(t.of("p1", "place").length, 1); for (const to of [-1, 99, "x", null, 1.5]) t.room.receive("p1", { type: "travel", to }); quick(t); t.clear(); t.room.receive("p1", { type: "travel", to: 1 }); assert.equal(t.of("p1", "place").length, 0); });

// ---- The other games ----
test("star hunt: whoever touches a star has it, and the last one ends it", () => {
  const t = table(2); t.room.receive("p0", { type: "settings", mode: "stars" }); t.room.receive("p0", { type: "start" }); assert.equal(t.room.phase, "stars"); const list = t.of("p1", "stars").at(-1).list; assert.ok(list.length >= 8); assert.deepEqual(starfield(amber, t.room.meet).map((q) => q.x), list.map((q) => q[0]));
  list.forEach((q, i) => { t.put(t.P(i < 2 ? 0 : 1), { x: q[0], y: q[1] - 0.75, z: q[2] }); t.run(0.1); }); assert.equal(t.room.phase, "results"); const r = t.of("p0", "results")[0]; assert.match(r.why, /P1 found the most/); assert.equal(r.players[0].stars, 2);
});
test("star hunt alone: found them all, and the clock says how long", () => { const t = table(1); t.room.receive("p0", { type: "settings", mode: "stars" }); t.room.receive("p0", { type: "start" }); assert.equal(t.room.list("hider").length, 0); t.run(20); for (const q of t.room.stars) { t.put(t.P(0), { x: q.x, y: q.y - 0.75, z: q.z }); t.run(0.1); } const r = t.of("p0", "results")[0]; assert.equal(r.why, "Every star found"); assert.ok(r.took > 20 && r.took < 23); });
test("sardines: one hides, finders squeeze in, the last one out ends it", () => {
  const t = table(4); quick(t, { mode: "sardines" }); assert.equal(t.room.list("hider").length, 1); assert.equal(t.room.list("seeker").length, 3); const h = t.room.list("hider")[0], [a, b, c] = t.room.list("seeker"); t.put(h, flat(0)); [a, b, c].forEach((p) => t.put(p, { ...flat(25), y: 160 })); t.run(10.2); assert.equal(t.room.phase, "seek"); t.clear();
  t.put(a, flat(1)); t.run(0.3); assert.equal(a.role, "hider"); assert.equal(t.room.phase, "seek"); assert.equal(t.of(b.id, "event", "squeezed").length, 1); assert.ok(!JSON.stringify(t.of(b.id, "event", "squeezed")).includes('"x"'), "nobody is told where"); t.put(b, flat(1.4)); t.run(0.3); assert.equal(b.role, "hider"); t.put(c, flat(2.2)); t.run(1); assert.equal(t.room.phase, "results"); const r = t.of(a.id, "results")[0]; assert.match(r.why, new RegExp(`${c.name} was the last`)); assert.deepEqual([a, b, c].map((p) => p.place), [1, 2, 3]);
});
test("sardines for two is filled up to three", () => { const t = table(2); quick(t, { mode: "sardines" }); assert.equal(t.room.phase, "hide"); assert.equal(t.room.players.size, 3); });
test("eight play every game, and the referee has time to spare", () => {
  for (const mode of ["hide", "tag", "stars", "sardines"]) { const t = table(8); quick(t, { mode }); t.run(11); for (let i = 0; i < 8; i++) t.put(t.P(i), flat(i * 3)); const c = process.cpuUsage(); t.run(20); const ms = (process.cpuUsage(c).user / 1000) / 400; assert.ok(ms < 4, `${mode} ${ms.toFixed(2)} ms a tick`); t.room.join("p8", "Ninth"); assert.equal(t.of("p8", "full").length, 1); const big = Math.max(...t.of("p0", "snap").map((m) => JSON.stringify(m).length)); assert.ok(big < 1200, `${big}`); }
});

// ---- Under water, and who can do what ----
test("duck under the lily pads: hidden from above, with bubbles unless you are a frog", () => {
  const t = table(2); quick(t); t.run(10.2); const q = amber.lilies[0], h = t.P(1); h.slip = 1e9; h.den = null; t.put(h, { x: q.x, y: q.y - 0.86, z: q.z, mode: "swim" }); t.put(t.P(0), { x: q.x + 12, y: q.y + 4, z: q.z }); t.clear(); t.run(0.2); assert.ok(t.of("p0", "snap").some((m) => m.p.length));
  t.room.receive("p1", { type: "tuck" }); assert.ok(h.tucked); assert.ok(h.s.y <= q.y - 1.2); t.clear(); t.run(9); assert.ok(t.of("p0", "snap").every((m) => !m.p.length)); assert.ok(t.of("p0", "event", "noise").some((e) => e.of === "bubbles")); h.kind = 5; t.clear(); t.run(20); assert.equal(t.of("p0", "event", "noise").length, 0);
  t.room.receive("p1", { type: "untuck" }); t.put(h, { x: q.x + 30, y: q.y - 0.86, z: q.z, mode: "swim" }); t.room.receive("p1", { type: "tuck" }); assert.ok(!h.tucked, "not in open water");
});
test("everyone is best at something, and the host can switch that off", () => {
  const base = tune(-1); for (const [i, c] of CAST.entries()) { const T = tune(i), up = Object.values(c.tune).length > 0; assert.ok(up && c.good && c.weak && c.bars.length === 5); const E = tune(i, { even: true }); assert.equal(E.jump, tune(0, { even: true }).jump); assert.equal(E.sprint, tune(1, { even: true }).sprint); assert.ok(T.sprint > 8 && T.sprint < 10.6, c.name); }
  assert.ok(tune(3, { carry: true }).sprint > tune(1, { carry: true }).sprint); assert.ok(base);
});

test("practice never runs out of time, and its search area closes in", () => { const t = table(1); quick(t, { seek: 300 }); t.run(3.2); assert.equal(t.room.phase, "seek"); assert.equal(t.room.ends, Infinity); t.put(t.P(0), { x: 480, y: 150, z: 480 }); const r = t.room.list("hider")[0].rumour.r; assert.ok(r <= 120); t.run(700); assert.equal(t.room.phase, "seek"); assert.ok(t.room.list("hider")[0].rumour.r < 20); });
test("the wisp points to the search area from outside it, and leans towards a hider from inside", () => {
  const t = table(2); quick(t); t.run(10.2); const p = t.P(0), h = t.P(1); t.put(h, flat(0)); h.den = { ...h.s }; t.room.rumour(h, 40, true); t.put(p, { ...flat(0), x: h.rumour.x + 200, y: h.s.y }); t.clear(); t.room.receive("p0", { type: "ask" });
  let e = t.of("p0", "event", "asked")[0]; assert.equal(e.inside, false); assert.ok(e.way[0] < -0.95); t.clear(); t.room.receive("p0", { type: "ask" }); assert.equal(t.of("p0", "event", "asked").length, 0, "it needs a rest"); assert.ok(t.of("p0", "you").length === 0);
  t.run(21); t.put(p, { ...flat(0), x: h.s.x + 20, y: h.s.y + 0.1 }); t.clear(); t.room.receive("p0", { type: "ask" }); e = t.of("p0", "event", "asked")[0]; assert.ok(e.inside && e.way[0] < -0.85); t.clear(); t.room.receive("p1", { type: "ask" }); assert.equal(t.of("p1", "event", "asked").length, 0, "hiders have no use for it");
  t.run(21); h.frost = t.room.time + 9; t.put(p, { ...flat(0), x: h.s.x + 20, y: h.s.y + 0.1 }); t.clear(); t.room.receive("p0", { type: "ask" }); assert.equal(t.of("p0", "event", "asked")[0].way, null, "not under frost");
});

test("with no time limit, ending the round lets whoever is still hidden win", () => {
  const t = table(3); quick(t, { seek: 0 }); t.run(1500 * 1); assert.equal(t.room.phase, "seek"); assert.equal(t.room.ends, Infinity);
  t.room.receive("p0", { type: "stop" }); assert.equal(t.room.phase, "results"); assert.ok(t.room.list("hider").every((p) => p.score === 3)); assert.ok(t.room.list("hider").length > 0);
});

test("an animal that is helped leads to a hider, but never right up to them", () => {
  for (const kind of ["robin", "jar", "squirrel"]) for (let go = 0; go < 6; go++) {
    const t = table(2); quick(t, { seek: 0 }); t.run(11); const { room } = t; assert.equal(room.phase, "seek"); assert.ok(room.friends.length >= 6, `only ${room.friends.length} animals`);
    const p = room.list("seeker")[0], h = room.list("hider")[0], f = room.friends.filter((q) => q.kind === kind)[go % 2]; assert.ok(f, kind);
    p.s = { ...p.s, x: f.x + 0.8, y: f.y, z: f.z, h: 1.25 }; p.moved = room.time; room.receive(p.id, { type: "help", id: f.id }); t.run(4); assert.notEqual(f.state, "stuck", kind);
    const start = Math.hypot(f.x - h.s.x, f.z - h.s.z); let near = 1e9;
    for (let i = 0; i < 300 && room.friends.includes(f); i++) { if (kind === "robin") p.s = { ...p.s, x: f.x + 12, z: f.z, y: 200 }; p.moved = room.time; t.run(1); near = Math.min(near, Math.hypot(f.goal.x - h.s.x, f.goal.z - h.s.z)); if (kind !== "robin" && i > 60) break; }
    if (kind !== "jar") assert.ok(near < 46 && near > 6, `${kind} ended ${near} m away`); else assert.ok(near < start + 13);
  }
});
test("walking off, or hiding, does not free an animal", () => {
  const t = table(2); quick(t, { seek: 0 }); t.run(11); const { room } = t, p = room.list("seeker")[0], h = room.list("hider")[0], f = room.friends[0];
  h.s = { ...h.s, x: f.x + 0.5, y: f.y, z: f.z }; room.receive(h.id, { type: "help", id: f.id }); t.run(5); assert.equal(f.state, "stuck");
  p.s = { ...p.s, x: f.x + 0.5, y: f.y, z: f.z }; room.receive(p.id, { type: "help", id: f.id }); t.run(1); p.s = { ...p.s, x: f.x + 9 }; t.run(5); assert.equal(f.state, "stuck");
});
test("somebody stuck is taken to the nearest campfire, but not again and again", () => {
  const t = table(2); quick(t, { seek: 0 }); t.run(11); const p = t.room.list("hider")[0], near = () => Math.min(...t.room.world.hearths.map((h) => Math.hypot(h.x - p.s.x, h.z - p.s.z)));
  p.s = { ...p.s, x: p.s.x + 70, y: 300 }; t.room.receive(p.id, { type: "unstick" }); assert.ok(near() < 8); p.s = { ...p.s, x: p.s.x + 70, y: 300 }; const x = p.s.x; t.room.receive(p.id, { type: "unstick" }); assert.equal(p.s.x, x);
});

test("a room goes on under a new host when the old one leaves", () => {
  const before = { settings: { mode: "tag", hide: 45 }, players: [{ id: "host", score: 9 }, { id: "pa", score: 4 }, { id: "pb", score: 2 }] }, out = [];
  const room = new Room((id, m) => out.push([id, m]), { seed: "Amber", before });
  const spot = room.world.hearths[1].spots[0], at = { x: spot.x, y: spot.y, z: spot.z, yaw: 1 };
  room.join("host", "Bo", 0, 1, { id: "pa", seed: "Amber", at });
  assert.equal(room.settings.mode, "tag"); assert.equal(room.settings.hide, 45); assert.equal(room.settings.seed, "Amber");
  const p = room.players.get("host"); assert.equal(p.score, 4); assert.ok(Math.hypot(p.s.x - at.x, p.s.z - at.z) < 0.01, "stays where they stood");
  assert.equal(out.find(([, m]) => m.type === "welcome")[1].back, true);
  room.join("px", "Cy", 0, 0, { id: "pb", seed: "Moss", at }); const q = room.players.get("px");
  assert.equal(q.score, 2); assert.ok(Math.hypot(q.s.x - at.x, q.s.z - at.z) > 1, "a place on another island means nothing here");
  for (const was of ["x", { id: "no" }, { id: "pb", seed: "Amber", at: { x: "a", y: NaN, z: 1e9 } }, { id: "pb", seed: "Amber", at: "here" }]) { const id = "p" + Math.random(); room.join(id, "Di", 0, 0, was); const s = room.players.get(id).s; assert.ok([s.x, s.y, s.z].every(Number.isFinite)); room.leave(id); }
});
