// What hiding places look like from inside, and how they stir. The rules are in shared/hideouts.js
// and shared/things.js.
import { doorway } from "../shared/things.js";
const { sin, cos } = Math, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(sin(a), cos(a));
export const STIFF = 0.95;
// Eyes at the slats of a shut wardrobe. You may turn your head, but not see through the sides.
export function peer(cam, q, s, yaw, pitch, dt) {
  const c = doorway(q), k = 0.3 * (q.s || 1), off = clamp(wrap(yaw - q.yaw), -STIFF, STIFF); pitch = clamp(pitch, -0.35, 0.5); yaw = q.yaw + off;
  const x = c.x - sin(q.yaw) * k - cos(q.yaw) * off * 0.12, y = q.y + 1.2, z = c.z - cos(q.yaw) * k + sin(q.yaw) * off * 0.12, u = 1 - Math.exp(-14 * dt);
  if (cam.position.distanceToSquared({ x, y, z }) > 9) cam.position.set(x, y, z); else { cam.position.x += (x - cam.position.x) * u; cam.position.y += (y - cam.position.y) * u; cam.position.z += (z - cam.position.z) * u; }
  const h = cos(pitch); cam.lookAt(cam.position.x + sin(yaw) * h, cam.position.y - sin(pitch), cam.position.z + cos(yaw) * h);
  if (Math.abs(cam.fov - 62) > 0.1) (cam.fov += (62 - cam.fov) * u), cam.updateProjectionMatrix();
  return [yaw, pitch];
}

// ---- Hanging cloths. Each side of a table or a bed swings by itself: it stirs when somebody goes
// under, and lifts for whoever gets down to look.
const DYES = [[[0.42, 0.07, 0.05], [0.62, 0.52, 0.4]], [[0.09, 0.17, 0.27], [0.55, 0.5, 0.42]], [[0.5, 0.29, 0.07], [0.6, 0.52, 0.38]], [[0.14, 0.22, 0.1], [0.57, 0.5, 0.36]]], skirts = new Map();
function skirt(long, tall, hue) {
  const id = `${long.toFixed(2)} ${tall.toFixed(2)} ${hue}`; if (skirts.has(id)) return skirts.get(id);
  const n = Math.max(8, Math.round(long / 0.055)), m = 9, pos = [], nor = [], col = [], mat = [], idx = [], [a, b] = DYES[hue % DYES.length];
  for (const face of [1, -1]) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * long, v = j / m, w = 0.012 + 0.05 * v, f = x * 13, hem = 0.025 * sin(x * 6.3) + 0.02 * sin(x * 17); // folds deepen towards the hem
    pos.push(x, -tall * v * (1 + hem), w * sin(f) + 0.02 * v + face * 0.004); const s = -w * 13 * cos(f), l = Math.hypot(s, 1); nor.push((s / l) * face, 0, face / l);
    const k = 0.72 + 0.28 * sin(f + 0.6), plain = hue % 2 ? i % 6 > 1 : (i % 6 > 2) === (j % 4 > 1); col.push(...(j >= m - 1 ? b : plain ? a : b).map((c) => c * k)); mat.push(9 + 128); // cloth, kept dry
  }
  const row = n + 1, half = row * (m + 1); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = j * row + i; idx.push(o, o + row, o + 1, o + 1, o + row, o + row + 1); idx.push(half + o, half + o + 1, half + o + row, half + o + 1, half + o + row + 1, half + o + row); }
  const k = { mesh: { pos: Float32Array.from(pos), nor: Float32Array.from(nor), col: Float32Array.from(col), mat: Float32Array.from(mat), idx: Uint32Array.from(idx) } }; skirts.set(id, k); return k;
}
export class Cloths {
  constructor(scene, prop) { Object.assign(this, { scene, prop, on: new Map(), time: 0, look: 0, mine: null }); }
  clear() { for (const q of this.on.values()) for (const m of q.sides) m.removeFromParent(); this.on.clear(); for (const k of skirts.values()) k.drawn?.dispose(); skirts.clear(); this.mine = null; }
  stir(id) { const q = this.on.get(id); if (q) q.stir = 1; }
  // me: who is looking. peek: which way they look out from underneath, or null.
  tick(w, me, dt, peek, sound) {
    this.time += dt;
    if ((this.look -= dt) <= 0) {
      this.look = 0.5; for (const c of w.covers) if (c.cloth) {
        const near = Math.abs(c.x - me.x) < 60 && Math.abs(c.z - me.z) < 60 && Math.abs(c.y - me.y) < 60, has = this.on.get(c.id);
        if (near && !has) { const tall = c.top - 0.11, sides = [[0, c.hz + 0.05, 0, c.hx], [0, -c.hz - 0.05, Math.PI, c.hx], [c.hx + 0.06, 0, Math.PI / 2, c.hz], [-c.hx - 0.06, 0, -Math.PI / 2, c.hz]].map(([u, v, a, l]) => { const m = this.prop(skirt(l * 2 + 0.08, tall, c.hue)); m.position.set(c.x + u * cos(c.yaw) + v * sin(c.yaw), c.y + c.top, c.z + v * cos(c.yaw) - u * sin(c.yaw)); m.rotation.set(0, c.yaw + a, 0, "YXZ"); this.scene.add(m); return m; }); this.on.set(c.id, { c, sides, stir: 0, lift: [0, 0, 0, 0] }); }
        else if (!near && has) { for (const m of has.sides) m.removeFromParent(); this.on.delete(c.id); }
      }
    }
    let mine = null; for (const { c } of this.on.values()) if (Math.abs(me.x - c.x) < 2 && Math.abs(me.z - c.z) < 2 && Math.abs(me.y - c.y) < 0.45) { const x = me.x - c.x, z = me.z - c.z; if (Math.abs(x * cos(c.yaw) - z * sin(c.yaw)) < c.hx + 0.1 && Math.abs(x * sin(c.yaw) + z * cos(c.yaw)) < c.hz + 0.1) mine = c.id; }
    if (mine !== this.mine) { this.stir(mine ?? this.mine); this.mine = mine; sound(); }
    for (const q of this.on.values()) {
      q.stir *= Math.exp(-1.9 * dt); const { c } = q, dx = me.x - c.x, dz = me.z - c.z, close = mine !== c.id && me.h < 1 && dx * dx + dz * dz < 9 && Math.abs(me.y - c.y) < 1;
      let to = -1; if (close) to = Math.abs(dx * cos(c.yaw) - dz * sin(c.yaw)) - c.hx > Math.abs(dx * sin(c.yaw) + dz * cos(c.yaw)) - c.hz ? (dx * cos(c.yaw) - dz * sin(c.yaw) > 0 ? 2 : 3) : dx * sin(c.yaw) + dz * cos(c.yaw) > 0 ? 0 : 1;
      else if (mine === c.id && peek != null) { const a = wrap(peek - c.yaw); to = Math.abs(a) < 0.785 ? 0 : Math.abs(a) > 2.356 ? 1 : a > 0 ? 2 : 3; }
      q.sides.forEach((m, i) => { q.lift[i] += ((i === to ? 1.25 : 0) - q.lift[i]) * (1 - Math.exp(-7 * dt)); m.rotation.x = -Math.max(-0.05, q.lift[i] + q.stir * 0.3 * (0.35 + Math.abs(sin(this.time * 6 + i * 1.7))) + 0.012 * sin(this.time * 0.9 + i + c.id)); });
    }
  }
}
