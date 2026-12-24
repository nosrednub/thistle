// The small animals that need a hand: a robin caught in brambles, fireflies shut in a jar, a
// squirrel that has lost its acorn. All built here from rounded shapes, with down or fur on top.
import * as THREE from "three";
import { egg, limb, ball } from "../shared/sculpt.js";
import { FRIENDS } from "../shared/friends.js";

const { sin, cos, min, max, abs, floor, hypot, PI, exp } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), C = (h) => new THREE.Color(h), mix = (a, b, t) => a + (b - a) * t, sat = (v) => min(1, max(0, v)), soft = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
let seedN = 5; const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
const melt = (parts, k) => (x, y, z) => { let d = 9; for (const f of parts) { const e = f(x, y, z), h = max(0, k - abs(d - e)) / k; d = min(d, e) - h * h * k * 0.25; } return d; };
// A smooth skin around a shape, then as many see-through layers of down as asked for.
function skin(f, lo, hi, S, tone, fuzz, layers) {
  const [NX, NY, NZ] = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / S) + 2), at = (i, j, k) => i + NX * (j + NY * k), v = new Float32Array(NX * NY * NZ), id = new Int32Array(NX * NY * NZ).fill(-1), P = [], I = [];
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) v[at(i, j, k)] = f(lo[0] + i * S, lo[1] + j * S, lo[2] + k * S);
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0; const edge = (a, b, c, d, e, g) => { const p = v[at(i + a, j + b, k + c)], q = v[at(i + d, j + e, k + g)]; if (p < 0 === q < 0) return; const t = p / (p - q); n++; x += a + (d - a) * t; y += b + (e - b) * t; z += c + (g - c) * t; };
    for (const [u, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) (edge(0, u, w, 1, u, w), edge(u, 0, w, u, 1, w), edge(u, w, 0, u, w, 1));
    if (n) (id[at(i, j, k)] = P.length / 3), P.push(lo[0] + (i + x / n) * S, lo[1] + (j + y / n) * S, lo[2] + (k + z / n) * S);
  }
  for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const s = v[at(i, j, k)] < 0, quad = (o, a, b, c, d) => { if (s === v[o] < 0) return; I.push(...(s ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).map((e) => id[e])); };
    quad(at(i + 1, j, k), at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)); quad(at(i, j + 1, k), at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)); quad(at(i, j, k + 1), at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  const n = P.length / 3, N = [], K = [], F = [], e = S * 0.5, c = C(0);
  for (let i = 0; i < n; i++) { const [x, y, z] = P.slice(i * 3, i * 3 + 3), g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); N.push(g.x, g.y, g.z); tone(x, y, z, c, g); K.push(c.r, c.g, c.b); F.push(fuzz(x, y, z)); }
  const G = (m) => { const g = new THREE.BufferGeometry(), pos = [], nor = [], col = [], fz = [], ly = [], ix = []; for (let l = 0; l < m; l++) { const o = pos.length / 3; for (const q of P) pos.push(q); for (const q of N) nor.push(q); for (const q of K) col.push(q); for (const q of F) (fz.push(q), ly.push(m > 1 ? (l + 1) / m : 0)); for (const q of I) ix.push(q + o); } g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("fuzz", new THREE.Float32BufferAttribute(fz, 1)); g.setAttribute("layer", new THREE.Float32BufferAttribute(ly, 1)); g.setIndex(ix); return g; };
  return { under: G(1), down: G(layers) };
}
const RIM = "totalEmissiveRadiance += diffuseColor.rgb * (.02 + .3 * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.));";
const firm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }); firm.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", RIM)); firm.color.setScalar(0.62);
const down = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
down.onBeforeCompile = (s) => {
  s.vertexShader = "attribute float fuzz, layer; varying vec3 vR; varying float vL;\n" + s.vertexShader.replace("#include <begin_vertex>", "vR = position; vL = layer; vec3 back = vec3(0., -.35, -1.), lay = back - normal * dot(back, normal); vec3 transformed = position + (normal * layer * (1. - .3 * layer) + lay * layer * layer * .75) * fuzz;");
  s.fragmentShader = `varying vec3 vR; varying float vL; float hh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973) + .137); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }\n` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
    vec3 s = mat3(.8, .36, -.48, 0., .8, .6, .6, -.48, .64) * vR; s += .0045 * sin(s.yzx * 95.) + .002 * sin(s.zxy * 240.); vec3 q = s * vec3(300., 300., 210.), c = floor(q); float a = hh(c), lock = .5 + .5 * sin(s.x * 210. + 2. * sin(s.y * 130.)) * sin(s.y * 190. + 2. * sin(s.z * 120.)); vec3 o = fract(q) - .5 - .45 * (vec3(hh(c + 3.1), hh(c + 5.7), hh(c + 9.3)) - .5); float tall = .35 + .45 * a + .2 * lock; if (vL > tall || dot(o, o) > mix(.6, .06, vL / tall)) discard;
    diffuseColor.rgb *= mix(.42, 1.12, vL) * (.82 + .3 * a) * (.86 + .26 * lock);`).replace("#include <emissivemap_fragment>", RIM);
};
const pair = ({ under, down: d }) => { const g = new THREE.Group(), a = new THREE.Mesh(under, firm), b = new THREE.Mesh(d, down); a.castShadow = true; a.receiveShadow = b.receiveShadow = true; g.add(a, b); g.userData.down = b; return g; };
const black = new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 0.12 }), white = new THREE.MeshBasicMaterial({ color: 0xffffff }), horn = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.5 }), dot = new THREE.SphereGeometry(1, 14, 10);
const eye = (to, x, y, z, r) => { const e = new THREE.Mesh(dot, black), w = new THREE.Mesh(dot, white); e.position.set(x, y, z); e.scale.setScalar(r); w.position.set(x * 1.08 + r * 0.25, y + r * 0.45, z + r * 0.72); w.scale.setScalar(r * 0.24); to.add(e, w); };
const tube = (pts, r, mat, n = 14) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 6), mat); m.castShadow = true; return m; };

// ---- The robin ---------------------------------------------------------------------------------
const BACK = C(0x755d3d), RED = C(0xd8702a), ASH = C(0x8b929a), PALE = C(0xe6dfd0), made = {};
function featherShape() { // one vane with a pale shaft, bowed a little
  const g = new THREE.BufferGeometry(), p = [], c = [], ix = []; const M = 7;
  for (let i = 0; i <= M; i++) { const t = i / M, w = 0.5 * Math.pow(sin(PI * min(1, 0.12 + t * 0.9)), 0.55) * (1 - 0.15 * t); for (const s of [-1, 0, 1]) { p.push(s * w * (s < 0 ? 0.75 : 1), 0.05 * sin(t * PI) + (s ? 0 : 0.03), t); const k = s ? (s > 0 ? 1.12 : 0.62) * mix(0.75, 1.1, t) : 0.5; c.push(k, k, k); } }
  for (let i = 0; i < M; i++) for (const s of [0, 1]) { const o = i * 3 + s; ix.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const vane = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
const quills = [...Array.from({ length: 9 }, (_, i) => ({ row: 0, t: 1 - i * 0.05, l: 0.2 - i * 0.008, w: 0.046, tone: 0x6b5336 })), ...Array.from({ length: 7 }, (_, i) => ({ row: 1, t: 0.55 - i * 0.075, l: 0.135, w: 0.046, tone: 0x7d6340 })), ...Array.from({ length: 9 }, (_, i) => ({ row: 2, t: 0.95 - i * 0.1, l: 0.085, w: 0.036, tone: 0x8f7450 })), ...Array.from({ length: 9 }, (_, i) => ({ row: 3, t: 0.9 - i * 0.1, l: 0.052, w: 0.034, tone: 0x9a7f55 }))];
function robin() {
  const g = new THREE.Group(), it = new THREE.Group(); g.add(it);
  made.robin ||= skin(melt([egg(0, 0.17, -0.01, 0.083, 0.082, 0.118), ball(0, 0.255, 0.068, 0.058), limb([0, 0.2, 0.04], [0, 0.245, 0.062], 0.066, 0.055), limb([0, 0.155, -0.1], [0, 0.15, -0.15], 0.04, 0.022)], 0.05), [-0.13, 0.05, -0.21], [0.13, 0.35, 0.17], 0.0075, (x, y, z, c) => {
    const front = z * 0.85 + (0.2 - y) * 0.15, bib = min(soft(0.028, 0.052, front + 0.012 * sin(x * 90)), soft(0.115, 0.14, y)) * (1 - soft(0.262, 0.285, y - z * 0.18)), edge = soft(-0.0, 0.04, front) * (1 - soft(0.27, 0.3, y - z * 0.18)), low = 1 - soft(0.1, 0.17, y + 0.3 * max(0, -z));
    c.copy(BACK).lerp(ASH, edge * 0.8).lerp(PALE, low).lerp(RED, bib);
  }, (x, y, z) => (y > 0.24 && z > 0.08 ? 0.005 : abs(x) > 0.05 && z < 0.05 ? 0.007 : 0.017), 9);
  const body = pair(made.robin); it.add(body); eye(it, 0.047, 0.27, 0.102, 0.0135); eye(it, -0.047, 0.27, 0.102, 0.0135);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.0115, 0.045, 8), horn); beak.position.set(0, 0.252, 0.142); beak.rotation.x = PI / 2 + 0.12; beak.scale.x = 0.8; it.add(beak);
  const legs = new THREE.Group(), leg = new THREE.MeshStandardMaterial({ color: 0x6b4527, roughness: 0.7 }); for (const s of [-1, 1]) { legs.add(tube([V(s * 0.03, 0.1, 0.005), V(s * 0.034, 0.055, -0.012), V(s * 0.035, 0.006, 0.006)], 0.0045, leg, 8)); for (const a of [-0.5, 0, 0.5, PI]) legs.add(tube([V(s * 0.035, 0.007, 0.006), V(s * 0.035 + sin(a) * 0.016, 0.009, 0.006 + cos(a) * 0.016), V(s * 0.035 + sin(a) * 0.032, 0.002, 0.006 + cos(a) * 0.032)], 0.0032, leg, 5)); } it.add(legs);
  made.vane ||= featherShape(); const tail = new THREE.InstancedMesh(made.vane, vane, 7), o = new THREE.Object3D(); for (let i = 0; i < 7; i++) { o.position.set((i - 3) * 0.007, 0.155 - abs(i - 3) * 0.002, -0.125); o.rotation.set(0.08, PI + (i - 3) * 0.06, 0); o.scale.set(0.032, 0.05, 0.135); o.updateMatrix(); tail.setMatrixAt(i, o.matrix); tail.setColorAt(i, C(0x735a3b)); } tail.castShadow = true; tail.frustumCulled = false; it.add(tail);
  const wings = [-1, 1].map((s) => { const m = new THREE.InstancedMesh(made.vane, vane, quills.length); quills.forEach((q, i) => m.setColorAt(i, C(q.tone))); m.frustumCulled = false; m.castShadow = true; m.userData.s = s; it.add(m); return m; });
  // f: 0 folded, 1 spread. beat: how high the wing is, in radians
  const pose = (f, beat) => { for (const m of wings) { const s = m.userData.s; quills.forEach((q, i) => {
    const out = q.t * 0.19, a = mix(-0.05 + q.t * 0.12, [q.t * 1.75 - 0.5, 0.15, 0.1 + q.t * 0.4, 0.1 + q.t * 0.4][q.row], f), lift = beat * (0.6 + 0.6 * q.t), r = q.row * 0.0045 + i * 0.0003;
    const fx = 0.088 - abs(q.t - 0.5) * 0.012 + r * 0.6, fy = 0.215 - q.row * -0.006 - (1 - q.t) * 0.055, fz = 0.052 - q.t * 0.085 + q.row * 0.012, sx = 0.055 + out * cos(lift), sy = 0.215 + out * sin(lift) + r, sz = 0.045 - 0.02 * q.t;
    o.position.set(s * mix(fx, sx, f), mix(fy, sy, f), mix(fz, sz, f)); o.rotation.set(0, 0, 0, "YXZ"); o.rotation.set(mix(0.16, 0.08, f), PI - s * a, s * mix(1.25, lift, f), "YXZ"); o.scale.set(q.w, 0.05, q.l * mix(0.78, 1, f)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; } };
  const vine = new THREE.MeshStandardMaterial({ color: 0x4d3a22, roughness: 0.95 }), leaf = new THREE.MeshStandardMaterial({ color: 0x4f6a2c, roughness: 0.8, side: THREE.DoubleSide }), knot = new THREE.Group();
  for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, h = 0.05 + rnd() * 0.17, R = 0.115 + rnd() * 0.035, tilt = (rnd() - 0.5) * 0.24, pts = Array.from({ length: 9 }, (_, i) => { const t = a + i * 0.75, r = i < 1 || i > 7 ? 0.32 : R * (1 + 0.1 * sin(i * 2 + k)); return V(cos(t) * r, max(0.008, i < 1 || i > 7 ? 0.01 : h + sin(t) * tilt), sin(t) * r * 1.1); }); knot.add(tube(pts, 0.0055, vine, 46)); for (const i of [1, 3, 5, 6]) { const th = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.02, 5), vine); th.position.copy(pts[i]); th.rotation.set(rnd() * 6, 0, rnd() * 6); knot.add(th); const l = new THREE.Mesh(made.vane, leaf); l.position.copy(pts[i]); l.rotation.set(rnd() - 0.8, rnd() * 6.28, rnd() - 0.5); l.scale.set(0.045, 0.06, 0.06); l.castShadow = true; knot.add(l); } } g.add(knot);
  let f = 0; return { g, size: 1.7, tag: 0.75, down: [body], tick(q, dt, t) {
    const fly = q.state !== "stuck", frantic = !fly && sin(t * 0.7 + q.id) > 0.75; knot.visible = !fly; legs.visible = !fly; f += ((fly ? 1 : frantic ? 0.42 : 0) - f) * (1 - exp(-9 * dt));
    pose(f, fly ? 0.15 + sin(t * 21) * 0.95 : 0.35 + sin(t * 30) * 0.4 * f); it.rotation.set(fly ? -0.12 : 0.05 * sin(t * 1.3), fly ? 0 : frantic ? sin(t * 9) * 0.16 : 0, fly ? 0 : frantic ? sin(t * 13) * 0.1 : 0); it.position.y = fly ? sin(t * 21 + 1.2) * 0.02 : frantic ? abs(sin(t * 12)) * 0.015 : 0;
  } };
}

// ---- The squirrel ------------------------------------------------------------------------------
const RUST = C(0x8c421c), CREAM = C(0xe9ddc6), DARK = C(0x4f2612);
function squirrel() {
  const g = new THREE.Group(), it = new THREE.Group(); g.add(it);
  const fur = (belly) => (x, y, z, c, n) => c.copy(RUST).lerp(CREAM, belly ? soft(0.25, 0.75, n.z * 0.9 - n.y * 0.35 - abs(x) * 5) : 0);
  made.trunk ||= skin(melt([egg(0, 0.17, -0.02, 0.088, 0.13, 0.095), limb([0, 0.24, 0.015], [0, 0.31, 0.045], 0.07, 0.052), ...[-1, 1].flatMap((s) => [egg(s * 0.075, 0.105, 0.0, 0.05, 0.085, 0.085), limb([s * 0.08, 0.03, 0.0], [s * 0.085, 0.022, 0.11], 0.026, 0.02)])], 0.035), [-0.17, -0.02, -0.16], [0.17, 0.4, 0.17], 0.0095, (x, y, z, c, n) => { fur(abs(x) < 0.07 && y > 0.07)(x, y, z, c, n); if (y < 0.045) c.lerp(DARK, 0.4); }, (x, y, z) => (y < 0.05 ? 0.005 : 0.017), 8);
  made.head ||= skin(melt([ball(0, 0.0, 0, 0.066), limb([0, -0.012, 0.035], [0, -0.02, 0.083], 0.044, 0.02), ...[-1, 1].flatMap((s) => [ball(s * 0.033, -0.022, 0.045, 0.028), limb([s * 0.04, 0.045, -0.01], [s * 0.056, 0.098, -0.02], 0.02, 0.006)])], 0.024), [-0.1, -0.09, -0.09], [0.1, 0.15, 0.13], 0.0065, (x, y, z, c) => { c.copy(RUST).lerp(CREAM, soft(-0.012, -0.034, y + 0.12 * max(0, z - 0.04)) * soft(-0.02, 0.02, z)); const e = hypot(abs(x) - 0.046, y - 0.014, z - 0.04); c.lerp(CREAM, 0.7 * soft(0.026, 0.019, e)); if (y > 0.085) c.lerp(DARK, 0.75); }, (x, y, z) => (y > 0.085 ? 0.034 : z > 0.05 ? 0.004 : 0.011), 8);
  made.tail ||= skin(melt([limb([0, 0, 0], [0, 0.06, -0.09], 0.03, 0.05), limb([0, 0.06, -0.09], [0, 0.22, -0.12], 0.05, 0.062), limb([0, 0.22, -0.12], [0, 0.37, -0.09], 0.062, 0.055), limb([0, 0.37, -0.09], [0, 0.42, -0.16], 0.052, 0.026)], 0.05), [-0.12, -0.06, -0.25], [0.12, 0.52, 0.06], 0.011, (x, y, z, c) => c.copy(DARK).lerp(RUST, soft(0.0, 0.05, abs(x) + 0.4 * max(0, y - 0.3))), () => 0.058, 11);
  made.arm ||= skin(melt([limb([0, 0, 0], [0, -0.055, 0.03], 0.024, 0.018), limb([0, -0.055, 0.03], [0, -0.065, 0.1], 0.017, 0.013), ball(0, -0.066, 0.108, 0.016)], 0.015), [-0.05, -0.1, -0.05], [0.05, 0.05, 0.15], 0.006, (x, y, z, c) => c.copy(RUST).lerp(DARK, soft(0.08, 0.1, z)), (x, y, z) => (z > 0.09 ? 0.002 : 0.009), 6);
  const trunk = pair(made.trunk), head = pair(made.head), tail = pair(made.tail), arms = [-1, 1].map((s) => { const a = pair(made.arm); a.position.set(s * 0.062, 0.265, 0.05); return a; }), nose = new THREE.Mesh(dot, black);
  head.position.set(0, 0.35, 0.06); tail.position.set(0, 0.07, -0.09); nose.position.set(0, -0.011, 0.104); nose.scale.set(0.009, 0.007, 0.007); head.add(nose); eye(head, 0.05, 0.015, 0.044, 0.0145); eye(head, -0.05, 0.015, 0.044, 0.0145); it.add(trunk, head, tail, ...arms);
  const soil = new THREE.Mesh(new THREE.SphereGeometry(0.17, 60, 30, 0, 6.3, 0, 1.45), new THREE.MeshStandardMaterial({ color: 0x3b291a, roughness: 1 })); { const p = soil.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.1 * sin(x * 60 + 2) * cos(z * 47) + 0.05 * sin(x * 110 + z * 70); p.setXYZ(i, x * k, y * 0.34 * k * k, z * k); } soil.geometry.computeVertexNormals(); } soil.position.set(0, -0.012, 0.27); soil.receiveShadow = true; g.add(soil);
  return { g, size: 1.45, tag: 0.95, down: [trunk, head, tail, ...arms], tick(q, dt, t) {
    const digs = q.state === "stuck" && sin(t * 0.5 + q.id) > -0.35, sing = q.state !== "stuck"; soil.visible = !sing; const k = (it.userData.k = mix(it.userData.k ?? 0, digs ? 1 : 0, 1 - exp(-6 * dt)));
    it.rotation.x = 0.62 * k; it.position.set(0, -0.015 * k, 0.02 * k); head.rotation.set(-0.35 * k + (sing ? 0.1 * sin(t * 17) : 0), (1 - k) * 0.6 * sin(t * 0.9) * (sing ? 0.3 : 1), 0); tail.rotation.set(-0.5 * k + (sing ? 0.22 * sin(t * 15) : 0.05 * sin(t * 1.7)), 0, 0.06 * sin(t * 2.1)); arms.forEach((a, i) => a.rotation.set(mix(0.25 + 0.05 * sin(t * 2), 0.5 + 0.6 * sin(t * 13 + i * PI), k), i ? -0.22 : 0.22, 0));
  } };
}

// ---- Fireflies ---------------------------------------------------------------------------------
let glow = null;
const gleam = () => { if (glow) return glow; const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "#fffbe0"); r.addColorStop(0.14, "#ffe98a"); r.addColorStop(0.4, "#c8d94c55"); r.addColorStop(1, "#a0c83000"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (glow = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); };
function jar() {
  const g = new THREE.Group(), pot = new THREE.Group(), turn = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 36);
  const glass = new THREE.Mesh(turn([[0, 0.004], [0.09, 0.004], [0.108, 0.02], [0.112, 0.06], [0.112, 0.2], [0.1, 0.238], [0.074, 0.258], [0.072, 0.272], [0.083, 0.28], [0.083, 0.292], [0.07, 0.296]]), new THREE.MeshPhysicalMaterial({ color: 0xcfe8e0, roughness: 0.06, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1, envMapIntensity: 1.4 }));
  const cork = new THREE.Mesh(turn([[0, 0.262], [0.064, 0.262], [0.073, 0.31], [0.066, 0.322], [0, 0.324]]), new THREE.MeshStandardMaterial({ color: 0x9a6c3e, roughness: 1 })), cord = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.006, 8, 30), new THREE.MeshStandardMaterial({ color: 0xb79c68, roughness: 1 })); cord.rotation.x = PI / 2; cord.position.y = 0.265; cork.castShadow = glass.castShadow = true;
  made.vane ||= featherShape(); const green = new THREE.MeshStandardMaterial({ color: 0x5f7f33, side: THREE.DoubleSide, roughness: 0.8 }); for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(made.vane, green); l.rotation.set(-0.5 - rnd() * 0.6, i * 0.9, 0); l.scale.set(0.05, 0.05, 0.1); l.position.y = 0.01; pot.add(l); } pot.add(glass, cork, cord); g.add(pot);
  const flies = Array.from({ length: 16 }, (_, i) => { const s = new THREE.Sprite(gleam()); s.userData = { a: rnd() * 6.28, b: rnd() * 6.28, v: 0.6 + rnd() * 0.8, i }; g.add(s); return s; }); let k = 0;
  return { g, size: 1.25, tag: 0.75, down: [], tick(q, dt, t) {
    const out = q.state !== "stuck"; pot.visible = !out; k += ((out ? 1 : 0) - k) * (1 - exp(-1.6 * dt)); const R = mix(0.06, 0.85, k), H = mix(0.075, 0.6, k);
    for (const s of flies) { const { a, b, v, i } = s.userData; s.position.set(R * sin(t * v + a) * cos(t * 0.37 + b), mix(0.13, 0.3, k) + H * sin(t * v * 0.8 + b), R * cos(t * v * 0.9 + a * 2)); s.scale.setScalar(max(0.001, (0.05 + 0.05 * max(0, sin(t * (1.1 + v) + i))) * mix(1, 4.2, k))); }
  } };
}
const MAKE = { robin, squirrel, jar };

// Where they are, as the referee tells it, smoothed between one word and the next.
export class Friends {
  constructor(scene) { this.scene = scene; this.all = new Map(); this.t = 0; }
  clear() { for (const f of this.all.values()) f.m?.g.removeFromParent(); this.all.clear(); }
  set(list) {
    for (const [id, f] of this.all) if (!list.some((q) => q.id === id && q.kind === f.kind)) (f.m?.g.removeFromParent(), this.all.delete(id));
    for (const q of list) { let f = this.all.get(q.id); if (!f) this.all.set(q.id, (f = { ...q, m: null, next: 3 + Math.random() * 9 })); Object.assign(f, q); }
  }
  // Built only when somebody comes near, and one at a time
  build(f) { const m = (f.m = MAKE[f.kind]()); m.g.scale.setScalar(m.size); m.g.position.set(f.x, f.y, f.z); m.g.rotation.y = f.yaw; this.scene.add(m.g); }
  moved(rows) { for (const [id, x, y, z, yaw, s] of rows) { const f = this.all.get(id); if (f) Object.assign(f, { x, y, z, yaw, state: s === 2 ? "sing" : "off", waits: s === 1 }); } }
  near(at, reach) { let best = null, d = reach; for (const f of this.all.values()) { const e = hypot(f.x - at.x, f.y - at.y, f.z - at.z); if (f.state === "stuck" && e < d) (d = e), (best = f); } return best; }
  // Only an animal that is really there makes a sound, and not often. say(name, at, reach)
  tick(dt, cam, say, puff) {
    this.t += dt; const near = this.near(cam, 34); let built = false;
    for (const f of this.all.values()) {
      const d = hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z); if (!f.m) { if (d > 125 || built) continue; built = true; this.build(f); } const g = f.m.g; g.visible = d < 130; if (!g.visible) { g.position.set(f.x, f.y, f.z); continue; }
      const p = g.position, far = hypot(f.x - p.x, f.z - p.z) > 14, k = far ? 1 : 1 - exp(-9 * dt); p.x += (f.x - p.x) * k; p.y += (f.y - p.y) * k; p.z += (f.z - p.z) * k; const a = f.yaw - g.rotation.y; g.rotation.y += Math.atan2(sin(a), cos(a)) * (1 - exp(-7 * dt)); f.m.tick(f, dt, this.t); for (const q of f.m.down) q.userData.down.visible = d < 26;
      const free = f.state !== "stuck"; if (!free && f !== near) continue; if ((f.next -= dt) > 0) continue;
      f.next = free ? (f.state === "sing" ? 3.5 : 6) + Math.random() * 3 : 13 + Math.random() * 9; const v = { robin: f.state === "sing" ? "song" : "chirp", squirrel: free ? "chatter" : "scrabble", jar: "chime" }[f.kind]; if (!(free && f.kind === "jar")) say(v, f, free ? 70 : 34);
    }
    for (const f of this.all.values()) if (f.state !== "stuck" && f.m?.g.visible && (f.dust = (f.dust || 0) - dt) < 0) (f.dust = 0.16), puff(f.m.g.position, 1, { color: f.kind === "jar" ? 0xd9ee7a : 0xffd98a, up: -0.3, out: 0.25, size: 0.09, life: 1.6, y: f.kind === "robin" ? 0.2 : 0.4, fade: 0.8, fall: 0.1 });
  }
}
export { FRIENDS };
