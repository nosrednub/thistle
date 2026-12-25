// The picture. One height map feeds the ground, the grass and the water; every landmark and
// tree is a shared shape drawn many times, near ones in full and far ones simplified.
import * as THREE from "three";
import { merge, Joiner, MAT } from "../shared/sculpt.js";
import { N, S, HALF, stream, ropeAt } from "../shared/world.js";
import { spray } from "./paint.js";
import { bakeSkins, forget, skins, LAY } from "./surface.js";
import { TIERS, Pace, guess, begin } from "./device.js";
import { sorry } from "./early.js";
import { brinkMap, skyline, sunlit } from "./sky.js";
import { delve, AIR, airU } from "./deep.js";

const wind = { value: 0 }, cutAt = { value: new THREE.Vector4() }, cutFeet = { value: 0 }, touch = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 0)) }, px = { value: 800 };
const sunDir = { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() }, sunC = { value: new THREE.Color() }, eye = { value: new THREE.Vector3() }, land = { value: null }, tint = { value: null }, info = { value: null }, cover = { value: null }, low = { value: new THREE.Color() }, high = { value: new THREE.Color() };
const shared = { skinA: skins.A, skinB: skins.B, skinS: skins.S, cover, wind, cutAt, cutFeet, touch, sunDir, sunC, eye, land, tint, info, low, high, px };
const link = (s) => Object.assign(s.uniforms, shared);
const { min, max, floor, ceil, hypot } = Math, rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 2.2);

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
  uniform highp sampler2D land; uniform sampler2D tint, info, cover;
  float brinkAt(vec2 p) { return texture2D(cover, (p + 512.) / 1024.).b * 12. - 4.; } // worlds in the air: how far inside the edge
  vec2 coverAt(vec2 p) { return texture2D(cover, (p + 512.) / 1024.).rg; }
  vec2 onMap(vec2 p) { return ((p + ${HALF}.) / ${S}. + .5) / ${N}.; }
  float ground(vec2 p) { vec2 q = clamp((p + ${HALF}.) / ${S}., 0., ${N - 2}.); ivec2 i = ivec2(q); vec2 f = q - vec2(i); float a = texelFetch(land, i, 0).r, b = texelFetch(land, i + ivec2(1, 0), 0).r, c = texelFetch(land, i + ivec2(0, 1), 0).r, d = texelFetch(land, i + 1, 0).r; return f.x + f.y < 1. ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1. - f.x) + (b - d) * (1. - f.y); }`;
// The colour of turf at a place. Grass blades ask the same question, so they match the ground.
const SWARD = `
  vec3 sward(vec3 c, vec2 p) { float a = n2(p * .021 + 7.), b = n2(p * .11 + 3.), d = n2(p * .55); c *= (.5 + .4 * a + .44 * b) * (.86 + .26 * d); c = mix(c, c * vec3(1.32, 1.08, .75), smoothstep(.5, .9, a * .6 + b * .4 + d * .15) * .6); return mix(c, c * vec3(.72, .92, .78), smoothstep(.55, .2, b) * .5); }`;
// Hills, crowns and hollows hold back the sun and the sky by different amounts
const LIT = "#include <lights_fragment_end>\n reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit * hollow; reflectedLight.indirectDiffuse *= hollow * mix(.62, 1., lit); reflectedLight.indirectSpecular *= hollow * hollow * mix(.4, 1., lit);";

// ---- The ground ---------------------------------------------------------------------------
const TURF = { deepwood: 0x505a22, birch: 0x747326, blossom: 0x6c7f2a, vale: 0x697c26, heath: 0x75702f, marsh: 0x505f27, mesa: 0x95643f, glen: 0x516529, coast: 0x73792f, peaks: 0x5b6838 };
function groundMaps(w) {
  const T = new Uint8Array(N * N * 4), I = new Uint8Array(N * N * 4), { h } = w, hill = w.deep?.L || h, c = new Float32Array(N * N * 3), kinds = w.regions.map((q) => rgb(TURF[q.kind]));
  for (let k = 0; k < N * N; k++) { const q = kinds[w.biome[k]]; c[k * 3] = q[0]; c[k * 3 + 1] = q[1]; c[k * 3 + 2] = q[2]; }
  // Let neighbouring regions run into each other
  const R = 7, line = new Float32Array(N * 3);
  for (const [a, b] of [[1, N], [N, 1]]) for (let j = 0; j < N; j++) { const s = [0, 0, 0], at = (i) => (j * b + min(N - 1, max(0, i)) * a) * 3; for (let i = -R; i <= R; i++) for (let q = 0; q < 3; q++) s[q] += c[at(i) + q]; for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) { line[i * 3 + q] = s[q] / (2 * R + 1); s[q] += c[at(i + R + 1) + q] - c[at(i - R) + q]; } for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) c[at(i) + q] = line[i * 3 + q]; }
  // Long shadows of the hills, found once by walking towards the sun
  const [sx, sy, sz] = w.mood.sun, l = hypot(sx, sz) || 1, dx = sx / l, dz = sz / l, up = (sy / l) * S, light = w.sky && sunlit(w);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, gx = (h[j * N + min(N - 1, i + 1)] - h[j * N + max(0, i - 1)]) / (2 * S), gz = (h[min(N - 1, j + 1) * N + i] - h[max(0, j - 1) * N + i]) / (2 * S), m = Math.sqrt(gx * gx + gz * gz + 1);
    let lit = light ? (w.sky.brink[k] > -7 ? light(i * S - HALF, h[k] + 1.5, j * S - HALF, 6) : 1) : 1; if (!light) for (let t = 3; t < 110; t += 2 + t * 0.12) { const x = floor(i + dx * t), z = floor(j + dz * t); if (x < 0 || z < 0 || x >= N || z >= N) break; lit = min(lit, 0.5 + (hill[k] + 1.5 + up * t - hill[z * N + x]) / (1.5 + t * 0.12)); if (lit <= 0) break; }
    for (let q = 0; q < 3; q++) T[k * 4 + q] = Math.sqrt(c[k * 3 + q]) * 255; T[k * 4 + 3] = min(255, (w.grass[k] / 1.6) * 255);
    I[k * 4] = (-gx / m) * 127 + 128; I[k * 4 + 1] = (-gz / m) * 127 + 128; I[k * 4 + 2] = w.path[k] * 255; I[k * 4 + 3] = (w.deep?.under[k] ? 1 : max(0, min(1, lit))) * 255;
  }
  const tex = (d, format, type, f) => { const t = new THREE.DataTexture(d, N, N, format, type); t.onUpdate = () => (t.image.data = null); t.minFilter = t.magFilter = f; t.needsUpdate = true; return t; };
  for (const t of [land, tint, info]) t.value?.dispose();
  land.value = tex(h, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); tint.value = tex(T, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); info.value = tex(I, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
}
// Where trees and roofs stand: their shade on the ground beyond the reach of real shadows
// (red), and the litter and damp gathered beneath them (green). One metre to a point.
function coverMap(w) {
  const M = 1024, d = new Uint8Array(M * M * 4), a = new Float32Array(M * M * 2), [sx, sy, sz] = w.mood.sun, l = hypot(sx, sz) || 1, drift = min(2.6, l / sy);
  const spot = (x, z, r, k, v) => { const i0 = max(0, floor(x - r + 512)), i1 = min(M - 1, floor(x + r + 512)), j0 = max(0, floor(z - r + 512)), j1 = min(M - 1, floor(z + r + 512)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = hypot(i - 511.5 - x, j - 511.5 - z) / r; if (q < 1) { const o = (j * M + i) * 2 + k; a[o] = 1 - (1 - a[o]) * (1 - v * (1 - q * q)); } } };
  for (const q of [...w.flora, ...w.things]) {
    const k = q.k, r = (k.pine ? k.pine.w * 0.8 : k.puffs?.length ? 4.6 : k.shape ? min(9, k.shape.r * 0.75) : 1.2) * q.s, h = (k.pine ? k.pine.h * 0.42 : k.puffs?.length ? 6.5 : k.shape ? k.shape.hi[1] * 0.5 : 1) * q.s;
    if (k.kind === "elder" || k.kind === "isle" || k.hang || q.scar) continue;
    for (const u of [0.45, 1, 1.5]) spot(q.x - (sx / l) * h * drift * u, q.z - (sz / l) * h * drift * u, r * (k.pine ? 1.2 - u * 0.4 : 1), 0, 0.62);
    if (k.tree) spot(q.x, q.z, r * 1.25, 1, k.pine ? 0.75 : 0.85); else if (k.shape) spot(q.x, q.z, k.shape.r * q.s + 0.9, 1, 0.35);
  }
  for (let i = 0; i < M * M; i++) (d[i * 4] = a[i * 2] * 255), (d[i * 4 + 1] = a[i * 2 + 1] * 255); if (w.sky) brinkMap(w, d, M);
  cover.value?.dispose(); const t = new THREE.DataTexture(d, M, M); t.minFilter = t.magFilter = THREE.LinearFilter; t.onUpdate = () => (t.image.data = null); t.needsUpdate = true; cover.value = t;
}
const CH = 32, LODS = [1, 2, 4, 8];
let plates = null;
function groundMesh(w) {
  // Shared square grids with a hanging skirt; the vertex shader reads the height map.
  plates ||= LODS.map((s) => { const n = CH / s, pos = [], idx = [], id = (i, j) => (j + 1) * (n + 3) + i + 1; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) pos.push(min(n, max(0, i)) * s * S, i < 0 || j < 0 || i > n || j > n ? -1 : 0, min(n, max(0, j)) * s * S); for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) idx.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), id(i + 1, j), id(i, j + 1)); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); return g; });
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.97 }); if (w.sky) (mat.defines.SKY = 1), (mat.side = THREE.DoubleSide); // from below, turf shows its soil rather than nothing
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = `varying vec3 wp;${LAND}\n` + s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position; vec2 at = (modelMatrix * vec4(position, 1.)).xz; 
#ifdef SKY
 transformed.y = ground(at) + position.y * 2.5;
#else
 transformed.y = ground(at) + position.y * 7.;
#endif
 wp = vec3(at.x, transformed.y, at.y);`);
    s.fragmentShader = `varying vec3 wp; uniform vec3 sunDir;${LAND}${NOISE}${LAY}${SWARD} vec3 wn, bent; float lit = 1., rough = 1., hollow = 1.;\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n#ifdef SKY\n if (brinkAt(wp.xz) < 0.) discard;\n#endif")
      .replace("#include <color_fragment>", `
        vec4 inf = texture2D(info, onMap(wp.xz)), tn = texture2D(tint, onMap(wp.xz)); wn = vec3(inf.x * 2. - 1.004, 0., inf.y * 2. - 1.004); wn.y = sqrt(max(.02, 1. - dot(wn.xz, wn.xz)));
        vec3 turf = tn.rgb * tn.rgb; float far = length(wp - cameraPosition), big = n2(wp.xz * .045), mid = n2(wp.xz * .31), tiny = n2(wp.xz * 2.7), red = smoothstep(1.35, 2.1, turf.r / max(turf.g, .01)); vec2 cv = coverAt(wp.xz);
        // Turf twice over at different sizes, so no pattern repeats
        
        #ifdef LITE
        Skin top = flatly(${0}, wp.xz, 1.6), soil = flatly(1, wp.xz, 3.1);
        #else
        Skin a = flatly(${0}, wp.xz, 1.25), b = flatly(${0}, mat2(.8, .6, -.6, .8) * wp.xz, 3.1), top = blend(a, b, .25 + .5 * smoothstep(.35, .65, mid)), soil = blend(flatly(1, wp.xz, 2.6), flatly(1, mat2(.6, -.8, .8, .6) * wp.xz, 7.1), .3 + .3 * mid);
        #endif
        top.n *= .6; top.c = mix(top.c, vec3(.95), .4 + .3 * smoothstep(20., 90., far)) * sward(turf, wp.xz) * (1. - .16 * smoothstep(8., 60., far) * tn.a);
        vec3 clay = mix(vec3(.205, .142, .092), vec3(.38, .185, .1), red); soil.c *= clay * (.72 + .55 * big);
        // Cart ruts either side of the middle of a path, and trodden earth between
        float way = inf.z, rut = smoothstep(.17, .0, abs(way - .7 + .1 * (mid - .5))) * smoothstep(.1, .5, n2(wp.xz * .13 + 4.)); soil.c *= (1. - .5 * rut) * mix(vec3(1.), vec3(.62, .58, .54), smoothstep(.5, .75, n2(wp.xz * .37 + 17.) + .25 * (tiny - .5)) * .8); soil.h -= rut * .3;
        Skin fall = flatly(2, wp.xz, 2.1); fall.c *= vec3(.17, .125, .075);
        float bald = smoothstep(.62, .8, n2(wp.xz * .19 + 31.) + .22 * (tiny - .5)) * .5 * smoothstep(.55, .2, tn.a), k = max(smoothstep(.12, .62, way + (tiny - .5) * .3), bald); k = max(max(k, smoothstep(.95, .86, wn.y + (mid - .5) * .1) * .5), red * .8);
        Skin s = blend(top, soil, meet(top.h, soil.h, k)); s = blend(s, fall, meet(s.h, fall.h, smoothstep(.25, .95, cv.y + (mid - .5) * .5) * .62 * (1. - red)));
        float bare = smoothstep(.87, .74, wn.y + (mid - .5) * .12 + (tiny - .5) * .05);
        if (bare > .01) {
          float nigh = smoothstep(46., 10., far); vec3 bed = vec3(wp.x, wp.y * 1.25, wp.z); Skin rk = stony(bed, wn, 4.6, nigh), wide = stony(bed.zyx + 9., wn.zyx, 27., 0.); float off = smoothstep(40., 170., far); Skin vast = stony(bed.yzx * vec3(.8, 1., 1.) + 31., wn.yzx, 96., 0.); rk.n = rk.n * .8 * (1. - .6 * off) + wide.n.zyx * .9 + vast.n.zxy * .9 * off; rk.h = mix(rk.h, wide.h, .45); rk.ao *= mix(1., wide.ao, .75) * mix(1., vast.ao, .8 * off); rk.c = mix(rk.c, vec3(.75), .5 * off) * mix(vec3(1.), wide.c, .6 + .3 * off) * mix(vec3(1.), vast.c, .75 * off);
          rk.c *= mix(vec3(.235, .222, .2), vec3(.4, .19, .1), red) * (.8 + .4 * big);
          float green = smoothstep(.45, .75, n2(wp.xz * .16 + wp.y * .12) + (wn.y - .55) * .7) * (1. - red); rk.c = mix(rk.c, sward(turf, wp.xz) * (.35 + .8 * rk.h), green * .8 * smoothstep(.62, .42, rk.h + (.7 - wn.y) * .5)); s = blend(s, rk, meet(s.h, rk.h, bare));
        }
        float beach = smoothstep(3.6, 1.7, wp.y + (mid - .5) * 1.6) * (1. - bare) * smoothstep(.3, .08, tn.a); if (beach > .01) { Skin sd = flatly(12, wp.xz, 3.4); sd.c *= vec3(.43, .345, .225) * (.85 + .3 * big); s = blend(s, sd, beach); } s.c *= mix(vec3(1.), vec3(.42, .45, .48), smoothstep(.45, -.3, wp.y)); s.r = mix(s.r, .45, smoothstep(.7, .1, wp.y) * step(-.5, wp.y));
        
        #ifdef SKY
        #define SNOWY 30.
        #else
        #define SNOWY 0.
        #endif
        float snow = smoothstep(94. + SNOWY, 116. + SNOWY, wp.y + (big - .5) * 34. + (mid - .5) * 9. + s.h * 8.) * smoothstep(.5, .74, wn.y + (mid - .5) * .16); s.c = mix(s.c, vec3(.74, .79, .86) * (.93 + .1 * tiny), snow); s.n *= 1. - .85 * snow; s.r = mix(s.r, .6, snow);
        diffuseColor.rgb = s.c; rough = clamp(s.r, .3, 1.); hollow = mix(s.ao, 1., snow * .7) * (1. - .35 * cv.y); bent = normalize(wn + s.n * (1. - .6 * smoothstep(30., 160., far) * (1. - bare))); lit = min(inf.w, 1. - cv.x * .85 * smoothstep(38., 54., far));`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(bent, 0.)).xyz), nonPerturbedNormal = normalize((viewMatrix * vec4(wn, 0.)).xyz);")
      .replace("#include <lights_fragment_end>", LIT);
  };
  const g = new THREE.Group(), tiles = [];
  for (let j = 0; j < (N - 1) / CH; j++) for (let i = 0; i < (N - 1) / CH; i++) {
    let lo = 1e9, hi = -1e9; for (let b = 0; b <= CH; b += 2) for (let a = 0; a <= CH; a += 2) { const y = w.h[(j * CH + b) * N + i * CH + a]; lo = min(lo, y); hi = max(hi, y); }
    if (hi < -12 || (w.sky && !w.sky.any(i * CH, j * CH, CH))) continue;
    const m = new THREE.Mesh(plates[3], mat), x = i * CH * S - HALF, z = j * CH * S - HALF; m.position.set(x, 0, z); m.receiveShadow = true; m.frustumCulled = false; m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.renderOrder = 5; g.add(m); tiles.push({ m, c: new THREE.Vector3(x + CH, (lo + hi) / 2, z + CH), r: hypot(CH * 1.42, (hi - lo) / 2 + 7) });
  }
  return { g, tiles, mat };
}

// ---- Solid things: one material that knows wood from thatch from stone ---------------------
function stuff(w) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); if (w?.sky) mat.defines.SKY = 1;
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = "attribute float mat; flat varying int vMat, vWay, vDry; varying vec3 wp, wn, lp, ln; flat varying vec3 m0, m1, m2;\n" + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      int code = int(mat + .5); vMat = code % 32; vWay = (code / 32) % 4; vDry = code / 128; lp = transformed; ln = normal; vec4 wq = vec4(transformed, 1.); mat3 turn = mat3(modelMatrix);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq; turn = turn * mat3(instanceMatrix); lp *= length(instanceMatrix[1].xyz);
      #endif
      m0 = normalize(turn[0]); m1 = normalize(turn[1]); m2 = normalize(turn[2]); wp = (modelMatrix * wq).xyz; wn = normalize(turn * normal);`);
    s.fragmentShader = `flat varying int vMat, vWay, vDry; varying vec3 wp, wn, lp, ln; flat varying vec3 m0, m1, m2; uniform float wind; uniform vec3 sunDir; float glow = 0., lit = 1., rough = 1., hollow = 1.; vec3 bent;${LAND}${NOISE}${CUT}${LAY}${SWARD}\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 0.);")
      .replace("#include <color_fragment>", `
        vec3 n = normalize(ln), base = vColor.rgb; int g = vWay == 1 ? 0 : vWay == 2 ? 2 : 1, k = 3; float size = 3.2, gain = 1.; Skin s;
        if (vMat == 1) { k = 9; size = 1.35; gain = 1.5; } else if (vMat == 2) { k = 15; size = .9; gain = 1.1; } else if (vMat == 3) { bool pale = min(base.r, base.b) > .3; k = pale ? 14 : 5; size = pale ? 1.7 : 1.25; gain = pale ? 1. : 1.25; } else if (vMat == 4) { k = 7; size = 1.5; gain = 1.15; } else if (vMat == 5) { k = 8; size = 2.7; } else if (vMat == 6) { k = 4; size = 1.2; } else if (vMat == 7) { k = 8; size = 1.1; }
        else if (vMat == 9) { k = 10; size = .55; } else if (vMat == 10) { k = 4; size = 1.; } else if (vMat == 12) { k = 12; } else if (vMat == 14) { k = 11; size = 1.9; } else if (vMat == 16) { k = 6; size = 1.15; }
        float nigh = smoothstep(34., 7., length(wp - cameraPosition));
        if (vMat == 0) s = stony(lp, n, 3.1, nigh); else s = lay(k, lp + float(k) * 1.3, n, size, g);
        if (vMat == 0 && size < 0.) { Skin z = lay(3, lp.zyx + 5., n.zyx, 11., g); s = blend(s, z, .45); s.c *= .72 + .5 * n2(vec2(lp.y * .9 + n2(lp.xz * .4) * 2., 2.)); }
        if (vMat == 4 || vMat == 5 || vMat == 1) s.c *= .74 + .5 * n2(vec2(lp.x + lp.z, lp.y) * .55);
        if (vMat == 5 && vDry == 0) { float gone = n2(vec2(lp.x + lp.z * .7, lp.y * .8) * .42 + 11.) * .62 + n2(vec2(lp.x - lp.z, lp.y) * 1.7) * .28 + smoothstep(2.6, .2, wp.y - ground(wp.xz)) * .16; gone = smoothstep(.71, .725, gone + (s.h - .5) * .05); if (gone > .01) { Skin w = lay(9, lp, n, .85, g); w.c *= vec3(.66, .61, .55); w.n *= 1.5; float lip = gone * (1. - gone) * 4.; s = blend(s, w, gone); s.c *= 1. - .45 * lip; base = mix(base, vec3(.42, .38, .32), gone * .75); } }
        if (vMat == 5) { float foot = wp.y - ground(wp.xz); s.c = mix(s.c, s.c * vec3(.62, .55, .45), smoothstep(1.5, .1, foot + (s.h - .5) * 1.2) * .8); s.c *= 1. - .3 * smoothstep(.55, .8, n2(vec2((lp.x + lp.z) * 2.6, lp.y * .35))); }
        if (vMat == 7) { bool cap = max(max(base.r, base.g), base.b) > min(min(base.r, base.g), base.b) * 2.2; if (cap) { if (n.y > .02) { vec2 cg = lp.xz * 1.25, ci = floor(cg); float dots = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 c = ci + vec2(x, y), o = c + .2 + .6 * vec2(hash(c), hash(c + 7.)); float rr = .1 + .17 * hash(c + 3.); dots = max(dots, smoothstep(rr, rr - .07, length(cg - o) + (s.h - .5) * .12) * step(.3, hash(c + 11.))); } base *= .75 + .5 * n2(vec2(atan(lp.x, lp.z) * 14., length(lp.xz) * .7)); base = mix(base, vec3(.62, .55, .43), dots); s.h += dots * .4; s.r = mix(.42, .8, dots); } else { base = vec3(.5, .42, .31) * (.45 + .6 * abs(sin(atan(lp.x, lp.z) * 70.))); s.r = .9; } } else { base *= (.86 + .2 * n2(vec2(atan(lp.x, lp.z) * 34., lp.y * .5))) * (.7 + .4 * n2(lp.xz * 1.1 + lp.y * .7)); base = mix(base, base * vec3(.62, .52, .4), smoothstep(1.4, .0, wp.y - ground(wp.xz)) * .7); } }
        if (vMat == 9) { s.c *= .72 + .42 * n2(lp.xy * 1.3 + lp.z); if (vWay == 1) base = mix(base, vec3(.6, .53, .42), step(.5, fract(lp.x * 1.55))); }
        if (vMat == 8) { glow = 2.6; s.c = vec3(1.); } if (vMat == 11) { float rim = 1. - abs(dot(normalize(cameraPosition - wp), wn)); glow = .12 + .4 * rim * rim + .22 * n2(lp.xy * 5. + lp.z * 3.); s.r = .12; s.c = vec3(.62); s.n *= .25; s.ao = 1.; }
        if (vMat == 13) base = vec3(.74, .79, .86);
        base *= mix(vec3(1.), s.c, 1.); 
        // Moss settles where rain does, and creeps up from the damp ground
        if (vDry == 0 && (vMat < 7 || vMat == 14 || vMat == 12 || vMat == 16)) {
          float wet = wp.y - ground(wp.xz), m = smoothstep(.35, .95, wn.y) * (vMat == 0 ? .66 : vMat == 4 ? .4 : vMat == 14 ? .55 : vMat == 2 ? .22 : vMat == 1 ? .42 : .7), patchy = n2(wp.xz * .8 + wp.y * .6) * .65 + n2(wp.xz * 3.1 + wp.y * 2.3) * .35; m = max(m, smoothstep(1.7, .0, wet) * (vMat == 3 ? .85 : vMat == 2 ? .2 : vMat == 1 ? .3 : .5) * step(-3., wet)); if (vMat == 6) m = 1.;
          m = (vMat == 0 ? smoothstep(.56, .68, patchy * .8 + m * .62 + (.5 - s.h) * .7) : smoothstep(.52, .64, patchy * .74 + m * .62 + (.5 - s.h) * .55)) * step(.05, m); vec4 tn = texture2D(tint, onMap(wp.xz)); float dry = smoothstep(1.35, 2.1, tn.r * tn.r / max(.01, tn.g * tn.g)); if (vMat != 6) m *= 1. - dry * .9;
          if (m > .01) { Skin z = lay(4, lp, n, .8, 1); z.c = z.c * z.c * 1.15; z.c *= mix(vec3(.066, .078, .022), sward(tn.rgb * tn.rgb, wp.xz), .3); s.n = mix(s.n, z.n, m); s.r = mix(s.r, 1., m); s.ao = mix(s.ao, z.ao, m); base = mix(base, z.c, m); }
          base *= mix(vec3(1.), vec3(.55, .54, .5), smoothstep(.55, -.05, wet + (s.h - .5) * .5) * step(-2., wet));
        }
        diffuseColor.rgb = base; rough = clamp(s.r, .15, 1.); hollow = s.ao; vec3 nl = normalize(n + s.n * gain * step(float(vMat), 16.) * (vMat == 8 ? 0. : 1.)); bent = normalize(m0 * nl.x + m1 * nl.y + m2 * nl.z);
        lit = min(1., texture2D(info, onMap(wp.xz)).w + max(0., wp.y - ground(wp.xz) - 6.) * .1);
        #ifdef SKY
        lit = mix(lit, texture2D(cover, (wp.xz + 512.) / 1024.).a, smoothstep(1.5, 5., ground(wp.xz) - wp.y));
        #endif
        if (vMat == 0) { vec3 gn = normalize(cross(dFdx(wp), dFdy(wp))); lit *= smoothstep(.02, .3, dot(gn, sunDir)); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(bent, 0.)).xyz), nonPerturbedNormal = normalize(vNormal);")
      .replace("#include <lights_fragment_end>", LIT)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * glow;");
  };
  return mat;
}
// Once the graphics card has a copy, the page does not need to keep another
const light = (g) => { g?.computeBoundingSphere(); if (g) for (const a of [...Object.values(g.attributes), g.index]) a.onUpload(function () { this.array = null; }); return g; };
const geo = (m) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(m.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(m.nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(m.col, 3)); g.setAttribute("mat", new THREE.BufferAttribute(m.mat, 1)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); return g; };

// ---- Leaves ---------------------------------------------------------------------------------
function leaves(kind) {
  const mat = new THREE.MeshStandardMaterial({ map: spray(kind), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.72, alphaToCoverage: true });
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = "attribute vec3 lean; attribute float dim; varying vec3 vLean, wp; varying float vDim; uniform float wind; uniform vec4 touch[4];\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 rt = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float gust = sin(wind * 1.3 + rt.x * .21 + rt.z * .17 + position.y * .5) + .5 * sin(wind * 3.1 + position.x * 1.7 + position.z);
      transformed.xz += vec2(gust, cos(wind * 1.1 + rt.z + position.x)) * .012 * max(0., position.y); transformed.y += .02 * sin(wind * 2.3 + position.x * 2.);
      vec3 wc = (instanceMatrix * vec4(transformed, 1.)).xyz; for (int i = 0; i < 4; i++) { vec3 d = wc - touch[i].xyz - vec3(0., .5, 0.); float q = length(d); transformed += (d / max(q, .1)) * (1. - smoothstep(.2, 1.1, q)) * .22; }
      wp = (instanceMatrix * vec4(transformed, 1.)).xyz; vLean = mat3(instanceMatrix) * lean; vDim = dim;`);
    s.fragmentShader = `varying vec3 vLean, wp; varying float vDim; uniform vec3 sunDir, sunC; float lit = 1., hollow = 1.;${LAND}${NOISE}${CUT}\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 1.1);")
      .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.a *= 1. + max(0., log2(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 256.)) * .3; diffuseColor.rgb *= 1.25 * (.55 + .6 * vDim) * (.8 + .4 * n2(wp.xz * .9 + wp.y)); lit = mix(texture2D(info, onMap(wp.xz)).w, 1., smoothstep(4., 14., wp.y - ground(wp.xz)) * .4);")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize((viewMatrix * vec4(vLean, 0.)).xyz), nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", LIT + " hollow = 1.;")
      .replace("#include <lights_fragment_begin>", "hollow = clamp(vDim * vDim * 1.15, .12, 1.);\n#include <lights_fragment_begin>")
      // Sun through the leaf, only where the shadow map says it is reached
      .replace("#include <emissivemap_fragment>", "float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 2.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, .6) * sunC * (.02 + .3 * back * vDim) * lit;");
  };
  return mat;
}
// A crown as painted cards. Fewer and larger ones stand in for it at a distance.
function crown(k, detail, r) {
  const pos = [], uv = [], lean = [], dim = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(); let top = 0, cx = 0, cz = 0; for (const p of k.puffs || []) (top = max(top, p.y + p.r)), (cx += p.x / k.puffs.length), (cz += p.z / k.puffs.length);
  const low = (k.puffs || []).reduce((a, p) => min(a, p.y - p.r), 99), card = (x, y, z, w, h, rx, ry, rz, n, d, foot = false) => { const o = pos.length / 3; q.setFromEuler(e.set(rx, ry, rz, "YXZ")); for (const [a, b] of [[-0.5, foot ? 0 : -0.5], [0.5, foot ? 0 : -0.5], [0.5, foot ? 1 : 0.5], [-0.5, foot ? 1 : 0.5]]) { v.set(a * w, b * h, 0).applyQuaternion(q); pos.push(x + v.x, y + v.y, z + v.z); uv.push(a + 0.5, foot ? b : b + 0.5); lean.push(...n); dim.push(d); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  if (k.pine) {
    // Tiers of boughs that lift from the trunk, then bow under their own weight
    const { h, w } = k.pine, rows = [27, 15, 8][detail], base = h * 0.1, bend = [3, 2, 1][detail], bough = (x, y, z, a, L, W, lift, sag, roll, shade) => {
      const o = pos.length / 3, c = Math.cos(a), s = Math.sin(a); let r0 = 0, up = 0, t = lift; for (let i = 0; i <= bend; i++) { const v = i / bend, fat = W * 0.5, tip = Math.sin(roll) * fat; for (const q of [-1, 1]) { pos.push(x + c * r0 - s * q * fat * Math.cos(roll), y + up + q * tip - Math.abs(Math.cos(roll)) * fat * 0.16, z + s * r0 + c * q * fat * Math.cos(roll)); uv.push(q * 0.5 + 0.5, v); lean.push(c * (0.45 + v * 0.45) - s * q * 0.3, 0.75 - Math.abs(Math.sin(roll)) * 0.4, s * (0.45 + v * 0.45) + c * q * 0.3); dim.push(shade * (0.5 + 0.62 * v)); } r0 += (Math.cos(t) * L) / bend; up += (Math.sin(t) * L) / bend; t -= sag / bend; }
      for (let i = 0; i < bend; i++) { const q = o + i * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    };
    for (let i = 0; i < rows; i++) { const u = i / (rows - 1), y = base + (h * 0.97 - base) * u ** 0.94, R = w * (1 - u) ** 0.86 + 0.28, m = max(3, Math.round([9, 6, 5][detail] * (1 - u * 0.5)));
      for (let j = 0; j < m; j++) { const a = (j / m) * 6.283 + i * 2.4 + (r.next() - 0.5) * 0.8, long = 0.55 + r.next() * 0.62, L = R * long * [1.08, 1.15, 1.25][detail], up = y + (r.next() - 0.5) * (h / rows) * 1.6, lift = -0.32 + u * 0.95 + (r.next() - 0.5) * 0.35, shade = 0.5 + u * 0.35 + r.next() * 0.28, x = Math.cos(a) * 0.06, z = Math.sin(a) * 0.06;
        bough(x, up, z, a, L, L * [0.72, 0.92, 1.15][detail] + 0.12, lift, 0.55 - u * 0.4, (r.next() - 0.5) * 0.5, shade); if (detail < 1 && u < 0.92) bough(x + Math.cos(a) * R * 0.16, up - 0.06, z + Math.sin(a) * R * 0.16, a + (r.next() - 0.5) * 0.4, L * 0.72, L * 0.5, lift - 0.3, 0.7, (j % 2 ? 1 : -1) * (0.7 + r.next() * 0.5), shade * 0.72); } }
    for (const a of [0, 1.57]) bough(0, h * 0.86, 0, a, h * 0.17, 0.75, 1.5, 0.05, 0, 1.05);
  } else if (k.palm) for (let i = 0; i < [22, 13, 7][detail]; i++) {
    // Long fronds, folded along the rib, that rise and then hang
    const a = i * 2.39996, c = Math.cos(a), t = Math.sin(a), n = [7, 4, 2][detail], u = i / 22 * [1, 1.7, 3][detail], L = 3.1 + r.next() * 0.9, W = [0.62, 0.8, 1.1][detail]; let R = 0.05, y = k.palm.y + 0.15, th = 1.25 - u * 1.25; const o = pos.length / 3;
    for (let j = 0; j <= n; j++) { const v = j / n, fat = W * Math.sin(Math.min(1, v * 1.6 + 0.25) * 1.57) * (1 - v * v * 0.5); for (const q of [-1, 0, 1]) { pos.push(k.palm.x + c * R - t * q * fat, y - Math.abs(q) * fat * 0.45, t * R + c * q * fat); uv.push(q * 0.5 + 0.5, v); lean.push(c * 0.6 - t * q * 0.35, 0.75, t * 0.6 + c * q * 0.35); dim.push((0.55 + 0.45 * v) * (1.05 - u * 0.35)); } R += Math.cos(th) * L / n; y += Math.sin(th) * L / n; th -= 1.9 / n; }
    for (let j = 0; j < n; j++) for (const q of [0, 1]) { const e = o + j * 3 + q; idx.push(e, e + 1, e + 4, e, e + 4, e + 3); }
  }
  for (const p of k.puffs || []) {
    const n = max(1, Math.round((6 + p.r * p.r * 6.4 + p.r * 3) * [1, 0.3, 0.075][detail] * (k.cards ? 0.8 : 1) * (k.dense && detail === 0 ? k.dense : 1))), size = (0.62 + p.r * 0.33) * [1, 1.65, 3.1][detail] * (k.dense ? 0.8 : 1);
    for (let i = 0; i < n; i++) { const u = r.next() * 2 - 1, a = r.next() * 6.283, s = Math.sqrt(1 - u * u), d = p.r * (detail === 2 ? 0.35 : 0.3 + 0.62 * Math.sqrt(r.next())), x = Math.cos(a) * s, z = Math.sin(a) * s, sz = size * (0.75 + r.next() * 0.5), y = p.y + u * d * (p.droop ? 1.2 : 0.75), hy = (y - low) / max(1, top - low); let nx = x * 0.6 + (p.x - cx) * 0.18, nz = z * 0.6 + (p.z - cz) * 0.18; card(p.x + x * d, y, p.z + z * d, sz, sz, r.next() * 6.28, r.next() * 6.28, r.next() * 6.28, [nx * 1.35, 0.3 + u * 0.85, nz * 1.35], (0.16 + 0.3 * hy + 0.5 * (d / p.r) ** 1.5 + 0.2 * u) * (0.75 + r.next() * 0.5)); }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(lean, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("lean", new THREE.Float32BufferAttribute(lean, 3)); g.setAttribute("dim", new THREE.Float32BufferAttribute(dim, 1)); g.setIndex(idx); return g;
}
const LEAF = { deepwood: [0x5c7029, 0x6a7a2c, 0x506829, 0x787a30], birch: [0xa8842e, 0x9c7a2c, 0x8f8434, 0xb08c38], blossom: [0xedb4c1, 0xe39fb0, 0xf3cbd2, 0xecb9bf], vale: [0x6d7a2a, 0x7d8430, 0x5f732a], heath: [0x6d6a38, 0x7a713a, 0x7c6472], marsh: [0x5f6c36, 0x6c733a, 0x525f36], mesa: [0x7a7038, 0x85703a, 0x6c6a3a], glen: [0x476a58, 0x52607c, 0x6b5a7e], coast: [0x5a6a38, 0x687440], peaks: [0x48583a, 0x546240] }, PINE = [0x5f7239, 0x697a38, 0x546a38, 0x737d3e];

// ---- Grass: fine blades in tufts, dry stalks among them, drawn only around the camera --------
const CELLS = (G, cell) => `vec2 cellAt = tuft; vec2 rnd = vec2(hash(cellAt + 1.7), hash(cellAt + 91.3)); vec2 root = (cellAt + rnd) * ${cell.toFixed(3)}; float gone = length(root - eye.xz);
        vec4 tn = textureLod(tint, onMap(root), 0.), inf = textureLod(info, onMap(root), 0.); vec2 cv = textureLod(cover, (root + 512.) / 1024., 0.).rg;
        #ifdef SKY
        gone += step(brinkAt(root), -.15) * 1e4; // nothing grows on air
        #endif
`;
// The lawn moves with you as square patches. Only patches in view, near enough and with something
// growing on them are drawn, so nothing is spent on what is behind you or on bare rock.
const PATCH = 8;
function patches(m, G, cell, inner, grassy) {
  const g = m.geometry, R = (G * cell) / 2 * 0.97, wide = PATCH * cell, half = wide * 0.7072, reach = ceil(R / wide) + 1, most = (reach * 2 + 1) ** 2 * PATCH * PATCH, a = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage), ball = new THREE.Sphere();
  g.setAttribute("tuft", a); g.instanceCount = 0; let was = [0, 0];
  const lush = (w, x, z) => { const i0 = max(0, floor((x + HALF) / S)), j0 = max(0, floor((z + HALF) / S)), i1 = min(N - 1, ceil((x + wide + HALF) / S)), j1 = min(N - 1, ceil((z + wide + HALF) / S)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (w.grass[j * N + i] > 0.02) return true; return false; };
  m.userData.comb = (w, box, e) => {
    if (!m.visible) return; let n = 0, sum = 0; const p = a.array, bi = floor(e.x / wide), bj = floor(e.z / wide);
    for (let j = bj - reach; j <= bj + reach; j++) for (let i = bi - reach; i <= bi + reach; i++) {
      const x = i * wide, z = j * wide, cx = x + wide / 2, cz = z + wide / 2, d = hypot(cx - e.x, cz - e.z); if (d - half > R || (inner && d + half < inner * 0.62 - 1) || Math.abs(cx) > HALF - 4 || Math.abs(cz) > HALF - 4) continue;
      ball.center.set(cx, (w.field || w.height)(cx, cz) + 0.5, cz); ball.radius = half + 1.4; if (!box.intersectsSphere(ball) || (grassy && !lush(w, x, z))) continue;
      sum = (Math.imul(sum, 31) + i * 4099 + j) | 0; const u = i * PATCH, v = j * PATCH; for (let b = 0; b < PATCH; b++) for (let c = 0; c < PATCH; c++) (p[n++] = u + c), (p[n++] = v + b);
    }
    g.instanceCount = n >> 1; if (!n || (sum === was[0] && n === was[1])) return; was = [sum, n]; a.clearUpdateRanges(); // nothing to send while the same patches are in view
    a.addUpdateRange(0, n); a.needsUpdate = true;
  };
  return m;
}
const GREEN = `varying vec3 vCol, wp; varying float vUp, vLit; uniform vec3 sunDir, sunC; float lit = 1., hollow = 1.;\n`;
const greenly = (s, shine = 1) => (s.fragmentShader = GREEN + s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.rgb = vCol; lit = vLit; hollow = mix(.16, 1., vUp);")
  .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;")
  .replace("#include <lights_fragment_end>", LIT)
  .replace("#include <emissivemap_fragment>", `float back = pow(max(dot(normalize(wp - cameraPosition), sunDir), 0.), 3.); totalEmissiveRadiance += vCol * vec3(1.15, 1.1, .5) * sunC * back * vUp * ${(0.42 * shine).toFixed(2)} * vLit;`));
function meadow(G, cell, blades, wide, segs, inner = 0) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], off = [], idx = [], r = stream("blades", G);
  for (let b = 0; b < blades; b++) {
    const a = r.next() * 6.28, d = r.next() * cell * (b % 3 ? 0.4 : 0.95), ox = Math.cos(a) * d, oz = Math.sin(a) * d, turn = a + (r.next() - 0.5) * (b % 3 ? 1.3 : 6), seed = r.next(), o = pos.length / 3;
    for (let k = 0; k <= segs; k++) for (const x of k < segs ? [-1, 1] : [0]) (pos.push(x, k / segs, seed), off.push(ox, oz, turn, 0.55 + 0.6 * r.next() ** 1.5));
    for (let k = 0; k < segs - 1; k++) { const q = o + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } const q = o + (segs - 1) * 2; idx.push(q, q + 1, q + 2);
    if (off.length) for (let q = o; q < pos.length / 3; q++) off[q * 4 + 3] = off[o * 4 + 3];
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("off", new THREE.Float32BufferAttribute(off, 4)); g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62 }), R = (G * cell) / 2;
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = `attribute vec4 off; attribute vec2 tuft; uniform vec3 eye; uniform float wind; uniform vec4 touch[4]; varying vec3 vCol, wp; varying float vUp, vLit;${LAND}${NOISE}${SWARD}\n` + s.vertexShader.replace("#include <beginnormal_vertex>", `
        ${CELLS(G, cell)} float spin = off.z + rnd.y * 6.28; vec2 face = vec2(cos(spin), sin(spin)), o = mat2(face.x, -face.y, face.y, face.x) * off.xy; vec3 objectNormal = vec3(inf.x * 2. - 1., 0., inf.y * 2. - 1.); objectNormal.y = sqrt(max(.05, 1. - dot(objectNormal.xz, objectNormal.xz))); objectNormal = normalize(objectNormal * 1.3 + vec3(-face.y, 0., face.x) * position.x * .5 + vec3(face.x, 0., face.y) * .55 * position.y);`)
      .replace("#include <begin_vertex>", `
        vec2 at = root + o; float hide = tn.a * 1.6, clump = n2(at * 1.15) * .6 + n2(at * .37 + 9.) * .4, tall = mix(hide * .8, hide * .95, smoothstep(.62, .95, hide)) * (.24 + 1.5 * clump * clump + .3 * clump) * (.55 + .8 * rnd.x * rnd.x) * off.w; tall *= smoothstep(.05, .22, clump + hide * .4) * (1. - .55 * cv.y) * (1. - smoothstep(${(R * 0.68).toFixed(1)}, ${(R * 0.97).toFixed(1)}, gone)) * smoothstep(${(inner * 0.62 - 1).toFixed(1)}, ${inner.toFixed(1)}, gone + .001); vec3 transformed = vec3(0., -900., 0.); vLit = 0.; vCol = vec3(0.);
        if (tall > .035) {
          float up = position.y, id = position.z, y = ground(at), wave = n2(root * .07 - vec2(wind * .5, wind * .28)), sway = (wave - .3) * .42 + .07 * sin(wind * 2.7 + id * 20. + rnd.x * 9.); vec2 bend = face * (.12 + .62 * fract(id * 7.3) * fract(id * 7.3) + .12 * rnd.x) + vec2(.8, .5) * sway, push = vec2(0.); float flat1 = 1.;
          for (int i = 0; i < 4; i++) { vec3 d = vec3(at, y).xzy - touch[i].xyz; float q = length(d.xz), k = (1. - smoothstep(.15, .8, q)) * step(abs(d.y), 1.4); push += d.xz / max(q, .05) * k * .6; flat1 -= k * .5; }
          vec2 way = touch[0].xz - eye.xz; float lw = max(length(way), .1), along = dot(at - eye.xz, way) / lw, aside = length(at - eye.xz - way / lw * along); flat1 = min(flat1, mix(.3 / max(tall, .3), 1., max(smoothstep(.5, 1.3, aside), smoothstep(lw - 1.1, lw - .3, along)))); flat1 *= .3 + .7 * smoothstep(.6, 2.2, length(at - eye.xz));
          float straw = step(.955 - .12 * smoothstep(.5, .9, n2(at * .06 + 40.)), fract(id * 13.7 + rnd.x)), seedy = straw * smoothstep(.72, .95, up), w = ${wide.toFixed(4)} * (.65 + .8 * fract(id * 3.1)) * mix(1., .45, straw) * (1. - .5 * up * up) * (1. + 1.7 * seedy); w = max(w, gone * .00075); tall *= 1. + .3 * straw;
          vec2 across = normalize(mix(vec2(-face.y, face.x), vec2(-(at - eye.xz).y, (at - eye.xz).x) / max(gone, .1), .45) + 1e-4); transformed = vec3(at.x, y - .03 + (up - .22 * up * up * length(bend)) * tall * flat1, at.y); transformed.xz += (bend * tall + push * tall) * up * up + across * position.x * w;
          vec3 c = sward(tn.rgb * tn.rgb, at); c = mix(c * vec3(.62, .86, .7), c * vec3(1.26, 1.1, .7), clamp(fract(id * 5.7) * .6 + rnd.y * .5, 0., 1.)); c = mix(c, vec3(.36, .285, .14), straw * .8); vCol = c * mix(.22, 1.62, up * (1.6 - .6 * up)) * (.75 + .5 * rnd.y) * (1. - .25 * cv.y); vLit = min(inf.w, 1. - cv.x * .85 * smoothstep(38., 54., gone));
        } vUp = position.y; wp = transformed;`);
    greenly(s);
  };
  mat.customProgramCacheKey = () => "meadow" + G;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.userData.thin = (k) => g.setDrawRange(0, (idx.length / blades) * min(k, blades)); return patches(m, G, cell, inner, true);
}
// Small things among the grass: clover, daisies, weeds, fallen leaves, pebbles
function sprinkle(name, G, cell, where, build) {
  const pos = [], nor = [], col = [], r = stream("sprinkle", name), tri = (a, b, c, k, n) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n ||= [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n) || 1; if (n[1] < 0) n = n.map((q) => -q); for (const p of [a, b, c]) (pos.push(...p), nor.push(n[0] / l, n[1] / l, n[2] / l), col.push(...k)); };
  build(r, tri);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("hue", new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 }), R = (G * cell) / 2;
  mat.onBeforeCompile = (s) => {
    link(s);
    s.vertexShader = `attribute vec3 hue; attribute vec2 tuft; uniform vec3 eye; uniform float wind; varying vec3 vCol, wp; varying float vUp, vLit;${LAND}${NOISE}${SWARD}\n` + s.vertexShader.replace("#include <beginnormal_vertex>", `
        ${CELLS(G, cell)} float spin = rnd.x * 40.; mat2 sp = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)); vec3 objectNormal = normal; objectNormal.xz = sp * objectNormal.xz;`)
      .replace("#include <begin_vertex>", `
        float hide = tn.a * 1.6, pick = hash(cellAt + 33.), size = (.65 + .7 * rnd.y) * (1. - smoothstep(${(R * 0.7).toFixed(1)}, ${(R * 0.97).toFixed(1)}, gone)); vec3 transformed = vec3(0., -900., 0.); vCol = vec3(0.); vLit = 0.;
        if (size > .05 && (${where})) { vec2 p = sp * position.xz * size, at = root + p; transformed = vec3(at.x, ground(at) + position.y * size, at.y); transformed.xz += vec2(.8, .5) * sin(wind * 1.9 + root.x * 3.) * .03 * position.y; vCol = hue * (.75 + .5 * rnd.y); if (hue.r < 0.) vCol = sward(tn.rgb * tn.rgb, root) * -hue * (.8 + .4 * rnd.y);${name === "pebble" ? " { vec3 q = tn.rgb * tn.rgb; vCol *= mix(vec3(1.), q / max(dot(q, vec3(.333)), .01), .4 * smoothstep(1.35, 2.1, q.r / max(q.g, .01))); }" : ""} vLit = min(inf.w, 1. - cv.x * .85 * smoothstep(38., 54., gone)); }
        vUp = .55 + clamp(position.y * 4., 0., .45); wp = transformed;`);
    greenly(s, 0.5);
  };
  mat.customProgramCacheKey = () => "sprinkle" + name;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; return patches(m, G, cell, 0, name !== "pebble" && name !== "fallen");
}
const petalled = (tri, x, y, z, R, n, k, tilt = 0, inner = 0.18) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = a + 2.6 / n, c = a - 2.6 / n, P = (q, d, h = 0) => [x + Math.cos(q) * d, y + h + Math.cos(q) * d * tilt, z + Math.sin(q) * d]; tri(P(a, R * inner), P(b, R * 0.75, R * 0.12), P(a, R, R * 0.08), k); tri(P(a, R * inner), P(a, R, R * 0.08), P(c, R * 0.75, R * 0.12), k); } };
const undergrowth = () => [
  sprinkle("clover", 44, 0.62, "hide > .16 && n2(root * .2 + 5.) + pick * .16 > .72 && inf.z < .3", (r, tri) => { for (let i = 0; i < 34; i++) { const a = r.next() * 6.28, d = Math.sqrt(r.next()) * 0.4, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.07 + r.next() * 0.09, k = 0.75 + r.next() * 0.5; petalled(tri, x, y, z, 0.019 + r.next() * 0.01, 3, [0.062 * k, 0.118 * k, 0.026 * k], (r.next() - 0.5) * 0.5, 0.02); } }),
  sprinkle("daisy", 56, 0.6, "hide > .16 && pick > .45 && n2(root * .09 + 21.) + .25 * n2(root * .7) > .74", (r, tri) => { for (let i = 0; i < 3; i++) { const a = r.next() * 6.28, d = 0.1 + r.next() * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.17 + r.next() * 0.13; tri([x - 0.003, 0, z], [x + 0.003, 0, z], [x, y, z], [0.1, 0.14, 0.05], [0, 1, 0]); petalled(tri, x, y, z, 0.026, 8, [0.72, 0.7, 0.64], (r.next() - 0.5) * 0.6, 0.15); petalled(tri, x, y + 0.004, z, 0.009, 4, [0.6, 0.38, 0.05], 0, 0); } }),
  sprinkle("weed", 40, 0.95, "hide > .16 && pick > .62 && inf.z < .5", (r, tri) => { for (let i = 0; i < 13; i++) { const a = r.next() * 6.28, L = 0.1 + r.next() * 0.16, c = Math.cos(a), s = Math.sin(a), rise = 0.35 + r.next() * 0.9, k = 0.6 + r.next() * 0.4, K = [-0.62 * k, -0.95 * k, -0.6 * k], P = (u, q) => [c * L * u - s * q, 0.02 + L * rise * (u * 1.5 - u * u * 1.15), s * L * u + c * q]; for (let q = 0; q < 4; q++) { const u = q / 4, v = (q + 1) / 4, W = (e) => 0.017 * Math.sin(Math.PI * Math.min(1, 0.12 + e * 0.88)); tri(P(u, W(u)), P(v, W(v)), P(u, -W(u)), K); tri(P(v, W(v)), P(v, -W(v)), P(u, -W(u)), K); } } }),
  sprinkle("fallen", 46, 0.55, "cv.y > .3 && pick < cv.y * .8 && inf.w > -1.", (r, tri) => { for (let i = 0; i < 5; i++) { const a = r.next() * 6.28, x = (r.next() - 0.5) * 0.5, z = (r.next() - 0.5) * 0.5, L = 0.03 + r.next() * 0.025, c = Math.cos(a) * L, s = Math.sin(a) * L, k = r.next(), K = k < 0.5 ? [0.24, 0.12, 0.05] : k < 0.8 ? [0.33, 0.2, 0.08] : [0.13, 0.08, 0.05], h = 0.02 + r.next() * 0.025; tri([x - c, 0.015, z - s], [x - s * 0.5, h, z + c * 0.5], [x + c, 0.02, z + s], K); tri([x - c, 0.015, z - s], [x + c, 0.02, z + s], [x + s * 0.5, h * 0.7, z - c * 0.5], K); } }),
  sprinkle("pebble", 50, 0.52, "(inf.z > .25 || hide < .3) && pick > .72 && abs(ground(root + vec2(.5, 0.)) - ground(root - vec2(.5, 0.))) + abs(ground(root + vec2(0., .5)) - ground(root - vec2(0., .5))) < .75", (r, tri) => { for (let i = 0; i < 3; i++) { const q = new THREE.IcosahedronGeometry(1, 0).attributes.position, x = (r.next() - 0.5) * 0.45, z = (r.next() - 0.5) * 0.45, R = 0.018 + r.next() ** 3 * 0.075, k = 0.13 + r.next() * 0.12, sx = 0.8 + r.next() * 0.6, V = (j) => [x + q.getX(j) * R * sx, q.getY(j) * R * 0.6 + R * 0.15, z + q.getZ(j) * R]; for (let j = 0; j < q.count; j += 3) tri(V(j), V(j + 1), V(j + 2), [k * 1.06, k, k * 0.92]); } }),
];

// ---- Water ------------------------------------------------------------------------------------
function waters(w) {
  const pos = [], idx = [], id = new Map(), { h, wet } = w, L = (i, j) => { const k = j * N + i; if (wet[k] > 0.05) return wet[k]; let s = 0, n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const v = wet[min(N - 1, max(0, j + b)) * N + min(N - 1, max(0, i + a))]; if (v > 0.05) (s += v), n++; } return n ? min(s / n, h[k] > -0.5 ? h[k] - 0.06 : 9e9) : 0; }; // the edge is tucked into the bank
  const p = (i, j) => { const k = j * N + i; if (!id.has(k)) (id.set(k, pos.length / 3), pos.push(i * S - HALF, L(i, j), j * S - HALF)); return id.get(k); };
  for (let j = 1; j < N - 2; j++) for (let i = 1; i < N - 2; i++) { const k = j * N + i; let any = false; for (const q of [k, k + 1, k + N, k + N + 1]) if (wet[q] > 0.05 && h[q] < wet[q] + 0.02) any = true; if (!any) continue; const a = p(i, j), b = p(i + 1, j), c = p(i, j + 1), d = p(i + 1, j + 1); idx.push(a, c, b, d, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ defines: w.sky ? { SKY: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, fogC: { value: new THREE.Color(w.mood.fog).multiplyScalar(w.mood.night ? 1.15 : 1.5) }, haze: { value: 0.0016 }, deep: { value: new THREE.Color(w.mood.night ? 0x0a2030 : 0x1a4048) }, pale: { value: new THREE.Color(w.mood.night ? 0x1c4450 : 0x5d8478) } },
    vertexShader: "varying vec3 wp; void main() { vec4 q = modelMatrix * vec4(position, 1.); wp = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }",
    fragmentShader: `varying vec3 wp; uniform float wind, haze; uniform vec3 sunDir, sunC, low, high, fogC, deep, pale;${LAND}${NOISE}
      float hh(vec2 p) { p = mat2(.8, .6, -.6, .8) * p; return n2(p * .55 + wind * .22) + .55 * n2(mat2(.36, .93, -.93, .36) * p * 1.4 - wind * vec2(.3, .22)) + .22 * n2(p * 3.9 + wind * .6); }
      void main() {
        #ifdef SKY
        if (brinkAt(wp.xz) < -.7) discard;
        #endif
        bool out1 = abs(wp.x) > ${HALF - 3}. || abs(wp.z) > ${HALF - 3}.; float bed = out1 ? -15. : ground(wp.xz), d = wp.y - bed; if (d < -.3) discard;
        vec3 v = cameraPosition - wp; float far = length(v); v /= far; float calm = 1. / (1. + far * .012), e = .2, a = hh(wp.xz); vec3 fall = normalize(cross(dFdx(wp), dFdy(wp))); float steep = smoothstep(.985, .86, abs(fall.y));
        if (cameraPosition.y < wp.y - .02 && abs(fall.y) > .8) {
          // From below: the whole sky squeezed into a bright circle overhead, and the deep mirrored around it
          float up = -v.y + (a - .85) * .16, win = smoothstep(.56, .74, up); vec3 c = mix(mix(deep, pale, .35 + .3 * a) * (.3 + .5 * sunC.g), mix(low, high, .35) * 1.15, win); c += sunC * (pow(max(dot(-v, sunDir), 0.), 40.) * 1.6 + smoothstep(1.15, 1.6, a) * .25 * win);
          gl_FragColor = vec4(c, .97); return;
        }
        vec3 n = normalize(vec3((a - hh(wp.xz + vec2(e, 0.))) * calm, .62, (a - hh(wp.xz + vec2(0., e))) * calm)); float f = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.); vec3 r = reflect(-v, n); r.y = abs(r.y);
        vec3 col = mix(pale, deep, smoothstep(.2, 6., d)) * (.35 + .65 * sunC.g); vec3 sky = mix(low, high, pow(r.y, .55)); float cl = n2(r.xz / (r.y + .25) * 1.5 + wind * .006); sky = mix(sky, vec3(1.) * low.g, smoothstep(.5, .9, cl) * .35); col = mix(col, sky, f * .85);
        col += sunC * (pow(max(dot(r, sunDir), 0.), 260.) * 7. + pow(max(dot(r, sunDir), 0.), 24.) * .12);
        float lap = sin(d * 7. - wind * 1.6 + n2(wp.xz * .6) * 5.) * .5 + .5, foam = smoothstep(.75, .0, d) * (.35 + .65 * lap) * smoothstep(.25, .6, n2(wp.xz * 2.2 + wind * .15)); foam = max(foam, steep * (.45 + .55 * n2(vec2(wp.x + wp.z, wp.y * .8 + wind * 5.) * 1.4)));
        col = mix(col, vec3(.95) * (.25 + .75 * low), clamp(foam, 0., 1.) * .8); float k = 1. - exp(-pow(far * haze, 2.)); col = mix(col, fogC, k);
        gl_FragColor = vec4(col, mix(clamp(.35 + d * .42 + f * .4 + foam, 0., .97), 1., k));
      }` });
  const inland = new THREE.Mesh(g, mat), sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200).rotateX(-Math.PI / 2), mat); sea.position.y = -0.02; inland.frustumCulled = sea.frustumCulled = false; sea.renderOrder = 1; inland.renderOrder = 2;
  const o = new THREE.Group(); o.add(sea, inland); sea.visible = !w.sky; o.mat = mat;
  // The pools inside caves under water
  for (const q of w.pockets || []) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5, 6, 6).rotateX(-Math.PI / 2), mat); m.position.set(q.x - Math.sin(q.yaw) * 0.75, q.y + 2, q.z - Math.cos(q.yaw) * 0.75); m.rotation.y = q.yaw; m.renderOrder = 2; o.add(m); }
  return o;
}
const SOFT = "varying vec4 c; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(c.rgb, c.a * (a * a * .6 + pow(a, 8.))); }";
function points(n, fill, vertex, uniforms = {}) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), k = new Float32Array(n * 4); for (let i = 0; i < n; i++) fill(i, (x, y, z) => p.set([x, y, z], i * 3), (...v) => k.set(v, i * 4)); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("k", new THREE.BufferAttribute(k, 4)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, ...uniforms }, vertexShader: `attribute vec4 k; varying vec4 c; uniform float wind, px; uniform vec3 eye;${vertex}`, fragmentShader: SOFT })); m.frustumCulled = false; m.renderOrder = 5; return m; }

export const CHARM = { frost: 0x8fe4ff, echo: 0xff9fe8, feather: 0xffe08a };
export function buildWorld(w) {
  groundMaps(w); coverMap(w);
  const root = new THREE.Group(), ground = groundMesh(w), solid = stuff(w), leaf = leaves("leaves"), frond = leaves("fern"), petals = leaves("blossom"), bough = leaves("needle"), sets = [], r = stream(w.seed, "crowns"), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Z = new THREE.Vector3(), color = new THREE.Color(), shades = [solid, leaf, frond, bough, petals, ground.mat];
  root.add(ground.g); const air0 = w.sky && skyline(w, { link, shared, LAND, NOISE, LAY, SWARD, LIT, CUT, light }); if (air0) root.add(air0), shades.push(air0.rock), (w.sky.fog = air0.fog);
  // ---- Everything placed, sorted by shape
  const by = new Map(); for (const q of [...w.things, ...w.flora]) { const g0 = w.regionAt(q.x, q.z).kind, pink = q.k.puffs?.length && (g0 === "blossom" || ((g0 === "vale" || g0 === "coast") && q.k.kind === "oak" && ((q.x * 0.71 + q.z * 0.37) % 1 + 1) % 1 < 0.5)), s = by.get(q.k) || by.set(q.k, [[], []]).get(q.k); s[pink ? 1 : 0].push(q); }
  for (const [k, pair] of by) for (const [pink, list] of pair.entries()) {
    if (!list.length) continue; const n = list.length, mats = new Float32Array(n * 16), cols = new Float32Array(n * 3), at = new Float32Array(n * 5), size = k.shape ? hypot(k.shape.r, max(-k.shape.lo[1], k.shape.hi[1])) : 2;
    list.forEach((q, i) => { M.compose(P.set(q.x, q.y, q.z), q.pitch ? Q.setFromEuler(new THREE.Euler(q.pitch, q.yaw, 0, "YXZ")) : Q.setFromAxisAngle(UP, q.yaw), Z.setScalar(q.s)); M.toArray(mats, i * 16); const g = pink ? "blossom" : q.g != null ? w.regions[q.g].kind : w.regionAt(q.x, q.z).kind, pal = k.kind === "pine" ? PINE : k.kind === "palm" ? [0x6f9a45, 0x83a648] : k.kind === "elder" ? [LEAF[g][0], LEAF[g][1]] : LEAF[g]; color.set(pal[floor(((q.t ?? (q.x * 0.37 + 900) % 1) * 97) % pal.length)]).multiplyScalar(0.85 + 0.3 * (((q.x * 7.1 + q.z * 3.3) % 1 + 1) % 1)); color.toArray(cols, i * 3); at.set([q.x, q.y + size * q.s * 0.45, q.z, size * q.s * 1.15, q.s], i * 5); });
    const lod = [], add = (g, m, from, to, cast, dye) => { if (!g) return; const mesh = new THREE.InstancedMesh(g, m, n); mesh.frustumCulled = false; mesh.boundingSphere = g.boundingSphere; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.onBeforeShadow = () => (mesh.count = mesh.userData.near); mesh.onAfterShadow = () => (mesh.count = mesh.userData.all); if (dye) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); root.add(mesh); lod.push({ mesh, from, to, dye, cast }); };
    const small = size < 4 && !k.tree, a = min(150, 34 + size * 3.4), end = small ? 130 + size * 60 : 1300;
    if (k.trim) add(light(geo(k.trim)), solid, 0, min(a, 60), true); add(light(geo(merge(k.mesh, k.beams))), solid, 0, k.far ? a : end, true); if (k.far) add(light(geo(k.far)), solid, a, end, false);
    if (k.puffs?.length || k.pine || k.palm) { const m = k.pine ? bough : k.palm ? frond : pink ? petals : leaf, c = k.soft ? 45 : 48 + size * 1.2; add(light(crown(k, 0, r)), m, 0, c, true, true); add(light(crown(k, 1, r)), m, c, k.soft ? 200 : c + 130, false, true); if (!k.soft) add(light(crown(k, 2, r)), m, c + 130, 1300, false, true); }
    sets.push({ n, mats, cols, at, lod, list });
  }
  // The shapes are on the graphics card now. Keep what collision reads, and what you can pick up.
  const kept = new Set(w.items.map((q) => q.kind)); w.spent = true;
  for (const k of by.keys()) if (k.mesh && !kept.has(k.kind)) (k.mesh = { pos: k.mesh.pos, idx: k.mesh.idx }), (k.far = k.beams = k.trim = null);
  // ---- Ropes, rising air, charms, the mill
  const rope = { pos: [], nor: [], col: [], mat: [], idx: [] };
  for (const q of w.ropes) if (!q.bare) { const n = q.steep ? 6 : 26, base = rope.pos.length / 3; for (let i = 0; i <= n; i++) { const p = ropeAt(q, i / n), o = ropeAt(q, min(1, i / n + 0.01)), z = ropeAt(q, max(0, i / n - 0.01)), t = new THREE.Vector3(o.x - z.x, o.y - z.y, o.z - z.z).normalize(), s = new THREE.Vector3().crossVectors(t, Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize(), u = new THREE.Vector3().crossVectors(s, t); for (let k = 0; k < 5; k++) { const a = k * 1.2566, c = Math.cos(a), e = Math.sin(a), nn = [s.x * c + u.x * e, s.y * c + u.y * e, s.z * c + u.z * e]; rope.pos.push(p.x + nn[0] * 0.055, p.y + nn[1] * 0.055, p.z + nn[2] * 0.055); rope.nor.push(...nn); rope.col.push(0.62, 0.42, 0.2); rope.mat.push(9); } if (i) for (let k = 0; k < 5; k++) { const b = base + (i - 1) * 5, j = (k + 1) % 5; rope.idx.push(b + k, b + j, b + 5 + k, b + j, b + 5 + j, b + 5 + k); } } }
  const rm = new THREE.Mesh(geo({ pos: Float32Array.from(rope.pos), nor: Float32Array.from(rope.nor), col: Float32Array.from(rope.col), mat: Float32Array.from(rope.mat), idx: Uint32Array.from(rope.idx) }), solid); rm.castShadow = true; rm.frustumCulled = false; root.add(rm);
  const spins = w.spins.map((q) => { const m = new THREE.Mesh(geo(q.mesh), solid); m.position.set(q.x, q.y, q.z); m.rotation.y = q.yaw; m.castShadow = true; root.add(m); return m; });
  const per = 90, air = points(max(1, w.updrafts.length * per), (i, at, k) => { const u = w.updrafts[floor(i / per)], a = i * 2.4; if (!u) return; at(u.x, u.y, u.z); k(a, u.r * (0.25 + 0.75 * ((i * 0.618) % 1)), u.h - u.y, (i * 0.377) % 1); }, `void main() { float t = fract(k.w + wind * .13), a = k.x + t * 7.; vec3 p = position + vec3(cos(a) * k.y, t * k.z, sin(a) * k.y); vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * .34 / -q.z, 1.5, 60.); c = vec4(.75, .95, 1., .5 * smoothstep(0., .08, t) * smoothstep(1., .7, t)); }`); root.add(air);
  const wild = { deepwood: [1, 0.9, 0.5], blossom: [1, 0.55, 0.7], glen: [0.4, 1, 0.9], marsh: [0.6, 1, 0.5], birch: [1, 0.8, 0.3] }, motes = points(420, (i, at, k) => { at((i * 0.618) % 1, (i * 0.377) % 1, (i * 0.7549) % 1); k(i % 7, i * 1.7, 0, 0); }, `uniform vec3 hue; uniform float amt; void main() { vec3 B = vec3(46., 16., 46.), p = position * B + vec3(sin(wind * .4 + k.y), wind * -.12, cos(wind * .33 + k.y)) * 1.6; p = eye + mod(p - eye, B) - B * .5; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(px * .05 / -q.z, 1., 14.); c = vec4(hue, amt * (.55 + .45 * sin(wind * 1.7 + k.y * 3.)) * smoothstep(23., 12., length(q.xyz))); }`, { hue: { value: new THREE.Color(1, 0.9, 0.6) }, amt: { value: 0.5 } }); root.add(motes);
  const halo = points(max(1, w.lights.length + w.charms.length), (i, at, k) => { const l = w.lights[i], q = w.charms[i - w.lights.length]; if (l) { color.set(l.c); at(l.x, l.y, l.z); k(color.r, color.g, color.b, l.r > 12 ? 3.2 : 1.1); } else if (q) { color.set(CHARM[q.kind]); at(q.x, q.y + 0.1, q.z); k(color.r, color.g, color.b, 1.5); } }, `uniform float dark; void main() { vec4 q = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = k.w > 90. ? 0. : clamp(px * k.w * 1.5 / -q.z, 2., 700.); c = vec4(k.rgb, mix(.16, .42, dark) * (.92 + .08 * sin(wind * 9. + position.x))); }`, { dark: { value: w.mood.night ? 1 : 0.2 } }); root.add(halo);
  const orb = new THREE.OctahedronGeometry(0.16, 1), petal = new THREE.SphereGeometry(0.15, 7, 5).scale(1, 0.3, 0.55).translate(0.2, -0.12, 0), charms = w.charms.map((q) => { const g = new THREE.Group(), c = CHARM[q.kind]; g.add(new THREE.Mesh(orb, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8 }))); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(petal, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: c, emissiveIntensity: 0.35, roughness: 0.6 })); m.rotation.y = i * 1.047; g.add(m); } g.position.set(q.x, q.y, q.z); root.add(g); return g; });
  const water = waters(w); root.add(water);
  const lawn = [meadow(190, 0.19, 11, 0.0066, 3), meadow(180, 0.54, 12, 0.013, 2, 15), ...undergrowth()]; lawn.forEach((m) => { if (w.sky) (m.material.defines.SKY = 1); root.add(m); });
  // A world with rooms under its hills (see deep.js)
  const cave = w.deep ? delve(w, { LIT, geo, light, root, solid, ground, foliage: [leaf, frond, bough, petals], lawn, water, shades }) : null; for (const s of sets) (s.outer = cave && s.list.map(cave.outer)), (s.list = null); if (cave) loose = cave.teach(stuff());
  const box = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(); let beat = 0;
  root.userData = {
    lawn, water, charms, halo, motes, ground, cave,
    lite(on) { for (const m of [solid, ground.mat, ...(air0 ? [air0.rock, air0.sea] : [])]) if (!!m.defines.LITE !== on) { on ? (m.defines.LITE = 1) : delete m.defines.LITE; m.needsUpdate = true; } },
    charm(i, on) { if (!charms[i]) return; charms[i].visible = on; halo.geometry.attributes.k.setW(w.lights.length + i, on ? 1.5 : 99); halo.geometry.attributes.k.needsUpdate = true; },
    // Choose what to draw, and in how much detail
    pick(cam, force, detail, sun, to) {
      box.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const m of lawn) m.userData.comb(w, box, cam.position);
      if (!force && ++beat % 3) return;
      const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z;
      for (const t of ground.tiles) { ball.center.copy(t.c); ball.radius = t.r + 6; t.m.visible = box.intersectsSphere(ball); if (!t.m.visible) continue; const d = max(0, hypot(t.c.x - ex, t.c.z - ez) - CH * 1.42); t.m.geometry = plates[d < 90 * detail ? 0 : d < 210 * detail ? 1 : d < 430 * detail ? 2 : 3]; }
      cave?.look(cam, box);
      for (const s of sets) {
        for (const l of s.lod) l.k = l.far = 0;
        for (let i = 0; i < s.n; i++) {
          const x = s.at[i * 5], y = s.at[i * 5 + 1], z = s.at[i * 5 + 2], R = s.at[i * 5 + 3], d = Math.sqrt((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2);
          if (d > 55 + R) { ball.center.set(x, y, z); ball.radius = R + 3; if (!box.intersectsSphere(ball)) continue; }
          if (cave && !cave.sees(x, y, z, R, s.outer[i])) continue;
          // Can it throw a shadow into the part of the world that has them?
          const a = x - to.x, b = y - to.y, c = z - to.z, along = a * sun.x + b * sun.y + c * sun.z, casts = a * a + b * b + c * c - along * along < (78 + R) ** 2 && along > -130;
          for (const l of s.lod) if (d >= l.from * detail && d < (l.to > 1200 ? l.to : l.to * detail)) { const o = casts ? l.k++ : s.n - ++l.far; l.mesh.instanceMatrix.array.set(s.mats.subarray(i * 16, i * 16 + 16), o * 16); if (l.dye) l.mesh.instanceColor.array.set(s.cols.subarray(i * 3, i * 3 + 3), o * 3); }
        }
        for (const l of s.lod) {
          const m = l.mesh, n = l.k + l.far; m.count = m.userData.all = n; m.userData.near = l.k; m.visible = n > 0; m.castShadow = l.cast && l.k > 0; if (!n) continue;
          // Those that cast stand first, so the shadow pass can stop early
          if (l.far && n < s.n) { m.instanceMatrix.array.copyWithin(l.k * 16, (s.n - l.far) * 16, s.n * 16); if (l.dye) m.instanceColor.array.copyWithin(l.k * 3, (s.n - l.far) * 3, s.n * 3); }
          m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; if (l.dye) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true; }
        }
      }
    },
    tick(t, focus) { wind.value = t; spins.forEach((m) => (m.rotation.z = t * 0.5)); charms.forEach((g, i) => { if (!g.visible) return; g.rotation.y = t * 0.9 + i; g.position.y = w.charms[i].y + Math.sin(t * 1.7 + i) * 0.07; }); const h = wild[w.regionAt(focus.x, focus.z).kind] || [1, 0.92, 0.7], u = motes.material.uniforms; u.hue.value.lerp(color.setRGB(...h), 0.02); u.amt.value = w.mood.night ? 0.9 : 0.42; },
    dispose() { for (const l of Object.values(w.kit)) for (const k of l) k.drawn?.dispose(); if (cave) cave.dispose(), (loose = null); root.traverse((m) => { if (m.geometry && !plates.includes(m.geometry)) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); if (m.material && !shades.includes(m.material)) m.material.dispose(); }); shades.forEach((m) => m.dispose()); },
  };
  return root;
}
// One loose thing you can carry, drawn with the same material as the world.
let loose = null;
export function oar() { const j = new Joiner(), c = [0.2, 0.12, 0.06], p = [0.25, 0.16, 0.08]; j.tube([[-0.62, 0, 0, 0.03], [0, 0, 0, 0.036], [1.9, 0, 0, 0.03]], MAT.wood, c, 7).slab(2.2, 0, 0, 0.36, 0.1, 0.018, MAT.wood, p); return merge(j); }
export function propObject(k) { loose ||= stuff(); const m = new THREE.Mesh((k.drawn ||= geo(k.mesh)), loose); m.castShadow = m.receiveShadow = true; return m; }

const QUAD = "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
export class Stage {
  constructor(canvas) {
    let gl; try { gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch (e) { sorry("Thistle cannot draw here", "This browser is not letting the game use the graphics card (WebGL 2). Update the browser, or turn on hardware acceleration in its settings, then load the page again."); throw e; }
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
    // How much this machine can take. Decided before anything is painted, then corrected in play.
    this.best = guess(gl.getContext()); const asked = localStorage["hs.quality"]; this.auto = !["0", "1", "2"].includes(asked); this.level = this.auto ? this.found() : +asked;
    bakeSkins(gl, TIERS[this.level].skins);
    canvas.addEventListener("webglcontextlost", (e) => (e.preventDefault(), (this.lost = true)));
    canvas.addEventListener("webglcontextrestored", () => { forget(); bakeSkins(gl, TIERS[this.level].skins); this.quality(this.auto ? "auto" : this.level); this.onrestored?.().finally(() => (this.lost = false)); });
    this.scene = new THREE.Scene(); this.bounce = new THREE.PMREMGenerator(gl);
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 2600);
    this.hemi = new THREE.HemisphereLight(0xfffcee, 0x948da9, 1.2);
    this.sun = new THREE.DirectionalLight(0xffe1a8, 4.4);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.08;
    this.sun.shadow.radius = 2.2;
    Object.assign(this.sun.shadow.camera, { left: -54, right: 54, top: 54, bottom: -54, near: 1, far: 260 });
    this.lamps = Array.from({ length: 4 }, () => Object.assign(new THREE.PointLight(0xffffff, 0, 14, 1.5), { lamp: null }));
    this.near = new THREE.PointLight(0xffe8c4, 1.2, 6, 1.4);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2300, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared, haze: { value: new THREE.Color() }, soil: { value: new THREE.Color() }, probe: { value: 0 }, night: { value: 0 } },
      vertexShader: "varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);\n#ifdef SKY\n gl_Position.z = gl_Position.w * .999999;\n#endif\n }",
      fragmentShader: `varying vec3 d; uniform vec3 high, low, sunDir, sunC, haze, soil; uniform float wind, night, probe;${NOISE}
        float puff(vec2 p) { float s = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++) { s += a * n2(p); p = m * p + 1.7; a *= .5; } return s; }
        void main() {
          vec3 n = normalize(d); float s = max(dot(n, sunDir), 0.), up = clamp(n.y, 0., 1.); vec3 c = mix(low, high, 1. - exp(-up * 5.5)); c = mix(c, c * mix(vec3(1.), sunC / max(sunC.r, .01), .7) * 1.25, pow(s, 3.) * (1. - up) * .8);
          // Heaped clouds: how much cloud lies between here and the sun decides how dark each part is
          vec2 p = n.xz / (up + .2) * vec2(1.25, 1.7) + wind * .003 + 4.; p += (puff(p * 1.3 + 9.) - .5) * .4; vec2 to = normalize(sunDir.xz + 1e-4) * .085;
          float k = puff(p), body = smoothstep(.49, .6, k) * smoothstep(.015, .1, up), thick = smoothstep(.5, .74, k), over = 0.; for (int i = 1; i <= 3; i++) over += max(0., puff(p + to * float(i)) - .47);
          vec3 warm = sunC / max(sunC.r, .01), rim = mix(vec3(1.), warm, .75) * mix(1.35, .3, night), under = mix(mix(high, low, .45), rim, .28) * mix(.86, .5, night); vec3 cloud = mix(under, rim, exp(-over * 3.6) * (1. - thick * .25)); cloud += rim * pow(s, 6.) * (1. - thick) * .55; c = mix(c, cloud, body * .94);
          float veil = smoothstep(.5, .85, puff(p * mat2(.5, -.3, .5, .8) * 1.4 + 31.)) * smoothstep(.1, .4, up); c = mix(c, rim * .92, veil * .3 * (1. - body));
          c += sunC * (pow(s, 6.) * .07 + pow(s, 60.) * .28 * (1. - body * .6) + smoothstep(.9988, .9994, s) * mix(4., 2.4, night) * (1. - body) * (1. - probe));
          vec2 g = floor(n.xz / (n.y + .4) * 130.); c += night * step(.9962, hash(g)) * smoothstep(.05, .4, n.y) * (1. - body) * (.5 + .5 * sin(wind * 2. + hash(g + 3.) * 40.)) * (1. - probe);
          c = mix(haze, c, smoothstep(-.02, .2, n.y)); c *= mix(1.5, 1.15, night) * (1. - .33 * probe); if (probe > .5) c = mix(soil, c, smoothstep(-.08, .06, n.y)); gl_FragColor = vec4(c, 1.);
        }`,
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 10; // last of the solid things, so its clouds are only worked out where they show
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sky, this.near, ...this.lamps);
    this.dust();
    this.finish();
    this.flocks = [];
    this.open = 0; this.beat = 0;
    this.apply();
    // A tablet turned round may tell its new size a little late; a page zoomed, or moved to another screen, changes how fine it is
    let late; const fit = () => { this.pace.fit(this.range(), devicePixelRatio); this.scale = this.pace.scale; this.resize(); }; addEventListener("resize", () => { fit(); clearTimeout(late); late = setTimeout(() => (innerWidth !== this.wide || innerHeight !== this.high) && fit(), 350); });
  }
  finish() {
    const half = { type: THREE.HalfFloatType };
    this.blur = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half));
    this.haze = new THREE.WebGLRenderTarget(4, 4, { ...half, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const pass = (uniforms, fragmentShader) => {
      const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false }));
      m.frustumCulled = false;
      s.add(m);
      return Object.assign(s, { u: uniforms, mat: m.material });
    };
    this.smear = pass({ src: { value: null }, dir: { value: new THREE.Vector2() }, cut: { value: 1 } }, `varying vec2 v; uniform sampler2D src; uniform vec2 dir; uniform float cut;
      void main() { vec3 s = vec3(0.); float w = 0.; for (int i = -6; i <= 6; i++) { float k = exp(-float(i * i) * .07); s += max(vec3(0.), min(texture2D(src, v + dir * float(i)).rgb, vec3(6.)) - cut) * k; w += k; } gl_FragColor = vec4(s / w, 1.); }`);
    // Shade in the corners and light in the air: soft things, so worked out on a quarter of the points
    this.veil = pass({ depth: { value: null }, inv: { value: this.cam.projectionMatrixInverse }, world: { value: this.cam.matrixWorld }, shadow: { value: null }, toSun: { value: new THREE.Matrix4() }, ratio: { value: 1 }, texel: { value: new THREE.Vector2() } }, `varying vec2 v; uniform sampler2D depth; uniform highp sampler2DShadow shadow; uniform mat4 inv, world, toSun; uniform float ratio; uniform vec2 texel;
      vec3 at(vec2 c) { vec4 p = inv * vec4(c * 2. - 1., texture2D(depth, c).r * 2. - 1., 1.); return p.xyz / p.w; }
      void main() {
        vec2 u = (floor(v / texel) + .5) * texel; float z = texture2D(depth, u).r; vec3 pos = at(u); float spin = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))), sum = 0.;
        if (z < .99999 && pos.z > -90.) {
          vec3 px1 = at(u + vec2(texel.x, 0.)) - pos, px2 = pos - at(u - vec2(texel.x, 0.)), py1 = at(u + vec2(0., texel.y)) - pos, py2 = pos - at(u - vec2(0., texel.y)); vec3 n = normalize(cross(abs(px1.z) < abs(px2.z) ? px1 : px2, abs(py1.z) < abs(py2.z) ? py1 : py2)); vec2 dir = vec2(cos(spin * 6.28), sin(spin * 6.28));
          for (int i = 0; i < 12; i++) {
            dir = mat2(-.737, .676, -.676, -.737) * dir; float f = (float(i) + spin) / 12.; vec3 d = at((floor((u + dir * vec2(1., ratio) * (.004 + f * f * .75) / max(1., -pos.z)) / texel) + .5) * texel) - pos; float r = max(.001, length(d));
            sum += max(0., dot(n, d) / r - .1) * (1. - smoothstep(.25, 1.7, r));
          }
        }
        // Sunbeams: walk along the view and ask the shadow map how much of the air is lit
        vec3 o = world[3].xyz, ray = mat3(world) * pos; float dist = length(ray), len = min(dist, 30.), lit = 0.; ray /= dist;
        for (int i = 0; i < 12; i++) { vec4 s = toSun * vec4(o + ray * len * (float(i) + spin) / 12., 1.); s.xyz /= s.w; lit += (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) ? .5 : texture(shadow, s.xyz); }
        gl_FragColor = vec4(mix(exp(-sum * .315), 1., smoothstep(40., 90., -pos.z)), lit / 12., min(-pos.z, 3000.), 1.);
      }`);
    this.grade = pass({
      frame: { value: null }, veil: { value: this.haze.texture }, size: { value: new THREE.Vector2() }, glow: { value: this.blur[1].texture }, depth: { value: null }, inv: { value: this.cam.projectionMatrixInverse }, world: { value: this.cam.matrixWorld },
      ...airU, sunC, sunDir, fogC: { value: new THREE.Color() }, blueC: { value: new THREE.Color() }, haze: { value: 0.001 }, gain: { value: 1 }, top: { value: 0 }, soak: { value: 0 }, seaC: { value: new THREE.Color() }, texel: { value: new THREE.Vector2() }, night: { value: 0 }, wind,
    }, `varying vec2 v; uniform sampler2D frame, glow, depth, veil; uniform mat4 inv, world; uniform float night, wind, haze, gain, top, soak; uniform vec2 texel, size; uniform vec3 sunC, sunDir, fogC, blueC, seaC;${AIR}
      float ripple(vec2 p) { for (int i = 0; i < 3; i++) p += vec2(sin(p.y * 1.7 + wind * 1.1), cos(p.x * 1.6 - wind * .9)) * .55; return pow(1. - abs(sin(p.x + p.y)), 5.); }
      vec3 at(vec2 c) { vec4 p = inv * vec4(c * 2. - 1., texture2D(depth, c).r * 2. - 1., 1.); return p.xyz / p.w; }
      // Film response: keeps bright colours from turning neon
      vec3 film(vec3 c) {
        c = mat3(.842479, .0423283, .0423757, .0784336, .8784686, .0784336, .0792237, .0791661, .879143) * c; c = (clamp(log2(max(c, 1e-6)), -12.47393, 4.026069) + 12.47393) / 16.5; vec3 a = c * c, b = a * a;
        c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232; float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.24)); l = pow(max(l, 0.), 1.24); c = l + (c - l) * 1.1;
        return mat3(1.196879, -.0528969, -.0529716, -.0980209, 1.1519031, -.0980435, -.0990297, -.0989612, 1.1510737) * c;
      }
      void main() {
        float z = texture2D(depth, v).r; vec3 pos = at(v), col = texture2D(frame, v).rgb; bool sky = z > .99999;
        float spin = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))); vec3 o = world[3].xyz, ray = mat3(world) * pos; float dist = length(ray); ray /= dist; float toward = max(dot(ray, sunDir), 0.);
        #ifndef PLAIN
        // A little crispness, as a lens would give
        vec3 soft = (texture2D(frame, v + vec2(texel.x, 0.)).rgb + texture2D(frame, v - vec2(texel.x, 0.)).rgb + texture2D(frame, v + vec2(0., texel.y)).rgb + texture2D(frame, v - vec2(0., texel.y)).rgb) * .25; col = max(col + clamp(col - soft, -.06, .06) * .4, 0.);
        // Bring the quarter-size veil back up, taking only from points at about this depth
        vec2 q = v * size - .5, f = fract(q), g = floor(q); vec3 veiled = vec3(0.); float all = 0.; for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 e = vec2(x, y), k = mix(1. - f, f, e); vec3 t = texture2D(veil, (g + e + .5) / size).rgb; float w = (k.x * k.y + .02) / (.001 + abs(t.b + pos.z) / max(.5, -pos.z)); veiled += t * w; all += w; } veiled /= all;
        col *= veiled.r; col += sunC * veiled.g * min(dist, 30.) * .0011 * (.25 + 1.8 * pow(toward, 3.));
        #endif
        // Air: distance turns blue away from the sun and gold towards it, thickest low down
        if (soak > 0.) {
          // Under water: red goes first, the far side of everything is blue-green, and light plays over the bed
          float len = ray.y > .001 ? min(dist, (top - o.y) / ray.y) : min(dist, 400.); vec3 p = o + ray * dist; float down = top - p.y;
          if (!sky && down > .1) col *= 1. + ripple(p.xz * .8) * 1.5 * exp(-down * .1) * (.3 + .7 * sunC.g);
          vec3 sea = seaC * (.45 + .75 * smoothstep(-.7, .9, ray.y)) * exp(-(top - o.y) * .055); col = mix(sea, col * exp(-len * vec3(.075, .018, .022)), exp(-len * .052));
        } else if (!sky) { float h0 = max(o.y, 0.), dh = ray.y * dist, thick = haze * exp(-h0 * .008) * (abs(dh) < .5 ? 1. : (1. - exp(-dh * .008)) / (dh * .008)); float k = 1. - exp(-pow(dist * thick, 1.35)); 
        #ifdef DEEP
        k *= 1. - roofed(o + ray * dist);
        #endif
        vec3 air = mix(blueC, fogC, clamp(.35 + .9 * toward * toward, 0., 1.)); air += sunC * pow(toward, 12.) * .12; col = mix(col, air, k); }
        #ifdef DEEP
        col = mist(col, o, ray, dist, spin, toward);
        #endif
        col += texture2D(glow, v).rgb * .3; col *= gain; float l = dot(col, vec3(.3, .6, .1)); col *= mix(mix(vec3(.97, 1., 1.03), vec3(.86, 1., 1.2), night), mix(vec3(1.07, 1., .88), vec3(1.), night), smoothstep(.01, .42, l));
        col = film(col); col *= 1.05 - .5 * dot(v - .5, v - .5);
        gl_FragColor = vec4(clamp(col, 0., 1.) + (spin - .5) / 255., 1.);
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
    const { gl, cam } = this; this.wide = innerWidth; this.high = innerHeight; gl.setPixelRatio(this.scale); gl.setSize(innerWidth, innerHeight);
    const w = max(2, Math.round(innerWidth * this.scale)), h = max(2, Math.round(innerHeight * this.scale)); this.frame.setSize(w, h); this.blur.forEach((b) => b.setSize(w >> 2, h >> 2)); const hw = (w + 1) >> 1, hh = (h + 1) >> 1; this.haze.setSize(hw, hh); this.grade.u.size.value.set(hw, hh); this.veil.u.ratio.value = innerWidth / innerHeight; this.veil.u.texel.value.set(1 / w, 1 / h);
    cam.aspect = innerWidth / innerHeight; this.grade.u.texel.value.set(1 / w, 1 / h); px.value = h; cam.updateProjectionMatrix();
  }
  // "auto", or 0 fast, 1 balanced, 2 best. Automatic starts from what the machine looks able to
  // do and moves from there. A chosen level stays, and only its sharpness gives way.
  quality(q) { this.auto = q === "auto"; this.level = this.auto ? this.found() : +q; this.apply(); }
  // The level this device was found to manage. After two days it is worth trying one better: it may only have been busy.
  found() { const l = localStorage["hs.auto"], old = Date.now() - (localStorage["hs.autoAt"] || 0) > 1728e5; return min(this.best, l === undefined ? 2 : +l + (old ? 1 : 0)); }
  apply(keep = false) {
    const t = (this.t = TIERS[this.level]), gl = this.gl; this.pace = new Pace({ scale: this.range(), dpr: devicePixelRatio, at: keep ? this.scale : begin(this.level, innerWidth, innerHeight), drop: this.auto && this.level > 0, want: this.pace?.want }); this.scale = this.pace.scale;
    bakeSkins(gl, t.skins);
    this.frame?.dispose(); this.frame = new THREE.WebGLRenderTarget(4, 4, { ...(t.rich ? { type: THREE.HalfFloatType } : { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }), depthTexture: new THREE.DepthTexture(4, 4), samples: t.samples });
    this.grade.u.frame.value = this.frame.texture; this.grade.u.depth.value = this.veil.u.depth.value = this.frame.depthTexture;
    if (this.sun.shadow.mapSize.x !== t.shadow) { this.sun.shadow.mapSize.set(t.shadow, t.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.fresh = true;
    const plain = !t.lens; if (!!this.grade.mat.defines.PLAIN !== plain) { plain ? (this.grade.mat.defines.PLAIN = 1) : delete this.grade.mat.defines.PLAIN; this.grade.mat.needsUpdate = true; }
    this.lawns(); this.resize();
  }
  lawns() { const W = this.world?.userData; if (!W) return; W.lite(!this.t.rich); W.lawn.forEach((m, i) => { m.visible = i < 2 ? this.t.blades[i] > 0 : this.t.bits; m.userData.thin?.(this.t.blades[i]); }); }
  // Least and most sharpness. Left to itself, a very large screen stays at what its size allows.
  range() { const [lo, hi] = this.t.scale, top = this.auto ? begin(this.level, innerWidth, innerHeight) : hi; return [Math.min(lo, top), top]; }
  // Is this a frame to draw? See Pace: it says when to give up sharpness, or a level of picture.
  steady(dt) {
    const p = this.pace, was = p.scale, say = p.frame(dt, document.hidden); if (say === "scale" || p.scale !== was) (this.scale = p.scale), this.resize();
    if (say === "drop") { this.level--; localStorage["hs.auto"] = this.level; localStorage["hs.autoAt"] = Date.now(); this.apply(true); }
    return say !== "hold" && say !== "skip";
  }
  load(w) {
    if (this.world) (this.scene.remove(this.world), this.world.userData.dispose());
    this.world = buildWorld(w); this.w = w; this.lamps.forEach((l) => ((l.lamp = null), (l.intensity = 0))); this.clouds = []; this.wipe(); this.scene.add(this.world); this.lawns();
    const t = w.mood, night = t.night ? 1 : 0, u = this.sky.material.uniforms; low.value.set(t.sky[1]); high.value.set(t.sky[0]); u.haze.value.set(t.fog); u.night.value = this.grade.u.night.value = night;
    const g = this.grade.u; g.fogC.value.set(t.fog); g.blueC.value.set(t.far); g.haze.value = night ? 0.0021 : 0.0017; g.seaC.value.set(night ? 0x0c3444 : 0x2a7f86); g.gain.value = t.gain; u.soil.value.set(t.ground).multiplyScalar(w.sky ? 1.1 : 0.5); if (w.sky) w.sky.fog(t); const dome0 = this.sky.material; if (!!dome0.defines.SKY !== !!w.sky) (w.sky ? (dome0.defines.SKY = 1) : delete dome0.defines.SKY), (dome0.needsUpdate = true); this.world.userData.water.mat.uniforms.haze.value = 0.0016;
    this.sun.color.set(t.light); this.sun.intensity = t.power; sunC.value.set(t.light).multiplyScalar(t.power / 4); this.near.color.set(night ? 0xffd9a0 : 0xffe8c4); sunDir.value.set(...t.sun).normalize(); this.fresh = true;
    { const d = this.grade.mat.defines; if (!!d.DEEP !== !!w.deep) { w.deep ? (d.DEEP = 1) : delete d.DEEP; this.grade.mat.needsUpdate = true; } }
    // The sky itself lights the shade
    const box = new THREE.Scene(), dome = this.sky.clone(); dome.position.set(0, 0, 0); dome.scale.setScalar(0.02); box.add(dome); u.probe.value = 1; this.probe?.dispose(); this.probe = this.bounce.fromScene(box, 0.03, 0.1, 100); u.probe.value = 0; this.scene.environment = this.probe.texture; this.scene.environmentIntensity = t.fill; this.hemi.intensity = 0;
  }
  // Startled birds: how everyone learns that somebody broke cover.
  flock(at, n = 26) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.16, 0.42, 0, -0.05, 0, 0, 0.16, -0.42, 0, -0.05, 0, 0, -0.16], 3)); g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: this.w.mood.night ? 0xcfe0ff : 0x2a2430, side: THREE.DoubleSide }), n); m.frustumCulled = false; this.scene.add(m); this.flocks.push({ m, t: 0, b: Array.from({ length: n }, (_, i) => ({ a: i * 2.4, r: 0.6 + Math.random() * 2, up: 4 + Math.random() * 3.5, s: 0.8 + Math.random() * 0.7, x: at.x, y: at.y + 0.4, z: at.z })) });
  }
  fly(dt) { const o = (this.o ||= new THREE.Object3D()); this.flocks = this.flocks.filter((f) => { f.t += dt; f.b.forEach((b, i) => { const a = b.a + f.t * (0.9 + b.s * 0.4), r = b.r + f.t * 1.9; o.position.set(b.x + Math.cos(a) * r, b.y + b.up * f.t * (1 - f.t * 0.028), b.z + Math.sin(a) * r); o.rotation.set(0, -a, Math.sin(f.t * 17 + i) * 0.15); o.scale.set(1, 1, 1).multiplyScalar(1.5 * b.s); o.scale.x *= 0.45 + 0.55 * Math.abs(Math.cos(f.t * 11 + i)); o.updateMatrix(); f.m.setMatrixAt(i, o.matrix); }); f.m.instanceMatrix.needsUpdate = true; if (f.t < 13) return true; this.scene.remove(f.m); f.m.geometry.dispose(); f.m.dispose(); return false; }); }
  // Could somebody standing here be in the picture, or throw a shadow into it?
  sees(p) { const c = this.cam, b = (this.eyeBox ||= new THREE.Frustum()), m = (this.eyeMat ||= new THREE.Matrix4()); if (hypot(p.x - c.position.x, p.y - c.position.y, p.z - c.position.z) < 24) return true; b.setFromProjectionMatrix(m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); const s = (this.eyeBall ||= new THREE.Sphere(new THREE.Vector3(), 4)); s.center.set(p.x, p.y + 1, p.z); return b.intersectsSphere(s); }
  draw(focus, t, dt, { blocked = false, bodies = [], top = null } = {}) {
    const { gl, cam } = this, step = min(dt, 0.1), W = this.world?.userData; this.drew = !!W && !this.lost && this.steady(dt); if (!this.drew) return;
    W.tick(t, focus); W.cave?.air(this, focus); this.fly(step); this.open += ((blocked ? 1 : 0) - this.open) * (1 - Math.exp(-(blocked ? 16 : 7) * step));
    cutAt.value.set(focus.x, focus.y + (focus.h < 1 ? 0.4 : 0.75), focus.z, this.open < 0.02 ? 0 : this.open); cutFeet.value = focus.y; eye.value.copy(cam.position);
    touch.value.forEach((v, i) => (bodies[i] ? v.set(bodies[i].x, bodies[i].y, bodies[i].z, min(1.6, hypot(bodies[i].vx || 0, bodies[i].vz || 0) * 0.25)) : v.set(0, -99, 0, 0)));
    this.near.position.set(focus.x, focus.y + 1.5, focus.z).lerp(cam.position, 0.25); this.near.intensity = 0.25 + this.open * 1.5 + (top != null ? 0.7 : 0); this.grade.u.soak.value = top != null ? 1 : 0; this.grade.u.top.value = top ?? 0;
    const want = this.w.lights.map((l) => [hypot(l.x - focus.x, l.y - focus.y - 1, l.z - focus.z), l]).filter((q) => q[0] < 26).sort((a, b) => a[0] - b[0]).slice(0, 4).map((q) => q[1]);
    for (const l of this.lamps) { const keep = want.includes(l.lamp), goal = keep ? (this.w.mood.night ? 11 : 8) * (l.lamp.r / 8) : 0; l.intensity += (goal - l.intensity) * (1 - Math.exp(-6 * step)); if (!keep && l.intensity < 0.05) { l.lamp = want.find((q) => !this.lamps.some((o) => o.lamp === q)) || null; if (l.lamp) (l.position.set(l.lamp.x, l.lamp.y, l.lamp.z), l.color.set(l.lamp.c), (l.distance = l.lamp.r * 1.8)); } }
    this.age(step);
    const a = this.motesOf.geometry.attributes;
    this.bits.forEach((b, i) => { if ((b.t += step) > b.life) return a.size.setX(i, 0); b.v[1] -= b.fall * step * 9; for (let k = 0; k < 3; k++) (b.p[k] += b.v[k] * step), (b.v[k] *= Math.exp(-3 * step)); a.position.setXYZ(i, ...b.p); a.tint.setXYZW(i, b.c.r, b.c.g, b.c.b, b.fade * (1 - b.t / b.life)); a.size.setX(i, b.size * (0.6 + b.t / b.life)); });
    a.position.needsUpdate = a.tint.needsUpdate = a.size.needsUpdate = true;
    const q = 1.0, u = this.sun.target.position; u.set(Math.round(focus.x / q) * q, Math.round(focus.y / q) * q, Math.round(focus.z / q) * q); this.sun.position.copy(u).addScaledVector(sunDir.value, 130);
    this.sky.position.copy(cam.position); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); W.pick(cam, this.fresh, this.t.detail, sunDir.value, u); gl.shadowMap.needsUpdate = this.fresh || ++this.beat % this.t.every === 0; this.fresh = false;
    gl.setRenderTarget(this.frame); gl.render(this.scene, cam);
    const s = this.smear.u; s.src.value = this.frame.texture; s.cut.value = 1.15; s.dir.value.set(4 / this.frame.width, 0); gl.setRenderTarget(this.blur[0]); gl.render(this.smear, this.flat); s.src.value = this.blur[0].texture; s.cut.value = 0; s.dir.value.set(0, 4 / this.frame.height); gl.setRenderTarget(this.blur[1]); gl.render(this.smear, this.flat);
    if (this.t.lens && this.sun.shadow.map) { const e = this.veil.u; e.shadow.value = this.sun.shadow.map.depthTexture; e.toSun.value.copy(this.sun.shadow.matrix); gl.setRenderTarget(this.haze); gl.render(this.veil, this.flat); } gl.setRenderTarget(null); gl.render(this.grade, this.flat);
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
