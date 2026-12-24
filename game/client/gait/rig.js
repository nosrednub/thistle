// The skeleton everybody shares, and how a pose (see POSE below) becomes bones. No meshes, no page,
// so that tests can run it. Lengths are body units: a rabbit is 1.2 tall, whoever it is.
import * as THREE from "three";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---- Rest skeleton. Faces +z; +x is the character's left. -------------------------------
export const REST = {
  hips: V(0, 0.5, 0), spine: V(0, 0.64, 0.005), chest: V(0, 0.79, 0.005), neck: V(0, 0.92, 0), head: V(0, 1.0, 0.015), crown: V(0, 1.13, 0.0),
  tail: V(0, 0.5, -0.085), tailTip: V(0, 0.54, -0.17), tailMid: V(0, 0.45, -0.22), tailEnd: V(0, 0.3, -0.34),
};
for (const [s, k] of [["L", 1], ["R", -1]]) {
  REST["shoulder" + s] = V(0.1 * k, 0.86, -0.005); REST["elbow" + s] = V(0.2 * k, 0.725, -0.015); REST["wrist" + s] = V(0.29 * k, 0.59, 0.02); REST["paw" + s] = V(0.325 * k, 0.535, 0.04);
  REST["hip" + s] = V(0.068 * k, 0.48, 0); REST["knee" + s] = V(0.082 * k, 0.28, 0.035); REST["ankle" + s] = V(0.084 * k, 0.075, -0.035); REST["toe" + s] = V(0.09 * k, 0.03, 0.115);
  REST["earA" + s] = V(0.048 * k, 1.1, -0.01); REST["earB" + s] = V(0.085 * k, 1.29, -0.035); REST["earC" + s] = V(0.1 * k, 1.47, -0.03);
}
export const BONES = [["hips", "hips", "spine"], ["belly", "spine", "chest"], ["chest", "chest", "neck"], ["head", "head", "crown"], ["tail", "tail", "tailTip"], ["brush", "tailMid", "tailEnd"]];
for (const s of ["L", "R"]) BONES.push(["arm" + s, "shoulder" + s, "elbow" + s], ["fore" + s, "elbow" + s, "wrist" + s], ["hand" + s, "wrist" + s, "paw" + s], ["thigh" + s, "hip" + s, "knee" + s], ["shin" + s, "knee" + s, "ankle" + s], ["foot" + s, "ankle" + s, "toe" + s], ["ear" + s, "earA" + s, "earB" + s], ["tip" + s, "earB" + s, "earC" + s]);
export const INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i]));
export const FORE = REST.elbowL.distanceTo(REST.wristL), ARM = REST.shoulderL.distanceTo(REST.elbowL), THIGH = REST.hipL.distanceTo(REST.kneeL), SHIN = REST.kneeL.distanceTo(REST.ankleL);
export const FOOT = 0.157, SOLE = 0.29, PALM = 0.09, SLIP = 0.07; // ankle to ball, the angle that lies flat, wrist to fingers, and how far a shoulder blade slides

// A pose. Sides are 0 (left) and 1 (right).
//   hx hy hz        hips                 pitch   lean of the back, forward       tip   extra lean of the hips alone
//   bend            chest beyond back    roll    sideways                        spin  round the long axis, for lying on a side
//   twist           chest against hips   nod look cock   head: down, left, sideways, after the body's own lean
//   f0x f0y f0z f0r ankle, and how far the heel is up      h0x h0y h0z wrist     h0f h0r  how firmly the palm points its own way, and how far down
//   ex ey ez  which way the elbows point (x is outward)    ea 1: straight back from the arm, as on all fours, whatever it is doing
//   kx  how far the knees fall outward. They always bend forward, square to the leg, so they can never flip over.
//   kl  1: hips near the ground, knees up and out like a frog's
//   ko  how far out a knee goes when the leg is folded right up: 1.3 is a frog
//   toe how far the toes turn out, below 0 in
//   ear 0 up, 1.4 flat back      tail lift, wag sideways   lid 0 open, 1 shut    puff belly
export const POSE = {
  hx: 0, hy: 0.47, hz: 0, pitch: 0.03, tip: 0, bend: 0.03, roll: 0, spin: 0, twist: 0, nod: 0, look: 0, cock: 0, ear: 0.05, tail: 0, wag: 0, lid: 0, puff: 0,
  f0x: 0.085, f0y: 0.075, f0z: -0.03, f0r: 0, f1x: -0.085, f1y: 0.075, f1z: 0.02, f1r: 0,
  h0x: 0.17, h0y: 0.57, h0z: 0.05, h0r: 0, h0f: 0, h1x: -0.17, h1y: 0.57, h1z: 0.05, h1r: 0, h1f: 0,
  ex: 0.5, ey: -0.5, ez: -0.8, ea: 0, kx: 0.12, kl: 0, ko: 0.4, toe: 0.05,
};
export const KEYS = Object.keys(POSE);

const _m = new THREE.Matrix4(), _x = V(), _z = V(), _d = V(), _p = V(), _c = V(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _s = new THREE.Quaternion(), UP = V(0, 1, 0);
function frame(dir, pole, out) {
  _x.crossVectors(dir, pole); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize(); _z.crossVectors(_x, dir);
  return out.setFromRotationMatrix(_m.makeBasis(_x, dir, _z));
}
// Two bones from a towards target. Writes the joint and where the end really gets to.
// was: which way the joint pointed last time, and turn how far round it may swing since. Without them it can flip over in one step.
export function solve(a, target, l1, l2, pole, mid, end, was, turn = 9) {
  _d.subVectors(target, a); const far = _d.length(), len = clamp(far, 0.03, (l1 + l2) * 0.998); _d.divideScalar(far || 1);
  end.copy(a).addScaledVector(_d, len);
  const c = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1);
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  if (was) {
    if (turn < 3) { was.addScaledVector(_d, -was.dot(_d)); if (was.lengthSq() > 1e-4) { was.normalize(); _c.crossVectors(_d, was); const by = Math.atan2(_p.dot(_c), _p.dot(was)); if (Math.abs(by) > turn) { const t = by < 0 ? -turn : turn; _p.copy(was).multiplyScalar(Math.cos(t)).addScaledVector(_c, Math.sin(t)); } } }
    was.copy(_p);
  }
  mid.copy(a).addScaledVector(_d, c * l1).addScaledVector(_p, Math.sqrt(1 - c * c) * l1);
  return far - (l1 + l2); // how much too far it was, or below 0 how much to spare
}
const rot = (q, pitch, yaw, roll, spin) => { q.setFromEuler(_e.set(pitch, yaw, roll)); return spin ? q.multiply(_s.setFromAxisAngle(UP, spin)) : q; };
const R = (a, b) => V().subVectors(REST[b], REST[a]);
const D = { spine: R("hips", "spine"), chest: R("spine", "chest"), neck: R("chest", "neck"), head: R("neck", "head"), tail: R("hips", "tail"), brush: R("tail", "tailMid"), side: ["L", "R"].map((s) => ({ sh: R("chest", "shoulder" + s), hip: R("hips", "hip" + s), ear: R("head", "earA" + s), tip: R("earA" + s, "earB" + s) })) };
const AXIS = BONES.map(([, a, b]) => R(a, b).normalize());
const FEET = ["footL", "footR"].map((n) => frame(AXIS[INDEX[n]], UP, new THREE.Quaternion()).invert());
const N = ["L", "R"].map((s) => Object.fromEntries(["arm", "fore", "hand", "thigh", "shin", "foot", "ear", "tip"].map((n) => [n, INDEX[n + s]])));

export class Rig {
  constructor() {
    this.bones = BONES.map(([name]) => Object.assign(new THREE.Bone(), { name }));
    this.qh = new THREE.Quaternion(); this.qb = new THREE.Quaternion(); this.qc = new THREE.Quaternion(); this.qHead = new THREE.Quaternion(); this.q1 = new THREE.Quaternion();
    this.neck = V(); this.head = V(); this.a = V(); this.b = V(); this.c = V(); this.d = V(); this.pole = V(); this.sh = [V(), V()]; this.hip = [V(), V()]; this.over = [0, 0, 0, 0]; this.slack = [1, 1, 1, 1]; this.eased = [0, 0, 0, 0]; this.bent = [V(), V(), V(), V()];
  }
  // slack: how much further a limb could reach. eased: how much of it went in the last step.
  reached(n, by, spare = 0) { this.over[n] = Math.max(0, by); by -= spare; this.eased[n] = this.slack[n] + by; this.slack[n] = -by; }
  put(i, at, q) { const b = this.bones[i]; b.position.copy(at); b.quaternion.copy(q); }
  aim(i, a, b) { const o = this.bones[i]; o.position.copy(a); this.d.subVectors(b, a).normalize(); o.quaternion.setFromUnitVectors(AXIS[i], this.d); } // the shortest swing from rest keeps limbs from twisting
  // ears: bend and its speed for each side. tail: [lift, late lift, sway, late sway] in world terms.
  place(p, ears, tail, turn = 9) {
    const { qh, qb, qc, qHead, q1, a, b, c, pole } = this;
    rot(qh, p.pitch * 0.55 + p.tip, -p.twist * 0.6, p.roll * 0.6, p.spin); rot(qb, p.pitch + p.bend * 0.5, p.twist * 0.2, p.roll, p.spin); rot(qc, p.pitch + p.bend, p.twist, p.roll, p.spin);
    a.set(p.hx, p.hy, p.hz); this.put(0, a, qh);
    b.copy(D.tail).applyQuaternion(qh).add(a); rot(q1, tail[0], -p.twist * 0.6 + tail[2], 0, 0); this.put(4, b, q1); b.add(c.copy(D.brush).applyQuaternion(q1)); rot(q1, tail[1], -p.twist * 0.6 + tail[3], 0, 0); this.put(5, b, q1);
    for (let i = 0; i < 2; i++) this.hip[i].copy(D.side[i].hip).applyQuaternion(qh).add(a);
    b.copy(D.spine).applyQuaternion(qh).add(a); this.put(1, b, qb); const w = 1 + p.puff; this.bones[1].scale.set(w, 1, w);
    b.add(c.copy(D.chest).applyQuaternion(qb)); this.put(2, b, qc); this.neck.copy(D.neck).applyQuaternion(qc).add(b);
    rot(qHead, p.pitch + p.bend + p.nod, p.look, p.roll * 0.3 + p.cock, 0); this.head.copy(D.head).applyQuaternion(qc).add(this.neck); this.put(3, this.head, qHead);
    const chest = this.bones[2].position;
    for (let i = 0; i < 2; i++) {
      const n = N[i], sg = i ? -1 : 1, bend = ears[i * 2], v = ears[i * 2 + 1];
      a.copy(D.side[i].ear).applyQuaternion(qHead).add(this.head); rot(q1, -bend * 0.8, 0, 0, 0).premultiply(qHead); this.put(n.ear, a, q1);
      a.add(b.copy(D.side[i].tip).applyQuaternion(q1)); rot(q1, -bend * 1.35 - v * 0.03, 0, 0, 0).premultiply(qHead); this.put(n.tip, a, q1);
      // Arm
      a.copy(D.side[i].sh).applyQuaternion(qc).add(chest); this.sh[i].copy(a); b.set(i ? p.h1x : p.h0x, i ? p.h1y : p.h0y, i ? p.h1z : p.h0z); this.d.subVectors(b, a).normalize(); pole.set(p.ex * sg, p.ey * (1 - p.ea) - this.d.z * p.ea, p.ez * (1 - p.ea) + this.d.y * p.ea);
      const lack = b.distanceTo(a) - (ARM + FORE) * 0.99, slip = clamp(lack, 0, SLIP * p.ea); a.addScaledVector(this.d, slip); // down on the hands, the shoulder blade slides after a hand that reaches
      this.reached(2 + i, solve(a, b, ARM, FORE, pole, c, this.wrist = this.wrist || V(), this.bent[2 + i], turn), SLIP * p.ea - slip); const wrist = this.wrist;
      this.aim(n.arm, a, c); this.aim(n.fore, c, wrist);
      const f = i ? p.h1f : p.h0f, r = i ? p.h1r : p.h0r; b.subVectors(wrist, c).normalize(); if (f) b.set(mix(b.x, sg * 0.1, f), mix(b.y, -Math.sin(r), f), mix(b.z, Math.cos(r), f));
      this.aim(n.hand, wrist, b.add(wrist));
      // Leg
      a.copy(this.hip[i]); b.set(i ? p.f1x : p.f0x, i ? p.f1y : p.f0y, i ? p.f1z : p.f0z); const far = this.d.subVectors(b, a).length(), w = sat((far - 0.1) / 0.14) * (1 - p.kl), u = 1 - w; this.d.divideScalar(far || 1); pole.set((p.kx * w + p.ko * u) * sg, this.d.z * w + 0.75 * u, -this.d.y * w + 0.6 * u); // folded right up, the knee goes up and a little out
      this.reached(i, solve(a, b, THIGH, SHIN, pole, c, wrist, this.bent[i], turn)); this.aim(n.thigh, a, c); this.aim(n.shin, c, wrist);
      const t = (i ? p.f1r : p.f0r) + SOLE, foot = this.bones[n.foot]; foot.position.copy(wrist); const flat = Math.sqrt(1 - p.toe * p.toe); frame(this.d.set(sg * p.toe, -Math.sin(t) * flat, Math.cos(t) * flat), UP, foot.quaternion).multiply(FEET[i]);
    }
  }
}
