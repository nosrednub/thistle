// Hiding places you work yourself: wardrobes that are held shut.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBody, step, DT } from "../shared/controller.js";
import { CAST, tune, frame } from "../shared/cast.js";
import { canLeave, buried } from "../shared/free.js";
import { lodge, facing, niche, doorway, within_, pushing, rolled, beside, heaving, inHollow, bumps, span, HEAVE } from "../shared/things.js";
import { Room, PULL } from "../shared/room.js";
import { vacant } from "../shared/hideouts.js";
import { makeWorld } from "../shared/world.js";
const SEEDS = (process.env.HIDE_SEEDS || "Amber,Moss,Redleaf,Sky Amber,Deep Amber").split(","), worlds = new Map(SEEDS.map((s) => [s, makeWorld(s)])), amber = worlds.get("Amber") || worlds.values().next().value;
const envOf = (w, col = w.col) => ({ col, water: w.water, ropes: w.ropes, updrafts: w.updrafts, limit: w.limit }), KINDS = ["Rabbit", "Bear", "Mouse"].map((n) => CAST.findIndex((c) => c.name === n));
const walk = (s, to, t, env, T, low = false) => { for (let i = 0; i < t * 60; i++) { const x = to.x - s.x, z = to.z - s.z, d = Math.hypot(x, z); if (d < 0.12) return true; step(s, { x: x / d, z: z / d, f: 1, r: 0, crouch: low }, DT, env, T); } return Math.hypot(to.x - s.x, to.z - s.z) < 0.25; };
const ahead = (q, d) => { const c = doorway(q); return { x: c.x + Math.sin(q.yaw) * d, y: q.y + 0.05, z: c.z + Math.cos(q.yaw) * d }; };
function table(n, world = amber, opts = {}) {
  const box = {}, room = new Room((id, m) => (box[id] ||= []).push(structuredClone(m)), { seed: world.seed, world, grow: (s) => worlds.get(s) || amber, rng: (() => { let k = 7; return () => (k = (k * 16807) % 2147483647) / 2147483647; })(), ...opts });
  for (let i = 0; i < n; i++) room.join("p" + i, "P" + i);
  const run = (t) => { for (let i = 0; i < t * 20; i++) room.tick(0.05); }, of = (id, type, kind) => (box[id] || []).filter((m) => m.type === type && (!kind || m.kind === kind)), clear = () => Object.values(box).forEach((b) => (b.length = 0));
  const put = (i, s) => { const p = P(i); p.s = { ...p.s, vx: 0, vy: 0, vz: 0, mode: "ground", h: 1.25, ...s }; p.moved = room.time; }, P = (i) => room.players.get("p" + i), ask = (i, m) => room.receive("p" + i, m);
  return { room, run, of, clear, put, P, ask, hunt() { ask(0, { type: "settings", hide: 10, seek: 900 }); ask(0, { type: "start" }); }, seek() { run(10.2); assert.equal(room.phase, "seek"); for (const p of room.players.values()) p.slip = p.role === "hider" ? 1e9 : 0; } };
}
const slats = (w) => w.items.filter((q) => q.kind === "slat");

test("every wardrobe can be walked into, shut, and walked out of, by anybody, on every kind of world", () => {
  for (const [seed, w] of worlds) {
    const list = slats(w), col = w.col.fork(); assert.ok(list.length >= 5, `${seed}: ${list.length}`); for (const q of w.items) lodge(w, col, q);
    const bad = []; for (const q of list) for (const k of KINDS) {
      const T = tune(k), env = envOf(w, col), s = createBody(ahead(q, 0.95)); for (let i = 0; i < 30; i++) step(s, { x: 0, z: 0, f: 0, r: 0 }, DT, env, T);
      if (pushing(s, -Math.sin(q.yaw), -Math.cos(q.yaw), [q]) !== q) { bad.push(["no reach", q.id, CAST[k].name]); continue; }
      lodge(w, col, { ...q, open: -1 }); const into = walk(s, niche(q), 3, env, T); lodge(w, col, q);
      if (!into || !within_(q, s)) bad.push(["in", q.id, CAST[k].name, +facing(q, s).off.toFixed(2)]); if (buried(col, s)) bad.push(["buried", q.id]);
      lodge(w, col, { ...q, open: -1 }); if (!walk(s, ahead(q, 0.9), 3, env, T) || !canLeave(s, env, T)) bad.push(["out", q.id, CAST[k].name]); lodge(w, col, q);
    }
    assert.deepEqual(bad, [], seed);
  }
});
test("in a shut wardrobe nobody sees or finds you; the door is held for three seconds, and then it gives", () => {
  const t = table(3), q = slats(amber)[2]; t.hunt(); t.put(1, ahead(q, 1.2)); t.ask(1, { type: "stepin", id: q.id });
  const h = t.P(1), door = t.room.items[q.id]; assert.ok(h.tucked && within_(q, h.s)); assert.ok(!door.open, "it shuts behind you");
  t.seek(); t.put(2, { x: 0, y: 190, z: 0 }); t.put(0, ahead(q, 0.7)); t.clear(); t.run(3);
  assert.equal(h.role, "hider", "not through the door"); assert.ok(t.of("p0", "snap").every((m) => !m.p.some((o) => o.id === "p1")), "and the page is not told");
  t.ask(0, { type: "door", id: q.id }); assert.equal(t.of("p0", "event", "pulling").length, 1); t.run(PULL - 0.3); assert.ok(!door.open);
  assert.ok(t.of("p1", "event", "rattle").length >= 3, "you hear them"); assert.ok(t.of("p0", "event", "rattle").length >= 3);
  t.run(0.5); assert.ok(door.open); t.run(1.2); assert.equal(h.role, "seeker"); assert.equal(h.foundBy, "P0");
});
test("walk off and the pulling has to start again; an empty one opens at once", () => {
  const t = table(3), [a, b] = slats(amber); t.hunt(); t.put(1, ahead(a, 1)); t.ask(1, { type: "stepin", id: a.id }); t.seek(); t.put(2, { x: 0, y: 190, z: 0 });
  t.put(0, ahead(a, 0.8)); t.ask(0, { type: "door", id: a.id }); t.run(2.5); t.put(0, ahead(a, 3)); t.run(0.2); assert.equal(t.P(0).pull, null); t.put(0, ahead(a, 0.8)); t.ask(0, { type: "door", id: a.id }); t.run(1); assert.ok(!t.room.items[a.id].open);
  t.put(0, ahead(b, 0.8)); t.run(0.1); t.ask(0, { type: "door", id: b.id }); assert.ok(t.room.items[b.id].open); t.ask(0, { type: "door", id: b.id, shut: true }); assert.ok(!t.room.items[b.id].open);
});
test("whoever holds the door can always step out, and the door never waits on somebody who has gone", () => {
  const t = table(3), q = slats(amber)[1], door = t.room.items[q.id]; t.put(1, ahead(q, 1)); t.ask(1, { type: "stepin", id: q.id }); assert.ok(!door.open);
  t.put(2, ahead(q, 1)); t.ask(2, { type: "stepin", id: q.id }); assert.ok(!t.P(2).tucked); assert.equal(t.of("p2", "event", "cannot").at(-1).of, "taken");
  t.ask(1, { type: "untuck" }); assert.ok(door.open); t.ask(1, { type: "tuck" }); assert.ok(!door.open);
  t.ask(2, { type: "door", id: q.id }); t.run(0.5); t.room.leave("p1"); t.run(0.1); assert.ok(door.open, "nobody is holding it now");
});
test("a page cannot open a wardrobe from afar, step in through a wall, or hide in one as a seeker", () => {
  const t = table(2), q = slats(amber)[0], door = t.room.items[q.id]; t.hunt();
  t.put(0, ahead(q, 1)); t.ask(0, { type: "stepin", id: q.id }); t.ask(0, { type: "door", id: q.id }); assert.ok(!door.open && !t.P(0).tucked, "a seeker still waiting");
  t.put(1, ahead(q, 4)); t.ask(1, { type: "stepin", id: q.id }); t.ask(1, { type: "door", id: q.id }); assert.ok(!t.P(1).tucked && !door.open);
  t.put(1, ahead(q, -2)); t.ask(1, { type: "stepin", id: q.id }); assert.ok(!t.P(1).tucked, "from behind"); for (const id of [-1, 1e9, "x", null, 0.5]) t.ask(1, { type: "stepin", id });
  t.seek(); t.put(0, ahead(q, 1)); t.ask(0, { type: "stepin", id: q.id }); assert.ok(!t.P(0).tucked);
});
test("somebody who comes late sees the same doors, and a new world starts with all of them shut", () => {
  const t = table(1), q = slats(amber)[3]; t.put(0, ahead(q, 0.8)); t.ask(0, { type: "door", id: q.id }); t.room.join("p9", "Late"); const m = t.of("p9", "items").at(-1); assert.equal(m.items.find((o) => o.id === q.id).open, -1);
  assert.ok(!JSON.stringify(t.of("p9", "items")).includes("holder")); t.room.enter(amber); assert.ok(t.room.items.every((o) => o.kind !== "slat" || !o.open));
});

// ---- Under things
const inTo = (q, u, v) => ({ x: q.x + Math.cos(q.yaw) * u + Math.sin(q.yaw) * v, y: q.y + 0.05, z: q.z - Math.sin(q.yaw) * u + Math.cos(q.yaw) * v });
// A coarse walk over the floor from one place, crawling where it must, to see what can be reached.
function reached(col, from, goals, R = 9) {
  const S = 0.2, seen = new Set(), got = new Set(), todo = [[0, 0, from.y]]; seen.add("0 0");
  for (let k = 0; k < todo.length; k++) { const [i, j, y] = todo[k], x = from.x + i * S, z = from.z + j * S; goals.forEach((g, n) => { if (Math.hypot(g.x - x, g.z - z) < 0.45 && Math.abs(g.y - y) < 0.8) got.add(n); });
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, id = u + " " + v; if (seen.has(id) || Math.hypot(u, v) * S > R) continue; const X = from.x + u * S, Z = from.z + v * S, g = col.ray(X, y + 0.55, Z, 0, -1, 0, 1.6); if (!g || g.ny < 0.6 || col.touches(X, g.y + 0.42, Z, 0.29)) continue; seen.add(id); todo.push([u, v, g.y]); } }
  return got;
}
test("nothing old is walled in by what has been added", () => {
  for (const [seed, w] of worlds) {
    const bare = w.col.fork(), old = w.spots.filter((q) => !q.added), lost = []; const plain = makeWorld(seed); for (const q of plain.things) if (q.added && q.body) q.body.x = 1e7; // out of the way
    for (const q of w.things.filter((q) => q.added && q.k.shape)) { const near = old.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < 7 && Math.abs(o.y - q.y) < 3); if (!near.length) continue; const from = near[0], a = reached(plain.col, from, near), b = reached(bare, from, near); for (const n of a) if (!b.has(n)) lost.push(`${near[n].kind} by ${q.k.kind}`); }
    assert.deepEqual(lost, [], seed);
  }
});
test("under every bed, table, sideboard and bench there is room for anybody, and a way in and out", () => {
  for (const [seed, w] of worlds) { const bad = [], env = envOf(w); assert.ok(w.covers.length > 15, seed);
    for (const q of w.covers) for (const k of KINDS) { const T = tune(k); let ok = false; for (const [u, v] of [[0, q.hz + 0.75], [0, -q.hz - 0.75], [q.hx + 0.75, 0], [-q.hx - 0.75, 0]]) { const s = createBody(inTo(q, u, v)); if (w.col.touches(s.x, s.y + 0.45, s.z, 0.3)) continue; s.mode = "ground"; s.h = 0.72; if (!walk(s, inTo(q, 0, 0), 2.5, env, T, true) || Math.abs(s.y - q.y) > 0.5) continue; for (let i = 0; i < 20; i++) step(s, { x: 0, z: 0, f: 0, r: 0, crouch: true }, DT, env, T); if (walk(s, inTo(q, u, v), 2.5, env, T, true) && !buried(w.col, s)) { ok = true; break; } } if (!ok) bad.push([q.id, q.say, CAST[k].name]); }
    assert.deepEqual(bad, [], seed); }
});
test("a cloth hides whoever is under it until a seeker gets down to look, and it stirs", () => {
  const t = table(3), q = amber.covers.find((c) => c.say === "table"); t.hunt(); t.put(1, { ...inTo(q, 0, q.hz + 1.5), h: 0.72 }); t.run(0.1); t.clear(); t.put(1, { ...inTo(q, 0, 0), h: 0.72 }); t.put(2, inTo(q, 0, 4)); t.run(0.1);
  const stirs = t.of("p2", "event", "stir"); assert.equal(stirs.length, 1); assert.equal(stirs[0].id, q.id); assert.equal(t.of("p0", "event", "stir").length, 0, "not told while they wait");
  t.ask(1, { type: "tuck" }); t.seek(); t.put(2, { x: 0, y: 190, z: 0 }); t.put(0, inTo(q, 0, q.hz + 0.9)); t.clear(); t.run(2);
  assert.equal(t.P(1).role, "hider"); assert.ok(t.of("p0", "snap").every((m) => !m.p.some((o) => o.id === "p1")));
  t.put(0, { h: 0.72 }); t.run(1.2); assert.equal(t.P(1).role, "seeker");
});

// ---- Round stones
const rocks = (w) => w.items.filter((q) => q.kind === "roller"), by = (q, along, out, t = 1) => { const c = rolled({ ...q, t }), a = along * q.way; return { x: c.x + Math.cos(q.yaw) * a + Math.sin(q.yaw) * out, y: c.y + 0.05, z: c.z - Math.sin(q.yaw) * a + Math.cos(q.yaw) * out }; };
// Walk somewhere, rolling whatever is leaned on
function push(s, q, to, t, env, T, w, low = false) { for (let i = 0; i < t * 60; i++) { if (s.y > rolled(q).y + 1.2) return false; // never up over it
    const x = to.x - s.x, z = to.z - s.z, d = Math.hypot(x, z); if (d < 0.2) return true; const h = heaving(s, x / d, z / d, [q]); if (h) { q.t = Math.max(0, Math.min(1, q.t + (h.dir * HEAVE * DT) / span(q))); lodge(w, env.col, q); } step(s, { x: x / d, z: z / d, f: 1, r: 0, crouch: low }, DT, env, T); } return false; }
const still = (s, n, env, T, low) => { for (let i = 0; i < n; i++) step(s, { x: 0, z: 0, f: 0, r: 0, crouch: low }, DT, env, T); };
test("a round stone rolls aside for anybody, from both sides, and nobody is left stuck behind it", () => {
  for (const [seed, w] of worlds) { const list = rocks(w), bad = []; assert.ok(list.length >= 1, `${seed}: ${list.length}`);
    for (const one of list) for (const k of KINDS) { const T = tune(k), col = w.col.fork(), env = envOf(w, col), q = { ...one, t: 1 }, name = [one.id, CAST[k].name], home = w.spots.find((o) => o.rock === one.id); for (const o of w.items) if (o !== one) lodge(w, col, o); lodge(w, col, q); assert.ok(home, "a place behind it");
      const s = createBody(by(q, 0, 1.15)); still(s, 20, env, T); if (!push(s, q, by(q, 0, 0.75), 3, env, T, w) && q.t > 0.4) bad.push([...name, "front", q.t]);
      if (!push(s, q, by(q, 0, -1.3), 5, env, T, w, true) || !push(s, q, home, 4, env, T, w, true)) bad.push([...name, "in", +beside(q, s).out.toFixed(2), +q.t.toFixed(2)]);
      if (!inHollow(q, s) || s.mode !== "ground") bad.push([...name, "not behind", s.mode]); if (bumps({ ...q, ...rolled({ ...q, t: 1 }), t: 1 }, s)) bad.push([...name, "in its way"]);
      q.t = 1; lodge(w, col, q); still(s, 20, env, T, true); if (buried(col, s)) bad.push([...name, "buried"]);
      if (!push(s, q, by(q, 0, -0.9), 4, env, T, w, true) && q.t > 0.4 || !push(s, q, by(q, 0, 1.3), 6, env, T, w, true)) bad.push([...name, "out", +beside(q, s).out.toFixed(2), +q.t.toFixed(2)]);
      still(s, 20, env, T); if (!canLeave(s, env, T)) bad.push([...name, "cannot leave"]);
    }
    assert.deepEqual(bad, [], seed); }
});
test("walking straight at a shut stone rolls it aside and carries on in, without climbing it", () => {
  const T = tune(0); for (const [seed, w] of worlds) for (const one of rocks(w)) for (const a of [-0.35, 0, 0.35]) { const col = w.col.fork(), env = envOf(w, col), q = { ...one, t: 1 }; for (const o of w.items) if (o !== one) lodge(w, col, o); lodge(w, col, q); const s = createBody(by(q, a, 1.2)); still(s, 15, env, T); push(s, q, by(q, 0, -1.5), 4.5, env, T, w); assert.ok(q.t < 0.46 && s.mode === "ground" && s.y < rolled(q).y + 0.6, `${seed} ${one.id} ${a}: ${q.t.toFixed(2)} ${s.mode}`); }
});
test("leaning on the edge of a stone rolls it, the referee moves it at one pace, and it stops short of anybody", () => {
  const t = table(2), one = rocks(amber)[0], q = t.room.items[one.id]; q.t = 0; lodge(amber, t.room.col, q); t.put(1, { x: 0, y: 190, z: 0 });
  t.put(0, by(q, -1.2, 0, 0)); const s = t.P(0).s, ax = Math.cos(q.yaw) * q.way, az = -Math.sin(q.yaw) * q.way; assert.equal(heaving(s, ax, az, [q])?.dir, 1); t.clear();
  t.ask(0, { type: "roll", id: q.id, dir: 1 }); t.run(0.3); assert.ok(q.t > 0.08 && q.t < 0.2, `${q.t}`); t.run(1); const was = q.t; assert.ok(was < 0.25, "and stops when nobody leans"); assert.ok(t.of("p1", "items").length > 1 && t.of("p1", "items").at(-1).items[0].t === Math.round(was * 1000) / 1000);
  t.put(1, by(q, 0, 0)); t.put(0, by(q, -1.2, 0, q.t)); for (let i = 0; i < 60; i++) t.ask(0, { type: "roll", id: q.id, dir: 1 }), t.run(0.05), t.put(0, by(q, -1.2, 0, q.t)); assert.ok(q.t < 0.75, "not onto somebody in the mouth"); assert.ok(!bumps(q, t.P(1).s, 0.2));
  t.put(1, { x: 0, y: 190, z: 0 }); for (let i = 0; i < 60; i++) t.ask(0, { type: "roll", id: q.id, dir: 1 }), t.run(0.05), t.put(0, by(q, -1.2, 0, q.t)); assert.equal(q.t, 1);
});
test("behind a shut stone nobody is seen or found, and it opens for whoever pushes, however hard it is held", () => {
  const t = table(3), one = rocks(amber)[0], q = t.room.items[one.id], home = amber.spots.find((o) => o.rock === one.id); t.hunt(); q.t = 1; lodge(amber, t.room.col, q); t.put(1, { ...home, h: 0.72 }); t.ask(1, { type: "tuck" });
  t.seek(); t.put(2, { x: 0, y: 190, z: 0 }); t.put(0, by(q, 0, 0.9)); t.clear(); t.run(3); assert.equal(t.P(1).role, "hider"); assert.ok(t.of("p0", "snap").every((m) => !m.p.some((o) => o.id === "p1")));
  t.ask(1, { type: "untuck" }); for (let i = 0; i < 80; i++) t.ask(1, { type: "roll", id: q.id, dir: 1 }), t.ask(0, { type: "roll", id: q.id, dir: -1 }), t.run(0.05); assert.equal(q.t, 0);
  t.put(0, by(q, 0, -1)); t.run(0.1); assert.ok(t.of("p0", "snap").at(-1).p.some((o) => o.id === "p1"));
});
test("a page cannot roll a stone from afar or before it may set out; latecomers see it where it is; a new world starts afresh", () => {
  const t = table(2), one = rocks(amber)[0], q = t.room.items[one.id], start = one.t; t.put(0, by(q, 0, 9)); const dir = q.t > 0.5 ? -1 : 1; for (const id of [q.id, -1, "x", null, 0.5, 1e9]) t.ask(0, { type: "roll", id, dir }); t.put(0, by(q, 0, 1)); for (const d of [0, 2, NaN,  "1", null]) t.ask(0, { type: "roll", id: q.id, dir: d }); t.run(0.3); assert.equal(q.t, start);
  t.hunt(); t.put(0, by(q, 0, 1)); t.ask(0, { type: "roll", id: q.id, dir }); t.run(0.3); assert.equal(q.t, start, "seekers wait");
  t.seek(); t.put(0, by(q, 0, 1)); t.ask(0, { type: "roll", id: q.id, dir }); t.run(0.6); assert.notEqual(q.t, start); t.room.join("p9", "Late"); assert.equal(t.of("p9", "items").at(-1).items.find((o) => o.id === q.id).t, Math.round(q.t * 1000) / 1000);
  t.room.enter(amber); assert.equal(t.room.items[one.id].t, start); assert.equal(one.t, start);
});

// ---- Stone animals
const bare = (w) => w.statues.filter((q) => q.kind == null), before_ = (q, d) => ({ x: q.x + Math.sin(q.yaw) * d, y: q.y, z: q.z + Math.cos(q.yaw) * d });
test("every world has a garden with empty plinths, and anybody can walk up, get on and off again", () => {
  for (const [seed, w] of worlds) { const bad = [], env = envOf(w); assert.ok(bare(w).length >= 2 && w.statues.length >= bare(w).length + 5, `${seed}: ${w.statues.length}`);
    for (const q of bare(w)) { assert.ok(w.spots.some((o) => o.statue === q.id)); for (const k of KINDS) { const T = tune(k), s = createBody({ ...before_(q, 2), y: q.y + 0.4 }); still(s, 40, env, T); if (!walk(s, before_(q, 1.1), 2, env, T) || vacant(w, s) !== q) bad.push([q.id, CAST[k].name, "up to it"]); Object.assign(s, { x: q.x, y: q.y, z: q.z, mode: "ground" }); still(s, 20, env, T); if (buried(w.col, s) || Math.abs(s.y - q.y) > 0.1) bad.push([q.id, CAST[k].name, "on it"]); if (!walk(s, before_(q, 1.8), 2, env, T) || !canLeave(s, env, T)) bad.push([q.id, CAST[k].name, "off"]); } }
    assert.deepEqual(bad, [], seed); }
});
test("on a plinth you are a statue to everybody, one to each, until you step down or somebody comes close enough to touch", () => {
  const t = table(3), [q, other] = bare(amber); t.hunt(); t.put(1, before_(q, 1.1)); t.put(2, before_(q, 1.2)); t.ask(1, { type: "pose", id: other.id }); assert.ok(!t.P(1).tucked, "not from here"); t.ask(1, { type: "pose", id: q.id }); const h = t.P(1); assert.ok(h.tucked && h.s.h === 1.25 && h.s.x === q.x); assert.equal(t.of("p1", "you").at(-1).statue, q.id);
  t.clear(); t.ask(2, { type: "pose", id: q.id }); assert.ok(!t.P(2).tucked); assert.equal(t.of("p2", "event", "cannot")[0].of, "stood"); t.run(0.1); assert.equal(t.of("p2", "snap").at(-1).p.find((o) => o.id === "p1").st, q.id + 1);
  t.seek(); t.put(2, { x: 0, y: 190, z: 0 }); t.put(0, before_(q, 3)); t.run(2); assert.equal(h.role, "hider"); t.room.receive("p1", { type: "state", x: q.x, y: q.y, z: q.z, yaw: 0, mode: "ground", h: 1.25, n: 1e6 }); assert.equal(h.s.yaw, q.yaw, "stone does not turn");
  t.ask(1, { type: "untuck" }); t.run(0.1); assert.ok(!t.of("p0", "snap").at(-1).p.find((o) => o.id === "p1").st); t.ask(1, { type: "pose", id: q.id }); t.put(0, before_(q, 1.2)); t.run(1.5); assert.equal(h.role, "seeker"); assert.equal(t.room.plinth(h), null);
});
test("no seeker poses, nobody poses from afar, and odd numbers do nothing", () => {
  const t = table(2), q = bare(amber)[0]; t.hunt(); for (const id of [-1, 1e9, "0", null, 0.5, amber.statues.find((o) => o.kind != null).id]) t.put(1, before_(amber.statues[id] || q, 1.1)), t.ask(1, { type: "pose", id }); assert.ok(!t.P(1).tucked); t.put(1, before_(q, 4)); t.ask(1, { type: "pose", id: q.id }); assert.ok(!t.P(1).tucked);
  t.put(0, before_(q, 1.1)); t.ask(0, { type: "pose", id: q.id }); t.seek(); t.ask(0, { type: "pose", id: q.id }); assert.ok(!t.P(0).tucked);
});
test("a stone rolled aside onto somebody leaves them free to walk away, and one let go of stops at once", () => {
  for (const [seed, w] of worlds) { const bad = []; for (const one of rocks(w)) for (const k of KINDS) for (const u of [-0.5, 0, 0.5]) { const T = tune(k), col = w.col.fork(), env = envOf(w, col), q = { ...one, t: 1 }; for (const o of w.items) if (o !== one) lodge(w, col, o); lodge(w, col, q); const s = createBody(by(q, u, 0, 0)); still(s, 20, env, T); while (q.t > 0) (q.t = Math.max(0, q.t - (HEAVE * DT) / span(q))), lodge(w, col, q), still(s, 1, env, T); still(s, 30, env, T); if (buried(col, s) || !canLeave(s, env, T)) bad.push([one.id, CAST[k].name, u]); } assert.deepEqual(bad, [], seed); }
  const t = table(1), one = rocks(amber)[0], q = t.room.items[one.id]; q.t = 0.5; lodge(amber, t.room.col, q); t.put(0, by(q, 0, 1)); t.ask(0, { type: "roll", id: q.id, dir: 1 }); t.run(0.1); const was = q.t; assert.ok(was > 0.5); t.ask(0, { type: "roll", id: q.id, dir: 0 }); t.run(1); assert.ok(q.t - was < 0.03, `${q.t - was}`);
});
test("critters use the new places as well: behind a shut stone, and as statues, and both can be found", () => {
  for (const want of ["rock", "statue"]) {
    const at = amber.spots.find((o) => o[want] != null), t = table(1, { ...amber, spots: [{ ...at }], home: { ...amber.home } }); t.put(0, { x: at.x + 70, y: at.y, z: at.z }); t.hunt(); const b = [...t.room.players.values()].find((p) => p.bot); assert.ok(b && b.tucked); t.clear(); t.run(3.2); assert.equal(t.room.phase, "seek"); assert.equal(t.room.list("hider").length, 1);
    if (want === "rock") { const q = t.room.items[at.rock]; assert.equal(q.t, 1); assert.equal(t.room.things().items.find((o) => o.id === q.id).t, 1); t.put(0, by(q, 0, 0.9)); t.run(2); assert.ok(t.of("p0", "snap").at(-1).p.length === 0); assert.equal(b.role, "hider"); for (let i = 0; i < 60; i++) t.ask(0, { type: "roll", id: q.id, dir: -1 }), t.run(0.05); assert.equal(q.t, 0); t.put(0, { x: at.x + Math.sin(q.yaw) * 1.2, y: at.y, z: at.z + Math.cos(q.yaw) * 1.2 }); }
    else { const q = amber.statues[at.statue]; t.put(0, before_(q, 4)); t.run(0.2); assert.equal(t.of("p0", "snap").at(-1).p[0].st, q.id + 1); assert.equal(b.s.h, 1.25); t.put(0, before_(q, 1.2)); }
    t.run(1.5); assert.equal(b.role, "found", want);
  }
});
