// Seeded randomness and noise. Only + - * / and sqrt touch the land, so every browser grows
// exactly the same world from the same name.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export function hash(...key) {
  let h = 2166136261;
  for (const c of key.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
export function stream(...key) {
  let a = hash(...key);
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), int: (n) => Math.floor(next() * n), pick: (l) => l[Math.floor(next() * l.length)], sign: () => (next() < 0.5 ? -1 : 1),
    shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; } };
}
const G = [1, 0, -1, 0, 0, 1, 0, -1, 0.70710678, 0.70710678, -0.70710678, 0.70710678, 0.70710678, -0.70710678, -0.70710678, -0.70710678];
export class Noise {
  constructor(...key) {
    const r = stream(...key), p = r.shuffle(Array.from({ length: 256 }, (_, i) => i));
    this.p = new Uint8Array(512).map((_, i) => p[i & 255]);
    this.v = new Float64Array(512).map((_, i) => p[i & 255] / 127.5 - 1);
  }
  // Gradient noise, about -1 to 1
  at(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), p = this.p, a = X & 255, b = Y & 255;
    x -= X; y -= Y;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), A = p[a] + b, B = p[a + 1] + b;
    const g = (h, x, y) => { h = (h & 7) << 1; return G[h] * x + G[h + 1] * y; };
    const n0 = g(p[A], x, y), n1 = g(p[B], x - 1, y), n2 = g(p[A + 1], x, y - 1), n3 = g(p[B + 1], x - 1, y - 1), q = n0 + (n1 - n0) * u;
    return (q + (n2 + (n3 - n2) * u - q) * v) * 1.5;
  }
  fbm(x, y, o = 4) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * this.at(x, y); a *= 0.5; const t = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2; x = t; } return s; }
  // Sharp crests with quiet valleys, 0 to 1
  ridge(x, y, o = 5) { let s = 0, a = 0.5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(this.at(x, y)); n *= n * w; w = clamp(n * 1.8, 0, 1); s += n * a; a *= 0.5; const t = x * 1.6 + y * 1.2; y = y * 1.6 - x * 1.2; x = t; } return s; }
  // Smooth value noise in space, -1 to 1
  at3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), p = this.p, v = this.v, a = X & 255, b = Y & 255, c = Z & 255;
    x -= X; y -= Y; z -= Z; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
    const A = p[a] + b, B = p[a + 1] + b, AA = p[A] + c, AB = p[A + 1] + c, BA = p[B] + c, BB = p[B + 1] + c;
    const q0 = v[AA] + (v[BA] - v[AA]) * x, q1 = v[AB] + (v[BB] - v[AB]) * x, q2 = v[AA + 1] + (v[BA + 1] - v[AA + 1]) * x, q3 = v[AB + 1] + (v[BB + 1] - v[AB + 1]) * x, r0 = q0 + (q1 - q0) * y;
    return r0 + (q2 + (q3 - q2) * y - r0) * z;
  }
}
