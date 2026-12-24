// What Honey Hush looks and sounds like: the pots behind the bear, the ring on the ground, and what to
// tell you. The rules are in shared/honey.js.
import * as THREE from "three";
import { loud } from "../shared/honey.js";
const clay = new THREE.MeshStandardMaterial({ color: "#a8623a", roughness: 0.75 }), gold = new THREE.MeshStandardMaterial({ color: "#f0a020", roughness: 0.22, emissive: "#8a4a00", emissiveIntensity: 0.35 }), cloth = new THREE.MeshStandardMaterial({ color: "#d9c9a2", roughness: 0.95 }), string = new THREE.MeshStandardMaterial({ color: "#7a5a34", roughness: 0.9 });
const V = (x, y) => new THREE.Vector2(x, y), G = {
  body: new THREE.LatheGeometry([V(0, 0), V(0.15, 0), V(0.23, 0.06), V(0.27, 0.17), V(0.255, 0.28), V(0.19, 0.36), V(0.175, 0.39), V(0.2, 0.42), V(0.19, 0.44)], 20),
  lid: new THREE.SphereGeometry(0.2, 18, 6, 0, 7, 0, 1.45).scale(1, 0.42, 1).translate(0, 0.42, 0), frill: new THREE.CylinderGeometry(0.185, 0.25, 0.09, 18, 1, true).translate(0, 0.37, 0), tie: new THREE.TorusGeometry(0.19, 0.012, 5, 18).rotateX(Math.PI / 2).translate(0, 0.405, 0),
  drip: new THREE.CapsuleGeometry(0.035, 0.13, 3, 8).scale(1, 1, 0.6).translate(0, 0.27, 0.245), drop: new THREE.CapsuleGeometry(0.026, 0.06, 3, 8).scale(1, 1, 0.6).translate(0.08, 0.3, 0.225),
};
export function pot() { const g = new THREE.Group(); const add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; g.add(q); }; add(G.body, clay); add(G.lid, cloth); add(G.frill, cloth); add(G.tie, string); add(G.drip, gold); add(G.drop, gold); return g; }

export class Honey {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.h = null; this.t = 0; }
  set(m, height) {
    const old = this.h; this.h = m;
    if (!m) { this.group.clear(); return null; }
    // A heap: a ring of pots with more on top. The ones on top go first.
    while (this.group.children.length > m.left) this.group.remove(this.group.children.at(-1));
    for (let i = this.group.children.length; i < m.left; i++) { const p = pot(), low = Math.min(m.total, m.total > 7 ? 7 : 4), up = i >= low, k = up ? i - low : i, n = up ? (m.total > 7 ? 4 : 2) : low, a = (k % n) * (6.283 / n) + (up ? 0.6 : 0), r = up ? (n > 2 ? 0.34 : 0.2) : n > 5 ? 0.62 : 0.4, tier = up ? 1 + Math.floor(k / n) : 0, x = m.pile.x + Math.sin(a) * r * (1 - tier * 0.1), z = m.pile.z + Math.cos(a) * r * (1 - tier * 0.1); p.position.set(x, (tier ? m.pile.y : height(x, z)) + tier * 0.4 - 0.02, z); p.rotation.y = i * 2.3; this.group.add(p); }
    return old && old.mood !== m.mood ? m.mood : null;
  }
  noise(kind, s, even) { return this.h ? loud(kind, s, this.h, even) : 0; }
  // One line under the clock: what the bear is doing, and what that means for you.
  say({ carrying, shy, away, noisy }) {
    const { mood } = this.h;
    if (shy) return "Spotted! Leave the ring, then you may try again";
    if (away) return `The bear and its honey, ${Math.round(away)} m away`;
    if (mood === "looking") return "It is looking around. Keep perfectly still!";
    if (mood === "stirring") return "The snoring stopped. Freeze, or get out of its sight!";
    if (noisy > 0) return "Too loud! It is sleeping lightly. Tiptoe with {hide}";
    return carrying ? "Sound asleep. Carry the pot out of the ring" : "Sound asleep. Tiptoe in with {hide} and take a pot";
  }
  tint() { return !this.h || this.h.mood === "asleep" ? "#ffb52e" : this.h.mood === "stirring" ? "#ff8a3c" : "#ff5a3c"; }
  // It snores for as long as it sleeps. When that stops, look out.
  tick(dt, play) { if (this.h?.mood !== "asleep") return void (this.t = 0.8); if ((this.t -= dt) <= 0) (this.t = 3.6), play("snore", this.h, 1, 44); }
}
