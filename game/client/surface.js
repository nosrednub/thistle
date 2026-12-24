// Surfaces. Sixteen tiling materials painted by the graphics card when the page opens. Each
// has colour and height (one texture), and bumps, shine and hollows (another). Colours are
// multipliers around one, so the same straw can be gold or grey.
import * as THREE from "three";

export const SKIN = { turf: 0, soil: 1, litter: 2, rock: 3, moss: 4, bark: 5, planks: 6, thatch: 7, plaster: 8, stones: 9, cloth: 10, shingle: 11, sand: 12, fur: 13, birch: 14, grain: 15 };
const PAINT = `
  precision highp float; varying vec2 v; uniform int layer, half2; uniform float dip;
  float h1(vec2 p) { p = fract(p * vec2(.1031, .1030) + .137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  vec2 h2(vec2 p) { return vec2(h1(p + 3.7), h1(p.yx + 71.3)); }
  float pn(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, n), b = mod(i + 1., n); return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
  float fb(vec2 u, vec2 n, int k) { float s = 0., a = .5, t = 0.; for (int i = 0; i < k; i++) { s += a * pn(u * n + float(i) * 0., n); t += a; a *= .52; n *= 2.; } return s / t; }
  // Nearest and second nearest scattered points, and which one is nearest
  vec4 cell(vec2 u, vec2 n) { vec2 p = u * n, i = floor(p), f = fract(p), id; float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), c = mod(i + o, n), q = o + .1 + .8 * h2(c) - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = c; } else b = min(b, d); } return vec4(sqrt(a), sqrt(b), id); }
  // Straws, blades and hairs: height, which one, and how far along it
  vec3 straws(vec2 u, vec2 n, int deep, float len, float wide, float lean, float turn) {
    vec3 top = vec3(0.); vec2 p = u * n;
    for (int k = 0; k < deep; k++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
      vec2 g = floor(p + float(k) * .37), c = g + vec2(x, y), m = mod(c, n) + float(k) * 41.; vec2 r = h2(m); float a = turn + (h1(m + 9.) - .5) * lean; vec2 d = p + float(k) * .37 - c - r, w = vec2(sin(a), cos(a));
      float t = dot(d, w), s = dot(d, vec2(w.y, -w.x)) + t * t * (r.x - .5) * .25, W = wide * (1.2 - .9 * abs(t / len)); if (abs(t) > len || abs(s) > W) continue;
      float h = (.35 + .65 * (float(k) + r.y) / float(deep)) * (1. - .55 * (s / W) * (s / W)) * (1. - .3 * abs(t / len)); if (h > top.x) top = vec3(h, h1(m + 5.), t / len * .5 + .5);
    } return top;
  }
  void surf(vec2 u, out vec3 c, out float h, out float r) {
    c = vec3(1.); h = .5; r = .9; float lo = fb(u, vec2(3.), 4), mid = fb(u + .31, vec2(11.), 4), hi = fb(u + .77, vec2(47.), 3);
    if (layer == 0) { vec4 tf = cell(u + .02 * mid, vec2(15.)); float puff = smoothstep(.75, .1, tf.x); vec3 s = straws(u, vec2(52.), 5, .98, .1, 6.28, 0.); h = clamp(s.x * (.45 + .55 * puff) * .85 + .2 * puff, 0., 1.); c = vec3(.2 + 1.35 * s.x * (.5 + .5 * puff)) * mix(vec3(.86, 1., .8), vec3(1.16, 1.05, .8), s.y); if (s.y > .93) c *= vec3(1.5, 1.2, .95); c = mix(vec3(.36, .27, .19) * (.6 + .6 * hi), c, smoothstep(.02, .2, h)); c *= .7 + .6 * lo; r = .85; }
    else if (layer == 1) { vec4 a = cell(u + .02 * mid, vec2(13.)), b = cell(u, vec2(37.)), k = cell(u + .02 * hi, vec2(6.)); float A = step(.8, h1(a.zw + 3.)) * smoothstep(.27, .16, a.x + (hi - .5) * .2), B = step(.55, h1(b.zw + 8.)) * smoothstep(.36, .2, b.x); h = .3 * lo + .34 * mid + .22 * hi; float crack = smoothstep(.05, .0, k.y - k.x) * smoothstep(.5, .7, lo); h -= crack * .12; c = vec3(.5 + 1.05 * (h - .02)) * mix(vec3(1.06, 1., .94), vec3(.92, .98, 1.02), mid); c = mix(c, vec3(1.12, 1.12, 1.1) * (.55 + .5 * h1(a.zw)), A * .65); c = mix(c, vec3(1.25, 1.24, 1.2) * (.6 + .7 * h1(b.zw)), B * .7); h += A * .34 * (1. - a.x * 1.6) + B * .14; c *= 1. - .5 * crack; r = .92 - .2 * A; }
    else if (layer == 2) { h = .22 * mid + .1 * hi; c = vec3(.45 + .4 * mid) * vec3(1., .93, .82); vec2 n = vec2(15.); for (int k = 0; k < 5; k++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 p = u * n + float(k) * .41, q = floor(p) + vec2(x, y), m = mod(q, n) + float(k) * 31.; if (h1(m + 2.) < .22) continue; vec2 d = p - q - h2(m); float a = h1(m + 4.) * 6.28; d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; float t = d.y / .72, w = .27 * (1. - t * t) * (1. + .16 * sin(t * 19.)); if (abs(t) > 1. || abs(d.x) > w) continue; float g = .3 + .1 * float(k) + .1 * h1(m) + d.x * (h1(m + 6.) - .5) * .9; if (g < h) continue; h = g; float e = h1(m + 7.); c = (e < .4 ? vec3(1.05, .72, .42) : e < .7 ? vec3(1.35, 1., .56) : e < .9 ? vec3(.7, .52, .38) : vec3(1.0, 1.1, .5)) * (.75 + .5 * h1(m + 8.)) * (1. - .35 * smoothstep(.03, .0, abs(d.x))); } r = .8; }
    else if (layer == 3) { vec2 w = u + .035 * vec2(mid, fb(u + .5, vec2(9.), 3)); vec4 k = cell(w, vec2(4., 5.)), k2 = cell(w + .3, vec2(11., 13.)); float big = fb(w, vec2(4.), 6), rid = 1. - abs(2. * fb(w + .2, vec2(6., 8.), 5) - 1.), cr = smoothstep(.07, .0, k.y - k.x) * smoothstep(.35, .6, lo), c2 = smoothstep(.06, .0, k2.y - k2.x) * smoothstep(.45, .65, mid); h = .42 * big + .3 * rid + .12 * hi + .16 * h1(k.zw) - .13 * cr * mid - .05 * c2; c = vec3(.25 + 1.3 * h) * mix(vec3(1.05, 1., .92), vec3(.94, .99, 1.05), lo); float li = smoothstep(.6, .68, fb(u + .13, vec2(7.), 5)); c = mix(c, vec3(1.32, 1.3, 1.12) * (.7 + .5 * hi), li * .5); float o = smoothstep(.64, .72, fb(u + .61, vec2(9.), 5)); c = mix(c, vec3(1.25, .95, .5) * (.7 + .5 * hi), o * .35); c *= 1. - .3 * cr * mid - .12 * c2; r = .86 - .1 * hi; }
    else if (layer == 4) { vec4 a = cell(u + .015 * mid, vec2(34.)), b = cell(u, vec2(90.)); h = .35 * lo + .3 * (1. - a.x) + .2 * (1. - b.x) + .15 * hi; c = vec3(.3 + 1.2 * h) * mix(vec3(.85, 1., .75), vec3(1.25, 1.12, .75), mid); r = .98; }
    else if (layer == 5) {
      // Long plates between wandering furrows, split crosswise here and there
      vec2 w = u + vec2(.05 * (fb(u, vec2(3., 4.), 3) - .5) + .02 * (mid - .5), 0.); float a = fb(w, vec2(11., 2.), 3), b = fb(w + .37, vec2(23., 5.), 3), fur = 1. - smoothstep(.0, .17, abs(a - .5)), f2 = 1. - smoothstep(.0, .11, abs(b - .5)), fib = fb(w, vec2(70., 8.), 3), nick = smoothstep(.62, .75, fb(w + .7, vec2(7., 26.), 3));
      h = .72 - .5 * fur - .2 * f2 * (1. - fur) - .14 * nick + .2 * (fib - .5) + .1 * (hi - .5); c = vec3(.22 + 1.12 * h) * mix(vec3(1.04, .99, .93), vec3(.94, 1., 1.03), mid); c *= .8 + .4 * lo; c = mix(c, vec3(1.0, 1.1, .95), smoothstep(.6, .78, fb(u + .2, vec2(6., 5.), 4)) * .45 * (1. - fur)); r = .93;
    }
    else if (layer == 6 || layer == 15) {
      float lanes = layer == 6 ? 4. : 1., lane = floor(u.x * lanes), f = fract(u.x * lanes); vec2 w = vec2(u.x, fract(u.y + h1(vec2(lane, 4.)) * float(layer == 6))); w.x += .006 * sin(w.y * 6.283 * 2.) * fb(w, vec2(5., 3.), 2); vec4 kn = cell(w, vec2(5., 3.)); float knot = step(.72, h1(kn.zw + 5.)) * smoothstep(.3, .05, kn.x); w.x += knot * .012 * sin(kn.x * 60.);
      float g = fb(w, vec2(72., 3.), 3), g2 = fb(w + .4, vec2(24., 2.), 3), split = smoothstep(.71, .76, fb(w + .7, vec2(40., 2.), 2)); h = .55 + .22 * g + .16 * g2 - .3 * split - .12 * knot; c = vec3(.45 + .55 * g + .5 * g2) * mix(vec3(1.05, 1., .93), vec3(.93, 1., 1.06), lo); c *= 1. - .5 * split - .45 * knot;
      if (layer == 6) { float e = min(f, 1. - f), gap = smoothstep(.045, .01, e); h -= gap * .5; h += .1 * h1(vec2(lane, 1.)); c *= (.72 + .56 * h1(vec2(lane, 2.))) * (1. - .8 * gap); vec2 na = vec2(abs(f - .5) - .26, abs(fract(u.y + h1(vec2(lane, 4.))) - .5) - .47); float nail = smoothstep(.012, .006, length(na * vec2(.25, 1.))); c *= 1. - .6 * nail; } r = .8 + .1 * g; }
    else if (layer == 7) { float rag = .11 * pn(u * vec2(34., 3.), vec2(34., 3.)) + .07 * mid, row = fract(u.y * 3. + rag * 1.2), over = smoothstep(0., .9, 1. - row); vec3 s = straws(u, vec2(44., 9.), 6, .98, .11, .5, 0.); h = .42 * over + .55 * s.x; c = vec3(.3 + .95 * s.x) * mix(vec3(.82, .86, .92), vec3(1.25, 1.08, .8), s.y) * mix(.62, 1.15, smoothstep(.0, .35, row)); if (s.y > .93) c *= .5; c *= .78 + .45 * lo; r = .88; }
    else if (layer == 8) { float tr = fb(u + .02 * mid, vec2(7., 19.), 4); vec4 k = cell(u + .03 * mid, vec2(3.)); float cr = smoothstep(.018, .0, k.y - k.x) * smoothstep(.5, .62, lo), chip = smoothstep(.68, .71, fb(u + .43, vec2(6.), 5)); h = .5 + .28 * lo + .22 * tr + .1 * hi - .3 * cr - .22 * chip; c = vec3(.72 + .3 * tr + .26 * lo) * mix(vec3(1.04, 1., .93), vec3(1.), mid); c = mix(c, vec3(.78, .66, .5) * (.7 + .5 * hi), chip * .85); c *= 1. - .5 * cr; r = .93; }
    else if (layer == 9) { vec2 w = u + .012 * vec2(mid - .5, fb(u + .5, vec2(11.), 3) - .5); vec4 k = cell(w, vec2(5., 8.)); float e = k.y - k.x, up = smoothstep(.03, .2, e + (hi - .5) * .06), id = h1(k.zw + 2.); h = up * (.46 + .2 * id) + .2 * fb(u + id, vec2(9.), 5) * up + .1 * hi; vec3 s = mix(vec3(1.1, 1.03, .92), vec3(.94, .98, 1.02), h1(k.zw + 6.)) * (.7 + .5 * h1(k.zw)) * (.55 + .7 * mid + .3 * hi); s = mix(s, vec3(1.3, 1.28, 1.12), smoothstep(.62, .7, fb(u + .13, vec2(8.), 5)) * .4); c = mix(vec3(.5, .45, .38) * (.5 + .7 * hi), s, up); r = .9; }
    else if (layer == 10) { vec2 q = u * 110.; float a = sin(q.x * 6.283) * .5 + .5, b = sin(q.y * 6.283) * .5 + .5, k = step(.5, fract((floor(q.x) + floor(q.y)) * .5)); h = .35 * mix(a, b, k) + .55 * fb(u, vec2(5.), 4) + .1 * hi; c = vec3(.72 + .24 * mix(a, b, k) + .3 * (lo - .5) + .3 * mid); r = .96; }
    else if (layer == 11) { float n = 8., row = floor(u.y * n), y = fract(u.y * n), x = u.x * 7. + .5 * mod(row, 2.) + .3 * h1(vec2(row, 5.)), col = mod(floor(x), 7.), f = fract(x); vec2 id = vec2(col, row); float rag = .16 * h1(id + 3.) + .05 * mid, e = min(f, 1. - f), g = fb(u, vec2(84., 5.), 3), lip = smoothstep(rag, rag + .06, y); h = (.75 - .5 * y) * lip + .18 * g + .12 * h1(id + 1.) - .4 * smoothstep(.05, .015, e); c = vec3(.45 + .8 * g) * (.6 + .7 * h1(id)) * mix(vec3(1.05, 1., .94), vec3(.92, 1., 1.05), h1(id + 9.)) * mix(.35, 1., lip) * (1. - .6 * smoothstep(.05, .015, e)); r = .86; }
    else if (layer == 12) { float rp = sin((u.y * 9. + .8 * lo + .25 * mid) * 6.283) * .5 + .5; h = .4 * rp + .3 * lo + .3 * hi; c = vec3(.78 + .16 * rp + .3 * hi) * vec3(1.02, 1., .96); r = .95; }
    else if (layer == 13) { vec3 s = straws(u, vec2(38., 16.), 6, .98, .1, .75, 0.); h = .25 * lo + .75 * s.x; c = vec3(.42 + .85 * s.x) * mix(.86, 1.16, s.y); r = .9; }
    else if (layer == 14) { float b = fb(u, vec2(3., 34.), 3), dash = smoothstep(.62, .7, fb(u + .3, vec2(9., 46.), 2)), scar = smoothstep(.66, .72, fb(u + .6, vec2(3., 5.), 5)); h = .6 + .2 * b - .2 * dash - .15 * scar + .12 * hi; c = vec3(.86 + .22 * b + .1 * mid) * mix(vec3(1.), vec3(1.05, .97, .88), lo); c = mix(c, vec3(.2, .17, .15), max(dash * .75, scar * .92)); r = .78; }
  }
  void main() {
    vec3 c; float h, r; surf(v, c, h, r);
    if (half2 == 0) { gl_FragColor = vec4(sqrt(clamp(c * .5, 0., 1.)), clamp(h, 0., 1.)); return; }
    float e = 1.1 / float(textureN), hx, hy, a, q; vec3 z; surf(v + vec2(e, 0.), z, hx, q); surf(v + vec2(0., e), z, hy, q);
    vec3 n = normalize(vec3((h - hx) / e * dip, (h - hy) / e * dip, 1.)); gl_FragColor = vec4(n.xy * .5 + .5, r, clamp(.42 + h * .95, 0., 1.));
  }`;
// How deep each is, against the width of one tile
const DIP = [0.03, 0.03, 0.03, 0.09, 0.03, 0.07, 0.022, 0.05, 0.03, 0.055, 0.006, 0.04, 0.02, 0.02, 0.018, 0.02];
// Broken stone as a solid block that repeats in every direction: which way the surface turns
// (three channels) and how high it stands (one). Being solid, it never stretches or seams.
const STONE = 128, SOLID = `
  precision highp float; varying vec2 v; uniform float slice;
  float h1(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973) + .137); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  vec3 h3(vec3 p) { return vec3(h1(p + 3.7), h1(p.yzx + 71.3), h1(p.zxy + 19.1)); }
  float pn(vec3 p, float n) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.); 
    #define C(a) h1(mod(i + a, n) + n)
    return mix(mix(mix(C(o.xxx), C(o.yxx), f.x), mix(C(o.xyx), C(o.yyx), f.x), f.y), mix(mix(C(o.xxy), C(o.yxy), f.x), mix(C(o.xyy), C(o.yyy), f.x), f.y), f.z); }
  float fb(vec3 p, float n, int k) { float s = 0., a = .5, t = 0.; for (int i = 0; i < k; i++) { s += a * pn(p * n, n); t += a; a *= .55; n *= 2.; } return s / t; }
  // Chips: flat faces at their own angles, with a crack where two blocks part
  vec2 chips(vec3 u, vec3 n, float lip) { vec3 p = u * n, i = floor(p), f = p - i, D, id; float a = 9., b = 9.; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 o = vec3(x, y, z), c = mod(i + o, n), q = f - o - .15 - .7 * h3(c), m = abs(q); float d = mix(length(q), max(m.x, max(m.y, m.z)), .6); if (d < a) { b = a; a = d; id = c; D = q; } else b = min(b, d); } vec3 t = h3(id + 5.) - .5; return vec2(h1(id + 9.) * .55 + dot(D, t) * 1.5, smoothstep(lip, 0., b - a) * step(.45, h1(id + 13.))); }
  float stone(vec3 u) {
    vec3 w = u + .05 * (vec3(fb(u, 4., 3), fb(u + .37, 4., 3), fb(u + .71, 4., 3)) - .5); vec2 a = chips(w, vec3(3., 5., 3.), .07), b = chips(w + .31, vec3(8., 13., 8.), .09); float g = fb(u, 5., 5), r = 1. - abs(2. * fb(w + .2, 6., 4) - 1.), pit = smoothstep(.62, .78, fb(u + .5, 22., 2));
    return .17 + .42 * a.x + .2 * b.x + .24 * g + .08 * r - .2 * a.y * smoothstep(.42, .6, g) - .06 * b.y - .07 * pit + .05 * (fb(u, 40., 2) - .5);
  }
  void main() { vec3 u = vec3(v, slice); float e = .75 / ${STONE}., h = stone(u); vec3 g = vec3(stone(u + vec3(e, 0., 0.)) - stone(u - vec3(e, 0., 0.)), stone(u + vec3(0., e, 0.)) - stone(u - vec3(0., e, 0.)), stone(u + vec3(0., 0., e)) - stone(u - vec3(0., 0., e))) / (2. * e); gl_FragColor = vec4(clamp(g * .07 + .5, 0., 1.), clamp(h, 0., 1.)); }`;
let baked = null, painted = null;
// After the graphics card has forgotten everything, paint it all again
export const forget = () => (baked = painted = null);
export const skins = { A: { value: null }, B: { value: null }, S: { value: null } };
function bakeStone(gl) {
  const t = new THREE.WebGL3DRenderTarget(STONE, STONE, STONE, { depthBuffer: false }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), was = gl.getRenderTarget();
  Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { slice: { value: 0 } }, vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: SOLID }), m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; scene.add(m);
  for (let k = 0; k < STONE; k++) { mat.uniforms.slice.value = (k + 0.5) / STONE; t.texture.generateMipmaps = k === STONE - 1; gl.setRenderTarget(t, k); gl.render(scene, cam); }
  gl.setRenderTarget(was); m.geometry.dispose(); mat.dispose(); skins.S.value = t.texture;
}
export function bakeSkins(gl, size = 1024) {
  if (gl !== painted) (painted = gl), bakeStone(gl);
  if (baked?.size === size) return;
  baked?.targets.forEach((t) => t.dispose());
  const make = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, 16, { depthBuffer: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 8 }); return t; };
  const targets = [make(), make()], cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene(), was = gl.getRenderTarget();
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { layer: { value: 0 }, half2: { value: 0 }, dip: { value: 0 } }, vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: PAINT.replaceAll("textureN", String(size) + ".") });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; scene.add(m);
  for (const h of [0, 1]) for (let k = 0; k < 16; k++) { mat.uniforms.layer.value = k; mat.uniforms.half2.value = h; mat.uniforms.dip.value = DIP[k]; targets[h].texture.generateMipmaps = k === 15; gl.setRenderTarget(targets[h], k); gl.render(scene, cam); }
  gl.setRenderTarget(was); m.geometry.dispose(); mat.dispose();
  baked = { size, targets }; skins.A.value = targets[0].texture; skins.B.value = targets[1].texture;
}
// For a shader: lay(which, place, facing, metres across one tile, which way the grain runs).
export const LAY = `
  uniform highp sampler2DArray skinA, skinB; uniform highp sampler3D skinS;
  struct Skin { vec3 c; float h; vec3 n; float r; float ao; };
  void side(inout Skin s, int k, vec3 p, vec3 dx, vec3 dy, int i, int g, float w, float sgn) {
    int v = g != i ? g : (i == 1 ? 2 : 1), u = 3 - i - v; vec2 q = vec2(p[u], p[v]), a = vec2(dx[u], dx[v]), b = vec2(dy[u], dy[v]);
    vec4 A = textureGrad(skinA, vec3(q, float(k)), a, b), B = textureGrad(skinB, vec3(q, float(k)), a, b); s.c += A.rgb * A.rgb * 2. * w; s.h += A.a * w; s.r += B.b * w; s.ao += B.a * w; s.n[u] += (B.r * 2. - 1.) * w; s.n[v] += (B.g * 2. - 1.) * w;
  }
  Skin lay(int k, vec3 p, vec3 n, float size, int g) {
    vec3 a = abs(n), q = p / size, dx = dFdx(q), dy = dFdy(q); int i = a.x > a.y ? (a.x > a.z ? 0 : 2) : (a.y > a.z ? 1 : 2), m = a.x < a.y ? (a.x < a.z ? 0 : 2) : (a.y < a.z ? 1 : 2), j = 3 - i - m; if (j == i) j = (i + 1) % 3;
    float w1 = clamp((a[i] - .5) / .5, 0., 1.), w2 = clamp((a[j] - .5) / .5, 0., 1.); w1 = w1 * w1 + .02; w2 = w2 * w2; float t = w1 + w2; Skin s = Skin(vec3(0.), 0., vec3(0.), 0., 0.);
    side(s, k, q, dx, dy, i, g, w1 / t, 1.); if (w2 / t > .02) side(s, k, q, dx, dy, j, g, w2 / t, 1.); return s;
  }
  Skin flatly(int k, vec2 p, float size) { vec4 A = texture(skinA, vec3(p / size, float(k))), B = texture(skinB, vec3(p / size, float(k))); return Skin(A.rgb * A.rgb * 2., A.a, vec3(B.r * 2. - 1., 0., B.g * 2. - 1.), B.b, B.a); }
  Skin blend(Skin a, Skin b, float t) { return Skin(mix(a.c, b.c, t), mix(a.h, b.h, t), mix(a.n, b.n, t), mix(a.r, b.r, t), mix(a.ao, b.ao, t)); }
  // Stone: big breaks, small breaks and grit, all from the solid block. "near" fades the grit out.
  Skin stony(vec3 p, vec3 n, float size, float near) {
    vec4 a = texture(skinS, p / size), b = texture(skinS, p.zxy / (size * .23) + .37), c = texture(skinS, p.yzx / (size * .061) + .71); float gb = mix(.35, 1., near), gc = near * .8; vec3 g = (a.xyz - .5) + (b.zxy - .5).xyz * gb * .7;
    // Undo the shuffles, so each push points the way it was made
    g = (a.xyz - .5) + (b.yzx - .5) * gb * .75 + (c.zxy - .5) * gc * .5; g -= n * dot(g, n); float h = a.a * .56 + mix(.5, b.a, gb) * .28 + mix(.5, c.a, gc) * .16, k = smoothstep(.26, .6, h);
    Skin s; s.h = h; s.n = -g * 2.4; s.ao = mix(.22, 1., k); s.r = .8 + .16 * (1. - h); float tone = pow(clamp(h * 1.55, 0., 1.4), 1.7); s.c = vec3(.2 + 1.12 * tone) * mix(vec3(.93, .97, 1.03), vec3(1.07, 1., .9), smoothstep(.35, .65, a.a));
    // Lichen: pale crusts on the parts that stand out, and rust where water sits
    
    #ifndef LITE
    float li = smoothstep(.56, .64, texture(skinS, p / (size * 1.7) + .13).a + (b.a - .5) * .35) * smoothstep(.4, .6, h); s.c = mix(s.c, vec3(1.42, 1.4, 1.2) * (.55 + .7 * c.a), li * .6); float o = smoothstep(.6, .68, texture(skinS, p.yxz / (size * 1.2) + .61).a + (c.a - .5) * .3); s.c = mix(s.c, s.c * vec3(1.35, .98, .6), o * .5);
    #endif
    return s;
  }
  // Let the higher surface win where two meet, the way soil shows between grass
  float meet(float ha, float hb, float t) { return clamp((hb + t * 2. - 1. - ha) * 3.2 + t, 0., 1.) * smoothstep(0., .08, t); }`;
