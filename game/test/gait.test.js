// What an eye would forgive least about the way the characters move, measured without a page.
import test from "node:test";
import assert from "node:assert/strict";
import { Mover } from "../client/gait/move.js";
import { MOVES, pick, FIELDS } from "../client/gait/table.js";
import { frame, who } from "../shared/cast.js";
import { measure, seams, NAMES } from "../dev/gait-check.mjs";
import { ground, STEP } from "../dev/states.js";
const all = (f) => NAMES.forEach((n, k) => f(k, n)), body = (o = {}) => ({ x: 0, y: 0, z: 0, yaw: 0, mode: "ground", h: 1.25, vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: -1, ...o });
const run = (m, s, seconds, col = ground({}).col, each) => { for (let i = 0; i < seconds * 60; i++) { s.x += s.vx * STEP; s.z += s.vz * STEP; m.update(s, STEP, col); each?.(i); } };

test("Planted feet and hands stay where they are put", () => all((k, n) => { for (const st of ["walk", "run", "sprint", "creep"]) { const r = measure(st, k); assert.ok(r.slide < 9, `${n} slides ${r.slide.toFixed(1)} mm in one step (${st})`); } }));
test("Nothing goes under the ground or into the wall", () => all((k, n) => { for (const st of ["run", "crawl", "uphill", "thud", "climb", "sleep", "nap", "napup", "napdown", "fireup"]) { const r = measure(st, k); assert.ok(r.sunk < 5, `${n}: ${r.hit} is ${r.sunk.toFixed(1)} cm deep (${st})`); } }));
test("Everybody fits under the roof that the rules let them under", () => all((k, n) => { const r = measure("crawl", k); assert.ok(r.top < frame(k).low + 0.05, `${n} is ${r.top.toFixed(2)} tall lying down, and the roof is ${frame(k).low}`); }));
test("Hands stay on a rope or a wall, whatever the size", () => all((k, n) => { for (const st of ["climb", "sideways", "zip", "rope", "ladder", ...(who(k).size > 0.8 ? ["row"] : [])]) { const r = measure(st, k); assert.ok(r.reach < 14, `${n}: ${r.far} is ${r.reach.toFixed(1)} cm short (${st})`); } }));
test("Moving from one way of moving to any other never snaps", () => all((k, n) => { for (const q of seams(k)) assert.ok(q.worst < 55, `${n}: ${q.part} jumps ${q.worst.toFixed(0)} cm from ${q.a} to ${q.b}`); }));
test("A character is drawn the size it is", () => all((k, n) => { const m = new Mover(n, k); run(m, body(), 1); assert.ok(m.top > 1.05 * who(k).size && m.top < 1.65 * who(k).size, `${n} is ${m.top.toFixed(2)} tall`); }));

test("Down on all fours when quick, up again when slow, and no dithering between", () => all((k, n) => {
  const m = new Mover(n, k), s = body(); run(m, s, 1); assert.equal(m.four, 0);
  s.vz = MOVES[n].from + 2; run(m, s, 1.5); assert.equal(m.four, 1, `${n} should run on all fours`);
  let turns = 0, was = m.want4; for (let i = 0; i < 240; i++) { s.vz = MOVES[n].from * (0.88 + 0.13 * Math.sin(i * 0.9)); run(m, s, STEP); if (m.want4 !== was) turns++; was = m.want4; } assert.ok(turns <= 1, `${n} changed its mind ${turns} times`);
  s.vz = 0; run(m, s, 1.5); assert.equal(m.four, 0);
  s.carry = true; s.vz = 7; run(m, s, 1.5); assert.equal(m.four, 0, `${n} has its hands full`);
}));
test("Left alone they fall asleep, and wake when they move", () => all((k, n) => {
  const m = new Mover(n, k), s = body(); run(m, s, 35); assert.equal(m.asleep, false); run(m, s, 12); assert.equal(m.asleep, true, `${n} should be asleep`);
  s.vz = 2; run(m, s, 0.1); assert.equal(m.asleep, false); run(m, s, 1.5); assert.ok(m.rest.sleep < 0.02);
}));
test("Nobody dozes off while hiding low, carrying, holding on or told not to", () => {
  for (const o of [{ h: 0.72 }, { carry: true }, { mode: "climb" }, { mode: "zip" }, { e: 1 }]) { const m = new Mover("Cat", 2); run(m, body(o), 50); assert.equal(m.asleep, false, JSON.stringify(o)); }
  const m = new Mover("Cat", 2); m.nap = false; run(m, body(), 50); assert.equal(m.asleep, false);
});
test("Codes 4, 5 and 6: asleep at once, stirring, and sitting up", () => all((k, n) => {
  const m = new Mover(n, k), s = body({ e: 4 }); run(m, s, 2); assert.equal(m.asleep, true); const lying = m.top;
  s.e = 5; run(m, s, 1.5); assert.equal(m.asleep, false); s.e = 6; run(m, s, 1.5); assert.ok(m.rest.bleary > 0.9 && m.top > lying + 0.2 * who(k).size, `${n} sits up`); s.e = 4; run(m, s, 2.5); assert.ok(m.asleep && m.top < lying * 1.15);
}));
test("Rubbish from the network does no harm", () => {
  for (const o of [{ mode: "nonsense" }, { mode: "constructor" }, { h: undefined, e: undefined, vx: 0 }, { e: 99 }]) { const m = new Mover("Bear", 3); run(m, body(o), 0.5, null); assert.ok(Number.isFinite(m.top) && Number.isFinite(m.rig.bones[0].position.y), JSON.stringify(o)); }
});
test("A gait between two others lies between them", () => { const out = {}; for (const m of Object.values(MOVES)) for (const list of [m.two, m.four]) for (let v = 0; v < 13; v += 0.5) { pick(list, v, out); for (const f of FIELDS) assert.ok(Number.isFinite(out[f]) && out[f] >= Math.min(...list.map((g) => g[f])) - 1e-9 && out[f] <= Math.max(...list.map((g) => g[f])) + 1e-9); } });
