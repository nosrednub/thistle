// Honey Hush. An old bear snores beside its honey. Tiptoe in, take a pot, and carry it out of the ring.
// Running close by makes the bear sleep lightly. Before it looks up the snoring stops, and then whoever is
// moving in plain sight is spotted: the pot goes back, and they have to leave the ring before they
// may try again. Nobody is hurt, chased or sent away. No rendering and no network code here.
import { who } from "./cast.js";
export const HONEY = { ring: 28, time: 420, take: 1.7, stir: 1.9, reach: 34, still: 0.55 };
const { hypot, sin, cos, min, max, PI } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z);
export const pots = (n) => (n < 2 ? 5 : min(16, n * 3));

// A dry, level place near the campfire with things to hide behind on the way in.
export function lair(w, fire, rng) {
  let best = null, top = -1;
  // Near by if it can, further off and on rougher ground if it must
  for (let t = 0; t < 2400 && !(best && t % 300 === 0); t++) {
    const far = Math.floor(t / 300), a = rng() * 2 * PI, d = 38 + rng() * (45 + min(far, 4) * 45), x = fire.x + sin(a) * d, z = fire.z + cos(a) * d, y = w.height(x, z);
    if (y < -20 || Math.abs(y - fire.y) > 14 + far * 14 || w.water(x, z) > y - 0.3) continue;
    let ok = true; for (let i = 0; i < 9 && ok; i++) { const u = x + (i ? cos(i * 0.785) * 2.3 : 0), v = z + (i ? sin(i * 0.785) * 2.3 : 0), h = w.height(u, v); ok = Math.abs(h - y) < 0.7 + min(far, 3) * 0.2 && w.water(u, v) < h && !w.col.touches(u, h + 0.9, v, 0.5) && w.col.clear(u, h + 0.6, v, u, h + 2.6, v); }
    if (!ok || w.items.some((q) => flat(q, { x, z }) < 3) || w.spawns.some((q) => flat(q, { x, z }) < 6)) continue;
    // How much of the ring is out of its sight, and can people walk in from most sides?
    let cover = 0, dry = 0; for (let i = 0; i < 12; i++) { const s = sin(i * 0.5236), c = cos(i * 0.5236); for (const r of [7, 13, 20]) if (!w.col.clear(x, y + 1.1, z, x + s * r, w.height(x + s * r, z + c * r) + 0.6, z + c * r)) cover++; const e = w.height(x + s * 20, z + c * 20); if (e > y - 12 && w.water(x + s * 20, z + c * 20) < e + 0.6) dry++; }
    const v = min(cover, 20) + dry * 1.5; if (dry > 5 - min(far, 3) && v > top) (top = v), (best = { x, y, z, yaw: rng() * 6.28 });
  }
  return best;
}
// About to begin: where the bear lies, and the honey behind its back.
export function lay(room) {
  const at = lair(room.world, room.meet, room.rng); if (!at) return null;
  const total = pots(room.humans().length);
  return { ...at, pile: { x: at.x - sin(at.yaw) * 1.5, y: room.world.height(at.x - sin(at.yaw) * 1.5, at.z - cos(at.yaw) * 1.5), z: at.z - cos(at.yaw) * 1.5 }, left: total, total, mood: "asleep", till: room.time + 14, r: HONEY.ring };
}
export const bear = (h) => ({ x: h.x, y: h.y + 0.03, z: h.z, yaw: h.yaw, mode: "ground", h: 1.25, e: 4 });
export const show = (h) => ({ type: "honey", x: h.x, y: h.y, z: h.z, r: h.r, pile: h.pile, left: h.left, total: h.total, mood: h.mood });

// How much noise somebody makes, as heard from the bear. The page shows the same.
export function loud(kind, s, h, even = false) {
  if (s.h < 1 && s.mode === "ground") return 0;
  const v = hypot(s.vx || 0, s.vz || 0), d = hypot(s.x - h.x, s.y - h.y, s.z - h.z); if (d > 18 || v < 4.4) return 0;
  return (v > 6.6 ? 2.6 : 1) * (1 - d / 22) * (!even && who(kind).quiet ? 0.4 : 1);
}
export function tick(room, dt) {
  const h = room.honey, b = room.players.get("bear"), all = room.humans(), tell = () => room.all(show(h)); let news = false;
  if (h.mood === "asleep") { for (const p of all) h.till -= dt * loud(p.kind, p.s, h, room.settings.even); if (room.time >= h.till) (h.mood = "stirring"), (h.till = room.time + HONEY.stir), (b.s.e = 5), (news = true); }
  else if (h.mood === "stirring") { if (room.time >= h.till) { h.mood = "looking"; h.from = room.time; h.till = room.time + 3 + room.rng() * 2; b.s.e = 6; b.s.h = 1.25; news = true; } }
  else {
    // It turns to whoever is most out in the open, moving or not, so keeping still takes nerve.
    const seen = all.filter((p) => flat(p.s, h) < HONEY.reach && room.sees({ kind: 3, s: b.s }, p)).sort((a, c) => flat(a.s, h) - flat(c.s, h));
    if (seen[0]) { const d = Math.atan2(seen[0].s.x - h.x, seen[0].s.z - h.z) - b.s.yaw; b.s.yaw += Math.atan2(sin(d), cos(d)) * min(1, dt * 5); }
    if (room.time > h.from + 0.4) for (const p of seen) if (!p.shy && hypot(p.s.vx || 0, p.s.vy || 0, p.s.vz || 0) > HONEY.still && flat(p.s, h) < h.r) {
      p.shy = true; if (p.honey) (p.honey = false), h.left++, (news = true);
      room.log("spotted", p.s); room.all({ type: "event", kind: "spotted", id: p.id, name: p.name, x: p.s.x, y: p.s.y, z: p.s.z }); room.you(p);
    }
    if (room.time >= h.till) { const some = h.left / h.total; h.mood = "asleep"; h.till = room.time + 7 + room.rng() * 9 * max(0.5, some); b.s.e = 4; news = true; }
  }
  for (const p of all) {
    const d = flat(p.s, h);
    if (d > h.r) {
      if (p.shy) (p.shy = false), room.you(p);
      if (p.honey) {
        p.honey = false; p.stars++; p.score++; room.log("honey", p.s); room.you(p);
        const out = all.filter((q) => q.honey).length; room.all({ type: "event", kind: "pot", id: p.id, name: p.name, left: h.left + out, x: p.s.x, y: p.s.y, z: p.s.z }); room.roster();
        if (!h.left && !out) return room.finish(all.length > 1 ? most(all) : "Every pot, and the bear is still asleep");
      }
    } else if (!p.honey && !p.shy && h.left && flat(p.s, h.pile) < HONEY.take && Math.abs(p.s.y - h.pile.y) < 1.6) { p.honey = true; h.left--; news = true; room.you(p); room.send(p.id, { type: "event", kind: "gotpot" }); }
  }
  if (news) tell();
}
export function most(all) { const list = [...all].sort((a, b) => b.stars - a.stars); return list[1] && list[0].stars === list[1].stars ? "A tie for the most honey" : `${list[0].name} carried off the most honey`; }
