// The last look round a finished world: whatever hangs in the air is set down, and every bridge
// reaches both banks. No random numbers, and nothing is chosen anew, so an island keeps its shape.
import { Shape } from "./collide.js";
import { N, S, HALF } from "./land.js";
import { settle, fitsLow } from "./world.js";
const { sin, cos, abs, max, min, floor, hypot, atan2, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), ease = (a, b, v) => ((v = clamp((v - a) / (b - a), 0, 1)), v * v * (3 - 2 * v));

// One thing's own copy of its shape, with every point moved by to(x, y, z, out)
function bend(w, q, to) {
  const o = [0, 0, 0], move = (m) => { if (!m) return m; const pos = Float32Array.from(m.pos); for (let i = 0; i < pos.length; i += 3) to(pos[i], pos[i + 1], pos[i + 2], o), pos.set(o, i); return { ...m, pos }; };
  q.k = { ...q.k, id: `${q.k.id}@${Math.round(q.x)},${Math.round(q.z)}`, mesh: move(q.k.mesh), far: move(q.k.far), drawn: null }; q.k.shape = new Shape(q.k.mesh.pos, q.k.mesh.idx);
  w.col.reshape(q.body, q.k.shape, q.yaw);
}

// ---- Fires: the seats are logs, and each lies on the ground where it is
export function seatFire(w, q) {
  const c = cos(q.yaw), s = sin(q.yaw), up = (x, z) => w.height(q.x + x * c + z * s, q.z + z * c - x * s) - q.y, logs = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, n: 0 })), of = (x, z) => logs[floor(((atan2(z, x) / (2 * PI) + 1) % 1) * 4)], pos = q.k.mesh.pos;
  for (let i = 0; i < pos.length; i += 3) if (hypot(pos[i], pos[i + 2]) > 1.75) { const l = of(pos[i], pos[i + 2]); (l.x += pos[i]), (l.z += pos[i + 2]), l.n++; }
  let most = 0; for (const l of logs) {
    if (!l.n) return 0; (l.x /= l.n), (l.z /= l.n); const r = hypot(l.x, l.z); (l.u = -l.z / r), (l.v = l.x / r);
    const at = (d) => up(l.x + l.u * d, l.z + l.v * d), a = at(-0.8), b = at(0.8); l.k = (b - a) / 1.6; l.h = (a + b) / 2; l.h += clamp(min(...[-0.45, 0, 0.45].map((d) => at(d) - l.h - l.k * d)), -0.12, 0) - 0.03; most = max(most, abs(a), abs(b));
  }
  if (most < 0.05) return most;
  bend(w, q, (x, y, z, o) => { const r = hypot(x, z); let d; if (r > 1.75) { const l = of(x, z); d = l.h + l.k * ((x - l.x) * l.u + (z - l.z) * l.v); } else d = up(x, z) * ease(0.45, 0.85, r); (o[0] = x), (o[1] = y + d), (o[2] = z); });
  return most;
}

// ---- Bridges: across the river, not along it, and as long as the river is wide there
const HALFWAY = 10.6, DECK = 0.2, WIDE = 1.75;
const hump = (u) => 1.7 * cos(min(1, u) * 0.985 * PI * 0.5) ** 1.1;
export function seatBridge(w, q) {
  const across = q.yaw + PI / 2, base = q.y + DECK, ways = [];
  for (const turn of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6]) {
    const yaw = across + turn, c = cos(yaw), s = sin(yaw), ends = []; let cost = abs(turn) * 1.2;
    for (const way of [-1, 1]) {
      const at = (d, o = 0) => { const x = q.x + way * d * c + o * s, z = q.z - way * d * s + o * c; return { y: w.height(x, z), wet: w.water(x, z) }; }; let end = null;
      for (let d = 5; d <= 16; d += 0.25) {
        const p = at(d), up = p.y + 0.04 - base; let bad = abs(up) * 0.7 + d * 0.16; for (const o of [-1.5, 0, 1.5]) { const e = at(d + 0.6, o); if (e.y < e.wet + 0.12) bad += 40; bad += abs(e.y - p.y) * 0.5; }
        for (let u = 0.3; u < 1; u += 0.1) { const g = at(d * u).y - (base + hump(u) + up * ease(0.25, 1, u)); if (g > 0) bad += g * 5; } // the bank must not stand over the deck
        if (!end || bad < end.bad) end = { bad, d, up };
      }
      ends.push(end); cost += end.bad;
    }
    ways.push({ cost, yaw, ends });
  }
  ways.sort((a, b) => a.cost - b.cost);
  // Dry all the way, with no cottage or cave in it. Trees make room. Where there is no such way over, there is no bridge.
  w.col.remove(q.body); let best = null, over = null, gone = null;
  for (const { yaw, ends } of ways) {
    const c = cos(yaw), s = sin(yaw), local = (o) => { const dx = o.x - q.x, dz = o.z - q.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }; over = (o, r, on = 1.6) => { const p = local(o); return p.x > -ends[0].d - on - r && p.x < ends[1].d + on + r && abs(p.z) < WIDE + 0.3 + r; };
    gone = new Set(w.flora.filter((f) => over(f, f.k.kind === "bush" ? f.s * 1.15 : f.k.tree ? 0.8 * f.s : f.k.shape ? f.k.shape.r * f.s * 0.75 : 0.5))); for (const f of gone) if (f.body) w.col.remove(f.body);
    let ok = true; for (const [i, way] of [-1, 1].entries()) for (let d = 0; ok && d <= ends[i].d + 1.2; d += 0.4) { const u = d / ends[i].d, x = q.x + way * d * c, z = q.z - way * d * s, y = u > 1 ? w.height(x, z) : base + hump(u) + ends[i].up * ease(0.25, 1, u); if (y < w.water(x, z) + 0.2 * (u < 1) || [0.75, 1.5].some((e) => w.col.touches(x, y + e, z, 0.5))) ok = false; }
    if (ok) { best = { yaw, ends, c, s, local }; break; } for (const f of gone) if (f.body) w.col.put(f.body);
  }
  if (!best) { w.things = w.things.filter((o) => o !== q); return; }
  const { ends, c, s, local } = best; q.yaw = best.yaw; q.ends = ends;
  bend(w, q, (x, y, z, o) => { const e = ends[x < 0 ? 0 : 1], u = abs(x) / HALFWAY; (o[0] = (x / HALFWAY) * e.d), (o[1] = y + e.up * ease(0.25, 1, u)), (o[2] = z); });
  if (gone.size) (w.flora = w.flora.filter((f) => !gone.has(f))), (w.bushes = w.bushes.filter((b) => !over(b, b.r)));
  // The path runs up to it on both sides
  for (const [i, way] of [-1, 1].entries()) {
    const e = { x: q.x + way * ends[i].d * c, z: q.z - way * ends[i].d * s }; let near = null, d = 18; const I = floor((e.x + HALF) / S), J = floor((e.z + HALF) / S);
    for (let b = J - 9; b <= J + 9; b++) for (let a = I - 9; a <= I + 9; a++) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const k = b * N + a, x = a * S - HALF, z = b * S - HALF, l = hypot(x - e.x, z - e.z); if (w.path[k] > 0.6 && l < d && local({ x, z }).x * way > ends[i].d - 0.5 && w.h[k] > max(0, w.wet[k]) + 0.2) (d = l), (near = { x, z }); }
    if (near) tread(w, e, near);
  }
  for (let j = floor((q.z - 18 + HALF) / S); j <= (q.z + 18 + HALF) / S; j++) for (let i = floor((q.x - 18 + HALF) / S); i <= (q.x + 18 + HALF) / S; i++) if (i >= 0 && j >= 0 && i < N && j < N && over({ x: i * S - HALF, z: j * S - HALF }, 0.4, 0.4)) w.grass[j * N + i] = 0;
  for (const p of q.k.spots) { const e = ends[p.x < 0 ? 0 : 1], x = (p.x / HALFWAY) * e.d, at = settle(w.col, { x: q.x + x * c + p.z * s, y: q.y + p.y, z: q.z - x * s + p.z * c }); if (at && at.y > w.water(at.x, at.z) + 0.05) w.spots.push({ ...at, kind: p.kind, yaw: q.yaw, at: null, owner: "bridge", id: w.spots.length, region: w.regionAt(at.x, at.z).name, added: true }); }
}
function tread(w, a, b) {
  const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1;
  for (let j = floor((min(a.z, b.z) - 5 + HALF) / S); j <= (max(a.z, b.z) + 5 + HALF) / S; j++) for (let i = floor((min(a.x, b.x) - 5 + HALF) / S); i <= (max(a.x, b.x) + 5 + HALF) / S; i++) {
    if (i < 0 || j < 0 || i >= N || j >= N) continue; const x = i * S - HALF, z = j * S - HALF, u = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l2, 0, 1), m = ease(4, 1.2, hypot(x - a.x - (b.x - a.x) * u, z - a.z - (b.z - a.z) * u)), k = j * N + i; if (m > w.path[k]) (w.path[k] = m), (w.grass[k] *= 1 - m);
  }
}
function drop(w, gone) { for (const f of gone) if (f.body) w.col.remove(f.body); w.flora = w.flora.filter((f) => !gone.has(f)); }

// ---- What grows and what lies about: how far the most hanging part of its foot is off the ground
const feet = new WeakMap();
const foot = (k) => { let f = feet.get(k); if (f) return f; const { pos } = k.shape, low = k.shape.lo[1] + 1; f = Array(12).fill(null); for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] > low) continue; const a = min(11, floor((atan2(pos[i + 2], pos[i]) / (2 * PI) + 0.5) * 12)); if (!f[a] || pos[i + 1] < f[a][1]) f[a] = [pos[i], pos[i + 1], pos[i + 2]]; } feet.set(k, (f = f.filter(Boolean))); return f; };
export function hanging(w, q) { const c = cos(q.yaw), s = sin(q.yaw); let most = -9; for (const [x, y, z] of foot(q.k)) most = max(most, q.y + y * q.s - w.height(q.x + (x * c + z * s) * q.s, q.z + (z * c - x * s) * q.s)); return most; }
// The hiding places that belong to this very one
const within = (w, q) => { const c = cos(q.yaw), s = sin(q.yaw); return w.spots.filter((p) => p.owner === q.k.kind && q.k.spots.some((o) => hypot(p.x - q.x - (o.x * c + o.z * s) * q.s, p.z - q.z - (o.z * c - o.x * s) * q.s) < 0.9)); };
// What lies along the ground tips with it, and so does the hiding place inside
function lean(w, q) {
  const k0 = q.k, { lo, hi } = k0.shape, c = cos(q.yaw), s = sin(q.yaw), up = (x, z) => (w.height(q.x + (x * c + z * s) * q.s, q.z + (z * c - x * s) * q.s) - q.y) / q.s, X = [lo[0] * 0.85, hi[0] * 0.85], Z = [lo[2] * 0.85, hi[2] * 0.85], cx = (X[0] + X[1]) / 2, cz = (Z[0] + Z[1]) / 2;
  const kx = clamp((up(X[1], cz) - up(X[0], cz)) / (X[1] - X[0]), -0.8, 0.8), kz = clamp((up(cx, Z[1]) - up(cx, Z[0])) / (Z[1] - Z[0]), -0.8, 0.8), inside = within(w, q);
  const lie = (part) => { // on the steepest ground a little less, so that somebody still fits in it
    const line = (x, z) => part * (kx * (x - cx) + kz * (z - cz)), h = min(...[[X[0], cz], [cx, cz], [X[1], cz], [cx, Z[0]], [cx, Z[1]]].map(([x, z]) => up(x, z) - line(x, z)));
    q.k = k0; bend(w, q, (x, y, z, o) => { (o[0] = x), (o[1] = y + h + line(x, z)), (o[2] = z); });
    const now = inside.map((p) => { const dx = (p.x - q.x) / q.s, dz = (p.z - q.z) / q.s; return settle(w.col, { ...p, y: p.y + (h + line(dx * c - dz * s, dx * s + dz * c)) * q.s }); });
    if (!now.every((p) => p && fitsLow(w.col, p.x, p.y + 0.01, p.z))) return false;
    inside.forEach((p, i) => { (p.x = now[i].x), (p.y = now[i].y), (p.z = now[i].z); }); return true;
  };
  if ([1, 0.75].some(lie)) return;
  lie(1); inside.forEach((p) => (p.lost = true)); // too steep to lie in
}
function seatFlora(w) {
  const gone = new Set(), n = w.spots.length;
  for (const q of w.flora) {
    if (!q.k.shape || q.k.soft) continue; const gap = hanging(w, q); if (gap < (q.scar ? 0.8 : 0.08)) continue;
    if (q.k.kind === "log" || q.k.kind === "hay") { if (gap > 0.2) lean(w, q); continue; } // lower, and the ground would come up through its floor
    // Rock that would have to sink out of sight to touch the slope does not belong there
    const down = q.scar ? gap - 0.2 : gap + 0.04; if (q.scar && down > (q.k.shape.hi[1] - q.k.shape.lo[1]) * q.s * 0.35) { gone.add(q); continue; }
    q.y -= down; w.col.lower(q.body, down);
  }
  if (gone.size) drop(w, gone);
  for (const p of w.spots) if (p.lost) for (const o of w.charms) if (hypot(o.x - p.x, o.z - p.z) < 0.5 && abs(o.y - p.y) < 2) { const g = w.col.ray(o.x, p.y + 7, o.z, 0, -1, 0, 14); if (g) o.y = g.y + 0.55; } // a charm in there lies on top now
  w.spots = w.spots.filter((p) => !p.lost); if (w.spots.length < n) w.spots.forEach((p, i) => (p.id = i));
}

export function seat(w) {
  if (!w.sky && !w.deep) { for (const q of w.things.filter((q) => q.k.kind === "bridge")) seatBridge(w, q); seatFlora(w); }
  for (const q of w.things.filter((q) => q.k.kind === "hearth")) seatFire(w, q);
}
