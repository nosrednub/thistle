// Turns a generated world into a scene. Everything solid is drawn from the same triangles
// the controller collides with; leaves, grass, light and water are painted on top.
import * as THREE from "three";
import { stream, propMesh, RADIUS } from "../shared/world.js";
import { grain, spray } from "./paint.js";

const wind = { value: 0 }, cutAt = { value: new THREE.Vector4() }, cutFeet = { value: 0 }, touch = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) };
const stoneC = { value: new THREE.Color() }, mossC = { value: new THREE.Color() }, sunDir = { value: new THREE.Vector3(10, 26, -7).normalize() }, sunC = { value: new THREE.Color() };
const shared = { wind, cutAt, cutFeet, touch, mossC, stoneC, sunDir, sunC };

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;
// Whatever stands between the camera and the rabbit is opened up, like lifting the lid of a
// doll's house, so you can always see yourself. The floor you stand on is never cut.
const CUT = `
  uniform vec4 cutAt; uniform float cutFeet;
  void cutaway(vec3 w, float least) {
    float open = max(cutAt.w * 2.3, least);
    if (open < .05) return;
    vec3 a = cutAt.xyz - cameraPosition; float len = length(a); a /= len;
    vec3 d = w - cameraPosition; float t = dot(d, a);
    if (t > len - .5 || (least == 0. && w.y < cutFeet + .15 && cameraPosition.y > cutFeet)) return;
    float grit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
    if (length(d - a * t) / max(t, .05) * len < open - .5 * grit) discard;
  }`;
// Surface detail is drawn in world space, so masonry, planks and grain keep one scale
// everywhere. That scale is what lets you judge a jump or a climb by eye.
const ACROSS = "(abs(wn.x) > abs(wn.z) ? wp.z : wp.x)";
const SURFACE = {
  stone: { map: "rock", at: "wp * .37", moss: 0.7, bump: 0.9, grit: 0.55, detail: `float row = floor(wp.y / .42), across = ${ACROSS} / .85 + mod(row, 2.) * .5 + .12 * n2(wp.xz * 1.7);
    vec2 cell = vec2(fract(across), fract(wp.y / .42)); vec2 e = min(cell, 1. - cell) * vec2(.85, .42) + (tex.r - .5) * .03;
    float gap = 1. - smoothstep(.004, .045, min(e.x, e.y));
    shade = mix(.9 + .2 * n2(wp.xz * 2.), (.8 + .36 * hash(vec2(floor(across), row))) * (1. - .55 * gap), step(abs(wn.y), .5));` },
  rock: { map: "rock", at: "wp * .3", moss: 1, bump: 1.3, detail: "shade = .78 + .4 * n2(wp.xz * .9 + wp.y * .7);" },
  bark: { map: "bark", at: "wp * vec3(.42, .16, .42)", moss: 0.55, bump: 1.7, detail: "shade = .85 + .3 * n2(vec2(wp.x + wp.z, wp.y * .5)); shade *= .72 + .28 * smoothstep(-.4, 2.2, wp.y - n2(wp.xz) * .5 + 1.);" },
  wood: { map: "bark", at: "wp.yzx * vec3(.8, .8, .8)", moss: 0.12, bump: 0.8, detail: `float pl = fract((abs(wn.y) > .5 ? wp.x + wp.z * .02 : ${ACROSS}) / .31); shade = (.86 + .3 * hash(vec2(floor((abs(wn.y) > .5 ? wp.x + wp.z * .02 : ${ACROSS}) / .31), 3.))) * (1. - .5 * (1. - smoothstep(.0, .07, min(pl, 1. - pl))));` },
  roof: { map: "bark", at: "wp * .6", moss: 0.8, bump: 1, detail: `float rr = fract(wp.y / .24); shade = (.74 + .44 * hash(floor(vec2(${ACROSS} / .4 + mod(floor(wp.y / .24), 2.) * .5, wp.y / .24)))) * (.55 + .45 * smoothstep(0., .3, rr));` },
  tile: { map: "rock", at: "wp * .5", moss: 0, bump: 0.2, rough: 0.22, detail: "vec2 q = fract(vec2(wp.x + wp.z, wp.y) / .35); shade = 1.1 - .4 * (1. - smoothstep(.02, .06, min(min(q.x, q.y), min(1. - q.x, 1. - q.y))));" },
  ground: { map: "earth", at: "wp * .33", moss: 0, bump: 0.8, detail: `shade = .72 + .36 * n2(wp.xz * .8) + .16 * n2(wp.xz * 5.);
    // Slopes break into bare, layered rock; flat ground keeps its turf and soil.
    float bare = smoothstep(.84, .7, normalize(wn).y + (n2(wp.xz * 1.7 + wp.y) - .5) * .22);
    vec3 rk = (texture2D(tex1, wp.zy * .23).rgb * bw.x + texture2D(tex1, wp.xz * .23).rgb * bw.y + texture2D(tex1, wp.xy * .23).rgb * bw.z);
    float strata = .72 + .38 * n2(vec2(wp.y * 1.9 + n2(wp.xz * .5) * 2., 3.)) + .2 * n2(wp.xz * .8 + wp.y);
    vec3 cliff = stoneC * rk * 1.35 * strata; cliff = mix(cliff, mossC * (.35 + .5 * rk.r), smoothstep(.5, .75, n2(vec2(wp.x + wp.z, wp.y * .35) * .55) + (normalize(wn).y - .4) * .5) * .8);
    diffuseColor.rgb = mix(diffuseColor.rgb, cliff / max(tex * shade, vec3(.05)), bare);` },
  prop: { map: "bark", at: "wp * .7", moss: 0, bump: 0.6, detail: "" },
  cap: { map: "earth", at: "wp * .8", moss: 0, bump: 0.25, rough: 0.55, glow: 0.07, grit: 0.4, detail: `vec2 cg = wp.xz * 2.3, ci = floor(cg); vec2 cc = ci + .3 + .4 * vec2(hash(ci), hash(ci + 7.)); float dot1 = 1. - smoothstep(.16, .2, length(cg - cc) - .16 * (hash(ci + 3.) - .4)); if (diffuseColor.r > diffuseColor.g * 1.5 || diffuseColor.b > diffuseColor.r * 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .88, .68), dot1 * step(.2, wn.y) * step(.35, hash(ci + 11.)));` },
  glow: { map: "rock", at: "wp * .5", moss: 0, bump: 0, glow: 1.5, detail: "" },
  crystal: { map: "rock", at: "wp * .9", moss: 0, bump: 0.1, rough: 0.12, glow: 0.75, detail: "shade = .8 + .5 * n2(wp.xy * 3. + wp.z);" },
};
const link = (s) => Object.assign(s.uniforms, shared);
function surface(kind, cut = true) {
  const k = SURFACE[kind] || SURFACE.wood, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k.rough ?? 0.96 }), tex = { value: grain(k.map) };
  mat.onBeforeCompile = (s) => {
    link(s);
    s.uniforms.tex0 = tex;
    s.uniforms.tex1 = { value: grain("rock") };
    s.vertexShader = "varying vec3 wp, wn;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n wp = (modelMatrix * vec4(transformed, 1.)).xyz; wn = mat3(modelMatrix) * normal;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>");
    s.fragmentShader = `varying vec3 wp, wn; uniform sampler2D tex0, tex1; uniform vec3 mossC, stoneC; float relief = 0.;${NOISE}${CUT}
      ` + s.fragmentShader.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${cut ? "cutaway(wp, 0.);" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 at = ${k.at}, bw = pow(abs(normalize(wn)), vec3(4.)); bw /= bw.x + bw.y + bw.z;
        vec3 tex = (texture2D(tex0, at.zy).rgb * bw.x + texture2D(tex0, at.xz).rgb * bw.y + texture2D(tex0, at.xy).rgb * bw.z) * 1.65; tex = mix(vec3(.95), tex, ${(k.grit ?? 1).toFixed(2)});
        float shade = 1.; ${k.detail}
        relief = tex.r * .09 + shade * .1;
        diffuseColor.rgb *= tex * shade;
        float moss = smoothstep(.42, .86, wn.y + (n2(wp.xz * 1.1 + wp.y * .3) - .5) * 1.1) * ${k.moss.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, mossC * (.35 + .75 * tex.r) * (.7 + .6 * n2(wp.xz * 7.)), moss);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)); vec2 dh = vec2(dFdx(relief), dFdy(relief)) * ${(k.bump * 4).toFixed(2)};
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (clamp(dh.x, -.7, .7) * r1 + clamp(dh.y, -.7, .7) * r2)); }`)
      .replace("#include <emissivemap_fragment>", k.glow ? `totalEmissiveRadiance += diffuseColor.rgb * ${k.glow.toFixed(2)};` : "#include <emissivemap_fragment>");
  };
  mat.customProgramCacheKey = () => "s" + kind + cut;
  return mat;
}
// Corners sharper than about 50 degrees stay crisp; everything rounder is smoothed.
function shape({ pos, col }, crease = 0.62) {
  const g = new THREE.BufferGeometry(), n = pos.length / 9, face = new Float32Array(n * 3), normal = new Float32Array(pos.length), near = new Map();
  for (let i = 0; i < n; i++) {
    const p = i * 9, ux = pos[p + 3] - pos[p], uy = pos[p + 4] - pos[p + 1], uz = pos[p + 5] - pos[p + 2], vx = pos[p + 6] - pos[p], vy = pos[p + 7] - pos[p + 1], vz = pos[p + 8] - pos[p + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    face[i * 3] = x / l; face[i * 3 + 1] = y / l; face[i * 3 + 2] = z / l;
  }
  const key = (i) => (Math.round(pos[i] * 100) + 9000) * 324000000 + (Math.round(pos[i + 1] * 100) + 9000) * 18000 + Math.round(pos[i + 2] * 100) + 9000;
  for (let v = 0; v < n * 3; v++) {
    const k = key(v * 3), a = near.get(k);
    a ? a.push((v / 3) | 0) : near.set(k, [(v / 3) | 0]);
  }
  for (let v = 0; v < n * 3; v++) {
    const f = ((v / 3) | 0) * 3, a = face[f], b = face[f + 1], c = face[f + 2];
    let x = 0, y = 0, z = 0;
    for (const o of near.get(key(v * 3))) {
      const q = o * 3;
      if (a * face[q] + b * face[q + 1] + c * face[q + 2] > crease) (x += face[q]), (y += face[q + 1]), (z += face[q + 2]);
    }
    const l = Math.hypot(x, y, z) || 1;
    normal[v * 3] = x / l; normal[v * 3 + 1] = y / l; normal[v * 3 + 2] = z / l;
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// ---- Leaves, ferns and grass: painted cards that sway, part around bodies, and glow
// when the sun is behind them. ---------------------------------------------------------
function cards(kind, list, { cast = true, bend = 1 } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1, 1, kind === "leaves" ? 1 : 2), n = list.length, normals = new Float32Array(n * 3), o = new THREE.Object3D();
  if (kind !== "leaves") {
    geo.translate(0, 0.5, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getY(i) ** 2 * (kind === "fern" ? -0.32 : 0.12));
    if (kind === "grass") {
      const a = geo.toNonIndexed(), b = a.clone().rotateY(1.7), all = (k) => new THREE.Float32BufferAttribute([...a.attributes[k].array, ...b.attributes[k].array], a.attributes[k].itemSize);
      geo.deleteAttribute("normal");
      geo.setIndex(null);
      for (const k of ["position", "normal", "uv"]) geo.setAttribute(k, all(k));
    }
  }
  const mat = new THREE.MeshStandardMaterial({ map: spray(kind), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 1, alphaToCoverage: true });
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = "attribute vec3 lean; varying vec3 vLean, wp; varying float tall; uniform float wind; uniform vec4 touch[4];\n" + s.vertexShader.replace("#include <project_vertex>", `
      vec4 w = modelMatrix * instanceMatrix * vec4(transformed, 1.); vec3 root = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
      tall = ${kind === "leaves" ? "1." : "uv.y"};
      float gust = sin(wind * 1.6 + root.x * .5 + root.z * .4) + .5 * sin(wind * 3.7 + root.x * 1.9 + root.y);
      w.xz += vec2(gust, cos(wind * 1.2 + root.z * .6)) * ${kind === "leaves" ? ".035" : ".07"} * tall * tall;
      for (int i = 0; i < 4; i++) {
        vec3 d = root - touch[i].xyz; float q = length(d.xz), near = (1. - smoothstep(.15, ${kind === "leaves" ? "1.5" : ".95"}, q)) * (1. - smoothstep(.6, 1.7, abs(d.y - .3)));
        w.xz += d.xz / max(q, .05) * near * ${kind === "leaves" ? ".16 * (1. + touch[i].w)" : ".34"} * tall * ${bend.toFixed(2)};
        w.y -= near * ${kind === "leaves" ? "0." : ".16"} * tall * tall;
        w.x += near * touch[i].w * .05 * sin(wind * 31. + root.x * 9.) * tall;
      }
      wp = w.xyz; vLean = lean; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = `varying vec3 vLean, wp; varying float tall; uniform vec3 sunDir, sunC;${CUT}
      ` + s.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 1.25);")
      .replace("#include <color_fragment>", `#include <color_fragment>\n diffuseColor.rgb *= ${kind === "leaves" ? "1.5" : "mix(.5, 1.6, tall)"};`)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize((viewMatrix * vec4(vLean, 0.)).xyz), nonPerturbedNormal = normal;")
      .replace("#include <emissivemap_fragment>", "float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * sunC * (.035 + .3 * back);");
  };
  mat.customProgramCacheKey = () => "card" + kind + bend;
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
  list.forEach((c, i) => {
    o.position.set(c.x, c.y, c.z);
    o.rotation.set(c.rx || 0, c.ry, c.rz || 0, "YXZ");
    o.scale.set(c.w, c.h, c.w);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, c.c);
    normals.set(c.n || [0, 1, 0], i * 3);
  });
  mesh.count = n;
  geo.setAttribute("lean", new THREE.InstancedBufferAttribute(normals, 3));
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
function foliage(puffs, r) {
  const leaves = [], ferns = [], reeds = [];
  for (const p of puffs) {
    const c = new THREE.Color(...p.c), shade = () => c.clone().multiplyScalar(0.72 + r.next() * 0.5);
    if (p.kind === "fern" || p.kind === "reed") {
      const n = p.kind === "fern" ? 9 : 4;
      for (let i = 0; i < n; i++) (p.kind === "fern" ? ferns : reeds).push({ x: p.x, y: p.y - 0.1, z: p.z, ry: (i / n) * 6.28 + r.next(), rx: p.kind === "fern" ? -0.45 - r.next() * 0.55 : -0.1, w: p.r * 0.95, h: p.r * (1.3 + r.next() * 0.5), c: shade() });
      continue;
    }
    const ivy = p.kind === "ivy", n = ivy ? 5 : Math.round(8 + p.r * 7);
    for (let i = 0; i < n; i++) {
      const u = r.next() * 2 - 1, a = r.next() * 6.283, q = Math.sqrt(1 - u * u), d = p.r * (ivy ? 0.5 : 0.35 + 0.6 * Math.sqrt(r.next())), nx = Math.cos(a) * q, nz = Math.sin(a) * q, size = ivy ? 0.42 + r.next() * 0.3 : 0.55 + p.r * (0.48 + r.next() * 0.25);
      leaves.push({ x: p.x + nx * d, y: p.y + u * d * 0.72, z: p.z + nz * d, rx: r.next() * 6.28, ry: r.next() * 6.28, rz: r.next() * 6.28, w: size, h: size, n: [nx * 0.75, 0.55 + u * 0.75, nz * 0.75], c: shade().multiplyScalar(0.78 + 0.3 * (u * 0.5 + 0.5)) });
    }
  }
  return { leaves, ferns, reeds };
}

const ribbon = (uniforms, fragment, extra = {}) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, ...uniforms }, ...extra,
  vertexShader: "attribute float deep; varying float d; varying vec3 wp; varying vec2 v; void main() { d = deep; v = uv; wp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `varying float d; varying vec3 wp; varying vec2 v; uniform float wind; uniform vec3 sunDir, sunC, low, high, fogC, tone;${NOISE}${CUT}${fragment}`,
});
function waters(w, uniforms) {
  const g = new THREE.Group(), pos = [], deep = [], S = 1;
  if (w.waterY < -50) return g;
  const E = RADIUS + 4, at = (i, j) => [i * S, j * S], ok = (x, z) => (w.course(x, z) < 9 || Math.hypot(x - (w.pond?.x ?? 999), z - (w.pond?.z ?? 999)) < w.pond?.r + 2.5) && w.height(x, z) < w.waterY + 0.7;
  for (let i = -E; i < E; i++) for (let j = -E; j < E; j++) {
    const q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
    if (Math.hypot(i, j) > E || !q.some(([x, z]) => ok(x, z))) continue;
    for (const k of [0, 1, 2, 0, 2, 3]) (pos.push(q[k][0], w.waterY, q[k][1]), deep.push(w.waterY - w.height(...q[k])));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("deep", new THREE.Float32BufferAttribute(deep, 1));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const lake = new THREE.Mesh(geo, ribbon(uniforms, `
    float h(vec2 p) { return n2(p * 1.1 + wind * .35) + .6 * n2(p * 2.7 - wind * vec2(.5, .3)) + .25 * n2(p * 6.1 + wind); }
    void main() {
      if (d < -.35) discard;
      vec2 p = wp.xz; float e = .12, a = h(p); vec3 n = normalize(vec3(a - h(p + vec2(e, 0.)), .75, a - h(p + vec2(0., e))));
      vec3 v = normalize(cameraPosition - wp), ref = reflect(-v, n); float f = .06 + .94 * pow(1. - max(dot(n, v), 0.), 4.);
      vec3 col = mix(tone * 1.25, tone * .28, smoothstep(0., 1.6, d));
      col = mix(col, mix(low, high, pow(max(ref.y, 0.), .6)), f * .8);
      col += sunC * pow(max(dot(ref, sunDir), 0.), 180.) * 5.;
      float foam = smoothstep(.34, .0, d + (n2(p * 3. + wind * .3) - .5) * .3) * (.45 + .55 * n2(p * 9. - wind * .6));
      col = mix(col, vec3(1.) * (.3 + .5 * low), foam * .75);
      gl_FragColor = vec4(col, mix(.62, .95, max(smoothstep(0., 1.5, d), f)));
    }`));
  lake.renderOrder = 1;
  g.add(lake);
  // A river has to come from somewhere: falls pour down the rim where it enters and leaves.
  if (w.land === "river") {
    const best = [];
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * 6.2832, c = w.course(Math.cos(a) * (RADIUS + 2), Math.sin(a) * (RADIUS + 2));
      best.push([c, a]);
    }
    best.sort((a, b) => a[0] - b[0]);
    const first = best[0][1], second = best.find(([, a]) => Math.cos(a - first) < 0.6)?.[1];
    for (const a of [first, second]) {
      if (a === undefined) continue;
      const p = [], uv = [], dx = Math.cos(a), dz = Math.sin(a), N = 26, row = (i) => {
        const d = RADIUS - 1.6 + (i / N) * 9, x = dx * d, z = dz * d;
        return [-1, 1].map((k) => [x - dz * k * (2.7 - i * 0.03), Math.max(w.waterY + 0.05, w.height(x, z) + 0.45), z + dx * k * (2.7 - i * 0.03)]);
      };
      for (let i = 0; i < N; i++) {
        const [q, s] = row(i), [t, u] = row(i + 1);
        for (const [c, m, n] of [[q, 0, i], [s, 1, i], [u, 1, i + 1], [q, 0, i], [u, 1, i + 1], [t, 0, i + 1]]) (p.push(...c), uv.push(m, c[1] * 0.5 + n * 0.12));
      }
      const fg = new THREE.BufferGeometry();
      fg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      fg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      fg.setAttribute("deep", new THREE.Float32BufferAttribute(new Float32Array(p.length / 3), 1));
      const fall = new THREE.Mesh(fg, ribbon(uniforms, `
        void main() {
          float s = n2(vec2(v.x * 26., v.y * 1.6 + wind * 2.6)) * .6 + n2(vec2(v.x * 60., v.y * 3. + wind * 4.1)) * .5;
          float side = smoothstep(0., .16, v.x + (s - .5) * .16) * smoothstep(1., .84, v.x + (s - .5) * .16);
          vec3 col = mix(tone * .9, vec3(.75, .9, .95) * (.4 + .7 * low), smoothstep(.3, .85, s));
          gl_FragColor = vec4(col, side * (.6 + .4 * s));
        }`));
      fall.renderOrder = 2;
      g.add(fall);
    }
  }
  return g;
}

// Additive points: halos round lanterns and crystals, fireflies, drifting leaves.
const dots = (attrs, uniforms, vertex, fragment, blending = THREE.AdditiveBlending) => {
  const g = new THREE.BufferGeometry();
  for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { ...shared, ...uniforms }, vertexShader: `uniform float wind, px; varying vec4 c; attribute vec4 tint; ${vertex}`, fragmentShader: `varying vec4 c; ${fragment}` }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
};
const px = { value: 800 }, focusAt = { value: new THREE.Vector3() };
const SOFT = "void main() { float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(c.rgb * (a * a * .55 + pow(a, 9.) * 1.6), 1.) * c.a; }";

export function buildWorld(w) {
  const g = new THREE.Group(), r = stream(w.seed, "decor"), t = w.mood, night = !!t.night;
  const low = new THREE.Color(t.sky[1]), high = new THREE.Color(t.sky[0]);
  mossC.value.set(t.grass).offsetHSL(0, -0.1, 0).multiplyScalar(0.62);
  stoneC.value.set(t.stone).multiplyScalar(0.8);
  for (const [name, m] of Object.entries(w.mats)) {
    const mesh = new THREE.Mesh(shape(m, name === "ground" ? -1 : name === "rock" ? 0.3 : name === "crystal" ? 0.9 : 0.62), surface(name, name !== "ground"));
    mesh.castShadow = name !== "ground" && name !== "rope";
    mesh.receiveShadow = true;
    mesh.name = name;
    g.add(mesh);
  }
  const puffs = [...w.foliage], leafC = t.leaf.map((h) => new THREE.Color(h));
  // Old giants crowd the rim, so the world feels like a clearing in something much larger.
  const trunk = new THREE.CylinderGeometry(0.55, 1.25, 1, 11, 4), N = 38, giants = new THREE.InstancedMesh(trunk, new THREE.MeshStandardMaterial({ map: grain("bark"), color: new THREE.Color(night ? 0x4d4a55 : 0x7a5b42), roughness: 1 }), N), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283 + r.range(-0.06, 0.06), d = RADIUS + r.range(4.6, 9), x = Math.cos(a) * d, z = Math.sin(a) * d, y = w.height(x, z) - 5, h = r.range(16, 24), c = r.pick(leafC);
    o.position.set(x, y + h / 2, z);
    o.rotation.set(r.range(-0.06, 0.06), r.next() * 6, r.range(-0.06, 0.06));
    o.scale.set(r.range(0.8, 1.4), h, r.range(0.8, 1.4));
    o.updateMatrix();
    giants.setMatrixAt(i, o.matrix);
    for (let q = 0; q < 7; q++) puffs.push({ x: x + r.range(-3.6, 3.6), y: y + h + r.range(-4.5, 2), z: z + r.range(-3.6, 3.6), r: r.range(2.4, 3.6), c: c.clone().multiplyScalar(r.range(0.7, 1.05)).toArray(), kind: "leaf" });
  }
  g.add(giants);
  for (let i = 0; i < 230; i++) {
    const a = r.next() * 6.283, d = RADIUS + r.range(0.8, 4.4), x = Math.cos(a) * d, z = Math.sin(a) * d, big = i % 4 === 0;
    puffs.push({ x, y: w.height(x, z) + 0.15, z, r: big ? r.range(0.9, 1.6) : r.range(0.5, 0.9), c: (big ? r.pick(leafC).clone() : new THREE.Color(t.grass)).multiplyScalar(r.range(0.6, 1)).toArray(), kind: big ? "leaf" : i % 4 === 1 ? "fern" : "ivy" });
  }
  const { leaves, ferns, reeds } = foliage(puffs, r);
  g.add(cards("leaves", leaves));

  // Undergrowth, thinner on worn paths and slopes, never where something solid stands
  const tufts = [], base = new THREE.Color(t.grass).offsetHSL(0, -0.1, -0.04), flowers = [], litter = [], open = (x, z) => {
    const y = w.height(x, z);
    if (w.water(x, z) > y - 0.1) return null;
    const hit = w.col.ray(x, y + 1.1, z, 0, -1, 0, 1.6);
    return hit && Math.abs(hit.y - y) < 0.1 && hit.ny > 0.72 ? hit.y : null;
  };
  for (let i = 0; i < 36000 && tufts.length < 13000; i++) {
    const a = r.next() * 6.283, d = Math.sqrt(r.next()) * (RADIUS + 2), x = Math.cos(a) * d, z = Math.sin(a) * d, path = w.trail(x, z);
    if (path > 0.4 + r.next() * 0.3) continue;
    const y = open(x, z);
    if (y === null) continue;
    const s = (0.34 + r.next() ** 2 * 0.55) * (1 - path * 0.8);
    tufts.push({ x, y: y - 0.03, z, ry: r.next() * 6.28, w: s * 1.25, h: s, c: base.clone().offsetHSL((r.next() - 0.5) * 0.05, 0, (r.next() - 0.4) * 0.07) });
    if (i % 31 === 0) for (let q = 0; q < 6; q++) ferns.push({ x, y: y - 0.05, z, ry: q * 1.05 + r.next(), rx: -0.5 - r.next() * 0.5, w: 0.7, h: 0.95 + r.next() * 0.4, c: base.clone().offsetHSL(0.02, 0.02, -0.03) });
    if (i % 23 === 0) {
      const c = new THREE.Color(r.pick(night ? [0x8ff4ff, 0xc9a6ff, 0x9affc8] : [0xffffff, 0xffd76a, 0xf59ab4, 0xb7a4f0]));
      for (let q = 0; q < 6; q++) {
        const fx = x + r.range(-0.7, 0.7), fz = z + r.range(-0.7, 0.7), fy = open(fx, fz);
        if (fy !== null) flowers.push([fx, fy, fz, 0.7 + r.next() * 0.6, c]);
      }
    }
  }
  g.add(cards("grass", [...tufts, ...reeds.map((q) => ({ ...q, h: q.h * 1.1 }))], { cast: false }), cards("fern", ferns, { cast: false }));
  const petal = [], pc = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283, b = a + 0.5, c = a - 0.5;
    petal.push(0, 0.3, 0, Math.cos(c) * 0.055, 0.32, Math.sin(c) * 0.055, Math.cos(a) * 0.1, 0.335, Math.sin(a) * 0.1, 0, 0.3, 0, Math.cos(a) * 0.1, 0.335, Math.sin(a) * 0.1, Math.cos(b) * 0.055, 0.32, Math.sin(b) * 0.055);
  }
  petal.push(-0.008, 0, 0, 0.008, 0, 0, 0, 0.31, 0);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.Float32BufferAttribute(petal, 3));
  pg.setAttribute("normal", new THREE.Float32BufferAttribute(petal.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const bloom = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, emissive: "#ffffff", emissiveIntensity: night ? 0.16 : 0.05 }), Math.max(1, flowers.length));
  flowers.forEach(([x, y, z, s, c], i) => (o.position.set(x, y, z), o.rotation.set(0.2, i, 0), o.scale.setScalar(s), o.updateMatrix(), bloom.setMatrixAt(i, o.matrix), bloom.setColorAt(i, c)));
  bloom.count = flowers.length;
  // Fallen leaves gather under the trees that dropped them
  const trees = w.sites.filter((s) => s.kind === "tree");
  for (let i = 0; i < 3200; i++) {
    const s = i % 3 && trees.length ? r.pick(trees) : null, a = r.next() * 6.283, d = Math.sqrt(r.next()) * (s ? 10 : RADIUS), x = (s?.x || 0) + Math.cos(a) * d, z = (s?.z || 0) + Math.sin(a) * d;
    if (Math.hypot(x, z) > RADIUS) continue;
    const y = open(x, z);
    if (y !== null) litter.push([x, y + 0.025, z, r.range(0.09, 0.19), r.pick(leafC)]);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -1, -0.5, 0.12, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, 0.5, 0.12, 0], 3));
  lg.computeVertexNormals();
  const fallen = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), Math.max(1, litter.length));
  litter.forEach(([x, y, z, s, c], i) => (o.position.set(x, y, z), o.rotation.set((i % 7) * 0.08 - 0.24, i * 2.4, (i % 5) * 0.1 - 0.2), o.scale.setScalar(s), o.updateMatrix(), fallen.setMatrixAt(i, o.matrix), fallen.setColorAt(i, c)));
  fallen.count = litter.length;
  bloom.receiveShadow = fallen.receiveShadow = true;
  g.add(bloom, fallen);

  g.add(waters(w, { low: { value: low }, high: { value: high }, tone: { value: new THREE.Color(night ? 0x1c6f7c : 0x3c8f86) } }));

  // Lanterns and crystals
  const lampC = w.lamps.map((l) => new THREE.Color(l.c)), warm = w.lamps.map((l, i) => [l, i]).filter(([l]) => (l.c >> 16) > 0xd0);
  const orb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff" }), Math.max(1, warm.length));
  warm.forEach(([l, i], k) => (o.position.set(l.x, l.y, l.z), o.rotation.set(0, 0, 0), o.scale.setScalar(1), o.updateMatrix(), orb.setMatrixAt(k, o.matrix), orb.setColorAt(k, lampC[i].clone().multiplyScalar(2.4))));
  orb.count = warm.length;
  g.add(orb, dots({ position: [w.lamps.flatMap((l) => [l.x, l.y, l.z]), 3], tint: [w.lamps.flatMap((l, i) => [...lampC[i].toArray(), l.power * (night ? 0.8 : 0.5)]), 4] }, { px },
    "void main() { vec4 p = modelViewMatrix * vec4(position, 1.); c = tint; c.a *= .85 + .15 * sin(wind * 5. + position.x * 7.); gl_Position = projectionMatrix * p; gl_PointSize = min(px * 1.9 / -p.z, 420.); }", SOFT));
  // Air: fireflies and drifting leaves travel with you
  const air = (n, col, vertex, fragment, blending) => dots({ position: [Array.from({ length: n * 3 }, () => r.next()), 3], tint: [Array.from({ length: n }, () => [...col().toArray(), 0.4 + r.next() * 0.6]).flat(), 4] }, { px, focusAt }, vertex, fragment, blending);
  const WRAP = "vec3 box = vec3(36., 15., 36.), q = (fract(position + drift / box - focusAt / box + .5) - .5) * box + focusAt; vec4 p = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * p; c = tint;";
  g.add(air(night ? 260 : 170, () => new THREE.Color(night ? r.pick([0x8ffcf0, 0xffe08a, 0xa8b8ff]) : 0xffe6a0), `uniform vec3 focusAt; void main() { vec3 drift = vec3(sin(wind * .31 + position.y * 40.) * 1.2, sin(wind * .47 + position.x * 60.) * .8, cos(wind * .27 + position.z * 50.) * 1.2) * 1.4; ${WRAP} c.a *= ${night ? "1." : ".55"} * max(0., sin(wind * 1.3 + position.x * 90.)); gl_PointSize = px * ${night ? ".2" : ".12"} / -p.z; }`, SOFT));
  g.add(air(130, () => r.pick(leafC), `uniform vec3 focusAt; varying float spin; void main() { spin = wind * (1. + position.x) + position.z * 20.; vec3 drift = vec3(wind * .5 + sin(wind * .9 + position.y * 30.) * .7, -wind * .55, sin(wind * .7 + position.x * 30.)); ${WRAP} gl_PointSize = px * .19 / -p.z; }`,
    "varying float spin; void main() { vec2 q = (gl_PointCoord - .5) * 2.; q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * q; q.x /= .25 + .35 * abs(cos(spin * 1.7)); if (abs(q.x) + q.y * q.y > .8) discard; gl_FragColor = vec4(c.rgb * .9, 1.); }", THREE.NormalBlending));
  // Hazy ridges far away
  for (let k = 0; k < 3; k++) {
    const p = [], R = 95 + k * 38, H = (a) => 6 + k * 11 + 15 * Math.abs(Math.sin(a * 3 + k * 2)) * Math.abs(Math.cos(a * 2.3 + k)) + 4 * Math.sin(a * 11 + k) + 1.5 * Math.sin(a * 37);
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * 6.28318, b = ((i + 1) / 160) * 6.28318, q = (c, y) => [Math.cos(c) * R, y, Math.sin(c) * R];
      p.push(...q(a, -30), ...q(b, -30), ...q(b, H(b)), ...q(a, -30), ...q(b, H(b)), ...q(a, H(a)));
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, color: new THREE.Color(t.fog).lerp(high, 0.35 + 0.1 * k).multiplyScalar(0.72 + k * 0.1) })));
  }

  // Glide leaves, spinning so they read as pickups, and golden motes worth climbing for
  const gifts = new THREE.Group(), leafG = new THREE.SphereGeometry(0.42, 12, 5, 0, 7, 0, 1.1), leafM = new THREE.MeshStandardMaterial({ color: "#8fd04a", emissive: "#5f9a18", emissiveIntensity: 0.8, side: THREE.DoubleSide });
  leafG.scale(1, 0.4, 1.4);
  for (const l of w.leaves) gifts.add(Object.assign(new THREE.Mesh(leafG, leafM), { userData: { y: l.y } })).children.at(-1).position.set(l.x, l.y, l.z);
  const moteG = new THREE.OctahedronGeometry(0.13), moteM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.7) }), halo = new THREE.SpriteMaterial({ map: glowMap(), color: new THREE.Color(1.5, 1, 0.35), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  g.userData.motes = w.motes.map((m) => {
    const q = new THREE.Mesh(moteG, moteM), s = new THREE.Sprite(halo);
    s.scale.setScalar(1.3);
    q.add(s);
    q.userData.y = m.y;
    q.position.set(m.x, m.y, m.z);
    gifts.add(q);
    return q;
  });
  g.add(gifts);

  // Lanterns for the hiders to light, dark until then
  const iron = new THREE.MeshStandardMaterial({ color: "#3a3836", roughness: 0.6, metalness: 0.5 }), post = new THREE.CylinderGeometry(0.045, 0.07, 1.15, 8).translate(0, 0.575, 0), roof = new THREE.ConeGeometry(0.21, 0.16, 6).translate(0, 1.55, 0), foot = new THREE.CylinderGeometry(0.15, 0.17, 0.05, 6).translate(0, 1.17, 0), pane = new THREE.CylinderGeometry(0.13, 0.11, 0.28, 6).translate(0, 1.33, 0);
  g.userData.lanterns = w.lanterns.map((l) => {
    const q = new THREE.Group(), glass = new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ color: "#23303a" })), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: new THREE.Color(2, 1.25, 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.y = 1.33; s.scale.setScalar(2.6); s.visible = false;
    for (const geo of [post, roof, foot]) { const m = new THREE.Mesh(geo, iron); m.castShadow = true; q.add(m); }
    q.add(glass, s);
    q.position.set(l.x + 0.55, l.y, l.z);
    q.visible = false;
    q.userData.set = (on) => (glass.material.color.set(on ? new THREE.Color(4, 2.5, 0.9) : "#23303a"), (s.visible = on));
    g.add(q);
    return q;
  });
  // Puffcaps: brush one and it bursts into a cloud
  const capG = new THREE.SphereGeometry(0.26, 14, 10).scale(1, 0.86, 1).translate(0, 0.24, 0), capM = new THREE.MeshStandardMaterial({ color: "#e9dcf4", roughness: 0.7, emissive: "#8a6bb8", emissiveIntensity: night ? 0.55 : 0.18 });
  g.userData.caps = w.puffcaps.map((c) => {
    const q = new THREE.Group();
    for (const [x, z, k] of [[0, 0, 1.25], [0.34, 0.12, 0.8], [-0.2, 0.3, 0.65]]) { const m = new THREE.Mesh(capG, capM); m.position.set(x, 0, z); m.scale.setScalar(k); m.castShadow = true; q.add(m); }
    q.position.set(c.x, c.y, c.z);
    g.add(q);
    return q;
  });
  g.userData.tick = (time) => {
    wind.value = time;
    gifts.children.forEach((l, i) => ((l.rotation.y = time * 0.9 + i), (l.position.y = l.userData.y + Math.sin(time * 1.6 + i) * 0.08)));
  };
  g.userData.dispose = () => g.traverse((m) => (m.geometry?.dispose(), m.material?.dispose()));
  return g;
}
let _glow;
export function glowMap() {
  if (_glow) return _glow;
  const c = document.createElement("canvas"), g = c.getContext("2d"), d = g.createRadialGradient ? (c.width = c.height = 64, g.createRadialGradient(32, 32, 0, 32, 32, 32)) : null;
  d.addColorStop(0, "#fff"); d.addColorStop(0.25, "#fff6"); d.addColorStop(1, "#fff0");
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}

// A heap of single leaves, or a cut bough standing on its stem. Coloured by the world.
function soft(kind, mood) {
  const r = stream("soft", kind), cols = mood.leaf.map((h) => new THREE.Color(h));
  if (kind === "bough") {
    const g = new THREE.Group(), list = [], green = new THREE.Color(mood.grass);
    for (let i = 0; i < 46; i++) {
      const t = r.next(), a = r.range(-1.25, 1.25) * (0.4 + t * 0.6), y = 0.2 + t * 1.25, x = Math.sin(a) * 0.85 * Math.sin(Math.min(1, t + 0.25) * 2.5), z = r.range(-0.2, 0.2), s = r.range(0.55, 0.85);
      list.push({ x, y, z, rx: r.next() * 6.28, ry: r.next() * 6.28, rz: r.next() * 6.28, w: s, h: s, n: [x * 0.5, 0.6, z > 0 ? 0.6 : -0.6], c: (i % 3 ? green : r.pick(cols)).clone().multiplyScalar(r.range(0.7, 1.15)) });
    }
    const wood = new THREE.MeshStandardMaterial({ color: "#6b4a33", roughness: 1 });
    for (const a of [-0.55, 0, 0.5]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.045, 1.3, 6).translate(0, 0.65, 0), wood); q.rotation.z = a; q.castShadow = true; g.add(q); }
    g.add(cards("leaves", list));
    return g;
  }
  const n = 420, geo = new THREE.BufferGeometry(), o = new THREE.Object3D();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -1, -0.5, 0.12, 0, 0, 0, 1, 0, 0, -1, 0, 0, 1, 0.5, 0.12, 0], 3));
  geo.computeVertexNormals();
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), n), g = new THREE.Group();
  const under = new THREE.Mesh(new THREE.SphereGeometry(0.78, 18, 8, 0, 7, 0, 1.57).scale(1, 0.86, 1), new THREE.MeshStandardMaterial({ color: cols[0].clone().multiplyScalar(0.4), roughness: 1 }));
  for (let i = 0; i < n; i++) {
    const a = r.next() * 6.283, e = Math.acos(1 - r.next()), d = r.range(0.9, 1.08) + (e > 1.35 ? r.next() * 0.3 : 0), x = Math.cos(a) * Math.sin(e) * 0.82 * d, z = Math.sin(a) * Math.sin(e) * 0.82 * d;
    o.position.set(x, Math.max(0.03, Math.cos(e) * 0.72 * d), z);
    o.rotation.set(Math.sin(e) * Math.sin(a) + r.range(-0.4, 0.4), r.next() * 6.28, -Math.sin(e) * Math.cos(a) + r.range(-0.4, 0.4));
    o.scale.setScalar(r.range(0.1, 0.19));
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, r.pick(cols).clone().multiplyScalar(r.range(0.7, 1.2)));
  }
  m.castShadow = m.receiveShadow = under.receiveShadow = true;
  m.frustumCulled = false;
  g.add(under, m);
  return g;
}
const made = {};
export function propObject(kind, mood) {
  if (kind === "leaves" || kind === "bough") return soft(kind, mood);
  made[kind] ||= [shape(propMesh(kind)), surface("prop", false)];
  const m = new THREE.Mesh(...made[kind]);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---- The picture: light, sky, and the painterly finish ------------------------------
const QUAD = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
export class Stage {
  constructor(canvas) {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.08, 300);
    this.hemi = new THREE.HemisphereLight(0xfffcee, 0x948da9, 1.45);
    this.bounce = new THREE.DirectionalLight(0xffecbe, 0.8);
    this.sun = new THREE.DirectionalLight(0xffe1a8, 4.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.055;
    this.sun.shadow.radius = 2.5;
    Object.assign(this.sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 120 });
    // A few real lights follow you to the nearest lanterns; the rest are painted halos.
    this.lamps = Array.from({ length: 4 }, () => Object.assign(new THREE.PointLight(0xffffff, 0, 8, 1.6), { lamp: null }));
    this.near = new THREE.PointLight(0xffe8c4, 1.2, 5, 1.4);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, high: { value: new THREE.Color() }, low: { value: new THREE.Color() }, night: { value: 0 } },
      vertexShader: "varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; uniform vec3 high, low, sunDir, sunC; uniform float wind, night;${NOISE}
        void main() {
          vec3 n = normalize(d); vec3 c = mix(low, high, pow(max(n.y, 0.), .5));
          vec2 p = n.xz / (n.y + .22) * 1.5 + wind * .006; float k = n2(p) * .5 + n2(p * 2.1 + 3.) * .28 + n2(p * 4.3) * .15 + n2(p * 9.) * .07;
          c = mix(c, mix(low * 1.15, vec3(1.), .25 * (1. - night)), smoothstep(.48, .78, k) * smoothstep(.02, .25, n.y) * mix(.75, .35, night));
          float s = max(dot(n, sunDir), 0.);
          c += sunC * (pow(s, 6.) * .05 + pow(s, 60.) * .16 + smoothstep(.9985, .9992, s) * mix(1.5, 2.2, night));
          vec2 g = floor(n.xz / (n.y + .4) * 90.); c += night * step(.9965, hash(g)) * smoothstep(.1, .5, n.y) * (.5 + .5 * sin(wind * 2. + hash(g + 3.) * 40.));
          gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.scene.add(this.hemi, this.bounce, this.sun, this.sun.target, this.sky, this.near, ...this.lamps);
    this.dust();
    this.finish();
    this.scale = Math.min(devicePixelRatio, 1.5);
    this.slow = 0;
    this.open = 0;
    this.resize();
    addEventListener("resize", () => this.resize());
  }
  finish() {
    const half = { type: THREE.HalfFloatType };
    this.frame = new THREE.WebGLRenderTarget(4, 4, { ...half, depthTexture: new THREE.DepthTexture(4, 4), samples: 4 });
    this.blur = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half));
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (uniforms, fragmentShader) => {
      const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false }));
      m.frustumCulled = false;
      s.add(m);
      return Object.assign(s, { u: uniforms, mat: m.material });
    };
    this.smear = pass({ src: { value: null }, dir: { value: new THREE.Vector2() }, cut: { value: 1 } }, `varying vec2 v; uniform sampler2D src; uniform vec2 dir; uniform float cut;
      void main() { vec3 s = vec3(0.); float w = 0.; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) * .07); s += max(vec3(0.), min(texture2D(src, v + dir * float(i)).rgb, vec3(6.)) - cut) * k; w += k; } gl_FragColor = vec4(s / w, 1.); }`);
    this.grade = pass({
      frame: { value: this.frame.texture }, glow: { value: this.blur[1].texture }, depth: { value: this.frame.depthTexture }, inv: { value: this.cam.projectionMatrixInverse }, world: { value: this.cam.matrixWorld },
      shadow: { value: null }, toSun: { value: new THREE.Matrix4() }, ratio: { value: 1 }, sunC, sunDir, fogC: { value: new THREE.Color() }, night: { value: 0 }, wind,
    }, `varying vec2 v; uniform sampler2D frame, glow, depth; uniform highp sampler2DShadow shadow; uniform mat4 inv, world, toSun; uniform float ratio, night, wind; uniform vec3 sunC, sunDir, fogC;
      vec3 at(vec2 c) { vec4 p = inv * vec4(c * 2. - 1., texture2D(depth, c).r * 2. - 1., 1.); return p.xyz / p.w; }
      void main() {
        vec3 pos = at(v), n = normalize(cross(dFdx(pos), dFdy(pos))), col = texture2D(frame, v).rgb;
        float spin = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))), sum = 0.;
        #ifndef PLAIN
        vec2 dir = vec2(cos(spin * 6.28), sin(spin * 6.28));
        for (int i = 0; i < 12; i++) {
          dir = mat2(-.737, .676, -.676, -.737) * dir; float f = (float(i) + spin) / 12.;
          vec3 d = at(v + dir * vec2(1., ratio) * (.006 + f * f * .55) / max(1., -pos.z)) - pos; float r = max(.001, length(d));
          sum += max(0., dot(n, d) / r - .13) * (1. - smoothstep(.12, 1.2, r));
        }
        col *= mix(exp(-sum * .2), 1., smoothstep(24., 50., -pos.z));
        // Sunbeams: walk along the view and ask the shadow map how much of the air is lit.
        vec3 o = world[3].xyz, ray = mat3(world) * pos; float len = min(length(pos), 26.), lit = 0.; ray = normalize(ray) * len;
        for (int i = 0; i < 14; i++) {
          vec4 s = toSun * vec4(o + ray * (float(i) + spin) / 14., 1.); s.xyz /= s.w;
          lit += (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) ? .5 : texture(shadow, s.xyz);
        }
        float toward = .35 + 1.3 * pow(max(dot(normalize(ray), sunDir), 0.), 2.);
        col += sunC * lit / 14. * len * .0024 * toward;
        #endif
        col += texture2D(glow, v).rgb * .5;
        col = mix(vec3(dot(col, vec3(.25, .65, .1))), col, 1.12);
        col = col * 1.42 / (1. + col * .5); col = mix(col, col * col * (3. - 2. * min(col, 1.)), .38);
        vec3 shade = mix(vec3(.96, .99, 1.07), vec3(.9, 1., 1.14), night); float l = dot(col, vec3(.3, .6, .1));
        col *= mix(shade, vec3(1.05, 1.005, .93), smoothstep(.05, .7, l));
        col *= 1.08 - .55 * dot(v - .5, v - .5);
        gl_FragColor = vec4(max(col, 0.), 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (spin - .5) / 255.;
      }`);
  }
  // Puffs of dust, splashes and scattered leaves
  dust() {
    const N = 160, g = new THREE.BufferGeometry();
    this.bits = Array.from({ length: N }, () => ({ t: 9, life: 1, p: [0, -99, 0], v: [0, 0, 0] }));
    this.bit = 0;
    for (const [k, n] of [["position", 3], ["tint", 4], ["size", 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * n), n));
    this.motesOf = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px }, vertexShader: "uniform float px; attribute vec4 tint; attribute float size; varying vec4 c; void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = px * size / -p.z; }", fragmentShader: "varying vec4 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c.rgb, c.a * smoothstep(1., .2, d)); }" }));
    this.motesOf.frustumCulled = false;
    this.motesOf.renderOrder = 4;
    this.scene.add(this.motesOf);
  }
  puff(at, n, { color = 0xcdbb93, up = 0.7, out = 1.1, size = 0.3, life = 0.6, y = 0.08, fade = 0.4, fall = 0.4 } = {}) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, k = out * (0.4 + Math.random() * 0.8);
      Object.assign(this.bits[(this.bit = (this.bit + 1) % this.bits.length)], { t: 0, life: life * (0.6 + Math.random() * 0.7), p: [at.x + Math.cos(a) * 0.14, at.y + y, at.z + Math.sin(a) * 0.14], v: [Math.cos(a) * k, up * (0.4 + Math.random()), Math.sin(a) * k], c, size: size * (0.6 + Math.random() * 0.8), fade, fall });
    }
  }
  resize() {
    const { gl, cam } = this;
    gl.setPixelRatio(this.scale);
    gl.setSize(innerWidth, innerHeight);
    const w = Math.max(2, Math.round(innerWidth * this.scale)), h = Math.max(2, Math.round(innerHeight * this.scale));
    this.frame.setSize(w, h);
    this.blur.forEach((b) => b.setSize(w >> 2, h >> 2));
    cam.aspect = innerWidth / innerHeight;
    this.grade.u.ratio.value = cam.aspect;
    px.value = h;
    cam.updateProjectionMatrix();
  }
  load(w) {
    if (this.world) (this.scene.remove(this.world), this.world.userData.dispose());
    this.world = buildWorld(w);
    this.w = w;
    this.lamps.forEach((l) => ((l.lamp = null), (l.intensity = 0)));
    this.extra = [];
    this.clouds = [];
    this.wipe();
    this.scene.add(this.world);
    const t = w.mood, u = this.sky.material.uniforms, night = t.night ? 1 : 0;
    u.low.value.set(t.sky[1]); u.high.value.set(t.sky[0]);
    u.night.value = this.grade.u.night.value = t.name === "Gloamwood" ? 1 : night * 0.5;
    this.scene.fog = new THREE.FogExp2(t.fog, (night ? 0.0155 : 0.011) * (w.twist === "Fog" ? 3.4 : 1));
    this.sun.color.set(t.sun);
    this.sun.intensity = t.power;
    sunC.value.set(t.sun).multiplyScalar(t.power / 4);
    this.hemi.intensity = t.fill;
    this.hemi.color.set(night ? 0xb8cdf0 : 0xfffcee);
    this.hemi.groundColor.set(night ? 0x5a5580 : 0x948da9);
    this.bounce.color.set(t.sun);
    this.bounce.intensity = night ? 0.3 : 0.75;
    this.near.color.set(night ? 0xffd9a0 : 0xffe8c4);
    const a = w.sites.length * 0.9 + w.spots.length * 0.37, tall = night ? 0.8 : 1;
    sunDir.value.set(Math.cos(a) * 0.62, 1.15 * tall, Math.sin(a) * 0.62).normalize();
  }
  // bodies: everyone close enough to brush against the undergrowth
  draw(focus, t, dt, { blocked = false, bodies = [] } = {}) {
    const { gl, cam } = this, step = Math.min(dt, 0.1);
    this.world?.userData.tick(t);
    this.open += ((blocked ? 1 : 0) - this.open) * (1 - Math.exp(-(blocked ? 16 : 7) * step));
    cutAt.value.set(focus.x, focus.y + (focus.h < 1 ? 0.4 : 0.75), focus.z, this.open < 0.02 ? 0 : this.open);
    cutFeet.value = focus.y;
    focusAt.value.set(focus.x, focus.y + 4, focus.z);
    touch.value.forEach((v, i) => (bodies[i] ? v.set(bodies[i].x, bodies[i].y, bodies[i].z, Math.min(1.6, Math.hypot(bodies[i].vx || 0, bodies[i].vz || 0) * 0.25)) : v.set(0, -99, 0, 0)));
    this.near.position.set(focus.x, focus.y + 1.5, focus.z).lerp(cam.position, 0.25);
    this.near.intensity = 0.7 + this.open * 2.2;
    if (this.w) {
      const want = [...this.w.lamps, ...this.extra].map((l) => [Math.hypot(l.x - focus.x, l.y - focus.y - 1, l.z - focus.z), l]).filter((q) => q[0] < 17).sort((a, b) => a[0] - b[0]).slice(0, this.lamps.length).map((q) => q[1]);
      for (const l of this.lamps) {
        const keep = want.includes(l.lamp), goal = keep ? l.lamp.power * (this.w.mood.night ? 9 : 6.5) : 0;
        l.intensity += (goal - l.intensity) * (1 - Math.exp(-6 * step));
        if (!keep && l.intensity < 0.05) {
          l.lamp = want.find((q) => !this.lamps.some((o) => o.lamp === q)) || null;
          if (l.lamp) (l.position.set(l.lamp.x, l.lamp.y, l.lamp.z), l.color.set(l.lamp.c));
        }
      }
    }
    this.age(step);
    const a = this.motesOf.geometry.attributes;
    this.bits.forEach((b, i) => {
      if ((b.t += step) > b.life) return a.size.setX(i, 0);
      b.v[1] -= b.fall * step * 9;
      for (let k = 0; k < 3; k++) (b.p[k] += b.v[k] * step), (b.v[k] *= Math.exp(-3 * step));
      a.position.setXYZ(i, ...b.p); a.tint.setXYZW(i, b.c.r, b.c.g, b.c.b, b.fade * (1 - b.t / b.life)); a.size.setX(i, b.size * (0.6 + b.t / b.life));
    });
    a.position.needsUpdate = a.tint.needsUpdate = a.size.needsUpdate = true;
    // Move the shadow window in whole steps so edges do not crawl.
    const q = 0.5;
    this.sun.target.position.set(Math.round(focus.x / q) * q, Math.round(focus.y / q) * q, Math.round(focus.z / q) * q);
    this.sun.position.copy(this.sun.target.position).addScaledVector(sunDir.value, 62);
    this.bounce.position.set(-sunDir.value.x, 0.35, -sunDir.value.z);
    this.sky.position.copy(cam.position);
    cam.updateMatrixWorld();
    gl.setRenderTarget(this.frame);
    gl.render(this.scene, cam);
    const s = this.smear.u;
    s.src.value = this.frame.texture; s.cut.value = 1.05; s.dir.value.set(4 / this.frame.width, 0);
    gl.setRenderTarget(this.blur[0]);
    gl.render(this.smear, this.flat);
    s.src.value = this.blur[0].texture; s.cut.value = 0; s.dir.value.set(0, 4 / this.frame.height);
    gl.setRenderTarget(this.blur[1]);
    gl.render(this.smear, this.flat);
    this.grade.u.shadow.value = this.sun.shadow.map?.depthTexture || null;
    this.grade.u.toSun.value.copy(this.sun.shadow.matrix);
    gl.setRenderTarget(null);
    gl.render(this.grade, this.flat);
    // Trade sharpness, then beams, for a steady frame rate on slower machines.
    this.slow = dt > 0.0215 && dt < 0.2 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 90 && !document.hidden) {
      this.slow = 0;
      if (this.scale > 0.75) (this.scale *= 0.84), this.resize();
      else if (!this.grade.mat.defines.PLAIN) (this.grade.mat.defines.PLAIN = 1), (this.grade.mat.needsUpdate = true);
    }
  }
  // ---- Footprints and smoke -------------------------------------------------------------
  wipe() {
    if (!this.paws) {
      const g = new THREE.CircleGeometry(0.075, 9).scale(0.8, 1.55, 1).rotateX(-Math.PI / 2);
      this.paws = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: "#1f150c", transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 320);
      this.paws.frustumCulled = false;
      this.scene.add(this.paws);
    }
    this.steps = [];
    this.paws.count = 0;
  }
  print(x, y, z, yaw, age = 0) {
    this.side = -(this.side || 1);
    this.steps.push({ x: x + Math.cos(yaw) * 0.09 * this.side, y: y + 0.03, z: z - Math.sin(yaw) * 0.09 * this.side, yaw, age });
    if (this.steps.length > 320) this.steps.shift();
  }
  cloud(at, time) {
    this.clouds.push({ at, time, next: 0 });
  }
  age(dt) {
    for (const c of this.clouds) {
      c.time -= dt;
      if ((c.next -= dt) <= 0) (c.next = 0.16), this.puff(c.at, 7, { color: 0xd9cde8, up: 1, out: 3.2, size: 2, life: 1.5, y: 0.7, fade: 0.8, fall: 0 });
    }
    this.clouds = this.clouds.filter((c) => c.time > 0.8);
    if (!this.steps.length) return;
    this.o ||= new THREE.Object3D();
    for (const s of this.steps) s.age += dt;
    this.steps = this.steps.filter((s) => s.age < 45);
    this.steps.forEach((s, i) => (this.o.position.set(s.x, s.y, s.z), (this.o.rotation.y = s.yaw), this.o.scale.setScalar(Math.min(1, (45 - s.age) / 20)), this.o.updateMatrix(), this.paws.setMatrixAt(i, this.o.matrix)));
    this.paws.count = this.steps.length;
    this.paws.instanceMatrix.needsUpdate = true;
  }
  // A postcard of the current frame. Call straight after draw().
  photo() {
    const c = document.createElement("canvas");
    (c.width = 192), (c.height = 108);
    const s = this.gl.domElement, k = Math.min(s.width / 16, s.height / 9);
    c.getContext("2d").drawImage(s, (s.width - k * 16) / 2, (s.height - k * 9) / 2, k * 16, k * 9, 0, 0, 192, 108);
    return c.toDataURL("image/jpeg", 0.72);
  }
}
