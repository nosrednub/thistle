// Collision against the exact triangles the renderer draws. Pure JS: the browser,
// the server and the tests all use this file.
export const TAG = { NORMAL: 0, SLICK: 1, BOUNCE: 2 };
const HALF = 64,
  CELL = 2,
  N = (HALF * 2) / CELL;
const cellOf = (v) => Math.min(N - 1, Math.max(0, Math.floor((v + HALF) / CELL)));

export class Collider {
  constructor(tris, tags) {
    const count = tris.length / 9;
    this.t = tris;
    this.tags = tags;
    this.n = new Float32Array(count * 3);
    this.lo = new Float32Array(count);
    this.hi = new Float32Array(count);
    this.stamp = new Uint32Array(count);
    this.tick = 0;
    this.cells = Array.from({ length: N * N }, () => []);
    for (let i = 0; i < count; i++) {
      const k = i * 9,
        ax = tris[k], ay = tris[k + 1], az = tris[k + 2],
        ux = tris[k + 3] - ax, uy = tris[k + 4] - ay, uz = tris[k + 5] - az,
        vx = tris[k + 6] - ax, vy = tris[k + 7] - ay, vz = tris[k + 8] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx,
        l = Math.hypot(nx, ny, nz);
      if (l < 1e-9) continue;
      this.n.set([nx / l, ny / l, nz / l], i * 3);
      this.lo[i] = Math.min(ay, ay + uy, ay + vy);
      this.hi[i] = Math.max(ay, ay + uy, ay + vy);
      const x0 = cellOf(Math.min(ax, ax + ux, ax + vx)), x1 = cellOf(Math.max(ax, ax + ux, ax + vx)),
        z0 = cellOf(Math.min(az, az + uz, az + vz)), z1 = cellOf(Math.max(az, az + uz, az + vz));
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) this.cells[x * N + z].push(i);
    }
  }

  // The same world with its own set of movable things in it. The still part is shared.
  fork() {
    const c = Object.assign(Object.create(Collider.prototype), this);
    c.stamp = new Uint32Array(this.stamp.length);
    c.tick = 0;
    c.movers = new Map();
    return c;
  }
  // Put a loose solid thing at a place, given its triangles there.
  set(id, tris, x, y, z, r) {
    const n = new Float32Array(tris.length / 3);
    for (let k = 0; k < tris.length; k += 9) {
      const ux = tris[k + 3] - tris[k], uy = tris[k + 4] - tris[k + 1], uz = tris[k + 5] - tris[k + 2], vx = tris[k + 6] - tris[k], vy = tris[k + 7] - tris[k + 1], vz = tris[k + 8] - tris[k + 2],
        a = uy * vz - uz * vy, b = uz * vx - ux * vz, c = ux * vy - uy * vx, l = Math.hypot(a, b, c) || 1;
      n.set([a / l, b / l, c / l], k / 3);
    }
    this.movers.set(id, { t: tris, n, x, y, z, r });
  }
  unset(id) {
    this.movers.delete(id);
  }

  // Visit every triangle whose closest point is within r of c. fn(nx,ny,nz,depth,tag,py)
  sphere(cx, cy, cz, r, fn) {
    const t = this.t, tick = ++this.tick;
    const x0 = cellOf(cx - r), x1 = cellOf(cx + r), z0 = cellOf(cz - r), z1 = cellOf(cz + r);
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++)
        for (const i of this.cells[x * N + z]) {
          if (this.stamp[i] === tick) continue;
          this.stamp[i] = tick;
          if (this.lo[i] > cy + r || this.hi[i] < cy - r) continue;
          const k = i * 9, n = i * 3;
          const plane = (cx - t[k]) * this.n[n] + (cy - t[k + 1]) * this.n[n + 1] + (cz - t[k + 2]) * this.n[n + 2];
          if (plane > r || plane < -r) continue;
          closest(t, k, cx, cy, cz);
          const dx = cx - Q[0], dy = cy - Q[1], dz = cz - Q[2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= r * r) continue;
          const d = Math.sqrt(d2);
          if (d < 1e-6) {
            const s = plane < 0 ? -1 : 1;
            fn(this.n[n] * s, this.n[n + 1] * s, this.n[n + 2] * s, r, this.tags[i], Q[1]);
          } else fn(dx / d, dy / d, dz / d, r - d, this.tags[i], Q[1]);
        }
    if (this.movers) for (const m of this.movers.values()) {
      if ((cx - m.x) ** 2 + (cy - m.y) ** 2 + (cz - m.z) ** 2 > (r + m.r) ** 2) continue;
      for (let k = 0; k < m.t.length; k += 9) {
        closest(m.t, k, cx, cy, cz);
        const dx = cx - Q[0], dy = cy - Q[1], dz = cz - Q[2], d = Math.hypot(dx, dy, dz);
        if (d < r && d > 1e-6) fn(dx / d, dy / d, dz / d, r - d, TAG.NORMAL, Q[1]);
      }
    }
  }

  touches(cx, cy, cz, r) {
    let hit = false;
    this.sphere(cx, cy, cz, r, () => (hit = true));
    return hit;
  }

  // Nearest hit along a unit direction. The normal faces the ray origin.
  ray(ox, oy, oz, dx, dy, dz, max) {
    const t = this.t, tick = ++this.tick;
    let best = max, hit = -1;
    let x = Math.floor((ox + HALF) / CELL), z = Math.floor((oz + HALF) / CELL);
    const sx = Math.sign(dx), sz = Math.sign(dz),
      tx = dx ? CELL / Math.abs(dx) : Infinity, tz = dz ? CELL / Math.abs(dz) : Infinity;
    let nx = dx ? ((x + (sx > 0)) * CELL - HALF - ox) / dx : Infinity,
      nz = dz ? ((z + (sz > 0)) * CELL - HALF - oz) / dz : Infinity;
    for (let guard = 0; guard < 300; guard++) {
      if (x >= 0 && z >= 0 && x < N && z < N)
        for (const i of this.cells[x * N + z]) {
          if (this.stamp[i] === tick) continue;
          this.stamp[i] = tick;
          const k = i * 9;
          const e1x = t[k + 3] - t[k], e1y = t[k + 4] - t[k + 1], e1z = t[k + 5] - t[k + 2],
            e2x = t[k + 6] - t[k], e2y = t[k + 7] - t[k + 1], e2z = t[k + 8] - t[k + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x,
            det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-9) continue;
          const inv = 1 / det, sxx = ox - t[k], sy = oy - t[k + 1], szz = oz - t[k + 2],
            u = (sxx * px + sy * py + szz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = sy * e1z - szz * e1y, qy = szz * e1x - sxx * e1z, qz = sxx * e1y - sy * e1x,
            v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (d > 1e-5 && d < best) {
            best = d;
            hit = i;
          }
        }
      const next = Math.min(nx, nz);
      if (next > best) break;
      if (nx < nz) (x += sx), (nx += tx);
      else (z += sz), (nz += tz);
    }
    let loose = null;
    if (this.movers) for (const m of this.movers.values()) {
      const ax = m.x - ox, ay = m.y - oy, az = m.z - oz, u = Math.max(0, Math.min(best, ax * dx + ay * dy + az * dz));
      if ((ax - dx * u) ** 2 + (ay - dy * u) ** 2 + (az - dz * u) ** 2 > m.r * m.r) continue;
      for (let k = 0; k < m.t.length; k += 9) {
        const d = strike(m.t, k, ox, oy, oz, dx, dy, dz);
        if (d > 1e-5 && d < best) (best = d), (loose = [m.n, k / 3]);
      }
    }
    if (loose) {
      const [q, i] = loose, s = q[i] * dx + q[i + 1] * dy + q[i + 2] * dz > 0 ? -1 : 1;
      return { d: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, nx: q[i] * s, ny: q[i + 1] * s, nz: q[i + 2] * s, tag: TAG.NORMAL };
    }
    if (hit < 0) return null;
    const n = hit * 3, s = this.n[n] * dx + this.n[n + 1] * dy + this.n[n + 2] * dz > 0 ? -1 : 1;
    return {
      d: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best,
      nx: this.n[n] * s, ny: this.n[n + 1] * s, nz: this.n[n + 2] * s, tag: this.tags[hit],
    };
  }

  clear(ax, ay, az, bx, by, bz) {
    const x = bx - ax, y = by - ay, z = bz - az, l = Math.hypot(x, y, z);
    return l < 1e-4 || !this.ray(ax, ay, az, x / l, y / l, z / l, l - 0.02);
  }
}

// Distance along a ray to one triangle, or -1.
function strike(t, k, ox, oy, oz, dx, dy, dz) {
  const ax = t[k + 3] - t[k], ay = t[k + 4] - t[k + 1], az = t[k + 5] - t[k + 2], bx = t[k + 6] - t[k], by = t[k + 7] - t[k + 1], bz = t[k + 8] - t[k + 2],
    px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
  if (Math.abs(det) < 1e-9) return -1;
  const x = ox - t[k], y = oy - t[k + 1], z = oz - t[k + 2], u = (x * px + y * py + z * pz) / det;
  if (u < 0 || u > 1) return -1;
  const qx = y * az - z * ay, qy = z * ax - x * az, qz = x * ay - y * ax, v = (dx * qx + dy * qy + dz * qz) / det;
  return v < 0 || u + v > 1 ? -1 : (bx * qx + by * qy + bz * qz) / det;
}

// Ericson, Real-Time Collision Detection 5.1.5, writing into Q.
const Q = [0, 0, 0];
function closest(t, k, px, py, pz) {
  const ax = t[k], ay = t[k + 1], az = t[k + 2],
    abx = t[k + 3] - ax, aby = t[k + 4] - ay, abz = t[k + 5] - az,
    acx = t[k + 6] - ax, acy = t[k + 7] - ay, acz = t[k + 8] - az;
  const set = (v, w) => {
    Q[0] = ax + abx * v + acx * w;
    Q[1] = ay + aby * v + acy * w;
    Q[2] = az + abz * v + acz * w;
  };
  const apx = px - ax, apy = py - ay, apz = pz - az,
    d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return set(0, 0);
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz,
    d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return set(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1 / (d1 - d3), 0);
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz,
    d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return set(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + d5 - d6);
    return set(1 - w, w);
  }
  const s = 1 / (va + vb + vc);
  set(vb * s, vc * s);
}
