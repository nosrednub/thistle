// What there is to see under water: weed on the bed, small fish, and bubbles. None of it changes the
// game, so each device grows its own around whoever is looking.
import * as THREE from "three";
const N = 340, FISH = 42, STEP = 2.6, AWAY = 34, hash = (a, b, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
const time = { value: 0 };
function weed() {
  // Three blades from one root, each a tapering ribbon with a wave in it
  const pos = [], col = [], idx = []; for (let b = 0; b < 4; b++) { const a = b * 1.7, tall = [1, 0.72, 0.85, 0.5][b], n = 6, dx = Math.cos(a), dz = Math.sin(a), o = pos.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.075 * (1 - t ** 2.2) + 0.004, x = dx * (0.07 + t * 0.16), z = dz * (0.07 + t * 0.16); for (const k of [-1, 1]) { pos.push(x - dz * w * k, t * tall, z + dx * w * k); const l = 0.35 + 0.65 * t; col.push(0.1 * l + 0.06 * t, 0.3 * l, 0.14 * l); } if (i) idx.push(o + i * 2 - 2, o + i * 2 - 1, o + i * 2, o + i * 2, o + i * 2 - 1, o + i * 2 + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function fish() {
  // A slim round body, a forked tail, and a fin along the back. Pale below and dark above, with an eye.
  const pos = [], nor = [], col = [], idx = [], K = 8, M = 7, tri = (...q) => { const o = pos.length / 3; for (const [x, y, z] of q) pos.push(x, y, z), nor.push(1, 0, 0), col.push(0.75, 0.75, 0.75); idx.push(o, o + 1, o + 2); };
  for (let i = 0; i <= M; i++) { const t = i / M, R = 0.165 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)), 0.8) + 0.008; for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI * 2, y = Math.sin(a), x = Math.cos(a), eye = i === 1 && (k === 1 || k === K / 2 - 1), l = eye ? 0.05 : 0.85 - y * 0.4; pos.push(x * R * 0.55, y * R, 0.5 - t * 0.85); nor.push(x, y * 0.7, 0.2 - t * 0.4); col.push(l, l, l); if (i && k) { const o = i * (K + 1) + k; idx.push(o, o - 1, o - K - 2, o, o - K - 2, o - K - 1); } } }
  tri([0, 0, -0.3], [0, 0.17, -0.6], [0, 0.0, -0.46]); tri([0, 0, -0.3], [0, 0, -0.46], [0, -0.17, -0.6]); tri([0, 0.14, 0.15], [0, 0.25, -0.06], [0, 0.1, -0.16]);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const sway = (mat, body) => { mat.onBeforeCompile = (s) => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float time;").replace("#include <begin_vertex>", `#include <begin_vertex>\n${body}`); }; return mat; };
export class Depths {
  constructor(scene) {
    this.weed = new THREE.InstancedMesh(weed(), sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "float at = instanceMatrix[3].x + instanceMatrix[3].z, up = position.y * position.y; transformed.x += up * (.22 * sin(time * 1.1 + at) + .1 * sin(time * 2.3 + position.y * 3.)); transformed.z += up * .2 * cos(time * .9 + at * 1.3);"), N);
    this.fish = new THREE.InstancedMesh(fish(), sway(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "transformed.x += sin(time * 11. + position.z * 5. + instanceMatrix[3].y * 9.) * .09 * (.6 - position.z);"), FISH);
    const c = new THREE.Color(); for (let i = 0; i < FISH; i++) this.fish.setColorAt(i, c.set([0xe08a3a, 0x9fc4cf, 0xd9c25a][Math.floor(i / 14)]));
    for (const m of [this.weed, this.fish]) (m.frustumCulled = false), (m.visible = false), scene.add(m);
    this.o = new THREE.Object3D(); this.at = null; this.t = 0; this.pop = 0;
  }
  clear() { this.at = null; this.weed.visible = this.fish.visible = false; }
  // me: whoever is watching. wet: the camera is under water. divers: everybody down there with lungs.
  tick(dt, w, me, cam, wet, divers, puff) {
    time.value = this.t += dt; this.weed.visible = this.fish.visible = wet;
    if (wet) { if (!this.at || Math.hypot(this.at.x - me.x, this.at.z - me.z) > 9) this.grow(w, me); this.shoal(w, me, cam); }
    // Air finds its way out of the caves, which is how they are found
    if ((this.pop -= dt) <= 0) {
      this.pop = 0.32; for (const q of w.pockets || []) { if (Math.hypot(q.x - me.x, q.z - me.z) > 85) continue; const k = 0.5 + 0.5 * Math.sin(this.t * 0.7 + q.id * 2); if (Math.random() > k) continue; const at = { x: q.mouth.x + Math.random() * 0.5, z: q.mouth.z }, up = wet ? q.y + 1.9 + Math.random() * (q.top - q.y - 3) : q.top; wet ? puff({ ...at, y: up }, 3, { color: 0xdff8ff, up: 0.5, out: 0.25, size: 0.09, life: 1.6, fade: 0.75, fall: -0.4 }) : puff({ ...at, y: up }, 5, { color: 0xf2fdff, up: 0.5, out: 0.7, size: 0.2, life: 0.9, y: 0.03, fade: 0.8, fall: 0.3 }); }
      for (const q of divers) if (Math.random() < 0.55) wet ? puff({ x: q.x + Math.sin(q.yaw) * 0.3, y: q.y + 0.75, z: q.z + Math.cos(q.yaw) * 0.3 }, 2, { color: 0xe6faff, up: 0.5, out: 0.2, size: 0.075, life: Math.min(1.8, (q.top - q.y - 0.8) * 0.8), fade: 0.8, fall: -0.42 }) : puff({ x: q.x, y: q.top, z: q.z }, 3, { color: 0xf2fdff, up: 0.35, out: 0.4, size: 0.14, life: 0.8, y: 0.03, fade: 0.7, fall: 0.25 });
    }
  }
  grow(w, me) {
    this.at = { x: me.x, z: me.z }; let n = 0; const { o } = this, i0 = Math.round(me.x / STEP), j0 = Math.round(me.z / STEP), R = Math.floor(AWAY / STEP);
    for (let r = 0; r <= R && n < N; r++) for (let j = -r; j <= r && n < N; j++) for (let i = -r; i <= r && n < N; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
      const a = i0 + i, b = j0 + j; if (hash(a >> 2, b >> 2, 3) < 0.42 || hash(a, b) < 0.3) continue; // in beds, with bare ground between
      const x = (a + hash(a, b, 1) - 0.5) * STEP, z = (b + hash(a, b, 2) - 0.5) * STEP, y = w.under ? w.under(x, z, me.y + 3) : w.height(x, z), top = w.water(x, z), d = top - y; if (d < 1.6 || d > 22 || w.col.touches(x, y + 0.9, z, 0.3) || w.pocket?.(x, y + 1, z)) continue;
      const s = Math.min(d * 0.62, 1.1 + hash(a, b, 4) * 2.6); o.position.set(x, y - 0.05, z); o.rotation.set(0, hash(a, b, 5) * 6.3, 0); o.scale.set(1.2 + s * 0.35, s, 1.2 + s * 0.35); o.updateMatrix(); this.weed.setMatrixAt(n++, o.matrix);
    }
    this.weed.count = n; this.weed.instanceMatrix.needsUpdate = true;
  }
  shoal(w, me, cam) {
    const { o, t } = this; for (let i = 0; i < FISH; i++) {
      const k = Math.floor(i / 14), a = t * (0.13 + k * 0.03) * (k % 2 ? -1 : 1) + k * 2.1, R = 7 + k * 4, h = (n) => hash(i, n), wob = Math.sin(t * 0.8 + i) * 0.3, cx = this.at.x + Math.cos(a) * R + (h(1) - 0.5) * 3, cz = this.at.z + Math.sin(a) * R + (h(2) - 0.5) * 3, bed = w.height(cx, cz), top = w.water(cx, cz), y = Math.min(top - 0.5, Math.max(bed + 0.7, me.y + 0.5 + (k - 1) * 0.9 + (h(3) - 0.5) * 1.4 + wob));
      o.position.set(cx, y, cz); o.rotation.set(0, -a + (k % 2 ? Math.PI : 0), 0); o.scale.setScalar(top - bed < 1.2 || w.pocket?.(cx, y, cz) || Math.hypot(cx - cam.x, y - cam.y, cz - cam.z) < 2 || w.col.touches(cx, y, cz, 0.2) ? 0.0001 : 0.26 + h(4) * 0.2); o.updateMatrix(); this.fish.setMatrixAt(i, o.matrix);
    }
    this.fish.instanceMatrix.needsUpdate = true;
  }
}
