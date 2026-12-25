// The Three Ways Race: row, dive, run, ride the wind and glide home to a campfire. Gates count in order, by
// where you are and not by how you got there, so any way between two of them is fair. Each one
// passed is somewhere to come back to, and gives back strength and breath. Nobody waits long: once
// the first person is home the others have a minute and a half. No rendering and no network code here.
import { course } from "./course.js";
import { DRAUGHT } from "./things.js";
export const RACE = { count: 4, time: 600, last: 90, back: 4 };
const { hypot, abs, min, max, sin, cos, atan2, round } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);

// Did somebody who went from a to b pass this gate on the way? Under water it has to be through the hoop.
export function passed(g, a, b) {
  const lift = g.k === "dive" ? 0.6 : 0, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, sunk = g.k === "dive" ? 1 : 0, l = dx * dx + dz * dz + dy * dy * sunk;
  const u = l ? max(0, min(1, ((g.x - a.x) * dx + (g.z - a.z) * dz + sunk * (g.y - a.y - lift) * dy) / l)) : 1, x = a.x + dx * u - g.x, y = a.y + lift + dy * u - g.y, z = a.z + dz * u - g.z;
  return sunk ? hypot(x, y, z) < g.r : hypot(x, z) < g.r && abs(y) < (g.k === "fire" ? 22 : 11);
}
// Through a hoop in the air: a burst of speed the way you are flying, and a little height
export function whoosh(s) { const v = hypot(s.vx, s.vz) || 1, a = v > 2 ? atan2(s.vx, s.vz) : s.yaw; s.vx = sin(a) * 22; s.vz = cos(a) * 22; s.vy = max(s.vy, 4.5); s.stamina = min(1, s.stamina + 0.3); s.tired = false; }
export const rowing = (room, p) => room.phase === "race" && room.race.gates[p.leg]?.k === "row";
// Boats that belong to the race lie at the end of the list of things, out of sight until somebody needs one.
function boat(room, p) {
  let q = room.items.find((q) => q.race && (q.by === "moor" || q.by === p.id)); if (!q) room.items.push((q = { id: room.items.length, kind: "boat", race: true, by: "moor", x: 0, y: 0, z: 0, yaw: 0 }));
  return q;
}
export function seat(room, p, at) {
  const q = boat(room, p), w = room.world.water(at.x, at.z);
  Object.assign(q, { x: at.x, y: w - DRAUGHT, z: at.z, yaw: at.yaw, by: p.id }); p.item = q.id; p.tucked = false;
  p.s = { ...p.s, x: at.x, y: w + 0.1, z: at.z, yaw: at.yaw, mode: "row", h: 1.25, vx: 0, vy: 0, vz: 0 }; p.moved = room.time; p.odd = p.prev = null; room.loose(q);
}
export function tidy(room) { const left = room.items.filter((q) => q.race && q.by == null); for (const q of left) q.by = "moor"; if (left.length) room.loose(...left); }

export function lay(room) { const c = course(room.world); return c && { ...c, go: room.time + RACE.count, done: 0, first: 0 }; }
export const show = (room, p) => { const { gates, rings, gust, guide, up, land, go } = room.race, r = (v) => round(v * 10) / 10, slim = (q) => q && Object.fromEntries(Object.entries(q).map(([k, v]) => [k, typeof v === "number" ? round(v * 100) / 100 : v])); return { type: "race", gates: gates.map(slim), rings: rings.map(slim), gust: slim(gust), guide: slim(guide), up: slim(up), trail: land.filter((_, i) => i % 5 === 0 || i === land.length - 1).map((q) => [r(q.x), r(q.z)]), go: go - room.time, leg: p?.leg || 0, home: p?.home || 0 }; };
// Everybody to the line, or a latecomer, who is timed from when they set out
export function line(room, p, i) { p.leg = 0; p.home = 0; p.from = max(room.race.go, room.time); seat(room, p, room.race.start[i % room.race.start.length]); }

// Back to the last gate, facing the next one: in a boat on the first part, and on foot after that
export function rescue(room, p) {
  const { gates, start } = room.race, g = gates[p.leg - 1], to = gates[p.leg] || g; room.letGo(p); room.you(p);
  const from = g || start[p.color % start.length], yaw = atan2(to.x - from.x, to.z - from.z), w = room.world;
  if (rowing(room, p)) { const at = { x: from.x, y: 0, z: from.z, yaw }; room.place(p, { ...at, y: w.water(at.x, at.z) - 0.8, way: true }); seat(room, p, at); return room.you(p); }
  // Not on top of somebody who came back just before
  let at = null; for (let i = 0; i < 9 && !at; i++) { const x = from.x + (i ? sin(i * 0.8) * 1.7 : 0), z = from.z + (i ? cos(i * 0.8) * 1.7 : 0), y = max(w.height(x, z) + 0.05, w.water(x, z) - 0.86); if (!w.col.touches(x, y + 0.8, z, 0.5) && [...room.players.values()].every((o) => o === p || flat(o.s, { x, z }) > 0.8)) at = { x, y, z }; }
  room.place(p, { ...(at || { x: from.x, y: max(from.y + 0.05, w.water(from.x, from.z) - 0.86), z: from.z }), yaw, way: true }); p.prev = null;
}
const racers = (room) => [...room.players.values()].filter((p) => p.role === "racer");
export const order = (room) => { const { gates } = room.race, left = (p) => (gates[p.leg] ? hypot(gates[p.leg].x - p.s.x, gates[p.leg].z - p.s.z) : 0); return racers(room).sort((a, b) => (a.home && b.home ? a.home - b.home : a.home ? -1 : b.home ? 1 : b.leg - a.leg || left(a) - left(b))); };

export function tick(room, dt) {
  const { race } = room, bird = room.friends[0]; if (bird && race.guide) { const a = room.time * 0.9; Object.assign(bird, { x: race.guide.x + sin(a) * 1.6, y: race.guide.y + 1.7 + sin(a * 2) * 0.2, z: race.guide.z + cos(a) * 1.6, yaw: a + 1.57 }); }
  if (room.time < race.go) return;
  for (const p of racers(room)) {
    const a = p.prev || p.s, g = race.gates[p.leg]; p.prev = { x: p.s.x, y: p.s.y, z: p.s.z }; if (p.home || !g || !passed(g, a, p.s)) continue;
    p.leg++; const t = room.time - p.from, home = p.leg === race.gates.length;
    room.all({ type: "event", kind: "gate", id: p.id, i: p.leg - 1, t: round(t * 10) / 10 });
    if (g.k === "wind") room.log("wind", p.s);
    if (!home) continue;
    p.home = t; race.done++; p.place = race.done; p.score += [3, 2, 1][p.place - 1] || 0; room.log("home", p.s);
    room.all({ type: "event", kind: "home", id: p.id, name: p.name, place: p.place, t: round(t * 10) / 10 }); room.roster();
    // Only a person can start the last minute and a half
    if (!p.bot && !race.first) { race.first = room.time; if (room.humans().some((o) => !o.home && !o.lost)) { room.ends = min(room.ends, room.time + RACE.last); room.roster(); room.all({ type: "event", kind: "lastcall", name: p.name, left: round(room.ends - room.time) }, (o) => o.home); } }
  }
  if ((race.told = (race.told || 0) - dt) <= 0) (race.told = 0.5), room.all({ type: "places", list: order(room).map((p) => [p.id, p.leg]) });
  const all = room.humans(); if (all.length && all.every((p) => p.home || p.lost) && all.some((p) => p.home)) room.finish(verdict(room));
}
export function verdict(room) { const all = order(room), p = all[0]; return !p?.home ? "Time! Nobody made it home" : all.length < 2 ? "Home, by water, land and air" : `${p.name} won the race`; }
