// The cast. Each is one continuous body. The body is a single skin, meshed once from smoothly blended
// volumes, then bent by bones. How it moves is in gait/: table.js to tune one character, move.js for
// what is shared, rig.js for the skeleton.
import * as THREE from "three";
import { skins as paints, LAY, SKIN } from "./surface.js";
import { REST, BONES, INDEX, V, clamp, mix, ease, sat } from "./gait/rig.js";
import { Mover } from "./gait/move.js";

// Everyone shares the skeleton; shape and colouring are here, size in shared/cast.js, movement in gait/.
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

// A soft rim of light keeps you readable in deep shade.
const RIM = "totalEmissiveRadiance += diffuseColor.rgb * (.02 + .3 * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.));";
const softly = (m) => { m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", RIM)); return m; };
const uniforms = { skinA: paints.A, skinB: paints.B }, DOWN = "varying mat3 toView; varying vec3 rest, restN, vFlow, vFlowN; attribute vec3 flow, flowN;\n", BEND = "#include <defaultnormal_vertex>\n toView = normalMatrix * mat3(skinMatrix); rest = position; restN = normal; vFlow = flow; vFlowN = flowN;";
// Weave, hide and hair, sewn details drawn at full sharpness from the resting pose
// What the tagged turn into: grey stone with darker flecks, and a little moss where it faces up
let stone_; function rocky() {
  if (stone_) return stone_; const m = (stone_ = new THREE.MeshStandardMaterial({ color: "#8f8b7e", roughness: 0.96 }));
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRest; float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat big = n3(vRest * 7.), fine = n3(vRest * 46.); diffuseColor.rgb *= .62 + .5 * big + .3 * (fine - .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .23, .1), smoothstep(.62, .8, n3(vRest * 5. + 9.)) * .6);");
  }; return m;
}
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
const _a = V(), _b = V();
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
    // root stands in the world at its real size, so labels hung on it keep theirs. Everything of the body is in `frame`, drawn at the character's own scale.
    this.root = new THREE.Group(); this.frame = new THREE.Group(); this.root.add(this.frame);
    this.move = new Mover(sp.name, kind); this.size = this.move.size; this.frame.scale.setScalar(this.size); this.bones = this.move.rig.bones;
    this.mesh = new THREE.SkinnedMesh(g, worn(!!sp.bald));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.frame.add(this.mesh, ...this.bones);
    this.mesh.bind(new THREE.Skeleton(this.bones, BONES.map(([, a]) => new THREE.Matrix4().makeTranslation(-REST[a].x, -REST[a].y, -REST[a].z))), new THREE.Matrix4());
    // Fur stands off the skin in layers, fewer of them further away
    if (s.hair.length) {
      const h = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) if (k !== "cut") h.setAttribute(k, g.attributes[k]); h.setIndex(s.hair); h.setAttribute("comb", new THREE.Float32BufferAttribute(s.comb, 3)); h.setAttribute("fuzz", new THREE.Float32BufferAttribute(s.fuzz, 1));
      const layers = new THREE.InstancedBufferAttribute(new Float32Array(COATED), 1); h.setAttribute("layer", layers); h.instanceCount = COATED;
      this.fur = new THREE.SkinnedMesh(h, hairy()); this.fur.receiveShadow = true; this.fur.frustumCulled = false; this.fur.bind(this.mesh.skeleton, new THREE.Matrix4()); this.frame.add(this.fur);
      const q = s.coat, k = new THREE.BufferGeometry(), dye = new Float32Array(q.who.length * 3); q.who.forEach((i, n) => { const v = q.C[n], tip = Math.max(0, v - 0.9) * 0.35; for (let b = 0; b < 3; b++) dye[n * 3 + b] = col[i * 3 + b] * v + tip * [0.2, 0.13, 0.05][b]; });
      k.setAttribute("position", new THREE.Float32BufferAttribute(q.P, 3)); k.setAttribute("normal", new THREE.Float32BufferAttribute(q.N, 3)); k.setAttribute("color", new THREE.BufferAttribute(dye, 3)); k.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(q.SI, 4)); k.setAttribute("skinWeight", new THREE.Float32BufferAttribute(q.SW, 4)); k.setIndex(q.idx);
      this.hairs = new THREE.SkinnedMesh(k, strandy()); this.hairs.receiveShadow = true; this.hairs.frustumCulled = false; this.hairs.bind(this.mesh.skeleton, new THREE.Matrix4()); this.frame.add(this.hairs);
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
    this.frame.add(this.leaf);
    // Scarf tails: two short chains that trail, swing and settle.
    this.tails = [0, 1].map((k) => {
      const N = 6, geo = new THREE.BufferGeometry(), idx = [];
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, softly(new THREE.MeshStandardMaterial({ color: new THREE.Color(c.scarf).multiplyScalar(0.62), side: THREE.DoubleSide, roughness: 0.95 })));
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.frame.add(mesh);
      return { mesh, k, L: k ? 0.026 : 0.034, p: Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 })) };
    });
  }
  get palm() { return this.move.palm; } // how high above s.y the palms are: rest what is carried here
  get steps() { return this.move.steps; } // goes up with every footfall, hand hold and oar stroke
  get asleep() { return this.move.asleep; }
  get top() { return this.move.top; } // how high the top of the head is right now, in metres above root
  set nap(on) { this.move.nap = on; } // false: never dozes off, however long it stands
  // s: the body or a network copy of it. col: world collider. watch: yaw the head should favour.
  update(s, dt, col, watch = null) {
    if (!!s.stone !== !!this.stoned) this.petrify(!!s.stone);
    if (s.stone && this.posed) return void this.root.position.set(s.x, s.y, s.z); // caught just as they were
    this.posed = true; const m = this.move, q = m.shift, p = m.p; m.update(s, dt, col, watch); dt = Math.min(dt, 0.05);
    this.root.position.set(s.x, m.y, s.z); this.root.rotation.y = s.yaw;
    this.frame.position.set(q.x * m.cos - q.z * m.sin, q.y + m.lie.y * m.size, q.x * m.sin + q.z * m.cos); this.frame.rotation.set(m.lie.x + m.turn, 0, m.lie.z);
    if (m.turn) { const c = 0.3 * m.size; this.frame.position.y += c - c * Math.cos(m.turn); this.frame.position.z -= c * Math.sin(m.turn); } // head over heels, about the middle
    this.scarf(dt, m.rig.neck, m.rig.qc);
    const open = (1 - p.lid) * (m.t % 3.7 < 0.11 ? 0.15 : 1);
    for (const e of this.eyes) e.scale.y = Math.max(0.1, open) * e.scale.x;
    this.leaf.visible = s.mode === "glide";
    if (this.leaf.visible) { const flap = Math.sin(m.t * 3.1) * 0.03; this.leaf.position.set(0, 1.5 + flap * 0.4, 0.07); this.leaf.rotation.set(0.1 + flap + p.pitch * 0.3, 0, p.roll + Math.sin(m.t * 1.9) * 0.05); }
  }
  scarf(dt, neck, q) {
    const { sin: n, cos: c, O: o, t: T } = this.move; _b.set(0, 0, -1).applyQuaternion(q); const bx = _b.x * c + _b.z * n, by = _b.y, bz = _b.z * c - _b.x * n;
    for (const t of this.tails) {
      _a.set(t.k ? -0.032 : 0.028, -0.005, -0.062).applyQuaternion(q).add(neck); const ax = o.x + _a.x * c + _a.z * n, ay = o.y + _a.y, az = o.z - _a.x * n + _a.z * c, P = t.p;
      if (Math.abs(P[0].y - ay) > 3 || Math.hypot(P[0].x - ax, P[0].z - az) > 3) P.forEach((e, i) => { e.x = ax + bx * 0.05; e.y = ay - i * t.L; e.z = az + bz * 0.05; e.vx = e.vy = e.vz = 0; });
      P[0].x = ax; P[0].y = ay; P[0].z = az;
      const gust = Math.sin(T * 2.3 + t.k * 2) * 0.7, drag = Math.exp(-5.5 * dt);
      for (let i = 1; i < P.length; i++) {
        const e = P[i], h = P[i - 1];
        e.vx = e.vx * drag + bx * 2.2 * dt + gust * 0.4 * dt; e.vy = e.vy * drag - 7.5 * dt; e.vz = e.vz * drag + bz * 2.2 * dt + gust * 0.6 * dt;
        let x = e.x + e.vx * dt, y = e.y + e.vy * dt, z = e.z + e.vz * dt;
        // Keep the length, and stay behind the back: above it, when the back is level.
        const l = Math.hypot(x - h.x, y - h.y, z - h.z) || 1;
        x = h.x + ((x - h.x) / l) * t.L; y = h.y + ((y - h.y) / l) * t.L; z = h.z + ((z - h.z) / l) * t.L;
        const s = (x - ax) * bx + (y - ay) * by * Math.abs(by) + (z - az) * bz, need = 0.02 + i * 0.014;
        if (s < need) (x += bx * (need - s)), (y += by * Math.abs(by) * (need - s)), (z += bz * (need - s));
        if (dt > 0) (e.vx = (x - e.x) / dt), (e.vy = (y - e.y) / dt), (e.vz = (z - e.z) / dt);
        (e.x = x), (e.y = y), (e.z = z);
      }
      const g = t.mesh.geometry.attributes.position;
      for (let i = 0; i < P.length; i++) { const e = P[i], w = 0.014 + i * 0.0025, x = e.x - o.x, z = e.z - o.z, lx = x * c - z * n, lz = x * n + z * c; g.setXYZ(i * 2, lx - w, e.y - o.y, lz); g.setXYZ(i * 2 + 1, lx + w, e.y - o.y, lz + 0.006 * Math.sin(i * 2)); }
      g.needsUpdate = true;
      t.mesh.geometry.computeVertexNormals();
    }
  }
  // To stone, and back again
  petrify(on) {
    this.stoned = on; for (const m of [this.fur, this.hairs, this.leaf, ...this.tails.map((t) => t.mesh)]) if (m) m.visible = !on;
    this.root.traverse((m) => { if (!m.isMesh || m === this.fur || m === this.hairs || (this.leaf === m || this.leaf.children?.includes(m))) return; if (on) (m.userData.was = m.material), (m.material = rocky()); else if (m.userData.was) (m.material = m.userData.was), delete m.userData.was; });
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
