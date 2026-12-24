// Rock with rooms in it. Volumes of air are joined softly together, some rock is left standing
// inside them, and the skin of what remains is cut into cubes that all share one grid of points,
// so neighbours meet exactly and only the cubes in view need drawing.
import { Shape } from "./collide.js";
import { joints, frame, MAT } from "./sculpt.js";
import { stream, clamp, mix, smooth, Noise } from "./num.js";
const { sqrt, abs, max, min, floor, ceil } = Math;
export const CUBE = 35, GRIT = 0.78, WIDE = CUBE * GRIT;
const FLAW = 0.36, SKIN = 0.06, AMP = FLAW * 1.5 + SKIN, B = 6, M = CUBE + 2;
const soft = (a, b, k) => { const t = k - abs(a - b), m = a < b ? a : b; if (!(t > 0)) return m; const h = t / k; return m - h * h * k * 0.25; };

export class Rock {
  // top: the mountain's surface. rim: how far each point of that surface is from an opening (99 where there is none near).
  constructor(seed, { top, rim, ground }) {
    this.air = []; this.kept = []; this.top = top; this.rim = rim; this.ground = ground; this.n = new Noise(seed, "rock");
    const F = frame(stream(seed, "beds"), 0.22), broad = joints("deep" + seed, F, 6.7, FLAW, 0.6, 0.42), fine = joints("deeper" + seed, F, 2.3, FLAW * 0.5, 0.8, 0.55), { n } = this;
    // Great beds everywhere, small blocks only in places, and smooth flowstone between them
    this.crack = (x, y, z) => { const k = smooth(0.02, 0.4, n.at3(x / 15 + 40, y / 9, z / 15)); return broad(x, y, z) * 0.95 + (k > 0.05 ? k * fine(x, y, z) : 0); };
  }
  // f gives the distance to a volume that lies wholly within r of (x, y, z). calm: too tight for loose blocks.
  open(f, x, y, z, r, k = 2.2, calm = false) { this.air.push({ f, x, y, z, r: r + k, k, calm }); return this; }
  keep(f, x, y, z, r, k = 1, mat = null, c = null) { this.kept.push({ f, x, y, z, r: r + k, k, mat, c }); return this; }
  near(x, y, z, r) { const q = (p) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2; return { air: this.air.filter(q), kept: this.kept.filter(q) }; }
  // Distance to the nearest rock from inside a room; negative within the rock
  at(x, y, z, l) {
    let a = 60; for (const p of l.air) a = soft(a, p.f(x, y, z), p.k);
    let d = -a; for (const p of l.kept) d = soft(d, p.f(x, y, z), p.k); return d;
  }
  // The rock breaks through the turf in a rim around every opening, then dives back under it
  lip(x, z) { const e = this.rim(x, z); return this.top(x, z) + mix(0.95, -1.7, smooth(1.6, 6.4, e)) + (e < 7 ? 1.1 * this.n.at3(x / 3.1, 7, z / 3.1) * smooth(-1, 1, e) : 0); }
  // One cube. paint(x, y, z, nx, ny, nz, kept) gives [r, g, b, material].
  cube(I, J, K, paint, skyward) {
    const x0 = I * WIDE, y0 = J * WIDE, z0 = K * WIDE, half = WIDE / 2, near = this.near(x0 + half, y0 + half, z0 + half, half * 1.7321 + 1);
    if (!near.air.length) return null;
    const f = (this.f ||= new Float32Array(M * M * M)), at = (i, j, k) => i + M * (j + M * k), live = [], lists = [], own = [], S = GRIT, b2 = (B * S) / 2, reach = b2 * 1.7321 * 1.42 + AMP; f.fill(NaN);
    const calm = near.air.filter((p) => p.calm), X = (i) => x0 + (i - 1) * S, Y = (j) => y0 + (j - 1) * S, Z = (k) => z0 + (k - 1) * S;
    const cut = (x, y, z, d) => (skyward ? max(d, (y - this.lip(x, z)) * 0.8) : d);
    // Halves of the cube first, so that most of the empty air and solid rock is passed over at once
    const HF = 18, g2 = (HF * S) / 2, wide = g2 * 1.7321 * 1.42 + AMP;
    for (let K0 = 0; K0 < M - 1; K0 += HF) for (let I0 = 0; I0 < M - 1; I0 += HF) for (let J0 = 0; J0 < M - 1; J0 += HF) {
      const hx = X(I0) + g2, hy = Y(J0) + g2, hz = Z(K0) + g2, part = { air: near.air.filter((p) => p.f(hx, hy, hz) < wide * 1.6 + p.k), kept: near.kept.filter((p) => p.f(hx, hy, hz) < wide * 1.6 + p.k) }; if (!part.air.length || abs(cut(hx, hy, hz, this.at(hx, hy, hz, part))) > wide * 1.25) continue;
      for (let k = K0; k < K0 + HF; k += B) for (let i = I0; i < I0 + HF; i += B) {
        const cx = X(i) + b2, cz = Z(k) + b2, low = this.ground(cx, cz) - 2.6;
        for (let j = J0; j < J0 + HF; j += B) {
          const cy = Y(j) + b2; if (cy + b2 < low) continue; if (abs(cut(cx, cy, cz, this.at(cx, cy, cz, part))) > reach) continue;
          const by = { air: part.air.filter((p) => p.f(cx, cy, cz) < reach * 1.6 + p.k), kept: part.kept.filter((p) => p.f(cx, cy, cz) < reach * 1.6 + p.k) }; live.push(i, j, k); lists.push(by);
          for (let c = k; c <= k + B; c++) for (let b = j; b <= j + B; b++) for (let a = i; a <= i + B; a++) {
            const q = at(a, b, c); if (f[q] === f[q]) continue; const x = X(a), y = Y(b), z = Z(c); let d = cut(x, y, z, this.at(x, y, z, by));
            if (abs(d) < AMP * 1.35) { let w = 0.2 + 0.95 * smooth(-0.32, 0.3, this.n.at3(x / 13 + 5, y / 8, z / 13)); for (const p of calm) w = min(w, 0.12 + 1.03 * smooth(0.6, 3, p.f(x, y, z))); d += w * (this.crack(x, y, z) + SKIN * this.n.at3(x / 0.8, y / 0.6, z / 0.8)); }
            f[q] = d;
          }
        }
      }
    }
    if (!live.length) return null;
    const id = (this.id ||= new Int32Array(M * M * M)), pos = [], nor = [], col = [], mat = [], idx = []; id.fill(-1);
    const nx = 1, ny = M, nz = M * M;
    for (let q = 0; q < live.length; q += 3) for (let k = live[q + 2]; k < live[q + 2] + B; k++) for (let j = live[q + 1]; j < live[q + 1] + B; j++) for (let i = live[q]; i < live[q] + B; i++) {
      const o = at(i, j, k), a = f[o], b = f[o + nx], c = f[o + ny], d = f[o + ny + nx], e = f[o + nz], g = f[o + nz + nx], h = f[o + nz + ny], m = f[o + nz + ny + nx], s = (a < 0) + (b < 0) + (c < 0) + (d < 0) + (e < 0) + (g < 0) + (h < 0) + (m < 0);
      if (s === 0 || s === 8) continue;
      let n = 0, x = 0, y = 0, z = 0; const T = (p, r) => p < 0 !== r < 0, C = (p, r) => (n++, p / (p - r));
      if (T(a, b)) (x += C(a, b)); if (T(c, d)) (x += C(c, d)), y++; if (T(e, g)) (x += C(e, g)), z++; if (T(h, m)) (x += C(h, m)), y++, z++;
      if (T(a, c)) (y += C(a, c)); if (T(b, d)) (y += C(b, d)), x++; if (T(e, h)) (y += C(e, h)), z++; if (T(g, m)) (y += C(g, m)), x++, z++;
      if (T(a, e)) (z += C(a, e)); if (T(b, g)) (z += C(b, g)), x++; if (T(c, h)) (z += C(c, h)), y++; if (T(d, m)) (z += C(d, m)), x++, y++;
      x /= n; y /= n; z /= n; const u = 1 - x, v = 1 - y, w = 1 - z;
      // The slope of the volume itself, so broken edges stay sharp and cubes agree along their seams
      let gx = ((b - a) * v + (d - c) * y) * w + ((g - e) * v + (m - h) * y) * z, gy = ((c - a) * u + (d - b) * x) * w + ((h - e) * u + (m - g) * x) * z, gz = ((e - a) * u + (g - b) * x) * v + ((h - c) * u + (m - d) * x) * y; const l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
      id[o] = pos.length / 3; pos.push(X(i) + x * S, Y(j) + y * S, Z(k) + z * S); nor.push(gx, gy, gz); own.push(lists[q / 3]);
    }
    const quad = (s, a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; s ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
    for (let q = 0; q < live.length; q += 3) for (let k = max(1, live[q + 2]); k < live[q + 2] + B; k++) for (let j = max(1, live[q + 1]); j < live[q + 1] + B; j++) for (let i = max(1, live[q]); i < live[q] + B; i++) {
      const o = at(i, j, k), s = f[o] < 0;
      if (s !== f[o + nx] < 0) quad(s, id[o - ny - nz], id[o - nz], id[o], id[o - ny]);
      if (s !== f[o + ny] < 0) quad(s, id[o - nx - nz], id[o - nx], id[o], id[o - nz]);
      if (s !== f[o + nz] < 0) quad(s, id[o - nx - ny], id[o - ny], id[o], id[o - nx]);
    }
    // Leave out what lies under the floor, and what dives back under the turf
    const lost = new Uint8Array(pos.length / 3); for (let i = 0; i < lost.length; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; lost[i] = y < this.ground(x, z) - 1 ? 1 : skyward && nor[i * 3 + 1] > -0.2 && this.rim(x, z) > 6 && y > this.top(x, z) - 3 && y > this.lip(x, z) - 1 ? 2 : 0; }
    const map = new Int32Array(lost.length).fill(-1), tri = []; let n = 0;
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (lost[a] && lost[b] && lost[c]) continue; for (const q of [a, b, c]) { if (map[q] < 0) map[q] = n++; tri.push(map[q]); } }
    if (!n) return null;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Q = new Float32Array(n * 3), G = new Float32Array(n), mx = x0 + half, my = y0 + half, mz = z0 + half;
    for (let i = 0; i < map.length; i++) if (map[i] >= 0) {
      const o = map[i], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2]; let ao = 1;
      for (const [h, k] of [[0.8, 0.3], [2.6, 0.34], [6.5, 0.26]]) ao -= k * clamp(1 - cut(x + a * h, y + b * h, z + c * h, this.at(x + a * h, y + b * h, z + c * h, own[i])) / h, 0, 1);
      let left = null, best = 0.45; for (const p of near.kept) { const d = p.f(x, y, z); if (p.mat != null && d < best) (best = d), (left = p); }
      const p = paint(x, y, z, a, b, c, left), t = max(0.14, ao) * (0.94 + 0.1 * this.n.at3(x * 0.7, y * 0.7, z * 0.7));
      P[o * 3] = x - mx; P[o * 3 + 1] = y - my; P[o * 3 + 2] = z - mz; N[o * 3] = a; N[o * 3 + 1] = b; N[o * 3 + 2] = c; Q[o * 3] = p[0] * t; Q[o * 3 + 1] = p[1] * t; Q[o * 3 + 2] = p[2] * t; G[o] = p[3];
    }
    const mesh = { pos: P, nor: N, col: Q, mat: G, idx: n < 65536 ? Uint16Array.from(tri) : Uint32Array.from(tri) };
    return { x: mx, y: my, z: mz, mesh, shape: new Shape(P, mesh.idx, null, 2.2) };
  }
}

// ---- Volumes ---------------------------------------------------------------------------------
// A stretch of passage between two points on the floor: w to either side, and high enough to stand well clear.
export const reach = (n, a, b, rag = 0.5) => {
  const w = (a.w + b.w) / 2, tall = (a.h + b.h) / 2, kv = (tall * 0.64) / w, ay = (a.y + a.h * 0.36) / kv, by = (b.y + b.h * 0.36) / kv, dx = b.x - a.x, dy = by - ay, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz || 1, fast = min(1, kv);
  const f = (x, y, z) => { const Y = y / kv, t = clamp(((x - a.x) * dx + (Y - ay) * dy + (z - a.z) * dz) / l2, 0, 1), p = x - a.x - dx * t, q = Y - ay - dy * t, s = z - a.z - dz * t, d = sqrt(p * p + q * q + s * s) - a.w - (b.w - a.w) * t; return (d + (rag && d < 8 ? rag * n.at3(x / 3.7, y / 4.4, z / 3.7) : 0)) * fast; };
  return [f, (a.x + b.x) / 2, (a.y + b.y) / 2 + tall * 0.36, (a.z + b.z) / 2, sqrt(dx * dx + (b.y - a.y) ** 2 + dz * dz) / 2 + max(w, tall * 0.64) + rag + 0.4];
};
// The same with its own level floor, for galleries that run above other rooms
export const gallery = (n, a, b, rag = 0.4) => {
  const [f, x, y, z, r] = reach(n, a, b, rag), dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
  return [(X, Y, Z) => { const t = clamp(((X - a.x) * dx + (Z - a.z) * dz) / l2, 0, 1); return max(f(X, Y, Z), (a.y + (b.y - a.y) * t - Y) * 0.9); }, x, y, z, r];
};
export const dome = (n, x, y, z, r, h, rag = 2) => { const rx = r / 0.96, ry = h * 0.78, cy = y + h * 0.22, m = min(rx, ry); return [(a, b, c) => { const p = (a - x) / rx, q = (b - cy) / ry, s = (c - z) / rx, k = sqrt(p * p + q * q + s * s), g = sqrt((p / rx) ** 2 + (q / ry) ** 2 + (s / rx) ** 2); const d = g < 1e-6 ? -m : (k * (k - 1)) / g; if (d > rag * 4 + 6 || d < -rag * 4 - 9) return d; return d + rag * n.at3(a / 11, b / 9, c / 11) + rag * 0.4 * n.at3(a / 4.3 + 9, b / 4.3, c / 4.3) + rag * 1.1 * abs(n.at3(a / 7 + 3, b / 34, c / 7 + 8)) - rag * 0.55 + rag * 0.5 * n.at3(a / 40, b / 3.1, c / 40); }, x, cy, z, max(rx, ry) + rag * 2.4]; };
export const tube = (n, a, b, r0, r1, rag = 0.8) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz || 1; return [(x, y, z) => { const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2, 0, 1), p = x - a[0] - dx * t, q = y - a[1] - dy * t, s = z - a[2] - dz * t; const d = sqrt(p * p + q * q + s * s) - r0 - (r1 - r0) * t; return d > 9 ? d : d + rag * n.at3(x / 5.1, y / 6.3, z / 5.1) + rag * 0.4 * n.at3(x / 2, y / 2.4, z / 2); }, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, sqrt(l2) / 2 + max(r0, r1) + rag * 1.4]; };

// ---- Light that has been round corners ---------------------------------------------------------
// Lamps, glowing things and patches of sky each fill the air near them, walking from cell to cell so
// that none of it passes through rock. The result is one small solid picture of the light everywhere,
// which every surface can ask about. A hundred lamps cost no more to draw than one.
export const HAZE = 3.5;
export class Glow {
  constructor(x0, y0, z0, x1, y1, z1) { this.x = x0; this.y = y0; this.z = z0; this.nx = ceil((x1 - x0) / HAZE); this.ny = ceil((y1 - y0) / HAZE); this.nz = ceil((z1 - z0) / HAZE); const n = this.nx * this.ny * this.nz; this.free = new Uint8Array(n); this.c = new Float32Array(n * 4); this.seen = new Int32Array(n); this.tick = 0; }
  cell(x, y, z) { const i = floor((x - this.x) / HAZE), j = floor((y - this.y) / HAZE), k = floor((z - this.z) / HAZE); return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : i + this.nx * (j + this.ny * k); }
  // r: how far it reaches. ch 3 is daylight, kept apart so that it can also tint what shines.
  shed(x, y, z, r, c, day = 0) {
    let s = this.cell(x, y, z); if (s < 0) return; const { nx, ny } = this;
    if (!this.free[s]) { s = [1, -1, nx, -nx, nx * ny, -nx * ny].map((o) => s + o).find((q) => this.free[q]); if (s == null) return; }
    // Steps to the side and steps across corners cost what they should, near enough: two rings of a queue
    const seen = this.seen, tick = ++this.tick, list = [s], far = [0]; seen[s] = tick; const step = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (let h = 0; h < list.length; h++) {
      const q = list[h], d = far[h], i = q % nx, j = floor(q / nx) % ny, k = floor(q / nx / ny), dx = this.x + (i + 0.5) * HAZE - x, dy = this.y + (j + 0.5) * HAZE - y, dz = this.z + (k + 0.5) * HAZE - z, e = max(sqrt(dx * dx + dy * dy + dz * dz), d * 0.72 * HAZE) / r;
      if (e > 1) continue; const v = (1 - e * e) ** 2 / (1 + e * e * 7); for (let a = 0; a < 3; a++) this.c[q * 4 + a] += c[a] * v; this.c[q * 4 + 3] += day * v;
      for (const [a, b, g] of step) { if (i + a < 0 || i + a >= nx || j + b < 0 || j + b >= ny || k + g < 0 || k + g >= this.nz) continue; const o = q + a + nx * (b + ny * g); if (seen[o] === tick || !this.free[o]) continue; seen[o] = tick; list.push(o); far.push(d + 1); }
    }
  }
  // Smooth it, let it soak a little way into the rock so walls are not dark at the seams, and pack it
  bake(least) {
    const { nx, ny, nz, free } = this; let c = this.c; const o = [1, -1, nx, -nx, nx * ny, -nx * ny];
    for (let pass = 0; pass < 3; pass++) { const d = new Float32Array(c.length); for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = i + nx * (j + ny * k), own = free[q] || (pass && c[q * 4 + 3] + c[q * 4] + c[q * 4 + 2] > 0); let w = own ? 2 : 0, r = c[q * 4] * w, g = c[q * 4 + 1] * w, b = c[q * 4 + 2] * w, a = c[q * 4 + 3] * w; for (const e of o) { const p = q + e, v = free[p] ? 1 : pass && c[p * 4 + 3] + c[p * 4] + c[p * 4 + 2] > 0 ? 0.4 : 0; if (v) (w += v), (r += c[p * 4] * v), (g += c[p * 4 + 1] * v), (b += c[p * 4 + 2] * v), (a += c[p * 4 + 3] * v); } if (w) (d[q * 4] = r / w), (d[q * 4 + 1] = g / w), (d[q * 4 + 2] = b / w), (d[q * 4 + 3] = a / w); } c = d; }
    const out = new Uint8Array(c.length); for (let q = 0; q < c.length; q += 4) { for (let a = 0; a < 3; a++) out[q + a] = min(255, sqrt((c[q + a] + least[a]) / 4) * 255); out[q + 3] = min(255, sqrt(min(1, c[q + 3])) * 255); }
    this.c = this.seen = null; this.data = out; return this;
  }
  // The same question the pictures ask, for whoever is not a picture
  look(x, y, z) { const q = this.cell(x, y, z); return q < 0 ? [1, 1, 1, 1] : [0, 1, 2, 3].map((a) => { const v = this.data[q * 4 + a] / 255; return v * v * (a < 3 ? 4 : 1); }); }
  rock(x, y, z) { const q = this.cell(x, y, z); return q >= 0 && !this.free[q]; }
}
