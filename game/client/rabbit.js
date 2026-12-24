// The cast. Each is one continuous body. The body is a single skin, meshed once from smoothly blended
// volumes, then bent by bones. Nothing is keyframed: feet and paws are placed on the real
// collision surface every frame and the joints are solved to reach them.
import * as THREE from "three";
import { skins as paints, LAY, SKIN } from "./surface.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k), sat = (v) => clamp(v, 0, 1);

// ---- Rest skeleton. Faces +z; +x is the rabbit's left. -------------------------------
const REST = {
  hips: V(0, 0.5, 0), spine: V(0, 0.64, 0.005), chest: V(0, 0.79, 0.005), neck: V(0, 0.92, 0), head: V(0, 1.0, 0.015), crown: V(0, 1.13, 0.0),
  tail: V(0, 0.5, -0.085), tailTip: V(0, 0.54, -0.17), tailMid: V(0, 0.45, -0.22), tailEnd: V(0, 0.3, -0.34),
};
for (const [s, k] of [["L", 1], ["R", -1]]) {
  REST["shoulder" + s] = V(0.1 * k, 0.86, -0.005); REST["elbow" + s] = V(0.2 * k, 0.725, -0.015); REST["wrist" + s] = V(0.29 * k, 0.59, 0.02); REST["paw" + s] = V(0.325 * k, 0.535, 0.04);
  REST["hip" + s] = V(0.068 * k, 0.48, 0); REST["knee" + s] = V(0.082 * k, 0.28, 0.035); REST["ankle" + s] = V(0.084 * k, 0.075, -0.035); REST["toe" + s] = V(0.09 * k, 0.03, 0.115);
  REST["earA" + s] = V(0.048 * k, 1.1, -0.01); REST["earB" + s] = V(0.085 * k, 1.29, -0.035); REST["earC" + s] = V(0.1 * k, 1.47, -0.03);
}
// Everyone shares the skeleton and moves the same way; only shape and colouring differ.
// ears: [kind, length, base radius, tip radius]; tail: joints after the base with radii.
export const SPECIES = [
  { name: "Rabbit", furs: ["#94704f", "#77777b", "#bfb299", "#57443a"], cheek: 0.03, tail: [[0, 0.515, -0.105, 0.04], [0, 0.535, -0.135, 0.045]] },
  { name: "Fox", furs: ["#b9682b", "#a4552a", "#b8854a", "#76726f"], ears: "point", ear: 0.185, snout: 0.034, cheek: 0.068, tail: [[0, 0.51, -0.1, 0.034], [0, 0.45, -0.2, 0.062], [0, 0.345, -0.285, 0.088], [0, 0.235, -0.35, 0.076], [0, 0.155, -0.4, 0.022]], paint: (x, y, z, m) => (y < 0.265 && z < -0.24 ? "white" : (m === "fur" && y > 1.225 + 0.02 * Math.sin(x * 160)) ? "ink" : m === "fur" && y < 1.035 - Math.max(0, z - 0.02) * 0.1 && z > 0.012 && y > 0.93 && y < 1.1 ? "white" : m) },
  { name: "Cat", furs: ["#5c585b", "#a97a45", "#c9beaa", "#302d31"], ears: "point", ear: 0.11, snout: -0.02, cheek: 0.045, tail: [[0, 0.51, -0.09, 0.024], [0, 0.46, -0.22, 0.026], [0, 0.42, -0.34, 0.026], [0, 0.48, -0.44, 0.022]], paint: (x, y, z, m) => (m === "fur" && (y > 1.06 || z < -0.12) && Math.sin(y * 130 + z * 90) > 0.45 && Math.abs(x) < 0.09 ? "dusk" : m) },
  { name: "Bear", furs: ["#5e4330", "#3b2f2a", "#a08160", "#c6bfb4"], ears: "round", ear: 0.05, girth: 1.24, snout: 0.02, wide: 1.25, limbs: 1.16, cheek: 0.03, tail: [[0, 0.515, -0.115, 0.034], [0, 0.53, -0.135, 0.034]] },
  { name: "Mouse", furs: ["#857d77", "#a68c70", "#59524e", "#c4bcb3"], ears: "round", ear: 0.085, girth: 0.93, snout: 0.035, thin: 0.72, tail: [[0, 0.5, -0.09, 0.014], [0, 0.42, -0.22, 0.012], [0, 0.33, -0.34, 0.011], [0, 0.3, -0.45, 0.009]], tailTone: "bare" },
  { name: "Frog", furs: ["#5d7d3e", "#467566", "#868a3c", "#96683a"], ears: "none", girth: 1.06, wide: 1.75, snout: -0.02, eyes: [0.066, 0.128, 0.035], bald: true, tail: [] },
  { name: "Badger", furs: ["#5b585a", "#4a433d", "#75716c", "#3d3d43"], ears: "round", ear: 0.034, girth: 1.14, snout: 0.055, limbs: 1.08, cheek: 0.05, tail: [[0, 0.51, -0.1, 0.034], [0, 0.48, -0.19, 0.03]], paint: (x, y, z, m) => ((m === "fur" || m === "pale") && y > 0.985 && z > -0.06 ? (Math.abs(x) > 0.026 && Math.abs(x) < 0.066 && y > 1.02 ? "ink" : "white") : m) },
  { name: "Raccoon", furs: ["#74706b", "#857663", "#57555b", "#988c7d"], ears: "point", ear: 0.085, snout: 0.04, cheek: 0.055, tail: [[0, 0.51, -0.1, 0.034], [0, 0.45, -0.2, 0.052], [0, 0.345, -0.285, 0.062], [0, 0.24, -0.35, 0.05], [0, 0.18, -0.39, 0.02]], paint: (x, y, z, m) => (z < -0.13 && y < 0.95 ? (Math.sin((y + z) * 62) > 0.1 ? "ink" : m) : (m === "fur" || m === "pale") && y > 1.035 && y < 1.088 && z > 0.02 && Math.abs(x) > 0.022 ? "ink" : (m === "fur" && y > 1.088 && y < 1.108 && z > 0.03) ? "white" : m) },
];
const BONES = [["hips", "hips", "spine"], ["belly", "spine", "chest"], ["chest", "chest", "neck"], ["head", "head", "crown"], ["tail", "tail", "tailTip"], ["brush", "tailMid", "tailEnd"]];
for (const s of ["L", "R"]) BONES.push(["arm" + s, "shoulder" + s, "elbow" + s], ["fore" + s, "elbow" + s, "wrist" + s], ["hand" + s, "wrist" + s, "paw" + s], ["thigh" + s, "hip" + s, "knee" + s], ["shin" + s, "knee" + s, "ankle" + s], ["foot" + s, "ankle" + s, "toe" + s], ["ear" + s, "earA" + s, "earB" + s], ["tip" + s, "earB" + s, "earC" + s]);
const INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const FORE = REST.elbowL.distanceTo(REST.wristL), ARM = REST.shoulderL.distanceTo(REST.elbowL),
  THIGH = REST.hipL.distanceTo(REST.kneeL), SHIN = REST.kneeL.distanceTo(REST.ankleL);

// ---- Volumes: [bone, a, b, radius a, radius b, blend, material], or [bone, distance, blend, material]
const block = (x, y, z, hx, hy, hz, round, yaw = 0) => { const s = Math.sin(yaw), c = Math.cos(yaw); return (a, b, q) => { const u = a - x, w = q - z, px = Math.abs(u * c - w * s) - hx + round, py = Math.abs(b - y) - hy + round, pz = Math.abs(u * s + w * c) - hz + round; return Math.hypot(Math.max(px, 0), Math.max(py, 0), Math.max(pz, 0)) + Math.min(Math.max(px, py, pz), 0) - round; }; };
// A band of cloth round the body, wider or narrower at its foot
const hoop = (y0, y1, r0, r1, deep = 0.92, z0 = 0, round = 0.006) => (x, y, z) => { const t = clamp((y - y0) / (y1 - y0), 0, 1), h = Math.hypot(x, (z - z0) / deep) - mix(r0, r1, t) + round, v = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + round; return (Math.hypot(Math.max(h, 0), Math.max(v, 0)) + Math.min(Math.max(h, v), 0) - round) * 0.9; };
function volumes(sp) {
  const g = sp.girth || 1, wide = sp.wide || 1, sn = sp.snout ?? 0, l = sp.limbs || 1, t = sp.thin || 1, up = Math.max(0, sn);
  const r = REST, along = (a, b, k) => a.clone().lerp(b, k), v = [
    ["hips", V(0, 0.49, -0.012), V(0, 0.6, 0), 0.09 * g, 0.076 * g, 0.05, "pants"],
    ["belly", V(0, 0.62, 0.004), V(0, 0.76, 0.006), 0.08 * g * g, 0.096 * g, 0.05, "vest"],
    ["chest", V(0.04, 0.815, 0), V(-0.04, 0.815, 0), 0.088 * g, 0.088 * g, 0.05, "vest"],
    ["hips", hoop(0.415, 0.6, 0.128 * g, 0.096 * g, 0.95), 0.012, "vest"],
    ["chest", V(0, 0.875, 0), V(0, 0.93, 0.002), 0.07 * Math.sqrt(g), 0.058, 0.014, "scarf"],
    ["hips", hoop(0.578, 0.632, 0.104 * g, 0.101 * g), 0.006, "sash"],
    ["hips", hoop(0.594, 0.614, 0.11 * g, 0.109 * g, 0.92, 0, 0.004), 0.003, "belt"],
    ["hips", block(0.0, 0.604, 0.1 * g, 0.02, 0.016, 0.008, 0.004), 0.003, "brass"],
    ["hips", V(0.045, 0.59, 0.095 * g), V(0.06, 0.49, 0.118 * g), 0.013, 0.02, 0.006, "sash"],
    ["head", V(0, 1.035, 0), V(0, 1.075, -0.012), 0.096, 0.09, 0.035, "fur"],
    ["head", V(0.03 * wide, 1.005, 0.055), V(-0.03 * wide, 1.005, 0.055), 0.05 * t, 0.05 * t, 0.04, "pale"],
    ["head", V(0, 1.022, 0.075), V(0, 1.006 - up * 0.1, 0.118 + sn), 0.042 * t, 0.024 - up * 0.12, 0.04, "pale"],
    ["head", V(0.005, 1.015 - up * 0.1, 0.139 + sn), V(-0.005, 1.015 - up * 0.1, 0.139 + sn), sp.bald ? 0.001 : 0.0125, sp.bald ? 0.001 : 0.0125, 0.006, "nose"],
  ];
  for (const k of [1, -1]) {
    // Belt bags with a flap and a stud
    v.push(["hips", block(0.094 * g * k, 0.54, -0.055 * g, 0.036, 0.038, 0.022, 0.012, 0.7 * k), 0.004, "bag"], ["hips", block(0.098 * g * k, 0.561, -0.062 * g, 0.039, 0.022, 0.024, 0.01, 0.7 * k), 0.003, "belt"]);
    if (sp.cheek) v.push(["head", V(0.05 * k, 1.03, 0.012), V((0.06 + sp.cheek * 0.55) * k, 0.992 - sp.cheek * 0.25, -0.012), 0.052, 0.022, 0.035, "fur"]);
    if (sp.eyes) v.push(["head", V(sp.eyes[0] * k, 1.0 + sp.eyes[1] - 0.012, sp.eyes[2] - 0.022), V(sp.eyes[0] * k, 1.0 + sp.eyes[1] - 0.01, sp.eyes[2] - 0.02), 0.033, 0.033, 0.02, "fur"]);
  }
  for (let i = 0; i + 1 < sp.tail.length; i++) { const [a, b] = [sp.tail[i], sp.tail[i + 1]]; v.push([i ? "brush" : "tail", V(a[0], a[1], a[2]), V(b[0], b[1], b[2]), a[3], b[3], 0.02, sp.tailTone || (sp.name === "Rabbit" ? "pale" : "fur")]); }
  for (const s of ["L", "R"]) {
    const k = s === "L" ? 1 : -1, base = r["earA" + s], el = r["elbow" + s], wr = r["wrist" + s], paw = r["paw" + s], out = paw.clone().sub(wr).normalize(), hand = sp.bald ? "pale" : "glove", an = r["ankle" + s], kn = r["knee" + s], toe = r["toe" + s];
    v.push(
      ["arm" + s, r["shoulder" + s], el, 0.05 * l, 0.042 * l, 0.04, "shirt"],
      ["fore" + s, el, along(el, wr, 0.42), 0.042 * l, 0.043 * l, 0.02, "shirt"],
      ["fore" + s, along(el, wr, 0.4), along(el, wr, 0.5), 0.041 * l, 0.041 * l, 0.004, "belt"],
      ["fore" + s, along(el, wr, 0.45), wr, 0.037 * l, 0.03 * l, 0.004, "glove"],
      ["hand" + s, wr, paw, 0.028 * l, 0.03 * l, 0.012, hand],
      ["thigh" + s, r["hip" + s], kn, 0.072 * l, 0.054 * l, 0.03, "pants"],
      ["shin" + s, kn, along(kn, an, 0.25), 0.054 * l, 0.05 * l, 0.02, "pants"],
      ["shin" + s, along(kn, an, 0.2), an, 0.044 * l, 0.036 * l, 0.004, "wrap"],
      ["shin" + s, along(kn, an, 0.62), an, 0.043 * l, 0.041 * l, 0.004, "boot"],
      ["foot" + s, an, toe, 0.041 * l, 0.038 * (sp.bald ? 1.2 : l), 0.018, "boot"],
      ["foot" + s, V(an.x, 0.012, an.z - 0.012), V(toe.x, 0.01, toe.z + 0.008), 0.034, 0.036, 0.006, "sole"],
    );
    for (const [a, q, w] of [[-0.018, 0.028, 0.0125], [0, 0.034, 0.013], [0.018, 0.028, 0.0125]]) { const f = V(0, 0, a).add(paw).addScaledVector(out, 0.012); v.push(["hand" + s, f, f.clone().addScaledVector(out, q).add(V(-0.006 * k, 0, 0)), w * l, w * 0.85 * l, 0.006, hand]); }
    v.push(["hand" + s, V(-0.004 * k, 0.012, 0.02).add(wr), V(0.0, -0.022, 0.05).add(wr), 0.014 * l, 0.012 * l, 0.01, hand]);
    if (!sp.ears) v.push(["ear" + s, base, r["earB" + s], 0.027, 0.046, 0.022, "ear"], ["tip" + s, r["earB" + s], r["earC" + s], 0.046, 0.012, 0.02, "ear"]);
    else if (sp.ears === "point") v.push(["ear" + s, V(0.05 * k, 1.105, -0.014), V((0.066 + sp.ear * 0.2) * k, 1.115 + sp.ear * 0.85, -0.02), 0.046 + sp.ear * 0.13, 0.006, 0.018, "ear"]);
    else if (sp.ears === "round") v.push(["ear" + s, V((0.06 + sp.ear * 0.42) * k, 1.115 + sp.ear * 0.5, -0.014), V((0.062 + sp.ear * 0.5) * k, 1.12 + sp.ear * 0.55, -0.014), sp.ear * 0.92, sp.ear * 0.92, 0.014, "ear"]);
  }
  return v;
}
// Which painted surface each part wears, and how large one tile of it is
const WEAR = { vest: [SKIN.cloth, 0.3], shirt: [SKIN.cloth, 0.22], pants: [SKIN.cloth, 0.26], scarf: [SKIN.cloth, 0.2], sash: [SKIN.cloth, 0.2], wrap: [SKIN.cloth, 0.16], belt: [SKIN.sand, 0.12], bag: [SKIN.sand, 0.14], glove: [SKIN.sand, 0.13], boot: [SKIN.sand, 0.15], sole: [SKIN.sand, 0.1], brass: [SKIN.sand, 0.2], nose: [SKIN.sand, 0.05], bare: [SKIN.sand, 0.1] };
const FUZZY = new Set(["fur", "pale", "white", "ink", "dusk", "inner"]);

const skins = [];
function skin(kind) {
  if (skins[kind]) return skins[kind];
  const sp = SPECIES[kind], vols = volumes(sp).map((q, n) => {
    if (typeof q[1] === "function") return { n, i: INDEX[q[0]], f: q[1], k: q[2], mat: q[3], bone: q[0] };
    const [bone, a, b, ra, rb, k, mat] = q; return { n, bone, i: INDEX[bone], a, d: b.clone().sub(a), l2: b.distanceToSquared(a) || 1e-9, ra, rb, k, mat, flat: mat === "ear" ? 0.42 : 1 };
  });
  const dist = (v, x, y, z) => {
    if (v.f) return v.f(x, y, z);
    let px = x - v.a.x, py = y - v.a.y, pz = z - v.a.z;
    const t = clamp((px * v.d.x + py * v.d.y + pz * v.d.z) / v.l2, 0, 1);
    px -= v.d.x * t; py -= v.d.y * t; pz = (pz - v.d.z * t) / v.flat;
    return (Math.sqrt(px * px + py * py + pz * pz) - v.ra - (v.rb - v.ra) * t) * (v.flat < 1 ? 0.62 : 1);
  };
  const field = (x, y, z, list = vols) => {
    let d = 9;
    for (const v of list) {
      const e = dist(v, x, y, z), h = Math.max(0, v.k - Math.abs(d - e)) / v.k;
      d = Math.min(d, e) - h * h * v.k * 0.25;
    }
    return d;
  };
  // Surface nets over a fine grid, visited only where the surface can be
  const S = 0.0092, B = 6, X0 = -0.41, Y0 = -0.035, Z0 = -0.49, NX = 90, NY = sp.ears ? 150 : 174, NZ = 84, at = (i, j, k) => i + NX * (j + NY * k);
  const f = new Float32Array(NX * NY * NZ).fill(1), id = new Int32Array(NX * NY * NZ).fill(-1), pos = [], idx = [], half = (B * S) / 2, reach = half * 1.9;
  for (let k = 0; k < NZ; k += B) for (let j = 0; j < NY; j += B) for (let i = 0; i < NX; i += B) {
    const cx = X0 + i * S + half, cy = Y0 + j * S + half, cz = Z0 + k * S + half, near = vols.filter((v) => dist(v, cx, cy, cz) < reach + v.k + 0.02); if (!near.length) continue;
    for (let c = k; c < Math.min(NZ, k + B); c++) for (let b = j; b < Math.min(NY, j + B); b++) for (let a = i; a < Math.min(NX, i + B); a++) f[at(a, b, c)] = field(X0 + a * S, Y0 + b * S, Z0 + c * S, near);
  }
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const o = at(i, j, k), neg = f[o] < 0; if (neg === f[o + 1] < 0 && neg === f[o + NX] < 0 && neg === f[o + NX + 1] < 0 && neg === f[o + NX * NY] < 0 && neg === f[o + NX * NY + 1] < 0 && neg === f[o + NX * NY + NX] < 0 && neg === f[o + NX * NY + NX + 1] < 0) continue;
    let n = 0, x = 0, y = 0, z = 0;
    const edge = (a, b, c, d, e, g) => {
      const p = f[at(i + a, j + b, k + c)], q = f[at(i + d, j + e, k + g)];
      if (p < 0 === q < 0) return;
      const t = p / (p - q);
      n++; x += a + (d - a) * t; y += b + (e - b) * t; z += c + (g - c) * t;
    };
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) edge(0, u, v, 1, u, v), edge(u, 0, v, u, 1, v), edge(u, v, 0, u, v, 1);
    id[o] = pos.length / 3;
    pos.push(X0 + (i + x / n) * S, Y0 + (j + y / n) * S, Z0 + (k + z / n) * S);
  }
  for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const s = f[at(i, j, k)] < 0;
    const quad = (o, a, b, c, d) => {
      if (s === f[o] < 0) return;
      const q = (s ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).map((e) => id[e]); if (q.every((e) => e >= 0)) idx.push(...q);
    };
    quad(at(i + 1, j, k), at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    quad(at(i, j + 1, k), at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
    quad(at(i, j, k + 1), at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  const count = pos.length / 3, normal = [], si = [], sw = [], part = [], flow = [], flowN = [], comb = [], fuzz = [], bushy = Math.max(0, ...sp.tail.map((q) => q[3])) > 0.045, HEAD = V(0, -0.45, -0.9).normalize(), TAIL = V(0, -0.72, -0.7).normalize(), axes = {}, frameOf = (v) => (axes[v.bone] ||= (() => { const a = v.bone === "head" ? HEAD : v.bone === "tail" || v.bone === "brush" ? TAIL : v.d ? v.d.clone().normalize() : V(0, -1, 0), s = V().crossVectors(a, Math.abs(a.x) > 0.8 ? V(0, 1, 0) : V(1, 0, 0)).normalize(); return [s, a, V().crossVectors(s, a)]; })());
  for (let n = 0; n < count; n++) {
    let x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2]; const e = 0.004;
    const close = vols.filter((v) => dist(v, x, y, z) < 0.09), F = (a, b, c) => field(a, b, c, close), g = V(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)).normalize();
    normal.push(g.x, g.y, g.z);
    // Slide points near a seam onto it, so cuffs, hems and collars have clean edges
    let one = null, two = null; for (const v of close) { const d = dist(v, x, y, z); if (!one || d < one[0]) (two = one && one[1].mat !== v.mat ? one : two && two[1].mat !== v.mat ? two : null), (one = [d, v]); else if (v.mat !== one[1].mat && (!two || d < two[0])) two = [d, v]; }
    let own = one[1]; if (two && two[0] - one[0] < S * 0.75) {
      const D = (a, b, c) => dist(two[1], a, b, c) - dist(one[1], a, b, c), q = V(D(x + e, y, z) - D(x - e, y, z), D(x, y + e, z) - D(x, y - e, z), D(x, y, z + e) - D(x, y, z - e)).multiplyScalar(0.5 / e); q.addScaledVector(g, -q.dot(g)); const m = q.lengthSq(); if (m > 0.05) { q.multiplyScalar(clamp(-(two[0] - one[0]) / m, -S * 0.7, S * 0.7) ); if (q.length() < S * 0.7) (x += q.x), (y += q.y), (z += q.z), (pos[n * 3] = x), (pos[n * 3 + 1] = y), (pos[n * 3 + 2] = z); own = one[1].n < two[1].n ? one[1] : two[1]; }
    }
    const best = new Map(); for (const v of close) best.set(v.i, Math.min(best.get(v.i) ?? 9, dist(v, x, y, z)));
    let mat = own.mat; const face = mat === "pale";
    const top = [...best].sort((a, b) => a[1] - b[1]).slice(0, 4), w = top.map(([, d]) => Math.exp(-(d - top[0][1]) / 0.017)), sum = w.reduce((a, b) => a + b); while (top.length < 4) top.push([0, 0]), w.push(0);
    top.forEach(([i], q) => (si.push(i), sw.push(w[q] / sum)));
    if (mat === "ear") mat = g.z > 0.62 && y > (sp.ears ? 1.125 : 1.15) && y < 1.44 ? "inner" : "fur";
    if (face && own.bone === "head" && z > 0.145 + (sp.snout || 0) && y > 1.0 - Math.max(0, sp.snout || 0) * 0.05 && !sp.bald) mat = "nose";
    if (sp.paint && FUZZY.has(mat)) mat = sp.paint(x, y, z, mat); part.push(mat);
    // Hair: which way it lies, and how long
    const [a, b, c] = frameOf(own), p = V(x, y, z), lie = own.bone === "head" && z > 0.05 ? V(x * 6, -0.2, -1).normalize() : b; flow.push(p.dot(a), p.dot(b), p.dot(c)); flowN.push(g.dot(a), g.dot(b), g.dot(c)); const tan = lie.clone().addScaledVector(g, -lie.dot(g)); comb.push(tan.x, tan.y, tan.z);
    const tail = own.bone === "tail" || own.bone === "brush", ear = own.bone.startsWith("ear") || own.bone.startsWith("tip");
    fuzz.push(sp.bald || !FUZZY.has(mat) ? 0 : tail ? (bushy ? 0.05 : sp.name === "Rabbit" ? 0.024 : 0.011) : ear ? (mat === "inner" ? 0.02 : 0.01) : own.bone === "head" ? mix(0.034, 0.006, sat((z - 0.02) / 0.07)) * (sp.cheek ? 1 : 0.62) : 0.012);
  }
  const hair = []; for (let i = 0; i < idx.length; i += 3) if (fuzz[idx[i]] > 0 && fuzz[idx[i + 1]] > 0 && fuzz[idx[i + 2]] > 0) hair.push(idx[i], idx[i + 1], idx[i + 2]);
  return (skins[kind] = { pos, idx, normal, si, sw, part, flow, flowN, comb, fuzz, hair, coat: strands({ pos, normal, si, sw, comb, fuzz, hair, part }) });
}

// Single hairs over the undercoat: rooted by area, combed, gathered into locks. They come in
// no order, so drawing only the first few thins the coat evenly at a distance.
const HAIRS = 15000;
function strands({ pos, normal, si, sw, comb, fuzz, hair, part }) {
  if (!hair.length) return null;
  let a = 7; const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, sum = [], at = (l, i) => V(l[i * 3], l[i * 3 + 1], l[i * 3 + 2]); let total = 0;
  for (let i = 0; i < hair.length; i += 3) { const p = at(pos, hair[i]), l = fuzz[hair[i]]; total += at(pos, hair[i + 1]).sub(p).cross(at(pos, hair[i + 2]).sub(p)).length() * (0.35 + Math.min(1, l / 0.03)); sum.push(total); }
  const n = Math.round(Math.min(HAIRS, total * 90000)), P = [], N = [], SI = [], SW = [], who = [], C = [], idx = [], cell = 0.021;
  for (let q = 0; q < n; q++) {
    const want = rnd() * total; let lo = 0, hi = sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; sum[m] < want ? (lo = m + 1) : (hi = m); }
    let u = rnd(), v = rnd(); if (u + v > 1) (u = 1 - u), (v = 1 - v); const [i, j, k] = [hair[lo * 3], hair[lo * 3 + 1], hair[lo * 3 + 2]], w = 1 - u - v, blend = (l) => at(l, i).multiplyScalar(w).addScaledVector(at(l, j), u).addScaledVector(at(l, k), v);
    const root = blend(pos), up = blend(normal).normalize(), lie = blend(comb), side = V().crossVectors(up, lie).normalize(), long = (fuzz[i] * w + fuzz[j] * u + fuzz[k] * v) * (0.75 + 0.75 * rnd()), wild = rnd() < 0.06 ? 1.35 : 1;
    // The lock this hair belongs to
    const g = [root.x, root.y, root.z].map((c) => Math.floor(c / cell)), h = (t) => { const e = Math.sin(g[0] * 127.1 + g[1] * 311.7 + g[2] * 74.7 + t * 53.3) * 43758.5453; return e - Math.floor(e); }, lock = V((g[0] + 0.2 + 0.6 * h(1)) * cell, (g[1] + 0.2 + 0.6 * h(2)) * cell, (g[2] + 0.2 + 0.6 * h(3)) * cell).sub(root); lock.addScaledVector(up, -lock.dot(up));
    const flop = lie.clone().addScaledVector(side, (h(4) - 0.5) * 0.7 + (rnd() - 0.5) * 0.35), o = P.length / 3, W = 0.0013 + 0.0011 * rnd(), shade = (0.74 + 0.5 * rnd()) * (0.82 + 0.36 * h(5));
    for (const [t, wide] of [[0, 1], [0.5, 0.85], [1, 0]]) for (const e of wide ? [-1, 1] : [0]) {
      const x = root.clone().addScaledVector(up, long * wild * (0.95 * t - 0.42 * t * t) - 0.001).addScaledVector(flop, long * 1.25 * t * t).addScaledVector(lock, 0.62 * t * t).addScaledVector(side, e * W * wide); P.push(x.x, x.y, x.z);
      const f = up.clone().multiplyScalar(1).addScaledVector(side, e * 0.35).addScaledVector(lie, 0.25 * t).addScaledVector(lock, 10 * t).normalize(); N.push(f.x, f.y, f.z); for (let b = 0; b < 4; b++) SI.push(si[i * 4 + b]), SW.push(sw[i * 4 + b]); who.push(i); C.push(shade * [0.3, 0.86, 1.42][t * 2]);
    }
    idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  return { P, N, SI, SW, who, C, idx, n };
}

const COATS = [
  { scarf: "#7f352b", vest: "#3a4d5e" }, { scarf: "#b08232", vest: "#4a4262" }, { scarf: "#2f6c70", vest: "#74432f" }, { scarf: "#587a3f", vest: "#3d4248" },
  { scarf: "#6f4f8c", vest: "#3c5a44" }, { scarf: "#b0642c", vest: "#5f5140" }, { scarf: "#a35470", vest: "#2f4560" }, { scarf: "#447a99", vest: "#65353d" },
];
export const coat = (i) => COATS[i % COATS.length];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _x = V(), _z = V();
function frame(dir, pole, out) {
  _x.crossVectors(dir, pole);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _z.crossVectors(_x, dir);
  return out.setFromRotationMatrix(_m.makeBasis(_x, dir, _z));
}
const FWD = V(0, 0, 1);

function solve(a, target, l1, l2, pole, end) {
  const d = V().subVectors(target, a), len = clamp(d.length(), 0.03, (l1 + l2) * 0.998);
  d.normalize();
  end.copy(a).addScaledVector(d, len);
  const c = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return a.clone().addScaledVector(d, c * l1).addScaledVector(p, Math.sqrt(1 - c * c) * l1);
}

// A soft rim of light keeps you readable in deep shade.
const RIM = "totalEmissiveRadiance += diffuseColor.rgb * (.02 + .3 * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.));";
const softly = (m) => { m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", RIM)); return m; };
const uniforms = { skinA: paints.A, skinB: paints.B }, DOWN = "varying mat3 toView; varying vec3 rest, restN, vFlow, vFlowN; attribute vec3 flow, flowN;\n", BEND = "#include <defaultnormal_vertex>\n toView = normalMatrix * mat3(skinMatrix); rest = position; restN = normal; vFlow = flow; vFlowN = flowN;";
// Weave, hide and hair, sewn details drawn at full sharpness from the resting pose
function worn(bald) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = DOWN + "attribute vec4 cut; flat varying vec4 vFlat; varying vec4 vCut;\n" + s.vertexShader.replace("#include <defaultnormal_vertex>", BEND + " vCut = cut; vFlat = cut;");
    s.fragmentShader = `varying mat3 toView; varying vec3 rest, restN, vFlow, vFlowN; varying vec4 vCut; flat varying vec4 vFlat; float rough = .9, shade = 1.; vec3 bump;${LAY}\n` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        int k = int(vFlat.x + .5); vec3 rn = normalize(restN); bool hairy = k == ${SKIN.fur}; Skin q = lay(k, hairy ? vFlow : rest, hairy ? normalize(vFlowN) : rn, hairy ? .15 : max(vFlat.y, .05), 1);
        float torso = vCut.z, wrap = vCut.w; diffuseColor.rgb *= mix(vec3(1.), q.c, k == ${SKIN.cloth} ? 1. : .85); bump = hairy ? vec3(0.) : q.n * (k == ${SKIN.cloth} ? 1.5 : 1.); rough = k == ${SKIN.sand} || k == ${SKIN.plaster} ? .58 : .93; shade = mix(.55, 1., q.ao); if (hairy) diffuseColor.rgb *= ${bald ? "vec3(1.1)" : ".62"};
        // Straps crossed over the chest and back, a laced front, quilted seams
        if (torso > .5) {
          float a = abs(rest.x * .86 - (rest.y - .745) * .6), b = abs(rest.x * .86 + (rest.y - .745) * .6), d = min(a, b), on = smoothstep(.0145, .0135, d) * step(.625, rest.y), stitch = smoothstep(.0015, .0006, abs(d - .0105)) * step(.45, fract(rest.y * 95.));
          float hem = min(abs(rest.y - .428), 1.), seam = min(abs(abs(rest.x) - .068), hem); diffuseColor.rgb *= 1. - .35 * smoothstep(.0025, .0008, seam) * (1. - on); if (rest.z > 0. && rest.y > .63) { float lace = abs(rest.x); diffuseColor.rgb *= 1. - .55 * smoothstep(.0035, .002, lace) * (1. - on); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.38, .27, .12), smoothstep(.0085, .007, length(vec2(lace - .012, fract(rest.y * 22.) / 22. - .022))) * (1. - on)); }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .052, .026) * (.75 + .5 * q.c.r), on); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .27, .16), on * stitch); diffuseColor.rgb *= 1. - .5 * smoothstep(.02, .0145, d) * (1. - on) * step(.62, rest.y); rough = mix(rough, .55, on); bump *= 1. - on;
        }
        if (wrap > .5) { float turn = rest.y * 46. + atan(rest.z, abs(rest.x) - .083) * .55, e = fract(turn); diffuseColor.rgb *= .62 + .5 * smoothstep(0., .25, e) * (1. - .5 * smoothstep(.8, 1., e)); bump += vec3(0., (e - .5) * .9, 0.); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <normal_fragment_maps>", "normal = normalize(toView * (normalize(restN) + bump));")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= shade;")
      .replace("#include <emissivemap_fragment>", RIM);
  };
  m.customProgramCacheKey = () => "worn" + bald; return m;
}
const COATED = 7;
let pelt = null;
const hairy = () => {
  if (pelt) return pelt; pelt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  pelt.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = DOWN + "attribute vec3 comb; attribute float fuzz, layer; varying float vLayer;\n" + s.vertexShader.replace("#include <defaultnormal_vertex>", BEND + " vLayer = layer;").replace("#include <begin_vertex>", "vec3 transformed = position + (normal * layer * (1. - .35 * layer) + comb * layer * layer * .85) * fuzz * .72;");
    s.fragmentShader = `varying mat3 toView; varying vec3 rest, restN, vFlow, vFlowN; varying float vLayer; float tip = 0.;${LAY}\n` + s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        vec3 fn = normalize(vFlowN), at = vFlow; Skin a = lay(${SKIN.fur}, at, fn, .15, 1), b = lay(${SKIN.fur}, at * 1.7 + .3, fn, .3, 1); float h = a.h * .72 + b.h * .38; if (h < mix(.22, .86, vLayer)) discard;
        tip = vLayer; diffuseColor.rgb *= mix(.3, .95, vLayer) * (.55 + .5 * a.c.r) * (.7 + .4 * b.c.r);`)
      .replace("#include <normal_fragment_maps>", `normal = normalize(toView * (normalize(restN)));`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= .5 + .5 * tip;")
      .replace("#include <emissivemap_fragment>", RIM);
  };
  return pelt;
};
// Hair shines along its length and glows a little when the light is behind it
let strand = null;
const strandy = () => (strand ||= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide }), { onBeforeCompile: (s) => (s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;").replace("#include <emissivemap_fragment>", RIM)) }));
// The glider: one great leaf, ribbed and curling, held by its split stalk
function greatLeaf() {
  const U = 18, L = 30, pos = [], uv = [], idx = [], g = new THREE.BufferGeometry(), half = (v) => 0.6 * Math.sin(Math.PI * Math.min(1, v * 0.97 + 0.015) ** 0.72) ** 0.8 * (1 - 0.16 * v);
  for (let j = 0; j <= L; j++) for (let i = 0; i <= U; i++) { const v = j / L, u = (i / U) * 2 - 1, notch = 1 + 0.05 * Math.sin(v * 62) * Math.abs(u) ** 6, w = half(v) * notch, rib = Math.abs((v * 9 - Math.abs(u) * 1.5 + 9) % 1 - 0.5) * 2; pos.push(u * w, 0.17 * (1 - u * u * 1.35) - 0.42 * (v - 0.42) ** 2 - 0.02 * rib * (1 - u * u) + 0.05 * Math.sin(v * 17 + u * 2) * u * u, (v - 0.45) * -1.75); uv.push(u, v); }
  for (let j = 0; j < L; j++) for (let i = 0; i < U; i++) { const o = j * (U + 1) + i; idx.push(o, o + U + 1, o + 1, o + 1, o + U + 1, o + U + 2); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, color: "#5d7534" });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = "varying vec2 q; varying vec3 lp;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n q = uv; lp = position;");
    s.fragmentShader = `varying vec2 q; varying vec3 lp;${LAY}\n` + s.fragmentShader.replace("#include <color_fragment>", `
        float side = abs(q.x), main1 = smoothstep(.05, .015, side), f = fract(q.y * 9. - side * 1.5 + 9.), v1 = smoothstep(.09, .02, min(f, 1. - f)) * (1. - side * .5), f2 = fract(side * 13. + q.y * 7.), v2 = smoothstep(.1, .03, min(f2, 1. - f2)) * .35; Skin sk = flatly(${SKIN.moss}, lp.xz, .5); float rib = max(main1, max(v1 * .8, v2));
        diffuseColor.rgb *= (.55 + .5 * sk.c) * (1. - .22 * smoothstep(.1, .5, min(f, 1. - f))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .45, .19), rib * .6); float dry = smoothstep(.8, 1.02, side + .22 * sk.h) ; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .15, .05), dry * .8);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vec3(.55, .62, .2) * (gl_FrontFacing ? .12 : .75);");
  };
  const o = new THREE.Group(), blade = new THREE.Mesh(g, mat), wood = new THREE.MeshStandardMaterial({ color: "#6b6a35", roughness: 0.7 }), stalk = (p, r) => o.add(Object.assign(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 16, r, 7), wood), { castShadow: true }));
  blade.castShadow = true; o.add(blade); stalk([V(0, 0.15, 0.62), V(0, 0.16, 0.1), V(0, 0.09, -0.5)], 0.013);
  for (const k of [1, -1]) stalk([V(0, 0.14, 0.3), V(0.06 * k, 0.04, 0.14), V(0.15 * k, -0.17, 0.02), V(0.175 * k, -0.27, -0.02), V(0.16 * k, -0.31, -0.06)], 0.012);
  return o;
}
const KEYS = ["hx", "hy", "hz", "pitch", "bend", "roll", "twist", "nod", "look", "flx", "fly", "flz", "frx", "fry", "frz", "hlx", "hly", "hlz", "hrx", "hry", "hrz", "fpl", "fpr", "ear"];

export class Rabbit {
  constructor(color = 0, kind = 0) {
    kind = SPECIES[kind] ? kind : 0;
    const sp = SPECIES[kind], s = skin(kind), c = { ...coat(color), fur: sp.furs[color % sp.furs.length] }, g = new THREE.BufferGeometry(), col = [];
    this.kind = kind; this.color = color;
    const tone = { fur: c.fur, ink: "#1d1a1b", white: "#d8d0c2", dusk: new THREE.Color(c.fur).multiplyScalar(0.5), pale: new THREE.Color(c.fur).lerp(new THREE.Color(sp.bald ? "#c9cb8e" : "#e0d5c0"), 0.6), scarf: c.scarf, sash: c.scarf, vest: c.vest, shirt: "#bdb096", pants: new THREE.Color("#4a3428").lerp(new THREE.Color(c.vest), 0.25), inner: "#b08a7a", nose: "#2a1d1c", bare: "#a5837a", belt: "#4a2f1f", bag: "#6b452a", glove: "#54361f", boot: "#59402b", sole: "#2c211a", brass: "#a5803f", wrap: "#94836a" };
    const cache = Object.fromEntries(Object.entries(tone).map(([k, v]) => [k, new THREE.Color(v)])), cut = [];
    s.part.forEach((p, i) => {
      const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2], k = 0.94 + 0.09 * Math.sin(x * 31 + y * 23) * Math.sin(y * 27 + z * 29) + 0.08 * s.normal[i * 3 + 1], w = WEAR[p] || [sp.bald ? SKIN.plaster : SKIN.fur, sp.bald ? 0.3 : 0.12];
      col.push(cache[p].r * k, cache[p].g * k, cache[p].b * k); cut.push(w[0], w[1], p === "vest" ? 1 : 0, p === "wrap" ? 1 : 0);
    });
    g.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(s.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(s.si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(s.sw, 4));
    g.setAttribute("cut", new THREE.Float32BufferAttribute(cut, 4)); g.setAttribute("flow", new THREE.Float32BufferAttribute(s.flow, 3)); g.setAttribute("flowN", new THREE.Float32BufferAttribute(s.flowN, 3));
    g.setIndex(s.idx);
    this.root = new THREE.Group();
    this.bones = BONES.map(([n]) => Object.assign(new THREE.Bone(), { name: n }));
    this.mesh = new THREE.SkinnedMesh(g, worn(!!sp.bald));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh, ...this.bones);
    this.mesh.bind(new THREE.Skeleton(this.bones, BONES.map(([, a]) => new THREE.Matrix4().makeTranslation(-REST[a].x, -REST[a].y, -REST[a].z))), new THREE.Matrix4());
    // Fur stands off the skin in layers, fewer of them further away
    if (s.hair.length) {
      const h = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) if (k !== "cut") h.setAttribute(k, g.attributes[k]); h.setIndex(s.hair); h.setAttribute("comb", new THREE.Float32BufferAttribute(s.comb, 3)); h.setAttribute("fuzz", new THREE.Float32BufferAttribute(s.fuzz, 1));
      const layers = new THREE.InstancedBufferAttribute(new Float32Array(COATED), 1); h.setAttribute("layer", layers); h.instanceCount = COATED;
      this.fur = new THREE.SkinnedMesh(h, hairy()); this.fur.receiveShadow = true; this.fur.frustumCulled = false; this.fur.bind(this.mesh.skeleton, new THREE.Matrix4()); this.root.add(this.fur);
      const q = s.coat, k = new THREE.BufferGeometry(), dye = new Float32Array(q.who.length * 3); q.who.forEach((i, n) => { const v = q.C[n], tip = Math.max(0, v - 0.9) * 0.35; for (let b = 0; b < 3; b++) dye[n * 3 + b] = col[i * 3 + b] * v + tip * [0.2, 0.13, 0.05][b]; });
      k.setAttribute("position", new THREE.Float32BufferAttribute(q.P, 3)); k.setAttribute("normal", new THREE.Float32BufferAttribute(q.N, 3)); k.setAttribute("color", new THREE.BufferAttribute(dye, 3)); k.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(q.SI, 4)); k.setAttribute("skinWeight", new THREE.Float32BufferAttribute(q.SW, 4)); k.setIndex(q.idx);
      this.hairs = new THREE.SkinnedMesh(k, strandy()); this.hairs.receiveShadow = true; this.hairs.frustumCulled = false; this.hairs.bind(this.mesh.skeleton, new THREE.Matrix4()); this.root.add(this.hairs);
      this.fur.onBeforeRender = (gl, scene, cam) => { const d = cam.position.distanceTo(this.root.position), n = d < 11 ? COATED : d < 26 ? 5 : 2; if (this.hairs) this.hairs.geometry.setDrawRange(0, 9 * Math.round(s.coat.n * (d < 6 ? 1 : d < 11 ? 0.6 : d < 24 ? 0.22 : 0))); if (h.instanceCount !== n || !layers.set1) { layers.set1 = true; h.instanceCount = n; for (let i = 0; i < n; i++) layers.array[i] = (i + 1) / n; layers.needsUpdate = true; } };
    }
    const head = this.bones[INDEX.head], dark = new THREE.MeshStandardMaterial({ color: "#1c1512", roughness: 0.15 }), white = new THREE.MeshBasicMaterial({ color: "#fff" }), lid = new THREE.MeshStandardMaterial({ color: new THREE.Color(c.fur).multiplyScalar(0.4), roughness: 1 });
    this.eyes = [];
    // The head bone's rest frame is not the world frame, so parts hang from a corrected holder.
    this.face = new THREE.Group();
    head.add(this.face);
    for (const k of [1, -1]) {
      const eye = new THREE.Group();
      eye.position.set(...(sp.eyes ? [sp.eyes[0] * k * 1.12, sp.eyes[1], sp.eyes[2] + 0.004] : [0.062 * k, 0.062, 0.057]));
      if (sp.eyes) eye.scale.multiplyScalar(1.12);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 10), dark), glint = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 5), white), brow = new THREE.Mesh(new THREE.SphereGeometry(0.0265, 12, 6, 0, 7, 0, 1.15), lid);
      ball.scale.set(0.75, 1.15, 0.75);
      glint.position.set(0.006 * k + 0.003, 0.01, 0.013);
      brow.rotation.x = -0.35;
      eye.add(ball, glint, brow);
      this.face.add(eye);
      this.eyes.push(eye);
    }
    // Leaf held overhead while gliding.
    this.leaf = greatLeaf();
    this.leaf.visible = false;
    this.root.add(this.leaf);
    this.phase = 0; this.t = Math.random() * 20; this.pose = null; this.off = null; this.mode = ""; this.fade = 0;
    this.last = null; this.vel = V(); this.acc = V(); this.squash = 0; this.squashV = 0; this.lag = [0, 0, 0, 0]; this.yawRate = 0; this.y = null; this.stepSide = 0;
    this.look = 0; this.steps = 0;
    this.feet = [{ on: false, x: 0, z: 0, ox: 0, oz: 0 }, { on: false, x: 0, z: 0, ox: 0, oz: 0 }];
    this.palms = [{ w: 0, x: 0, y: 0, z: 0 }, { w: 0, x: 0, y: 0, z: 0 }];
    // Scarf tails: two short chains that trail, swing and settle.
    this.tails = [0, 1].map((k) => {
      const N = 6, geo = new THREE.BufferGeometry(), idx = [];
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, softly(new THREE.MeshStandardMaterial({ color: new THREE.Color(c.scarf).multiplyScalar(0.62), side: THREE.DoubleSide, roughness: 0.95 })));
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.root.add(mesh);
      return { mesh, k, L: k ? 0.026 : 0.034, p: Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 })) };
    });
  }
  // s: the body or a network copy of it. col: world collider. watch: yaw the head should favour.
  update(s, dt, col, watch = null) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    // Skimming over an edge is not a fall: keep running until the feet have really left.
    this.aloft = s.mode === "air" ? (this.aloft || 0) + dt : 0;
    if (s.mode === "air" && this.aloft < 0.11 && (s.vy || 0) < 2 && (this.mode === "ground" || this.mode === "slide")) s = { ...s, mode: this.mode };
    if (!this.last || Math.hypot(this.last.x - s.x, this.last.y - s.y, this.last.z - s.z) > 4) (this.last = { x: s.x, y: s.y, z: s.z, yaw: s.yaw }), (this.y = s.y), (this.pose = null);
    const inv = dt > 0 ? 1 / dt : 0, k = 1 - Math.exp(-14 * dt), v = V((s.x - this.last.x) * inv, (s.y - this.last.y) * inv, (s.z - this.last.z) * inv), before = this.vel.clone();
    this.vel.lerp(v, k);
    this.acc.lerp(this.vel.clone().sub(before).multiplyScalar(inv), 1 - Math.exp(-8 * dt));
    const turn = Math.atan2(Math.sin(s.yaw - this.last.yaw), Math.cos(s.yaw - this.last.yaw)) * inv;
    this.yawRate += (turn - this.yawRate) * (1 - Math.exp(-9 * dt));
    this.last = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
    const grounded = s.mode === "ground" || s.mode === "slide";
    // Glide over stair treads instead of popping up them.
    this.y = grounded ? clamp(mix(this.y, s.y, 1 - Math.exp(-20 * dt)), s.y - 0.3, s.y + 0.3) : s.y;
    this.root.position.set(s.x, this.y, s.z);
    const roof = s.mode === "climb" ? null : col?.ray(s.x, this.y + 0.6, s.z, 0, 1, 0, 1.1);
    this.duck = roof ? clamp((1.1 - roof.d) / 0.15, 0, 1) : 0;
    this.root.rotation.y = s.yaw;
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), fwd = this.vel.x * sin + this.vel.z * cos, side = this.vel.x * cos - this.vel.z * sin, speed = Math.hypot(this.vel.x, this.vel.z);
    const ax = this.acc.x * sin + this.acc.z * cos;
    const local = (x, y, z) => V((x - s.x) * cos - (z - s.z) * sin, y - this.y, (x - s.x) * sin + (z - s.z) * cos);
    const world = (x, z) => [s.x + x * cos + z * sin, s.z - x * sin + z * cos];

    if (s.mode !== this.mode) {
      const wasAir = ["air", "glide"].includes(this.mode);
      if (wasAir && grounded) this.squashV -= clamp(-before.y * 0.22, 0.6, 3.2);
      if (s.mode === "air" && this.vel.y > 2) this.squashV += 1.4;
    }
    this.squashV += (-this.squash * 210 - this.squashV * 21) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.2, 0.08);

    const low = s.h < 1 ? 1 : 0, breath = Math.sin(this.t * 2.1), p = {};
    Object.assign(p, { hx: 0, hy: 0.47 + breath * 0.003, hz: 0, pitch: 0.03, bend: 0.03, roll: 0, twist: 0, nod: 0, look: 0, flx: 0.085, fly: 0.075, flz: -0.03, frx: -0.085, fry: 0.075, frz: 0.02, hlx: 0.17, hly: 0.57, hlz: 0.05, hrx: -0.17, hry: 0.57, hrz: 0.05, fpl: 0, fpr: 0, ear: 0.05 });
    const legs = (i) => (i ? ["frx", "fry", "frz", "fpr"] : ["flx", "fly", "flz", "fpl"]), arms = (i) => (i ? ["hrx", "hry", "hrz"] : ["hlx", "hly", "hlz"]);
    let elbowPole = [V(0.5, -0.5, -0.8), V(-0.5, -0.5, -0.8)], kneePole = [V(0.12, 0.1, 1), V(-0.12, 0.1, 1)];

    if (s.mode === "ground") {
      const run = sat((speed - 1.5) / 4), fast = sat((speed - 5.6) / 2.6), move = sat(speed / 0.8);
      const stride = low ? 0.75 : mix(0.85, mix(1.95, 2.85, fast), run), contact = Math.min(0.62, (low ? 0.3 : mix(0.36, 0.52, run)) / stride);
      const old = this.phase;
      this.phase = (this.phase + (speed * dt) / stride) % 1;
      for (const e of [0.02, 0.52]) if (speed > 0.8 && (old < e) !== (this.phase < e) && this.phase - old > -0.5 && old < e) this.steps++;
      const dx = speed > 0.05 ? side / speed : 0, dz = speed > 0.05 ? fwd / speed : 1;
      const L = contact * stride;
      for (const i of [0, 1]) {
        const u = (this.phase + i * 0.5) % 1, [x, y, z, r] = legs(i), sg = i ? -1 : 1;
        let along, lift = 0, tilt = 0;
        if (u < contact) (along = L * (0.5 - u / contact)), (tilt = u / contact > 0.6 ? ((u / contact - 0.6) / 0.4) * 0.7 * run : -0.12 * run);
        else {
          const w = (u - contact) / (1 - contact);
          along = mix(-L / 2, L / 2, ease(w)) - Math.sin(w * Math.PI) * 0.04;
          lift = Math.sin(Math.pow(w, 0.8) * Math.PI) * (low ? 0.06 : mix(0.09, mix(0.2, 0.25, fast), run));
          tilt = mix(0.7 * run, -0.25 * run, w);
        }
        p[x] = mix(p[x], sg * mix(0.075, 0.05, run) + dx * along, move);
        p[z] = mix(p[z], -0.02 + dz * along, move);
        p[y] = 0.075 + lift * move + Math.max(0, tilt) * 0.055 * move;
        p[r] = tilt * move;
        // Opposite arm swings with the leg.
        const a = Math.sin((this.phase + i * 0.5 + 0.5 - contact / 2 + 0.25) * Math.PI * 2), [ax2, ay2, az2] = arms(i);
        p[ax2] = mix(p[ax2], sg * mix(0.17, 0.14, run), move);
        p[ay2] = mix(p[ay2], mix(0.58, 0.68 + a * 0.1, run), move);
        p[az2] = mix(p[az2], 0.04 + a * mix(0.1, 0.23, run), move);
      }
      const beat = Math.cos((this.phase - contact / 2) * Math.PI * 4), sway = Math.cos((this.phase - contact / 2) * Math.PI * 2);
      p.hy += (-0.012 - beat * mix(0.012, mix(0.03, 0.045, fast), run)) * move - 0.02 * run;
      p.hx = sway * 0.016 * (1 - run * 0.4) * move;
      p.twist = Math.sin((this.phase - contact / 2) * Math.PI * 2) * mix(0.1, 0.2, run) * move;
      p.pitch += clamp(speed * 0.022 + ax * 0.011, -0.32, 0.42);
      p.bend += run * 0.08;
      p.nod = -p.pitch * 0.75;
      p.roll = clamp(-this.yawRate * speed * 0.011, -0.3, 0.3);
      p.ear = 0.05 + run * 0.35 + fast * 0.35;
      if (move < 1) {
        // Weight shifts and small glances so standing still is not frozen.
        const q = 1 - move;
        p.hx += Math.sin(this.t * 0.6) * 0.014 * q;
        p.look += Math.sin(this.t * 0.37) * Math.max(0, Math.sin(this.t * 0.23)) * 0.7 * q;
      }
      // Lean into a wall with both hands, or trail a palm along one beside you.
      if (col && !low) this.feel(s, p, dt, col, local, sin, cos, arms, elbowPole);
      if (low) {
        p.hy = 0.23 + (p.hy - 0.47); p.hz = -0.1; p.pitch = 0.98 + (s.locked ? 0.1 : 0); p.bend = 0.12; p.nod = -0.85; p.ear = 1.35;
        for (const i of [0, 1]) {
          const [x, y, z] = arms(i), a = (this.phase + (i ? 0 : 0.5)) % 1;
          p[x] = (i ? -1 : 1) * 0.12; p[z] = 0.22 + (a < 0.6 ? 0.12 - a * 0.4 : -0.12 + (a - 0.6) * 0.6) * move; p[y] = 0.045 + (a > 0.6 ? Math.sin(((a - 0.6) / 0.4) * Math.PI) * 0.07 : 0) * move;
          p[legs(i)[0]] *= 1.35;
        }
      }
      // By the fire, or saying hello
      this.fun = mix(this.fun || 0, s.e && !low && speed < 0.6 ? 1 : 0, 1 - Math.exp(-9 * dt)); if (s.e) this.way = s.e;
      if (this.fun > 0.01) {
        const q = this.fun, t = this.t, to = (k, v) => (p[k] = mix(p[k], v, q));
        if (this.way === 1) { to("hy", 0.17 + breath * 0.004); to("hz", -0.1); to("pitch", -0.06); to("bend", 0.2); to("flx", 0.12); to("frx", -0.12); to("flz", 0.3); to("frz", 0.26); to("hlx", 0.13); to("hrx", -0.13); to("hly", 0.3); to("hry", 0.3); to("hlz", 0.2); to("hrz", 0.2); }
        else if (this.way === 2) { to("hrx", -0.3 + Math.sin(t * 9) * 0.1); to("hry", 1.12); to("hrz", 0.1); to("roll", 0.06); to("ear", -0.1); }
        else { const b = Math.sin(t * 7.5), c = Math.abs(Math.cos(t * 7.5)); to("hy", 0.43 + c * 0.045); to("hx", b * 0.06); to("twist", b * 0.35); to("roll", b * 0.1); to("hlx", 0.24); to("hrx", -0.24); to("hly", 0.86 + b * 0.2); to("hry", 0.86 - b * 0.2); to("hlz", 0.14); to("hrz", 0.14); to("fly", 0.075 + Math.max(0, b) * 0.09); to("fry", 0.075 + Math.max(0, -b) * 0.09); }
      }
      // Plant each foot on the real surface under it.
      if (col) {
        let drop = 0;
        for (const i of [0, 1]) {
          const [x, y, z, r] = legs(i), u = (this.phase + i * 0.5) % 1, f = this.feet[i], still = speed < 0.35, stance = still ? Math.hypot(f.ox, f.oz) < 0.13 : u < contact;
          let [wx, wz] = world(p[x], p[z]);
          // A planted foot stays where it landed; a lifted one swings on from there.
          if (stance) {
            if (!f.on) (f.on = true), (f.x = wx), (f.z = wz);
            f.ox = f.x - wx; f.oz = f.z - wz;
            const e = Math.hypot(f.ox, f.oz), m = still ? 0.12 : 0.17;
            if (e > m) (f.ox *= m / e), (f.oz *= m / e), (f.x = wx + f.ox), (f.z = wz + f.oz);
          } else {
            f.on = false;
            const k = Math.exp(-(still ? 11 : 9 + speed * 2) * dt);
            f.ox *= k; f.oz *= k;
            if (still && Math.hypot(f.ox, f.oz) < 0.02) f.ox = f.oz = 0;
          }
          p[x] += f.ox * cos - f.oz * sin; p[z] += f.ox * sin + f.oz * cos;
          (wx += f.ox), (wz += f.oz);
          const hit = col.ray(wx, this.y + 0.42, wz, 0, -1, 0, 0.8);
          const d = hit && hit.ny > 0.5 ? clamp(hit.y - this.y, -0.28, 0.3) : 0;
          p[y] += d;
          // Soles lie along the slope they stand on.
          if (hit && hit.ny > 0.5) p[r] += Math.atan2(hit.nx * sin + hit.nz * cos, hit.ny) * (stance ? 1 : 0.4);
          drop = Math.min(drop, d);
        }
        p.hy += drop * 0.75;
      }
    } else if (s.mode === "air") {
      const up = sat(this.vel.y / 7), down = sat(-this.vel.y / 9), flail = Math.sin(this.t * 9) * 0.03 * down;
      p.hy = 0.49; p.pitch = 0.12 + up * 0.12 - down * 0.1; p.nod = -0.1 + down * 0.35; p.ear = mix(0.75, -0.5, down);
      const lead = this.phase < 0.5 ? 0 : 1;
      for (const i of [0, 1]) {
        const [x, y, z, r] = legs(i), [a, b, c] = arms(i), front = i === lead, sg = i ? -1 : 1;
        p[x] = sg * 0.08;
        p[y] = mix(front ? 0.27 : 0.17, front ? 0.1 : 0.13, down); p[z] = mix(front ? 0.17 : -0.2, front ? 0.13 : -0.05, down); p[r] = mix(front ? 0.1 : 0.9, 0.35, down);
        p[a] = sg * mix(0.19, 0.31, down); p[b] = mix(front ? 0.72 : 0.92, 0.96 + sg * flail, down); p[c] = mix(front ? -0.1 : 0.19, 0.05, down);
      }
    } else if (s.mode === "climb") {
      const t = V(-s.nx * cos + s.nz * sin, 0, 0), up = this.vel.y, r = -side; // r: to the climber's right
      const pace = Math.hypot(up, side), old = this.phase, go = sat(pace / 0.7), leap = sat((pace - 3.4) / 2);
      if (pace > 0.2) this.climbDir = [side / pace, up / pace];
      const [cx, cy] = this.climbDir || [0, 1], stride = 0.66;
      this.phase = (this.phase + (pace * dt) / stride) % 1;
      if ((old < 0.5) !== (this.phase < 0.5) && pace > 0.3) this.steps++;
      p.hy = 0.5; p.hz = 0.1; p.pitch = 0.13; p.bend = -0.02; p.nod = -0.42; p.look = clamp(side * 0.25, -0.6, 0.6); p.roll = clamp(side * 0.04, -0.15, 0.15); p.ear = 0.25;
      const n = [s.nx, s.ny, s.nz];
      for (const [i, hand] of [[0, 1], [1, 1], [0, 0], [1, 0]]) {
        const u = (this.phase + (hand ? i * 0.5 : 0.5 - i * 0.5)) % 1, duty = 0.66, S = stride * duty, sg = i ? -1 : 1;
        let along, lift = 0;
        if (u < duty) along = S * (0.5 - u / duty);
        else (along = mix(-S / 2, S / 2, ease((u - duty) / (1 - duty)))), (lift = Math.sin(((u - duty) / (1 - duty)) * Math.PI) * 0.08 * go);
        along *= hand ? 0.62 : 0.62;
        if (leap) along = mix(along, hand ? 0.2 : -0.14, leap);
        const x = sg * (hand ? 0.17 : 0.13) + cx * along, y = (hand ? 1.04 : 0.24) + cy * along, [wx, wz] = world(x, 0);
        const hit = col && col.ray(wx + n[0] * 0.15, this.y + y + n[1] * 0.15, wz + n[2] * 0.15, -n[0], -n[1], -n[2], 1.0);
        const at = hit ? local(hit.x + hit.nx * (0.035 + lift), hit.y + hit.ny * (0.035 + lift), hit.z + hit.nz * (0.035 + lift)) : V(x, y, 0.36 - lift);
        const [a, b, c] = hand ? arms(i) : legs(i);
        p[a] = at.x; p[b] = at.y; p[c] = at.z - (hand ? 0 : 0.06);
        if (!hand) p[legs(i)[3]] = -0.95;
      }
      p.hx = clamp((p.flx + p.frx) * 0.25, -0.06, 0.06);
      elbowPole = [V(0.8, -0.7, -0.5), V(-0.8, -0.7, -0.5)];
      kneePole = [V(0.75, 0.25, 0.5), V(-0.75, 0.25, 0.5)];
    } else if (s.mode === "mantle") {
      this.reach = (this.mode === "mantle" ? this.reach : 0) + dt;
      const m = s.mantle, q = m ? m.t : sat(this.reach / 0.4), ledge = m ? local(m.x1, m.y1, m.z1) : V(0, mix(1.1, 0, q), mix(0.5, 0, q));
      p.hy = mix(0.45, 0.32, Math.sin(q * Math.PI)); p.pitch = mix(0.25, 0.85, Math.sin(q * Math.PI)); p.nod = -0.5; p.ear = 0.6;
      if (m?.vault) (p.roll = Math.sin(q * Math.PI) * 0.45), (p.hy = 0.52);
      for (const i of [0, 1]) {
        const sg = i ? -1 : 1, [a, b, c] = arms(i), [x, y, z, r] = legs(i);
        p[a] = sg * 0.15; p[b] = ledge.y + 0.04; p[c] = ledge.z - 0.08;
        const h = sat(q * 2 - (i ? 0.25 : 0.75));
        p[x] = sg * 0.1; p[y] = mix(0.05, 0.3, Math.sin(h * Math.PI)) + (m?.vault ? 0.2 * Math.sin(q * Math.PI) : 0); p[z] = mix(-0.08, 0.12, h); p[r] = 0.4 * (1 - h);
      }
    } else if (s.mode === "slide") {
      p.hy = 0.17; p.hz = -0.06; p.pitch = -0.62; p.bend = 0.3; p.nod = 0.4; p.ear = 0.9; p.roll = clamp(-this.yawRate * 0.05, -0.25, 0.25);
      p.flx = 0.09; p.fly = 0.08; p.flz = 0.32; p.fpl = -0.55; p.frx = -0.07; p.fry = 0.07; p.frz = 0.16; p.fpr = -0.1;
      p.hlx = 0.24; p.hly = 0.07; p.hlz = -0.27; p.hrx = -0.27; p.hry = 0.5; p.hrz = 0.02;
    } else if (s.mode === "zip") {
      // Hand over hand. On a hanging rope the body stays close and the feet pinch it.
      const v3 = Math.hypot(speed, this.vel.y), old = this.phase;
      if (v3 > 0.4) this.steep = Math.abs(this.vel.y) > speed * 1.4;
      const quick = sat((v3 - 5) / 3), stride = 0.95;
      this.phase = (this.phase + (Math.min(v3, 5) * (1 - quick) * dt) / stride) % 1;
      if ((old < 0.5) !== (this.phase < 0.5) && v3 > 0.3) this.steps++;
      const upward = this.vel.y >= -0.2 ? 1 : -1, sway = Math.sin(this.t * 2.6) * 0.03;
      if (this.steep) {
        p.hy = 0.6; p.hz = -0.17; p.pitch = 0.12; p.nod = -0.35; p.ear = 0.3;
        for (const i of [0, 1]) { const u = (this.phase + i * 0.5) % 1, [a, b, c] = arms(i), [x, y, z, r] = legs(i), w = u < 0.62 ? mix(1, 0, u / 0.62) : ease((u - 0.62) / 0.38), lift = u < 0.62 ? 0 : Math.sin(((u - 0.62) / 0.38) * Math.PI); p[a] = (i ? -1 : 1) * (0.012 + lift * 0.07); p[b] = 1.0 + (upward > 0 ? w : 1 - w) * 0.34; p[c] = 0.02 - lift * 0.05; p[x] = (i ? -1 : 1) * (0.05 + lift * 0.05); p[y] = 0.16 + (upward > 0 ? 1 - w : w) * 0.16; p[z] = 0.0; p[r] = 0.5; }
      } else {
        const lift = 0.36; p.hy = 0.5 + lift - 0.03 * Math.cos(this.phase * 12.57); p.pitch = clamp(v3 * 0.016, 0, 0.26); p.nod = -0.1; p.ear = 0.6; p.roll = Math.sin(this.phase * 6.283) * 0.12 * (1 - quick);
        for (const i of [0, 1]) { const u = (this.phase + i * 0.5) % 1, [a, b, c] = arms(i), [x, y, z, r] = legs(i), w = u < 0.6 ? mix(1, 0, u / 0.6) : ease((u - 0.6) / 0.4), hop = u < 0.6 ? 0 : Math.sin(((u - 0.6) / 0.4) * Math.PI) * 0.06; p[a] = (i ? -1 : 1) * 0.035; p[b] = 1.2 + lift - hop * (1 - quick); p[c] = mix(-0.17 + w * 0.36, (i ? -1 : 1) * 0.05, quick); p[x] = (i ? -1 : 1) * 0.07; p[y] = 0.14 + lift + (i ? -1 : 1) * sway; p[z] = -0.12 - speed * 0.012 + Math.sin(this.phase * 6.283 + i * 3.14) * 0.09 * (1 - quick); p[r] = 0.95; }
      }
      elbowPole = [V(0.8, 0.1, -0.5), V(-0.8, 0.1, -0.5)];
    } else if (s.mode === "glide") {
      const w = Math.sin(this.t * 3.1) * 0.03;
      p.hy = 0.5; p.pitch = clamp(speed * 0.014, 0, 0.2); p.nod = -0.1; p.ear = 0.8; p.roll = clamp(-this.yawRate * 0.12, -0.35, 0.35);
      for (const i of [0, 1]) { const sg = i ? -1 : 1, [a, b, c] = arms(i), [x, y, z, r] = legs(i); p[a] = sg * 0.17; p[b] = 1.2; p[c] = 0.05; p[x] = sg * 0.07; p[y] = 0.14 + sg * w; p[z] = -0.15 - speed * 0.006 + sg * w * 2; p[r] = 0.95; }
      elbowPole = [V(0.8, 0.1, -0.5), V(-0.8, 0.1, -0.5)];
    } else if (s.mode === "row") {
      // Sitting on the thwart, leaning into each stroke
      const a = s.stroke || 0, go = sat(speed / 2), reach = Math.cos(a) * go, dip = Math.sin(a) * go;
      if ((this.stroke > 3.14) !== (a > 3.14) && a > 3.14) this.steps++; this.stroke = a;
      p.hy = 0.33; p.hz = -0.3; p.pitch = 0.08 + reach * 0.3; p.bend = 0.05; p.nod = -0.12 - reach * 0.16; p.ear = 0.35 + go * 0.2;
      for (const i of [0, 1]) { const sg = i ? -1 : 1, [q, b, c] = arms(i), [x, y, z, r] = legs(i); p[q] = sg * 0.3; p[b] = 0.58 - dip * 0.12; p[c] = 0.28 + reach * 0.24; p[x] = sg * 0.13; p[y] = 0.07; p[z] = 0.3; p[r] = -0.3; }
      elbowPole = [V(0.8, -0.5, -0.5), V(-0.8, -0.5, -0.5)]; kneePole = [V(0.3, 1, 0.4), V(-0.3, 1, 0.4)];
    } else if (s.mode === "swim") {
      const q = (this.phase = (this.phase + dt * (0.55 + speed * 0.22)) % 1) * Math.PI * 2, go = sat(speed / 1.5);
      p.hy = mix(0.5, 0.6, go); p.hz = -0.1 * go; p.pitch = mix(0.25, 1.12, go); p.nod = mix(-0.2, -1.0, go); p.ear = 0.9; p.roll = Math.sin(q) * 0.12 * go;
      for (const i of [0, 1]) {
        const o = q + i * Math.PI, sg = i ? -1 : 1, [a, b, c] = arms(i), [x, y, z, r] = legs(i);
        p[a] = sg * (0.19 + Math.sin(o) * 0.05); p[b] = mix(0.72, 0.68, go) + Math.sin(o) * 0.13; p[c] = mix(0.16, 0.42, go) + Math.cos(o) * 0.17;
        p[x] = sg * 0.08; p[y] = mix(0.15, 0.5, go) + Math.sin(o * 2) * 0.06; p[z] = mix(0, -0.42, go); p[r] = 1.1;
      }
    }
    // Something held overhead takes both arms.
    if (s.carry && s.mode !== "climb" && s.mode !== "mantle" && s.mode !== "zip") {
      const bob = Math.sin(this.phase * Math.PI * 4) * 0.015;
      for (const i of [0, 1]) { const [a, b, c] = arms(i); p[a] = (i ? -1 : 1) * 0.21; p[b] = 1.24 + bob; p[c] = 0.06; }
      p.ear = 1.15;
      elbowPole = [V(0.9, -0.1, -0.4), V(-0.9, -0.1, -0.4)];
    }
    // Tag: the near arm stretches out towards whoever is close.
    this.grasp = (this.grasp || 0) + ((s.reach ? 1 : 0) - (this.grasp || 0)) * (1 - Math.exp(-11 * dt));
    if (s.reach) this.goal = local(s.reach.x, s.reach.y, s.reach.z);
    if (this.grasp > 0.02 && this.goal && s.mode !== "climb" && s.mode !== "zip") {
      const i = this.goal.x > 0.05 ? 0 : 1, [a, b, c] = arms(i), w = ease(sat(this.grasp));
      p[a] = mix(p[a], this.goal.x, w); p[b] = mix(p[b], this.goal.y, w); p[c] = mix(p[c], this.goal.z, w); p.pitch += 0.16 * w; p.nod -= 0.12 * w; p.twist += (i ? 0.35 : -0.35) * w;
    }
    p.hy += this.squash;
    if (watch !== null && s.mode !== "climb") {
      const d = Math.atan2(Math.sin(watch - s.yaw), Math.cos(watch - s.yaw));
      this.look += ((Math.abs(d) < 2 ? clamp(d, -0.9, 0.9) : 0) - this.look) * (1 - Math.exp(-6 * dt));
      p.look += this.look * 0.75;
    }

    // Changing mode never snaps: carry the difference over and let it fade.
    if (this.pose) {
      if (s.mode !== this.mode || low !== this.low) {
        this.off = Object.fromEntries(KEYS.map((q) => [q, this.pose[q] - p[q]]));
        this.fade = 1;
      }
      if (this.fade > 0.002) {
        this.fade *= Math.exp(-(s.mode === "climb" || s.mode === "mantle" ? 18 : 12) * dt);
        for (const q of KEYS) p[q] += this.off[q] * this.fade;
      }
    }
    this.pose = p; this.mode = s.mode; this.low = low;
    this.place(p, dt, elbowPole, kneePole);
    this.leaf.visible = s.mode === "glide";
    const flap = Math.sin(this.t * 3.1) * 0.03; this.leaf.position.set(0, 1.5 + flap * 0.4, 0.07); this.leaf.rotation.set(0.1 + flap + p.pitch * 0.3, 0, p.roll + Math.sin(this.t * 1.9) * 0.05);
  }
  feel(s, p, dt, col, local, sin, cos, arms, poles) {
    const front = col.ray(s.x, this.y + 0.78, s.z, sin, 0, cos, 0.62);
    for (const i of [0, 1]) {
      const sg = i ? -1 : 1, t = this.palms[i], dx = front ? sin : sg * cos * 0.93 + sin * 0.36, dz = front ? cos : -sg * sin * 0.93 + cos * 0.36;
      const ox = front ? s.x + cos * sg * 0.12 : s.x, oz = front ? s.z - sin * sg * 0.12 : s.z;
      const hit = col.ray(ox, this.y + 0.82, oz, dx, 0, dz, front ? 0.62 : 0.56), good = hit && Math.abs(hit.ny) < 0.6;
      if (good) {
        // Hold the same point until the arm runs out, then reach for the next.
        if (t.w < 0.05 || Math.hypot(t.x - hit.x, t.y - hit.y, t.z - hit.z) > 0.24) t.goal = { x: hit.x + hit.nx * 0.035, y: hit.y + 0.03 * sg, z: hit.z + hit.nz * 0.035 };
        const k = t.w < 0.05 ? 1 : 1 - Math.exp(-16 * dt);
        for (const q of ["x", "y", "z"]) t[q] += (t.goal[q] - t[q]) * k;
      }
      t.w += ((good ? 1 : 0) - t.w) * (1 - Math.exp(-(good ? 9 : 7) * dt));
      if (t.w < 0.02) continue;
      const at = local(t.x, t.y, t.z), [a, b, c] = arms(i), w = ease(sat(t.w));
      p[a] = mix(p[a], at.x, w); p[b] = mix(p[b], at.y, w); p[c] = mix(p[c], at.z, w);
      poles[i] = V(sg * 0.6, -0.9, -0.5);
      if (!front) p.look += sg * 0.12 * w;
    }
  }
  scarf(dt, neck, q) {
    const c = Math.cos(this.root.rotation.y), n = Math.sin(this.root.rotation.y), o = this.root.position;
    const out = (v) => V(o.x + v.x * c + v.z * n, o.y + v.y, o.z - v.x * n + v.z * c), back = V(0, 0, -1).applyQuaternion(q);
    for (const t of this.tails) {
      const a = out(V(t.k ? -0.032 : 0.028, 0.0, -0.062).applyQuaternion(q).add(neck)), b = out(back.clone().add(neck)).sub(out(neck));
      if (Math.abs(t.p[0].y - a.y) > 3 || Math.hypot(t.p[0].x - a.x, t.p[0].z - a.z) > 3) t.p.forEach((e, i) => Object.assign(e, { x: a.x + b.x * 0.05, y: a.y - i * t.L, z: a.z + b.z * 0.05, vx: 0, vy: 0, vz: 0 }));
      Object.assign(t.p[0], { x: a.x, y: a.y, z: a.z });
      const gust = Math.sin(this.t * 2.3 + t.k * 2) * 0.7;
      for (let i = 1; i < t.p.length; i++) {
        const e = t.p[i], h = t.p[i - 1], drag = Math.exp(-5.5 * dt);
        e.vx = e.vx * drag + b.x * 2.2 * dt + gust * 0.4 * dt; e.vy = e.vy * drag - 7.5 * dt; e.vz = e.vz * drag + b.z * 2.2 * dt + gust * 0.6 * dt;
        let x = e.x + e.vx * dt, y = e.y + e.vy * dt, z = e.z + e.vz * dt;
        // Keep the length, and stay behind the back.
        const l = Math.hypot(x - h.x, y - h.y, z - h.z) || 1;
        x = h.x + ((x - h.x) / l) * t.L; y = h.y + ((y - h.y) / l) * t.L; z = h.z + ((z - h.z) / l) * t.L;
        const s = (x - a.x) * b.x + (z - a.z) * b.z, need = 0.02 + i * 0.014;
        if (s < need) (x += b.x * (need - s)), (z += b.z * (need - s));
        if (dt > 0) (e.vx = (x - e.x) / dt), (e.vy = (y - e.y) / dt), (e.vz = (z - e.z) / dt);
        (e.x = x), (e.y = y), (e.z = z);
      }
      const g = t.mesh.geometry.attributes.position;
      t.p.forEach((e, i) => {
        const w = 0.014 + i * 0.0025, x = e.x - o.x, z = e.z - o.z, lx = x * c - z * n, lz = x * n + z * c;
        g.setXYZ(i * 2, lx - w, e.y - o.y, lz); g.setXYZ(i * 2 + 1, lx + w, e.y - o.y, lz + 0.006 * Math.sin(i * 2));
      });
      g.needsUpdate = true;
      t.mesh.geometry.computeVertexNormals();
    }
  }
  place(p, dt, elbowPole, kneePole) {
    const hips = V(p.hx, p.hy, p.hz), rot = (pitch, yaw, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
    const qh = rot(p.pitch * 0.55, -p.twist * 0.6, p.roll * 0.6), qb = rot(p.pitch + p.bend * 0.5, p.twist * 0.2, p.roll), qc = rot(p.pitch + p.bend, p.twist, p.roll);
    const rel = (q, from, joint, base) => V().subVectors(REST[joint], REST[from]).applyQuaternion(q).add(base);
    const spine = rel(qh, "hips", "spine", hips), chest = rel(qb, "spine", "chest", spine), neck = rel(qc, "chest", "neck", chest);
    const qHead = rot(p.pitch + p.bend + p.nod, p.look, p.roll * 0.3), head = rel(qc, "neck", "head", neck);
    this.put("hips", hips, qh); this.put("belly", spine, qb); this.put("chest", chest, qc); this.put("head", head, qHead);
    this.scarf(dt, V(0, -0.005, 0).add(neck), qc);
    const going = sat(Math.hypot(this.vel.x, this.vel.z) / 7), lift = 0.12 + going * 0.62 - p.pitch * 0.5 + clamp(-this.vel.y * 0.05, -0.3, 0.6), sway = Math.sin(this.t * 1.7) * 0.16 - p.twist * 1.4 - clamp(this.yawRate * 0.08, -0.5, 0.5), root = rel(qh, "hips", "tail", hips);
    this.tailLift = mix(this.tailLift ?? lift, lift, 1 - Math.exp(-7 * dt)); this.tailSway = mix(this.tailSway ?? sway, sway, 1 - Math.exp(-6 * dt));
    const qt = qh.clone().multiply(rot(Math.sin(this.t * 2.2) * 0.05 + this.tailLift * 0.5, sway * 0.6, 0)), qe = qh.clone().multiply(rot(Math.sin(this.t * 2.2 - 0.9) * 0.08 + this.tailLift, this.tailSway * 1.5, 0));
    this.put("tail", root, qt); this.put("brush", rel(qt, "tail", "tailMid", root), qe);
    const blink = this.t % 3.7 < 0.11 ? 0.15 : 1;
    for (const e of this.eyes) e.scale.y = blink * e.scale.x;
    // Ears swing late: a damped spring dragged by the body's acceleration.
    // Under a low roof they fold back instead of poking through it.
    p.ear = Math.max(p.ear, 1.45 * this.duck);
    const pull = clamp(p.ear + this.acc.y * -0.006, -0.9, 1.6);
    ["L", "R"].forEach((s, i) => {
      const o = i * 2, twitch = Math.sin(this.t * 0.9 + i * 2) > 0.985 ? 0.25 : 0;
      this.lag[o + 1] += ((pull + twitch - this.lag[o]) * 130 - this.lag[o + 1] * 13) * dt;
      this.lag[o] += this.lag[o + 1] * dt;
      const base = rel(qHead, "head", "earA" + s, head), q1 = qHead.clone().multiply(rot(-this.lag[o] * 0.8, 0, 0)), q2 = qHead.clone().multiply(rot(-this.lag[o] * 1.35 - this.lag[o + 1] * 0.03, 0, 0));
      this.put("ear" + s, base, q1); this.put("tip" + s, rel(q1, "earA" + s, "earB" + s, base), q2);
      const sh = rel(qc, "chest", "shoulder" + s, chest), hand = V(...(i ? [p.hrx, p.hry, p.hrz] : [p.hlx, p.hly, p.hlz])), wrist = V(), elbow = solve(sh, hand, ARM, FORE, elbowPole[i], wrist);
      this.aim("arm" + s, sh, elbow); this.aim("fore" + s, elbow, wrist);
      const palm = V().subVectors(wrist, elbow).normalize();
      if (this.mode === "climb") palm.lerp(V(0, 1, 0.1), 0.7);
      else if (this.mode === "ground" && this.low) palm.lerp(V(0, -0.1, 1), 0.8);
      this.aim("hand" + s, wrist, palm.add(wrist));
      const hip = rel(qh, "hips", "hip" + s, hips), foot = V(...(i ? [p.frx, p.fry, p.frz] : [p.flx, p.fly, p.flz])), ankle = V(), knee = solve(hip, foot, THIGH, SHIN, kneePole[i], ankle);
      this.aim("thigh" + s, hip, knee); this.aim("shin" + s, knee, ankle);
      const tilt = (i ? p.fpr : p.fpl) + 0.29;
      this.aim("foot" + s, ankle, V((i ? -1 : 1) * 0.05, -Math.sin(tilt), Math.cos(tilt)).add(ankle), V(0, 1, 0));
    });
  }
  put(name, at, q) {
    const b = this.bones[INDEX[name]];
    b.position.copy(at);
    b.quaternion.copy(q);
  }
  aim(name, a, b, pole = FWD) {
    const i = INDEX[name], bone = this.bones[i], d = V().subVectors(b, a).normalize();
    bone.position.copy(a);
    if (pole !== FWD) {
      // Feet use an up reference; rebuild the matching rest frame once.
      this.footBind ||= {};
      const [, ra, rb] = BONES[i];
      this.footBind[name] ||= frame(REST[rb].clone().sub(REST[ra]).normalize(), pole, new THREE.Quaternion()).invert();
      bone.quaternion.copy(frame(d, pole, _q)).multiply(this.footBind[name]);
    } else {
      // Shortest swing from rest keeps limbs from twisting as they pass the reference axis.
      const [, ra, rb] = BONES[i];
      bone.quaternion.setFromUnitVectors(V().subVectors(REST[rb], REST[ra]).normalize(), d);
    }
  }
  wear(i, make) {
    if (this.hatIs === i) return;
    this.hatIs = i;
    this.hat?.removeFromParent();
    this.hat = i ? make(i) : null;
    if (!this.hat) return;
    this.hat.position.set(0, 0.145, -0.012);
    this.bones[INDEX.head].add(this.hat);
  }
  dispose() {
    this.mesh.geometry.dispose(); this.fur?.geometry.dispose(); this.hairs?.geometry.dispose();
    this.tails.forEach((t) => t.mesh.geometry.dispose());
    this.root.removeFromParent();
  }
}
