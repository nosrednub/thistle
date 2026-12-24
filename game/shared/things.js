// Things that are not fixed to the land: what you carry, doors, ladders and boats. The referee
// and every page use the same rules, so what looks solid is solid for everyone.
const { sin, cos, atan2, abs, max, min, hypot, PI } = Math;
export const RUNGS = 4.2, SWING = 1.5, DRAUGHT = 0.35, HULL = 1.8;
const REACH = { boat: 2.3 }, NEAR = 1.7;
export const hung = (kind) => kind === "door" || kind === "slat";
export const lifted = (kind) => !hung(kind) && kind !== "roller";
export const shelter = (kind) => kind === "crate" || kind === "barrel" || kind === "basket";
// Where you can take hold of it: a ladder at either end or the middle, a boat anywhere along it.
export function grips(q) {
  const fx = sin(q.yaw), fz = cos(q.yaw), at = (l, up) => ({ x: q.x + fx * l, y: q.y + up, z: q.z + fz * l });
  if (q.kind === "ladder") { const a = sin(q.tilt) * RUNGS, b = cos(q.tilt) * RUNGS; return [at(0, 0), at(a / 2, b / 2), at(a, b)]; }
  if (q.kind === "boat") return [at(-HULL, 0.6), at(0, 0.6), at(HULL, 0.6)];
  return [q];
}
// The thing you would pick up from here. The page uses the same rule to offer it.
export function within(s, items, only = null) {
  let best = 1, it = null;
  for (const q of items) {
    if (q.by != null || q.gone || !lifted(q.kind) || (only && q.kind !== only) || abs(q.x - s.x) > 7 || abs(q.z - s.z) > 7) continue;
    for (const p of grips(q)) {
      if (abs(p.y - s.y) > 1.6) continue;
      const l = hypot(p.x - s.x, p.z - s.z) || 1, d = (l - 0.35 * max(0, ((p.x - s.x) * sin(s.yaw) + (p.z - s.z) * cos(s.yaw)) / l)) / (REACH[q.kind] || NEAR);
      if (d < best) (best = d), (it = q);
    }
  }
  return it;
}
// Loose things are solid wherever they stand. Ladders are for climbing, not for bumping into.
export function lodge(world, col, q) {
  const k = world.kit[q.kind]?.[0];
  if (q.kind === "roller") Object.assign(q, rolled(q));
  if (q.by != null || q.gone || !k?.shape || (q.kind === "slat" && q.open)) col.unset(q.id); else col.set(q.id, k.shape, q.x, q.y, q.z, q.yaw + (q.open || 0) * SWING, q.s || 1);
}

// ---- Doors -------------------------------------------------------------------------------
// Hung on one side, they swing away from whoever pushes. open is -1, 0 or 1. The slatted door of a
// wardrobe only ever opens outwards, and does not bump into anybody while it does.
export const DOOR = 1.32, SLAT = 0.94, wide = (q) => (q.kind === "slat" ? SLAT : DOOR) * (q.s || 1);
export function doorway(q) { const w = wide(q) / 2; return { x: q.x + cos(q.yaw) * w, y: q.y, z: q.z - sin(q.yaw) * w }; }
// How far in front of the shut door somebody is (behind it is negative), and how far to one side.
export function facing(q, s) { const c = doorway(q), dx = s.x - c.x, dz = s.z - c.z; return { off: dx * sin(q.yaw) + dz * cos(q.yaw), side: dx * cos(q.yaw) - dz * sin(q.yaw), up: s.y - c.y }; }
export const at = (q, s, reach) => { const f = facing(q, s); return abs(f.up) < 1.3 && abs(f.side) < 0.44 + wide(q) / 2 && abs(f.off) < reach; };
// The shut door this body is walking into, if any
export function pushing(s, wx, wz, items) {
  for (const q of items) { if (!hung(q.kind) || q.open || abs(q.x - s.x) > 3 || abs(q.z - s.z) > 3 || !at(q, s, 1.15)) continue; const f = facing(q, s); if ((wx * sin(q.yaw) + wz * cos(q.yaw)) * -Math.sign(f.off || 1) > 0.45 && abs(f.side) < 0.19 + wide(q) / 2) return q; }
  return null;
}
export function shutting(s, items) { for (const q of items) if (hung(q.kind) && q.open && abs(q.x - s.x) < 3 && abs(q.z - s.z) < 3 && at(q, s, 2.4) && abs(facing(q, s).off) > 0.5) return q; return null; }

// ---- Wardrobes: a slatted door with just enough room behind it ---------------------------
export const ROOM = 1.02;
export const within_ = (q, s) => { const f = facing(q, s), k = q.s || 1; return q.kind === "slat" && f.off < 0.05 && f.off > -ROOM * k && abs(f.side) < (SLAT / 2) * k && f.up > -0.5 && f.up < 1.4; };
export const wardrobe = (s, items) => { for (const q of items) if (q.kind === "slat" && abs(q.x - s.x) < 3 && abs(q.z - s.z) < 3 && within_(q, s)) return q; return null; };
// In front of one, near enough to take the handle
export const before = (s, items, reach = 1.7) => { let best = reach, it = null; for (const q of items) { if (q.kind !== "slat" || abs(q.x - s.x) > 3 || abs(q.z - s.z) > 3) continue; const f = facing(q, s); if (f.off > 0 && f.off < best && abs(f.up) < 1 && abs(f.side) < 0.85) (best = f.off), (it = q); } return it; };
// Where you stand inside, looking out
export const niche = (q) => { const c = doorway(q), k = 0.54 * (q.s || 1); return { x: c.x - sin(q.yaw) * k, y: q.y + 0.03, z: c.z - cos(q.yaw) * k, yaw: q.yaw }; };

// ---- Round stones: worn flat on two sides, each runs along its own short groove between lying open
// beside a hollow (t = 0) and standing across its mouth (t = 1). track: where its foot goes.
export const ROUND = 0.88, THICK = 0.46, HEAVE = 0.95;
export function rolled(q) { const n = q.track.length - 1, u = max(0, min(1, q.t)) * n, i = min(n - 1, Math.floor(u)), a = q.track[i], b = q.track[i + 1], k = u - i; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k }; }
export const span = (q) => { const a = q.track[0], b = q.track.at(-1); return hypot(b[0] - a[0], b[2] - a[2]); };
// How somebody stands to it. along: towards the shut end. out: in front of the hollow, or behind the stone.
export function beside(q, s) { const c = rolled(q), dx = s.x - c.x, dz = s.z - c.z, ax = cos(q.yaw), az = -sin(q.yaw), k = q.s || 1, along = (dx * ax + dz * az) * q.way, out = dx * sin(q.yaw) + dz * cos(q.yaw); return { along, out, up: s.y - c.y, gap: hypot(max(0, abs(along) - ROUND * k), max(0, abs(out) - THICK * k)) }; }
// The stone this body is leaning on, and which way that sends it. Whoever pushes at a shut one from in
// front or behind always rolls it aside, so nobody is ever shut in, or out.
export function heaving(s, wx, wz, items) {
  for (const q of items) {
    if (q.kind !== "roller" || abs(q.x - s.x) > 3 || abs(q.z - s.z) > 3) continue; const f = beside(q, s); if (f.gap > 0.5 || abs(f.up) > 1.2) continue;
    const ax = cos(q.yaw) * q.way, az = -sin(q.yaw) * q.way, u = wx * ax + wz * az, v = wx * sin(q.yaw) + wz * cos(q.yaw), edge = abs(f.along) > ROUND * (q.s || 1) * 0.75;
    if (edge && u * -Math.sign(f.along) > 0.5 && !(u > 0 && q.t >= 1)) return { q, dir: Math.sign(u) };
    if (v * -Math.sign(f.out) > 0.45 && q.t > 0.35) return { q, dir: -1 };
  }
  return null;
}
// Near enough to have a hand on it: all the way along its groove, or anywhere in the hollow behind
export const handy = (q, s) => { const f = beside(q, s); return (f.gap < 1.6 && abs(f.up) < 1.3) || inHollow(q, s); };
// Would it roll into this body, or this box? It stops, rather than press on anybody.
export const bumps = (q, s, r = 0.26) => { const f = beside(q, s); return f.along > 0 && f.gap < r && f.up > -1.2 && f.up < 1.7; };
// In the hollow behind it, near enough to roll it across from inside
export const inHollow = (q, s) => { const [x, y, z] = q.track.at(-1), dx = s.x - x, dz = s.z - z, side = abs(dx * cos(q.yaw) - dz * sin(q.yaw)), out = dx * sin(q.yaw) + dz * cos(q.yaw); return out < 0 && out > -(q.deep || 2.6) && side < 1.5 && abs(s.y - y) < 1; };

// ---- Ladders -----------------------------------------------------------------------------
// Stand one against whatever wall is ahead, or null if there is nothing to lean it on.
export function leaning(col, s) {
  const fx = sin(s.yaw), fz = cos(s.yaw), wall = [0.9, 1.5].map((h) => col.ray(s.x, s.y + h, s.z, fx, 0, fz, 2.6)).filter((h) => h && abs(h.ny) < 0.6).sort((a, b) => a.d - b.d)[0];
  if (!wall) return null;
  for (let back = 0.9; back < 2.5; back += 0.2) {
    const d = wall.d - back, x = s.x + fx * d, z = s.z + fz * d, g = col.ray(x, s.y + 1, z, 0, -1, 0, 2.2);
    if (!g || g.ny < 0.6 || !col.clear(s.x, s.y + 0.8, s.z, x, g.y + 0.8, z)) continue;
    let tilt = 1; for (let h = 0.4; h < RUNGS; h += 0.2) { const q = col.ray(x, g.y + h, z, fx, 0, fz, 3); if (q) tilt = min(tilt, atan2(max(0, q.d - 0.08), h)); }
    if (tilt < 0.17 || tilt > 0.62 || col.ray(x - fx * 0.3, g.y + 0.6, z - fz * 0.3, fx * sin(tilt), cos(tilt), fz * sin(tilt), RUNGS - 0.6)) continue;
    return { x, y: g.y, z, yaw: s.yaw, tilt };
  }
  return null;
}
// Otherwise it lies along the ground.
export function lying(col, p) {
  const e = col.ray(p.x + sin(p.yaw) * RUNGS, p.y + 1.5, p.z + cos(p.yaw) * RUNGS, 0, -1, 0, 3.5);
  return { ...p, y: p.y + 0.06, tilt: PI / 2 - (e ? atan2(e.y - p.y, RUNGS) : 0) };
}
// What the hands follow on the way up. face is the way you look while climbing.
export function rungs(q) {
  if (q.kind !== "ladder" || q.by != null || q.gone || q.tilt > 0.8) return null;
  const fx = sin(q.yaw), fz = cos(q.yaw), t = Math.tan(q.tilt), p = (h, l) => ({ x: q.x + fx * l, y: q.y + h, z: q.z + fz * l }), H = cos(q.tilt) * RUNGS;
  return { a: p(1.65, 1.65 * t - 0.34), b: p(H + 0.9, H * t - 0.34), sag: 0, steep: true, fast: true, face: [fx, fz], item: q.id };
}
