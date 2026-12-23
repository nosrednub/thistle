// Hats, earned by playing. Kept in this browser; there is no account and nothing to buy.
import * as THREE from "three";
export const HATS = [
  { name: "None", need: 0 },
  { name: "Acorn cap", need: 1, of: "rounds", how: "Play a round" },
  { name: "Flower crown", need: 3, of: "charms", how: "Gather 3 charms" },
  { name: "Toadstool", need: 5, of: "found", how: "Find 5 hiders" },
  { name: "Leaf hood", need: 2, of: "won", how: "Win twice as a hider" },
  { name: "Star crown", need: 3, of: "daily", how: "Finish 3 different daily worlds" },
];
const KEY = "hs.stats";
export function stats() {
  try {
    return { rounds: 0, charms: 0, found: 0, won: 0, daily: 0, hat: 0, kind: 0, ...JSON.parse(localStorage[KEY] || "{}") };
  } catch {
    return { rounds: 0, charms: 0, found: 0, won: 0, daily: 0, hat: 0, kind: 0 };
  }
}
export const has = (i, s = stats()) => !HATS[i].of || s[HATS[i].of] >= HATS[i].need;
// Add to the tally. Returns the names of any hats that has just earned.
export function earn(more) {
  const a = stats(), b = { ...a };
  for (const [k, v] of Object.entries(more)) b[k] = (b[k] || 0) + v;
  try { localStorage[KEY] = JSON.stringify(b); } catch {}
  return HATS.filter((h, i) => !has(i, a) && has(i, b)).map((h) => h.name);
}
export function wear(i) {
  try { localStorage[KEY] = JSON.stringify({ ...stats(), hat: i }); } catch {}
}
const mat = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, ...more });
// Built around the crown of the head, between the ears.
export function hat(i) {
  const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  if (i === 1) {
    add(new THREE.SphereGeometry(0.105, 14, 7, 0, 7, 0, 1.45), mat("#7a5230")).scale.y = 0.75;
    add(new THREE.TorusGeometry(0.1, 0.018, 6, 18), mat("#5d3d23")).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.008, 0.014, 0.06, 6), mat("#5d3d23"), 0, 0.1, 0);
  } else if (i === 2) {
    add(new THREE.TorusGeometry(0.1, 0.012, 6, 20), mat("#5f8a3c")).rotation.x = Math.PI / 2;
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283; add(new THREE.IcosahedronGeometry(0.026, 0), mat(["#ffd76a", "#f59ab4", "#ffffff"][k % 3]), Math.cos(a) * 0.1, 0.012, Math.sin(a) * 0.1); }
  } else if (i === 3) {
    add(new THREE.SphereGeometry(0.13, 16, 8, 0, 7, 0, 1.5), mat("#c93a2e")).scale.y = 0.8;
    for (let k = 0; k < 7; k++) { const a = k * 2.4, e = 0.35 + (k % 3) * 0.35; add(new THREE.SphereGeometry(0.018, 7, 5), mat("#fdf6e6"), Math.cos(a) * Math.sin(e) * 0.128, Math.cos(e) * 0.104, Math.sin(a) * Math.sin(e) * 0.128); }
  } else if (i === 4) {
    for (let k = 0; k < 8; k++) { const q = add(new THREE.ConeGeometry(0.05, 0.17, 4), mat(k % 2 ? "#6f9a3a" : "#4f7d35"), 0, 0.02, 0); q.scale.z = 0.25; q.rotation.set(1.05, (k / 8) * 6.283, 0, "YXZ"); q.translateY(-0.07); }
  } else if (i === 5) {
    add(new THREE.CylinderGeometry(0.1, 0.09, 0.035, 18, 1, true), mat("#e9b949", { metalness: 0.6, roughness: 0.35 }), 0, 0.01, 0);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; add(new THREE.OctahedronGeometry(0.026), mat("#fff0b0", { emissive: "#ffc94a", emissiveIntensity: 1.6 }), Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1); }
  }
  return g;
}
export function become(kind) {
  try { localStorage[KEY] = JSON.stringify({ ...stats(), kind }); } catch {}
}
