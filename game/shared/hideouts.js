// Ways to hide that you work yourself. Like extras.js this comes last and draws on its own random
// numbers, so every island keeps what it had. The rules for wardrobes are in things.js.
import { Joiner, Sculpt, MAT, merge, egg, box, crag, frame } from "./sculpt.js";
import { Shape, TAG } from "./collide.js";
import { C, tint, mossy, out, MAKE } from "./kinds.js";
import { stream, mix } from "./num.js";
import { SLAT, ROUND, THICK, rolled } from "./things.js";
import { frame as frameOf } from "./cast.js";
import { buried } from "./free.js";
import { open as clearing, cell } from "./extras.js";
import { mound, drown } from "./drowned.js";
// Rounded, because browsers differ in the last digit and everybody has to grow the same world
const { PI, abs, min, fround } = Math, [sin, cos, atan2, hypot] = ["sin", "cos", "atan2", "hypot"].map((k) => (...a) => fround(Math[k](...a))), flat = (a, b) => hypot(a.x - b.x, a.z - b.z), IN = 128; // IN: indoors, so nothing goes mossy
export const PLINTH = 0.5, POSES = 5;
const joined = (j, extra = {}) => ({ mesh: merge(j), far: null, spots: [], lights: [], ...extra });
const MAKERS = {
  mound,
  // The box of a wardrobe, open at the front. A slatted door hangs on it.
  cupboard(r) {
    const j = new Joiner(), w = MAT.wood + IN, c = tint(C.dark, 1.25);
    j.slab(0, 0.05, 0, 0.56, 0.05, 0.56, w, c).slab(0, 1.0, -0.54, 0.52, 0.95, 0.04, w, tint(C.dark, 1.05));
    for (const k of [-1, 1]) j.slab(k * 0.52, 1.0, 0, 0.045, 0.95, 0.56, w, tint(c, r.range(0.9, 1.1))).slab(k * 0.5, 0.06, 0.5, 0.07, 0.07, 0.08, w, C.dark);
    return joined(j.slab(0, 1.98, 0, 0.6, 0.05, 0.62, w, c).slab(0, 2.07, -0.06, 0.52, 0.04, 0.5, w, C.dark).slab(0, 2.14, 0.5, 0.3, 0.07, 0.04, w, c));
  },
  // Things with room underneath. Where a cloth hangs down it is drawn apart, so that it can stir.
  bed() {
    const j = new Joiner(), w = MAT.wood + IN, m = MAT.cloth + IN; j.slab(0, 0.86, 0, 1.06, 0.045, 0.68, w, C.wood).slab(0, 0.97, 0, 1.0, 0.075, 0.63, m, [0.62, 0.55, 0.42], { soft: 0.24 }).slab(-0.72, 1.08, 0, 0.2, 0.06, 0.42, m, [0.75, 0.7, 0.6], { soft: 0.24 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) j.slab(x * 1.02, x < 0 ? 0.57 : 0.45, z * 0.63, 0.05, x < 0 ? 0.67 : 0.55, 0.05, w, C.dark);
    return joined(j.slab(-1.02, 1.12, 0, 0.035, 0.16, 0.6, w, C.dark), { under: { hx: 1, hz: 0.62, top: 1.0, say: "bed", cloth: true } });
  },
  board() {
    const j = new Joiner(), w = MAT.wood; j.slab(0, 0.9, 0, 1.0, 0.045, 0.64, w, C.wood); for (const x of [-1, 1]) for (const z of [-1, 1]) j.slab(x * 0.92, 0.38, z * 0.56, 0.045, 0.48, 0.045, w, C.dark);
    j.tube([[0.45, 0.94, 0.1, 0.09], [0.45, 1.05, 0.1, 0.12], [0.45, 1.17, 0.1, 0.06], [0.45, 1.24, 0.1, 0.08]], w, [0.36, 0.17, 0.1], 9).tube([[-0.3, 0.945, -0.12, 0.17], [-0.3, 0.975, -0.12, 0.21]], w, [0.5, 0.43, 0.3], 11); for (let i = 0; i < 4; i++) j.tube([[-0.36 + (i % 2) * 0.13, 0.98, -0.17 + (i >> 1) * 0.12, 0.03], [-0.36 + (i % 2) * 0.13, 1.03, -0.17 + (i >> 1) * 0.12, 0.062], [-0.36 + (i % 2) * 0.13, 1.09, -0.17 + (i >> 1) * 0.12, 0.02]], MAT.leaf, i % 3 ? [0.42, 0.06, 0.03] : [0.4, 0.3, 0.05], 7);
    return joined(j, { under: { hx: 0.96, hz: 0.62, top: 0.935, say: "table", cloth: true } });
  },
  dresser() {
    const j = new Joiner(), w = MAT.wood + IN, c = tint(C.wood, 0.85); for (const x of [-1, 1]) for (const z of [-1, 1]) j.slab(x * 0.86, 0.36, z * 0.32, 0.045, 0.46, 0.045, w, C.dark);
    j.slab(0, 1.1, 0, 0.9, 0.28, 0.36, w, c).slab(0, 1.41, 0.01, 0.97, 0.035, 0.42, w, C.dark); for (let i = 0; i < 3; i++) j.slab(-0.58 + i * 0.58, 1.1, 0.365, 0.265, 0.22, 0.015, w, tint(c, 0.8 + i * 0.12)).tube([[-0.58 + i * 0.58, 1.1, 0.37, 0.02], [-0.58 + i * 0.58, 1.1, 0.42, 0.03]], w, C.iron, 7);
    for (let i = 0; i < 4; i++) j.tube([[-0.6 + i * 0.36, 1.45, -0.05, 0.07], [-0.6 + i * 0.36, 1.45 + 0.12 + (i % 2) * 0.08, -0.05, 0.085], [-0.6 + i * 0.36, 1.62 + (i % 2) * 0.1, -0.05, 0.04]], w, [[0.35, 0.16, 0.09], [0.16, 0.22, 0.24], [0.42, 0.35, 0.2]][i % 3], 9);
    return joined(j, { under: { hx: 0.84, hz: 0.36, top: 0.82, say: "sideboard" } });
  },
  bench() {
    const j = new Joiner(), w = MAT.wood; for (let i = 0; i < 3; i++) j.slab(0, 0.87, -0.28 + i * 0.28, 1.35, 0.04, 0.13, w, tint(C.wood, 0.85 + i * 0.1)); for (const y of [1.18, 1.42]) j.slab(0, y, -0.47, 1.35, 0.09, 0.03, w, C.wood);
    for (const x of [-1, 1]) j.slab(x * 1.22, 0.37, 0.3, 0.06, 0.48, 0.06, w, C.dark).slab(x * 1.22, 0.7, -0.44, 0.06, 0.82, 0.05, w, C.dark).slab(x * 1.22, 0.8, -0.06, 0.05, 0.05, 0.42, w, C.dark);
    return joined(j, { under: { hx: 1.25, hz: 0.4, top: 0.92, say: "bench", cloth: true } });
  },
  // A stone worn round, standing on its edge. Everybody bumps into a plain drum of the
  // same size, too smooth to climb: walking into it is pushing.
  roller(r) {
    const s = new Sculpt("rol" + r.int(1e6)), F = frame(r, 0.5), c = tint(C.pale, 0.92), R = ROUND, H = THICK; s.add((x, y, z) => { const a = hypot(x, y - R) - R + 0.03, b = abs(z) - H * (1 - 0.16 * min(1, (hypot(x, y - R) / R) ** 3)); return Math.max(a, b) + Math.max(0, 0.12 - abs(a - b)) ** 2 * 1.4; }, MAT.rock, c);
    s.cut(egg(0, R, H + 0.12, 0.3, 0.3, 0.22), 0.1).cut(egg(0, R, -H - 0.12, 0.3, 0.3, 0.22), 0.1).fracture(F, 0.62, 0.022, 0.6, 0.03);
    const j = new Joiner(), p = []; for (let i = 0; i < 2; i++) for (let k = 0; k < 16; k++) p.push([cos((k * PI) / 8) * R, sin((k * PI) / 8) * R + R, i ? H : -H]);
    const idx = [], face = (...q) => idx.push(...q); for (let k = 0; k < 16; k++) { const n = (k + 1) % 16; face(k, n, 16 + n, k, 16 + n, 16 + k); if (k > 0 && k < 15) face(0, k + 1, k, 16, 16 + k, 16 + k + 1); }
    return { ...out(s, [-1.05, -0.15, -0.75, 1.05, 1.95, 0.75], 0.095, { far: 0 }), slick: true, solid: { pos: Float32Array.from(p.flat()), idx: Uint32Array.from(idx) } };
  },
  // What a stone animal stands on, set well into the ground
  plinth(r, v) {
    const j = new Joiner(), c = tint(C.stone, r.range(0.85, 1.05)), w = MAT.stone; j.slab(0, -0.12, 0, 0.62, 0.3, 0.62, MAT.rock, tint(c, 0.85)).slab(0, 0.3, 0, 0.5, 0.13, 0.5, w, c).slab(0, PLINTH - 0.05, 0, 0.58, 0.06, 0.58, v ? MAT.turf : MAT.rock, v ? tint(C.turf, 0.8) : tint(c, 1.1)); return joined(j);
  },
  // A hollow rock with a low mouth and a level sill in front, where a round stone runs
  hollow(r) {
    const s = new Sculpt("hol" + r.int(1e6)), F = frame(r, 0.25), c = tint(C.rock, r.range(0.9, 1.1)), g = (x, y, z, a, b, d, k) => s.add(crag(r, x, y, z, a, b, d, 14, 0.76, F), MAT.rock, tint(c, k), 0.05);
    g(0, 0.7, -0.5, 2.9, 2.5, 2.5, 1); g(1.9, 0.4, -0.2, 2.0, 1.9, 2.1, 0.92); g(-1.9, 0.3, -0.6, 1.6, 2.1, 1.8, 1.07); g(0.4, 2.1, -0.9, 1.7, 1.1, 1.5, 1.04);
    s.fracture(F, 1.05, 0.09, 0.7, 0.035); s.cut(box(0.9, 1.4, 4.2, 4.6, 1.9, 2.45, 0.08), 0.06).cut(egg(0, 0.95, -0.55, 1.45, 1.15, 1.35), 0.15).cut(box(0, 0.76, 1.2, 0.62, 0.62, 1.5, 0.3), 0.1);
    s.add(box(1.0, -0.4, 1.25, 2.75, 0.5, 2.5, 0.12), MAT.rock, tint(c, 0.86), 0.03);
    return out(s, [-3.9, -1.2, -3.4, 4.4, 3.8, 4.1], 0.21, { dress: mossy(0.85), far: 2.6, under: { deep: 3.2, z: 1.75 + THICK + 0.1, x: 1.98 } });
  },
  // Slats you can see out through. What it stops is a plain board.
  slat(r) {
    const j = new Joiner(), w = MAT.wood + IN, c = tint(C.wood, 0.92), W = SLAT, H = 1.76, half = W / 2;
    for (const x of [0.055, W - 0.055]) j.slab(x, H / 2, 0, 0.055, H / 2, 0.03, w, c);
    for (const [y, h] of [[0.09, 0.09], [0.68, 0.05], [H - 0.06, 0.06]]) j.slab(half, y, 0, half - 0.1, h, 0.028, w, c);
    for (let i = 0; i < 4; i++) j.slab(0.11 + (i + 0.5) * 0.18, 0.4, 0, 0.088, 0.25, 0.014, w, tint(c, r.range(0.8, 1.05)));
    for (let i = 0; i < 10; i++) j.slab(half, 0.79 + i * 0.092, 0, half - 0.1, 0.024, 0.008, w, tint(c, r.range(0.85, 1.1)), { pitch: 0.62 });
    j.tube([[W - 0.06, 0.93, 0.03, 0.018], [W - 0.06, 0.93, 0.07, 0.028], [W - 0.06, 0.93, 0.095, 0.02]], w, C.iron, 7);
    const board = merge(new Joiner().slab(half, H / 2, 0, half, H / 2, 0.035, w, c));
    return joined(j, { solid: board });
  },
};
// What you bump into where a stone animal stands
let stub = null; const post = () => { if (stub) return stub; const m = merge(new Joiner().slab(0, 0.48, 0, 0.2, 0.48, 0.2, MAT.rock, C.stone)); return (stub = new Shape(m.pos, m.idx)); };
// Level open ground that is not the inside of a rock either
const open = (w, x, z, ...more) => { const at = clearing(w, x, z, ...more); return at && !buried(w.col, at) ? at : null; };
function make(w, seed, kind, v = 0) {
  const list = (w.kit[kind] ||= []); if (!list[v]) { const k = (list[v] = { kind, v, id: kind + v, ...MAKERS[kind](stream(seed, kind, v), v) }), m = k.solid || k.mesh; if (!k.soft) (k.shape = new Shape(m.pos, m.idx)), k.slick && (k.shape.tags = new Uint8Array(m.idx.length / 3).fill(TAG.SLICK)); } return list[v];
}
// From the frame of a thing to the world
const local = (q, p) => { const c = cos(q.yaw), s = sin(q.yaw), k = q.s || 1; return { x: q.x + (p.x * c + p.z * s) * k, y: q.y + (p.y || 0) * k, z: q.z + (p.z * c - p.x * s) * k }; };

// What somebody is underneath, if anything
export const under = (w, s) => { for (const q of w.covers) { const dx = s.x - q.x, dz = s.z - q.z; if (abs(dx) > 2 || abs(dz) > 2 || s.y < q.y - 0.3 || s.y > q.y + 0.45) continue; const c = cos(q.yaw), n = sin(q.yaw); if (abs(dx * c - dz * n) < q.hx + 0.12 && abs(dx * n + dz * c) < q.hz + 0.12) return q; } return null; };
// The nearest thing to look or crawl under: how far its edge is
export function beneath(w, s, reach = 1.1) { let best = reach, it = null; for (const q of w.covers) { const dx = s.x - q.x, dz = s.z - q.z; if (abs(dx) > 3 || abs(dz) > 3 || abs(s.y - q.y) > 0.5) continue; const c = cos(q.yaw), n = sin(q.yaw), d = hypot(Math.max(0, abs(dx * c - dz * n) - q.hx), Math.max(0, abs(dx * n + dz * c) - q.hz)); if (d < best) (best = d), (it = q); } return it; }

// The empty plinth somebody stands before, or on
export const vacant = (w, s) => { let best = 1.7, it = null; for (const q of w.statues) if (q.kind == null) { const d = flat(q, s); if (d < best && abs(q.y - s.y) < 1) (best = d), (it = q); } return it; };
export function furnish(w, seed, keep = []) {
  const r = stream(seed, "hideouts"), { col } = w; w.covers = [];
  const spot = (at, kind, yaw, owner = kind) => w.spots.push({ x: at.x, y: at.y, z: at.z, kind, yaw, at: null, owner, id: w.spots.length, region: w.regionAt(at.x, at.z).name, added: true });
  const item = (kind, at, yaw, s = 1, more = {}) => { make(w, seed, kind); const q = { kind, x: at.x, y: at.y, z: at.z, yaw, s, ...more, id: w.items.length, added: true }; w.items.push(q); return q; };
  const thing = (kind, v, at, yaw, s = 1) => { const k = make(w, seed, kind, v), q = { k, x: at.x, y: at.y, z: at.z, yaw, s, added: true }; w.things.push(q); if (k.shape) q.body = col.add(k.shape, q.x, q.y, q.z, yaw, s); return q; };
  // A place against a wall for something this big, in plain reach of somewhere people already get to.
  // from: an old hiding place in the same room. ahead: how much floor to keep clear in front.
  const against = (from, hx, hz, tall, ahead = 0.95, tries = 40) => {
    const y0 = from.y, a0 = r.next() * 2 * PI; const close = {}; for (const k of ["spots", "charms", "items"]) close[k] = w[k].filter((o) => o && abs(o.x - from.x) < 11 && abs(o.z - from.z) < 11);
    for (let t = 0; t < tries; t++) {
      const a = a0 + (t * 2 * PI) / tries, h = col.ray(from.x, y0 + 0.9, from.z, sin(a), 0, cos(a), 6); if (!h || h.d < hz * 2 + 0.9 || abs(h.ny) > 0.3) continue;
      const l = hypot(h.nx, h.nz), nx = h.nx / l, nz = h.nz / l, yaw = atan2(nx, nz);
      for (const back of [0.05, 0.16, 0.3]) {
        const at = { x: h.x + nx * (hz + back), z: h.z + nz * (hz + back) }, put = (u, v) => ({ x: at.x + nz * u + nx * v, z: at.z - nx * u + nz * v });
        const floor = (p) => { const g = col.ray(p.x, y0 + 0.8, p.z, 0, -1, 0, 1.6); return g && g.ny > 0.9 ? g.y : null; }, y = floor(at); if (y == null || abs(y - y0) > 0.3) continue;
        const R = hypot(hx, hz) + 0.35, by = (o, k = 0) => o && abs(o.y - y) < 2.4 && flat(o, at) < R + k;
        if (close.spots.some((o) => by(o)) || close.charms.some((o) => by(o, 0.4)) || close.items.some((o) => by(o, ["door", "slat"].includes(o.kind) ? 1.1 : 0.4)) || w.ropes.some((o) => by(o.a, 0.7) || by(o.b, 0.7)) || w.hearths.some((o) => by(o, 2.5))) continue;
        const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => put(u * (hx - 0.05), v * (hz - 0.05))), fy = put(0, hz + 0.55);
        if (corners.some((p) => { const g = floor(p); return g == null || abs(g - y) > 0.08; })) continue;
        if ([-1, 1].some((k) => { const p = put(k * (hx - 0.1), 0), g = col.ray(p.x, y + 0.6, p.z, -nx, 0, -nz, hz + 0.9); return !g; })) continue; // not half across a doorway
        // Its whole box is empty, and so is the floor before it, and the way there
        let ok = true; for (let u = -hx + 0.22; ok && u <= hx - 0.21; u += min(0.3, hx * 2 - 0.44 || 1)) for (let v = -hz + 0.22; ok && v <= hz - 0.2; v += 0.28) for (let e = 0.32; ok && e < tall; e += 0.4) { const p = put(u, v); if (col.touches(p.x, y + e, p.z, 0.2)) ok = false; }
        if (!ok || [-0.35, 0, 0.35].some((u) => [0.42, ahead - 0.36].some((v) => { const p = put(u, hz + v), g = floor(p); return g == null || abs(g - y) > 0.2 || [0.62, 1.0, 1.4].some((e) => col.touches(p.x, y + e, p.z, 0.33)); }))) continue;
        const f = floor(fy), n = Math.ceil(flat(from, fy) / 0.3); for (let i = 0; ok && i <= n; i++) { const x = from.x + ((fy.x - from.x) * i) / n, z = from.z + ((fy.z - from.z) * i) / n; if (col.touches(x, f + 0.42, z, 0.31)) ok = false; } if (!ok) continue;
        return { x: at.x, y, z: at.z, yaw };
      }
    }
    return null;
  };
  const inside = (list, n, of) => { let m = 0; for (const q of r.shuffle(list.slice()).slice(0, n * 2 + 2)) { if (m >= n) return; if (of(q)) m++; } }, old = w.spots.slice(), rooms = (...kinds) => old.filter((q) => kinds.includes(q.kind));
  // ---- Wardrobes: the one in every cottage, and a tall cupboard in other rooms
  for (const q of w.things.slice()) if (q.k.closet) {
    const at = local(q, q.k.closet), free = (d) => [0.45, 0.9].every((e) => { const p = local(q, { x: q.k.closet.x + SLAT / 2, y: q.k.closet.y + 0.02, z: q.k.closet.z + d }); return !col.touches(p.x, p.y + e, p.z, 0.33); });
    if (free(0.45) && free(0.8)) item("slat", at, q.yaw, q.s || 1, { open: 0 }); // some cottages are too cramped for a door there
  }
  const cupboard = (from) => { const at = against(from, 0.6, 0.62, 2.1, 1.05); if (!at) return false; const q = thing("cupboard", 0, at, at.yaw); item("slat", local(q, { x: -0.47, y: 0.1, z: 0.57 }), at.yaw, 1, { open: 0 }); spot({ x: at.x, y: at.y + 0.12, z: at.z }, "cupboard", at.yaw); return true; };
  inside(rooms("pantry", "treehouse", "burrow bed", "under the stair", "hollow of the great tree", "captain's cabin", "ship's hold", "room in the hanging rock", "side chamber", "crypt"), 14, cupboard);
  if (w.deep) inside(rooms("niche in the wall", "ledge niche", "ore cart", "under the cart", "among the stalagmites"), 5, cupboard);
  // ---- Things to crawl under: beds with a blanket, laid tables, sideboards, and benches out of doors
  const cover = (q, u) => { const at = local(q, u), k = q.s || 1; w.covers.push({ id: w.covers.length, x: at.x, y: at.y, z: at.z, yaw: q.yaw, hx: u.hx * k, hz: u.hz * k, top: u.top * k, say: u.say, cloth: !!u.cloth, hue: r.int(4) }); };
  for (const q of w.things) if (q.k.bed) { const p = local(q, q.k.bed), g = col.ray(p.x, p.y + 0.5, p.z, 0, -1, 0, 1); if (g && !col.touches(p.x, g.y + 0.42, p.z, 0.32)) cover(q, { ...q.k.bed, say: "bed", cloth: true }); } // not where a hillside fills the floor
  const lay = (kind, at) => { const q = thing(kind, 0, { ...at, y: at.y + 0.05 }, at.yaw); cover(q, { x: 0, y: -0.04, z: 0, ...q.k.under }); spot({ x: at.x, y: at.y + 0.03, z: at.z }, `under a ${q.k.under.say}`, at.yaw, q.k.under.say); return true; };
  const SIZE = { bed: [1.1, 0.7, 1.2], board: [1.02, 0.66, 1.2], dresser: [0.98, 0.42, 1.6] }, one = (kind) => (from) => { const at = against(from, ...SIZE[kind], 1.0); return at && lay(kind, at); };
  const cosy = ["pantry", "treehouse", "burrow bed", "under the stair", "hollow of the great tree", "captain's cabin", "ship's hold", "room in the hanging rock", "tent", "crypt"];
  inside(rooms("under the bed", ...cosy), 9, one("board")); inside(rooms("under the bed", ...cosy), 7, one("dresser")); inside(rooms(...cosy, "side chamber"), 6, one("bed"));
  if (w.deep) for (const kind of ["board", "bed", "dresser"]) inside(rooms("niche in the wall", "ledge niche", "ore cart", "among the stalagmites"), 2, one(kind));
  // Benches and tables stand where people meet: in villages, by huts and around the fires
  const places = [...w.land.sites.filter((q) => ["village", "hamlet", "lodge", "camp", "tower", "treehouse"].includes(q.kind)), ...w.hearths.map((q) => ({ ...q, r: 5, kind: "fire" }))];
  for (const [i, kind] of ["bench", "board", "bench"].entries()) for (const g of places) if (kind === "bench" ? i || ["village", "hamlet", "fire"].includes(g.kind) : g.kind !== "fire" || w.deep) for (let t = 0; t < 26; t++) {
    const a = r.next() * 2 * PI, d = r.range(g.r * 0.4 + 1, g.r + 3), x = g.x + sin(a) * d, z = g.z + cos(a) * d, at = Math.abs(w.height(x, z) - g.y) < 5 && open(w, x, z, 1.75, w.deep ? 2.6 : 5, 0.95); if (i === 2 && g.kind !== "village") break;
    if (!at || w.hearths.some((h) => flat(h, at) < 3.4 || h.spots.some((o) => flat(o, at) < 1.7)) || keep.some((o) => flat(o, at) < 3.5 && abs(o.y - at.y) < 8) || w.bushes.some((b) => flat(b, at) < b.r + 1.4) || w.lights.some((o) => flat(o, at) < 1) || w.things.some((o) => o.added && flat(o, at) < 4)) continue;
    // Its feet have to stand level
    const yaw = atan2(g.x - x, g.z - z), feet = [[-1.2, -0.45], [1.2, -0.45], [-1.2, 0.35], [1.2, 0.35]].map(([u, v]) => w.height(x + cos(yaw) * u + sin(yaw) * v, z - sin(yaw) * u + cos(yaw) * v)), low = min(...feet); if (Math.max(...feet, at.y) - low > 0.11) continue;
    lay(kind, { ...at, y: Math.max(...feet, at.y) - 0.03, yaw }); break;
  }
  // ---- Round stones that roll across the mouth of a hollow
  const roller = (track, yaw, way, deep, k, from) => { const q = item("roller", { x: 0, y: 0, z: 0 }, yaw, k, { track, way, deep, t: r.next() < 0.35 ? 1 : 0 }); Object.assign(q, rolled(q)); if (from) from.rock = q.id; return q; };
  // Rocks hollowed out for it, near old stones and the mouths of caves
  const stony = r.shuffle(w.land.sites.filter((q) => ["cave", "ruin", "stones", "arch", "pile", "spires", "burrow", "elder"].includes(q.kind)).concat(w.deep ? w.deep.halls.map((q) => ({ x: q.x, z: q.z, r: q.r * 0.3 })) : [])); let rocks = 0;
  for (const g of stony) for (let t = 0; rocks < 6 && t < (w.deep ? 500 : 40); t++) {
    const a = r.next() * 2 * PI, d = w.deep ? r.range(g.r, g.r * 3.2) : r.range(g.r * 0.7 + 3, g.r + 13), x = g.x + sin(a) * d, z = g.z + cos(a) * d, yaw = r.next() * 2 * PI, p0 = { x, z };
    if (keep.some((o) => flat(o, p0) < 6) || w.hearths.some((h) => flat(h, p0) < 7) || w.things.some((o) => o.added && flat(o, p0) < 6) || w.bushes.some((b) => flat(b, p0) < b.r + 4)) continue;
    const feet = []; for (let u = -3; u <= 3.7; u += 1.1) for (let v = -2.6; v <= 5.2; v += 1.1) { const p = local({ x, y: 0, z, yaw }, { x: u, z: v }); feet.push([p.x, w.path[cell(p.x, p.z)] > 0.6 ? -99 : w.height(p.x, p.z), p.z]); } const hs = feet.map((f) => f[1]);
    if (Math.max(...hs) - min(...hs) > (w.deep ? 0.62 : 0.42) || !open(w, x, z, 4.1, w.deep ? 4.6 : 6, 0.9) || feet.some(([x, y, z]) => [0.75, 1.9, 3].some((e) => col.touches(x, y + e, z, 0.58)))) continue;
    const q = thing("hollow", 0, { x, y: Math.max(...hs) - 0.02, z }, yaw), u = q.k.under, end = local(q, { x: 0, y: 0.1, z: u.z }), start = local(q, { x: u.x, y: 0.1, z: u.z }), p = local(q, { x: 0, y: 0.13, z: -0.5 });
    spot(p, "hollow rock", yaw); roller([[start.x, start.y, start.z], [end.x, end.y, end.z]], yaw, -1, u.deep, 1, w.spots.at(-1)); rocks++; break;
  }
  // ---- Gardens of stone animals on plinths, a few of them empty
  w.statues = []; let gardens = 0;
  const olden = r.shuffle(w.land.sites.filter((q) => ["ruin", "stones", "elder", "village", "hamlet", "arch", "tower", "lodge", "cave", "spires"].includes(q.kind)).concat(w.deep ? w.deep.halls.map((q) => ({ x: q.x, z: q.z, r: q.r * 0.3 })) : [])).sort((a, b) => (b.kind === "ruin") - (a.kind === "ruin"));
  for (const [n, ring, R] of w.deep ? [[7, 3, 4.2]] : [[9, 3.9, 5.2], [7, 3, 4.2]]) for (const g of olden) for (let t = 0; gardens < 2 && t < (w.deep ? 90 : 26); t++) {
    const a = r.next() * 2 * PI, d = w.deep ? r.range(0, g.r * 3) : r.range(g.r * 0.6 + 2, g.r + 16), p = { x: g.x + sin(a) * d, z: g.z + cos(a) * d }, turn = r.next() * 6;
    if (w.statues.some((o) => flat(o, p) < 90) || keep.some((o) => flat(o, p) < R + 2) || w.hearths.some((h) => flat(h, p) < R + 5) || w.things.some((o) => o.added && flat(o, p) < R + 1.8) || w.bushes.some((b) => flat(b, p) < b.r + R)) continue;
    const feet = Array.from({ length: n }, (_, i) => { const b = turn + (i * 2 * PI) / n, x = p.x + sin(b) * ring, z = p.z + cos(b) * ring, hs = [[0, 0], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]].map(([u, v]) => w.height(x + u, z + v)); return { x, z, b, top: Math.max(...hs), low: min(...hs) }; });
    if (feet.some((f) => f.top - f.low > 0.36 || w.path[cell(f.x, f.z)] > 0.6) || !open(w, p.x, p.z, R, w.deep ? 3.6 : 6, 0.9) || feet.some((f) => [1, 0.72, 0.5].some((k) => { const x = mix(p.x, f.x, k), z = mix(p.z, f.z, k), y = k < 1 ? w.height(x, z) : f.top; return [0.6, 1.4].some((e) => col.touches(x, y + e, z, k < 1 ? 0.45 : 0.55)) || buried(col, { x, y, z }); }))) continue; // dearest last
    const kinds = r.shuffle([0, 1, 2, 3, 4, 5, 6, 7]), bare = new Set(r.shuffle(feet.map((_, i) => i)).slice(0, n > 7 ? 3 : 2));
    feet.forEach((f, i) => {
      const yaw = f.b + PI + r.range(-0.3, 0.3), q = { x: f.x, y: f.top, z: f.z }; thing("plinth", r.int(2), q, yaw); const s = { id: w.statues.length, x: q.x, y: q.y + PLINTH + 0.01, z: q.z, yaw, pose: r.int(POSES), kind: bare.has(i) ? null : kinds[i % 8] }; w.statues.push(s);
      if (s.kind == null) spot({ x: s.x, y: s.y, z: s.z }, "empty plinth", yaw), (w.spots.at(-1).statue = s.id); else { const { tall } = frameOf(s.kind); col.add(post(), s.x, s.y, s.z, yaw, tall); }
    }); gardens++; break;
  }
  // And one in the back of every cave, where an old door was cut in the rock. The cave is the same but for that corner
  const carved = [];
  for (const q of w.things) if (q.k.kind === "cave" && q.body) {
    const plain = q.k; if (!carved[plain.v]) { const k = (carved[plain.v] = { ...plain, ...MAKE.cave(stream(seed, "cave", plain.v), plain.v, plain), id: plain.id + "room" }); k.shape = new Shape(k.mesh.pos, k.mesh.idx); }
    q.k = carved[plain.v]; q.body.shape = q.k.shape;
    const u = q.k.stone, at = (x) => { const p = local(q, { x, y: u.y, z: u.z }); return [p.x, p.y, p.z]; };
    spot(local(q, { x: u.shut, y: u.y + 0.03, z: u.z - 2.3 }), "stone room", q.yaw); roller([at(u.open), at(u.shut)], q.yaw, u.shut > u.open ? 1 : -1, 3.6 * q.s, q.s, w.spots.at(-1));
  }
  // Caves under water, with air in them
  drown(w, seed, (...a) => { const q = thing(...a), c = cos(q.yaw), s = sin(q.yaw); for (const l of q.k.lights) w.lights.push({ x: q.x + l.x * c + l.z * s, y: q.y + l.y, z: q.z + l.z * c - l.x * s, c: l.c, r: l.r }); return q; }, keep);
}
