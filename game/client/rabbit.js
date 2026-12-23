// The cast. Each is one continuous body. The body is a single skin, meshed once from smoothly blended
// volumes, then bent by bones. Nothing is keyframed: feet and paws are placed on the real
// collision surface every frame and the joints are solved to reach them.
import * as THREE from "three";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k), sat = (v) => clamp(v, 0, 1);

// ---- Rest skeleton. Faces +z; +x is the rabbit's left. -------------------------------
const REST = {
  hips: V(0, 0.5, 0), spine: V(0, 0.64, 0.005), chest: V(0, 0.79, 0.005), neck: V(0, 0.92, 0), head: V(0, 1.0, 0.015), crown: V(0, 1.13, 0.0),
  tail: V(0, 0.5, -0.085), tailTip: V(0, 0.54, -0.17),
};
for (const [s, k] of [["L", 1], ["R", -1]]) {
  REST["shoulder" + s] = V(0.1 * k, 0.86, -0.005); REST["elbow" + s] = V(0.2 * k, 0.725, -0.015); REST["wrist" + s] = V(0.29 * k, 0.59, 0.02); REST["paw" + s] = V(0.325 * k, 0.535, 0.04);
  REST["hip" + s] = V(0.068 * k, 0.48, 0); REST["knee" + s] = V(0.082 * k, 0.28, 0.035); REST["ankle" + s] = V(0.084 * k, 0.075, -0.035); REST["toe" + s] = V(0.09 * k, 0.03, 0.115);
  REST["earA" + s] = V(0.048 * k, 1.1, -0.01); REST["earB" + s] = V(0.085 * k, 1.29, -0.035); REST["earC" + s] = V(0.1 * k, 1.47, -0.03);
}
// Everyone shares the skeleton and moves the same way; only shape and colouring differ.
// ears: [kind, length, base radius, tip radius]; tail: joints after the base with radii.
export const SPECIES = [
  { name: "Rabbit", furs: ["#b98a5e", "#8d8f96", "#e4d6bd", "#6d5140"], tail: [[0, 0.515, -0.105, 0.045], [0, 0.54, -0.14, 0.05]] },
  { name: "Fox", furs: ["#d2702f", "#c25a2a", "#d99a55", "#8d8a90"], ears: "point", ear: 0.17, snout: 0.07, mitts: "#3a2a26", tail: [[0, 0.51, -0.1, 0.034], [0, 0.55, -0.23, 0.066], [0, 0.66, -0.35, 0.06], [0, 0.78, -0.41, 0.014]], paint: (x, y, z, m) => (z < -0.33 && y > 0.63 ? "white" : m === "fur" && y < 1.035 && z > 0.035 && y > 0.98 ? "white" : m) },
  { name: "Cat", furs: ["#6f6a70", "#d8a25c", "#efe6d6", "#3a363c"], ears: "point", ear: 0.12, snout: -0.02, tail: [[0, 0.51, -0.09, 0.024], [0, 0.46, -0.24, 0.024], [0, 0.6, -0.37, 0.025], [0, 0.78, -0.38, 0.022]], paint: (x, y, z, m) => (m === "fur" && (y > 1.06 || z < -0.12) && Math.sin(y * 150 + z * 60) > 0.55 && Math.abs(x) < 0.09 ? "dusk" : m) },
  { name: "Bear", furs: ["#7a5236", "#4b3a34", "#c9a276", "#e8e2d8"], ears: "round", ear: 0.05, girth: 1.24, snout: 0.02, wide: 1.25, limbs: 1.16, tail: [[0, 0.515, -0.115, 0.034], [0, 0.53, -0.135, 0.034]] },
  { name: "Mouse", furs: ["#a39a94", "#c9a98a", "#6e6660", "#ece6de"], ears: "round", ear: 0.085, girth: 0.93, snout: 0.035, thin: 0.72, tail: [[0, 0.5, -0.09, 0.014], [0, 0.4, -0.22, 0.012], [0, 0.44, -0.36, 0.01], [0, 0.6, -0.42, 0.007]], tailTone: "inner" },
  { name: "Frog", furs: ["#6fa644", "#4f9a7c", "#a8b33c", "#c77f3a"], ears: "none", girth: 1.06, wide: 1.75, snout: -0.02, eyes: [0.066, 0.128, 0.035], bald: true, tail: [] },
  { name: "Badger", furs: ["#6d6a6c", "#5a5148", "#8a8680", "#4a4a52"], ears: "round", ear: 0.034, girth: 1.14, snout: 0.055, limbs: 1.08, tail: [[0, 0.51, -0.1, 0.034], [0, 0.52, -0.18, 0.022]], paint: (x, y, z, m) => ((m === "fur" || m === "pale") && y > 0.985 && z > -0.06 ? (Math.abs(x) > 0.026 && Math.abs(x) < 0.066 && y > 1.02 ? "ink" : "white") : m) },
  { name: "Raccoon", furs: ["#8c8780", "#a2917c", "#6c6a72", "#b7aa98"], ears: "point", ear: 0.085, snout: 0.04, mitts: "#2f2b2e", tail: [[0, 0.51, -0.1, 0.034], [0, 0.55, -0.22, 0.054], [0, 0.64, -0.34, 0.052], [0, 0.74, -0.41, 0.018]], paint: (x, y, z, m) => (z < -0.13 && y < 0.95 ? (Math.sin((y - z) * 62) > 0.1 ? "ink" : m) : (m === "fur" || m === "pale") && y > 1.035 && y < 1.088 && z > 0.02 && Math.abs(x) > 0.022 ? "ink" : (m === "fur" && y > 1.088 && y < 1.108 && z > 0.03) ? "white" : m) },
];
const BONES = [["hips", "hips", "spine"], ["belly", "spine", "chest"], ["chest", "chest", "neck"], ["head", "head", "crown"], ["tail", "tail", "tailTip"]];
for (const s of ["L", "R"]) BONES.push(["arm" + s, "shoulder" + s, "elbow" + s], ["fore" + s, "elbow" + s, "wrist" + s], ["hand" + s, "wrist" + s, "paw" + s], ["thigh" + s, "hip" + s, "knee" + s], ["shin" + s, "knee" + s, "ankle" + s], ["foot" + s, "ankle" + s, "toe" + s], ["ear" + s, "earA" + s, "earB" + s], ["tip" + s, "earB" + s, "earC" + s]);
const INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i]));
const FORE = REST.elbowL.distanceTo(REST.wristL), ARM = REST.shoulderL.distanceTo(REST.elbowL),
  THIGH = REST.hipL.distanceTo(REST.kneeL), SHIN = REST.kneeL.distanceTo(REST.ankleL);

// ---- Volumes: [bone, a, b, radius a, radius b, blend, material] ----------------------
function volumes(sp) {
  const g = sp.girth || 1, wide = sp.wide || 1, sn = sp.snout ?? 0, l = sp.limbs || 1, t = sp.thin || 1;
  const r = REST, v = [
    ["hips", V(0, 0.49, -0.012), V(0, 0.6, 0), 0.098 * g, 0.08 * g, 0.05, "pants"],
    ["belly", V(0, 0.62, 0.004), V(0, 0.76, 0.006), 0.083 * g * g, 0.098 * g, 0.05, "vest"],
    ["chest", V(0.035, 0.81, 0.002), V(-0.035, 0.81, 0.002), 0.09 * g, 0.09 * g, 0.05, "vest"],
    ["chest", V(0, 0.86, 0), V(0, 0.95, 0.002), 0.074 * Math.sqrt(g), 0.056, 0.022, "scarf"],
    ["hips", V(0.012, 0.588, 0.002), V(-0.012, 0.588, 0.002), 0.094 * g, 0.094 * g, 0.012, "belt"],
    ["hips", V(-0.098 * g, 0.565, -0.035), V(-0.105 * g, 0.52, -0.03), 0.034, 0.038, 0.01, "bag"],
    ["head", V(0, 1.03, 0.005), V(0, 1.075, -0.012), 0.093, 0.088, 0.035, "fur"],
    ["head", V(0.03 * wide, 1.0, 0.06), V(-0.03 * wide, 1.0, 0.06), 0.052 * t, 0.052 * t, 0.04, "pale"],
    ["head", V(0, 1.012, 0.09), V(0, 1.004 - Math.max(0, sn) * 0.08, 0.118 + sn), 0.04 * (sn > 0.03 ? 1.08 : 1) * t, 0.028 - Math.max(0, sn) * 0.07, 0.03, "pale"],
  ];
  if (sp.eyes) for (const k of [1, -1]) v.push(["head", V(sp.eyes[0] * k, 1.0 + sp.eyes[1] - 0.012, sp.eyes[2] - 0.022), V(sp.eyes[0] * k, 1.0 + sp.eyes[1] - 0.01, sp.eyes[2] - 0.02), 0.033, 0.033, 0.02, "fur"]);
  for (let i = 0; i + 1 < sp.tail.length; i++) { const [a, b] = [sp.tail[i], sp.tail[i + 1]]; v.push(["tail", V(a[0], a[1], a[2]), V(b[0], b[1], b[2]), a[3], b[3], 0.02, sp.tailTone || (sp.name === "Rabbit" ? "pale" : "fur")]); }
  for (const s of ["L", "R"]) {
    const k = s === "L" ? 1 : -1, base = r["earA" + s];
    v.push(
      ["arm" + s, r["shoulder" + s], r["elbow" + s], 0.045 * l, 0.034 * l, 0.045, "shirt"],
      ["fore" + s, r["elbow" + s], r["wrist" + s], 0.033 * l, 0.027 * l, 0.02, "fur"],
      ["hand" + s, r["wrist" + s], r["paw" + s], 0.032 * l, 0.036 * l, 0.02, "pale"],
      ["thigh" + s, r["hip" + s], r["knee" + s], 0.074 * l, 0.049 * l, 0.035, "pants"],
      ["shin" + s, r["knee" + s], r["ankle" + s], 0.045 * l, 0.03 * l, 0.025, "fur"],
      ["foot" + s, r["ankle" + s], r["toe" + s], 0.036 * l, 0.034 * (sp.bald ? 1.35 : l), 0.025, "pale"],
    );
    if (!sp.ears) v.push(["ear" + s, base, r["earB" + s], 0.027, 0.05, 0.022, "ear"], ["tip" + s, r["earB" + s], r["earC" + s], 0.05, 0.016, 0.02, "ear"]);
    else if (sp.ears === "point") v.push(["ear" + s, V(0.05 * k, 1.115, -0.012), V((0.062 + sp.ear * 0.18) * k, 1.115 + sp.ear * 0.8, -0.016), 0.046, 0.011, 0.018, "ear"]);
    else if (sp.ears === "round") v.push(["ear" + s, V((0.06 + sp.ear * 0.42) * k, 1.115 + sp.ear * 0.5, -0.014), V((0.062 + sp.ear * 0.5) * k, 1.12 + sp.ear * 0.55, -0.014), sp.ear * 0.92, sp.ear * 0.92, 0.014, "ear"]);
  }
  return v;
}

const skins = [];
function skin(kind) {
  if (skins[kind]) return skins[kind];
  const sp = SPECIES[kind], vols = volumes(sp).map(([bone, a, b, ra, rb, k, mat]) => ({ i: INDEX[bone], a, d: b.clone().sub(a), l2: b.distanceToSquared(a), ra, rb, k, mat, flat: mat === "ear" ? 0.5 : 1 }));
  const dist = (v, x, y, z) => {
    let px = x - v.a.x, py = y - v.a.y, pz = z - v.a.z;
    const t = clamp((px * v.d.x + py * v.d.y + pz * v.d.z) / v.l2, 0, 1);
    px -= v.d.x * t; py -= v.d.y * t; pz = (pz - v.d.z * t) / v.flat;
    return (Math.hypot(px, py, pz) - v.ra - (v.rb - v.ra) * t) * (v.flat < 1 ? 0.7 : 1);
  };
  const field = (x, y, z) => {
    let d = 9;
    for (const v of vols) {
      const e = dist(v, x, y, z), h = Math.max(0, v.k - Math.abs(d - e)) / v.k;
      d = Math.min(d, e) - h * h * v.k * 0.25;
    }
    return d;
  };
  // Surface nets over a 1.3 cm grid.
  const S = 0.013, X0 = -0.39, Y0 = -0.03, Z0 = -0.48, NX = 61, NY = sp.ears ? 104 : 120, NZ = 56, at = (i, j, k) => i + NX * (j + NY * k);
  const f = new Float32Array(NX * NY * NZ), id = new Int32Array(NX * NY * NZ).fill(-1), pos = [], idx = [];
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) f[at(i, j, k)] = field(X0 + i * S, Y0 + j * S, Z0 + k * S);
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    const edge = (a, b, c, d, e, g) => {
      const p = f[at(i + a, j + b, k + c)], q = f[at(i + d, j + e, k + g)];
      if (p < 0 === q < 0) return;
      const t = p / (p - q);
      n++; x += a + (d - a) * t; y += b + (e - b) * t; z += c + (g - c) * t;
    };
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) edge(0, u, v, 1, u, v), edge(u, 0, v, u, 1, v), edge(u, v, 0, u, v, 1);
    if (!n) continue;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(X0 + (i + x / n) * S, Y0 + (j + y / n) * S, Z0 + (k + z / n) * S);
  }
  for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const s = f[at(i, j, k)] < 0;
    const quad = (o, a, b, c, d) => {
      if (s === f[o] < 0) return;
      idx.push(...(s ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).map((q) => id[q]));
    };
    quad(at(i + 1, j, k), at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k));
    quad(at(i, j + 1, k), at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1));
    quad(at(i, j, k + 1), at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k));
  }
  const count = pos.length / 3, normal = [], si = [], sw = [], part = [];
  for (let n = 0; n < count; n++) {
    const x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2], e = 0.004;
    const g = V(field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)).normalize();
    normal.push(g.x, g.y, g.z);
    const best = new Map();
    let near = 9, mat = "fur";
    for (const v of vols) {
      const d = dist(v, x, y, z);
      if (d < near) (near = d), (mat = v.mat);
      best.set(v.i, Math.min(best.get(v.i) ?? 9, d));
    }
    const top = [...best].sort((a, b) => a[1] - b[1]).slice(0, 4), w = top.map(([, d]) => Math.exp(-(d - top[0][1]) / 0.017)), sum = w.reduce((a, b) => a + b);
    top.forEach(([i], q) => (si.push(i), sw.push(w[q] / sum)));
    if (mat === "ear") mat = g.z > 0.8 && y > (sp.ears ? 1.13 : 1.16) && y < 1.43 ? "inner" : "fur";
    if (mat === "pale" && z > 0.137 + (sp.snout || 0) * 0.93 && y > 1.0 - Math.max(0, sp.snout || 0) * 0.05 && !sp.bald) mat = "nose";
    // Clothing details painted onto the one skin: headband, wraps, a stitched front.
    if (!sp.paint && !sp.eyes && mat === "fur" && Math.abs(y - 1.092 + z * 0.12) < 0.017 && Math.abs(x) < 0.1 && near < 0.02 && best.get(INDEX.head) < 0.004) mat = "scarf";
    for (const q of ["L", "R"]) {
      if (mat === "fur" && best.get(INDEX["fore" + q]) < 0.004) mat = Math.sin((x * x + y) * 260) > -0.55 ? "wrap" : "belt";
      if (mat === "fur" && best.get(INDEX["shin" + q]) < 0.004 && y < 0.2) mat = Math.sin(y * 230) > -0.6 ? "wrap" : "belt";
    }
    if (mat === "vest" && z > 0.03 && Math.abs(x) < 0.011) mat = "belt";
    if (mat === "vest" && y < 0.665) mat = "trim";
    part.push(sp.paint ? sp.paint(x, y, z, mat) : mat);
  }
  return (skins[kind] = { pos, idx, normal, si, sw, part });
}

const COATS = [
  { fur: "#b98a5e", scarf: "#d8452e", vest: "#35566b" }, { fur: "#8d8f96", scarf: "#f0b429", vest: "#574a78" }, { fur: "#e4d6bd", scarf: "#2b8a8f", vest: "#8c4a34" }, { fur: "#6d5140", scarf: "#6fb04a", vest: "#40464d" },
  { fur: "#cf9f6f", scarf: "#8d5bc0", vest: "#3f6a4a" }, { fur: "#4c4a50", scarf: "#e57c2c", vest: "#75624a" }, { fur: "#d9c0a0", scarf: "#e06a94", vest: "#2f4a73" }, { fur: "#96704f", scarf: "#49a5dd", vest: "#7a3b45" },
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

// A soft rim of light on fur and cloth keeps the rabbit readable in deep shade.
const softly = (m) => {
  m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * (.05 + .55 * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.));"));
  return m;
};
const KEYS = ["hx", "hy", "hz", "pitch", "bend", "roll", "twist", "nod", "look", "flx", "fly", "flz", "frx", "fry", "frz", "hlx", "hly", "hlz", "hrx", "hry", "hrz", "fpl", "fpr", "ear"];

export class Rabbit {
  constructor(color = 0, kind = 0) {
    kind = SPECIES[kind] ? kind : 0;
    const sp = SPECIES[kind], s = skin(kind), c = { ...coat(color), fur: sp.furs[color % sp.furs.length] }, g = new THREE.BufferGeometry(), col = [];
    this.kind = kind; this.color = color;
    const tone = { fur: c.fur, ink: "#2a2528", white: "#f3ece0", dusk: new THREE.Color(c.fur).multiplyScalar(0.55), pale: sp.mitts && false ? sp.mitts : new THREE.Color(c.fur).lerp(new THREE.Color(sp.bald ? "#f0f0b8" : "#fff6e6"), 0.62), mitt: sp.mitts || "#fff", scarf: c.scarf, vest: c.vest, shirt: "#e8dcc2", pants: new THREE.Color(c.vest).multiplyScalar(0.55), inner: "#e0a093", nose: "#a8564e", belt: "#5a3a24", bag: "#8a5c35", wrap: "#d9c49c", trim: new THREE.Color(c.vest).lerp(new THREE.Color("#e8c46a"), 0.45) };
    const cache = Object.fromEntries(Object.entries(tone).map(([k, v]) => [k, new THREE.Color(v)]));
    s.part.forEach((p, i) => {
      if (sp.mitts && p === "pale" && s.pos[i * 3 + 1] < 0.95) p = "mitt";
      // Uneven dye and clumped fur, darker underneath
      const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2], k = 0.9 + 0.07 * Math.sin(x * 90 + y * 61) * Math.sin(y * 83 + z * 70) + 0.13 * s.normal[i * 3 + 1];
      col.push(cache[p].r * k, cache[p].g * k, cache[p].b * k);
    });
    g.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(s.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(s.si, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(s.sw, 4));
    g.setIndex(s.idx);
    this.root = new THREE.Group();
    this.bones = BONES.map(([n]) => Object.assign(new THREE.Bone(), { name: n }));
    this.mesh = new THREE.SkinnedMesh(g, softly(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh, ...this.bones);
    this.mesh.bind(new THREE.Skeleton(this.bones, BONES.map(([, a]) => new THREE.Matrix4().makeTranslation(-REST[a].x, -REST[a].y, -REST[a].z))), new THREE.Matrix4());
    const head = this.bones[INDEX.head], dark = new THREE.MeshStandardMaterial({ color: "#1c1512", roughness: 0.15 }), white = new THREE.MeshBasicMaterial({ color: "#fff" }), lid = new THREE.MeshStandardMaterial({ color: c.fur, roughness: 0.9 });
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
    const leaf = new THREE.SphereGeometry(0.62, 14, 6, 0, 7, 0, 1.1);
    leaf.scale(1, 0.42, 1.35);
    this.leaf = new THREE.Mesh(leaf, new THREE.MeshStandardMaterial({ color: "#6faa3c", side: THREE.DoubleSide, roughness: 0.7 }));
    this.leaf.castShadow = true;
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
      const mesh = new THREE.Mesh(geo, softly(new THREE.MeshStandardMaterial({ color: c.scarf, side: THREE.DoubleSide, roughness: 0.95 })));
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.root.add(mesh);
      return { mesh, k, L: k ? 0.042 : 0.054, p: Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 })) };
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
    this.leaf.position.set(0, 1.18, 0.05);
    this.leaf.rotation.set(0.12, 0, p.roll);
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
    this.put("tail", rel(qh, "hips", "tail", hips), qh.clone().multiply(rot(Math.sin(this.t * 2.2) * 0.06 - p.pitch * 0.3, Math.sin(this.t * 1.7) * 0.18 - p.twist * 1.6, 0)));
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
    this.mesh.geometry.dispose();
    this.tails.forEach((t) => t.mesh.geometry.dispose());
    this.root.removeFromParent();
  }
}
