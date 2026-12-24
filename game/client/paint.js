// Leaves, painted in the browser. Every other surface is in surface.js.
import * as THREE from "three";
import { stream } from "../shared/world.js";

const rnd = stream("woodcuts", "paint"), r = () => rnd.next();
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
// Sprays of leaves on their twigs. Colours lean around white; each tree tints its own.
export const spray = (kind) => (cache["s" + kind] ||= canvas(512, (ctx, N) => {
  const leaf = (x, y, a, w, l, c, vein = true) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-w * 1.2, -l * 0.25, -w * 0.9, -l * 0.75, 0, -l); ctx.bezierCurveTo(w * 0.9, -l * 0.75, w * 1.2, -l * 0.25, 0, 0);
    ctx.fillStyle = `rgb(${c.map((q) => Math.max(0, Math.min(255, q)) | 0)})`; ctx.fill();
    if (vein) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -l); ctx.bezierCurveTo(w * 0.9, -l * 0.75, w * 1.2, -l * 0.25, 0, 0); ctx.fillStyle = "#ffffe026"; ctx.fill(); ctx.strokeStyle = "#1a200c50"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -l * 0.92); ctx.stroke(); }
    ctx.restore();
  };
  const stem = (x, y, a, l, w) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; ctx.strokeStyle = "#5b4630"; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X, Y); ctx.stroke(); return [X, Y]; };
  if (kind === "needle") {
    // A spruce bough: a stem with side twigs hanging clear of each other, bristling with needles
    const twig = (x, y, a, l, fat = 1) => { let px = x, py = y, b = a; const bend = (r() - 0.5) * 0.5; for (let t = 0; t < l; t += 2.6) { const k = t / l; b = a + bend * k; px += Math.sin(b) * 2.6; py -= Math.cos(b) * 2.6; ctx.fillStyle = "#4b3a28"; ctx.fillRect(px - 1.3 * fat, py - 1.3 * fat, 2.6 * fat, 2.6 * fat); for (const q of [-1, 1, -0.45, 0.45]) { const v = 78 + 85 * k + 62 * r() * r(); leaf(px, py, b + q * (0.95 + 0.3 * r()) * (1 - k * 0.55), 1.25, (9 + (1 - k) * 6 + r() * 5) * fat, [v * (0.86 + 0.14 * k), v, v * (0.8 - 0.1 * k)], false); } } };
    for (let i = 0; i < 13; i++) { const k = i / 13, y = N - 26 - k * 420, l = (232 * Math.sin(0.5 + 2.45 * (1 - k)) ** 0.8 * (0.4 + 0.6 * (1 - k)) + 24); for (const q of [-1, 1]) { const L = l * (0.68 + r() * 0.42), a = q * (1.02 - k * 0.4) + (r() - 0.5) * 0.2, Y = y + (r() - 0.5) * 16; twig(256, Y, a, L); if (L > 90) for (const [u, e] of [[0.4, 0.42], [0.62, 0.32]]) twig(256 + Math.sin(a) * L * u, Y - Math.cos(a) * L * u, a - q * 0.62, L * e, 0.85); } }
    twig(256, N - 6, 0, 486, 1.1);
  } else if (kind === "fern") {
    for (const s of [-1, 1]) for (let i = 0; i < 30; i++) { const t = i / 30, v = 150 + 85 * r(); leaf(256, 504 - 464 * t, s * (1.33 - t * 0.68), 12 + 9 * (1 - t), 24 + 185 * Math.sin((t + 0.07) * Math.PI) ** 0.84, [v, v, v * 0.92]); }
    ctx.fillStyle = "#b9b48a"; ctx.fillRect(253, 34, 6, 478);
  } else {
    const bloom = kind === "blossom", clump = (x, y) => {
      if (!bloom) { for (let j = 0; j < 10; j++) { const v = 84 + 78 * r() + j * 9, w = r(); leaf(x + (r() - 0.5) * 30, y + (r() - 0.5) * 30, r() * 6.28, 6 + 3.6 * r(), 19 + 11 * r(), [v * (0.94 + w * 0.2), v, v * (0.78 + w * 0.08)]); } return; }
      if (r() < 0.16) for (let j = 0; j < 3; j++) leaf(x, y, r() * 6.28, 6, 24, [92, 120, 52]);
      for (let j = 0; j < 7; j++) { const cx = x + (r() - 0.5) * 46, cy = y + (r() - 0.5) * 46, R = 7 + r() * 4.5, v = 158 + 97 * r(), a = r() * 6; for (let q = 0; q < 5; q++) leaf(cx, cy, a + q * 1.257, R * 0.55, R * 1.2, [v, v * (0.93 + 0.05 * r()), v * 0.97], false); ctx.fillStyle = "#b0555e"; ctx.beginPath(); ctx.arc(cx, cy, R * 0.2, 0, 7); ctx.fill(); }
    };
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + r() * 0.5; let x = 256, y = 256, b = a; for (let k = 0; k < 6; k++) { const l = 27 + r() * 13; [x, y] = stem(x, y, b, l, 5 - k * 0.7); b += (r() - 0.5) * 0.7; if (k > 0 || r() < 0.4) clump(x, y); if (r() < 0.75) { const [u, w] = stem(x, y, b + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.4), 32 + r() * 22, 2); clump(u, w); } } }
  }
}));
