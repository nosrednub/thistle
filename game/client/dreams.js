// Whoever stands still long enough sits down, and then nods off. What they dream of floats above their
// head, for everybody to see: do not sleep on the job.
import * as THREE from "three";
const SIZE = 160, dot = (g, x, y, r) => (g.moveTo(x + r, y), g.arc(x, y, r, 0, 7));
const blob = (g, fill, ...list) => { g.fillStyle = fill; g.beginPath(); for (const [x, y, r] of list) dot(g, x, y, r); g.fill(); };
const shape = (g, fill, path, line = "#5a3b22", w = 3) => { const p = new Path2D(path); g.fillStyle = fill; g.fill(p); if (line) (g.strokeStyle = line), (g.lineWidth = w), (g.lineJoin = "round"), g.stroke(p); };
// Drawn about the middle of the cloud, some 60 across: one favourite thing each
const LIKES = [
  (g) => { shape(g, "#5f9a3c", "M8 -20C4 -34 12 -40 16 -40 16 -32 24 -36 28 -32 24 -24 18 -18 12 -14Z"); shape(g, "#f08a35", "M4 -20C16 -22 22 -12 16 -2L-22 30C-27 33 -29 29 -27 25Z"); g.beginPath(); g.moveTo(8, -6); g.lineTo(1, -10); g.moveTo(-4, 6); g.lineTo(-10, 2); g.stroke(); }, // a carrot
  (g) => { shape(g, "#6fa548", "M0 -24C8 -38 24 -34 26 -26 16 -20 6 -20 0 -24Z"); g.strokeStyle = "#5a3b22"; for (const [x, y] of [[-16, -12], [0, -14], [16, -12], [-9, 2], [8, 2], [0, 16]]) { g.fillStyle = "#8a5fc0"; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.stroke(); } }, // grapes
  (g) => { shape(g, "#7fb4d8", "M-30 0C-16 -20 10 -18 20 0L32 -13 30 13 20 0C10 18 -16 20 -30 0Z"); blob(g, "#2a2018", [-17, -3, 3]); }, // a fish
  (g) => { shape(g, "#b5703f", "M-19 -12C-31 4 -25 26 -12 28L12 28C25 26 31 4 19 -12Z"); shape(g, "#ffc23c", "M-22 -14C-22 -24 22 -24 22 -14 22 -6 14 -8 13 -2 12 8 5 8 4 0 3 -7 -22 -4 -22 -14Z"); }, // honey
  (g) => { shape(g, "#ffd257", "M-30 6L22 -20 30 4 30 24 -30 24Z"); shape(g, "#ffe48f", "M-30 6L22 -20C28 -14 30 -4 30 4Z"); blob(g, "#dca22f", [-12, 16, 5], [8, 12, 4], [20, 19, 3]); }, // cheese
  (g) => { shape(g, "#6fae52", "M-32 14C-28 0 28 0 32 14 26 28 -26 28 -32 14L0 12Z"); for (const a of [-0.9, -0.3, 0.3, 0.9]) { g.save(); g.translate(0, 8); g.rotate(a); shape(g, "#f6b3cf", "M0 0C-11 -12 -7 -26 0 -32 7 -26 11 -12 0 0Z"); g.restore(); } }, // a lily
  (g) => { shape(g, "#f3e3c4", "M-9 0C-8 14 -12 26 -8 28L8 28C12 26 8 14 9 0Z"); shape(g, "#d9583f", "M-31 3C-28 -34 28 -34 31 3 14 9 -14 9 -31 3Z"); blob(g, "#fff3dc", [-13, -10, 5], [6, -17, 5], [17, -4, 4]); }, // a mushroom
  (g) => { shape(g, "#a8713c", "M-16 -4C-18 16 -4 28 0 32 4 28 18 16 16 -4Z"); shape(g, "#7a5230", "M-22 -4C-22 -26 22 -26 22 -4 10 1 -10 1 -22 -4ZM-3 -20L-3 -31 4 -31 3 -20Z"); }, // an acorn
];
function paint(kind) {
  const c = document.createElement("canvas"); c.width = c.height = SIZE; const g = c.getContext("2d"), puffs = [[80, 74, 44], [44, 78, 26], [116, 78, 27], [62, 48, 26], [98, 46, 28], [66, 102, 25], [98, 102, 24]];
  blob(g, "#47607a66", ...puffs.map(([x, y, r]) => [x, y, r + 4])); blob(g, "#fbfaff", ...puffs);
  g.translate(80, 76); g.scale(0.95, 0.95); LIKES[kind % LIKES.length](g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let ball; const small = () => { if (ball) return ball; const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"); blob(g, "#47607a66", [16, 16, 15]); blob(g, "#fbfaff", [16, 16, 13]); ball = new THREE.CanvasTexture(c); ball.colorSpace = THREE.SRGBColorSpace; return ball; };
const pictures = [];
export class Dreams {
  constructor(scene) { this.scene = scene; this.all = new Map(); }
  // list: [id, kind, x, y of the top of the head, z]
  tick(dt, list) {
    for (const [id, kind, x, y, z] of list) {
      let q = this.all.get(id); if (q && q.kind !== kind) (this.end(q), (q = null));
      if (!q) { const s = (map) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); this.scene.add(m); return m; }; this.all.set(id, (q = { kind, t: 0, k: 0, on: true, parts: [s(small()), s(small()), s((pictures[kind] ||= paint(kind)))] })); }
      q.on = true; q.x = x; q.y = y; q.z = z;
    }
    for (const [id, q] of this.all) {
      const here = list.some(([i]) => i === id); q.t += dt; q.k = Math.max(0, Math.min(1, q.k + (here ? dt * 0.8 : -dt * 5)));
      if (!q.k && !here) { this.end(q); this.all.delete(id); continue; }
      // Two small bubbles rise and the third holds the dream. Waking bursts them.
      q.parts.forEach((m, i) => { const k = Math.min(1, Math.max(0, q.k * 2.6 - i * 0.75)), bob = Math.sin(q.t * 1.5 + i * 1.3) * 0.025, big = [0.09, 0.15, 0.72][i] * (here ? k : 1 + (1 - q.k) * 0.35); m.visible = k > 0; m.position.set(q.x + [0.05, 0.12, 0.2][i] + bob, q.y + [0.12, 0.27, 0.72][i] + bob, q.z); m.scale.setScalar(Math.max(0.001, big)); m.material.opacity = (here ? 1 : q.k) * 0.94 * Math.min(1, k * 1.5); });
    }
  }
  end(q) { for (const m of q.parts) (m.removeFromParent(), m.material.dispose()); }
  clear() { for (const q of this.all.values()) this.end(q); this.all.clear(); }
}
