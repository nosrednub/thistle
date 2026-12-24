// Things that are not fixed to the land: what you carry, doors, ladders and boats. The referee
// and every page use the same rules, so what looks solid is solid for everyone.
const { sin, cos, atan2, abs, max, min, hypot, PI } = Math;
export const RUNGS = 4.2, SWING = 1.5, DRAUGHT = 0.35, HULL = 1.8;
const REACH = { boat: 2.3 }, NEAR = 1.7;
export const lifted = (kind) => kind !== "door";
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
  if (q.by != null || q.gone || !k?.shape) col.unset(q.id); else col.set(q.id, k.shape, q.x, q.y, q.z, q.yaw + (q.open || 0) * SWING, q.s || 1);
}

// ---- Doors -------------------------------------------------------------------------------
// Hung on one side, they swing away from whoever pushes. open is -1, 0 or 1.
export const DOOR = 1.32;
export function doorway(q) { const w = (DOOR / 2) * (q.s || 1); return { x: q.x + cos(q.yaw) * w, y: q.y, z: q.z - sin(q.yaw) * w }; }
// How far in front of the shut door somebody is (behind it is negative), and how far to one side.
export function facing(q, s) { const c = doorway(q), dx = s.x - c.x, dz = s.z - c.z; return { off: dx * sin(q.yaw) + dz * cos(q.yaw), side: dx * cos(q.yaw) - dz * sin(q.yaw), up: s.y - c.y }; }
export const at = (q, s, reach) => { const f = facing(q, s); return abs(f.up) < 1.3 && abs(f.side) < 1.1 && abs(f.off) < reach; };
// The shut door this body is walking into, if any
export function pushing(s, wx, wz, items) {
  for (const q of items) { if (q.kind !== "door" || q.open || abs(q.x - s.x) > 3 || abs(q.z - s.z) > 3 || !at(q, s, 1.15)) continue; const f = facing(q, s); if ((wx * sin(q.yaw) + wz * cos(q.yaw)) * -Math.sign(f.off || 1) > 0.45 && abs(f.side) < 0.85) return q; }
  return null;
}
export function shutting(s, items) { for (const q of items) if (q.kind === "door" && q.open && abs(q.x - s.x) < 3 && abs(q.z - s.z) < 3 && at(q, s, 2.4) && abs(facing(q, s).off) > 0.5) return q; return null; }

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
