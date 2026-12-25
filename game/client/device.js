// What a computer, tablet or phone can take. Three levels of picture, and a first guess.
//   scale   sharpness: least and most points per screen point. The game moves between them.
//   samples smooths edges.  shadow  size of the shadow map, redrawn every so many frames.
//   skins   size of the painted surfaces.  blades  per tuft, near and far.  bits  flowers and pebbles.
export const TIERS = [
  { name: "Fast", scale: [0.55, 0.9], samples: 2, shadow: 1024, every: 3, skins: 512, blades: [6, 0], bits: false, detail: 0.45, lens: false, rich: false },
  { name: "Balanced", scale: [0.7, 1.15], samples: 2, shadow: 2048, every: 2, skins: 512, blades: [9, 8], bits: true, detail: 0.85, lens: true, rich: false },
  { name: "Best", scale: [0.8, 1.5], samples: 4, shadow: 3072, every: 2, skins: 1024, blades: [11, 12], bits: true, detail: 1, lens: true, rich: true },
];
export const touch = () => matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 1;
export function rank({ name = "", memory = 8, cores = 8, touch = false, small = false, old = false }) {
  if (/swiftshader|llvmpipe|basic render|software|mali-(4|t|g[35])|adreno \(tm\) [345]|powervr/i.test(name)) return 0;
  if (touch) return small || old || memory < 4 ? 0 : 1;
  if (/apple m\d|rtx|gtx 1[06-9]|radeon (rx|pro)|arc\W? a/i.test(name)) return 2;
  if (/intel|uhd|iris|radeon\W*(tm)?\W*(vega|graphics)/i.test(name)) return cores >= 8 && memory >= 8 ? 1 : 0;
  return memory >= 8 && cores >= 8 ? 2 : 1;
}
// Tablets that stopped at iPadOS 17 are from about 2017. They can play, with a plainer picture.
export const aged = (ua) => /Version\/1[0-7]\./.test(ua) && /Safari/.test(ua);
export function guess(gl) {
  const e = gl.getExtension("WEBGL_debug_renderer_info");
  return rank({ name: String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), memory: navigator.deviceMemory ?? 8, cores: navigator.hardwareConcurrency ?? 8, touch: touch(), small: Math.min(screen.width, screen.height) < 600, old: aged(navigator.userAgent) });
}
// Keeps the picture smooth. Gives up a little sharpness when frames come too slowly, then a whole level
// of picture, and tries for more sharpness again later, waiting longer each time that does not work out.
// Slow frames need not mean a weak device: some screens show 50 a second, and a tablet saving its battery
// shows 30. So the first time it is slow the picture is held for a moment, which shows how often the
// screen itself comes round, and that is what to keep up with.
// An even beat matters more than a high one: one picture in eight shown late looks like shaking, though the
// average hardly moves. So late pictures are counted as well. A screen that comes round 120 times a second
// gets every second one if it cannot have them all, and a sharpness that was too much is not tried again soon.
const FAST = 1 / 60, HOLD = 6;
// Very large screens start with fewer points, instead of stuttering until the right number is found.
const POINTS = [2.4e6, 4e6, 6e6];
export const begin = (level, w, h) => Math.min(TIERS[level].scale[1], Math.sqrt(POINTS[level] / Math.max(1, w * h)));
export class Pace {
  constructor({ scale: [lo, hi], dpr = 1, at = hi, drop = false, want = FAST }) { Object.assign(this, { lo: Math.min(lo, dpr), top: Math.min(hi, dpr), drop, want, held: null, age: 0, asked: -1e9, again: 45, low: 0, wait: 12, tried: false, stalls: 0, half: false, odd: false, owed: 0, rough: 0, late: 0, roof: null }); this.scale = Math.max(this.lo, Math.min(this.top, at)); this.rest(); }
  fit([lo, hi], dpr) { const full = this.scale >= this.top - 0.01; this.lo = Math.min(lo, dpr); this.top = Math.min(hi, dpr); this.scale = full ? this.top : Math.max(this.lo, Math.min(this.top, this.scale)); this.rest(); }
  rest() { this.n = this.sum = this.took = this.missed = this.quick = this.slow = 0; this.good ??= 0; }
  // dt: seconds since the last frame. Says what to do: "hold" (draw nothing), "scale" (this.scale has changed), "drop" (a plainer level) or nothing.
  frame(dt, hidden = false) {
    if (hidden) return void ((this.held = null), this.rest());
    if (this.half && !this.held) { this.owed += dt; if ((this.odd = !this.odd)) return "skip"; dt = this.owed; this.owed = 0; }
    this.age += dt;
    if (this.held) {
      this.held.push(dt); if (this.held.length <= HOLD) return "hold";
      const m = this.held.slice(2).sort((a, b) => a - b)[2]; this.held = null; this.want = m < 0.055 ? Math.max(FAST, m) : FAST; this.rest(); return;
    }
    if (dt > 0.2 && ++this.stalls < 4) return void this.rest(); if (dt < 0.2) this.stalls = 0; // one hitch is not a slow device
    this.sum += Math.min(dt, this.want * 4); this.took += dt; if (dt > this.want * 1.5) this.missed++; if (dt < 0.0115) this.quick++; else if (dt > 0.0125) this.slow++; if (++this.n < 45 && this.took < 1) return;
    const mean = this.sum / this.n, took = this.took, late = this.missed > 2, uneven = this.quick > 8 && this.slow > 2; this.rest(); this.good += took;
    this.rough = uneven ? this.rough + 1 : 0; if (this.rough > 1) return void ((this.half = true), (this.odd = false), (this.owed = this.rough = 0));
    this.late = late ? this.late + 1 : 0; const shaky = this.late > 1 && this.scale > this.lo + 0.01;
    const look = () => { if (this.age - this.asked < this.again) return; this.again = this.asked < 0 ? 120 : this.again * 2; this.asked = this.age; this.held = []; return "hold"; };
    if (mean < this.want * 0.85) this.want = Math.max(FAST, mean); // the screen has become quicker again
    if (mean <= this.want * 1.17 && !shaky) { this.low = 0; if (late) return void (this.good = 0); if (this.good > 6) this.tried = false; const more = Math.min(this.top, this.scale * 1.1); if (more > this.scale + 0.01 && this.good > (this.roof && more > this.roof * 0.97 ? Math.max(150, this.wait) : this.wait)) return (this.scale = more), (this.good = 0), (this.tried = true), "scale"; return this.want > FAST * 1.1 ? look() : undefined; }
    this.good = 0; if (this.tried) (this.wait = Math.min(120, this.wait * 2.5)), (this.tried = false);
    this.late = 0; this.roof = this.scale; if (!shaky && look()) return "hold";
    if (this.scale > this.lo + 0.01) return (this.scale = Math.max(this.lo, this.scale * Math.max(0.7, Math.min(0.9, Math.sqrt(this.want / mean))))), "scale";
    if (this.drop && ++this.low > (mean > this.want * 2 ? 1 : 2)) return (this.low = 0), "drop";
  }
}
