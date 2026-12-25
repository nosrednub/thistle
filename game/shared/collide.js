// Collision for a kilometre of world. The land is a height grid; everything standing on it is
// a shared shape placed many times, so ten thousand trees cost the memory of a few.
export const TAG = { NORMAL: 0, SLICK: 1, BOUNCE: 2 };
const Q = [0, 0, 0];

// One triangle at a time is copied here to be tested. Shapes themselves hold no copy: they read
// the very points that are drawn.
const V9 = new Float32Array(9), N3 = new Float32Array(3);
export class Shape {
  constructor(pos, idx, bounce = null, cell = 0) {
    const n = idx.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], flat = new Uint8Array(n);
    this.pos = pos; this.idx = idx; this.tags = bounce ? new Uint8Array(n) : null;
    for (let i = 0; i < n; i++) {
      this.load(i);
      if (this.face() < 1e-8) { flat[i] = 1; continue; }
      if (bounce?.(idx[i * 3], N3[1])) this.tags[i] = TAG.BOUNCE;
      for (let q = 0; q < 9; q++) { const a = q % 3, v = V9[q]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    }
    this.count = n; this.lo = lo; this.hi = hi; this.solid = cell > 0; // cells are given only for rock cut from a mountain
    this.r = Math.hypot(Math.max(-lo[0], hi[0]), Math.max(-lo[2], hi[2]));
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const c = (this.c = cell || Math.max(0.5, Math.min(1.6, size / 24)));
    this.d = [0, 1, 2].map((a) => Math.max(1, Math.ceil((hi[a] - lo[a]) / c + 1e-6)));
    const [X, Y, Z] = this.d, start = (this.start = new Uint32Array(X * Y * Z + 1)), t = V9;
    const each = (i, fn) => {
      if (flat[i]) return; this.load(i);
      const x0 = this.cell(Math.min(t[0], t[3], t[6]), 0), x1 = this.cell(Math.max(t[0], t[3], t[6]), 0), y0 = this.cell(Math.min(t[1], t[4], t[7]), 1), y1 = this.cell(Math.max(t[1], t[4], t[7]), 1), z0 = this.cell(Math.min(t[2], t[5], t[8]), 2), z1 = this.cell(Math.max(t[2], t[5], t[8]), 2);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) fn(x + X * (y + Y * z));
    };
    for (let i = 0; i < n; i++) each(i, (c) => start[c + 1]++);
    for (let i = 0; i < X * Y * Z; i++) start[i + 1] += start[i];
    const list = (this.list = new Uint32Array(start[X * Y * Z])), at = start.slice();
    for (let i = 0; i < n; i++) each(i, (c) => (list[at[c]++] = i));
    this.stamp = new Uint32Array(n); this.tick = 0;
  }
  load(i) { const { pos, idx } = this, a = idx[i * 3] * 3, b = idx[i * 3 + 1] * 3, c = idx[i * 3 + 2] * 3; V9[0] = pos[a]; V9[1] = pos[a + 1]; V9[2] = pos[a + 2]; V9[3] = pos[b]; V9[4] = pos[b + 1]; V9[5] = pos[b + 2]; V9[6] = pos[c]; V9[7] = pos[c + 1]; V9[8] = pos[c + 2]; }
  // Which way the loaded triangle faces, into N3. Returns twice its area.
  face() { const t = V9, ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z); N3[0] = x / l; N3[1] = y / l; N3[2] = z / l; return l; }
  cell(v, a) { const i = Math.floor((v - this.lo[a]) / this.c); return i < 0 ? 0 : i >= this.d[a] ? this.d[a] - 1 : i; }
  sphere(cx, cy, cz, r, fn) {
    const { lo, hi, tags } = this, t = V9; let near = r, way = null; const front = this.solid ? [] : null;
    if (cx + r < lo[0] || cx - r > hi[0] || cy + r < lo[1] || cy - r > hi[1] || cz + r < lo[2] || cz - r > hi[2]) return;
    const [X, Y] = this.d, tick = ++this.tick, x0 = this.cell(cx - r, 0), x1 = this.cell(cx + r, 0), y0 = this.cell(cy - r, 1), y1 = this.cell(cy + r, 1), z0 = this.cell(cz - r, 2), z1 = this.cell(cz + r, 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = x + X * (y + Y * z);
      for (let q = this.start[c]; q < this.start[c + 1]; q++) {
        const i = this.list[q];
        if (this.stamp[i] === tick) continue;
        this.stamp[i] = tick;
        this.load(i); this.face();
        const nx = N3[0], ny = N3[1], nz = N3[2], tag = tags ? tags[i] : 0, plane = (cx - t[0]) * nx + (cy - t[1]) * ny + (cz - t[2]) * nz;
        if (plane > r || plane < -r) continue;
        closest(t, 0, cx, cy, cz);
        const dx = cx - Q[0], dy = cy - Q[1], dz = cz - Q[2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2);
        // Rock has an outside. Whoever has got just behind its nearest face is put back out, never pushed further in
        if (front) { if (plane >= -1e-4) front.push([d < 1e-5 ? nx : dx / d, d < 1e-5 ? ny : dy / d, d < 1e-5 ? nz : dz / d, r - d, tag, Q[1]]); if (d < near - 1e-5 || (d < near + 1e-5 && plane >= -1e-4)) (near = d), (way = plane < -1e-4 && -plane > d * 0.98 ? [nx, ny, nz, r + d, tag, Q[1]] : null); }
        else if (d < 1e-5) fn(nx, ny, nz, r, tag, Q[1]);
        else fn(dx / d, dy / d, dz / d, r - d, tag, Q[1]);
      }
    }
    if (way) fn(...way); else if (front) for (const q of front) fn(...q);
  }
  // Nearest hit nearer than max: writes the triangle to this.hit and returns the distance.
  ray(ox, oy, oz, dx, dy, dz, max) {
    const { lo, hi, c, d } = this, o = [ox, oy, oz], v = [dx, dy, dz];
    let t0 = 0, t1 = max;
    for (let a = 0; a < 3; a++) {
      if (Math.abs(v[a]) < 1e-12) { if (o[a] < lo[a] || o[a] > hi[a]) return max; continue; }
      let p = (lo[a] - o[a]) / v[a], q = (hi[a] - o[a]) / v[a];
      if (p > q) [p, q] = [q, p];
      if (p > t0) t0 = p; if (q < t1) t1 = q;
      if (t0 > t1) return max;
    }
    const tick = ++this.tick, i = [0, 1, 2].map((a) => this.cell(o[a] + v[a] * t0, a)), s = v.map(Math.sign), dt = v.map((q) => (q ? c / Math.abs(q) : Infinity)), nx = [0, 1, 2].map((a) => (v[a] ? (lo[a] + (i[a] + (s[a] > 0 ? 1 : 0)) * c - o[a]) / v[a] : Infinity));
    let best = max;
    for (;;) {
      const q = i[0] + d[0] * (i[1] + d[1] * i[2]);
      for (let e = this.start[q]; e < this.start[q + 1]; e++) {
        const k = this.list[e];
        if (this.stamp[k] === tick) continue;
        this.stamp[k] = tick;
        this.load(k); const w = strike(V9, 0, ox, oy, oz, dx, dy, dz);
        if (w > 1e-5 && w < best) (best = w), (this.hit = k);
      }
      const a = nx[0] < nx[1] ? (nx[0] < nx[2] ? 0 : 2) : nx[1] < nx[2] ? 1 : 2;
      if (nx[a] > best || nx[a] > t1) return best;
      i[a] += s[a]; nx[a] += dt[a];
      if (i[a] < 0 || i[a] >= d[a]) return best;
    }
  }
}

const CELL = 12;
export class Collider {
  constructor(h, N, S) {
    this.h = h; this.N = N; this.S = S; this.half = ((N - 1) * S) / 2;
    this.G = Math.ceil((this.half * 2) / CELL) + 2;
    this.cells = Array.from({ length: this.G * this.G }, () => []);
    this.all = []; this.mark = new Uint32Array(0); this.tick = 0; this.movers = new Map();
  }
  slot(v) { return Math.min(this.G - 1, Math.max(0, Math.floor((v + this.half) / CELL) + 1)); }
  place(shape, x, y, z, yaw, s) { return { shape, x, y, z, yaw, s, sin: Math.sin(yaw), cos: Math.cos(yaw), r: shape.r * s, y0: y + shape.lo[1] * s, y1: y + shape.hi[1] * s }; }
  add(shape, x, y, z, yaw = 0, s = 1) {
    const q = this.place(shape, x, y, z, yaw, s); q.i = this.all.length; this.all.push(q);
    this.put(q);
    return q;
  }
  put(q) { for (let a = this.slot(q.x - q.r); a <= this.slot(q.x + q.r); a++) for (let b = this.slot(q.z - q.r); b <= this.slot(q.z + q.r); b++) this.cells[a * this.G + b].push(q); }
  // Only while a world is being made: something fixed is taken away, set lower, or given another shape
  remove(q) { for (let a = this.slot(q.x - q.r); a <= this.slot(q.x + q.r); a++) for (let b = this.slot(q.z - q.r); b <= this.slot(q.z + q.r); b++) { const l = this.cells[a * this.G + b], i = l.indexOf(q); if (i >= 0) l.splice(i, 1); } }
  lower(q, d) { q.y -= d; q.y0 -= d; q.y1 -= d; }
  reshape(q, shape, yaw = q.yaw) { this.remove(q); Object.assign(q, this.place(shape, q.x, q.y, q.z, yaw, q.s)); this.put(q); }
  // The same world with its own loose things in it. The still part is shared.
  fork() { const c = Object.assign(Object.create(Collider.prototype), this); c.movers = new Map(); c.mark = new Uint32Array(this.all.length); c.tick = 0; return c; }
  set(id, shape, x, y, z, yaw = 0, s = 1) { this.movers.set(id, this.place(shape, x, y, z, yaw, s)); }
  unset(id) { this.movers.delete(id); }
  // Two flat triangles per square, split the same way as the drawn ground.
  height(x, z) {
    const { h, N, S, half } = this; x = (x + half) / S; z = (z + half) / S;
    if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1) return -30;
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  slope(x, z) {
    const { h, N, S, half } = this; x = (x + half) / S; z = (z + half) / S;
    if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1) return [0, 1, 0];
    const i = Math.floor(x), j = Math.floor(z), k = j * N + i, low = x - i + z - j < 1, gx = (low ? h[k + 1] - h[k] : h[k + N + 1] - h[k + N]) / S, gz = (low ? h[k + N] - h[k] : h[k + N + 1] - h[k + 1]) / S, l = Math.sqrt(gx * gx + gz * gz + 1);
    return [-gx / l, 1 / l, -gz / l];
  }
  near(x, z, r, fn) {
    if (this.mark.length < this.all.length) this.mark = new Uint32Array(this.all.length + 64);
    const tick = ++this.tick;
    for (let a = this.slot(x - r); a <= this.slot(x + r); a++) for (let b = this.slot(z - r); b <= this.slot(z + r); b++) for (const q of this.cells[a * this.G + b]) if (this.mark[q.i] !== tick) (this.mark[q.i] = tick), fn(q);
    for (const q of this.movers.values()) fn(q);
  }
  sphere(cx, cy, cz, r, fn, land = true) {
    if (land) this.ground(cx, cy, cz, r, fn);
    this.near(cx, cz, r, (q) => {
      if (cy + r < q.y0 || cy - r > q.y1) return;
      const dx = cx - q.x, dz = cz - q.z, s = q.s;
      if (dx * dx + dz * dz > (q.r + r) ** 2) return;
      q.shape.sphere((dx * q.cos - dz * q.sin) / s, (cy - q.y) / s, (dx * q.sin + dz * q.cos) / s, r / s, (nx, ny, nz, depth, tag, py) => fn(nx * q.cos + nz * q.sin, ny, nz * q.cos - nx * q.sin, depth * s, tag, q.y + py * s));
    });
  }
  ground(cx, cy, cz, r, fn) {
    const top = this.height(cx, cz);
    if (cy <= top) { const [x, y, z] = this.slope(cx, cz); return fn(x, y, z, (top - cy) * y + r, 0, top); }
    if (cy - r * 6 > top) return;
    const { h, N, S, half } = this, i0 = Math.max(0, Math.floor((cx - r + half) / S)), i1 = Math.min(N - 2, Math.floor((cx + r + half) / S)), j0 = Math.max(0, Math.floor((cz - r + half) / S)), j1 = Math.min(N - 2, Math.floor((cz + r + half) / S));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let w = 0; w < 2; w++) {
      this.tri(i, j, w); closest(T, 0, cx, cy, cz);
      const dx = cx - Q[0], dy = cy - Q[1], dz = cz - Q[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < r && d > 1e-6) fn(dx / d, dy / d, dz / d, r - d, 0, Q[1]);
    }
  }
  tri(i, j, w) {
    const { h, N, S, half } = this, k = j * N + i, x = i * S - half, z = j * S - half;
    if (w) { T[0] = x + S; T[1] = h[k + N + 1]; T[2] = z + S; T[3] = x + S; T[4] = h[k + 1]; T[5] = z; T[6] = x; T[7] = h[k + N]; T[8] = z + S; }
    else { T[0] = x; T[1] = h[k]; T[2] = z; T[3] = x; T[4] = h[k + N]; T[5] = z + S; T[6] = x + S; T[7] = h[k + 1]; T[8] = z; }
  }
  touches(x, y, z, r) { let hit = false; this.sphere(x, y, z, r, () => (hit = true)); return hit; }
  // Nearest hit along a unit direction. The normal faces the ray origin.
  ray(ox, oy, oz, dx, dy, dz, max, land = true) {
    // A number that is not one would walk the grid for ever and freeze the page.
    if (!Number.isFinite(ox + oy + oz + dx + dy + dz + max)) return null;
    let best = max, n = null, tag = 0, back = false;
    if (land) { const d = this.shoot(ox, oy, oz, dx, dy, dz, max); if (d < best) (best = d), (n = this.slope(ox + dx * d, oz + dz * d)); }
    const seen = (q) => {
      const ax = q.x - ox, az = q.z - oz, l2 = dx * dx + dz * dz, u = l2 > 1e-9 ? Math.max(0, Math.min(best, (ax * dx + az * dz) / l2)) : 0;
      if ((ax - dx * u) ** 2 + (az - dz * u) ** 2 > q.r * q.r) return;
      if (Math.max(oy, oy + dy * best) < q.y0 || Math.min(oy, oy + dy * best) > q.y1) return;
      const s = q.s, x = -ax, z = -az, lx = dx * q.cos - dz * q.sin, lz = dx * q.sin + dz * q.cos, d = q.shape.ray((x * q.cos - z * q.sin) / s, (oy - q.y) / s, (x * q.sin + z * q.cos) / s, lx, dy, lz, best / s) * s;
      if (d >= best - 1e-6) return;
      q.shape.load(q.shape.hit); q.shape.face();
      const a = N3[0], b = N3[1], c = N3[2], f = (back = a * lx + b * dy + c * lz > 0) && !q.shape.solid ? -1 : 1; // the skin of solid rock keeps its own side, so that nothing beneath it can be taken for a ledge
      best = d; n = [(a * q.cos + c * q.sin) * f, b * f, (c * q.cos - a * q.sin) * f]; tag = q.shape.tags ? q.shape.tags[q.shape.hit] : 0;
    };
    if (max < CELL) this.near(ox + (dx * max) / 2, oz + (dz * max) / 2, (max * Math.hypot(dx, dz)) / 2 + 0.01, seen);
    else {
      if (this.mark.length < this.all.length) this.mark = new Uint32Array(this.all.length + 64);
      const tick = ++this.tick, G = this.G, H = this.half + CELL;
      let i = Math.floor((ox + H) / CELL), j = Math.floor((oz + H) / CELL);
      const sx = Math.sign(dx), sz = Math.sign(dz), tx = dx ? CELL / Math.abs(dx) : Infinity, tz = dz ? CELL / Math.abs(dz) : Infinity;
      let nx = dx ? ((i + (sx > 0 ? 1 : 0)) * CELL - H - ox) / dx : Infinity, nz = dz ? ((j + (sz > 0 ? 1 : 0)) * CELL - H - oz) / dz : Infinity;
      for (let g = 0; g < 400; g++) {
        if (i >= 0 && j >= 0 && i < G && j < G) for (const q of this.cells[i * G + j]) if (this.mark[q.i] !== tick) (this.mark[q.i] = tick), seen(q);
        if (Math.min(nx, nz) > best) break;
        if (nx < nz) (i += sx), (nx += tx); else (j += sz), (nz += tz);
      }
      for (const q of this.movers.values()) seen(q);
    }
    return n && { d: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx: n[0], ny: n[1], nz: n[2], tag, back };
  }
  // Distance to the land along a ray, or max.
  shoot(ox, oy, oz, dx, dy, dz, max) {
    const { h, N, S, half } = this;
    if (oy < this.height(ox, oz)) return dy > 0 ? max : 1e-4;
    let x = (ox + half) / S, z = (oz + half) / S, i = Math.floor(x), j = Math.floor(z);
    const sx = Math.sign(dx), sz = Math.sign(dz), tx = dx ? S / Math.abs(dx) : Infinity, tz = dz ? S / Math.abs(dz) : Infinity;
    let nx = dx ? ((i + (sx > 0 ? 1 : 0)) * S - half - ox) / dx : Infinity, nz = dz ? ((j + (sz > 0 ? 1 : 0)) * S - half - oz) / dz : Infinity, t = 0;
    while (t < max) {
      const e = Math.min(nx, nz, max);
      if (i >= 0 && j >= 0 && i < N - 1 && j < N - 1) {
        const k = j * N + i, low = Math.min(oy + dy * t, oy + dy * e);
        if (low <= Math.max(h[k], h[k + 1], h[k + N], h[k + N + 1])) for (let w = 0; w < 2; w++) { this.tri(i, j, w); const d = strike(T, 0, ox, oy, oz, dx, dy, dz); if (d >= 0 && d < max && d <= e + 0.01) return d; }
      } else if (dy >= 0) return max;
      t = e;
      if (nx < nz) (i += sx), (nx += tx); else (j += sz), (nz += tz);
      if (t === Infinity) break;
    }
    return max;
  }
  clear(ax, ay, az, bx, by, bz) { const x = bx - ax, y = by - ay, z = bz - az, l = Math.hypot(x, y, z); return l < 1e-4 || !this.ray(ax, ay, az, x / l, y / l, z / l, l - 0.02); }
}
const T = new Float32Array(9);
// Distance along a ray to one triangle, or -1.
export function strike(t, k, ox, oy, oz, dx, dy, dz) {
  const ax = t[k + 3] - t[k], ay = t[k + 4] - t[k + 1], az = t[k + 5] - t[k + 2], bx = t[k + 6] - t[k], by = t[k + 7] - t[k + 1], bz = t[k + 8] - t[k + 2],
    px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
  if (Math.abs(det) < 1e-9) return -1;
  const x = ox - t[k], y = oy - t[k + 1], z = oz - t[k + 2], u = (x * px + y * py + z * pz) / det;
  if (u < -1e-5 || u > 1.00001) return -1;
  const qx = y * az - z * ay, qy = z * ax - x * az, qz = x * ay - y * ax, v = (dx * qx + dy * qy + dz * qz) / det;
  return v < -1e-5 || u + v > 1.00001 ? -1 : (bx * qx + by * qy + bz * qz) / det;
}
// Ericson, Real-Time Collision Detection 5.1.5, writing into Q.
function closest(t, k, px, py, pz) {
  const ax = t[k], ay = t[k + 1], az = t[k + 2], abx = t[k + 3] - ax, aby = t[k + 4] - ay, abz = t[k + 5] - az, acx = t[k + 6] - ax, acy = t[k + 7] - ay, acz = t[k + 8] - az;
  const set = (v, w) => { Q[0] = ax + abx * v + acx * w; Q[1] = ay + aby * v + acy * w; Q[2] = az + abz * v + acz * w; };
  const apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return set(0, 0);
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1 / (d1 - d3), 0);
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return set(1 - w, w); }
  const s = 1 / (va + vb + vc);
  set(vb * s, vc * s);
}
