// Small synthesized sounds. Anything another player does is placed in the world, so you
// can listen for a seeker on the stairs or a whistle behind a wall.
let ctx, out, noise;
export function wake() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = +(localStorage.volume ?? 0.7);
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export const volume = (v) => ((localStorage.volume = v), out && (out.gain.value = v));
export function ears(cam) {
  if (!ctx) return;
  const l = ctx.listener, e = cam.matrixWorld.elements, set = (k, v) => l[k] && (l[k].value = v);
  set("positionX", e[12]); set("positionY", e[13]); set("positionZ", e[14]);
  set("forwardX", -e[8]); set("forwardY", -e[9]); set("forwardZ", -e[10]);
  set("upX", e[4]); set("upY", e[5]); set("upZ", e[6]);
}
function to(at, far = 26) {
  if (!at) return out;
  const p = new PannerNode(ctx, { panningModel: "HRTF", distanceModel: "linear", refDistance: 2, maxDistance: far, positionX: at.x, positionY: at.y + 0.6, positionZ: at.z });
  p.connect(out);
  setTimeout(() => p.disconnect(), 2500);
  return p;
}
function env(v, a, d, dest, delay = 0) {
  const g = ctx.createGain(), t = ctx.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  g.connect(dest);
  return [g, t, t + a + d + 0.02];
}
function hush(dest, freq, v, d, q = 0.8, type = "bandpass", delay = 0) {
  const [g, t, end] = env(v, 0.004, d, dest, delay), s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise; s.loop = true;
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  s.connect(f).connect(g);
  s.start(t, Math.random() * 0.4); s.stop(end);
}
function tone(dest, f0, f1, v, d, type = "sine", delay = 0) {
  const [g, t, end] = env(v, 0.012, d, dest, delay), o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + d);
  o.connect(g); o.start(t); o.stop(end);
}
const kit = {
  step: (d, k) => hush(d, 260 + Math.random() * 160, 0.12 + 0.2 * k, 0.07),
  jump: (d) => (hush(d, 700, 0.1, 0.12), tone(d, 210, 330, 0.05, 0.12, "triangle")),
  land: (d, k) => (hush(d, 170, 0.25 + 0.35 * k, 0.16), tone(d, 95, 50, 0.25 * k, 0.16)),
  grab: (d) => hush(d, 1300, 0.12, 0.06), vault: (d) => hush(d, 900, 0.14, 0.16), mantle: (d) => hush(d, 650, 0.12, 0.22),
  leap: (d) => hush(d, 1000, 0.14, 0.18), walljump: (d) => (hush(d, 500, 0.2, 0.12), tone(d, 240, 390, 0.05, 0.12, "triangle")),
  slick: (d) => tone(d, 1900, 1100, 0.035, 0.09), slide: (d) => hush(d, 1500, 0.16, 0.5, 0.5),
  glide: (d) => hush(d, 480, 0.2, 0.4, 0.6), leaf: (d) => [523, 659, 880].forEach((f, i) => tone(d, f, f, 0.08, 0.22, "sine", i * 0.07)),
  zip: (d) => tone(d, 340, 940, 0.05, 0.7, "sawtooth"), bounce: (d) => tone(d, 130, 430, 0.24, 0.26), splash: (d) => hush(d, 900, 0.36, 0.4, 0.4),
  acorn: (d) => [0, 0.09, 0.15].forEach((t, i) => (tone(d, 1500 - i * 200, 900, 0.3 - i * 0.09, 0.05, "triangle", t), hush(d, 2400, 0.3 - i * 0.09, 0.04, 1, "bandpass", t))),
  lit: (d) => [523, 784, 1047, 1568].forEach((f, i) => tone(d, f, f, 0.2, 0.9, "sine", i * 0.11)),
  kindle: (d) => hush(d, 2600 + Math.random() * 900, 0.05, 0.09, 2), throw: (d) => hush(d, 900, 0.12, 0.14),
  lift: (d) => (hush(d, 420, 0.22, 0.12), tone(d, 150, 220, 0.12, 0.12, "triangle")), set: (d) => (hush(d, 240, 0.4, 0.14), tone(d, 120, 70, 0.24, 0.12)),
  smoke: (d) => hush(d, 500, 0.5, 0.9, 0.4), no: (d) => tone(d, 220, 170, 0.1, 0.14, "triangle"),
  miss: (d) => hush(d, 1100, 0.1, 0.12), found: (d) => [440, 554, 659, 880].forEach((f, i) => tone(d, f, f, 0.16, 0.3, "triangle", i * 0.09)),
  release: (d) => [392, 392, 587].forEach((f, i) => tone(d, f, f, 0.16, i === 2 ? 0.6 : 0.14, "triangle", i * 0.18)),
  rustle: (d) => hush(d, 3200 + Math.random() * 1400, 0.09, 0.16, 0.5),
  tick: (d) => tone(d, 880, 880, 0.07, 0.06), sense: (d) => tone(d, 220, 440, 0.14, 0.5),
};
export function play(name, at = null, k = 0.5, far) {
  if (ctx?.state === "running" && kit[name]) kit[name](to(at, far), k);
}
