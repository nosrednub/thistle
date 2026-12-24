// Stone animals, and players who stand among them. Both are cut from the same block: a real character is
// posed once and its skin turned to stone, so there is nothing to tell them apart but their eyes.
import * as THREE from "three";
import { MAT } from "../shared/sculpt.js";
import { Noise } from "../shared/num.js";
import { Rabbit } from "./rabbit.js";
const FLOOR = { ray: (x, y, z, dx, dy, dz, far) => (dy < 0 && y > 0 && -y / dy < far ? { x: x - (dx * y) / dy, y: 0, z: z - (dz * y) / dy, nx: 0, ny: 1, nz: 0, d: -y / dy } : null), touches: () => false, clear: () => true };
// sitting, waving, dancing, standing, in mid stride: what to act out, and for how long before it sets
const ACTS = [{ e: 1, t: 2 }, { e: 2, t: 1.07 }, { e: 3, t: 1.4 }, { t: 1 }, { v: 3.2, t: 1.31 }], cut = new Map(), noise = new Noise("statues"), V = new THREE.Vector3();
function carve(kind, pose) {
  const id = kind + " " + pose; if (cut.has(id)) return cut.get(id);
  const r = new Rabbit(0, kind), act = ACTS[pose] || ACTS[3], s = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: act.v || 0, nx: 0, ny: 0, nz: 0, mode: "ground", h: 1.25, e: act.e || 0 }; r.nap = false; r.move.t = 3 + pose;
  for (let t = 0; t < act.t; t += 1 / 40) (s.z += s.vz / 40), r.update(s, 1 / 40, FLOOR);
  r.root.position.z -= s.z; r.root.updateMatrixWorld(true); r.mesh.skeleton.update();
  const g = r.mesh.geometry, n = g.attributes.position.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n), was = g.attributes.color.array, tmp = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { V.fromBufferAttribute(g.attributes.position, i); r.mesh.applyBoneTransform(i, V).applyMatrix4(r.mesh.matrixWorld); pos.set([V.x, V.y, V.z], i * 3); }
  tmp.setAttribute("position", new THREE.BufferAttribute(pos, 3)); tmp.setIndex(g.index); tmp.computeVertexNormals(); nor.set(tmp.attributes.normal.array);
  // Weathered: what was dark stays a little darker, and moss settles where rain does
  for (let i = 0; i < n; i++) { const o = i * 3, l = Math.sqrt(Math.min(1, was[o] * 0.35 + was[o + 1] * 0.5 + was[o + 2] * 0.15)), wet = noise.at3(pos[o] * 3 + kind, pos[o + 1] * 3, pos[o + 2] * 3), moss = nor[o + 1] > 0.5 && wet > 0.56, k = moss ? 0.75 + 0.4 * l : 0.62 + 0.6 * l + (wet - 0.5) * 0.3; mat[i] = moss ? MAT.turf : MAT.rock; col.set(moss ? [0.16 * k, 0.19 * k, 0.07 * k] : [0.3 * k, 0.29 * k, 0.26 * k], o); }
  const eyes = r.eyes.map((e) => { const c = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3(); e.children[0].matrixWorld.decompose(c, q, z); return { c, q, z }; }), idx = Uint32Array.from(g.index.array);
  const it = { mesh: { pos, nor, col, mat, idx }, eyes }; r.dispose(); cut.set(id, it); return it;
}
const ball = new THREE.SphereGeometry(0.0245, 12, 8), blank = new THREE.MeshStandardMaterial({ color: "#6d6a60", roughness: 0.95 }), wake = new THREE.MeshStandardMaterial({ color: "#120d0a", roughness: 0.1 });
export class Statues {
  constructor(scene, prop) { Object.assign(this, { scene, prop, on: new Map(), who: new Map(), look: 0 }); }
  clear() { for (const q of [...this.on.values(), ...this.who.values()]) q.removeFromParent(); this.on.clear(); this.who.clear(); for (const k of cut.values()) k.drawn?.dispose(); cut.clear(); }
  raise(kind, pose, at) {
    const k = carve(kind, pose), o = new THREE.Group(); o.add(this.prop(k)); o.position.set(at.x, at.y, at.z); o.rotation.y = at.yaw;
    o.userData.eyes = k.eyes.map(({ c, q, z }) => { const m = new THREE.Mesh(ball, blank); m.position.copy(c); m.quaternion.copy(q); m.scale.copy(z); o.add(m); return m; }); this.scene.add(o); return o;
  }
  // people: [id, kind, plinth] of everybody who is standing as one. Theirs are the eyes that blink.
  tick(w, me, people, now, dt) {
    if ((this.look -= dt) <= 0 && w.statues) {
      this.look = 0.3; let one = true; // One at a time, and best while nobody is moving: carving a kind for the first time takes a moment
      const calm = Math.hypot(me.vx, me.vz) < 1; for (const q of w.statues) { if (q.kind == null) continue; const d = Math.hypot(q.x - me.x, q.z - me.z), has = this.on.get(q.id); if (!has && one && d < (calm ? 150 : 75)) (one = false), this.on.set(q.id, this.raise(q.kind, q.pose, q)), (this.look = 0.8); else if (has && d > 175) has.removeFromParent(), this.on.delete(q.id); }
    }
    const here = new Set();
    for (const [id, kind, q] of people) {
      const key = kind + " " + q.id; let o = this.who.get(id); if (o && o.userData.key !== key) o.removeFromParent(), (o = null);
      if (!o) (o = this.raise(kind, q.pose, q)), Object.assign(o.userData, { key, next: now + 4 + Math.random() * 4 }), this.who.set(id, o); here.add(id);
      const u = o.userData; if (now > u.next + 0.5) u.next = now + 5 + Math.random() * 5; const open = now > u.next && !(now > u.next + 0.2 && now < u.next + 0.29); for (const m of u.eyes) m.material = open ? wake : blank;
    }
    for (const [id, o] of this.who) if (!here.has(id)) o.removeFromParent(), this.who.delete(id);
  }
}
