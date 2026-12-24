// A contact sheet: one row for each character, frames across one cycle.
// ?state=run,climb (see states.js) &kind=3 (or all) &n=8 frames &view=side|front|three|back|top &span=0.5 seconds, or one stride if left out
// &live=1 plays it instead. Everything steps at 1/60, so the same address always gives nearly the same sheet.
import * as THREE from "three";
import { Rabbit, SPECIES } from "../client/rabbit.js";
import { bakeSkins } from "../client/surface.js";
import { play, STATES, STEP } from "./states.js";
const q = new URLSearchParams(location.search), names = (q.get("state") || "run").split(",").filter((n) => STATES[n]), kinds = q.has("kind") && q.get("kind") !== "all" ? q.get("kind").split(",").map(Number) : [0, 1, 2, 3, 4, 5, 6, 7], n = +(q.get("n") || 8), view = q.get("view") || "side", live = q.has("live");
const cw = +(q.get("w") || 210), ch = +(q.get("h") || 170), W = cw * n, H = ch * kinds.length * names.length;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.setScissorTest(true); r.shadowMap.enabled = true; document.body.append(r.domElement); bakeSkins(r, 512);
const scene = new THREE.Scene(); scene.background = new THREE.Color("#a9bcc0"); scene.add(new THREE.HemisphereLight("#dceaf5", "#75684f", 1.7));
const sun = new THREE.DirectionalLight("#fff0d5", 2.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); scene.add(sun, sun.target); for (const k of ["left", "bottom"]) sun.shadow.camera[k] = -2.2; for (const k of ["right", "top"]) sun.shadow.camera[k] = 2.2;
const board = new THREE.MeshStandardMaterial({ color: "#7f9a62", side: THREE.DoubleSide }); { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#dde5d5"; g.fillRect(0, 0, 32, 32); g.fillRect(32, 32, 32, 32); board.map = new THREE.CanvasTexture(c); board.map.wrapS = board.map.wrapT = THREE.RepeatWrapping; board.map.repeat.set(200, 200); }
const cam = new THREE.PerspectiveCamera(19, cw / ch, 0.1, 60), DIR = { side: [-1, 0.12, 0], left: [1, 0.12, 0], front: [0, 0.15, 1], back: [0, 0.2, -1], three: [-0.75, 0.35, 0.8], top: [0.01, 1, 0], far: [-0.75, 0.3, 0.8] }[view] || [-1, 0.12, 0];
const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 60, 8), new THREE.MeshStandardMaterial({ color: "#6b5a35" }));
const rows = names.flatMap((name) => kinds.map((kind) => {
  const st = STATES[name], b = new Rabbit(+(q.get("color") || 0), kind), a = play(name, kind), g = new THREE.Group(), z = b.size; b.nap = true; b.move.t = 3; scene.add(b.root, g); b.root.visible = g.visible = false;
  for (const [i, [x, y, zz, nx, ny, nz, from]] of a.col.planes.entries()) { if (from) { const m = new THREE.Mesh(new THREE.BoxGeometry(3, y, 2), new THREE.MeshStandardMaterial({ color: "#8a7a60" })); m.position.set(0, y / 2, from + 1); m.receiveShadow = true; g.add(m); continue; } if (st.mode === "swim" || st.mode === "zip" || (i && view !== "side")) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(i ? 3 : 100, 100), i ? new THREE.MeshStandardMaterial({ color: "#8a7a60", side: THREE.DoubleSide, transparent: true, opacity: 0.5 }) : board); m.position.set(x, y, zz); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, ny, nz)); m.receiveShadow = true; g.add(m); }
  if (st.mode === "zip") { const m = rope.clone(); if (!st.steep) (m.rotation.x = Math.PI / 2), (m.position.y = 1.6); g.add(m); }
  if (st.mode === "swim") { const m = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshStandardMaterial({ color: "#3b6f86", transparent: true, opacity: 0.45, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = 0.86; g.add(m); }
  return { b, a, g, z, st, name };
}));
const tick = (o) => { const s = o.a.next(); o.b.update(s, STEP, o.st.mode === "air" ? null : o.a.col); };
function shoot(o, x, y) {
  const s = o.a.s, st = o.st, z = view === "far" ? 5 : q.has("true") ? 1 : Math.pow(o.z, 0.85), tall = s.h < 1 ? 0.35 : st.mode === "zip" && !st.steep ? 0.9 : st.mode === "climb" ? 0.62 : 0.55, up = st.mode === "climb" ? 0.62 : st.mode === "zip" && !st.steep ? 1.6 - 0.55 * o.z : st.mode === "swim" ? 0.8 : tall * o.z;
  const wall = st.mode === "climb"; cam.position.set(s.x + DIR[0] * 4.3 * z, s.y + up + (wall && !DIR[2] ? 0 : DIR[1]) * 4.3 * z, s.z + DIR[2] * (wall ? -4.3 : 4.3) * z); cam.lookAt(s.x, s.y + up, s.z); sun.position.set(s.x - 2, s.y + 5, s.z + (wall ? -3 : 3)); sun.target.position.set(s.x, s.y, s.z); sun.target.updateMatrixWorld();
  for (const e of rows) e.b.root.visible = e.g.visible = e === o; r.setViewport(x, y, cw, ch); r.setScissor(x, y, cw, ch); r.render(scene, cam);
}
const span = (o) => (q.has("span") ? +q.get("span") : o.st.span || Math.min(1.6, 1 / Math.max(0.2, o.rate || 1)));
for (const o of rows) { while (o.a.t < -STEP / 2) tick(o); // one full stride, measured
  if (!o.st.span && !q.has("span")) { const p0 = o.b.move.phase; let f = 0, last = p0, sum = 0; const probe = play(o.name, o.b.kind); for (; f < 120 && sum < 1; f++) { tick(o); let d = o.b.move.phase - last; if (d < -0.5) d += 1; sum += d; last = o.b.move.phase; } o.rate = 1 / (f * STEP); } }
if (live) { const go = () => { rows.forEach((o, i) => { tick(o); shoot(o, 0, H - (i + 1) * ch); }); requestAnimationFrame(go); }; go(); }
else rows.forEach((o, i) => { const T = span(o), t0 = o.a.t; for (let c = 0; c < n; c++) { while (o.a.t < t0 + (T * c) / n - 1e-6) tick(o); shoot(o, c * cw, H - (i + 1) * ch); } });
window.rows = rows; window.kinds = SPECIES.map((s) => s.name); document.title = "ready";
