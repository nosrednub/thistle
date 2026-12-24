// Drawing under a mountain. The same materials as everywhere else, taught three things: how much
// light has found its way round the corners (a small solid picture made in shared/carve.js), where
// the sun comes in through the roof, and what cannot be seen from here because rock is in the way.
// None of it reaches an ordinary island: every material is altered only when a world has caves.
import * as THREE from "three";
import { N, S, HALF } from "../shared/world.js";
const { min, max, hypot, floor, sqrt } = Math;
const U = { glowT: { value: null }, glowA: { value: new THREE.Vector3() }, glowS: { value: new THREE.Vector3(1, 1, 1) }, overT: { value: null }, holeT: { value: null }, envK: { value: 1 } };
const ASK = `
  uniform highp sampler3D glowT; uniform vec3 glowA, glowS; uniform sampler2D overT, holeT; uniform float envK;
  vec3 glowing(vec3 p) { vec3 q = texture(glowT, (p - glowA) / glowS).rgb; return q * q * 4.; }
  float roofed(vec3 p) { vec2 o = texture2D(overT, ((p.xz + ${HALF}.) / ${S}. + .5) / ${N}.).rg; return smoothstep(.1, .6, o.g) * smoothstep(.2, 3.5, o.r - p.y); }
  float shaft(vec3 p) { vec2 q = p.xz - sunDir.xz / sunDir.y * p.y; return texture2D(holeT, (q + 512.) / 1024.).r; }`;
const SUN = "getDirectionalLightInfo( directionalLight, directLight );";
// What the finishing pass does with the air: glowing haze, and beams that can be seen from the side
export const airU = U, AIR = `
  #ifdef DEEP
  ${ASK}
  vec3 mist(vec3 col, vec3 o, vec3 ray, float dist, float spin, float toward) {
    float len = min(dist, 120.), lit = 0., wet = 0.; vec3 sum = vec3(0.);
    #ifdef PLAIN
    const int M = 6;
    #else
    const int M = 14;
    #endif
    for (int i = 0; i < M; i++) { vec3 p = o + ray * len * (float(i) + spin) / float(M); float u = roofed(p); if (u < .01) continue; sum += glowing(p) * u; lit += shaft(p) * u; wet += u; }
    float path = len * wet / float(M), k = 1. - exp(-path * .0042); col = mix(col, sum / max(wet, .01) * .42, k * step(.01, wet)); return col + sunC * .25 * (1. - exp(-lit / float(M) * len * .045)) * (.6 + .9 * pow(toward, 4.));
  }
  #endif`;
const tex2 = (d, n, format, type) => { const t = new THREE.DataTexture(d, n, n, format, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => (t.image.data = null); return t; };

function teach(mat, LIT, extra = null) {
  const f = mat.onBeforeCompile, key = mat.customProgramCacheKey?.() ?? "", tag = extra?.tag || "";
  mat.onBeforeCompile = (s, gl) => {
    f(s, gl); Object.assign(s.uniforms, U, extra?.uniforms); let q = s.fragmentShader;
    q = q.replace("#include <common>", `#include <common>\n${ASK}`)
      .replace("#include <alphatest_fragment>", "#include <alphatest_fragment>\n float dk = roofed(wp); lit = mix(lit, min(lit * 1.2, 1.) * shaft(wp), dk);")
      .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace(SUN, SUN + " directLight.color *= lit;"))
      .replace("* vLit;`", "* lit;").replace(/\* vLit;(?=\s*(#include|\}|$))/, "* lit;")
      .replace(LIT, `#include <lights_fragment_end>
        reflectedLight.directSpecular *= hollow; reflectedLight.indirectDiffuse *= envK * hollow * mix(.62, 1., lit); reflectedLight.indirectSpecular *= envK * hollow * hollow * mix(.4, 1., lit);
        if (dk > .002) { vec3 wN = inverseTransformDirection(normal, viewMatrix), near_ = glowing(wp + wN * 1.7), wide_ = glowing(wp + wN * 5.); vec3 G = mix(near_, wide_, .4) * (.82 + .22 * wN.y); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * G * hollow, dk); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, reflectedLight.indirectSpecular * wide_ * .8, dk); }`);
    if (!q.includes("uniform vec3 sunDir")) q = q.replace(ASK, "uniform vec3 sunDir;" + ASK);
    // The helpers have to follow the sun's own declaration, wherever the material put that
    if (q.indexOf("uniform vec3 sunDir") > q.indexOf("uniform highp sampler3D")) q = q.replace(ASK, "").replace("void main() {", ASK + "\nvoid main() {");
    s.fragmentShader = q; extra?.also?.(s);
  };
  mat.customProgramCacheKey = () => key + "deep" + tag; mat.needsUpdate = true; return mat;
}

export function delve(w, { LIT, geo, light, root, solid, ground, foliage, lawn, water, shades }) {
  const { L, under, glow, cubes, crust, openings, shafts, sun, worms } = w.deep, bin = [];
  // ---- Pictures of the light, of the roof, and of the holes in it
  const vol = new THREE.Data3DTexture(glow.data, glow.nx, glow.ny, glow.nz); vol.format = THREE.RGBAFormat; vol.minFilter = vol.magFilter = THREE.LinearFilter; vol.needsUpdate = true; bin.push(vol); U.glowT.value = vol; U.glowA.value.set(glow.x, glow.y, glow.z); U.glowS.value.set(glow.nx, glow.ny, glow.nz).multiplyScalar(3.5);
  const half = new Uint16Array(N * N * 2); for (let k = 0; k < N * N; k++) (half[k * 2] = THREE.DataUtils.toHalfFloat(L[k])), (half[k * 2 + 1] = under[k] ? 0x3c00 : 0); bin.push((U.overT.value = tex2(half, N, THREE.RGFormat, THREE.HalfFloatType)));
  const M = 1024, holes = new Uint8Array(M * M), sx = sun[0] / sun[1], sz = sun[2] / sun[1]; for (const q of shafts) if (!q.up) { const cx = q.x - sx * q.y + 512, cz = q.z - sz * q.y + 512, R = q.r * 1.12, W = R / sun[1] + 3; for (let j = floor(cz - W); j <= cz + W; j++) for (let i = floor(cx - W); i <= cx + W; i++) { if (i < 0 || j < 0 || i >= M || j >= M) continue; const dx = i + 0.5 - cx, dz = j + 0.5 - cz, a = dx * sun[0] + dz * sun[2], d = sqrt(max(0, dx * dx + dz * dz - a * a)); holes[j * M + i] = max(holes[j * M + i], 255 * min(1, max(0, (R - d) / 1.6))); } } bin.push((U.holeT.value = tex2(holes, M, THREE.RedFormat, THREE.UnsignedByteType)));
  // Walls are far bigger than any boulder, so they need far bigger breaks, and fewer small ones with distance.
  // Things that never see rain have no moss, unless grass grows round them
  const damp = "if (vMat != 6) m *= 1. - dry * .9;", wall = solid.clone(); wall.onBeforeCompile = solid.onBeforeCompile; wall.customProgramCacheKey = () => "wall"; shades.push(wall);
  teach(wall, LIT, { tag: "wall", also: (s) => (s.fragmentShader = s.fragmentShader.replace("s = stony(lp, n, 3.1, nigh);", "{ vec3 bed = vec3(wp.x, wp.y * 1.2, wp.z); float off = smoothstep(9., 48., length(wp - cameraPosition)); s = stony(bed, n, 5.6, nigh); Skin wide = stony(bed.zyx + 9., n.zyx, 31., 0.), vast = stony(bed.yzx * vec3(.45, 1., 1.) + 31., n.yzx, 83., 0.); s.n = s.n * (1. - .8 * off) + wide.n.zyx * 1.05 + vast.n.zxy * .7 * off; s.h = mix(s.h, wide.h, .3 + .5 * off); s.ao = mix(s.ao, 1., .75 * off) * mix(1., wide.ao, .55); s.c = mix(s.c, vec3(.8), .82 * off) * mix(vec3(1.), wide.c, .5) * mix(vec3(1.), vast.c, .45 + .2 * off); }").replace(damp, damp + " { float dk1 = roofed(wp); m *= mix(1., .12 + .88 * smoothstep(.03, .25, tn.a), dk1); }")) });
  for (const m of [solid, ...foliage, ...lawn.map((q) => q.material)]) teach(m, LIT, m === solid ? { tag: "dry", also: (s) => (s.fragmentShader = s.fragmentShader.replace(damp, damp + " m *= mix(1., (vMat == 0 ? .4 : .05) + .6 * smoothstep(.03, .25, tn.a), roofed(wp));")) } : null);
  // ---- The floor, drawn only where there is one; the turf above, with holes in it
  const turf = ground.mat.clone(); turf.onBeforeCompile = ground.mat.onBeforeCompile; const floorMat = ground.mat.clone(); floorMat.onBeforeCompile = ground.mat.onBeforeCompile; shades.push(turf, floorMat);
  const info = new Uint8Array(N * N * 4), [ax, ay, az] = w.mood.sun, al = hypot(ax, az), tx = ax / al, tz = az / al, up = (ay / al) * S; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, gx = (L[j * N + min(N - 1, i + 1)] - L[j * N + max(0, i - 1)]) / (2 * S), gz = (L[min(N - 1, j + 1) * N + i] - L[max(0, j - 1) * N + i]) / (2 * S), m = sqrt(gx * gx + gz * gz + 1); let lit = 1; if (under[k]) for (let t = 3; t < 70; t += 2 + t * 0.12) { const x = floor(i + tx * t), z = floor(j + tz * t); if (x < 0 || z < 0 || x >= N || z >= N) break; lit = min(lit, 0.5 + (L[k] + 1.5 + up * t - L[z * N + x]) / (1.5 + t * 0.12)); if (lit <= 0) break; } info.set([(-gx / m) * 127 + 128, (-gz / m) * 127 + 128, 0, max(0, min(1, lit)) * 255], k * 4); }
  const infoT = tex2(info, N, THREE.RGBAFormat, THREE.UnsignedByteType); bin.push(infoT);
  const cave = "Skin s = blend(top, soil, meet(top.h, soil.h, k));", clay = "soil.c *= clay * (.72 + .55 * big);";
  teach(turf, LIT, { tag: "turf", uniforms: { info: { value: infoT } }, also: (s) => (s.vertexShader = s.vertexShader.replace("transformed.y = ground(at) + position.y * 7.;", "transformed.y = position.y;")) });
  teach(floorMat, LIT, { tag: "floor", also: (s) => (s.fragmentShader = s.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n if (texture2D(overT, onMap(wp.xz)).g < .01) discard;").replace(clay, "float dk0 = roofed(wp); clay = mix(clay, vec3(.27, .235, .19) * (.75 + .5 * n2(wp.xz * .09)), dk0 * .85); " + clay).replace(cave, "k = max(k, dk0 * smoothstep(.16, .05, tn.a + .05 * (mid - .5))); " + cave)) });
  teach(ground.mat, LIT);
  const covered = new Set(crust.map((q) => floor(q.i / 32) + "," + floor(q.j / 32))), group = new THREE.Group(); root.add(group);
  for (const t of ground.tiles) { const i = Math.round((t.m.position.x + HALF) / S / 32), j = Math.round((t.m.position.z + HALF) / S / 32); t.whole = covered.has(i + "," + j); }
  // Tiles that lie partly over the caves are drawn as floor, and the sheet above covers all of them
  const have = new Set(crust.map((q) => q.i + "," + q.j)), T = 16, sheets = []; for (const t of ground.tiles) if (t.whole) { t.m.material = floorMat; const i0 = Math.round((t.m.position.x + HALF) / S), j0 = Math.round((t.m.position.z + HALF) / S); for (const [a, b] of [[0, 0], [T, 0], [0, T], [T, T]]) if (!have.has(i0 + a + "," + (j0 + b))) { const pos = [], idx = []; for (let j = 0; j <= T; j++) for (let i = 0; i <= T; i++) pos.push((i - T / 2) * S, L[(j0 + b + j) * N + i0 + a + i], (j - T / 2) * S); for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const o = j * (T + 1) + i; idx.push(o, o + T + 1, o + 1, o + T + 2, o + 1, o + T + 1); } sheets.push({ x: (i0 + a + T / 2) * S - HALF, z: (j0 + b + T / 2) * S - HALF, pos: Float32Array.from(pos), idx: Uint16Array.from(idx) }); } }
  const skins = [...crust, ...sheets].map((q) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(q.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(q.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(new THREE.BufferAttribute(q.idx, 1)); const m = new THREE.Mesh(light(g), turf); m.position.set(q.x, 0, q.z); m.castShadow = m.receiveShadow = true; m.updateMatrixWorld(); m.matrixAutoUpdate = false; group.add(m); return m; });
  // ---- The rock
  const rocks = cubes.map((q) => { const m = new THREE.Mesh(light(geo(q.mesh)), wall); q.mesh = null; m.position.set(q.x, q.y, q.z); m.castShadow = m.receiveShadow = true; m.updateMatrixWorld(); m.matrixAutoUpdate = false; group.add(m); return { m, x: q.x, y: q.y, z: q.z }; });
  // ---- Glow-worms on a roof, like stars that keep still
  if (worms.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(worms.flat(), 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: water.mat.uniforms.px, wind: water.mat.uniforms.wind }, vertexShader: "uniform float px, wind; varying float b; void main() { vec4 q = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; float h = fract(sin(dot(position.xz, vec2(12.99, 78.23))) * 43758.5); gl_PointSize = clamp(px * (.1 + .16 * h) / -q.z, 2., 16.); b = (.45 + .55 * h) * (.8 + .2 * sin(wind * (.5 + h) + h * 40.)); }", fragmentShader: "varying float b; void main() { float a = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vec3(.32, .95, 1.) * 1.5, b * (a * a * .7 + pow(a, 7.) * 1.2)); }" })); m.renderOrder = 6; group.add(m); }
  // ---- Falling water: a torn sheet that leaves the crack, bends over and comes apart, and the froth where it lands
  if (w.deep.falls.length) {
    const pos = [], uv = [], tone = [], idx = []; for (const q of w.deep.falls) {
      const tall = q.y - q.foot, n = 14, c = [0.2, 0.6].map((u) => glow.look(q.x, q.foot + tall * u, q.z)), dim = [0, 1, 2].map((i) => 0.16 + 0.5 * (c[0][i] + c[1][i])), at = (x, y, z, u, v, k) => (pos.push(x, y, z), uv.push(u, v, k), tone.push(...dim));
      for (const [turn, thin] of [[0, 1], [0.5, 0.8], [-0.55, 0.7]]) { const o = pos.length / 3, sx = -q.az * Math.cos(turn) + q.ax * Math.sin(turn), sz = q.ax * Math.cos(turn) + q.az * Math.sin(turn); for (let i = 0; i <= n; i++) { const u = i / n, over = q.back * (1 - sqrt(min(1, u * 5))), W = q.wide * thin * (0.42 + 0.5 * u); for (const s of [-1, 1]) at(q.x + q.ax * over + sx * s * W * 0.5, q.y - tall * u, q.z + q.az * over + sz * s * W * 0.5, s, u * tall, tall); } for (let i = 0; i < n; i++) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2); }
      const o = pos.length / 3, R = q.wide * 1.9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) at(q.x + a * R, q.foot + 0.05, q.z + b * R, a, b, -1); idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("fall", new THREE.Float32BufferAttribute(uv, 3)); g.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { wind: water.mat.uniforms.wind }, vertexShader: "attribute vec3 fall, tone; varying vec3 f, c; void main() { f = fall; c = tone; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
      fragmentShader: `uniform float wind; varying vec3 f, c; float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float ns(vec2 p) { vec2 i = floor(p), q = fract(p); q = q * q * (3. - 2. * q); return mix(mix(h1(i), h1(i + vec2(1, 0)), q.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), q.x), q.y); }
      void main() { float a, b; if (f.z < 0.) { float r = length(f.xy), t = atan(f.x, f.y); b = ns(vec2(t * 4., r * 5. - wind * 1.6)) * .6 + ns(f.xy * 9. + wind) * .5; a = smoothstep(1., .15, r) * smoothstep(.35, .8, b + (1. - r) * .35) * .75; b = 1.1; }
        else { float drop = sqrt(f.y * .9 + .2) * 3.2 - wind * 3.4, fine = ns(vec2(f.x * 11. + sin(f.y * .8) * .5, drop * 1.2)), big = ns(vec2(f.x * 3.4 + 7., drop * .5)), u = f.y / f.z; b = .55 + .75 * fine * big + .25 * u; a = smoothstep(.24 + .16 * u, .9, fine * .55 + big * .6) * smoothstep(0., .5, f.y) * .7 * smoothstep(1., .45, abs(f.x) + (big - .5) * .4); }
        gl_FragColor = vec4(c * vec3(.88, .97, 1.) * b, a); }` })); m.renderOrder = 4; m.frustumCulled = false; group.add(m);
  }
  // ---- Water has no sky to mirror down here
  { const q = water.mat; Object.assign(q.uniforms, U); q.fragmentShader = q.fragmentShader.replace("float hh(vec2 p)", ASK + "\n float hh(vec2 p)").replace("float cl = n2(", "float dk = roofed(wp + vec3(0., .1, 0.)); vec3 G = glowing(wp + vec3(0., 2.5, 0.)); sky = mix(sky, glowing(wp + r * 9.) * (.32 + .3 * r.y), dk); col = mix(col, mix(pale, deep, smoothstep(.2, 7., d)) * G * vec3(.5, .84, .84), dk); float cl = n2(").replace("sky = mix(sky, vec3(1.) * low.g, smoothstep(.5, .9, cl) * .35);", "sky = mix(sky, vec3(1.) * low.g, smoothstep(.5, .9, cl) * .35 * (1. - dk));").replace("col += sunC * (pow(", "col += sunC * mix(1., shaft(wp), dk) * (pow(").replace("vec3(.95) * (.25 + .75 * low)", "mix(vec3(.95) * (.25 + .75 * low), G * .8, dk)").replace("float k = 1. - exp(-pow(far * haze, 2.));", "float k = (1. - exp(-pow(far * haze, 2.))) * (1. - dk);"); q.needsUpdate = true; }
  // ---- What can be seen from here
  const ball = new THREE.Sphere(), cone = [], eye = { x: 0, y: 0, z: 0, in: false }, roof = (x, z) => { const i = min(N - 1, max(0, Math.round((x + HALF) / S))), j = min(N - 1, max(0, Math.round((z + HALF) / S))); return under[j * N + i] ? L[j * N + i] : -99; };
  const through = (x, y, z, R) => { for (const c of cone) { if (c.wide) return true; const a = x - eye.x, b = y - eye.y, d = z - eye.z, l = sqrt(a * a + b * b + d * d) || 1; if (l + R < c.d - c.r) continue; const k = (a * c.x + b * c.y + d * c.z) / l; if (Math.acos(min(1, max(-1, k))) < c.a + Math.asin(min(1, R / max(l, R)))) return true; } return false; };
  let bright = 0;
  return {
    teach: (m) => teach(m, LIT),
    outer: (q) => q.y > roof(q.x, q.z) - 1.5 || q.out === true,
    // Before anything is chosen: where is the eye, and which ways out can it see?
    look(cam, box) {
      eye.x = cam.position.x; eye.y = cam.position.y; eye.z = cam.position.z; eye.in = eye.y < roof(eye.x, eye.z) - 1; cone.length = 0;
      for (const o of openings) { const a = o.x - eye.x, b = o.y - eye.y, c = o.z - eye.z, d = sqrt(a * a + b * b + c * c), r = o.r + 5; ball.center.set(o.x, o.y, o.z); ball.radius = r; if (d > 230 || !box.intersectsSphere(ball)) continue; cone.push(d < r * 1.6 ? { wide: true } : { x: a / d, y: b / d, z: c / d, d, r, a: Math.asin(r / d) }); }
      for (const m of skins) { const g = m.geometry.boundingSphere; m.visible = !eye.in || through(m.position.x + g.center.x, g.center.y, m.position.z + g.center.z, g.radius); }
      for (const t of ground.tiles) if (eye.in && t.m.visible && !t.whole) t.m.visible = through(t.c.x, t.c.y, t.c.z, t.r);
      for (const q of rocks) q.m.visible = eye.in ? hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z) < 190 : hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z) < 60 || through(q.x, q.y, q.z, 22);
    },
    sees(x, y, z, R, outer) { return outer !== eye.in || through(x, y, z, R); },
    // Whoever is not made of these materials is lit by what light there is where they stand
    air(stage, focus) {
      const y = focus.y + 1, hid = max(0, min(1, (roof(focus.x, focus.z) - y - 0.2) / 3.3)), c = glow.look(focus.x, y + 0.6, focus.z), l = (c[0] + c[1] + c[2]) / 3, want = hid ? hid * min(1.2, 0.16 + l * 0.4) + (1 - hid) * w.mood.fill : w.mood.fill; bright += (want - bright) * (bright ? 0.12 : 1); stage.scene.environmentIntensity = bright; stage.hemi.intensity = hid * 1.5; stage.hemi.color.setRGB(c[0], c[1], c[2]); stage.hemi.groundColor.setRGB(c[0] * 0.5, c[1] * 0.45, c[2] * 0.4); U.envK.value = w.mood.fill / bright;
    },
    dispose(stage) { for (const t of bin) t.dispose(); U.envK.value = 1; U.glowT.value = U.overT.value = U.holeT.value = null; },
  };
}

// The chart of a place with a roof: the mountain in quiet stone, and the rooms cut out of it.
export function chartCaves(g, w, X, px) {
  const { halls, ways, upper, mouths, shafts, under } = w.deep, tone = { gate: "#e3c48f", lake: "#b9ccc2", garden: "#c3d18f", glow: "#a9d6cb", crystal: "#cdbfe3", works: "#e0b184", shaft: "#d8d6c4", secret: "#efcf8d" }, ink = "#4a3a2c";
  const line = (pts) => { g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](X(p.x), X(p.z))); }, rooms = (grow) => { for (const h of halls) { g.beginPath(); for (const l of h.lobes) { g.moveTo(X(l.x) + l.r * px + grow, X(l.z)); g.arc(X(l.x), X(l.z), l.r * px + grow, 0, 7); } g.fill(); } };
  g.save(); g.lineCap = g.lineJoin = "round"; g.fillStyle = "#93897acc"; g.beginPath(); g.arc(X(0), X(0), 240 * px, 0, 7); g.save(); g.clip(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (under[k] || w.regions[w.biome[k]].quiet) g.fillRect(i * 2, j * 2, 2, 2); } g.restore();
  g.strokeStyle = g.fillStyle = ink; for (const q of ways) { g.lineWidth = q.pts[0].w * 2 * px + 6; line(q.pts); g.stroke(); } for (const q of upper) if (q.crawl) { g.lineWidth = 7; line(q.pts); g.stroke(); } rooms(3);
  for (const q of ways) { g.strokeStyle = "#eadbb8"; g.lineWidth = q.pts[0].w * 2 * px + 1; line(q.pts); g.stroke(); } for (const q of upper) if (q.crawl) { g.strokeStyle = "#cdbb95"; g.lineWidth = 3; line(q.pts); g.stroke(); }
  for (const h of halls) { g.fillStyle = tone[h.role]; g.beginPath(); for (const l of h.lobes) { g.moveTo(X(l.x) + l.r * px, X(l.z)); g.arc(X(l.x), X(l.z), l.r * px, 0, 7); } g.fill(); }
  g.fillStyle = "#6fa3ae"; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (under[k] && w.wet[k] > 0.05 && w.h[k] < w.wet[k] - 0.05) g.fillRect(i * 2 - 0.5, j * 2 - 0.5, 3, 3); }
  // Galleries overhead, holes in the roof, doors
  g.setLineDash([5, 4]); g.strokeStyle = "#8a4f2a"; g.lineWidth = 2; for (const q of upper) if (!q.crawl) (line(q.pts), g.stroke()); g.setLineDash([]);
  for (const q of shafts) { g.fillStyle = "#fff4c8"; g.strokeStyle = "#c79a3a"; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * 0.3927, r = q.r * 0.7 * px * (i % 2 ? 0.7 : 1.15); g.lineTo(X(q.x) + Math.cos(a) * r, X(q.z) + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
  for (const m of mouths) { const x = X(m.x), y = X(m.z); g.fillStyle = "#e9dfc8"; g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, Math.PI, 0); g.lineTo(x + 9, y + 6); g.lineTo(x - 9, y + 6); g.closePath(); g.fill(); g.stroke(); g.fillStyle = "#2c2622"; g.beginPath(); g.arc(x, y + 1, 5, Math.PI, 0); g.lineTo(x + 5, y + 6); g.lineTo(x - 5, y + 6); g.fill(); }
  g.restore();
}
