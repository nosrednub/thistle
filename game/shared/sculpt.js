// Sculpting. A thing is described by blended volumes added and carved away, then given one
// continuous skin. That is what makes walls bulge, roots spread and doorways wear smooth.
import { clamp, Noise } from "./num.js";
export const MAT = { rock: 0, stone: 1, wood: 2, bark: 3, thatch: 4, plaster: 5, turf: 6, cap: 7, glow: 8, cloth: 9, leaf: 10, crystal: 11, sand: 12, snow: 13, shingle: 14, planks: 16 };
// Wood remembers which way its grain runs: add 32 for along x, 64 for along z.
const grain = (mat, x, y, z) => (mat !== MAT.wood && mat !== MAT.bark ? mat : abs(x) > abs(y) && abs(x) > abs(z) ? mat + 32 : abs(z) > abs(y) ? mat + 64 : mat);
const { sqrt, abs, max, min } = Math;
const len = (x, y, z) => sqrt(x * x + y * y + z * z);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = len(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// ---- Volumes. Each returns the distance to its surface. -------------------------------
export const ball = (x, y, z, r) => (a, b, c) => len(a - x, b - y, c - z) - r;
export const egg = (x, y, z, rx, ry, rz) => { const m = min(rx, ry, rz); return (a, b, c) => { const p = (a - x) / rx, q = (b - y) / ry, s = (c - z) / rz, k = len(p, q, s), g = len(p / rx, q / ry, s / rz); return g < 1e-6 ? -m : (k * (k - 1)) / g; }; };
export const limb = (a, b, ra, rb = ra) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz || 1; return (x, y, z) => { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2, 0, 1); return len(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - ra - (rb - ra) * t; }; };
export const box = (x, y, z, hx, hy, hz, round = 0.1, yaw = 0) => { const s = Math.sin(yaw), c = Math.cos(yaw); return (a, b, q) => { const u = a - x, v = q - z, px = abs(u * c - v * s) - hx + round, py = abs(b - y) - hy + round, pz = abs(u * s + v * c) - hz + round; return len(max(px, 0), max(py, 0), max(pz, 0)) + min(max(px, py, pz), 0) - round; }; };
// A round column whose radius changes with height
export const drum = (x, z, y0, y1, r0, r1 = r0, round = 0.1) => (a, b, c) => { const t = clamp((b - y0) / (y1 - y0), 0, 1), h = sqrt((a - x) ** 2 + (c - z) ** 2) - (r0 + (r1 - r0) * t) + round, v = abs(b - (y0 + y1) / 2) - (y1 - y0) / 2 + round; return (len(max(h, 0), max(v, 0), 0) + min(max(h, v), 0) - round) * 0.92; };
// A boulder split along flat faces. Rock breaks along a few shared directions, so most of
// the faces lie square to one tilted frame and the rest are chips off the corners.
export const crag = (r, x, y, z, rx, ry, rz, n = 14, deep = 0.72, F = frame(r)) => {
  const m = min(rx, ry, rz) * 0.86, P = [];
  for (let i = 0; i < 6; i++) { const f = F[i >> 1], k = i % 2 ? 1 : -1; P.push([...unit([f[0] * k + r.range(-0.12, 0.12), f[1] * k + r.range(-0.12, 0.12), f[2] * k + r.range(-0.12, 0.12)]), r.range(deep - 0.06, 0.9)]); }
  for (let i = 0; i < n - 4; i++) { const v = 1 - (2 * (i + 0.5)) / (n - 4), a = i * 2.39996 + r.range(-0.5, 0.5), u = clamp(v + r.range(-0.25, 0.25), -1, 1), s = sqrt(1 - u * u); P.push([Math.cos(a) * s, u, Math.sin(a) * s, r.range(deep + 0.08, 0.99)]); }
  const L = Float64Array.from(P.flat()), last = L.length;
  return (a, b, c) => { const p = (a - x) / rx, q = (b - y) / ry, s = (c - z) / rz; let d = sqrt(p * p + q * q + s * s) - 1; if (d > 0.6) return d * m; for (let i = 0; i < last; i += 4) { const e = p * L[i] + q * L[i + 1] + s * L[i + 2] - L[i + 3], t = 0.035 - abs(d - e); if (e > d) d = e; if (t > 0) { const h = t / 0.035; d += h * h * 0.00875; } } return d * m; };
};
// Three directions at right angles: the lie of the beds, and the two ways the rock cracks across them
export const frame = (r, tilt = 0.3) => { const a = r.next() * 6.283, t = r.range(0.3, 1) * tilt, b = r.next() * 6.283, up = unit([Math.cos(b) * t, 1, Math.sin(b) * t]), u = unit(cross([Math.sin(a), 0, Math.cos(a)], up)); return [u, up, cross(u, up)]; };
// Broken into blocks: each stands a little proud of or behind its neighbours, tips its own
// way, and meets them in an open crack. Give it to a sculpture's "rough".
export const joints = (key, F, size, amp, crack = 0.5, flat = 0.62) => {
  const n = new Noise(key), [U, V, W] = F, p = n.p, v = n.v, H = size * flat;
  return (x, y, z) => {
    const wx = x + size * 0.28 * n.at3(x / size / 1.7, y / size / 1.7, z / size / 1.7), wz = z + size * 0.28 * n.at3(x / size / 1.7 + 31, y / size / 1.7, z / size / 1.7);
    const a = (wx * U[0] + y * U[1] + wz * U[2]) / size, b = (wx * V[0] + y * V[1] + wz * V[2]) / H, c = (wx * W[0] + y * W[1] + wz * W[2]) / size, I = Math.floor(a), J = Math.floor(b), K = Math.floor(c);
    let f1 = 9, f2 = 9, q = 0, q2 = 0, da = 0, db = 0, dc = 0;
    const p0 = p[(I - 1) & 255], p1 = p[I & 255], p2 = p[(I + 1) & 255];
    for (let j = J - 1; j <= J + 1; j++) for (let k = K - 1; k <= K + 1; k++) for (let i = I - 1; i <= I + 1; i++) {
      const h = p[p[(i < I ? p0 : i > I ? p2 : p1) + (j & 255)] + (k & 255)], X = a - i - 0.5 - v[h] * 0.34, Y = b - j - 0.5 - v[h + 57] * 0.2, Z = c - k - 0.5 - v[h + 131] * 0.34, m = max(abs(X), abs(Y), abs(Z)); if (m > f2 * 1.0001) continue; // e is never less than m
      // Distance measured by the longest side makes blocks rather than bubbles
      const e = m * 0.72 + sqrt(X * X + Y * Y + Z * Z) * 0.28; if (e < f1) { f2 = f1; q2 = q; f1 = e; q = h; da = X; db = Y; dc = Z; } else if (e < f2) (f2 = e), (q2 = h);
    }
    // Most joints are tight; about one in three has opened
    const o = v[(q ^ q2) + 91], g = max(0, 1 - (f2 - f1) / 0.13) * (o > 0.3 ? 1 : 0.12);
    return amp * (v[(q + 200) & 255] * 0.7 + (da * v[q + 23] + db * v[q + 77] * 0.6 + dc * v[q + 151]) * 0.95) + amp * crack * g * g;
  };
};
export const ring = (x, y, z, R, r) => (a, b, c) => { const q = sqrt((a - x) ** 2 + (c - z) ** 2) - R; return sqrt(q * q + (b - y) ** 2) - r; };
export const below = (y) => (a, b) => b - y;

export class Sculpt {
  constructor(key = "s") { this.crisp = false; this.v = []; this.n = new Noise(key); this.parts = []; this.spots = []; this.lights = []; this.rough = null; this.amp = 0; }
  add(f, mat, c, k = 0.3) { this.v.push({ f, mat, c, k, cut: false }); return this; }
  // Carving can leave its own surface, such as plaster inside a stone house.
  cut(f, k = 0.15, mat = null, c = null) { this.v.push({ f, mat, c, k, cut: true }); return this; }
  // Uneven surface: amount in metres, and the size of its bumps.
  weather(amp, size, amp2 = 0, size2 = 1) { this.amp = amp + amp2; this.rough = (x, y, z) => amp * this.n.at3(x / size, y / size, z / size) + (amp2 ? amp2 * this.n.at3(x / size2 + 9, y / size2, z / size2) : 0); return this; }
  // Weathered rock: blocks, then the pitted skin over them
  fracture(F, size, amp, crack = 0.5, skin = 0.05, flat = 0.62) { const j = joints("j" + this.v.length + size, F, size, amp, crack, flat), n = this.n; this.crisp = true; this.amp = amp * 1.5 + skin; this.rough = (x, y, z) => j(x, y, z) + skin * n.at3(x / 0.55, y / 0.4, z / 0.55); return this; }
  spot(kind, x, y, z, yaw = 0) { this.spots.push({ kind, x, y, z, yaw }); return this; }
  light(x, y, z, c = "#ffb45c", r = 9) { this.lights.push({ x, y, z, c, r }); return this; }
  d(x, y, z, list = this.v) {
    let d = 1e3;
    for (let i = 0; i < list.length; i++) {
      const v = list[i], k = v.k; let e = v.f(x, y, z); if (v.cut) e = -e;
      const t = k - abs(d - e), h = t > 0 ? t / k : 0; // only where the two are close do they blend
      if (v.cut) (d = d > e ? d : e), h && (d += h * h * k * 0.25); else (d = d < e ? d : e), h && (d -= h * h * k * 0.25);
    }
    return this.rough && (d < 0 ? -d : d) < this.amp * 2.2 + 0.02 ? d + this.rough(x, y, z) : d;
  }
  paint(x, y, z) {
    let d = 1e3, m = this.v[0];
    for (const v of this.v) { const e = v.cut ? -v.f(x, y, z) : v.f(x, y, z); if (v.cut ? e > d - 0.02 : e < d) { if (!v.cut || v.mat != null) m = v; d = e; } }
    return m;
  }
  // One skin over everything inside the box, by surface nets. Empty blocks are skipped.
  mesh([x0, y0, z0, x1, y1, z1], S) {
    const B = 6, nx = Math.ceil((x1 - x0) / S / B) * B + 1, ny = Math.ceil((y1 - y0) / S / B) * B + 1, nz = Math.ceil((z1 - z0) / S / B) * B + 1;
    const f = new Float32Array(nx * ny * nz).fill(NaN), at = (i, j, k) => i + nx * (j + ny * k), half = (B * S) / 2, reach = half * 1.7321 * 1.25 + this.amp, live = [];
    for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
      const cx = x0 + i * S + half, cy = y0 + j * S + half, cz = z0 + k * S + half;
      if (abs(this.d(cx, cy, cz)) > reach + S) continue;
      const near = this.v.filter((v) => v.f(cx, cy, cz) < reach * 2 + v.k + S);
      live.push(i, j, k);
      for (let c = k; c <= k + B; c++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) { const q = at(a, b, c); if (f[q] !== f[q]) f[q] = this.d(x0 + a * S, y0 + b * S, z0 + c * S, near); }
    }
    const id = new Int32Array(f.length).fill(-1), pos = [], idx = [];
    for (let q = 0; q < live.length; q += 3) for (let k = live[q + 2]; k < live[q + 2] + B; k++) for (let j = live[q + 1]; j < live[q + 1] + B; j++) for (let i = live[q]; i < live[q] + B; i++) {
      const o = at(i, j, k), a = f[o], b = f[o + 1], c = f[o + nx], d = f[o + nx + 1], u = o + nx * ny, e = f[u], g = f[u + 1], h = f[u + nx], m = f[u + nx + 1];
      const s = (a < 0) + (b < 0) + (c < 0) + (d < 0) + (e < 0) + (g < 0) + (h < 0) + (m < 0);
      if (s === 0 || s === 8) continue;
      // Where the surface crosses the twelve edges, on average
      let n = 0, x = 0, y = 0, z = 0; const A = a < 0, C = b < 0, D = c < 0, E = d < 0, F = e < 0, G = g < 0, H = h < 0, M = m < 0;
      if (A !== C) n++, (x += a / (a - b)); if (D !== E) n++, (x += c / (c - d)), y++; if (F !== G) n++, (x += e / (e - g)), z++; if (H !== M) n++, (x += h / (h - m)), y++, z++;
      if (A !== D) n++, (y += a / (a - c)); if (C !== E) n++, (y += b / (b - d)), x++; if (F !== H) n++, (y += e / (e - h)), z++; if (G !== M) n++, (y += g / (g - m)), x++, z++;
      if (A !== F) n++, (z += a / (a - e)); if (C !== G) n++, (z += b / (b - g)), x++; if (D !== H) n++, (z += c / (c - h)), y++; if (E !== M) n++, (z += d / (d - m)), x++, y++;
      id[o] = pos.length / 3;
      pos.push(x0 + (i + x / n) * S, y0 + (j + y / n) * S, z0 + (k + z / n) * S);
    }
    const quad = (s, a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
    const sy = nx, sz = nx * ny;
    for (let q = 0; q < live.length; q += 3) for (let k = live[q + 2]; k < live[q + 2] + B; k++) for (let j = live[q + 1]; j < live[q + 1] + B; j++) for (let i = live[q]; i < live[q] + B; i++) {
      const o = at(i, j, k), s = f[o] < 0;
      if (j && k && s !== f[o + 1] < 0) quad(s, id[o - sy - sz], id[o - sz], id[o], id[o - sy]);
      if (i && k && s !== f[o + sy] < 0) quad(s, id[o - 1 - sz], id[o - 1], id[o], id[o - sz]);
      if (i && j && s !== f[o + sz] < 0) quad(s, id[o - 1 - sy], id[o - sy], id[o], id[o - 1]);
    }
    return { pos, idx };
  }
  // Which way each point faces, asked of the volume itself so broken edges stay sharp
  facing(pos, e) {
    const n = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = this.d(x + e, y - e, z - e), b = this.d(x - e, y - e, z + e), c = this.d(x - e, y + e, z - e), d = this.d(x + e, y + e, z + e), g = a - b - c + d, h = c + d - a - b, k = b - a - c + d, l = len(g, h, k) || 1; n[i] = g / l; n[i + 1] = h / l; n[i + 2] = k / l; }
    return n;
  }
  // Colour, material and baked shade for each point of the skin.
  finish(box, S, dress = null) {
    const { pos, idx } = this.mesh(box, S), n = pos.length / 3, nor = this.crisp ? this.facing(pos, S * 0.3) : normals(pos, idx), col = new Float32Array(n * 3), mat = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
      let m = this.paint(x - a * 0.05, y - b * 0.05, z - c * 0.05), id = m.mat, q = m.c;
      const w = dress?.(x, y, z, a, b, c, m);
      if (w) (id = w.mat), (q = w.c);
      let ao = 1;
      for (const [h, k] of this.crisp ? [[0.16, 0.4], [0.55, 0.5], [1.6, 0.35]] : [[0.5, 0.45], [1.6, 0.35]]) ao -= k * clamp(1 - this.d(x + a * h, y + b * h, z + c * h) / h, 0, 1);
      const t = max(this.crisp ? 0.16 : 0.3, ao) * (0.94 + 0.1 * this.n.at3(x * 0.7, y * 0.7, z * 0.7));
      col[i * 3] = q[0] * t; col[i * 3 + 1] = q[1] * t; col[i * 3 + 2] = q[2] * t; mat[i] = id;
    }
    return { pos: Float32Array.from(pos), nor, col, mat, idx: Uint32Array.from(idx) };
  }
}
export function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) (n[q] += x), (n[q + 1] += y), (n[q + 2] += z);
  }
  for (let i = 0; i < n.length; i += 3) { const l = len(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
// ---- Joinery: slim pieces too fine to sculpt. Tubes, planks and panels, never quite true.
export class Joiner {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  put(p, n, c, m) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.mat.push(m); }
  // A tube along points [x, y, z, radius]; sides 5 for rope, 8 for posts.
  tube(path, mat, c, sides = 7, cap = true) {
    let up = [0.1, 1, 0.05]; const z9 = path[path.length - 1]; mat = grain(mat, z9[0] - path[0][0], z9[1] - path[0][1], z9[2] - path[0][2]);
    const base = this.n, N = path.length;
    for (let i = 0; i < N; i++) {
      const p = path[i], a = path[max(0, i - 1)], b = path[min(N - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      let s = cross(t, up); if (len(...s) < 0.05) s = cross(t, [1, 0, 0.1]); s = unit(s); const u = cross(s, t); up = u;
      for (let k = 0; k <= sides; k++) { const q = (k / sides) * 6.28318, x = Math.cos(q), y = Math.sin(q), n = [s[0] * x + u[0] * y, s[1] * x + u[1] * y, s[2] * x + u[2] * y]; this.put([p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]], n, c, mat); }
      if (i) for (let k = 0; k < sides; k++) { const o = base + (i - 1) * (sides + 1) + k, q = o + sides + 1; this.idx.push(o, o + 1, q, o + 1, q + 1, q); }
    }
    if (cap) for (const [i, s] of [[0, -1], [N - 1, 1]]) { const p = path[i], q = path[i ? i - 1 : 1], t = unit([p[0] - q[0], p[1] - q[1], p[2] - q[2]]), o = this.n; this.put(p.slice(0, 3), t, c, mat); for (let k = 0; k <= sides; k++) { const v = (base + i * (sides + 1) + k) * 3; this.put(this.pos.slice(v, v + 3), t, c, mat); if (k) s > 0 ? this.idx.push(o, o + k, o + k + 1) : this.idx.push(o, o + k + 1, o + k); } }
    return this;
  }
  // A cut crystal: six flat sides and an off-centre point.
  crystal(x, y, z, dx, dy, dz, long, wide, mat, c) {
    const d = unit([dx, dy, dz]), u = unit(cross(d, abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), v = cross(d, u), at = (l, r, k) => { const a = k * 1.0472 + (k % 2) * 0.14; return [0, 1, 2].map((i) => [x, y, z][i] + d[i] * l + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * r); };
    const tip = [0, 1, 2].map((i) => [x, y, z][i] + d[i] * long + u[i] * wide * 0.22), flat = (...p) => { const n = unit(cross([0, 1, 2].map((i) => p[1][i] - p[0][i]), [0, 1, 2].map((i) => p[2][i] - p[0][i]))), o = this.n; for (const q of p) this.put(q, n, c, mat); this.idx.push(o, o + 1, o + 2); if (p.length > 3) this.idx.push(o, o + 2, o + 3); };
    for (let k = 0; k < 6; k++) { const a = at(0, wide * 0.8, k), b = at(0, wide * 0.8, k + 1), e = at(long * 0.72, wide, k), f = at(long * 0.72, wide, k + 1); flat(a, b, f, e); flat(e, f, tip); }
    return this;
  }
  // A plank or block with softened edges: centre, half sizes, turn about y, x and z.
  slab(x, y, z, hx, hy, hz, mat, c, { yaw = 0, pitch = 0, roll = 0, soft = 0.12 } = {}) {
    const e = min(hx, hy, hz) * soft * 4, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), sr = Math.sin(roll), cr = Math.cos(roll);
    const turn = ([a, b, q]) => { let t = a * cr - b * sr; b = a * sr + b * cr; a = t; t = b * cp - q * sp; q = b * sp + q * cp; b = t; return [a * cy + q * sy, b, -a * sy + q * cy]; };
    const H = [hx, hy, hz], way = turn(hx >= hy && hx >= hz ? [1, 0, 0] : hy >= hz ? [0, 1, 0] : [0, 0, 1]); mat = grain(mat, ...way);
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, o = this.n, L = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [inset, out] of [[1, 1], [0, 0]]) for (const [p, q] of L) {
        const a = [0, 0, 0], n = [0, 0, 0];
        a[ax] = s * (H[ax] - (out ? 0 : e * 0.5)); a[u] = p * (H[u] - (inset ? e : e * 0.5)); a[v] = q * (H[v] - (inset ? e : e * 0.5));
        n[ax] = s; if (!inset) (n[u] = p * 0.6), (n[v] = q * 0.6);
        const w = turn(a); this.put([x + w[0], y + w[1], z + w[2]], turn(unit(n)), c, mat);
      }
      const f = (a, b, d) => (s > 0 ? this.idx.push(o + a, o + b, o + d) : this.idx.push(o + a, o + d, o + b));
      f(0, 1, 2); f(0, 2, 3);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f(4 + i, 4 + j, j); f(4 + i, j, i); }
    }
    return this;
  }
}
export function merge(...m) {
  m = m.filter((q) => q && q.pos.length);
  const out = { pos: [], nor: [], col: [], mat: [] }, idx = []; let o = 0;
  for (const k in out) { out[k] = new Float32Array(m.reduce((a, q) => a + q[k].length, 0)); let at = 0; for (const q of m) out[k].set(q[k], at), (at += q[k].length); }
  for (const q of m) { for (const i of q.idx) idx.push(i + o); o += q.pos.length / 3; }
  return { ...out, idx: Uint32Array.from(idx) };
}
