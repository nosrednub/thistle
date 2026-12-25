// The map: the whole island drawn as a chart, for finding your way, for search areas, and for
// watching the round again afterwards.
import { N, S, HALF, REGIONS } from "../shared/world.js";
import { coat } from "./rabbit.js";
import { chartCaves } from "./deep.js";

const PX = 2, SIZE = N * PX, { min, max, hypot, PI } = Math, rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const TONE = { deepwood: 0x6f8f55, birch: 0xc2b25c, blossom: 0xd9b0a8, vale: 0xa9c06c, heath: 0xb0a573, marsh: 0x8e9f6c, mesa: 0xd39a66, glen: 0x7fa79a, coast: 0xb9c486, peaks: 0xa9aba0 };
const CROWN = { deepwood: "#476b3b", birch: "#c08a2c", blossom: "#d9809a", vale: "#6c9140", heath: "#8a7a48", marsh: "#6b7d48", mesa: "#8a7040", glen: "#5c6db0", coast: "#6f9150", peaks: "#46694f" };
export class Chart {
  constructor(w) {
    this.w = w;
    const c = (this.base = document.createElement("canvas")), g = c.getContext("2d"), small = document.createElement("canvas"), k2 = small.getContext("2d"), { h, wet, path, biome } = w;
    c.width = c.height = SIZE; small.width = small.height = N;
    const img = k2.createImageData(N, N), tone = w.regions.map((q) => rgb(TONE[q.kind]));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, y = h[k], sea = wet[k] > 0.05 ? wet[k] : 0, deep = sea - y; let q;
      if (deep > 0) { const u = min(1, deep / 9), ring = deep < 1.3 ? 26 : deep < 3.4 && deep > 2.9 ? 12 : 0; q = [150 - 66 * u + ring, 190 - 62 * u + ring, 188 - 46 * u + ring]; }
      else {
        const e = h[min(N * N - 1, k + 1)], s = h[min(N * N - 1, k + N)], lit = max(0.55, min(1.3, 1 + ((y - e) + (y - s)) * 0.11)), t = tone[biome[k]], snow = max(0, min(1, (y - 98) / 22)), sand = y < 2.6 ? 0.7 : 0, p = path[k] > 0.35 ? 0.65 : 0;
        q = [0, 1, 2].map((n) => { let v = t[n]; v += ([232, 214, 170][n] - v) * sand; v += ([246, 248, 250][n] - v) * snow; v = v * lit; return v + ([226, 200, 152][n] - v) * p; });
        if (Math.floor(y / 20) !== Math.floor(e / 20) || Math.floor(y / 20) !== Math.floor(s / 20)) q = q.map((v) => v * 0.9);
      }
      // Up among the clouds: pale air, darker beneath the islands, and an inked edge
      if (w.sky) { const e = w.sky.brink[k], b = w.sky.brink[max(0, k - 3 * N - 3)]; if (e < 0) { const u = 0.5 + 0.5 * Math.sin(i * 0.11 + 3 * Math.sin(j * 0.07)) * Math.sin(j * 0.13 + 2 * Math.sin(i * 0.05)), d = b > 0 ? 34 : 0; q = [206 + 22 * u - d, 218 + 16 * u - d, 230 + 10 * u - d * 0.7]; } else if (e < 2.2) q = q.map((v) => v * 0.62); }
      img.data.set([q[0], q[1], q[2], 255], k * 4);
    }
    k2.putImageData(img, 0, 0);
    g.imageSmoothingQuality = "high"; g.drawImage(small, 0, 0, SIZE, SIZE);
    const X = (v) => ((v + HALF) / S) * PX;
    if (w.deep) chartCaves(g, w, X, PX / S);
    for (const f of w.flora) { if ((w.deep && w.deep.under[Math.round((f.z + HALF) / S) * N + Math.round((f.x + HALF) / S)] && f.out) || !f.k.tree) continue; const x = X(f.x), y = X(f.z), r = f.k.kind === "pine" ? 1.9 : 2.7; g.fillStyle = "#2a332822"; g.beginPath(); g.arc(x + 0.8, y + 1, r, 0, 7); g.fill(); g.fillStyle = f.k.kind === "pine" ? "#3f6550" : CROWN[w.regions[f.g].kind]; g.beginPath(); if (f.k.kind === "pine") (g.moveTo(x, y - 3), g.lineTo(x + 2, y + 1.6), g.lineTo(x - 2, y + 1.6)); else g.arc(x, y, r, 0, 7); g.fill(); }
    g.strokeStyle = "#4a3a2a66"; g.lineWidth = 0.9; for (const q of w.ropes) if (!q.steep) (g.beginPath(), g.moveTo(X(q.a.x), X(q.a.z)), g.lineTo(X(q.b.x), X(q.b.z)), g.stroke());
    for (const t of w.things) { const x = X(t.x), y = X(t.z), k = t.k.kind, n = 1; g.strokeStyle = "#3a2c22"; g.lineWidth = 0.8;
      if (["cottage", "burrow", "tent", "stall"].includes(k)) { const r = k === "cottage" ? 5 : 3.4; g.fillStyle = k === "burrow" ? "#6d8f4a" : "#b5563a"; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 0.95); g.lineTo(x + r, y); g.fill(); g.stroke(); g.fillStyle = "#f1e3c6"; g.fillRect(x - r * 0.7, y, r * 1.4, r * 0.8); g.strokeRect(x - r * 0.7, y, r * 1.4, r * 0.8); }
      else if (k === "tower") { g.fillStyle = "#e6dcc4"; g.fillRect(x - 2.4, y - 7, 4.8, 10); g.strokeRect(x - 2.4, y - 7, 4.8, 10); g.fillStyle = "#b5563a"; g.beginPath(); g.moveTo(x - 3.6, y - 7); g.lineTo(x, y - 12); g.lineTo(x + 3.6, y - 7); g.fill(); g.stroke(); }
      else if (k === "elder") { g.fillStyle = "#4c7038"; for (const [a, b, r] of [[-4, -3, 5], [4, -3, 5], [0, -7, 6]]) (g.beginPath(), g.arc(x + a, y + b, r, 0, 7), g.fill()); g.fillStyle = "#6b4a32"; g.fillRect(x - 1.6, y - 1, 3.2, 7); }
      else if (["cave", "arch", "ruin", "pile", "spires", "stones", "wreck"].includes(k)) { g.fillStyle = k === "wreck" ? "#7d5a3c" : "#a39a8c"; g.beginPath(); g.arc(x, y, 4.4, PI, 0); g.lineTo(x + 4.4, y + 2.6); g.lineTo(x - 4.4, y + 2.6); g.closePath(); g.fill(); g.stroke(); if (k === "cave" || k === "arch") { g.fillStyle = "#2c2622"; g.beginPath(); g.arc(x, y + 0.6, 2.1, PI, 0); g.lineTo(x + 2.1, y + 2.6); g.lineTo(x - 2.1, y + 2.6); g.fill(); } }
      else if (k === "isle") { g.fillStyle = "#ffffff66"; g.beginPath(); g.ellipse(x + 3, y + 4, 9, 5, 0, 0, 7); g.fill(); g.fillStyle = "#8fae5c"; g.beginPath(); g.ellipse(x, y - 3, 7, 4.4, 0, 0, 7); g.fill(); g.stroke(); }
    }
    if (w.sky) for (const t of w.things) if (t.k.kind === "skyship") { const x = X(t.x), y = X(t.z); g.save(); g.translate(x, y); g.rotate(-t.yaw); g.fillStyle = "#7d5a3c"; g.strokeStyle = "#3a2c22"; g.beginPath(); g.ellipse(0, 0, 3, 8.5, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#efe2c4"; g.beginPath(); g.ellipse(0, 0, 1.8, 6, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = w.sky ? "#5f9fc4" : "#e9f8ff"; for (const u of w.updrafts) (g.beginPath(), g.arc(X(u.x), X(u.z), 1.8, 0, 7), g.fill());
  }
  // v: { x, z, m } centre and metres across. o: what to draw on top.
  draw(g, W, H, v, o = {}) {
    const k = W / v.m, X = (x) => (x - v.x) * k + W / 2, Z = (z) => (z - v.z) * k + H / 2, u = o.unit || 1, w = this.w;
    g.save(); g.fillStyle = "#5480a0"; g.globalAlpha = 1; g.fillStyle = w.sky ? "rgb(217,226,235)" : "rgb(84,128,142)"; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = "high"; g.drawImage(this.base, X(-HALF - S / 2), Z(-HALF - S / 2), N * S * k, N * S * k);
    const disc = (x, z, r, fill, line, lw = 2) => { g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); if (fill) (g.fillStyle = fill), g.fill(); if (line) (g.strokeStyle = line), (g.lineWidth = lw * u), g.stroke(); };
    g.textAlign = "center"; g.lineJoin = "round";
    const word = (t, x, y, size, c, halo = "#fff8e6cc", weight = "") => { g.font = `${weight} ${size * u}px "Iowan Old Style", Palatino, Georgia, serif`; g.lineWidth = 3.4 * u; g.strokeStyle = halo; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    // Names give way to whatever was written before them, so the most useful go first.
    const taken = [], fit = (t, x, y, size, ...rest) => { g.font = `600 ${size * u}px "Iowan Old Style", Palatino, Georgia, serif`; const w = g.measureText(t).width / 2 + 3 * u, h = size * u; if (taken.some((q) => x - w < q[2] && x + w > q[0] && y - h < q[3] && y + 4 * u > q[1])) return false; taken.push([x - w, y - h, x + w, y + 4 * u]); word(t, x, y, size, ...rest); return true; };
    if (o.ring) disc(o.ring.x, o.ring.z, o.ring.r * k, "#ffcf5a22", "#c8662a", 3);
    for (const q of o.rumours || []) (disc(q.x, q.z, q.r * k, "#ff8a3c24", "#fff8e6aa", 5), disc(q.x, q.z, q.r * k, null, "#f0701c", 2.8));
    if (o.den) disc(o.den.x, o.den.z, max(3 * u, 12 * k), "#8fd8c844", "#2f8c80", 2);
    if (o.course) { const line = (c, w, d) => { g.strokeStyle = c; g.lineWidth = w * u; g.setLineDash(d); g.beginPath(); o.course.trail.forEach(([x, z], i) => g[i ? "lineTo" : "moveTo"](X(x), Z(z))); g.stroke(); g.setLineDash([]); }; line("#fff8e6bb", 5, []); line("#c8553d", 2.4, [6 * u, 4 * u]); for (const q of [...o.course.gates].reverse()) disc(q.x, q.z, (q.next ? 9 : 5) * u, q.next ? "#ffcf4a" : "#c8553d", "#fff8e6", 2); }
    if (o.names) for (const q of o.rumours || []) if (q.r * k > 52 * u) fit(q.text, X(q.x), Z(q.z) - q.r * k + 20 * u, 13.5, "#a33c0c", undefined, "700");
    if (o.names) {
      for (const q of o.fires || []) if (q.meet) fit(q.name, X(q.x), Z(q.z) + 24 * u, 12, "#7a3512", undefined, "700");
      for (const q of w.regions) if (!q.quiet && (!q.small || k > 1.1)) [0, 22, -22].some((o) => fit(q.name, X(q.x), Z(q.z) + (o - (w.deep ? 12 : 0)) * u, q.small ? 13 : w.deep ? 16 : 18, "#4a3524", undefined, "italic 600"));
      if (k > 0.75) for (const q of w.places) if (q.kind !== "secret" && q.kind !== "small" && (!w.deep || v.m < 330 || q.kind === "mouth")) fit(q.name, X(q.x), Z(q.z) + 19 * u, 12.5, "#3a2c22", undefined, "600");
    }
    for (const q of o.fires || []) { const x = X(q.x), y = Z(q.z), r = (q.meet ? 11 : 8) * u; g.globalAlpha = q.found || q.meet ? 1 : 0.55; if (q.meet) disc(q.x, q.z, r * 1.35, "#ffcf5a55", "#c8662a", 2); g.fillStyle = q.found || q.meet ? "#e8792b" : "#7c7266"; g.strokeStyle = "#fff8e6"; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(x, y - r); g.bezierCurveTo(x + r * 1.1, y - r * 0.1, x + r * 0.7, y + r * 0.9, x, y + r * 0.9); g.bezierCurveTo(x - r * 0.7, y + r * 0.9, x - r * 1.1, y - r * 0.1, x, y - r); g.fill(); g.stroke(); if (o.names && k > 0.75 && q.found && !q.meet && !w.deep) fit(q.name, x, y + 24 * u, 12, "#7a3512", undefined, "700"); g.globalAlpha = 1; }
    // An animal in need: a paw on a green ground. One that is leading you: the same on gold.
    for (const q of o.friends || []) { const x = X(q.x), y = Z(q.z); disc(q.x, q.z, 9.5 * u, q.free ? "#f2b632" : "#3f8a4c", "#fff8e6", 2); g.fillStyle = "#fff8e6"; for (const [a, b, r, s] of [[0, 2.2, 3.5, 2.7], [-4, -1.4, 1.5, 1.9], [-1.5, -4, 1.5, 1.9], [1.5, -4, 1.5, 1.9], [4, -1.4, 1.5, 1.9]]) (g.beginPath(), g.ellipse(x + a * u, y + b * u, r * u, s * u, 0, 0, 7), g.fill()); }
    for (const q of o.stars || []) { const x = X(q.x), y = Z(q.z), r = 8 * u; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI - PI / 2, d = i % 2 ? r * 0.45 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fillStyle = "#ffcf4a"; g.strokeStyle = "#7a4a10"; g.lineWidth = 1.6 * u; g.fill(); g.stroke(); }
    for (const b of o.birds || []) (disc(b.x, b.z, 9 * u, "#ffffffcc", "#1d2a2c", 2), word("Birds", X(b.x), Z(b.z) - 14 * u, 13, "#1d2a2c", undefined, "700"));
    for (const q of o.trails || []) { g.strokeStyle = q.color; g.lineWidth = 3 * u; g.globalAlpha = 0.7; g.beginPath(); q.pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](X(p[0]), Z(p[1]))); g.stroke(); g.globalAlpha = 1; }
    for (const q of o.rings || []) { g.globalAlpha = q.a; disc(q.x, q.z, q.r * u, null, q.color, 3); word(q.text, X(q.x), Z(q.z) + 30 * u, 14, "#7a2c12", undefined, "700"); g.globalAlpha = 1; }
    if (o.pin) { const x = X(o.pin.x), y = Z(o.pin.z); g.fillStyle = "#cf4a2c"; g.strokeStyle = "#fff"; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 12 * u, y - 14 * u, x - 7 * u, y - 25 * u, x, y - 25 * u); g.bezierCurveTo(x + 7 * u, y - 25 * u, x + 12 * u, y - 14 * u, x, y); g.fill(); g.stroke(); }
    for (const p of o.people || []) {
      const x = X(p.x), y = Z(p.z), r = 8 * u; g.globalAlpha = p.dim ? 0.4 : 1;
      if (p.yaw != null) { g.save(); g.translate(x, y); g.rotate(PI - p.yaw); g.beginPath(); g.moveTo(0, -r * 1.75); g.lineTo(r * 1.05, r); g.lineTo(0, r * 0.45); g.lineTo(-r * 1.05, r); g.closePath(); g.fillStyle = p.color; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2.4 * u; g.stroke(); g.restore(); } else disc(p.x, p.z, p.big ? r * 1.1 : r * 0.75, p.color, "#fff", 2.4);
      if (p.name) word(p.name, x, y - 14 * u, 13, "#1d2a2c", undefined, "700"); g.globalAlpha = 1;
    }
    if (o.cross) { g.strokeStyle = "#1d2a2c"; g.lineWidth = 2.5 * u; g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) (g.moveTo(W / 2 + a * 6 * u, H / 2 + b * 6 * u), g.lineTo(W / 2 + a * 16 * u, H / 2 + b * 16 * u)); g.stroke(); }
    g.restore();
  }
}
export const whole = 1010;

// The round again from above, in a quarter of a minute.
export class Replay {
  constructor(canvas) { this.c = canvas; canvas.width = canvas.height = 640; this.clear(); }
  clear() { this.parts = []; this.t = 0; this.info = null; this.f = []; }
  add(m) { if (!m.part) this.clear(), (this.info = m); this.parts[m.part] = m.f; this.f = this.parts.flat(); }
  draw(dt, chart, ring) {
    if (!this.info || !this.f.length || !chart) return;
    const last = this.f.length - 1, { who, ev } = this.info, LEN = 16; this.t = this.t > 1.2 ? 0 : this.t + dt / LEN;
    const now = min(1, this.t) * last, i0 = Math.floor(now), people = [], trails = [], rings = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const row of this.f) for (const q of row) if (q) (x0 = min(x0, q[0])), (x1 = max(x1, q[0])), (z0 = min(z0, q[1])), (z1 = max(z1, q[1]));
    who.forEach((p, k) => { const a = this.f[i0][k], b = this.f[min(last, i0 + 1)][k] || a, color = coat(p.color).scarf; if (!a) return; const u = now % 1, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u; trails.push({ color, pts: [...this.f.slice(max(0, i0 - 60), i0 + 1).map((r) => r[k]).filter(Boolean), [x, z]] }); people.push({ x, z, color, big: a[2] === 1, dim: a[2] === 2, name: a[2] === 1 ? `${p.name} (${ring ? "it" : "seeking"})` : p.name }); });
    for (const [t, kind, x, z] of ev) { const age = ((now - t) / max(1, last)) * LEN; if (age >= 0 && age < 1.8) rings.push({ x, z, r: 12 + age * 18, a: 1 - age / 1.8, color: "#cf4a2c", text: { found: "Found!", near: "So close!", birds: "Birds!", tag: "Tagged!", star: "Star!", wind: "Up!", home: "Home!" }[kind] || kind }); }
    chart.draw(this.c.getContext("2d"), 640, 640, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, m: max(150, (x1 - x0) * 1.3, (z1 - z0) * 1.3) }, { people, trails, rings, ring, names: true, unit: 1.3 });
  }
}
