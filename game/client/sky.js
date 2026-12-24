// The picture of a world in the air: the rock under the islands, the sea of cloud below them,
// and the streams that run off their edges. Everything else is drawn by view.js as usual.
import * as THREE from "three";
import { N, S, HALF } from "../shared/land.js";
import { clamp, smooth, stream } from "../shared/num.js";
const { min, max, floor, hypot, sqrt } = Math;

// How much sun reaches a point, walking towards it past the islands: they have a top and a bottom,
// so light passes beneath them.
export function sunlit(w) {
  const { h } = w, { brink, base } = w.sky, [sx, sy, sz] = w.mood.sun, l = hypot(sx, sz) || 1, dx = sx / l, dz = sz / l, up = sy / l;
  return (x, y, z, from = 5) => {
    let lit = 1; for (let t = from; t < 300; t += 3 + t * 0.1) {
      const i = floor((x + dx * t + HALF) / S + 0.5), j = floor((z + dz * t + HALF) / S + 0.5); if (i < 0 || j < 0 || i >= N || j >= N) break; const k = j * N + i; if (brink[k] < -2) continue;
      const Y = y + up * t, soft = 2 + t * 0.1; if (Y > 175) break; const into = min(brink[k] + 1, h[k] - Y, Y - (base[k] > 9e3 ? h[k] - 8 : base[k])); lit = min(lit, 0.5 - into / soft); if (lit <= 0) return 0;
    } return lit;
  };
}
// Into the cover map: how far inside the brink (blue), and the light underneath (alpha)
export function brinkMap(w, d, M) {
  const { col, mood } = w, { brink, base } = w.sky, light = sunlit(w), under = new Float32Array(N * N).fill(1); for (let k = 0; k < N * N; k++) if (brink[k] > -7) under[k] = light((k % N) * S - HALF, base[k] < 9e3 ? base[k] - 4 : w.h[k] - 7, floor(k / N) * S - HALF, 4);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i - 511.5, z = j - 511.5, k = (j * M + i) * 4, e = col.over(x, z); d[k + 2] = clamp((e + 4) / 12, 0, 1) * 255; const a = min(N - 2, max(0, (x + HALF) / S)), b = min(N - 2, max(0, (z + HALF) / S)), p = floor(a), q = floor(b), u = a - p, v = b - q, o = q * N + p; d[k + 3] = (e < -9 ? 1 : (under[o] * (1 - u) + under[o + 1] * u) * (1 - v) + (under[o + N] * (1 - u) + under[o + N + 1] * u) * v) * 255; }
}

// ---- Rock ------------------------------------------------------------------------------------
function crag({ link, LAND, NOISE, LAY, SWARD, LIT, CUT }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (s) => {
    link(s); s.vertexShader = "attribute vec2 kind; varying vec3 wp, wn; varying vec2 vk;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n wp = (modelMatrix * vec4(transformed, 1.)).xyz; wn = normal; vk = kind;");
    s.fragmentShader = `varying vec3 wp, wn; varying vec2 vk; uniform vec3 sunDir; vec3 bent; float lit = 1., rough = 1., hollow = 1.;${LAND}${NOISE}${CUT}${LAY}${SWARD}\n` + s.fragmentShader
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n cutaway(wp, 0.);")
      .replace("#include <color_fragment>", `
        vec3 n = normalize(wn); float far = length(wp - cameraPosition), nigh = smoothstep(46., 10., far), off = smoothstep(40., 170., far), mid = n2(wp.xz * .31 + wp.y * .2), big = n2(wp.xz * .045 + wp.y * .03), red = smoothstep(1.35, 2.1, vColor.r / max(vColor.g, .01));
        vec3 bed = vec3(wp.x, wp.y * 1.35, wp.z); Skin s = stony(bed, n, 4.6, nigh), wide = stony(bed.zyx + 9., n.zyx, 27., 0.);
        #ifndef LITE
        Skin vast = stony(bed.yzx * vec3(.8, 1., 1.) + 31., n.yzx, 96., 0.);
        #else
        Skin vast = wide;
        #endif
        s.n = s.n * .8 * (1. - .6 * off) + wide.n.zyx * .95 + vast.n.zxy * .8 * off; s.h = mix(s.h, wide.h, .45); s.ao *= mix(1., wide.ao, .75) * mix(1., vast.ao, .7 * off); s.c = mix(s.c, vec3(.75), .5 * off) * mix(vec3(1.), wide.c, .6 + .3 * off) * mix(vec3(1.), vast.c, .6 * off);
        // Beds of paler and darker stone, and dark streaks where water has run down
        float lay1 = n2(vec2(wp.y * .55 + 2.2 * n2(wp.xz * .06), 3.)), run = n2(vec2((wp.x + wp.z) * .23 + mid * 1.5, wp.y * .06)) * n2(vec2((wp.x - wp.z) * .37 + mid, wp.y * .11 + 4.)); s.c *= (.72 + .5 * lay1) * mix(1., .66, smoothstep(.34, .7, run) * smoothstep(.75, .3, abs(n.y))) * vColor.rgb * 1.06;
        vec4 tn = texture2D(tint, onMap(wp.xz)); vec3 grassy = sward(tn.rgb * tn.rgb, wp.xz); float below = ground(wp.xz) - wp.y;
        // Moss on every shelf, thickest near the turf, and turf itself on the lip
        float moss = smoothstep(.5, .72, mid * .5 + n.y * .55 + .3 * smoothstep(9., 0., below) + (.5 - s.h) * .45) * (1. - .85 * red) * smoothstep(-.45, .1, n.y); s.c = mix(s.c, grassy * (.35 + .75 * s.h) * .9, moss * .85); s.n *= 1. - .5 * moss;
        float fringe = smoothstep(1.1 + 1.6 * mid, .1, below) * smoothstep(-.9, -.1, n.y); Skin top = flatly(0, wp.xz, 1.25); top.c = mix(top.c, vec3(.95), .4) * grassy * vColor.g / max(vColor.g, .2); top.n *= .6; s = blend(s, top, max(vk.x * smoothstep(.35, .6, n.y + .2 * mid), fringe * .85));
        diffuseColor.rgb = s.c; rough = clamp(s.r, .3, 1.); hollow = s.ao; bent = normalize(n + s.n * (1. - .45 * smoothstep(30., 160., far))); lit = vk.y;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(bent, 0.)).xyz), nonPerturbedNormal = normalize(vNormal);")
      .replace("#include <lights_fragment_end>", LIT);
  };
  return mat;
}

// ---- The sea of cloud ------------------------------------------------------------------------
// Heaped cloud, painted once as a map of heights that repeats: round heads on rounder heads. Each
// point of the picture then feels its way down through two copies of it, gathering light.
let heaps = null;
function heapMap() {
  const M = 512, d = new Uint8Array(M * M * 4), r = stream("heaps"), f = new Float32Array(M * M);
  const heads = (n, hard) => { const at = Array.from({ length: n * n }, () => [r.next(), r.next(), 0.55 + 0.45 * r.next()]); return (x, y) => { x *= n; y *= n; const i = floor(x), j = floor(y); let v = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const [p, q, s] = at[((j + b + n) % n) * n + ((i + a + n) % n)], X = x - i - a - p, Y = y - j - b - q, e = 1 - (X * X + Y * Y) / (s * s * 1.1); if (e > 0) v = max(v, s * sqrt(e) * hard + s * e * (1 - hard)); } return v; }; };
  const A = heads(4, 0.2), B = heads(9, 0.6), C = heads(21, 0.75), D = heads(47, 0.7), E = heads(110, 0.6);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = i / M, y = j / M, a = A(x, y), b = B(x, y), c = C(x, y); f[j * M + i] = a * 0.4 + b * (0.1 + 0.28 * a) + c * (0.07 + 0.2 * b) + D(x, y) * (0.04 + 0.1 * c) + E(x, y) * 0.045; }
  for (let k = 0; k < M * M; k++) (d[k * 4] = min(255, f[k] * 255)), (d[k * 4 + 3] = 255);
  heaps = new THREE.DataTexture(d, M, M); heaps.wrapS = heaps.wrapT = THREE.RepeatWrapping; heaps.magFilter = THREE.LinearFilter; heaps.minFilter = THREE.LinearMipmapLinearFilter; heaps.generateMipmaps = true; heaps.needsUpdate = true; return heaps;
}
const TOP = 8, DEEP = 40;
function clouds(w, { shared, LAND }) {
  const m = w.mood, mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, heaps: { value: heaps || heapMap() }, tone: { value: new THREE.Color(m.night ? 0x5a6f98 : 0xfaf5ee) }, dark: { value: new THREE.Color(m.night ? 0x1d2a46 : 0x8f9cb8) }, fogC: { value: new THREE.Color(m.fog) }, night: { value: m.night ? 1 : 0 } },
    vertexShader: "varying vec3 wp; void main() { vec4 q = modelMatrix * vec4(position, 1.); wp = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; gl_Position.z = gl_Position.w * .9999915; }",
    // Drawn at one depth beyond everything else, so the air in front is worked out here to match the sky
    fragmentShader: `varying vec3 wp; uniform sampler2D heaps; uniform float wind, night; uniform vec3 sunDir, sunC, low, high, tone, dark, fogC;${LAND}
      float heap(vec2 p, float l) { float a = textureLod(heaps, p / 760. + wind * vec2(.00022, .00012), l).r, b = textureLod(heaps, mat2(.8, .6, -.6, .8) * p / 310. - wind * vec2(.0002, .0004), l + 1.).r; return a * .74 + b * (.12 + .32 * a); }
      void main() {
        vec3 ray = wp - cameraPosition; float t0 = length(ray); ray /= t0; vec3 warm = sunC / max(sunC.r, .01); float s = max(dot(ray, sunDir), 0.);
        #ifdef LITE
        const int N = 7;
        #else
        const int N = 15;
        #endif
        float len = min(${DEEP}. / max(-ray.y, .02), 90. + t0 * 1.6), was = 0., spin = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))), l = clamp(log2(t0 / 200.), 0., 5.), left = 1., d0 = -.5; vec3 sum = vec3(0.), sky = mix(low, high, .5), lo = dark * mix(sky, vec3(1.), .35) * 1.15, hi = tone * mix(vec3(1.), warm, .6) * mix(1.55, .8, night), to = vec3(normalize(sunDir.xz + 1e-4), sunDir.y / max(length(sunDir.xz), .2)).xzy; vec3 p;
        for (int i = 0; i < N; i++) {
          float u = (float(i) + mix(.3 + spin * .6, .6, smoothstep(50., 260., t0))) / float(N), t = len * u * mix(1., u, clamp(1.4 - len / 60., 0., .8) < .3 ? .75 : .2), st = t - was; was = t; p = wp + ray * t; float y = (p.y - ${TOP - DEEP}.) / ${DEEP}., h = heap(p.xz, l), d = h - y;
          // Between a step in clear air and one in cloud, find where the cloud begins: no terraces
          if (d > 0. && d0 < 0.) { float f = d0 / (d0 - d); t -= st * (1. - f) * .85; p = wp + ray * t; y = (p.y - ${TOP - DEEP}.) / ${DEEP}.; h = heap(p.xz, l); d = max(h - y, d * .35); } d0 = d;
          if (d > 0.) { float a = 1. - exp(-(d * 9. + .12) * st * .16), over = max(0., heap(p.xz + to.xz * 13., l + 1.) - y - to.y * 13. / ${DEEP}.) + d * .7;
            #ifndef LITE
            over += max(0., heap(p.xz + to.xz * 34., l + 2.) - y - to.y * 34. / ${DEEP}.) * .8;
            #endif
            float crease = h - heap(p.xz, l + 3.2); vec3 c = mix(lo, hi, exp(-over * 7.)) * (.58 + .5 * smoothstep(.05, .7, y)) * clamp(1. + 1.5 * crease, .7, 1.25); sum += c * a * left; left *= 1. - a; if (left < .03) break; }
        }
        vec3 c = sum + mix(lo * .72, mix(lo, hi, .62), smoothstep(80., 420., t0)) * left; vec2 under = wp.xz + ray.xz * 14. + sunDir.xz / max(sunDir.y, .2) * 60.; c *= mix(vec3(1.), vec3(.6, .66, .8), smoothstep(-4., 9., texture2D(cover, (under + 512.) / 1024.).b * 12. - 4.) * step(abs(under.x), 480.) * step(abs(under.y), 480.));
        c += warm * pow(s, 6.) * .3 * (1. - night * .6); float k = 1. - exp(-pow(t0 * .00105, 1.6)); c = mix(c, fogC * mix(1.5, 1.15, night), k); gl_FragColor = vec4(c, 1.);
      }` });
  const sea = new THREE.Mesh(new THREE.CircleGeometry(2450, 48).rotateX(-Math.PI / 2), mat); sea.frustumCulled = false; sea.renderOrder = 9; sea.onBeforeRender = (_, __, cam) => { sea.position.set(cam.position.x, min(TOP, cam.position.y - 1.5), cam.position.z); sea.updateMatrixWorld(); }; return sea;
}

// ---- Water over the edge ---------------------------------------------------------------------
function streams(w, { shared, NOISE }) {
  const g = new THREE.BufferGeometry(), pos = [], k = [], idx = [], rows = 44, wide = 8; for (const f of w.sky.falls) for (const layer of [0, 1]) {
    const tall = min(78, f.y - 2), b0 = pos.length / 3, tx = -f.nz, tz = f.nx; for (let j = 0; j <= rows; j++) for (let i = 0; i <= wide; i++) { const u = i / wide - 0.5, t = j / rows, d = max(0, t - 0.07) ** 1.6 * 1.125 * tall, out = -2.4 + min(t, 0.14) * 21 + sqrt(d) * 0.4 + layer * 0.35, W = f.w * (0.8 + t * 1.5) * (layer ? 0.7 : 1), bow = (1 - 4 * u * u) * 0.5; pos.push(f.x + f.nx * (out + bow) + tx * u * W, f.y - 0.05 - d - (layer ? 0.12 : 0), f.z + f.nz * (out + bow) + tz * u * W); k.push(u + layer * 3.7, d, t, f.up ? -1 : 1); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < wide; i++) { const a = b0 + j * (wide + 1) + i; idx.push(a, a + wide + 1, a + 1, a + 1, a + wide + 1, a + wide + 2); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("k", new THREE.Float32BufferAttribute(k, 4)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, night: { value: w.mood.night ? 1 : 0 } },
    vertexShader: "attribute vec4 k; varying vec4 v; varying vec3 wp; void main() { v = k; wp = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec4 v; varying vec3 wp; uniform float wind, night; uniform vec3 low, sunC;${NOISE} void main() { float u = fract(v.x + .5) - .5, run = v.y * .16 - wind * 2.1 * v.w, a = n2(vec2(v.x * 9., run)) * .6 + n2(vec2(v.x * 26., run * 2.6)) * .4, fray = .16 * n2(vec2(v.y * .35 - wind * .7 * v.w, v.x * 3. + step(0., u) * 7.)), thin = smoothstep(.5 - fray, .5 - fray - .2 - .2 * v.z, abs(u)); float head = smoothstep(0., .05, v.z), al = head * (thin * smoothstep(.2 + .5 * v.z, .66 + .25 * v.z, a + .26) * smoothstep(1., .3, v.z) * .85 + thin * .34 * smoothstep(.6, 0., v.z)); vec3 c = mix(vec3(.3, .44, .48), vec3(.95), smoothstep(.34, .8, a + v.z * .45)) * (.25 + .6 * low) * mix(1.1, .6, night); gl_FragColor = vec4(c, clamp(al, 0., .95)); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; return m;
}

// Everything only a world in the air has. "tools" are the shader pieces view.js shares.
export function skyline(w, tools) {
  const g = new THREE.Group(), rock = crag(tools), light = sunlit(w); rock.defines.SKY = 1;
  for (const q of w.sky.isles) {
    const m = q.mesh, n = m.pos.length / 3, k = new Float32Array(n * 2); for (let i = 0; i < n; i++) (k[i * 2] = m.mat[i] > 0 ? 1 : 0), (k[i * 2 + 1] = q.size === "stone" ? 1 : clamp(light(m.pos[i * 3] + q.x + m.nor[i * 3] * 1.5, m.pos[i * 3 + 1] + q.y + m.nor[i * 3 + 1] * 1.5, m.pos[i * 3 + 2] + q.z + m.nor[i * 3 + 2] * 1.5, 5), 0, 1));
    const b = new THREE.BufferGeometry(); for (const [t, a, c] of [["position", m.pos, 3], ["normal", m.nor, 3], ["color", m.col, 3], ["kind", k, 2]]) b.setAttribute(t, new THREE.BufferAttribute(a, c)); b.setIndex(new THREE.BufferAttribute(m.idx, 1)); tools.light(b);
    const o = new THREE.Mesh(b, rock); o.position.set(q.x, q.y, q.z); o.updateMatrixWorld(); o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = true; g.add(o); q.mesh = { pos: m.pos, idx: m.idx };
  }
  const sea = clouds(w, tools); g.add(sea, streams(w, tools)); g.rock = rock; g.sea = sea.material; g.fog = (t) => sea.material.uniforms.fogC.value.set(t.fog); return g;
}
