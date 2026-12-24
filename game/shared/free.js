// Nobody stays stuck. Tells a body that cannot get out of where it is from one that is only
// leaning on a wall, and finds open ground close by to put it on.
import { createBody, step, fits, DT } from "./controller.js";
const { sin, cos, hypot, PI } = Math, AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Inside the thickness of a wall or a roof: nearly every way you look, you see the back of something.
export function buried(col, s) {
  let n = 0; const y = s.y + (s.mode === "climb" ? 0.62 : 0.36);
  for (const [x, u, z] of AXES) if (col.ray(s.x, y, s.z, x, u, z, 11.5, false)?.back) n++;
  return n >= 5;
}
// Tries one way out after another on a copy of the body, a little each time it is called, and
// returns whether any of them leads anywhere.
export function* ways(s, env, T, need = 1.3) {
  if (buried(env.col, s)) return false;
  for (const style of ["walk", "jump", "crawl"]) for (let k = 0; k < 8; k++) {
    const b = { ...s, events: [], w: s.w && [...s.w], rope: s.rope && { ...s.rope }, mantle: s.mantle && { ...s.mantle } }, a = s.yaw + PI + (k * PI) / 4, x = sin(a), z = cos(a);
    for (let i = 0; i < 80; i++) {
      const jump = style === "jump" && i % 40 < 22;
      step(b, { x, z, f: 1, r: 0, jump, jumpPressed: jump && i % 40 === 0, dropPressed: i === 0, crouch: style === "crawl" }, DT, env, T);
      if (hypot(b.x - s.x, b.y - s.y, b.z - s.z) > need && !buried(env.col, b)) return true;
    }
    yield;
  }
  return false;
}
export const canLeave = (s, env, T, need) => { const g = ways(s, env, T, need); for (;;) { const q = g.next(); if (q.done) return q.value; } };

// Standing room at one place: firm, dry, and somewhere you can walk away from.
function good(w, env, x, y, z, frame) {
  const f = env.col.ray(x, y, z, 0, -1, 0, 4); if (!f || f.back || f.ny < 0.8 || f.y < -20) return null;
  const at = { x, y: f.y + 0.04, z }; if (w.water(x, z, at.y) > at.y + 0.3 || !fits(env.col, x, at.y, z, 1.25, 0.03, frame)) return null;
  const b = createBody(at); b.mode = "ground"; if (frame) b.frame = frame; return !buried(env.col, b) && canLeave(b, env, undefined, 3) ? at : null;
}
// The nearest open ground outside, or the last place on their way here that was good.
export function outside(w, env, s, trail = []) {
  const back = () => { for (let i = trail.length - 1; i >= 0; i--) { const q = good(w, env, trail[i].x, trail[i].y + 0.5, trail[i].z, s.frame); if (q) return q; } return null; };
  if (w.deep) { const q = back(); if (q) return q; } // below ground there is no outside
  for (let r = 1; r <= 18; r += 1) for (let i = 0, n = 8 + r; i < n; i++) {
    const a = (i / n) * 2 * PI + r, x = s.x + sin(a) * r, z = s.z + cos(a) * r, y = w.height(x, z);
    if (y < -20 || (w.deep && Math.abs(y - s.y) > 6) || (!w.deep && env.col.ray(x, y + 1.6, z, 0, 1, 0, 30, false))) continue;
    if (env.ring && hypot(x - env.ring.x, z - env.ring.z) > env.ring.r - 1) continue;
    const q = good(w, env, x, y + 1, z, s.frame); if (q) return q;
  }
  return w.deep ? null : back();
}
// The last resort is a campfire, and in Tag it has to be the one inside the ring.
const fire = (w, { ring }) => ring ? w.hearths.reduce((a, b) => (hypot(b.x - ring.x, b.z - ring.z) < hypot(a.x - ring.x, a.z - ring.z) ? b : a)) : w.hearths[0];
// Watches one body. Call it with every step; it returns a place to be put when they are stuck.
export class Watch {
  constructor() { this.reset(); }
  reset() { this.trail = []; this.t = 0; this.still = 0; this.from = null; this.look = null; this.n = 0; }
  // trying: they are pressing something. free: nothing else is holding them on purpose.
  tick(s, w, env, trying, free, T) {
    if (!free || s.mode === "mantle" || s.mode === "row") return (this.still = 0), (this.from = this.look = null);
    if (++this.n % 30 === 0 && s.mode === "ground" && s.h > 1) { const l = this.trail.at(-1); if (!l || hypot(l.x - s.x, l.y - s.y, l.z - s.z) > 1.5) { if (!buried(env.col, s)) this.trail.push({ x: s.x, y: s.y, z: s.z }); if (this.trail.length > 24) this.trail.shift(); } }
    if (!this.from || hypot(s.x - this.from.x, s.y - this.from.y, s.z - this.from.z) > 0.9) { this.from = { x: s.x, y: s.y, z: s.z }; this.still = 0; this.look = null; }
    if (trying) this.still += DT;
    // Crawling about inside a roof counts as well, however far it goes.
    if (this.n % 20 === 0) this.t = trying && buried(env.col, s) ? this.t + 1 : 0;
    if (this.t >= 4) return this.found(s, w, env);
    if (this.still < 1.5) return null;
    this.look ||= ways(s, env, T);
    const q = this.look.next(); if (!q.done) return null;
    this.look = null; this.still = 0; return q.value ? null : this.found(s, w, env);
  }
  found(s, w, env) { const at = outside(w, env, s, this.trail) || fire(w, env).spots[0]; this.reset(); return at; }
}
