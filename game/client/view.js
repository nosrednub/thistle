// The picture. One height map feeds the ground, the grass and the water; every landmark and
// tree is a shared shape drawn many times, near ones in full and far ones simplified.
import * as THREE from "three";
import { N, S, HALF, stream, ropeAt } from "../shared/world.js";
import { grain, spray } from "./paint.js";

const wind = { value: 0 }, cutAt = { value: new THREE.Vector4() }, cutFeet = { value: 0 }, touch = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) }, px = { value: 800 };
const sunDir = { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() }, sunC = { value: new THREE.Color() }, eye = { value: new THREE.Vector3() }, land = { value: null }, tint = { value: null }, info = { value: null }, low = { value: new THREE.Color() }, high = { value: new THREE.Color() };
const shared = { wind, cutAt, cutFeet, touch, sunDir, sunC, eye, land, tint, info, low, high, px };
const link = (s) => Object.assign(s.uniforms, shared);
const { min, max, floor, hypot } = Math, rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2);

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(.1031, .1030) + p.yx * .0973); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;
const CUT = `
  uniform vec4 cutAt; uniform float cutFeet;
  void cutaway(vec3 w, float least) {
    float open = max(cutAt.w * 1.7, least); if (open < .05) return;
    vec3 a = cutAt.xyz - cameraPosition; float len = length(a); a /= len; vec3 d = w - cameraPosition; float t = dot(d, a);
    if (t > len - .5 || t < 0. || (least == 0. && w.y < cutFeet + .15 && cameraPosition.y > cutFeet)) return;
    float grit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
    if (length(d - a * t) / max(t, .05) * len < open - .5 * grit) discard;
  }`;
const LAND = `
  uniform highp sampler2D land; uniform sampler2D tint, info;
  vec2 onMap(vec2 p) { return ((p + ${HALF}.) / ${S}. + .5) / ${N}.; }
  float ground(vec2 p) { vec2 q = clamp((p + ${HALF}.) / ${S}., 0., ${N - 2}.); ivec2 i = ivec2(q); vec2 f = q - vec2(i); float a = texelFetch(land, i, 0).r, b = texelFetch(land, i + ivec2(1, 0), 0).r, c = texelFetch(land, i + ivec2(0, 1), 0).r, d = texelFetch(land, i + 1, 0).r; return f.x + f.y < 1. ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1. - f.x) + (b - d) * (1. - f.y); }`;
const BUMP = (k) => `{ vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition)); vec2 dh = vec2(dFdx(relief), dFdy(relief)) * ${k};
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (clamp(dh.x, -.7, .7) * r1 + clamp(dh.y, -.7, .7) * r2)); }`;

// ---- The ground ---------------------------------------------------------------------------
const TURF = { deepwood: 0x4a6a2b, birch: 0x889a3a, blossom: 0x7fa04c, vale: 0x79a83a, heath: 0x938c4c, marsh: 0x5f7640, mesa: 0xbd7643, glen: 0x4a7a5c, coast: 0x83a350, peaks: 0x6d7c50 };
function groundMaps(w) {
  const T = new Uint8Array(N * N * 4), I = new Uint8Array(N * N * 4), { h } = w, c = new Float32Array(N * N * 3), kinds = w.regions.map((q) => rgb(TURF[q.kind]));
  for (let k = 0; k < N * N; k++) { const q = kinds[w.biome[k]]; c[k * 3] = q[0]; c[k * 3 + 1] = q[1]; c[k * 3 + 2] = q[2]; }
  // Let neighbouring regions run into each other
  const R = 7, line = new Float32Array(N * 3);
  for (const [a, b] of [[1, N], [N, 1]]) for (let j = 0; j < N; j++) { const s = [0, 0, 0], at = (i) => (j * b + min(N - 1, max(0, i)) * a) * 3; for (let i = -R; i <= R; i++) for (let q = 0; q < 3; q++) s[q] += c[at(i) + q]; for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) { line[i * 3 + q] = s[q] / (2 * R + 1); s[q] += c[at(i + R + 1) + q] - c[at(i - R) + q]; } for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) c[at(i) + q] = line[i * 3 + q]; }
  // Long shadows of the hills, found once by walking towards the sun
  const [sx, sy, sz] = w.mood.sun, l = hypot(sx, sz) || 1, dx = sx / l, dz = sz / l, up = (sy / l) * S;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, gx = (h[j * N + min(N - 1, i + 1)] - h[j * N + max(0, i - 1)]) / (2 * S), gz = (h[min(N - 1, j + 1) * N + i] - h[max(0, j - 1) * N + i]) / (2 * S), m = Math.sqrt(gx * gx + gz * gz + 1);
    let lit = 1; for (let t = 3; t < 110; t += 2 + t * 0.12) { const x = floor(i + dx * t), z = floor(j + dz * t); if (x < 0 || z < 0 || x >= N || z >= N) break; lit = min(lit, 0.5 + (h[k] + 1.5 + up * t - h[z * N + x]) / (1.5 + t * 0.12)); if (lit <= 0) break; }
    for (let q = 0; q < 3; q++) T[k * 4 + q] = Math.sqrt(c[k * 3 + q]) * 255; T[k * 4 + 3] = min(255, (w.grass[k] / 1.6) * 255);
    I[k * 4] = (-gx / m) * 127 + 128; I[k * 4 + 1] = (-gz / m) * 127 + 128; I[k * 4 + 2] = w.path[k] * 255; I[k * 4 + 3] = max(0, min(1, lit)) * 255;
  }
  const tex = (d, format, type, f) => { const t = new THREE.DataTexture(d, N, N, format, type); t.minFilter = t.magFilter = f; t.needsUpdate = true; return t; };
  for (const t of [land, tint, info]) t.value?.dispose();
  land.value = tex(h, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); tint.value = tex(T, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); info.value = tex(I, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
}
const CH = 32, LODS = [1, 2, 4, 8];
let plates = null;
function groundMesh(w) {
  // Shared square grids with a hanging skirt; the vertex shader reads the height map.
  plates ||= LODS.map((s) => { const n = CH / s, pos = [], idx = [], id = (i, j) => (j + 1) * (n + 3) + i + 1; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) pos.push(min(n, max(0, i)) * s * S, i < 0 || j < 0 || i > n || j > n ? -1 : 0, min(n, max(0, j)) * s * S); for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i + 1, j), id(i, j + 1)); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); return g; });
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.97 });
  mat.onBeforeCompile = (s) => {
    link(s); s.uniforms.earth = { value: grain("earth") }; s.uniforms.rock = { value: grain("rock") };
    s.vertexShader = `varying vec3 wp;${LAND}\n` + s.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position; vec2 at = (modelMatrix * vec4(position, 1.)).xz; transformed.y = ground(at) + position.y * 7.; wp = vec3(at.x, transformed.y, at.y);");
    s.fragmentShader = `varying vec3 wp; uniform sampler2D earth, rock;${LAND}${NOISE} vec4 inf; float relief = 0., lit = 1.;\n` + s.fragmentShader
      .replace("#include <color_fragment>", `
        inf = texture2D(info, onMap(wp.xz)); vec3 wn = vec3(inf.x * 2. - 1.004, 0., inf.y * 2. - 1.004); wn.y = sqrt(max(.02, 1. - dot(wn.xz, wn.xz)));
        vec4 tn = texture2D(tint, onMap(wp.xz)); vec3 turf = tn.rgb * tn.rgb; float far = length(wp - cameraPosition), big = n2(wp.xz * .045), mid = n2(wp.xz * .31), tiny = n2(wp.xz * 2.7);
        vec3 er = texture2D(earth, wp.xz * .31).rgb * 1.5, er2 = texture2D(earth, wp.xz * .057).rgb * 1.5;
        vec3 bw = pow(abs(wn), vec3(4.)); bw /= bw.x + bw.y + bw.z; vec3 rk = (texture2D(rock, wp.zy * .13).rgb * bw.x + texture2D(rock, wp.xz * .13).rgb * bw.y + texture2D(rock, wp.xy * .13).rgb * bw.z) * 1.6; rk *= mix(vec3(1.), (texture2D(rock, wp.zy * .027).rgb * bw.x + texture2D(rock, wp.xz * .027).rgb * bw.y + texture2D(rock, wp.xy * .027).rgb * bw.z) * 1.6, .7);
        float red = smoothstep(1.35, 2.2, turf.r / max(turf.g, .01));
        // Turf in broad drifts of colour, sandy on the red ground
        vec3 grass = turf * (.62 + .5 * big + .3 * mid) * mix(er2, vec3(1.), .4) * (.82 + .3 * tiny); grass = mix(grass, grass * vec3(1.35, 1.12, .6), smoothstep(.5, .85, n2(wp.xz * .021 + 7.)) * .5 * (1. - red)); vec3 dirt = mix(vec3(.24, .16, .095), vec3(.42, .2, .1), red) * er;
        float strata = n2(vec2(wp.y * .55 + n2(wp.xz * .06) * 3., 1.)) * .5 + n2(vec2(wp.y * 1.9 + mid, 5.)) * .3; vec3 stone = mix(vec3(.27, .26, .245), vec3(.5, .22, .12), red) * rk * (.62 + .85 * strata); stone = mix(stone, turf * .55 * rk, smoothstep(.55, .8, n2(wp.xz * .12 + wp.y * .1)) * .55 * (1. - red));
        float bare = smoothstep(.86, .72, wn.y + (mid - .5) * .12 + (tiny - .5) * .05); vec3 col = mix(grass, dirt, smoothstep(.2, .65, inf.z + (tiny - .5) * .35)); col = mix(col, mix(dirt, stone, .5), smoothstep(.93, .84, wn.y + (mid - .5) * .1) * .45);
        col = mix(col, stone, bare);
        float beach = smoothstep(3.6, 1.7, wp.y + (mid - .5) * 1.6) * (1. - bare) * smoothstep(.3, .08, tn.a); vec3 sand = vec3(.62, .5, .32) * (.8 + .25 * er.r) * (1. + .1 * sin(wp.x * .9 + wp.z * 1.7 + mid * 6.)); col = mix(col, sand, beach); col = mix(col, col * vec3(.45, .5, .55), smoothstep(.35, -.4, wp.y));
        float snow = smoothstep(94., 116., wp.y + (big - .5) * 34. + (mid - .5) * 9.) * smoothstep(.5, .74, wn.y + (mid - .5) * .16); col = mix(col, vec3(.8, .86, .95) * (.9 + .12 * tiny), snow);
        diffuseColor.rgb = col; relief = (mix(er.r * .5, rk.r * 1.2, bare) + tiny * .15) * .1 * (1. - snow * .8); lit = inf.w;`)
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz), nonPerturbedNormal = normal;")
      .replace("#include <normal_fragment_maps>", `if (far < 90.) ${BUMP("3.4")}`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= mix(.12, 1., lit);");
  };
  const g = new THREE.Group(), tiles = [];
  for (let j = 0; j < (N - 1) / CH; j++) for (let i = 0; i < (N - 1) / CH; i++) {
    let lo = 1e9, hi = -1e9; for (let b = 0; b <= CH; b += 2) for (let a = 0; a <= CH; a += 2) { const y = w.h[(j * CH + b) * N + i * CH + a]; lo = min(lo, y); hi = max(hi, y); }
    if (hi < -12) continue;
    const m = new THREE.Mesh(plates[3], mat), x = i * CH * S - HALF, z = j * CH * S - HALF; m.position.set(x, 0, z); m.receiveShadow = true; m.frustumCulled = false; m.updateMatrixWorld(); m.matrixAutoUpdate = false; g.add(m); tiles.push({ m, c: new THREE.Vector3(x + CH, (lo + hi) / 2, z + CH), r: hypot(CH * 1.42, (hi - lo) / 2 + 7) });
  }
  return { g, tiles, mat };
}

// ---- Solid things: one material that knows wood from thatch from stone ---------------------
function stuff() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (s) => {
    link(s); s.uniforms.rock = { value: grain("rock") }; s.uniforms.bark = { value: grain("bark") }; s.uniforms.earth = { value: grain("earth") };
    s.vertexShader = "attribute float mat; flat varying int vMat; varying vec3 wp, wn, lp, ln;\n" + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vMat = int(mat + .5); lp = transformed; ln = normal; vec4 wq = vec4(transformed, 1.); vec3 nq = normal;
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq; nq = mat3(instanceMatrix) * nq; lp *= length(instanceMatrix[1].xyz);
      #endif
      wp = (modelMatrix * wq).xyz; wn = normalize(mat3(modelMatrix) * nq);`);
    s.fragmentShader = `flat varying int vMat; varying vec3 wp, wn, lp, ln; uniform sampler2D rock, bark, earth; uniform float wind; float relief = 0., glow = 0., lit = 1.;${LAND}${NOISE}${CUT}
      vec3 tri(sampler2D t, vec3 p, vec3 b) { return (texture2D(t, p.zy).rgb * b.x + texture2D(t, p.xz).rgb * b.y + texture2D(t, p.xy).rgb * b.z) * 1.6; }\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 0.);")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 bw = pow(abs(normalize(ln)), vec3(4.)); bw /= bw.x + bw.y + bw.z; float across = abs(ln.x) > abs(ln.z) ? lp.z : lp.x, shade = 1., bump = 1.; vec3 tex = vec3(1.);
        if (vMat == 0 || vMat == 7 && false) { tex = tri(rock, lp * .3, bw) * mix(vec3(1.), tri(rock, lp * .07, bw), .6); shade = .72 + .5 * n2(vec2(lp.y * 1.3 + n2(lp.xz * .4) * 2., 2.)); bump = 1.3; }
        else if (vMat == 1) { tex = tri(rock, lp * .36, bw); float row = floor(lp.y / .46), u = across / .92 + mod(row, 2.) * .5 + .16 * n2(lp.xz * 1.7); vec2 cell = vec2(fract(u), fract(lp.y / .46 + .1 * n2(vec2(across * .7, row)))), e = min(cell, 1. - cell) * vec2(.92, .46) + (tex.r - .8) * .035; float gap = 1. - smoothstep(.0, .055, min(e.x, e.y)); shade = mix(.9, (.76 + .42 * hash(vec2(floor(u), row) + 7.)) * (1. - .5 * gap), step(abs(ln.y), .6)); }
        else if (vMat == 2) { tex = tri(bark, lp.yzx * vec3(.7, .7, .7), bw.yzx); float q = (abs(ln.y) > .6 ? lp.x : across) / .27, f = fract(q); shade = (.82 + .34 * hash(vec2(floor(q), 3.))) * (1. - .42 * (1. - smoothstep(0., .08, min(f, 1. - f)))); bump = .8; }
        else if (vMat == 3) { tex = tri(bark, lp * vec3(.42, .15, .42), bw); shade = .78 + .4 * n2(vec2(across, lp.y * .4)); bump = 1.8; if (diffuseColor.r > .5) { float bands = smoothstep(.62, .8, n2(vec2(across * 1.3, lp.y * 5.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .045, .04), bands); tex = mix(vec3(1.), tex, .3); } }
        else if (vMat == 4) { tex = tri(bark, lp * vec3(1.6, .32, 1.6), bw); float rr = fract(lp.y / .5 + .12 * n2(vec2(across * 2.3, 0.))); shade = (.78 + .4 * hash(floor(vec2(across / .13, lp.y / .5)))) * (.62 + .45 * smoothstep(0., .4, rr)); bump = 1.5; }
        else if (vMat == 5) { tex = mix(vec3(1.), tri(earth, lp * .5, bw), .35); shade = .88 + .2 * n2(lp.xz * .8 + lp.y); shade *= mix(.72, 1., smoothstep(-.1, 1.1, lp.y + n2(vec2(across * 2., 0.)) * .5)); bump = .4; }
        else if (vMat == 6) { tex = tri(earth, lp * .35, bw); shade = .7 + .5 * n2(wp.xz * .6) + .2 * n2(wp.xz * 4.); }
        else if (vMat == 7) { tex = mix(vec3(1.), tri(earth, lp * .4, bw), .3); vec2 cg = lp.xz * 1.1, ci = floor(cg), cc = ci + .3 + .4 * vec2(hash(ci), hash(ci + 7.)); float d1 = 1. - smoothstep(.17, .22, length(cg - cc) - .17 * (hash(ci + 3.) - .4)); if (max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b) > min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b) * 2.4) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .9, .72), d1 * step(.15, ln.y) * step(.35, hash(ci + 11.))); glow = .08; } else { shade = .8 + .3 * n2(vec2(atan(lp.x, lp.z) * 26., 1.)); glow = .1; } bump = .3; }
        else if (vMat == 8) { glow = 2.6; bump = 0.; } else if (vMat == 9) { shade = .82 + .22 * sin(across * 24.) * .3 + .2 * n2(lp.xy * 3.); bump = .3; }
        else if (vMat == 10) { shade = .8 + .4 * n2(lp.xz * 9.); } else if (vMat == 11) { shade = .8 + .6 * n2(lp.xy * 4. + lp.z); glow = 1.1; bump = .1; }
        relief = tex.r * .09 + shade * .1; relief *= bump; diffuseColor.rgb *= tex * shade;
        if (vMat < 5 || vMat == 12) { float m = smoothstep(.5, .95, wn.y + (n2(wp.xz * 1.1 + wp.y * .3) - .5) * 1.2) * (vMat == 0 ? .55 : vMat == 2 ? .1 : .4); vec4 tn = texture2D(tint, onMap(wp.xz)); diffuseColor.rgb = mix(diffuseColor.rgb, tn.rgb * tn.rgb * (.3 + .6 * tex.r), m); diffuseColor.rgb *= mix(vec3(1.), vec3(.5, .56, .46), smoothstep(1., -.1, wp.y - ground(wp.xz) + n2(wp.xz * 2.) * .5) * .6); }
        lit = texture2D(info, onMap(wp.xz)).w; if (wp.y > ground(wp.xz) + 6.) lit = min(1., lit + (wp.y - ground(wp.xz) - 6.) * .1);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n if (length(vViewPosition) < 60.) ${BUMP("4.")}`)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= mix(.12, 1., lit);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * glow;");
  };
  return mat;
}
const geo = (m) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(m.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(m.col, 3)); g.setAttribute("mat", new THREE.BufferAttribute(m.mat, 1)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); return g; };

// ---- Leaves ---------------------------------------------------------------------------------
function leaves(kind) {
  const mat = new THREE.MeshStandardMaterial({ map: spray(kind), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 1, alphaToCoverage: true });
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = "attribute vec3 lean; attribute float dim; varying vec3 vLean, wp; varying float vDim; uniform float wind; uniform vec4 touch[4];\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 rt = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float gust = sin(wind * 1.3 + rt.x * .21 + rt.z * .17 + position.y * .5) + .5 * sin(wind * 3.1 + position.x * 1.7 + position.z);
      transformed.xz += vec2(gust, cos(wind * 1.1 + rt.z + position.x)) * .012 * max(0., position.y); transformed.y += .02 * sin(wind * 2.3 + position.x * 2.);
      vec3 wc = (instanceMatrix * vec4(transformed, 1.)).xyz; for (int i = 0; i < 4; i++) { vec3 d = wc - touch[i].xyz - vec3(0., .5, 0.); float q = length(d); transformed += (d / max(q, .1)) * (1. - smoothstep(.2, 1.1, q)) * .22; }
      wp = (instanceMatrix * vec4(transformed, 1.)).xyz; vLean = mat3(instanceMatrix) * lean; vDim = dim;`);
    s.fragmentShader = `varying vec3 vLean, wp; varying float vDim; uniform vec3 sunDir, sunC; float lit = 1.;${LAND}${CUT}\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 1.1);")
      .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.a *= 1. + max(0., log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 256.)) * .42; diffuseColor.rgb *= vDim * 1.5; lit = mix(texture2D(info, onMap(wp.xz)).w, 1., smoothstep(4., 14., wp.y - ground(wp.xz)) * .4);")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize((viewMatrix * vec4(vLean, 0.)).xyz), nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= mix(.12, 1., lit);")
      .replace("#include <emissivemap_fragment>", "float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * sunC * (.03 + .32 * back) * lit;");
  };
  return mat;
}
// A crown as painted cards. Fewer and larger ones stand in for it at a distance.
function crown(k, detail, r) {
  const pos = [], uv = [], lean = [], dim = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(); let top = 0, cx = 0, cz = 0; for (const p of k.puffs || []) (top = max(top, p.y + p.r)), (cx += p.x / k.puffs.length), (cz += p.z / k.puffs.length);
  const low = (k.puffs || []).reduce((a, p) => min(a, p.y - p.r), 99), card = (x, y, z, w, h, rx, ry, rz, n, d, foot = false) => { const o = pos.length / 3; q.setFromEuler(e.set(rx, ry, rz, "YXZ")); for (const [a, b] of [[-0.5, foot ? 0 : -0.5], [0.5, foot ? 0 : -0.5], [0.5, foot ? 1 : 0.5], [-0.5, foot ? 1 : 0.5]]) { v.set(a * w, b * h, 0).applyQuaternion(q); pos.push(x + v.x, y + v.y, z + v.z); uv.push(a + 0.5, foot ? b : b + 0.5); lean.push(...n); dim.push(d); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  if (k.pine) {
    const { h, w } = k.pine, rows = [19, 12, 7][detail], base = h * 0.14; for (let i = 0; i < rows; i++) { const u = i / (rows - 1), y = base + (h - base) * u ** 0.9, R = w * (1 - u) ** 0.85 + 0.25, m = max(3, Math.round([11, 7, 5][detail] * (1 - u * 0.6))); for (let j = 0; j < m; j++) { const a = (j / m) * 6.283 + i * 1.3 + r.next() * 0.3, c = Math.cos(a), s = Math.sin(a), L = R * (0.9 + r.next() * 0.25) * [1, 1.15, 1.3][detail]; card(c * 0.05, y + 0.25, s * 0.05, L * [0.95, 1.25, 1.5][detail], L * 1.12, 1.95 - u * 0.75, Math.PI / 2 - a, (r.next() - 0.5) * 0.3, [c * 0.7, 0.75, s * 0.7], 0.6 + u * 0.5 + r.next() * 0.18, true); } } card(0, h * 0.9, 0, 0.9, h * 0.16, 0, 0.4, 0, [0, 1, 0], 1.1, true);
  } else if (k.palm) for (let i = 0; i < 11; i++) { const a = i * 0.571 * 1.0, c = Math.cos(a), s = Math.sin(a); card(k.palm.x, k.palm.y + 0.1, 0, 1.3, 3.6, 1.35 + (i % 3) * 0.35, Math.PI / 2 - a, 0, [c * 0.5, 0.8, s * 0.5], 0.85 + r.next() * 0.3, true); }
  for (const p of k.puffs || []) {
    const n = max(1, Math.round((4 + p.r * p.r * 3.4 + p.r * 2) * [1, 0.34, 0.12][detail] * (k.cards ? 0.8 : 1) * (k.dense && detail === 0 ? k.dense : 1))), size = (0.7 + p.r * 0.5) * [1, 1.6, 2.5][detail] * (k.dense ? 0.8 : 1);
    for (let i = 0; i < n; i++) { const u = r.next() * 2 - 1, a = r.next() * 6.283, s = Math.sqrt(1 - u * u), d = p.r * (detail === 2 ? 0.35 : 0.3 + 0.62 * Math.sqrt(r.next())), x = Math.cos(a) * s, z = Math.sin(a) * s, sz = size * (0.75 + r.next() * 0.5), y = p.y + u * d * (p.droop ? 1.2 : 0.75), hy = (y - low) / max(1, top - low); let nx = x * 0.6 + (p.x - cx) * 0.18, nz = z * 0.6 + (p.z - cz) * 0.18; card(p.x + x * d, y, p.z + z * d, sz, sz, r.next() * 6.28, r.next() * 6.28, r.next() * 6.28, [nx, 0.45 + u * 0.55, nz], (0.52 + 0.5 * hy + 0.16 * u) * (0.82 + r.next() * 0.36)); }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(lean, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("lean", new THREE.Float32BufferAttribute(lean, 3)); g.setAttribute("dim", new THREE.Float32BufferAttribute(dim, 1)); g.setIndex(idx); return g;
}
const LEAF = { deepwood: [0x466f2c, 0x5b8a36, 0x35602c, 0x78963a], birch: [0xe2b23c, 0xd59a2e, 0xc9b443, 0xe8c65a], blossom: [0xf0a2ba, 0xe88aa9, 0xf7c8d2, 0xf3b4b4], vale: [0x76a63e, 0x8fb545, 0x639639], heath: [0x8a8a4a, 0xa0924c, 0x8f6f8a], marsh: [0x6f8c46, 0x87994c, 0x5a7a48], mesa: [0x9c9048, 0xb08a3e, 0x86864a], glen: [0x3f8f80, 0x5a74b8, 0x8a62b0], coast: [0x5e8a4a, 0x769a50], peaks: [0x3a664a, 0x4a7650] }, PINE = [0x3b6a37, 0x4a7a3c, 0x33603a, 0x5d8644];

// ---- Grass: tapered blades, thick underfoot, drawn only around the camera --------------------
function meadow(G, cell, blades, wide, inner = 0) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], r = stream("blades", G);
  for (let b = 0; b < blades; b++) { const a = r.next() * 6.28, c = Math.cos(a), s = Math.sin(a), ox = (r.next() - 0.5) * cell * 1.5, oz = (r.next() - 0.5) * cell * 1.5, h = 0.6 + r.next() * 0.55, o = pos.length / 3 / 1, k = b / blades; for (const [x, y] of [[-1, 0], [1, 0], [-0.75, 0.5], [0.75, 0.5], [0, 1]]) pos.push(ox + x * c * wide, y * h, oz + x * s * wide); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); g.instanceCount = G * G;
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), R = (G * cell) / 2;
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = `uniform vec3 eye; uniform float wind; uniform vec4 touch[4]; varying vec3 vCol, wp; varying float vUp, vLit;${LAND}${NOISE}\n` + s.vertexShader.replace("#include <beginnormal_vertex>", `
        vec2 cellAt = floor(eye.xz / ${cell.toFixed(2)}) + vec2(float(gl_InstanceID % ${G}), float(gl_InstanceID / ${G})) - ${(G / 2).toFixed(1)}; vec2 rnd = vec2(hash(cellAt + 1.7), hash(cellAt + 91.3)); vec2 root = (cellAt + rnd) * ${cell.toFixed(2)}; float gone = length(root - eye.xz);
        vec4 tn = textureLod(tint, onMap(root), 0.), inf = textureLod(info, onMap(root), 0.); vec3 objectNormal = vec3(inf.x * 2. - 1., 0., inf.y * 2. - 1.); objectNormal.y = sqrt(max(.05, 1. - dot(objectNormal.xz, objectNormal.xz)));`)
      .replace("#include <begin_vertex>", `
        float tall = tn.a * 1.6 * (.62 + .7 * rnd.x) * (1. - smoothstep(${(R * 0.72).toFixed(1)}, ${(R * 0.98).toFixed(1)}, gone)) * smoothstep(${(inner * 0.7 - 1).toFixed(1)}, ${inner.toFixed(1)}, gone + .001); vec3 transformed = vec3(0., -900., 0.);
        if (tall > .09) {
          float a = rnd.y * 6.28, up = position.y; mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a)); vec2 o = m * position.xz; float y = ground(root + o);
          float wave = n2(root * .07 - vec2(wind * .55, wind * .3)), sway = (wave - .35) * .75 + .1 * sin(wind * 3.1 + rnd.x * 20.); vec2 bend = vec2(.8, .5) * sway * tall; vec2 push = vec2(0.); float flat1 = 1.;
          for (int i = 0; i < 4; i++) { vec3 d = vec3(root + o, y).xzy - touch[i].xyz; float q = length(d.xz), k = (1. - smoothstep(.15, .85, q)) * step(abs(d.y), 1.4); push += d.xz / max(q, .05) * k * .5; flat1 -= k * .45; }
          vec2 way = touch[0].xz - eye.xz; float lw = max(length(way), .1), along = dot(root + o - eye.xz, way) / lw, aside = length(root + o - eye.xz - way / lw * along); flat1 = min(flat1, mix(.22, 1., max(smoothstep(.5, 1.3, aside), smoothstep(lw - 1.1, lw - .3, along)))); flat1 *= .3 + .7 * smoothstep(.6, 2.2, length(root + o - eye.xz));
          transformed = vec3(root.x + o.x, y - .04 + up * tall * flat1, root.y + o.y); transformed.xz += (bend + push * tall) * up * up;
          vec3 c = tn.rgb * tn.rgb; vCol = c * mix(.42, 1.5 + .35 * wave, up) * (.8 + .4 * rnd.y); vCol = mix(vCol, vCol * vec3(1.35, 1.14, .55), smoothstep(.85, 1.4, tall) * .7 * up);
          float bloom = step(.968, hash(cellAt + 5.)) * step(.42, up) * step(.35, n2(root * .05)); vec3 fl = hash(cellAt + 9.) < .3 ? vec3(1., .8, .15) : hash(cellAt + 9.) < .6 ? vec3(.95, .95, 1.) : hash(cellAt + 9.) < .82 ? vec3(.62, .3, .95) : vec3(1., .28, .3); vCol = mix(vCol, fl, bloom * smoothstep(.4, .9, up));
        } else vCol = vec3(0.); vUp = position.y; vLit = inf.w; wp = transformed;`);
    s.fragmentShader = `varying vec3 vCol, wp; varying float vUp, vLit; uniform vec3 sunDir, sunC;\n` + s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb = vCol;")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= mix(.12, 1., vLit);")
      .replace("#include <emissivemap_fragment>", "float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 4.); totalEmissiveRadiance += vCol * sunC * back * vUp * .5 * vLit;");
  };
  mat.customProgramCacheKey = () => "meadow" + G;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return m;
}

// ---- Water ------------------------------------------------------------------------------------
function waters(w) {
  const pos = [], idx = [], id = new Map(), { h, wet } = w, L = (i, j) => { const k = j * N + i; if (wet[k] > 0.05) return wet[k]; let s = 0, n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const v = wet[min(N - 1, max(0, j + b)) * N + min(N - 1, max(0, i + a))]; if (v > 0.05) (s += v), n++; } return n ? s / n : 0; };
  const p = (i, j) => { const k = j * N + i; if (!id.has(k)) (id.set(k, pos.length / 3), pos.push(i * S - HALF, L(i, j), j * S - HALF)); return id.get(k); };
  for (let j = 1; j < N - 2; j++) for (let i = 1; i < N - 2; i++) { const k = j * N + i; let any = false; for (const q of [k, k + 1, k + N, k + N + 1]) if (wet[q] > 0.05 && h[q] < wet[q] + 0.02) any = true; if (!any) continue; const a = p(i, j), b = p(i + 1, j), c = p(i, j + 1), d = p(i + 1, j + 1); idx.push(a, c, b, d, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, fogC: { value: new THREE.Color(w.mood.fog) }, haze: { value: 0.0016 }, deep: { value: new THREE.Color(w.mood.night ? 0x0a2238 : 0x0e5566) }, pale: { value: new THREE.Color(w.mood.night ? 0x1c5060 : 0x3fa39a) } },
    vertexShader: "varying vec3 wp; void main() { vec4 q = modelMatrix * vec4(position, 1.); wp = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }",
    fragmentShader: `varying vec3 wp; uniform float wind, haze; uniform vec3 sunDir, sunC, low, high, fogC, deep, pale;${LAND}${NOISE}
      float hh(vec2 p) { p = mat2(.8, .6, -.6, .8) * p; return n2(p * .55 + wind * .22) + .55 * n2(mat2(.36, .93, -.93, .36) * p * 1.4 - wind * vec2(.3, .22)) + .22 * n2(p * 3.9 + wind * .6); }
      void main() {
        bool out1 = abs(wp.x) > ${HALF - 3}. || abs(wp.z) > ${HALF - 3}.; float bed = out1 ? -15. : ground(wp.xz), d = wp.y - bed; if (d < -.3) discard;
        vec3 v = cameraPosition - wp; float far = length(v); v /= far; float calm = 1. / (1. + far * .012), e = .2, a = hh(wp.xz); vec3 fall = normalize(cross(dFdx(wp), dFdy(wp))); float steep = smoothstep(.985, .86, abs(fall.y));
        vec3 n = normalize(vec3((a - hh(wp.xz + vec2(e, 0.))) * calm, .62, (a - hh(wp.xz + vec2(0., e))) * calm)); float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.); vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 col = mix(pale, deep, smoothstep(.2, 6., d)) * (.35 + .65 * sunC.g); vec3 sky = mix(low, high, pow(r.y, .55)); float cl = n2(r.xz / (r.y + .25) * 1.5 + wind * .006); sky = mix(sky, vec3(1.) * low.g, smoothstep(.5, .9, cl) * .35); col = mix(col, sky, f * .85);
        col += sunC * (pow(max(dot(r, sunDir), 0.), 260.) * 7. + pow(max(dot(r, sunDir), 0.), 24.) * .12);
        float lap = sin(d * 7. - wind * 1.6 + n2(wp.xz * .6) * 5.) * .5 + .5, foam = smoothstep(.75, .0, d) * (.35 + .65 * lap) * smoothstep(.25, .6, n2(wp.xz * 2.2 + wind * .15)); foam = max(foam, steep * (.45 + .55 * n2(vec2(wp.x + wp.z, wp.y * .8 + wind * 5.) * 1.4)));
        col = mix(col, vec3(.95) * (.25 + .75 * low), clamp(foam, 0., 1.) * .8); float k = 1. - exp(-pow(far * haze, 2.)); col = mix(col, fogC, k);
        gl_FragColor = vec4(col, mix(clamp(.35 + d * .42 + f * .4 + foam, 0., .97), 1., k));
      }` });
  const inland = new THREE.Mesh(g, mat), sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), mat); sea.position.y = -0.02; inland.frustumCulled = sea.frustumCulled = false; sea.renderOrder = 1; inland.renderOrder = 2;
  const o = new THREE.Group(); o.add(sea, inland); o.mat = mat; return o;
}
const SOFT = "varying vec4 c; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(c.rgb, c.a * (a * a * .6 + pow(a, 8.))); }";
function points(n, fill, vertex, uniforms = {}) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), k = new Float32Array(n * 4); for (let i = 0; i < n; i++) fill(i, (x, y, z) => p.set([x, y, z], i * 3), (...v) => k.set(v, i * 4)); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("k", new THREE.BufferAttribute(k, 4)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, ...uniforms }, vertexShader: `attribute vec4 k; varying vec4 c; uniform float wind, px; uniform vec3 eye;${vertex}`, fragmentShader: SOFT })); m.frustumCulled = false; m.renderOrder = 5; return m; }

export const CHARM = { frost: 0x8fe4ff, echo: 0xff9fe8, feather: 0xffe08a };
export function buildWorld(w) {
  groundMaps(w);
  const root = new THREE.Group(), ground = groundMesh(w), solid = stuff(), leaf = leaves("leaves"), frond = leaves("fern"), bough = leaves("needle"), sets = [], r = stream(w.seed, "crowns"), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3(), color = new THREE.Color(), shades = [solid, leaf, frond, bough, ground.mat];
  root.add(ground.g);
  // ---- Everything placed, sorted by shape
  const by = new Map(); for (const q of [...w.things, ...w.flora]) by.get(q.k)?.push(q) ?? by.set(q.k, [q]);
  for (const [k, list] of by) {
    const n = list.length, mats = new Float32Array(n * 16), cols = new Float32Array(n * 3), at = new Float32Array(n * 5), size = k.shape ? hypot(k.shape.r, max(-k.shape.lo[1], k.shape.hi[1])) : 2;
    list.forEach((q, i) => { M.compose(P.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.yaw), Z.setScalar(q.s)); M.toArray(mats, i * 16); const g = q.g != null ? w.regions[q.g].kind : w.regionAt(q.x, q.z).kind, pal = k.kind === "pine" ? PINE : k.kind === "palm" ? [0x6f9a45, 0x83a648] : k.kind === "elder" ? [LEAF[g][0], LEAF[g][1]] : LEAF[g]; color.set(pal[floor(((q.t ?? (q.x * 0.37 + 900) % 1) * 97) % pal.length)]).multiplyScalar(0.85 + 0.3 * (((q.x * 7.1 + q.z * 3.3) % 1 + 1) % 1)); color.toArray(cols, i * 3); at.set([q.x, q.y + size * q.s * 0.45, q.z, size * q.s * 1.15, q.s], i * 5); });
    const lod = [], add = (g, m, from, to, cast, dye) => { if (!g) return; const mesh = new THREE.InstancedMesh(g, m, n); mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (dye) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); root.add(mesh); lod.push({ mesh, from, to, dye }); };
    const small = size < 4 && !k.tree, a = min(150, 34 + size * 3.4), end = small ? 130 + size * 60 : 1300;
    add(geo(k.mesh), solid, 0, k.far ? a : end, true); if (k.far) add(geo(k.far), solid, a, end, false);
    if (k.puffs?.length || k.pine || k.palm) { const m = k.pine ? bough : k.palm ? frond : leaf, c = k.soft ? 45 : 48 + size * 1.2; add(crown(k, 0, r), m, 0, c, true, true); add(crown(k, 1, r), m, c, k.soft ? 200 : c + 130, false, true); if (!k.soft) add(crown(k, 2, r), m, c + 130, 1300, false, true); }
    sets.push({ n, mats, cols, at, lod });
  }
  // ---- Ropes, rising air, charms, the mill
  const rope = { pos: [], nor: [], col: [], mat: [], idx: [] };
  for (const q of w.ropes) { const n = q.steep ? 6 : 26, base = rope.pos.length / 3; for (let i = 0; i <= n; i++) { const p = ropeAt(q, i / n), o = ropeAt(q, min(1, i / n + 0.01)), z = ropeAt(q, max(0, i / n - 0.01)), t = new THREE.Vector3(o.x - z.x, o.y - z.y, o.z - z.z).normalize(), s = new THREE.Vector3().crossVectors(t, Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize(), u = new THREE.Vector3().crossVectors(s, t); for (let k = 0; k < 5; k++) { const a = k * 1.2566, c = Math.cos(a), e = Math.sin(a), nn = [s.x * c + u.x * e, s.y * c + u.y * e, s.z * c + u.z * e]; rope.pos.push(p.x + nn[0] * 0.055, p.y + nn[1] * 0.055, p.z + nn[2] * 0.055); rope.nor.push(...nn); rope.col.push(0.62, 0.42, 0.2); rope.mat.push(9); } if (i) for (let k = 0; k < 5; k++) { const b = base + (i - 1) * 5, j = (k + 1) % 5; rope.idx.push(b + k, b + j, b + 5 + k, b + j, b + 5 + j, b + 5 + k); } } }
  const rm = new THREE.Mesh(geo({ pos: Float32Array.from(rope.pos), nor: Float32Array.from(rope.nor), col: Float32Array.from(rope.col), mat: Float32Array.from(rope.mat), idx: Uint32Array.from(rope.idx) }), solid); rm.castShadow = true; rm.frustumCulled = false; root.add(rm);
  const spins = w.spins.map((q) => { const m = new THREE.Mesh(geo(q.mesh), solid); m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw; m.castShadow = true; root.add(m); return m; });
  const per = 90, air = points(max(1, w.updrafts.length * per), (i, at, k) => { const u = w.updrafts[floor(i / per)], a = i * 2.4; if (!u) return; at(u.x, u.y, u.z); k(a, u.r * (0.25 + 0.75 * ((i * 0.618) % 1)), u.h - u.y, (i * 0.377) % 1); }, `void main() { float t = fract(k.w + wind * .13), a = k.x + t * 7.; vec3 p = position + vec3(cos(a) * k.y, t * k.z, sin(a) * k.y); vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * .34 / -q.z, 1.5, 60.); c = vec4(.75, .95, 1., .5 * smoothstep(0., .08, t) * smoothstep(1., .7, t)); }`); root.add(air);
  const wild = { deepwood: [1, 0.9, 0.5], blossom: [1, 0.55, 0.7], glen: [0.4, 1, 0.9], marsh: [0.6, 1, 0.5], birch: [1, 0.8, 0.3] }, motes = points(420, (i, at, k) => { at((i * 0.618) % 1, (i * 0.377) % 1, (i * 0.7549) % 1); k(i % 7, i * 1.7, 0, 0); }, `uniform vec3 hue; uniform float amt; void main() { vec3 B = vec3(46., 16., 46.), p = position * B + vec3(sin(wind * .4 + k.y), wind * -.12, cos(wind * .33 + k.y)) * 1.6; p = eye + mod(p - eye, B) - B * .5; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * .05 / -q.z, 1., 14.); c = vec4(hue, amt * (.55 + .45 * sin(wind * 1.7 + k.y * 3.)) * smoothstep(23., 12., length(q.xyz))); }`, { hue: { value: new THREE.Color(1, 0.9, 0.6) }, amt: { value: 0.5 } }); root.add(motes);
  const halo = points(max(1, w.lights.length + w.charms.length), (i, at, k) => { const l = w.lights[i], q = w.charms[i - w.lights.length]; if (l) { color.set(l.c); at(l.x, l.y, l.z); k(color.r, color.g, color.b, l.r > 12 ? 3.2 : 1.1); } else if (q) { color.set(CHARM[q.kind]); at(q.x, q.y + 0.1, q.z); k(color.r, color.g, color.b, 1.5); } }, `uniform float dark; void main() { vec4 q = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = k.w > 90. ? 0. : clamp(px * k.w * 1.5 / -q.z, 2., 700.); c = vec4(k.rgb, mix(.16, .42, dark) * (.92 + .08 * sin(wind * 9. + position.x))); }`, { dark: { value: w.mood.night ? 1 : 0.2 } }); root.add(halo);
  const orb = new THREE.OctahedronGeometry(0.16, 1), petal = new THREE.SphereGeometry(0.15, 7, 5).scale(1, 0.3, 0.55).translate(0.2, -0.12, 0), charms = w.charms.map((q) => { const g = new THREE.Group(), c = CHARM[q.kind]; g.add(new THREE.Mesh(orb, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8 }))); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(petal, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: c, emissiveIntensity: 0.35, roughness: 0.6 })); m.rotation.y = i * 1.047; g.add(m); } g.position.set(q.x, q.y, q.z); root.add(g); return g; });
  const water = waters(w); root.add(water);
  const lawn = [meadow(190, 0.36, 4, 0.021), meadow(150, 0.95, 5, 0.05, 30)]; lawn.forEach((m) => root.add(m));
  const box = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(); let beat = 0;
  root.userData = {
    lawn, water, charms, halo, motes, ground,
    charm(i, on) { if (!charms[i]) return; charms[i].visible = on; halo.geometry.attributes.k.setW(w.lights.length + i, on ? 1.5 : 99); halo.geometry.attributes.k.needsUpdate = true; },
    // Choose what to draw, and in how much detail
    pick(cam, force, detail = 1) {
      if (!force && ++beat % 3) return;
      box.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z;
      for (const t of ground.tiles) { ball.center.copy(t.c); ball.radius = t.r + 6; t.m.visible = box.intersectsSphere(ball); if (!t.m.visible) continue; const d = max(0, hypot(t.c.x - ex, t.c.z - ez) - CH * 1.42); t.m.geometry = plates[d < 90 * detail ? 0 : d < 210 * detail ? 1 : d < 430 * detail ? 2 : 3]; }
      for (const s of sets) {
        for (const l of s.lod) l.k = 0;
        for (let i = 0; i < s.n; i++) {
          const x = s.at[i * 5], y = s.at[i * 5 + 1], z = s.at[i * 5 + 2], R = s.at[i * 5 + 3], d = Math.sqrt((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2);
          if (d > 55 + R) { ball.center.set(x, y, z); ball.radius = R + 3; if (!box.intersectsSphere(ball)) continue; }
          for (const l of s.lod) if (d >= l.from * detail && d < (l.to > 1200 ? l.to : l.to * detail)) { l.mesh.instanceMatrix.array.set(s.mats.subarray(i * 16, i * 16 + 16), l.k * 16); if (l.dye) l.mesh.instanceColor.array.set(s.cols.subarray(i * 3, i * 3 + 3), l.k * 3); l.k++; }
        }
        for (const l of s.lod) { l.mesh.count = l.k; l.mesh.visible = l.k > 0; if (!l.k) continue; l.mesh.instanceMatrix.clearUpdateRanges(); l.mesh.instanceMatrix.addUpdateRange(0, l.k * 16); l.mesh.instanceMatrix.needsUpdate = true; if (l.dye) { l.mesh.instanceColor.clearUpdateRanges(); l.mesh.instanceColor.addUpdateRange(0, l.k * 3); l.mesh.instanceColor.needsUpdate = true; } }
      }
    },
    tick(t, focus) { wind.value = t; spins.forEach((m) => (m.rotation.z = t * 0.5)); charms.forEach((g, i) => { if (!g.visible) return; g.rotation.y = t * 0.9 + i; g.position.y = w.charms[i].y + Math.sin(t * 1.7 + i) * 0.07; }); const h = wild[w.regionAt(focus.x, focus.z).kind] || [1, 0.92, 0.7], u = motes.material.uniforms; u.hue.value.lerp(color.setRGB(...h), 0.02); u.amt.value = w.mood.night ? 0.9 : 0.42; },
    dispose() { root.traverse((m) => { if (m.geometry && !plates.includes(m.geometry)) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.material && !shades.includes(m.material)) m.material.dispose(); }); shades.forEach((m) => m.dispose()); },
  };
  return root;
}
// One loose thing you can carry, drawn with the same material as the world.
let loose = null;
export function propObject(k) { loose ||= stuff(); const m = new THREE.Mesh((k.drawn ||= geo(k.mesh)), loose); m.castShadow = m.receiveShadow = true; return m; }

const QUAD = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
export class Stage {
  constructor(canvas) {
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 2600);
    this.hemi = new THREE.HemisphereLight(0xfffcee, 0x948da9, 1.2);
    this.sun = new THREE.DirectionalLight(0xffe1a8, 4.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.08;
    this.sun.shadow.radius = 2.2;
    Object.assign(this.sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
    this.lamps = Array.from({ length: 4 }, () => Object.assign(new THREE.PointLight(0xffffff, 0, 14, 1.5), { lamp: null }));
    this.near = new THREE.PointLight(0xffe8c4, 1.2, 6, 1.4);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2300, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, haze: { value: new THREE.Color() }, night: { value: 0 } },
      vertexShader: "varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; uniform vec3 high, low, sunDir, sunC, haze; uniform float wind, night;${NOISE}
        float puff(vec2 p) { return n2(p) * .5 + n2(p * 2.1 + 3.) * .27 + n2(p * 4.3) * .14 + n2(p * 9.) * .09; }
        void main() {
          vec3 n = normalize(d); float s = max(dot(n, sunDir), 0.); vec3 c = mix(low, high, pow(clamp(n.y * 1.15, 0., 1.), .5));
          vec2 p = n.xz / (max(n.y, 0.) + .16) * 1.25 + wind * .004; float k = puff(p), k2 = puff(p + sunDir.xz * .16); float body = smoothstep(.47, .72, k) * smoothstep(.0, .2, n.y);
          vec3 cloud = mix(mix(high, low, .55) * mix(.85, .5, night), mix(vec3(1.), sunC / max(sunC.r, .01), .5) * mix(1.12, .35, night), clamp(.55 + (k - k2) * 3.2, 0., 1.)); c = mix(c, cloud, body * .85);
          c += sunC * (pow(s, 5.) * .1 + pow(s, 50.) * .3 * (1. - body * .5) + smoothstep(.9988, .9994, s) * mix(3., 2.4, night) * (1. - body));
          vec2 g = floor(n.xz / (n.y + .4) * 130.); c += night * step(.9962, hash(g)) * smoothstep(.05, .4, n.y) * (1. - body) * (.5 + .5 * sin(wind * 2. + hash(g + 3.) * 40.));
          c = mix(haze, c, smoothstep(-.02, .16, n.y)); gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sky, this.near, ...this.lamps);
    this.dust();
    this.finish();
    this.flocks = [];
    this.scale = min(devicePixelRatio, 1.5);
    this.level = +(localStorage["hs.quality"] || 2);
    this.slow = 0; this.open = 0;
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
        col *= mix(exp(-sum * .2), 1., smoothstep(30., 70., -pos.z));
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
    const { gl, cam } = this; gl.setPixelRatio(this.scale); gl.setSize(innerWidth, innerHeight);
    const w = max(2, Math.round(innerWidth * this.scale)), h = max(2, Math.round(innerHeight * this.scale)); this.frame.setSize(w, h); this.blur.forEach((b) => b.setSize(w >> 2, h >> 2));
    cam.aspect = innerWidth / innerHeight; this.grade.u.ratio.value = cam.aspect; px.value = h; cam.updateProjectionMatrix();
  }
  // 0 fast, 1 balanced, 2 best
  quality(q) { this.level = q; this.scale = min(devicePixelRatio, [0.8, 1.1, 1.5][q]); const plain = q === 0; if (!!this.grade.mat.defines.PLAIN !== plain) { plain ? (this.grade.mat.defines.PLAIN = 1) : delete this.grade.mat.defines.PLAIN; this.grade.mat.needsUpdate = true; } this.lawns(); this.slow = 0; this.resize(); }
  lawns() { this.world?.userData.lawn.forEach((m, i) => (m.visible = i === 1 ? this.level > 0 : true)); }
  load(w) {
    if (this.world) (this.scene.remove(this.world), this.world.userData.dispose());
    this.world = buildWorld(w); this.w = w; this.lamps.forEach((l) => ((l.lamp = null), (l.intensity = 0))); this.clouds = []; this.wipe(); this.scene.add(this.world); this.lawns();
    const t = w.mood, night = t.night ? 1 : 0, u = this.sky.material.uniforms; low.value.set(t.sky[1]); high.value.set(t.sky[0]); u.haze.value.set(t.fog); u.night.value = this.grade.u.night.value = night;
    this.scene.fog = new THREE.FogExp2(t.fog, night ? 0.002 : 0.0016); this.world.userData.water.mat.uniforms.haze.value = this.scene.fog.density; this.sun.color.set(t.light); this.sun.intensity = t.power; sunC.value.set(t.light).multiplyScalar(t.power / 4);
    this.hemi.intensity = t.fill * (night ? 1.3 : 1.6); this.hemi.color.set(night ? 0x9fbcf2 : 0xdfeaff); this.hemi.groundColor.set(t.ground); this.near.color.set(night ? 0xffd9a0 : 0xffe8c4); sunDir.value.set(...t.sun).normalize(); this.fresh = true;
  }
  // Startled birds: how everyone learns that somebody broke cover.
  flock(at, n = 26) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.16, 0.42, 0, -0.05, 0, 0, 0.16, -0.42, 0, -0.05, 0, 0, -0.16], 3)); g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: this.w.mood.night ? 0xcfe0ff : 0x2a2430, side: THREE.DoubleSide }), n); m.frustumCulled = false; this.scene.add(m); this.flocks.push({ m, t: 0, b: Array.from({ length: n }, (_, i) => ({ a: i * 2.4, r: 0.6 + Math.random() * 2, up: 4 + Math.random() * 3.5, s: 0.8 + Math.random() * 0.7, x: at.x, y: at.y + 0.4, z: at.z })) });
  }
  fly(dt) { const o = (this.o ||= new THREE.Object3D()); this.flocks = this.flocks.filter((f) => { f.t += dt; f.b.forEach((b, i) => { const a = b.a + f.t * (0.9 + b.s * 0.4), r = b.r + f.t * 1.9; o.position.set(b.x + Math.cos(a) * r, b.y + b.up * f.t * (1 - f.t * 0.028), b.z + Math.sin(a) * r); o.rotation.set(0, -a, Math.sin(f.t * 17 + i) * 0.15); o.scale.set(1, 1, 1).multiplyScalar(1.5 * b.s); o.scale.x *= 0.45 + 0.55 * Math.abs(Math.cos(f.t * 11 + i)); o.updateMatrix(); f.m.setMatrixAt(i, o.matrix); }); f.m.instanceMatrix.needsUpdate = true; if (f.t < 13) return true; this.scene.remove(f.m); f.m.geometry.dispose(); f.m.dispose(); return false; }); }
  draw(focus, t, dt, { blocked = false, bodies = [] } = {}) {
    const { gl, cam } = this, step = min(dt, 0.1), W = this.world?.userData; if (!W) return;
    W.tick(t, focus); this.fly(step); this.open += ((blocked ? 1 : 0) - this.open) * (1 - Math.exp(-(blocked ? 16 : 7) * step));
    cutAt.value.set(focus.x, focus.y + (focus.h < 1 ? 0.4 : 0.75), focus.z, this.open < 0.02 ? 0 : this.open); cutFeet.value = focus.y; eye.value.copy(cam.position);
    touch.value.forEach((v, i) => (bodies[i] ? v.set(bodies[i].x, bodies[i].y, bodies[i].z, min(1.6, hypot(bodies[i].vx || 0, bodies[i].vz || 0) * 0.25)) : v.set(0, -99, 0, 0)));
    this.near.position.set(focus.x, focus.y + 1.5, focus.z).lerp(cam.position, 0.25); this.near.intensity = 0.5 + this.open * 2;
    const want = this.w.lights.map((l) => [hypot(l.x - focus.x, l.y - focus.y - 1, l.z - focus.z), l]).filter((q) => q[0] < 26).sort((a, b) => a[0] - b[0]).slice(0, 4).map((q) => q[1]);
    for (const l of this.lamps) { const keep = want.includes(l.lamp), goal = keep ? (this.w.mood.night ? 11 : 8) * (l.lamp.r / 8) : 0; l.intensity += (goal - l.intensity) * (1 - Math.exp(-6 * step)); if (!keep && l.intensity < 0.05) { l.lamp = want.find((q) => !this.lamps.some((o) => o.lamp === q)) || null; if (l.lamp) (l.position.set(l.lamp.x, l.lamp.y, l.lamp.z), l.color.set(l.lamp.c), (l.distance = l.lamp.r * 1.8)); } }
    this.age(step);
    const a = this.motesOf.geometry.attributes;
    this.bits.forEach((b, i) => { if ((b.t += step) > b.life) return a.size.setX(i, 0); b.v[1] -= b.fall * step * 9; for (let k = 0; k < 3; k++) (b.p[k] += b.v[k] * step), (b.v[k] *= Math.exp(-3 * step)); a.position.setXYZ(i, ...b.p); a.tint.setXYZW(i, b.c.r, b.c.g, b.c.b, b.fade * (1 - b.t / b.life)); a.size.setX(i, b.size * (0.6 + b.t / b.life)); });
    a.position.needsUpdate = a.tint.needsUpdate = a.size.needsUpdate = true;
    const q = 1.0, u = this.sun.target.position; u.set(Math.round(focus.x / q) * q, Math.round(focus.y / q) * q, Math.round(focus.z / q) * q); this.sun.position.copy(u).addScaledVector(sunDir.value, 130);
    this.sky.position.copy(cam.position); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); W.pick(cam, this.fresh, [0.6, 0.85, 1][this.level]); this.fresh = false;
    gl.setRenderTarget(this.frame); gl.render(this.scene, cam);
    const s = this.smear.u; s.src.value = this.frame.texture; s.cut.value = 1.15; s.dir.value.set(4 / this.frame.width, 0); gl.setRenderTarget(this.blur[0]); gl.render(this.smear, this.flat); s.src.value = this.blur[0].texture; s.cut.value = 0; s.dir.value.set(0, 4 / this.frame.height); gl.setRenderTarget(this.blur[1]); gl.render(this.smear, this.flat);
    this.grade.u.shadow.value = this.sun.shadow.map?.depthTexture || null; this.grade.u.toSun.value.copy(this.sun.shadow.matrix); gl.setRenderTarget(null); gl.render(this.grade, this.flat);
    this.slow = dt > 0.0225 && dt < 0.2 ? this.slow + 1 : max(0, this.slow - 0.5);
    if (this.slow > 100 && !document.hidden) { this.slow = 0; if (this.scale > 0.8) (this.scale *= 0.85), this.resize(); else if (this.level > 0) { this.level--; this.lawns(); if (!this.level) (this.grade.mat.defines.PLAIN = 1), (this.grade.mat.needsUpdate = true); } }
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
