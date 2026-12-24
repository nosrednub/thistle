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
// A phone call or a locked screen stops the sound, and only a touch or a key may start it again
for (const e of ["pointerup", "keydown", "visibilitychange"]) globalThis.document?.addEventListener(e, () => ctx && ctx.state !== "running" && !document.hidden && ctx.resume().catch(() => {}));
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
  acorn: (d) => [0, 0.09, 0.15].forEach((t, i) => (tone(d, 1500 - i * 200, 900, 0.2 - i * 0.06, 0.05, "triangle", t), hush(d, 2400, 0.18 - i * 0.055, 0.04, 1, "bandpass", t))),
  lit: (d) => [523, 784, 1047, 1568].forEach((f, i) => tone(d, f, f, 0.2, 0.9, "sine", i * 0.11)),
  kindle: (d) => hush(d, 2600 + Math.random() * 900, 0.022, 0.09, 2), throw: (d) => hush(d, 900, 0.12, 0.14),
  lift: (d) => (hush(d, 420, 0.22, 0.12), tone(d, 150, 220, 0.12, 0.12, "triangle")), set: (d) => (hush(d, 240, 0.4, 0.14), tone(d, 120, 70, 0.24, 0.12)),
  smoke: (d) => hush(d, 500, 0.5, 0.9, 0.4), no: (d) => tone(d, 220, 170, 0.1, 0.14, "triangle"),
  miss: (d) => hush(d, 1100, 0.1, 0.12), found: (d) => [440, 554, 659, 880].forEach((f, i) => tone(d, f, f, 0.16, 0.3, "triangle", i * 0.09)),
  release: (d) => [392, 392, 587].forEach((f, i) => tone(d, f, f, 0.16, i === 2 ? 0.6 : 0.14, "triangle", i * 0.18)),
  birds: (d) => { for (let i = 0; i < 26; i++) { const t = i * 0.05 + Math.random() * 0.1; hush(d, 900 + Math.random() * 900, 0.15 * (1 - i / 34), 0.05, 0.7, "bandpass", t); if (i % 3 === 0) tone(d, 2300 + Math.random() * 900, 1500, 0.04, 0.09, "triangle", t); } },
  charm: (d) => [659, 988, 1319].forEach((f, i) => tone(d, f, f * 1.01, 0.12, 0.5, "sine", i * 0.08)), slip: (d) => (hush(d, 700, 0.3, 1.1, 0.4), tone(d, 880, 330, 0.08, 0.9)),
  updraft: (d) => hush(d, 420, 0.3, 0.9, 0.5), rope: (d) => hush(d, 1500 + Math.random() * 500, 0.08, 0.06, 1.2), tagged: (d) => [523, 392].forEach((f, i) => tone(d, f, f, 0.2, 0.22, "square", i * 0.1)), page: (d) => hush(d, 2600, 0.12, 0.14, 0.5),
  warmer: (d, k) => tone(d, 260 + 90 * k, 340 + 130 * k, 0.12, 0.35), colder: (d, k) => tone(d, 300 + 60 * k, 200 + 40 * k, 0.07, 0.35),
  chirp: (d) => { const f = 2200 + Math.random() * 1600; for (let i = 0; i < 2 + Math.random() * 4; i++) tone(d, f * (0.9 + Math.random() * 0.3), f, 0.035, 0.07, "sine", i * 0.11); }, cricket: (d) => { for (let i = 0; i < 7; i++) tone(d, 4300, 4200, 0.014, 0.03, "sine", i * 0.055); },
  song: (d) => { let t = 0; for (let i = 0; i < 7; i++) { const f = 2300 + Math.random() * 1900; tone(d, f, f * (0.75 + Math.random() * 0.5), 0.05, 0.08 + Math.random() * 0.09, "sine", t); t += 0.1 + Math.random() * 0.12; } },
  chatter: (d) => { for (let i = 0; i < 6; i++) (tone(d, 1500 - i * 40, 900, 0.045, 0.045, "triangle", i * 0.1), hush(d, 2500, 0.04, 0.03, 1.5, "bandpass", i * 0.1)); }, scrabble: (d) => { for (let i = 0; i < 5; i++) hush(d, 1500 + Math.random() * 900, 0.06, 0.05, 0.7, "bandpass", i * 0.09); }, chime: (d) => [2100, 2800].forEach((f, i) => tone(d, f, f, 0.022, 0.5, "sine", i * 0.16)),
  creak: (d) => { for (let i = 0; i < 9; i++) tone(d, 190 + i * 16 + Math.random() * 40, 160 + i * 14, 0.05 + 0.02 * Math.random(), 0.05, "sawtooth", i * 0.045 + Math.random() * 0.012); hush(d, 700, 0.08, 0.4, 0.6); },
  shut: (d) => (hush(d, 210, 0.5, 0.14), tone(d, 105, 60, 0.3, 0.13), hush(d, 2100, 0.1, 0.03, 2, "bandpass", 0.05)), unlatch: (d) => (hush(d, 1900, 0.06, 0.03, 2, "bandpass"), tone(d, 210, 170, 0.03, 0.16, "triangle", 0.05)), latch: (d) => (hush(d, 260, 0.16, 0.08), hush(d, 1900, 0.05, 0.02, 2, "bandpass", 0.06)),
  cloth: (d) => (hush(d, 1500, 0.045, 0.22, 0.5), hush(d, 700, 0.03, 0.16, 0.6, "lowpass", 0.1)),
  grind: (d) => (hush(d, 260 + Math.random() * 60, 0.05, 0.4, 0.8, "lowpass"), hush(d, 780, 0.012, 0.3, 1.2, "bandpass", 0.05)),
  rattle: (d) => [0, 0.09, 0.17, 0.29].forEach((t) => (hush(d, 900 + Math.random() * 300, 0.09, 0.035, 1.4, "bandpass", t), tone(d, 150, 110, 0.05, 0.04, "triangle", t))), oar: (d, k = 1) => (hush(d, 620, 0.1 + 0.1 * k, 0.34, 0.5), hush(d, 1500, 0.05, 0.2, 0.7, "bandpass", 0.12)),
  bubbles: (d) => [0, 0.13, 0.22, 0.4].forEach((t, i) => tone(d, 420 + i * 90, 900 + i * 120, 0.1, 0.07, "sine", t)), star: (d) => [784, 1175, 1568].forEach((f, i) => tone(d, f, f, 0.13, 0.4, "sine", i * 0.06)),
  twinkle: (d, k) => [1319, 1760].forEach((f, i) => tone(d, f, f * 1.01, 0.06 * k, 0.45, "sine", i * 0.07)),
  rustle: (d) => hush(d, 3200 + Math.random() * 1400, 0.09, 0.16, 0.5),
  snore: (d) => { for (let i = 0; i < 9; i++) hush(d, 150 + i * 9, 0.05 + 0.012 * i, 0.09, 1.6, "bandpass", i * 0.085); hush(d, 420, 0.05, 1, 0.5, "bandpass", 1.35); }, grunt: (d) => (tone(d, 120, 74, 0.2, 0.3, "sawtooth"), hush(d, 260, 0.16, 0.3, 0.8, "bandpass", 0.05)), yawn: (d) => (tone(d, 120, 190, 0.09, 0.5, "triangle"), tone(d, 190, 95, 0.1, 0.8, "triangle", 0.45), hush(d, 500, 0.06, 1.1, 0.6)),
  tick: (d) => tone(d, 880, 880, 0.07, 0.06), sense: (d) => tone(d, 220, 440, 0.14, 0.5),
};
// The place itself is quiet. Air is heard only when you rush through it, and water only close by.
// Nothing sings or taps on a loop: any voice you hear belongs to something that is really there.
let air, sea;
export function ambience({ wet = 0, speed = 0 }) {
  if (ctx?.state !== "running") return;
  if (!air) {
    const loop = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(); return { b, g }; };
    air = loop("bandpass", 320, 0.6); sea = loop("lowpass", 520, 0.3);
  }
  const t = ctx.currentTime, rush = Math.min(1, Math.max(0, speed - 9) / 14);
  air.g.gain.setTargetAtTime(0.045 * rush, t, 0.4); air.b.frequency.setTargetAtTime(280 + rush * 260, t, 0.5);
  sea.g.gain.setTargetAtTime(Math.min(1, wet) * 0.016, t, 0.8);
}
export function play(name, at = null, k = 0.5, far) {
  if (ctx?.state === "running" && kit[name]) kit[name](to(at, far), k);
}
