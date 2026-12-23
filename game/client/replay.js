// The round again from above, in a few seconds: where everyone went, and how close it got.
import { RADIUS } from "../shared/world.js";
import { coat } from "./rabbit.js";

const N = 150, SIZE = 420, SPAN = RADIUS + 5, LENGTH = 16;
function ground(w) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), d = g.createImageData(N, N);
  c.width = c.height = N;
  const at = (i) => ((i + 0.5) / N - 0.5) * 2 * SPAN, H = (i, j) => w.height(at(i), at(j)), base = [(w.mood.grass >> 16) & 255, (w.mood.grass >> 8) & 255, w.mood.grass & 255];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = at(i), z = at(j), r = Math.hypot(x, z), h = H(i, j), lit = 1 + Math.max(-0.45, Math.min(0.5, (h - H(i + 1, j + 1)) * 0.35)), wet = w.water(x, z) > h, t = w.trail(x, z) * 0.6, k = (j * N + i) * 4;
    const col = wet ? [70, 140, 150] : base.map((v, q) => (v * (1 - t) + [176, 150, 112][q] * t) * lit + 26);
    for (let q = 0; q < 3; q++) d.data[k + q] = col[q];
    d.data[k + 3] = r > RADIUS + 1 ? Math.max(0, 255 - (r - RADIUS - 1) * 70) : 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}
const SHAPE = { tree: "#5a4030", house: "#a5523a", tower: "#8d8778", ruins: "#b9ad96", rocks: "#8b8580", acorn: "#a9713a", grove: "#c5483c", owl: "#9a948a", log: "#6b4c37" };
export class Replay {
  constructor(canvas) {
    this.c = canvas;
    canvas.width = canvas.height = SIZE;
    this.clear();
  }
  clear() {
    this.parts = [];
    this.t = 0;
    this.map = this.info = null;
  }
  add(m, w) {
    if (!m.part) this.clear(), (this.info = m), (this.world = w);
    this.parts[m.part] = m.f;
    this.f = this.parts.flat();
  }
  draw(dt) {
    if (!this.info || !this.f?.length) return;
    const g = this.c.getContext("2d"), last = this.f.length - 1, w = this.world;
    this.map ||= ground(w);
    this.t += dt / LENGTH;
    if (this.t > 1.15) this.t = 0;
    const now = Math.min(1, this.t) * last, X = (v) => (v / 5 / SPAN / 2 + 0.5) * SIZE, dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    g.clearRect(0, 0, SIZE, SIZE);
    g.drawImage(this.map, 0, 0, SIZE, SIZE);
    for (const s of w.sites) if (SHAPE[s.kind]) dot(X(s.x * 5), X(s.z * 5), s.r * 3.1, SHAPE[s.kind] + "66");
    const { who, ev, lamps } = this.info, lit = ev.filter((e) => e[1] === "lit" && e[0] <= now);
    for (const i of lamps) { const l = w.lanterns[i], on = lit.some((e) => Math.abs(e[2] / 5 - l.x) < 1 && Math.abs(e[3] / 5 - l.z) < 1); if (on) dot(X(l.x * 5), X(l.z * 5), 13, "#ffd86a55"); dot(X(l.x * 5), X(l.z * 5), 5, on ? "#ffe9a0" : "#2a2a30"); }
    g.lineJoin = g.lineCap = "round";
    who.forEach((p, k) => {
      const c = coat(p.color).scarf, from = Math.max(0, Math.floor(now) - 28), pts = [];
      for (let i = from; i <= Math.floor(now); i++) if (this.f[i][k]) pts.push(this.f[i][k]);
      const a = this.f[Math.floor(now)][k], b = this.f[Math.min(last, Math.floor(now) + 1)][k] || a;
      if (!a) return;
      const u = now % 1, x = X(a[0] + (b[0] - a[0]) * u), y = X(a[1] + (b[1] - a[1]) * u);
      g.strokeStyle = c; g.lineWidth = 3; g.globalAlpha = 0.65;
      g.beginPath(); pts.forEach((q, i) => g[i ? "lineTo" : "moveTo"](X(q[0]), X(q[1]))); g.lineTo(x, y); g.stroke();
      g.globalAlpha = a[2] === 2 ? 0.35 : 1;
      dot(x, y, a[2] === 1 ? 9 : 6, "#fff"); dot(x, y, a[2] === 1 ? 7 : 4.5, c);
      g.font = "600 13px system-ui"; g.textAlign = "center"; g.lineWidth = 3; g.strokeStyle = "#1d2a2cbb"; g.fillStyle = "#fff";
      const name = a[2] === 1 ? `${p.name} (seeking)` : p.name;
      g.strokeText(name, x, y - 13); g.fillText(name, x, y - 13);
      g.globalAlpha = 1;
    });
    // Moments worth pointing at, each ringed for a second or so.
    for (const [t, kind, x, z] of ev) {
      const age = ((now - t) / last) * LENGTH;
      if (age < 0 || age > 1.6 || kind === "lit") continue;
      g.globalAlpha = 1 - age / 1.6; g.lineWidth = 3; g.strokeStyle = kind === "found" ? "#ffd257" : "#fff";
      g.beginPath(); g.arc(X(x), X(z), 10 + age * 16, 0, 7); g.stroke();
      g.font = "700 14px system-ui"; g.textAlign = "center"; g.fillStyle = g.strokeStyle;
      g.fillText(kind === "found" ? "Found!" : "So close!", X(x), X(z) + 32);
      g.globalAlpha = 1;
    }
  }
}
