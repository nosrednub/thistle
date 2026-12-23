// Painted textures, made in the browser.
import * as THREE from "three";
import { stream } from "../shared/world.js";

const mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = stream("woodcuts", "paint"), r = () => rnd.next(), grid = Float32Array.from({ length: 65536 }, r);
function noise(x, y, n) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), at = (p, q) => grid[(p & (n - 1)) + 256 * (q & (n - 1))];
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
}
function canvas(size, paint) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  paint(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const cache = {};
export const grain = (kind) => (cache[kind] ||= canvas(512, (ctx, N) => {
  const d = ctx.createImageData(N, N), p = d.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i / N, y = j / N, f = (s) => noise(x * s, y * s, s) - 0.5, low = f(4), mid = f(16), small = f(64), dust = f(256), fine = r() - 0.5;
    let v = 205 + low * 42 + mid * 37 + small * 42 + dust * 39 + fine * 18;
    if (kind === "bark") {
      const u = x + 0.139 * low + 0.038 * mid + 0.011 * small + 0.006 * dust, a = noise(u * 32, y * 4, 32), b = noise(u * 96, y * 8, 32), ridge = Math.cos(2 * Math.PI * (u * 14 + 0.32 * b));
      v = 144 + 25 * ridge + 61 * a + 32 * b + small * 61 + dust * 43 + fine * 35 - 62 * smooth(0.72, 1, -ridge) - 52 * smooth(0.75, 1, b);
    } else if (kind === "rock") {
      const t = y + 0.19 * low + 0.033 * mid + 0.009 * small;
      v += 17 * dust + 15 * fine + 5 * Math.sin(t * 44) + 4 * Math.cos(t * 138) - 20 * smooth(0.91, 1, Math.sin(t * 69.115));
    } else v += 45 * mid + 35 * dust + 25 * fine;
    const k = (j * N + i) * 4;
    p[k] = v + 4; p[k + 1] = v; p[k + 2] = v - 6; p[k + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  if (kind === "bark") for (let i = 0; i < 560; i++) {
    const x = r() * N, y = r() * N, l = 8 + r() * 85;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 12 * r() - 6, y + l * 0.55, x + 11 * r() - 5, y + l);
    ctx.strokeStyle = i % 3 ? "#361e1244" : "#ffe4b644";
    ctx.lineWidth = r() * 2 + 0.4;
    ctx.stroke();
  } else if (kind === "earth") for (let i = 0; i < 4200; i++) {
    const l = 1 + r() ** 3 * 7;
    ctx.fillStyle = ["#553e2955", "#73593552", "#ffeda966", "#fbfbe944"][i % 4];
    ctx.beginPath();
    ctx.ellipse(r() * N, r() * N, l, l * 0.42, r() * 6, 0, 7);
    ctx.fill();
  }
}));
export const spray = (kind) => (cache["s" + kind] ||= canvas(256, (ctx, N) => {
  const leaf = (x, y, a, w, l, v) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-w, -l * 0.5, 0, -l);
    ctx.quadraticCurveTo(w, -l * 0.6, 0, 0);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -l);
    ctx.quadraticCurveTo(w, -l * 0.6, 0, 0);
    ctx.fillStyle = "#fffeed36";
    ctx.fill();
    ctx.restore();
  };
  if (kind === "needle") {
    // A fir bough: a stem, side twigs that shorten to the tip, and needles thick along each
    const twig = (x, y, a, l) => { for (let t = 0; t < l; t += 3) { const k = t / l, px = x + Math.sin(a) * t, py = y - Math.cos(a) * t; for (const q of [-1, 1]) leaf(px, py, a + q * (0.75 + 0.3 * r()) * (1 - k * 0.55), 1.5, 9 + (1 - k) * 9 + r() * 5, (120 + 110 * k + 30 * r()) | 0); } };
    for (let i = 0; i < 15; i++) { const k = i / 15, y = N - 6 - k * 205, l = 118 * Math.sin(0.55 + 2.35 * (1 - k)) ** 0.7 * (0.35 + 0.65 * (1 - k)) + 12; for (const q of [-1, 1]) twig(128, y, q * (1.12 - k * 0.45), l * (0.85 + r() * 0.2)); }
    twig(128, N - 4, 0, 244);
  } else if (kind === "grass") for (let i = 0; i < 58; i++) {
    const x = 58 + r() * 140, dx = (x - 128) * 0.69 + 40 * r() - 20, l = 30 + r() ** 1.5 * 200, w = 2.5 + 6 * r(), v = 143 + 109 * r();
    ctx.beginPath();
    ctx.moveTo(x - w, N);
    ctx.quadraticCurveTo(x, N - l * 0.73, x + dx, N - l);
    ctx.quadraticCurveTo(x + w, N - l * 0.65, x + w, N);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fill();
  } else if (kind === "fern") {
    for (const s of [-1, 1]) for (let i = 0; i < 21; i++) {
      const t = i / 21;
      leaf(128, 252 - 232 * t, s * (1.33 - t * 0.68), 8 + 6 * (1 - t), 12 + 91 * Math.sin((t + 0.07) * Math.PI) ** 0.84, 175 + 75 * r());
    }
    ctx.fillStyle = "#efeccd";
    ctx.fillRect(126, 17, 4, 239);
  } else for (let i = 0; i < 210; i++) {
    const a = r() * 6.283, b = 100 * Math.sqrt(r()), x = 128 + Math.cos(a) * b, y = 128 + Math.sin(a) * b;
    leaf(x, y, r() * 5 - 2.5, 7 + r() * 13, 14 + r() * 20, 104 + 67 * r() + 69 * (1 - y / N));
  }
}));
