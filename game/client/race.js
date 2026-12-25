// What the Three Ways Race looks like, and what it tells you: floats on the lake, hoops under water and in the
// air, arches on land, and a line under the clock. Only the next gate glows and only the next two are
// there at all, so there is never any doubt where to go. The rules are in shared/race.js.
import * as THREE from "three";
import { whoosh } from "../shared/race.js";
const { sin, cos, hypot, atan2, PI, max, min } = Math, V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const wood = new THREE.MeshStandardMaterial({ color: "#7a5a3a", roughness: 0.9 }), rope = new THREE.MeshStandardMaterial({ color: "#b89a6a", roughness: 0.95 }), ivy = new THREE.MeshStandardMaterial({ color: "#5a7434", roughness: 0.85, side: THREE.DoubleSide });
const cloth = ["#c8553d", "#e0a93a", "#4f8a8b", "#8a5a8f"].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
const lamp = () => new THREE.MeshStandardMaterial({ color: "#ffd88a", emissive: "#ff9a30", emissiveIntensity: 1.6, roughness: 0.5 });
const flag = new THREE.BufferGeometry(); flag.setAttribute("position", new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.42, 0.03], 3)); flag.computeVertexNormals();
const leaf = new THREE.BufferGeometry(); leaf.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.09, 0.12, 0.03, 0, 0.27, 0, -0.09, 0.12, 0.03], 3)); leaf.setIndex([0, 1, 2, 0, 2, 3]); leaf.computeVertexNormals();
const ball = new THREE.SphereGeometry(0.13, 14, 10);
const mesh = (g, m, to) => { const q = new THREE.Mesh(g, m); q.castShadow = true; to.add(q); return q; };
const tube = (pts, r, m, to, n = 24) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 7), m, to);
// Small flags along a sagging cord
function bunting(a, b, to, sag = 0.7, n = 11) { const at = (t) => a.clone().lerp(b, t).add(V(0, -4 * sag * t * (1 - t))); tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.022, rope, to); for (let i = 1; i < n; i++) { const f = mesh(flag, cloth[i % 4], to); f.position.copy(at(i / n)); f.userData.sway = i; } }
function leaves(pts, to, n) { const c = new THREE.CatmullRomCurve3(pts), m = new THREE.InstancedMesh(leaf, ivy, n), o = new THREE.Object3D(), k = new THREE.Color(); for (let i = 0; i < n; i++) { const p = c.getPoint(((i * 0.618) % 1) * 0.98 + 0.01); o.position.copy(p).add(V(sin(i * 5) * 0.07, cos(i * 3) * 0.07, sin(i * 7) * 0.07)); o.rotation.set(i * 1.7, i * 2.3, i * 0.9); o.scale.setScalar(0.7 + ((i * 0.37) % 1) * 0.7); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.setHSL(0.22 + ((i * 0.23) % 1) * 0.06, 0.4, 0.75 + ((i * 0.41) % 1) * 0.25)); } m.castShadow = true; to.add(m); }
// Two floats with a pole and a lantern each
function floats(g, r, glow) { for (const s of [-1, 1]) { const f = new THREE.Group(); f.position.x = s * r; g.add(f); f.userData.bob = s; const b = mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 16), wood, f); b.position.y = 0.05; for (const y of [-0.22, 0.32]) mesh(new THREE.TorusGeometry(0.43, 0.035, 6, 20).rotateX(PI / 2), rope, f).position.y = y; tube([V(0, 0.4), V(s * 0.04, 1.7), V(0, 3)], 0.055, wood, f, 8); mesh(ball, glow, f).position.y = 3.1; const p = mesh(flag, cloth[s > 0 ? 0 : 1], f); p.scale.set(3, 3, 3); p.position.set(s * -0.04, 2.85, 0); p.userData.sway = s; } }
// A hoop of bent willow with lights on it
function hoop(g, r, glow, n = 10) { const c = Array.from({ length: 25 }, (_, i) => V(sin((i / 24) * 2 * PI) * r, cos((i / 24) * 2 * PI) * r, sin(i * 1.57) * 0.05)); tube(c, 0.085, wood, g, 72); leaves(c, g, 90); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * PI, b = mesh(ball, glow, g); b.position.set(sin(a) * r, cos(a) * r, 0.1); } }
// Two bent saplings tied together over the way
function arch(g, r, glow, height) { const w = min(3.4, r * 0.62), y = [-1, 1].map((s) => height(s * w)); const c = [V(-w, y[0] - 0.3), V(-w * 1.05, y[0] + 1.9), V(-w * 0.62, 3.5), V(0, 4.1), V(w * 0.62, 3.5), V(w * 1.05, y[1] + 1.9), V(w, y[1] - 0.3)]; tube(c, 0.1, wood, g, 48); tube(c.map((p, i) => p.clone().add(V(sin(i * 2) * 0.1, 0.05, cos(i * 2) * 0.12))), 0.05, wood, g, 48); leaves(c, g, 150); bunting(V(-w * 0.9, 2.9), V(w * 0.9, 2.9), g, 0.45); mesh(ball, glow, g).position.set(0, 3.75, 0); for (const s of [-1, 1]) mesh(ball, glow, g).position.set(s * w * 0.8, 3.05, 0); }

export class Race {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.on = null; this.t = 0;
    // A shaft of light over the next gate, to be seen from far off and to fade as you come near
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, c: { value: new THREE.Color("#ffc46a") } }, vertexShader: "varying float h; varying float e; void main() { h = position.y; vec4 p = modelViewMatrix * vec4(position, 1.); e = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }", fragmentShader: "uniform float a; uniform vec3 c; varying float h; varying float e; void main() { gl_FragColor = vec4(c * a * (1. - h) * (1. - h) * e * e * e * smoothstep(0., .03, h), 1.); }" })); this.beam.visible = false; this.beam.renderOrder = 5; scene.add(this.beam);
  }
  set(m, now, world) {
    this.clear(); if (!m) return; this.on = m; this.leg = m.leg; this.home = m.home; this.goAt = now + m.go; this.places = []; this.world = world; this.used = m.rings.map(() => -9); this.tick_ = 4; this.gateT = now + max(0, m.go);
    // The hoops in the air are there from the start: they show from afar where the last part goes.
    this.air = m.rings.map((q) => { const g = new THREE.Group(), glow = lamp(); hoop(g, q.r, glow, 14); g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw; this.group.add(g); return { g, glow }; });
    this.made = new Map(); this.updrafts = m.gust ? [...world.updrafts, m.gust] : world.updrafts; this.show();
  }
  clear() { this.on = null; this.beam.visible = false; this.group.traverse((q) => { if (q.isInstancedMesh) q.dispose(); if (q.geometry && ![flag, leaf, ball].includes(q.geometry)) q.geometry.dispose(); }); this.group.clear(); this.made = new Map(); this.air = []; }
  // Built as you get to them, two at a time
  show() {
    for (const [i, q] of this.made) if (i < this.leg || this.home) (q.gone = true);
    if (this.home) return; for (const i of [this.leg, this.leg + 1]) {
      const q = this.on.gates[i]; if (!q || this.made.has(i)) continue; const g = new THREE.Group(), glow = lamp(); g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw;
      if (q.k === "row") floats(g, q.r * 0.86, glow); else if (q.k === "dive") hoop(g, q.r, glow); else { const c = cos(q.yaw), s = -sin(q.yaw), w = this.world; arch(g, q.k === "wind" ? 4 : q.r, glow, (x) => max(-2.2, min(2.2, max(w.height(q.x + c * x, q.z + s * x), w.water(q.x + c * x, q.z + s * x) - 1) - q.y))); }
      this.group.add(g); this.made.set(i, { g, glow, k: q.k });
    }
  }
  get next() { return this.on && !this.home ? this.on.gates[this.leg] || null : null; }
  waiting(now) { return !!this.on && now < this.goAt; }
  pass(i, now) { this.leg = i + 1; this.gateT = now; this.show(); }
  // Through a hoop in the air? Worked out here at once, so that the push comes the moment you touch it.
  flown(a, body, now) {
    if (!this.on || this.home || (body.mode !== "glide" && body.mode !== "air")) return false; let hit = false;
    this.on.rings.forEach((q, i) => { if (now - this.used[i] < 6) return; const dx = body.x - a.x, dy = body.y - a.y, dz = body.z - a.z, l = dx * dx + dy * dy + dz * dz || 1, u = max(0, min(1, ((q.x - a.x) * dx + (q.y - a.y - 0.7) * dy + (q.z - a.z) * dz) / l)); if (hypot(a.x + dx * u - q.x, a.y + 0.7 + dy * u - q.y, a.z + dz * u - q.z) < q.r) (this.used[i] = now), whoosh(body), (hit = true); });
    return hit;
  }
  // What to do next, in one line. body says how you are travelling now.
  say(body, now) {
    const q = this.next; if (!q) return ""; const d = Math.round(hypot(q.x - body.x, q.z - body.z)), m = body.mode, far = d > 9 ? `, ${d} m` : "";
    if (now < this.goAt) return "Get ready to row";
    if (q.k === "row") return m === "row" ? `Row between the floats${far}` : m === "swim" ? `Climb back into a boat with {act}, or swim between the floats${far}` : `Between the floats${far}`;
    if (q.k === "dive") return m === "row" ? "Hop out of the boat with {jump}" : m === "swim" && !body.dive ? (d > 14 ? `Swim to the hoop${far}` : "Dive with {hide} and swim through the hoop") : m === "swim" ? `Through the hoop${body.y > q.y + 1 ? ", further down" : body.y + 0.6 < q.y - 1.6 ? ", higher up" : ""}${far}` : `Into the water, and through the hoop${far}`;
    if (q.k === "shore") return `Up and out of the lake${far}`;
    if (q.k === "wind") return `Run to the rising wind${far}`;
    if (q.k === "fire") { const { up } = this.on, by = hypot(up.x - body.x, up.z - body.z) < up.r + 5; return by && m === "ground" ? "Stand in the wind and press {jump}" : by && body.y < up.h - 9 ? "Up you go. Let the wind carry you to the top" : (m === "glide" || m === "air") && d < 12 && body.y > q.y + 18 ? "Right above it. {drop} closes the leaf" : m === "glide" || m === "air" ? `Glide to the campfire, through the hoops if you can${far}` : `To the campfire${far}`; }
    return `To the next arch, any way you like${far}`;
  }
  tick(dt, now, body, puff) {
    const m = this.on; if (!m) return; this.t += dt; const t = this.t, q = this.next;
    for (const [i, o] of this.made) {
      if (o.gone) { o.g.scale.multiplyScalar(Math.exp(-5 * dt)); if (o.g.scale.x < 0.05) { this.group.remove(o.g); o.g.traverse((e) => { if (e.isInstancedMesh) e.dispose(); if (e.geometry && ![flag, leaf, ball].includes(e.geometry)) e.geometry.dispose(); }); this.made.delete(i); } continue; }
      o.glow.emissiveIntensity = i === this.leg ? 2.6 + sin(t * 3) * 0.9 : 0.35;
      for (const e of o.g.children) { if (e.userData.bob) (e.position.y = sin(t * 1.4 + e.userData.bob) * 0.07), (e.rotation.z = sin(t * 1.1 + e.userData.bob * 2) * 0.05); if (e.userData.sway) e.rotation.x = 0.2 * sin(t * 2.1 + e.userData.sway * 1.3); }
    }
    this.air.forEach((o, i) => { o.glow.emissiveIntensity = now - this.used[i] < 6 ? 0.2 : 1.5; });
    if (q) { const d = hypot(q.x - body.x, q.z - body.z); this.beam.visible = d > 14; this.beam.position.set(q.x, q.k === "dive" ? this.world.water(q.x, q.z) : q.y, q.z); this.beam.scale.set(1.1, 44, 1.1); this.beam.material.uniforms.a.value = 0.32 * min(1, max(0, (d - 14) / 30)); } else this.beam.visible = false;
    // The gust that only blows for the race
    if (m.gust && (this.blow = (this.blow || 0) - dt) < 0 && hypot(m.gust.x - body.x, m.gust.z - body.z) < 90) { this.blow = 0.07; const a = Math.random() * 7, r = m.gust.r * Math.sqrt(Math.random()); puff({ x: m.gust.x + sin(a) * r, y: m.gust.y + Math.random() * (m.gust.h - m.gust.y) * 0.7, z: m.gust.z + cos(a) * r }, 1, { color: 0xe9f8ff, up: 6.5, out: 0.2, size: 0.13, y: 0.2, life: 1.5, fall: -0.1, fade: 0.9 }); }
  }
  place(id) { const i = this.places.findIndex(([q]) => q === id); return i < 0 ? 0 : i + 1; }
  // For the map: the way on foot, and the gates still to come
  chart() { const m = this.on; if (!m || this.home) return null; return { trail: m.trail, gates: m.gates.slice(this.leg).map((q, i) => ({ x: q.x, z: q.z, next: !i })) }; }
}
export const NTH = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
