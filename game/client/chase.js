// The camera that follows you. Moving pictures make people sick when the view does what they did not ask
// for: when it jolts, swings round at once, zooms or nods. So everything here moves like something heavy on
// a soft spring. It never changes speed at once, whatever happens to the character, and it keeps still
// where it can: small jumps and bumps in the ground stay in the picture instead of moving it.
//   follow  how the view comes round behind you by itself: "soft", "quick" or "off"
//   lively  the zoom with speed, the leaning ahead and the dip on landing, for those who like them
// No drawing here and no page, so the tests can walk it about.
const { sin, cos, asin, atan2, hypot, min, max, abs, exp, PI } = Math;
const clamp = (v, a, b) => min(b, max(a, v)), damp = (r, dt) => 1 - exp(-r * dt), wrap = (a) => atan2(sin(a), cos(a)), ease = (k) => ((k = clamp(k, 0, 1)), k * k * (3 - 2 * k));
export const FOLLOW = { soft: { most: 1.05, pull: 1.25 }, quick: { most: 1.9, pull: 2.2 }, off: { most: 0, pull: 0 } };
// How stiff each spring is. Chosen by walking the same routes with many settings (test/camera.test.js keeps them honest).
export const W = { side: 15, lead: 0.6, up: 5.5, air: 1.6, band: 1.3, hop: 5, vy: 4, in: 10, ff: 0.2, slim: 0.35, out: 0.35, rise: 7, sink: 2.6, over: 0.3 };
// The higher of two, without a corner where one takes over from the other
const over = (a, b, k) => { const h = max(0, k - abs(a - b)); return max(a, b) + (h * h) / (4 * k); };
// A value on a spring that never overshoots. drift: how fast the goal itself is moving.
class Spring {
  constructor(at = 0) { this.set(at); }
  set(at) { this.at = at; this.v = 0; }
  to(goal, w, dt, drift = 0) { const x = this.at - goal + drift * dt, u = this.v - drift, k = (u + w * x) * dt, e = exp(-w * dt); this.v = (u - w * k) * e + drift; this.at = goal + (x + k) * e; return this.at; }
}
export class Chase {
  constructor() { this.x = new Spring(); this.y = new Spring(); this.z = new Spring(); this.dist = new Spring(4.3); this.lift = new Spring(); this.lid = new Spring(1.4); this.nod = new Spring(); this.fov = new Spring(56); this.at = { x: 0, y: 0, z: 0 }; this.eye = { x: 0, y: 0, z: 0 }; this.trip = { x: 0, z: 0 }; this.reset({ x: 0, y: 0, z: 0 }); }
  reset(s) { this.x.set(s.x); this.y.set(s.y + 1.1); this.z.set(s.z); this.turn = this.lean = 0; this.dir = { x: 0, z: 0 }; this.fall = this.hop = this.dip = 0; this.was = null; this.trip.x = this.trip.z = 0; this.idle = 9; this.near = this.free = this.roofed = 0; this.snug = this.blocked = false; this.lift.set(0); this.nod.set(0); }
  close(d, fov) { this.dist.set(d); this.fov.set(fov); this.blocked = false; }
  // s: the character as drawn.  o: { body, col, world, size, low, tucked, climbing, f, r, look, follow, lively, sky }
  step(dt, s, yaw, pitch, o) {
    const { body, col, world, size, low, tucked, climbing, look, lively } = o, F = FOLLOW[o.follow] || FOLLOW.soft, speed = hypot(body.vx, body.vz), gliding = body.mode === "glide";
    this.idle = abs(look[0]) + abs(look[1]) > 0.0005 ? 0 : this.idle + dt;
    yaw = wrap(yaw - look[0]); pitch = clamp(pitch + look[1], -0.75, 1.3);

    // Coming round behind you. It goes by where you have been heading for a moment, not by every stumble, and
    // it goes easy when you walk towards the picture, so that turning back does not spin the world round.
    const k = damp(5, dt); this.dir.x += (body.vx - this.dir.x) * k; this.dir.z += (body.vz - this.dir.z) * k;
    const going = hypot(this.dir.x, this.dir.z), rest = ease((this.idle - 0.55) / 0.9); let want = 0;
    if (o.sky != null) want = clamp(wrap(o.sky - yaw) * 1.6, -0.9, 0.9);
    else if (climbing) want = clamp(wrap(body.yaw - yaw) * 1.5, -1, 1) * min(1, F.most) * rest;
    else if (!tucked && (o.f || o.r)) { const off = wrap(atan2(this.dir.x, this.dir.z) - yaw), soft = abs(off) < 0.06 ? 0 : sin(off); want = clamp(soft * F.pull, -F.most, F.most) * ease((going - 1) / 3) * rest; }
    if (this.idle === 0) this.turn = 0; else this.turn += (want - this.turn) * damp(4, dt);
    yaw = wrap(yaw + this.turn * dt);
    const level = F.most && !tucked && !body.dive && going > 2 ? ((climbing ? 0.1 : gliding ? 0.34 : 0.2) - pitch) * 0.45 * ease((this.idle - 1.6) / 1.5) : 0;
    if (this.idle === 0) this.lean = 0; else this.lean += (level - this.lean) * damp(3, dt); pitch += this.lean * dt;

    // Where to look: at the character, along the ground. A hop does not lift the picture. A long fall, a
    // climb or a glide does, and then the view keeps up with it.
    const ty = s.y + (low || body.dive ? 0.6 : climbing ? 1.1 : 0.45 + 0.65 * size); let gone = false;
    if (hypot(this.x.at - s.x, (this.y.at - ty) * 0.5, this.z.at - s.z) > 8) { this.x.set(s.x); this.y.set(ty); this.z.set(s.z); this.fall = this.hop = 0; this.trip.x = this.trip.z = 0; gone = true; }
    this.x.to(s.x, W.side, dt, this.dir.x * W.lead); this.z.to(s.z, W.side, dt, this.dir.z * W.lead);
    const dy = ty - this.y.at, far = abs(dy), vy = gone || this.was == null ? 0 : clamp((ty - this.was) / dt, -34, 14); this.was = ty;
    this.hop += ((body.mode === "air" && !lively ? 1 - ease((far - W.band) / 1.2) : 0) - this.hop) * damp(body.mode === "air" ? W.hop * 3 : W.hop, dt);
    this.fall += (vy * (1 - this.hop) - this.fall) * damp(W.vy + 10 * ease((-min(vy, this.fall) - 8) / 6), dt);
    this.y.to(ty, W.up + (W.air - W.up) * this.hop, dt, this.fall * (W.ff + (0.97 - W.ff) * ease((-this.fall - 7) / 8)));
    const eye = this.eye; eye.x = this.x.at; eye.y = this.y.at; eye.z = this.z.at;
    if (lively) {
      this.dip *= exp(-9 * dt); eye.y -= this.dip * 0.5; const q = damp(2.5, dt), t = this.trip; t.x += ((tucked ? 0 : body.vx * 0.05) - t.x) * q; t.z += ((tucked ? 0 : body.vz * 0.05) - t.z) * q;
      const l = hypot(t.x, t.z), h = l > 0.02 && col.ray(eye.x, eye.y, eye.z, t.x / l, 0, t.z / l, l + 0.4), m = h ? clamp((h.d - 0.4) / l, 0, 1) : 1; eye.x += t.x * m; eye.z += t.z * m;
    }

    // Under a low roof, come in close and stay beneath it. Not for every branch and door that goes by.
    const roof = col.ray(eye.x, eye.y, eye.z, 0, 1, 0, 3), under = !!roof && roof.d < 2.1;
    this.roofed = clamp(this.roofed + (under ? dt : -dt), 0, 0.3); if (this.roofed >= 0.18) this.snug = true; else if (this.roofed <= 0.02) this.snug = false; if (under) this.head = roof.d;
    const snug = this.snug, airy = world.pocket?.(s.x, s.y + 0.3, s.z);
    const wide = (snug ? 2.7 : tucked ? 5 : low ? 3.4 : climbing ? 5 : gliding || body.mode === "row" ? 6 : 4.1) * (0.55 + 0.45 * size) + (lively ? clamp(speed - 5, 0, 8) * 0.15 : 0);
    const lid = this.lid.to(snug ? asin(clamp((this.head - 0.26) / wide, 0.02, 1)) : 1.4, snug ? 9 : 4, dt), tip = min(pitch, max(lid, 0.02));

    // How far back there is room for. Something slim that only passes by, like a trunk or a post, is let past:
    // the view waits a moment before it closes in, and longer before it goes back out.
    const cp = cos(tip), sp = sin(tip), sy = sin(yaw), cy = cos(yaw), dx = -sy * cp, dz = -cy * cp; let room = wide, slim = true;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ox = eye.x - cy * a * 0.2 + sy * sp * b * 0.2, oy = eye.y + cp * b * 0.2, oz = eye.z + sy * a * 0.2 + cy * sp * b * 0.2; if ((a || b) && !col.clear(eye.x, eye.y, eye.z, ox, oy, oz)) continue;
      const h = col.ray(ox, oy, oz, dx, sp, dz, wide + 0.3); if (!h) continue; room = min(room, max(0.3, h.d - 0.3));
      const l = wide + 0.3, back = col.ray(ox + dx * l, oy + sp * l, oz + dz * l, -dx, -sp, -dz, l); if (!back || back.back || l - h.d - back.d > 1 || l - back.d > this.dist.at - 0.3) slim = false;
    }
    this.near = room < wide - 0.05 ? this.near + dt : 0; if (room < this.dist.at + 0.4 && room < wide - 0.05) this.free = 0; else this.free += dt;
    const wait = slim && this.near > 0 && this.near < W.slim && !this.blocked && !gone; if (wait) room = wide;
    // Too cramped to pull in: hold back and cut away. A wide band and a short memory stop flicker.
    const least = climbing ? 2.6 : 1.7; this.quiet = room < least ? 0.45 : (this.quiet || 0) - dt;
    this.blocked = room < least || (this.blocked && (room < least + 0.7 || this.quiet > 0));
    const goal = this.blocked ? min(snug ? 3.6 : wide, low ? 3.6 : 4.6) : room, d = this.dist;
    if (gone) d.set(goal); else if (goal < d.at) d.to(goal, W.in, dt); else if (this.free > W.out || this.blocked) d.to(goal, 2.6, dt); else d.to(d.at, 13, dt);

    // Rise over any hill in the way, so the ground itself never hides you. Not when underneath one.
    const at = this.at; at.x = eye.x + dx * d.at; at.y = eye.y + sp * d.at; at.z = eye.z + dz * d.at;
    const G = (x, z) => max(world.under ? world.under(x, z, eye.y) : world.height(x, z), !body.dive && !airy && (body.mode === "swim" || s.y > world.water(x, z) - 0.5) ? world.water(x, z) : -99);
    let up = 0; if (s.y > world.height(s.x, s.z) - 0.5) for (let i = 2; i <= 9; i++) { const u = i / 8; up = max(up, (G(eye.x + (at.x - eye.x) * u, eye.z + (at.z - eye.z) * u) + W.over - (eye.y + (at.y - eye.y) * u)) / u); }
    this.lift.to(up, up > this.lift.at ? W.rise : W.sink, dt); at.y = over(at.y + this.lift.at, (G(at.x, at.z) * 2 + G(at.x + 0.5, at.z) + G(at.x - 0.5, at.z) + G(at.x, at.z + 0.5) + G(at.x, at.z - 0.5)) / 6 + 0.2, 0.9); at.y = max(at.y, G(at.x, at.z) + 0.12);
    if (body.dive) at.y = min(at.y, max(world.water(s.x, s.z, s.y) - 0.35, G(at.x, at.z) + 0.1)); // the camera goes under with you
    const lake = world.water(at.x, at.z, at.y); this.sea = at.y < lake && (body.dive || airy) ? lake : null;
    this.nod.to(snug ? clamp((1.2 - this.head) * 0.7, 0, 0.5) : 0, 5, dt);
    this.fov.to(56 + (lively ? clamp(speed - 5.5, 0, 9) * 1.3 : 0), 3, dt);
    return [yaw, pitch];
  }
}
