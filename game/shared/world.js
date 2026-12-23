// Seed -> arena. Everything a player can see and touch comes out of one builder, so
// drawing, collision, line of sight, hiding spots and ziplines can never disagree.
import { Collider, TAG } from "./collide.js";
import { createBody, step, fits, DT } from "./controller.js";

export const VERSION = 3;
export const RADIUS = 42;

export function stream(...key) {
  let h = 2166136261;
  for (const c of key.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next();
  return { next, range: (a, b) => a + (b - a) * next(), int: (n) => Math.floor(next() * n), pick: (a) => a[Math.floor(next() * a.length)] };
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => ((v = clamp((v - a) / (b - a))), v * v * (3 - 2 * v));
const mix = (a, b, t) => a + (b - a) * t;
const tint = (c, k) => c.map((v) => clamp(v * k));
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2);

function noise(seed) {
  const r = stream(seed, "noise"), P = Array.from({ length: 256 }, () => r.next()), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i; i--) {
    const j = r.int(i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  const v = (x, y, z) => P[p[(p[(p[x & 255] + y) & 255] + z) & 255]];
  return (x, y, z = 0) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t),
      u = f(x - i), w = f(y - j), q = f(z - k);
    const layer = (n) => mix(mix(v(i, j, n), v(i + 1, j, n), u), mix(v(i, j + 1, n), v(i + 1, j + 1, n), u), w);
    return mix(layer(k), layer(k + 1), q) * 2 - 1;
  };
}

// A theme colours the light, leaves and air, and leans the mix of landmarks.
const THEMES = [
  { name: "Emberwood", leaf: [0xd87824, 0xf0a63a, 0xa74722, 0xb99c37], grass: 0x7e8a35, stone: 0xb9a88c, sky: [0x8fb4c4, 0xffe2b4], fog: 0xf2cf9a, sun: 0xffd08a, power: 4.2, fill: 0.95, more: ["tree", "ruins"] },
  { name: "Mosswood", leaf: [0x648747, 0x8ea631, 0x4f7d35, 0xb2b03c], grass: 0x5f8a34, stone: 0xb0a98e, sky: [0x86bccb, 0xf6efc4], fog: 0xdfe2b0, sun: 0xffe6a8, power: 4.2, fill: 1, more: ["tree", "log"] },
  { name: "Blossom Vale", leaf: [0xd8788f, 0xf0b2b4, 0xb75576, 0xf6d3c8], grass: 0x74994a, stone: 0xc2b3a4, sky: [0x8fa8dc, 0xffd9d6], fog: 0xf4cfc6, sun: 0xffdfb8, power: 4.1, fill: 1.05, more: ["ruins", "acorn"] },
  { name: "Gloamwood", leaf: [0x2f6f78, 0x3f9088, 0x57508f, 0x2a5668], grass: 0x35705f, stone: 0x7f8c94, sky: [0x18243f, 0x3f6f80], fog: 0x27505f, sun: 0x9fd4ff, power: 2.3, fill: 1.6, night: true, more: ["grove", "rocks"] },
  { name: "Lantern Hollow", leaf: [0x6a4a86, 0x8d5b8c, 0xc57a5a, 0x46507e], grass: 0x5c6a48, stone: 0x988a8c, sky: [0x3a3566, 0xf09a72], fog: 0x9a6a78, sun: 0xffa878, power: 2.7, fill: 1.2, night: true, more: ["house", "acorn"] },
];
const NAMES = [["Whisper", "Amber", "Thistle", "Hollow", "Moon", "Bramble", "Fern", "Ember", "Willow", "Silver", "Honey", "Raven", "Clover", "Mist", "Starling", "Juniper"], ["glen", "deep", "root", "watch", "mere", "wick", "fall", "reach", "burrow", "moor", "hearth", "crossing", "gate", "song"]];
export function newSeed(rng = Math.random) {
  const at = (a) => a[Math.floor(rng() * a.length)];
  return `${at(NAMES[0])}${at(NAMES[1])} ${Math.floor(rng() * 900) + 100}`;
}
let STONE = hex(0xc2b18f); const WOOD = hex(0x8a5a35), BARK = hex(0x7a5138), DIRT = hex(0x7d6a50), ROCK = hex(0x9a8d7c), TILE = hex(0x2f8c94), ROPE = hex(0xc9a870);

class Builder {
  constructor() {
    this.mats = {};
    this.solid = [];
    this.tags = [];
    this.at(0, 0, 0, 0);
  }
  at(x, y, z, yaw) {
    this.o = [x, y, z];
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.yaw = yaw;
  }
  p(x, y, z) {
    return [this.o[0] + x * this.c + z * this.s, this.o[1] + y, this.o[2] - x * this.s + z * this.c];
  }
  tri(a, b, c, mat, col, tag = 0, solid = true) {
    const m = (this.mats[mat] ||= { pos: [], col: [] });
    m.pos.push(...a, ...b, ...c);
    if (Array.isArray(col[0])) m.col.push(...col[0], ...col[1], ...col[2]);
    else m.col.push(...col, ...col, ...col);
    if (solid) {
      this.solid.push(...a, ...b, ...c);
      this.tags.push(tag);
    }
  }
  quad(a, b, c, d, mat, col, tag, solid) {
    this.tri(a, b, c, mat, col, tag, solid);
    this.tri(a, c, d, mat, col, tag, solid);
  }
  // Axis-aligned box in the local frame, from min to max corner.
  box(x0, y0, z0, x1, y1, z1, mat, col, tag, solid) {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01 || z1 - z0 < 0.01) return;
    const v = (i) => this.p(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0);
    for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]])
      this.quad(v(a), v(b), v(c), v(d), mat, col, tag, solid);
  }
  // Rings of points -> skin. keep(ring, segment) can leave holes.
  skin(rings, mat, col, { keep, tag, solid, flip } = {}) {
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0, n = rings[i].length; j < n; j++) {
        if (keep && !keep(i, j)) continue;
        const k = (j + 1) % n, q = [rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]];
        if (flip) q.reverse();
        this.quad(...q, mat, typeof col === "function" ? col(i, j) : col, tag, solid);
      }
  }
  tube(path, radii, sides, mat, col, opt = {}) {
    const rings = path.map((p, i) => {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
      let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(...d) || 1;
      d = d.map((v) => v / l);
      const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      const m = Math.hypot(...u);
      u = u.map((v) => v / m);
      const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      return Array.from({ length: sides }, (_, j) => {
        const t = (j / sides) * Math.PI * 2, r = radii[i];
        return this.p(...[0, 1, 2].map((k) => p[k] + (u[k] * Math.cos(t) + w[k] * Math.sin(t)) * r));
      });
    });
    this.skin(rings, mat, col, { flip: true, ...opt });
    if (opt.caps !== false)
      for (const [ring, c] of [[rings[0], path[0]], [rings.at(-1), path.at(-1)]])
        for (let j = 0; j < sides; j++) this.tri(this.p(...c), ring[j], ring[(j + 1) % sides], mat, col, opt.tag, opt.solid);
  }
  blob(x, y, z, r, squash, n3, mat, col, { rough = 0.28, seg = 12, solid = true, tag = 0, freq = 0.9 } = {}) {
    const rows = Math.ceil(seg * 0.6), rings = [];
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows) * Math.PI, ring = [];
      for (let j = 0; j < seg; j++) {
        const b = (j / seg) * Math.PI * 2, dx = Math.sin(a) * Math.cos(b), dy = Math.cos(a), dz = Math.sin(a) * Math.sin(b),
          k = r * (1 + rough * n3(dx * freq + x * 1.7 + 40, dy * freq + y + 40, dz * freq + z * 1.7 + 40));
        ring.push(this.p(x + dx * k, y + dy * k * squash, z + dz * k));
      }
      rings.push(ring);
    }
    this.skin(rings, mat, (i) => tint(col, mix(1.16, 0.72, i / rows)), { solid, tag, flip: true });
  }
  // A stone block from four corners in the x-y plane, pushed through z.
  prism(q, z0, z1, mat, col) {
    const f = q.map(([x, y]) => this.p(x, y, z0)), k = q.map(([x, y]) => this.p(x, y, z1));
    this.quad(k[0], k[1], k[2], k[3], mat, col);
    this.quad(f[3], f[2], f[1], f[0], mat, col);
    for (let i = 0; i < 4; i++) this.quad(f[i], f[(i + 1) % 4], k[(i + 1) % 4], k[i], mat, col);
  }
  crystal(x, y, z, h, r, lean, turn, col) {
    const top = [x + Math.cos(turn) * lean * h, y + h, z + Math.sin(turn) * lean * h], ring = (t, q) => Array.from({ length: 6 }, (_, j) => {
      const a = (j / 6) * 6.2832 + turn;
      return this.p(mix(x, top[0], t) + Math.cos(a) * q, mix(y, top[1], t), mix(z, top[2], t) + Math.sin(a) * q);
    });
    this.skin([ring(-0.1, r * 0.7), ring(0.62, r), ring(1, 0.01)], "crystal", (i, j) => tint(col, 0.75 + (j % 3) * 0.22), { flip: false });
  }
}

const SIZE = { hub: 6.5, tower: 9, tree: 6.8, house: 7.5, rocks: 6.4, log: 4.5, pond: 7, ruins: 7, acorn: 3, grove: 5, owl: 4 };
const LANDS = ["terraces", "river", "hills", "bowl"];

// The recipe: how many of each landmark this world gets, then where they land.
function plan(seed, theme, land, course) {
  const r = stream(seed, "sites"), sites = [{ id: "hub0", kind: "hub", x: 0, z: 0, yaw: 0 }];
  const count = { tower: 0, house: r.int(3), ruins: r.int(3), pond: land === "river" || r.next() < 0.3 ? 0 : 1, tree: 2 + r.int(3), rocks: 1 + r.int(3), grove: r.int(2), owl: r.int(2), acorn: r.int(3), log: 1 + r.int(3) };
  // One idea leads each world: a village, a lost city, a mushroom forest, a boulder field...
  const lead = r.pick([{ house: 3, tower: 1 }, { ruins: 4, owl: 1 }, { grove: 4 }, { rocks: 5 }, { tree: 6 }, { acorn: 7 }, { owl: 3, tower: 1 }, { tower: 1 }]);
  for (const [k, n] of Object.entries(lead)) count[k] = Math.max(n, count[k]);
  for (const k of theme.more) count[k]++;
  while (Object.values(count).reduce((a, b) => a + b) < 16) count[r.pick(["tree", "rocks", "log", "acorn", "ruins", "house"])]++;
  for (const [kind, n] of Object.entries(count))
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 500; k++) {
        const a = r.next() * Math.PI * 2, d = Math.sqrt(r.next()) * (RADIUS - 2 - SIZE[kind]), x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (course(x, z) < SIZE[kind] + 2.2 || sites.some((s) => Math.hypot(s.x - x, s.z - z) < (SIZE[s.kind] + SIZE[kind]) * (k < 300 ? 1 : 0.88))) continue;
        sites.push({ id: kind + i, kind, x, z, yaw: r.next() * Math.PI * 2 });
        break;
      }
  return sites;
}

// Some draws come out thin: too few hiding places, or nothing strung between the heights.
// Those are grown again from the same name, so a seed always means the same finished world.
export function makeWorld(seed) {
  seed = String(seed);
  let w;
  for (let k = 0; k < 6; k++) {
    w = grow(k ? `${seed}~${k}` : seed);
    if (w.zips.length + w.bridges >= 2 && w.spots.length >= 55 && w.motes.length >= 4 && w.lanterns.length === 8) break;
  }
  return Object.assign(w, { seed });
}
// Walk outwards from a sheltered spot in rabbit-sized steps. False if it is sealed in.
function wayOut(col, s) {
  const S = 0.34, at = (v) => Math.round(v / S), key = (i, j, k) => (i + 200) * 160000 + (j + 200) * 400 + k + 200, seen = new Set(), q = [];
  const x0 = at(s.x), y0 = at(s.y + 0.4), z0 = at(s.z), visit = (i, j, k) => {
    const id = key(i, j, k);
    if (seen.has(id)) return;
    seen.add(id);
    if (!col.touches(i * S, j * S, k * S, 0.281) && col.touches(i * S, j * S, k * S, 1.15)) q.push([i, j, k]);
  };
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) visit(x0 + i, y0 + j, z0 + k);
  while (q.length && seen.size < 60000) {
    const [i, j, k] = q.pop();
    if (Math.hypot(i - x0, k - z0) * S > 9) return true;
    for (const [a, b, c] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]) visit(i + a, j + b, k + c);
  }
  return false;
}

function grow(seed) {
  const n3 = noise(seed), b = new Builder(), form = stream(seed, "form"), mood = THEMES[form.int(THEMES.length)], land = LANDS[form.int(LANDS.length)];
  // Distance from the middle of the river, if this land has one.
  const flow = form.next() * 6.28, bend = form.range(5, 9), off = form.range(14, 19) * (form.next() < 0.5 ? 1 : -1), phase = form.next() * 6;
  const course = (x, z) => {
    if (land !== "river") return 99;
    const u = x * Math.cos(flow) + z * Math.sin(flow), v = -x * Math.sin(flow) + z * Math.cos(flow);
    return Math.abs(v - off - Math.sin(u * 0.1 + phase) * bend);
  };
  const sites = plan(seed, mood, land, course);
  // About half of all worlds bend one rule.
  const tr = stream(seed, "twist"), twist = tr.next() < 0.5 ? null : tr.pick(["Fog", "Full pockets", "Leaf fall"]);
  STONE = hex(mood.stone);
  const foliage = [], lamps = [], motes = [], spots = [], zips = [], leaves = [], bushes = [], props = [], anchors = [], blockers = [];
  const leafCols = mood.leaf.map(hex), GRASS = hex(mood.grass);

  // --- Ground: terraces, flattened where something is built -----------------------
  const raw = (x, z) => {
    const wide = n3(x * 0.035 + 9, z * 0.035 + 5), mid = n3(x * 0.09, z * 0.09, 3), fine = n3(x * 0.3, z * 0.3, 7) * 0.16;
    const shelf = (v, h) => {
      const t = v / h, f = Math.floor(t);
      return (f + smooth(0.62, 0.98, t - f)) * h;
    };
    if (land === "hills") return 5 + wide * 4.6 + mid * 1.9 + fine;
    if (land === "bowl") return shelf(Math.hypot(x, z) * 0.2 + wide * 3.2 + mid * 0.8 + 1, 2.4) + fine;
    if (land === "river") return mix(-1.5, 3.4 + wide * 1.7 + mid * 0.7 + fine, smooth(2.9, 5.6, course(x, z) + mid * 0.7));
    return shelf(wide * 5.2 + mid * 1.4 + 4, 2.8) + fine;
  };
  for (const s of sites) {
    s.r = SIZE[s.kind];
    s.y = Math.round(raw(s.x, s.z) * 2) / 2;
  }
  const pond = sites.find((s) => s.kind === "pond");
  // Water sits at or below its neighbours, so its bank never buries them.
  if (pond) for (const s of sites) if (s !== pond && Math.hypot(s.x - pond.x, s.z - pond.z) < pond.r + s.r + 5.5) pond.y = Math.min(pond.y, s.y);
  const height = (x, z) => {
    let y = raw(x, z);
    for (const s of sites) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r + 2.6) y = mix(s.y, y, smooth(s.r - 1, s.r + 2.4, d));
    }
    // The bank always stands a little above the water, even on a hillside.
    if (pond) y = Math.max(y, pond.y - 0.05 - 7 * smooth(pond.r + 0.7, pond.r + 5, Math.hypot(x - pond.x, z - pond.z)));
    if (pond) y -= 3.3 * smooth(pond.r - 0.6, pond.r - 3.4, Math.hypot(x - pond.x, z - pond.z));
    // A rim you cannot climb, low enough to leave plenty of sky.
    const out = Math.hypot(x, z) - RADIUS;
    return out > 0 ? y + (7.5 + n3(x * 0.16, z * 0.16, 41) * 5) * smooth(0, 4.2, out) + Math.max(0, out - 4) * 0.5 : y;
  };
  const waterY = land === "river" ? 0.6 : pond ? pond.y - 0.35 : -99;
  const water = (x, z) => (course(x, z) < 6 || (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r) ? waterY : -99);
  const trail = (x, z) => {
    let best = 9;
    for (const s of sites) {
      const l = s.x * s.x + s.z * s.z || 1, u = clamp((x * s.x + z * s.z) / l);
      best = Math.min(best, Math.hypot(x - s.x * u, z - s.z * u));
    }
    // Paths thin out as they meet, so grass and flowers can grow in the middle clearing.
    const wide = mix(0.45, 1, smooth(2, 10, Math.hypot(x, z)));
    return smooth(1.7, 0.7, best / wide + n3(x * 0.4, z * 0.4, 11) * 0.6);
  };
  const G = 52, ground = [];
  for (let i = -G; i <= G; i++) for (let j = -G; j <= G; j++) {
    const x = i + (Math.abs(i) < G ? n3(i * 0.9, j * 0.9, 21) * 0.28 : 0), z = j + (Math.abs(j) < G ? n3(i * 0.9, j * 0.9, 27) * 0.28 : 0);
    ground.push([x, height(x, z), z]);
  }
  const W = 2 * G + 1;
  const groundTri = (p, q, s) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2],
      nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, steep = 1 - Math.abs(ny) / Math.hypot(nx, ny, nz),
      rim = Math.hypot(p[0], p[2]) > RADIUS + 0.4;
    const col = [p, q, s].map((v) => {
      const lawn = tint(blend(tint(GRASS, 0.86), DIRT, trail(v[0], v[2]) * 0.85), 1 + 0.22 * n3(v[0] * 0.21, v[2] * 0.21, 31));
      return lawn;
    });
    b.tri(p, q, s, "ground", col, rim && steep > 0.25 ? TAG.SLICK : 0);
  };
  for (let i = 0; i < W - 1; i++) for (let j = 0; j < W - 1; j++) {
    const a = ground[i * W + j], c = ground[(i + 1) * W + j], d = ground[(i + 1) * W + j + 1], e = ground[i * W + j + 1];
    if (Math.min(Math.hypot(a[0], a[2]), Math.hypot(d[0], d[2])) > RADIUS + 7) continue;
    groundTri(a, e, d);
    groundTri(a, d, c);
  }

  const spot = (site, kind, x, y, z, low = false) => {
    const [wx, wy, wz] = b.p(x, y, z);
    spots.push({ id: `${site.id}.${kind}${spots.filter((s) => s.id.startsWith(site.id + "." + kind)).length}`, kind, x: wx, y: wy, z: wz, low });
  };
  const prop = (kind, x, y, z, r) => {
    const [wx, wy, wz] = b.p(x, y, z);
    props.push({ kind, x: wx, y: wy, z: wz, yaw: r.next() * 6.28 });
  };
  const leaf = (x, y, z) => {
    const [wx, wy, wz] = b.p(x, y, z);
    leaves.push({ x: wx, y: wy, z: wz });
  };

  // Leaves are described as soft clumps. The page draws them; nothing collides with them.
  const puff = (x, y, z, r, c, kind = "leaf") => {
    const [wx, wy, wz] = b.p(x, y, z);
    foliage.push({ x: wx, y: wy, z: wz, r, c, kind });
  };
  const lamp = (x, y, z, c, power = 1) => {
    const [wx, wy, wz] = b.p(x, y, z);
    lamps.push({ x: wx, y: wy, z: wz, c, power });
  };
  const mote = (x, y, z) => {
    const [wx, wy, wz] = b.p(x, y, z);
    motes.push({ x: wx, y: wy, z: wz });
  };
  const GLOW = [0x57e0e8, 0x7fb4ff, 0xc08cff];
  function crystals(r, x, z, n, size, y = 0) {
    const c = r.pick(GLOW);
    for (let k = 0; k < n; k++) {
      const a = r.next() * 6.28, d = k ? r.range(0.25, 0.75) * size : 0, h = size * (k ? r.range(0.5, 1) : 1.7);
      b.crystal(x + Math.cos(a) * d, y - 0.1, z + Math.sin(a) * d, h, h * 0.17, k ? r.range(0.15, 0.6) : 0.08, a, hex(c));
    }
    lamp(x, y + size * 0.9, z, c, 0.8);
  }

  // --- Buildings: real rooms, stairs, a crawl space, a roof -----------------------
  function building(site, w, floors, roof) {
    const r = stream(seed, site.id), H = 3.4, B = 1.24, T = 0.42;
    b.at(site.x, site.y, site.z, site.yaw);
    const stone = () => tint(STONE, r.range(0.86, 1.1));
    // Each side is drawn in its own frame: u runs along the wall, wall sits at -w.
    const side = (k, fn) => {
      b.at(site.x, site.y, site.z, site.yaw + (k * Math.PI) / 2);
      fn();
      b.at(site.x, site.y, site.z, site.yaw);
    };
    const door = r.int(4), crawl = (door + 1 + r.int(3)) % 4, other = [0, 1, 2, 3].find((q) => q !== door && q !== crawl), ivy = (door + 2) % 4; // two ways in, two ways out
    const wall = (y0, y1, holes, tag, mat = "stone") => {
      const xs = holes.sort((a, c) => a[0] - c[0]);
      let x = -w;
      for (const [h0, h1, v0, v1] of xs) {
        b.box(x, y0, -w, h0, y1, -w + T, mat, stone(), tag);
        b.box(h0, y0, -w, h1, v0, -w + T, mat, stone(), tag);
        b.box(h0, v1, -w, h1, y1, -w + T, mat, stone(), tag);
        x = h1;
      }
      b.box(x, y0, -w, w, y1, -w + T, mat, stone(), tag);
    };
    for (let k = 0; k < 4; k++)
      side(k, () => {
        const c = r.range(-0.4, 0.4) * w;
        wall(-0.6, B, (k === crawl || k === other) ? [[c - 0.65, c + 0.65, -0.05, 1.08]] : []);
        if (k === door) for (let i = 0; i < 4; i++) b.box(-1.1, -0.4, -w - 1.6 + i * 0.4, 1.1, 0.31 * (i + 1) - 0.02, -w, "stone", stone());
        for (let f = 0; f < floors; f++) {
          const y = B + f * H, holes = [];
          if (!f && k === door) holes.push([-0.75, 0.75, y, y + 2.2]);
          else {
            const n = w > 3.6 ? 2 : 1;
            for (let i = 0; i < n; i++) if (r.next() < 0.8) {
              const m = n === 1 ? r.range(-1, 1) : (i ? 1 : -1) * w * 0.45;
              holes.push([m - 0.55, m + 0.55, y + 0.95, y + 2.15]);
            }
          }
          wall(y, y + H, holes);
        }
        // Glazed tile cannot be gripped. It rings the tall building except on the ivy side.
        if (floors > 2 && k !== ivy) {
          const y = B + H - 0.45;
          b.box(-w - 0.08, y, -w - 0.09, w + 0.08, y + 1.05, -w + 0.02, "tile", tint(TILE, r.range(0.9, 1.1)), TAG.SLICK);
        }
        if (k === ivy)
          for (let i = 0; i < floors * 13; i++)
            puff(r.range(-0.75, 0.75) * w * 0.8, r.range(0, B + floors * H), -w - 0.05, r.range(0.3, 0.6), tint(hex(0x5c8a34), r.range(0.8, 1.25)), "ivy");
        // Dressed corners, a string course and sills give the walls weight and paws an edge.
        for (let y = -0.3; y < B + floors * H - 0.5; y += 0.92) b.box(-w - 0.09, y, -w - 0.09, -w + (Math.round(y / 0.92) % 2 ? 0.62 : 0.4), y + 0.8, -w + 0.02, "stone", tint(stone(), 1.12));
        if (k !== door) b.box(-w - 0.05, B - 0.06, -w - 0.13, w + 0.05, B + 0.14, -w + 0.02, "stone", tint(stone(), 1.12));
      });
    // Floors with a stairwell that alternates sides
    const i = w - T;
    for (let f = 0; f <= floors; f++) {
      const y = B + f * H, open = f > 0 && (f < floors || roof === "deck"), z0 = f % 2 ? -i : i - 1.35, z1 = z0 + 1.35;
      if (f === floors && roof !== "deck") break;
      const plank = tint(WOOD, 1.1), slab = (x0, a, x1, c) => b.box(x0, y - 0.18, a, x1, y, c, f ? "wood" : "stone", f ? plank : stone());
      if (!open) slab(-i, -i, i, i);
      else {
        const hx = -i + 3.5;
        slab(-i, -i, i, z0);
        slab(-i, z1, i, i);
        slab(hx, z0, i, z1);
        // Stairs below this opening
        const n = 14, run = Math.min(2 * i - 0.9, 4.6) / n, broken = floors > 2 && f === floors ? 5 + r.int(4) : -1;
        for (let q = 0; q < n; q++) {
          if (q >= broken && broken > 0 && q < broken + 4) continue;
          const x1 = -i + (n - q) * run, top = y - H + ((q + 1) * H) / n;
          b.box(x1 - run - 0.05, top - 0.3, z0 + 0.05, x1, top, z1 - 0.05, "wood", tint(WOOD, r.range(0.85, 1.1)));
        }
      }
    }
    const top = B + floors * H;
    if (roof === "deck") {
      for (let k = 0; k < 4; k++) side(k, () => {
        for (let q = 0; q < 5; q++) if (r.next() < 0.82) {
          const x = -w + (q * 2 * w) / 5;
          b.box(x + 0.12, top, -w, x + (2 * w) / 5 - 0.12, top + r.range(0.7, 1.15), -w + T, "stone", stone());
        }
      });
      spot(site, "roof", i - 0.6, top + 0.05, i - 0.7, true);
      leaf(0, top + 0.8, 0);
      anchors.push({ site, r: w, y: site.y + top, x: site.x, z: site.z, square: site.yaw });
    } else {
      // Gabled roof with a missing panel: a way in from above
      const rise = w * 0.72, gone = r.int(4);
      for (let k = 0; k < 4; k++) {
        const s = k < 2 ? 1 : -1, x0 = k % 2 ? 0 : -w - 0.3, x1 = k % 2 ? w + 0.3 : 0;
        if (k === gone) continue;
        const q = (x, u, d) => b.p(x, top + rise * (1 - u) - d, s * (w + 0.4) * u), col = tint(hex(0xb5563a), r.range(0.85, 1.12));
        b.quad(q(x0, 0, 0), q(x1, 0, 0), q(x1, 1, 0), q(x0, 1, 0), "roof", col);
        b.quad(q(x0, 0, 0.16), q(x0, 1, 0.16), q(x1, 1, 0.16), q(x1, 0, 0.16), "wood", WOOD);
        b.quad(q(x0, 1, 0), q(x1, 1, 0), q(x1, 1, 0.16), q(x0, 1, 0.16), "wood", WOOD);
        for (const x of [x0, x1]) b.quad(q(x, 0, 0), q(x, 1, 0), q(x, 1, 0.16), q(x, 0, 0.16), "wood", WOOD);
      }
      b.box(-i, top - 0.18, -i, i, top, -i + 1.7, "wood", WOOD);
      for (const x of [-w, w - T]) b.tri(b.p(x, top, -w), b.p(x, top, w), b.p(x, top + rise - 0.2, 0), "stone", stone());
      spot(site, "loft", 0.8, top + 0.05, -i + 0.8, true);
    }
    lamp(0, B + 2, 0, 0xffb45e, 1);
    if (floors > 1) lamp(0, B + H + 2, 0, 0xffb45e, 0.8);
    mote(-i + 0.8, 0.5, i - 0.9);
    spot(site, "crawlspace", 0, 0.05, 0, true);
    spot(site, "corner", i - 0.6, B + 0.05, i - 0.6);
    for (let q = 0, n = 3 + r.int(3); q < n; q++) prop(r.pick(["barrel", "crate", "pot"]), r.range(0.4, i - 0.6), B, r.range(-i + 1.9, i - 1.6), r);
    for (let q = 0; q < 3; q++) prop(r.pick(["barrel", "crate", "pot"]), w + r.range(0.7, 1.8), 0, r.range(-w, w), r);
  }

  // --- Great trees: hollow trunk, arching roots, decks, walkable limbs ------------
  function tree(site) {
    const r = stream(seed, site.id), R = r.range(2.3, 2.75), top = r.range(15, 19), ph = r.next() * 6, seg = 28, deck = r.range(6.2, 7.6), D = 4, W = 13 + r.int(6);
    b.at(site.x, site.y, site.z, site.yaw);
    const rad = (y, a) => (R * (1 - 0.62 * smooth(3, top, y)) + 1.25 * Math.exp(-y / 0.9)) * (1 + 0.06 * Math.sin(a * 5 + ph + y * 0.2) + 0.035 * Math.sin(a * 13 + ph + y * 0.35) + 0.02 * Math.sin(a * 9 - y));
    const ys = [-0.6, 0, 0.45, 1, 1.5, 2.05, 2.6, 3.4, 4.3, 5.6, 7.4, 9.5, 12, top], inR = R - 0.45;
    const ring = (y, f) => Array.from({ length: seg }, (_, j) => {
      const a = (j / seg) * Math.PI * 2, q = f(y, a);
      return b.p(Math.cos(a) * q, y, Math.sin(a) * q);
    });
    // Outer row i matches inner row i - 1. A doorway below, a knothole above.
    const outer = ys.map((y) => ring(y, rad)), inner = ys.slice(1, 9).map((y) => ring(y, () => inR * (1 - 0.05 * y / 4)));
    const hole = (i, j) => (j < D && i >= 1 && i < 5) || (j >= W && j < W + 2 && (i === 6 || i === 7));
    const bark = (i, j) => tint(BARK, 0.9 + 0.2 * ((j * 7 + i * 3) % 5) / 4), edge = tint(BARK, 1.25);
    b.skin(outer, "bark", bark, { keep: (i, j) => !hole(i, j), flip: false });
    b.skin(inner, "bark", tint(BARK, 0.85), { keep: (i, j) => !hole(i + 1, j), flip: true });
    for (let j = 0; j < seg; j++) b.tri(b.p(0, 4.45, 0), inner[7][(j + 1) % seg], inner[7][j], "bark", tint(BARK, 0.6));
    const jamb = (i0, i1, j, flip) => {
      for (let i = i0; i < i1; i++) {
        const q = [outer[i][j], outer[i + 1][j], inner[i][j], inner[i - 1][j]];
        b.quad(...(flip ? q.reverse() : q), "bark", edge);
      }
    };
    const lintel = (i, j0, j1, flip) => {
      for (let j = j0; j < j1; j++) {
        const q = [outer[i][j], outer[i][j + 1], inner[i - 1][j + 1], inner[i - 1][j]];
        b.quad(...(flip ? q.reverse() : q), "bark", edge);
      }
    };
    jamb(1, 5, 0, false); jamb(1, 5, D, true); lintel(5, 0, D, false);
    jamb(6, 8, W, false); jamb(6, 8, W + 2, true); lintel(6, W, W + 2, true); lintel(8, W, W + 2, false);
    // A shelf inside, below the knothole: climb the inner wall to reach it.
    for (let j = W - 4; j < W + 6; j++) {
      const at = (q, d, y) => b.p(Math.cos((q / seg) * 6.2832) * d, y, Math.sin((q / seg) * 6.2832) * d), o = inR + 0.02, n = inR - 1.02;
      b.quad(at(j, n, 2.55), at(j + 1, n, 2.55), at(j + 1, o, 2.55), at(j, o, 2.55), "wood", tint(WOOD, 1.2));
      b.quad(at(j, n, 2.4), at(j, o, 2.4), at(j + 1, o, 2.4), at(j + 1, n, 2.4), "wood", WOOD);
      b.quad(at(j, n, 2.4), at(j + 1, n, 2.4), at(j + 1, n, 2.55), at(j, n, 2.55), "wood", tint(WOOD, 1.3));
    }
    lamp(0, 1.9, 0, mood.night ? 0x66e8d8 : 0xffc06a, 1.1);
    for (let k = 0; k < 4; k++) {
      const a = 1.5 + k * 1.2;
      toadstool(Math.cos(a) * (inR - 0.3), 0, Math.sin(a) * (inR - 0.3), r.range(0.22, 0.4));
    }
    spot(site, "hollow", -0.6, 0.05, -0.6);
    const wa = ((W + 3.4) / seg) * 6.2832;
    spot(site, "knothole", Math.cos(wa) * (inR - 0.55), 2.6, Math.sin(wa) * (inR - 0.55), true);
    if (r.next() < 0.5) mote(Math.cos(wa - 0.5) * (inR - 0.5), 3.1, Math.sin(wa - 0.5) * (inR - 0.5));
    for (let k = 0; k < 6; k++) {
      const a = 1.5 + k * 0.8 + r.range(-0.1, 0.1), l = r.range(5, 6.3), h = r.range(1.5, 2), pts = [], rr = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, d = mix(R - 0.1, l, t), wob = a + 0.24 * Math.sin(t * 3 + k);
        pts.push([Math.cos(wob) * d, mix(1.2, -0.25, t) + h * Math.sin(t * Math.PI) * 0.75, Math.sin(wob) * d]);
        rr.push(mix(0.55, 0.12, t));
      }
      b.tube(pts, rr, 9, "bark", tint(BARK, r.range(0.9, 1.05)));
      if (k === 2 || k === 4) spot(site, "roots", Math.cos(a) * 4.15, 0.05, Math.sin(a) * 4.15, true);
    }
    const decks = r.next() < 0.6 ? [deck, deck + 4.6] : [deck];
    decks.forEach((y, q) => {
      const out = 4.2 - q * 0.6, n = 16, gap = r.int(n);
      for (let j = 0; j < n; j++) {
        if (j === gap) continue;
        const a = (j / n) * 6.2832, c = ((j + 1) / n) * 6.2832, pt = (t, d, yy) => b.p(Math.cos(t) * d, yy, Math.sin(t) * d), i0 = rad(y, a) - 0.12, col = tint(WOOD, r.range(0.9, 1.25));
        b.quad(pt(a, i0, y), pt(c, i0, y), pt(c, out, y), pt(a, out, y), "wood", col);
        b.quad(pt(a, i0, y - 0.2), pt(a, out, y - 0.2), pt(c, out, y - 0.2), pt(c, i0, y - 0.2), "wood", tint(col, 0.7));
        b.quad(pt(a, out, y), pt(c, out, y), pt(c, out, y - 0.2), pt(a, out, y - 0.2), "wood", tint(col, 0.85));
        for (const t of [a, c]) if (j === (gap + (t === a ? 1 : n - 1)) % n) b.quad(pt(t, i0, y), pt(t, out, y), pt(t, out, y - 0.2), pt(t, i0, y - 0.2), "wood", col);
        if (j % 4 === 1) b.tube([[Math.cos(a) * i0, y - 1.7, Math.sin(a) * i0], [Math.cos(a) * (out - 0.4), y - 0.15, Math.sin(a) * (out - 0.4)]], [0.12, 0.1], 5, "wood", WOOD);
      }
      anchors.push({ site, r: out, y: site.y + y, x: site.x, z: site.z, gap: -((gap + 0.5) / n) * 6.2832 - site.yaw });
    });
    if (decks[1]) leaf(2.6, decks[1] + 0.8, 0);
    for (let k = 0; k < 16; k++) puff(...[r.next() * 6.28].flatMap((a) => { const y = r.range(0.4, 9); return [Math.cos(a) * (rad(y, a) + 0.05), y, Math.sin(a) * (rad(y, a) + 0.05)]; }), r.range(0.35, 0.7), tint(hex(0x5f8a34), r.range(0.8, 1.2)), "ivy");
    for (let k = 0; k < 5; k++) { const a = r.next() * 6.28, y = r.range(1.4, 6); b.blob(Math.cos(a) * rad(y, a), y, Math.sin(a) * rad(y, a), r.range(0.28, 0.5), 0.25, n3, "cap", hex(0xd89a4e), { rough: 0.05, seg: 10 }); }
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + r.range(-0.2, 0.2), y = r.range(9.4, top - 1.5), l = r.range(4, 6.4), end = [Math.cos(a) * l, y + r.range(1, 2.2), Math.sin(a) * l];
      b.tube([[Math.cos(a) * 0.5, y, Math.sin(a) * 0.5], [Math.cos(a) * l * 0.5, y + 0.5, Math.sin(a) * l * 0.5], end], [0.36, 0.27, 0.16], 7, "bark", BARK);
      const c = r.pick(leafCols);
      for (let q = 0; q < 4; q++) puff(end[0] + r.range(-1.5, 1.5), end[1] + r.range(0, 1.3), end[2] + r.range(-1.5, 1.5), r.range(1.6, 2.5), tint(c, r.range(0.85, 1.15)));
      if (k < 2) spot(site, "branch", end[0] * 0.72, (y + end[1]) / 2 + 0.7, end[2] * 0.72, true);
    }
    for (let q = 0; q < 9; q++) puff(r.range(-2.6, 2.6), top + r.range(-0.4, 1.9), r.range(-2.6, 2.6), r.range(2, 3.1), tint(r.pick(leafCols), r.range(0.9, 1.2)));
  }

  function rocks(site) {
    const r = stream(seed, site.id), col = () => tint(ROCK, r.range(0.85, 1.15)), open = { rough: 0.26, freq: 1.6, seg: 20 };
    b.at(site.x, site.y, site.z, site.yaw);
    for (let k = 0; k < 6; k++) {
      const a = 0.85 + k * 0.92;
      b.blob(Math.cos(a) * 2.75, 0.5, Math.sin(a) * 2.75, r.range(1.3, 1.6), 1.05, n3, "rock", col(), open);
    }
    b.blob(-0.3, 2.9, 0, 3.3, 0.36, n3, "rock", col(), open);
    const a = r.range(2, 4.2);
    let y = 0.8;
    for (const s of [2.2, 1.75, 1.35]) {
      b.blob(Math.cos(a) * 3.8, y, Math.sin(a) * 3.8, s, 0.95, n3, "rock", col(), open);
      y += s * 1.35;
    }
    crystals(r, -1.1, 0.7, 4, 0.42);
    mote(-0.9, 0.6, -0.7);
    spot(site, "cave", 0, 0.05, 0, true);
    spot(site, "spire", Math.cos(a) * 3.8, y - 0.35, Math.sin(a) * 3.8, true);
  }

  function log(site) {
    const r = stream(seed, site.id), L = r.range(2.6, 3.6), line = [-L, -L * 0.4, L * 0.35, L].map((x) => [x, 0.6, Math.sin(x) * 0.12]);
    b.at(site.x, site.y, site.z, site.yaw);
    b.tube(line, [0.98, 0.9, 0.88, 0.94], 14, "bark", BARK, { caps: false });
    b.tube(line, [0.62, 0.62, 0.62, 0.62], 14, "bark", tint(BARK, 0.6), { caps: false, flip: false });
    for (const [x, ro] of [[-L, 0.98], [L, 0.94]]) for (let j = 0; j < 14; j++) {
      const at = (q, d) => b.p(x, 0.6 + Math.sin((q / 14) * 6.2832) * d, Math.sin(x) * 0.12 + Math.cos((q / 14) * 6.2832) * d);
      b.quad(at(j, 0.62), at(j + 1, 0.62), at(j + 1, ro), at(j, ro), "wood", tint(WOOD, 1.35));
    }
    for (let i = 0; i < 5; i++) puff(r.range(-L, L) * 0.8, 1.4, r.range(-0.4, 0.4), r.range(0.25, 0.45), hex(0x6b8f3a), "ivy");
    spot(site, "log", 0, 0.06, 0, true);
    mushroom(r.range(-1, 1), 0, r.pick([-1, 1]) * r.range(2.3, 3.2), r.range(0.95, 1.25));
  }

  function mushroom(x, y, z, s) {
    b.tube([[x, y - 0.3, z], [x + 0.05, y + 0.5 * s, z], [x, y + 0.85 * s, z]], [0.3 * s, 0.2 * s, 0.24 * s], 9, "cap", hex(0xf1e2c4));
    const seg = 26, rings = [[1.02, 0.72], [1.11, 0.8], [1.07, 0.93], [0.88, 1.08], [0.5, 1.22], [0.02, 1.27]].map(([q, h]) =>
      Array.from({ length: seg }, (_, j) => b.p(x + Math.cos((j / seg) * 6.2832) * q * s, y + h * s, z + Math.sin((j / seg) * 6.2832) * q * s)));
    b.skin(rings, "cap", hex(0xc93a2e), { tag: TAG.BOUNCE });
    const under = b.p(x, y + 0.72 * s, z);
    for (let j = 0; j < seg; j++) b.tri(under, rings[0][j], rings[0][(j + 1) % seg], "cap", hex(0xe9cfa6));
  }

  const toadstool = (x, y, z, s) => {
    const glow = mood.night, c = glow ? hex(0x66e0d8) : hex(0xd8703a);
    b.tube([[x, y - 0.1, z], [x, y + s, z]], [s * 0.2, s * 0.14], 6, "cap", hex(0xf1e2c4), { solid: false });
    b.blob(x, y + s, z, s * 0.62, 0.5, n3, glow ? "glow" : "cap", c, { rough: 0.05, seg: 9, solid: false });
  };

  // --- Ruins: an arcade you can run along, a broken hall, a dark niche ------------
  function ruins(site) {
    const r = stream(seed, site.id), n = 3 + r.int(2), gap = 2.7, H = r.range(2.5, 3.3), c = () => tint(STONE, r.range(0.84, 1.12)), x0 = (-n * gap) / 2, T = 0.55;
    b.at(site.x, site.y, site.z, site.yaw);
    for (let k = 0; k <= n; k++) {
      const x = x0 + k * gap;
      b.box(x - 0.5, -0.8, -T - 0.12, x + 0.5, 0.28, T + 0.12, "stone", c());
      for (let y = 0.28; y < H; y += 0.62) b.box(x - 0.38, y, -T, x + 0.38, Math.min(H, y + 0.62), T, "stone", c());
      b.box(x - 0.5, H, -T - 0.1, x + 0.5, H + 0.2, T + 0.1, "stone", c());
    }
    const fallen = r.next() < 0.6 ? r.int(n) : -1;
    for (let k = 0; k < n; k++) {
      const m = x0 + (k + 0.5) * gap, ro = gap / 2 - 0.36, y0 = H + 0.2, top = y0 + ro + 0.45, S = 8;
      if (k === fallen) {
        for (let q = 0; q < 5; q++) b.blob(m + r.range(-0.9, 0.9), 0.1, r.range(-1.6, 1.6), r.range(0.3, 0.6), 0.8, n3, "rock", c(), { seg: 10 });
        continue;
      }
      for (let q = 0; q < S; q++) {
        const a = Math.PI * (1 - q / S), e = Math.PI * (1 - (q + 1) / S), p = (t) => [m + Math.cos(t) * ro, y0 + Math.sin(t) * ro];
        const [ax, ay] = p(a), [ex, ey] = p(e);
        b.prism([[ax, ay], [ex, ey], [q === S - 1 ? m + gap / 2 : ex, top], [q ? ax : m - gap / 2, top]], -T, T, "stone", c());
      }
      b.box(m - gap / 2, top, -T - 0.12, m + gap / 2, top + 0.24, T + 0.12, "stone", c());
      if (k === (fallen === 0 ? n - 1 : 0)) spot(site, "arch", m, top + 0.3, 0, true);
      for (let q = 0; q < 3; q++) puff(m + r.range(-1, 1), top + r.range(-0.7, 0.2), (q % 2 ? 1 : -1) * (T + 0.1), r.range(0.3, 0.55), tint(hex(0x5c8a34), r.range(0.8, 1.2)), "ivy");
    }
    // The broken hall behind, with a low vault at the back
    const L = 2.6, z1 = 5.4;
    for (const sx of [-1, 1]) for (let q = 0; q < 4; q++) b.box(sx * L - 0.25, -0.6, 1.7 + q * 0.92, sx * L + 0.25, r.range(0.9, 2.6), 2.62 + q * 0.92, "stone", c());
    b.box(-L, -0.6, z1 - 0.5, L, 2.3, z1, "stone", c());
    b.box(-L + 0.25, -0.6, z1 - 2.25, -0.5, 1.22, z1 - 1.9, "stone", c());
    b.box(-L + 0.25, 1.22, z1 - 2.25, L - 0.25, 1.55, z1 - 0.5, "stone", c());
    for (let q = 0; q < 9; q++) b.box(-L + 0.3 + (q % 3) * 1.65, -0.3, 1 + Math.floor(q / 3) * 0.85, -L + 1.85 + (q % 3) * 1.65, r.range(0.02, 0.07), 1.8 + Math.floor(q / 3) * 0.85, "stone", tint(c(), 0.9));
    spot(site, "vault", -1.3, 0.1, z1 - 1.2, true);
    spot(site, "wall", L + 0.8, 0.05, 3.4, true);
    mote(-1.9, 0.5, z1 - 1);
    lamp(1.4, 0.8, z1 - 2.3, mood.night ? 0x57e0e8 : 0xffb45e, 0.7);
    anchors.push({ site, r: 1.2, y: site.y + H + 0.2 + gap / 2 - 0.36 + 0.69, x: site.x, z: site.z });
  }

  // --- Acorn huts: a round door, a dark warm inside --------------------------------
  function acorn(site) {
    const r = stream(seed, site.id), S = r.range(1.5, 1.8), seg = 22, rows = 12, cy = S * 0.86, col = hex(0xa86f3c);
    b.at(site.x, site.y, site.z, site.yaw);
    const shell = (q, flip, k) => {
      const at = (i, j) => {
        const a = (i / rows) * Math.PI, t = (j / seg) * 6.2832;
        return [Math.sin(a) * Math.cos(t) * q, cy - Math.cos(a) * q * 1.12, Math.sin(a) * Math.sin(t) * q];
      };
      const rings = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: seg }, (_, j) => b.p(...at(i, j))));
      b.skin(rings, "wood", (i, j) => tint(col, k * (0.9 + 0.16 * ((j * 5) % 4) / 3)), { flip, keep: (i, j) => {
        const [x, y, z] = at(i + 0.5, j + 0.5);
        return !(x > 0 && Math.hypot(z, y - 0.84) < 0.86);
      } });
    };
    shell(S, false, 1); shell(S - 0.14, true, 0.75);
    const door = Array.from({ length: 19 }, (_, j) => {
      const a = (j / 18) * 6.2832, y = 0.86 + Math.sin(a) * 0.86, z = Math.cos(a) * 0.86, h = (y - cy) / 1.12;
      return [Math.sqrt(Math.max(0.2, S * S - h * h - z * z)) - 0.04, y, z];
    });
    b.tube(door, door.map(() => 0.13), 7, "wood", tint(col, 1.35), { caps: false, solid: false });
    b.box(-S * 0.75, -0.3, -S * 0.75, S * 0.72, 0.12, S * 0.75, "wood", tint(col, 0.7));
    b.blob(0, cy + S * 0.86, 0, S * 1.2, 0.5, n3, "roof", hex(0x7d5a34), { rough: 0.05, seg: 22 });
    b.tube([[0, cy + S * 1.35, 0], [0.12, cy + S * 1.68, 0], [0.35, cy + S * 1.83, 0]], [0.16, 0.12, 0.14], 7, "bark", BARK);
    lamp(0, 1.2, 0, 0xffb45e, 0.9);
    spot(site, "acorn", -0.35, 0.17, 0, true);
    spot(site, "acorncap", 0.2, cy + S * 1.46, 0.45, true);
    for (let k = 0; k < 4; k++) puff(r.range(-1.4, 0), r.range(0.1, 0.4), (k % 2 ? 1 : -1) * r.range(S, S + 0.5), 0.55, tint(hex(0x6b8f3a), r.range(0.8, 1.2)), "fern");
  }

  // --- Giant mushrooms: rooms of shade below, stepping stones above ---------------
  function grove(site) {
    const r = stream(seed, site.id), glow = mood.night, capC = hex(r.pick(glow ? [0x3fb8c8, 0x7a6ae0, 0x3f8fd0] : [0xc8603a, 0xd9a24a, 0xb8586a]));
    b.at(site.x, site.y, site.z, site.yaw);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + r.range(-0.2, 0.2), d = k ? r.range(2.6, 3.9) : 0, h = k ? r.range(1.5, 3.8) : 5.2, s = k ? r.range(1.2, 1.8) : 2.7, x = Math.cos(a) * d, z = Math.sin(a) * d, seg = 24;
      b.tube([[x, -0.5, z], [x + 0.15, h * 0.5, z], [x, h, z]], [s * 0.3, s * 0.17, s * 0.22], 12, "cap", hex(0xe8dcc0));
      const at = (q, y) => Array.from({ length: seg }, (_, j) => b.p(x + Math.cos((j / seg) * 6.2832) * q * s, h + y * s, z + Math.sin((j / seg) * 6.2832) * q * s));
      b.skin([at(0.98, -0.16), at(1.06, -0.04), at(0.98, 0.12), at(0.72, 0.29), at(0.36, 0.38), at(0.01, 0.4)], "cap", (i) => tint(capC, 0.8 + i * 0.1));
      const under = b.p(x, h + 0.02 * s, z), rim = at(0.98, -0.16);
      for (let j = 0; j < seg; j++) b.tri(under, rim[j], rim[(j + 1) % seg], glow ? "glow" : "cap", tint(glow ? hex(0x6ff0e4) : hex(0xf0d8ac), j % 2 ? 1 : 0.62));
      if (k < 2) spot(site, "toadcap", x + 0.3, h + 0.42 * s, z, true);
      if (!k) lamp(x + 0.8, h - 0.6, z, glow ? 0x57e0e8 : 0xffd08a, 1);
      if (!k) leaf(x, h + 0.42 * s + 0.8, z), anchors.push({ site, r: 1.5, y: site.y + 6.05, x: site.x, z: site.z });
      for (let q = 0; q < 3; q++) toadstool(x + r.range(-1.3, 1.3), 0, z + r.range(-1.3, 1.3), r.range(0.2, 0.5));
    }
    crystals(r, 1.5, 1.5, 5, 0.6);
    mote(-1.4, 0.6, 0.4);
  }

  // --- Stone owls keep watch. Sit between the ears, or behind the wings ------------
  function owl(site) {
    const r = stream(seed, site.id), g = tint(STONE, 0.95), light = tint(STONE, 1.25), K = r.range(0.95, 1.2);
    b.at(site.x, site.y, site.z, site.yaw);
    const orb = (x, y, z, q, sx, sy, sz, c) => {
      const seg = 18, rows = 11;
      b.skin(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: seg }, (_, j) => {
        const a = (i / rows) * Math.PI, t = (j / seg) * 6.2832;
        return b.p((x + Math.sin(a) * Math.cos(t) * sx) * K, (y + Math.cos(a) * sy) * K, (z + Math.sin(a) * Math.sin(t) * sz) * K);
      })), "rock", (i) => tint(c, mix(1.12, 0.78, i / rows)), { flip: true, solid: q });
    };
    b.box(-1.9 * K, -0.6, -1.7 * K, 1.9 * K, 0.5 * K, 1.7 * K, "stone", g);
    b.box(-1.5 * K, 0.5 * K, -1.3 * K, 1.5 * K, 1.1 * K, 1.3 * K, "stone", light);
    orb(0, 2.7, 0, true, 1.15, 1.8, 1, g);
    orb(0, 4.35, 0, true, 1.3, 1.02, 1.05, g);
    for (const e of [-1, 1]) {
      orb(e * 1.08, 2.6, -0.1, true, 0.4, 1.4, 0.75, tint(g, 0.8));
      orb(e * 0.56, 4.42, 0.86, false, 0.6, 0.62, 0.3, light);
      orb(e * 0.56, 4.42, 1.1, false, 0.36, 0.4, 0.12, tint(g, 0.5));
      b.blob(e * 0.56 * K, 4.42 * K, 1.2 * K, 0.17 * K, 1.1, n3, "glow", hex(mood.night ? 0x7fe8ff : 0xffc45e), { solid: false, rough: 0, seg: 8 });
      b.tube([[0, 4.7, 1], [e * 0.7, 5.15, 0.85], [e * 1.25, 5.9, 0.3]].map((q) => q.map((v) => v * K)), [0.16, 0.3, 0.04], 9, "rock", light);
      for (let q = 0; q < 3; q++) orb(e * (0.3 + q * 0.24), 1.25, 0.95, false, 0.14, 0.2, 0.34, light);
    }
    for (let j = 0; j < 4; j++) for (let q = -2; q <= 2; q++) orb(q * 0.34, 1.9 + 0.38 * j + 0.1 * Math.abs(q), 0.98 - 0.06 * q * q, false, 0.19, 0.28, 0.12, light);
    b.tube([[0, 4.55, 1.05], [0, 4.2, 1.35], [0, 3.8, 1.15]].map((q) => q.map((v) => v * K)), [0.14, 0.2, 0.02], 7, "rock", hex(0xc28d49));
    spot(site, "owlcrown", 0, 5.4 * K, -0.1, true);
    spot(site, "owlback", 0, 1.15 * K, -1.2 * K, true);
    mote(0, 6.2 * K, 0);
  }

  for (const s of sites) {
    if (s.kind === "ruins") ruins(s);
    if (s.kind === "acorn") acorn(s);
    if (s.kind === "grove") grove(s);
    if (s.kind === "owl") owl(s);
    if (s.kind === "tower") building(s, 4.2, 3, "deck");
    if (s.kind === "house") building(s, s.id === "house0" ? 3.8 : 3.4, s.id === "house0" ? 2 : 1, "gable");
    if (s.kind === "tree") tree(s);
    if (s.kind === "rocks") rocks(s);
    if (s.kind === "log") log(s);
    if (s.kind === "pond") {
      const r = stream(seed, s.id);
      b.at(s.x, s.y, s.z, s.yaw);
      b.blob(0.4, -1.4, 0.2, 1.7, 1, n3, "rock", ROCK, { rough: 0.35, freq: 1.5 });
      for (let k = 0; k < 14; k++) {
        const a = r.next() * 6.28, d = s.r - r.range(0.6, 1.8);
        puff(Math.cos(a) * d, 0.1, Math.sin(a) * d, r.range(0.5, 0.9), tint(hex(0x7f9a3c), r.range(0.8, 1.2)), "reed");
      }
      spot(s, "water", s.r - 3.6, -1.75, 0);
    }
    if (s.kind === "hub") {
      // Every world begins somewhere different.
      const r = stream(seed, s.id), look = r.int(4), spin = r.next() * 6.28, put = (a, d, turn = 0) => b.at(s.x + Math.cos(a) * d, s.y, s.z + Math.sin(a) * d, -a + turn);
      if (look === 0) for (let k = 0; k < 7; k++) {
        // A ring of standing stones, two pairs still carrying their lintels
        const a = spin + (k / 7) * 6.2832;
        put(a, 5.2, r.range(-0.2, 0.2));
        b.box(-0.32, -0.6, -0.55, 0.32, k < 4 ? 2.5 : r.range(0.7, 1.9), 0.55, "stone", tint(STONE, r.range(0.85, 1.05)));
        if (k === 0 || k === 2) {
          put(a + 3.1416 / 7, 4.75);
          b.box(-0.4, 2.5, -2.75, 0.4, 3, 2.75, "stone", tint(STONE, 1.05));
          for (let q = 0; q < 5; q++) puff(r.range(-0.3, 0.3), 2.9 - 0.3 * (q % 2), r.range(-2.4, 2.4), r.range(0.3, 0.55), tint(hex(0x5c8a34), r.range(0.8, 1.2)), "ivy");
        }
      } else if (look === 1) for (let k = 0; k < 11; k++) {
        // A fairy ring you can bounce around
        put(spin + (k / 11) * 6.2832, 5 + r.range(-0.4, 0.4));
        if (k % 4 === 1) mushroom(0, 0, 0, r.range(0.8, 1.25));
        else for (let q = 0; q < 3; q++) toadstool(r.range(-0.5, 0.5), 0, r.range(-0.5, 0.5), r.range(0.25, 0.7));
      } else if (look === 2) for (let k = 0; k < 6; k++) {
        // A sunken court of broken columns
        put(spin + (k / 6) * 6.2832, 5);
        const h = k % 3 === 0 ? 0.9 : r.range(1.8, 4.2), c = tint(STONE, r.range(0.9, 1.08));
        b.box(-0.62, -0.6, -0.62, 0.62, 0.25, 0.62, "stone", c);
        b.tube([[0, 0.2, 0], [0, h * 0.5, 0], [0, h, 0]], [0.44, 0.41, 0.38], 14, "rock", c);
        if (k % 3) b.box(-0.55, h, -0.55, 0.55, h + 0.28, 0.55, "stone", c);
        else b.tube([[0.9, 0.36, -0.9], [0.9, 0.36, 0.9]], [0.38, 0.38], 14, "rock", c);
        for (let q = 0; q < 3; q++) puff(r.range(-0.4, 0.4), h * r.next(), r.range(-0.45, 0.45), 0.34, tint(hex(0x5c8a34), r.range(0.8, 1.2)), "ivy");
      } else for (let k = 0; k < 5; k++) {
        // Crystals and boulders where something once fell from the sky
        put(spin + (k / 5) * 6.2832, 5);
        if (k % 2) b.blob(0, 0.3, 0, r.range(0.9, 1.4), 0.85, n3, "rock", tint(ROCK, r.range(0.9, 1.1)), { freq: 1.5, seg: 18 });
        else crystals(r, 0, 0, 7, r.range(0.8, 1.3));
      }
      if (look === 2) (put(spin + 2.9, 4.1), mushroom(0, 0, 0, 1.1));
    }
  }

  // --- Links between high places: bridges when level, ziplines when not -----------
  const seg = (a, c, q) => {
    const dx = c.x - a.x, dz = c.z - a.z, u = clamp(((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz));
    return Math.hypot(a.x + dx * u - q.x, a.z + dz * u - q.z);
  };
  const pairs = [];
  anchors.forEach((a, i) => anchors.slice(i + 1).forEach((c) => {
    const d = Math.hypot(a.x - c.x, a.z - c.z);
    if (a.site !== c.site && d < 40 && !sites.some((s) => s !== a.site && s !== c.site && ["tree", "tower", "rocks", "house", "grove", "owl"].includes(s.kind) && seg(a, c, s) < s.r * 0.72)) pairs.push({ a, c, d });
  }));
  pairs.sort((p, q) => p.d - q.d);
  const used = new Map(), linked = new Set();
  let bridges = 0;
  for (const { a, c, d } of pairs) {
    const key = [a.site.id, c.site.id].sort().join();
    if (linked.has(key) || (used.get(a) || 0) > 1 || (used.get(c) || 0) > 1) continue;
    const dx = (c.x - a.x) / d, dz = (c.z - a.z) / d;
    const edge = (o, s) => {
      if (o.square === undefined) return o.r - 0.25;
      const lx = Math.abs(dx * Math.cos(o.square) - dz * Math.sin(o.square)), lz = Math.abs(dx * Math.sin(o.square) + dz * Math.cos(o.square));
      return o.r / Math.max(lx, lz) - 0.3;
    };
    const ra = edge(a), rc = edge(c), len = d - ra - rc, drop = c.y - a.y;
    if (len < 2) continue;
    const from = { x: a.x + dx * ra, y: a.y, z: a.z + dz * ra }, to = { x: c.x - dx * rc, y: c.y, z: c.z - dz * rc };
    if (Math.abs(drop) < len * 0.32 && len < 24 && a.square === undefined && c.square === undefined) {
      const n = Math.round(len / 0.44), r = stream(seed, "bridge", key), yaw = Math.atan2(dx, dz), rail = [[], []];
      for (let i = 0; i <= n; i++) {
        const t = i / n, y = mix(from.y, to.y, t) - Math.sin(t * Math.PI) * len * 0.055 - 0.02;
        b.at(mix(from.x, to.x, t), y, mix(from.z, to.z, t), yaw);
        b.box(-0.68, -0.09, -0.215, 0.68, 0, 0.215, "wood", tint(WOOD, r.range(0.85, 1.35)));
        [-0.7, 0.7].forEach((x, k) => rail[k].push(b.p(x, 0.82 - Math.sin(((i % 5) / 5) * Math.PI) * 0.08, 0)));
      }
      b.at(0, 0, 0, 0);
      for (const line of rail) {
        b.tube(line, line.map(() => 0.035), 4, "rope", ROPE, { solid: false });
        for (let i = 0; i < line.length; i += 5) b.tube([line[i], [line[i][0], line[i][1] - 0.85, line[i][2]]], [0.04, 0.04], 4, "wood", WOOD, { solid: false });
      }
      bridges++;
    } else {
      const [hi, lo] = a.y >= c.y ? [from, to] : [to, from];
      const A = { x: hi.x, y: hi.y + 2.15, z: hi.z }, Z = { x: lo.x, y: lo.y + 1.85, z: lo.z };
      if (A.y - Z.y < 1.2) continue;
      zips.push({ a: A, b: Z });
    }
    linked.add(key);
    used.set(a, (used.get(a) || 0) + 1);
    used.set(c, (used.get(c) || 0) + 1);
  }
  // Always one fast way out of the tower
  const tower = anchors.find((a) => a.square !== undefined), hubY = sites[0].y;
  if (tower) {
    const d = Math.hypot(tower.x, tower.z), e = tower.r / Math.max(Math.abs((tower.x * Math.cos(tower.square) - tower.z * Math.sin(tower.square)) / d), Math.abs((tower.x * Math.sin(tower.square) + tower.z * Math.cos(tower.square)) / d));
    zips.push({ a: { x: tower.x * (1 - e / d), y: tower.y + 2.3, z: tower.z * (1 - e / d) }, b: { x: (tower.x / d) * 3.4, y: hubY + 1.9, z: (tower.z / d) * 3.4 } });
  }
  b.at(0, 0, 0, 0);
  for (const z of zips) {
    b.tube([[z.a.x, z.a.y, z.a.z], [z.b.x, z.b.y, z.b.z]], [0.035, 0.035], 4, "rope", ROPE, { solid: false });
    for (const [q, h] of [[z.a, 2.4], [z.b, 2]]) b.tube([[q.x, q.y - h, q.z], [q.x, q.y + 0.15, q.z]], [0.1, 0.08], 6, "wood", WOOD, { solid: false });
  }

  // --- Scatter: each family owns a stream, so changing one never moves another ----
  const free = (x, z, pad) => Math.hypot(x, z) < RADIUS - 1 && sites.every((s) => Math.hypot(s.x - x, s.z - z) > s.r * (s.kind === "pond" ? 1 : 0.8) + pad);
  const scatter = (name, n, pad, fn) => {
    const r = stream(seed, name);
    for (let i = 0, k = 0; i < n && k < n * 30; k++) {
      const x = r.range(-RADIUS, RADIUS), z = r.range(-RADIUS, RADIUS);
      if (!free(x, z, pad) || blockers.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + pad)) continue;
      b.at(x, height(x, z), z, r.next() * 6.28);
      fn(r, x, z, i++);
      blockers.push({ x, z, r: pad });
    }
  };
  scatter("boulders", 16, 1.2, (r) => b.blob(0, 0.2, 0, r.range(0.7, 1.7), 0.85, n3, "rock", tint(ROCK, r.range(0.85, 1.1)), { freq: 1.5, seg: 18 }));
  scatter("saplings", 16, 1.5, (r) => {
    const h = r.range(3.5, 5.5);
    b.tube([[0, -0.4, 0], [0.1, h * 0.5, 0.05], [0, h, 0]], [0.32, 0.22, 0.14], 8, "bark", BARK);
    const c = r.pick(leafCols);
    for (let q = 0; q < 6; q++) puff(r.range(-1, 1), h + r.range(-0.7, 1.2), r.range(-1, 1), r.range(1.1, 1.7), tint(c, r.range(0.85, 1.15)));
  });
  scatter("bushes", 30, 0.8, (r, x, z, i) => {
    const c = tint(blend(GRASS, hex(0x3f6b34), 0.55), r.range(0.85, 1.15)), s = r.range(0.95, 1.25);
    const kind = i % 3 ? "leaf" : "fern";
    for (let q = 0; q < 5; q++) puff(r.range(-0.55, 0.55), 0.42 * s, r.range(-0.55, 0.55), 0.78 * s, tint(c, r.range(0.88, 1.12)), kind);
    const y = height(x, z);
    bushes.push({ x, y, z, r: 1.05 * s });
    spots.push({ id: "bush" + i, kind: "bush", x, y: y + 0.05, z, low: true });
  });
  scatter("mushrooms", 5, 1.4, (r) => mushroom(0, 0, 0, r.range(0.95, 1.35)));
  scatter("glimmer", 7, 1.2, (r) => crystals(r, 0, 0, 4 + r.int(3), r.range(0.4, 0.8)));
  scatter("litter", 9, 1, (r) => {
    const n = 1 + r.int(3);
    for (let i = 0; i < n; i++) prop(r.pick(["barrel", "crate", "pot"]), i * 1.1, 0, r.range(-0.3, 0.3), r);
  });
  const drawn = Object.keys(b.mats).length;
  const puffcaps = [];
  scatter("puffcaps", 8, 1, (r, x, z) => puffcaps.push({ x, y: height(x, z), z }));

  const col = new Collider(new Float32Array(b.solid), Uint8Array.from(b.tags));
  // Let the real controller settle each hiding spot, and drop any it does not fit.
  const env = { col, zips, leaves, water, limit: RADIUS + 3.4 }, still = { x: 0, z: 0, f: 0, r: 0, crouch: true };
  for (let i = spots.length - 1; i >= 0; i--) {
    const s = spots[i], p = createBody({ x: s.x, y: s.y + 0.1, z: s.z });
    p.h = 0.72;
    p.leaf = true;
    for (let k = 0; k < 45; k++) step(p, still, DT, env);
    if (Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > 1.1 || !fits(col, p.x, p.y, p.z, 0.72, 0.08) || (s.kind === "bush" && !fits(col, p.x, p.y, p.z, 1.25, 0.06))) spots.splice(i, 1);
    else (s.x = p.x), (s.y = p.y), (s.z = p.z);
  }
  const sealed = (s) => ["crawlspace", "corner", "loft", "vault", "cave", "acorn", "hollow", "knothole", "log"].includes(s.kind) && !wayOut(col, s);
  for (let i = spots.length - 1; i >= 0; i--) if (sealed(spots[i])) spots.splice(i, 1);
  for (let i = motes.length - 1; i >= 0; i--) if (!wayOut(col, { ...motes[i], y: motes[i].y - 0.6 })) motes.splice(i, 1);
  // --- Loose things: anyone can carry them, hide under them, stack them, block a gap ---
  const items = props.map((p) => ({ ...p })), lr = stream(seed, "loose");
  const lay = (kind, x, z) => {
    const h = Math.hypot(x, z) < RADIUS - 1 && col.ray(x, height(x, z) + 1.6, z, 0, -1, 0, 3);
    if (!h || h.ny < 0.8 || water(x, z) > h.y - 0.1 || col.touches(x, h.y + 0.62, z, 0.45) || items.some((q) => Math.hypot(q.x - x, q.z - z) < 1.4)) return false;
    return !!items.push({ kind, x, y: h.y, z, yaw: lr.next() * 6.28 });
  };
  const near = (kind, s, lo, hi) => { for (let k = 0; k < 14; k++) { const a = lr.next() * 6.28, d = lr.range(lo, hi); if (lay(kind, s.x + Math.cos(a) * d, s.z + Math.sin(a) * d)) return; } };
  for (const kind of ["crate", "leaves", "bough", "barrel"]) near(kind, sites[0], 3.6, 5.6);
  for (const s of sites) if (s.kind === "tree") near("leaves", s, 3.6, 6), near("bough", s, 3.8, 6.5);
  for (let i = twist === "Leaf fall" ? 22 : 8; i; i--) near("leaves", sites[0], 7, RADIUS - 4);
  for (let i = 5; i; i--) near("bough", sites[0], 7, RADIUS - 4), near(lr.pick(["crate", "barrel"]), sites[0], 7, RADIUS - 4);
  items.forEach((q, i) => (q.id = i));
  // --- Lanterns for the hiders to light: spread out, some up high -------------------
  const lanterns = [], maybe = spots.filter((s) => s.y > height(s.x, s.z) + 2 && fits(col, s.x, s.y + 0.02, s.z, 1.25)).map(({ x, y, z }) => ({ x, y, z, high: true }));
  for (const s of sites) if (s.kind !== "hub" && s.kind !== "pond") for (let k = 0; k < 6; k++) {
    const a = lr.next() * 6.28, d = s.r * lr.range(0.7, 1.15), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, y = height(x, z), h = Math.hypot(x, z) < RADIUS - 2 && col.ray(x, y + 1.7, z, 0, -1, 0, 2.2);
    if (h && h.ny > 0.85 && Math.abs(h.y - y) < 0.25 && water(x, z) < h.y && fits(col, x, h.y + 0.05, z, 1.25) && !col.ray(x, h.y + 0.5, z, 0, 1, 0, 6)) maybe.push({ x, y: h.y, z });
  }
  for (let i = maybe.length - 1; i > 0; i--) { const j = lr.int(i + 1); [maybe[i], maybe[j]] = [maybe[j], maybe[i]]; }
  for (let gap = 13; lanterns.length < 8 && gap > 5; gap -= 2)
    for (const q of maybe) if (lanterns.length < 8 && !(q.high && lanterns.filter((l) => l.high).length > 2) && lanterns.every((l) => Math.hypot(l.x - q.x, l.z - q.z) > gap)) lanterns.push(q);
  const spawns = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * 6.2832 + 0.4;
    return { x: Math.cos(a) * 2, y: hubY + 0.1, z: Math.sin(a) * 2, yaw: Math.atan2(Math.cos(a), Math.sin(a)) };
  });
  return { version: VERSION, seed, twist, items, lanterns, puffcaps, mood, sites, col, mats: b.mats, drawn, spots, foliage, lamps, motes, land, course, zips, leaves, bushes, spawns, water, waterY, pond, height, trail, bridges, env };
}

// What can be carried. Solid things can be climbed and stacked; soft ones only hide you.
export const SOLID = ["barrel", "crate", "pot"];
const shapes = {};
// Triangles of a solid thing standing at a place, for collision.
export function solidAt(kind, x, y, z, yaw) {
  const t = (shapes[kind] ||= (() => { const b = new Builder(); addProp(b, kind, "prop", true); return b.solid; })()), out = new Float32Array(t.length), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < t.length; i += 3) (out[i] = x + t[i] * c + t[i + 2] * s), (out[i + 1] = y + t[i + 1]), (out[i + 2] = z - t[i] * s + t[i + 2] * c);
  return out;
}
// Keep a collider in step with one loose thing.
export function lodge(col, q) {
  if (q.gone || q.by != null || !SOLID.includes(q.kind)) return col.unset(q.id);
  col.set(q.id, solidAt(q.kind, q.x, q.y, q.z, q.yaw), q.x, q.y + 0.5, q.z, 0.86);
}
export function addProp(b, kind, mat, solid) {
  if (kind === "crate") {
    b.box(-0.45, 0, -0.45, 0.45, 0.9, 0.45, mat, tint(WOOD, 1.25), 0, solid);
    for (const y of [0.04, 0.72]) b.box(-0.49, y, -0.49, 0.49, y + 0.14, 0.49, mat, tint(WOOD, 0.8), 0, false);
  } else if (kind === "barrel") {
    b.tube([[0, 0, 0], [0, 0.25, 0], [0, 0.5, 0], [0, 0.75, 0], [0, 1, 0]], [0.36, 0.43, 0.46, 0.43, 0.36], 12, mat, tint(WOOD, 1.05), { solid });
    for (const y of [0.2, 0.74]) b.tube([[0, y, 0], [0, y + 0.08, 0]], [0.45, 0.45], 12, mat, hex(0x4c4a48), { solid: false });
  } else if (kind === "pot")
    b.tube([[0, 0, 0], [0, 0.2, 0], [0, 0.5, 0], [0, 0.78, 0], [0, 0.88, 0], [0, 0.95, 0]], [0.24, 0.42, 0.48, 0.3, 0.24, 0.34], 12, mat, hex(0xc06a42), { solid });
}
export function propMesh(kind) {
  const b = new Builder();
  addProp(b, kind, "prop", false);
  return b.mats.prop;
}
