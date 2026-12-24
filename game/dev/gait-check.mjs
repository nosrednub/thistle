// Measures what the eye forgives least, without a page: node game/dev/gait-check.mjs [Name|all] [state ...]
//   slide  the furthest a planted foot or hand moves in one step, mm (the world's, not the body's)
//   reach  the furthest a hand or foot falls short of where it was told to be, cm
//   jolt   the sharpest change of speed of any joint between steps, cm. A cut or a pop is 10 and up.
//   sunk   how deep any part goes into the ground, the wall or the roof, cm
//   top    height of the head at its highest, m
// With `seams` for a state: the seven sharpest changes from one way of moving to another.
import { Euler, Vector3 } from "three";
import { fileURLToPath } from "node:url";
import { Mover } from "../client/gait/move.js";
import { INDEX, FOOT, SOLE, PALM } from "../client/gait/rig.js";
import { STATES, STEP, play, ground } from "./states.js";
import { CAST } from "../shared/cast.js";
const B = new Vector3(), E = new Euler();
export const NAMES = CAST.map((c) => c.name);
// Joints and how thick the body is there
const PARTS = [["hips", 0.075], ["chest", 0.08], ["head", 0.07], ["foreL", 0.03], ["foreR", 0.03], ["handL", 0.02], ["handR", 0.02], ["shinL", 0.04], ["shinR", 0.04], ["footL", 0.03], ["footR", 0.03]].map(([n, r]) => [INDEX[n], r, n]);
export function points(m, out = []) { // joints in the world, metres
  const z = m.size, o = m.O, t = m.lie; PARTS.forEach(([i], k) => { const b = B.copy(m.rig.bones[i].position).applyEuler(E.set(t.x, 0, t.z)); b.y += t.y; const q = (out[k] ||= {}); q.x = (o.x + b.x * m.cos + b.z * m.sin) * z; q.y = (o.y + b.y) * z; q.z = (o.z - b.x * m.sin + b.z * m.cos) * z; }); return out;
}
// Where the ball of each foot and the fingers of each hand really are
const grips = (m) => m.limbs.map((l, n) => { const p = m.p, i = l.i, sg = i ? -1 : 1, h = n > 1, b = m.rig.bones[INDEX[(h ? "hand" : "foot") + "LR"[i]]].position, r = p[(h ? "h" : "f") + i + "r"] + (h ? 0 : SOLE), len = h ? PALM : FOOT, out = h ? 0 : p.toe, x = b.x + sg * (h ? 0.1 : out) * len, zz = b.z + Math.cos(r) * len * Math.sqrt(1 - out * out); return { x: (m.O.x + x * m.cos + zz * m.sin) * m.size, z: (m.O.z - x * m.sin + zz * m.cos) * m.size, y: (m.O.y + b.y) * m.size }; });
export function measure(name, kind) {
  const m = new Mover(NAMES[kind], kind), a = play(name, kind), st = a.state, end = st.span || 1.5, res = { slide: 0, reach: 0, jolt: 0, sunk: 0, top: 0, what: "", far: "", hit: "" }; m.t = 3; let was = null, P = [points0(), points0(), points0()], n = 0;
  while (a.t < end) {
    m.update(a.next(), STEP, st.mode === "air" ? null : a.col); const now = points(m, P[n % 3]); n++; if (a.t < -0.3) { was = null; continue; }
    const g = grips(m); if (was && (st.mode === "ground" || !st.mode) && m.mode === "ground" && m.fade < 0.02 && !st.e && m.rest.sleep + m.rest.sit + m.rest.stretch + m.rest.groom + m.rest.pant < 0.01) m.limbs.forEach((l, i) => { if (l.on && l.down && was[i].down && (i < 2 || m.p["h" + l.i + "f"] > 0.99)) res.slide = Math.max(res.slide, Math.hypot(g[i].x - was[i].x, g[i].z - was[i].z) * 1000); });
    was = g.map((q, i) => ({ ...q, down: m.limbs[i].on && m.limbs[i].down }));
    if (!["air"].includes(m.mode)) for (let i = 0; i < 4; i++) { const q = m.rig.over[i] * m.size * 100; if (q > res.reach) (res.reach = q), (res.far = ["footL", "footR", "handL", "handR"][i] + (m.limbs[i].down ? "" : "^") + "@" + a.t.toFixed(2)); }
    if (n > 3) { const p1 = P[(n + 1) % 3], p2 = P[n % 3]; PARTS.forEach(([, , w], i) => { const j = Math.hypot(now[i].x - 2 * p1[i].x + p2[i].x, now[i].y - 2 * p1[i].y + p2[i].y, now[i].z - 2 * p1[i].z + p2[i].z) * 100 / m.size; if (j > res.jolt) (res.jolt = j), (res.what = w + "@" + a.t.toFixed(2)); }); }
    if (!["swim", "zip", "row", "glide"].includes(m.mode)) for (const [px, py, pz, nx, ny, nz, from] of a.col.planes) if (!from) PARTS.forEach(([, r, w], i) => { const q = now[i], d = ((q.x - px) * nx + (q.y - py) * ny + (q.z - pz) * nz - r * m.size) * -100; if (d > res.sunk) (res.sunk = d), (res.hit = w + "@" + a.t.toFixed(2) + (ny < 0 ? " roof" : "")); });
    res.top = Math.max(res.top, m.top);
  }
  return res;
}
const points0 = () => [];
// Every way of moving into every other, standing in the same place: how far any joint jumps in one step, cm of a body as big as the rabbit
export const MODES = ["ground", "low", "air", "climb", "zip", "swim", "slide", "glide", "row", "mantle"];
export function seams(kind, from = MODES, to = MODES) {
  const out = []; for (const a of from) for (const b of to) if (a !== b) {
    const m = new Mover(NAMES[kind], kind), s = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: -1, stamina: 1 }, col = ground({}).col, P = [[], []]; let worst = 0, part = "";
    const set = (q) => { s.mode = q === "low" ? "ground" : q; s.h = q === "low" ? 0.72 : 1.25; };
    set(a); for (let i = 0; i < 100; i++) { if (i === 60) set(b); m.update(s, STEP, col); const now = points(m, P[i % 2]), was = P[(i + 1) % 2]; if (i >= 60) PARTS.forEach(([, , w], k) => { const d = Math.hypot(now[k].x - was[k].x, now[k].y - was[k].y, now[k].z - was[k].z) * 100 / m.size; if (d > worst) (worst = d), (part = w); }); }
    out.push({ a, b, worst, part });
  }
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [who = "all", ...only] = process.argv.slice(2), f = (v, w = 6, d = 1) => v.toFixed(d).padStart(w);
  if (only[0] === "seams") { for (let k = 0; k < NAMES.length; k++) if (who === "all" || NAMES[k] === who) console.log(NAMES[k].padEnd(8), seams(k).sort((a, b) => b.worst - a.worst).slice(0, 7).map((q) => `${q.a}>${q.b} ${q.worst.toFixed(0)} ${q.part}`).join("   ")); process.exit(); }
  for (const s of only.length ? only : Object.keys(STATES)) for (let k = 0; k < NAMES.length; k++) if (who === "all" || NAMES[k] === who) { const r = measure(s, k); console.log(s.padEnd(10), NAMES[k].padEnd(8), "slide", f(r.slide), " reach", f(r.reach, 5), r.far.padEnd(13), " jolt", f(r.jolt, 5), r.what.padEnd(12), " sunk", f(r.sunk, 5), r.hit.padEnd(16), " top", f(r.top, 5, 2)); }
}
