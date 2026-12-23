// Every movement state side by side, frozen part-way through, for judging the silhouette.
import * as THREE from "three";
import { Rabbit } from "../client/rabbit.js";
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(1500, 900); r.shadowMap.enabled = true; document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color("#a9bcc0");
scene.add(new THREE.HemisphereLight("#dceaf5", "#75684f", 1.6));
const sun = new THREE.DirectionalLight("#fff0d5", 2.6); sun.position.set(3, 6, 5); sun.castShadow = true; sun.shadow.camera.left = -7; sun.shadow.camera.right = 7; sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
const turn = +(new URLSearchParams(location.search).get("yaw") ?? 0.9);
const list = [["idle", "ground", 0], ["walk", "ground", 1.6], ["run", "ground", 5.4], ["sprint", "ground", 8.4], ["crouch", "ground", 1.5, 1], ["rise", "air", 5, 0, 6], ["fall", "air", 5, 0, -9], ["climb", "climb", 0, 0, 2.2], ["slide", "slide", 8], ["glide", "glide", 9, 0, -2], ["zip", "zip", 3], ["swim", "swim", 3]];
const cam = new THREE.PerspectiveCamera(30, 1500 / 900, 0.1, 50); cam.position.set(0, 1.9, 11.5); cam.lookAt(0, 1.55, 0);
const flat = { ray: (x, y, z, dx, dy, dz) => (dy < -0.5 ? { x, y: 0, z, nx: 0, ny: 1, nz: 0 } : null) };
list.forEach(([name, mode, v, low, vy = 0], i) => {
  const b = new Rabbit(i, +(new URLSearchParams(location.search).get('kind') ?? i % 8)), s = { x: 0, y: 0, z: 0, yaw: turn, mode, h: low ? 0.72 : 1.25, nx: -Math.sin(turn), ny: 0, nz: -Math.cos(turn) };
  for (let f = 0; f < 97; f++) { s.x += Math.sin(turn) * v / 60; s.z += Math.cos(turn) * v / 60; s.y += vy / 60; b.update(s, 1 / 60, mode === "ground" ? { ...flat, ray: (x, y, z, ...d) => flat.ray(x, y, z, ...d) } : null); }
  const cx = (i % 6) * 1.55 - 3.9, cy = i < 6 ? 1.75 : 0;
  b.root.position.set(cx, cy, 0); scene.add(b.root);
  const g = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.04, 32), new THREE.MeshStandardMaterial({ color: "#7f9a62" })); g.position.set(cx, cy - 0.02, 0); g.receiveShadow = true; scene.add(g);
});
r.render(scene, cam); document.title = "ready";
