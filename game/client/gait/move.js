// Turns where a body is and what it is doing into a pose, sixty times a second. Nothing is keyframed
// and nothing is sent over the network for it: feet and hands take hold of the real world and stay there until
// it is their turn to move, and the back, head and weight follow. Works for a network copy of somebody, which
// has only a place, a facing, a mode and a normal. What differs between characters is in table.js.
import { who, frame } from "../../shared/cast.js";
import { INDEX, Rig, POSE, KEYS, clamp, mix, ease, sat, FOOT, SOLE, PALM, SLIP, ARM, FORE, THIGH, SHIN } from "./rig.js";
import { ROLL } from "../../shared/controller.js";
import { MOVES, CREEP, SNEAK, BLEARY, FIELDS, pick } from "./table.js";

const TAU = Math.PI * 2, wave = (x) => Math.sin(x * TAU), damp = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const MODES = new Set(["ground", "air", "climb", "mantle", "slide", "zip", "glide", "row", "swim"]);
const LEG = [["f0x", "f0y", "f0z", "f0r"], ["f1x", "f1y", "f1z", "f1r"]], HAND = [["h0x", "h0y", "h0z", "h0r", "h0f"], ["h1x", "h1y", "h1z", "h1r", "h1f"]];
const HELD = 0.62, OFF = 0.4, ROPE = 1.6, AFLOAT = 0.86, EARS = [130, 13]; // where the controller keeps a climber's middle, its distance from the wall, the hands on a rope, and the waterline
const limb = (i, hand) => ({ i, hand, down: false, k: 1, own: true, u0: 0, n: i + (hand ? 2 : 0), x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, gy: 0, sl: 0, seen: -1, r: 0, on: false, ox: 0, oy: 0, slip: 0 });

// The oars at one moment of the stroke. Short arms pull the oars further in, and stand up to row. main.js draws them from this too.
export const oars = (size, a, go) => ({ sweep: Math.cos(a) * 0.55 * go, tilt: -0.26 + Math.sin(a) * 0.2 * go, in: Math.max(0, 1 - size) * 0.34 });
export class Mover {
  constructor(name, kind) {
    this.name = name; this.m = MOVES[name]; this.size = who(kind).size; this.kind = kind; this.floor = frame(kind).low / this.size; this.rig = new Rig();
    this.t = Math.random() * 20; this.phase = 0; this.steps = 0; this.p = { ...POSE }; this.pose = { ...POSE }; this.off = { ...POSE }; this.prev = { ...POSE }; this.offV = { ...POSE }; this.fresh = true;
    this.limbs = [limb(0), limb(1), limb(0, 1), limb(1, 1)]; this.palms = [{ w: 0, x: 0, y: 0, z: 0, gx: 0, gy: 0, gz: 0 }, { w: 0, x: 0, y: 0, z: 0, gx: 0, gy: 0, gz: 0 }];
    this.g = {}; this.g2 = {}; this.g4 = {}; this.ears = [0, 0, 0, 0]; this.tail = [0, 0, 0, 0]; this.shift = { x: 0, y: 0, z: 0 }; this.shiftV = { x: 0, y: 0, z: 0 }; this.O = { x: 0, y: 0, z: 0, yaw: 0 };
    this.rest = { fidget: 0, sit: 0, stretch: 0, groom: 0, sleep: 0, pant: 0, bleary: 0 }; this.v = { x: 0, y: 0, z: 0 }; this.a = { x: 0, y: 0, z: 0 }; this.last = { x: 0, y: 0, z: 0, yaw: 0 };
    this.when = 3.1 + ((kind * 0.37) % 1.2); this.seated = this.m.groom.set.some(([k, v]) => k === "hy" && v < 0.3); this.nap = true; // set false where nobody should ever doze off, on the title page for one
    this.top = 1.2 * this.size; this.asleep = false; this.L = [0, 0, 0]; this.lie = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, in: 0 }; this.mode = "";
    this.reset();
  }
  reset() { Object.assign(this, { four: 0, want4: 0, low: 0, lowV: 0, still: 0, puffed: 0, aloft: 0, squash: 0, squashV: 0, lean: 0, leanV: 0, tilt: 0, tiltV: 0, brace: 0, thud: 0, swing: 0, swingV: 0, side: 0, sideV: 0, kick: 0, kickV: 0, yawRate: 0, look: 0, fade: 0, since: 0, grasp: 0, fun: 0, wake: 0, roofY: 9, slope: 0, breath: 0, clock: 0, stir: 0, stirred: 0, weary: 0, flat: 0, dip: 0, roll: 0, turn: 0, sneak: 0, teeter: 0, rim: 0, edged: 0, ex: 0, ez: 0 }); this.v.x = this.v.y = this.v.z = this.a.x = this.a.y = this.a.z = 0; for (const k in this.rest) this.rest[k] = 0; }
  // Into the body's own frame, and out again. Everything here is in body units.
  local(x, y, z) { const o = this.O, L = this.L, dx = x - o.x, dz = z - o.z; L[0] = dx * this.cos - dz * this.sin; L[1] = y - o.y; L[2] = dx * this.sin + dz * this.cos; return L; }
  // What is there? The world is asked in metres and answers in body units.
  ray(x, y, z, dx, dy, dz, far) {
    const q = this.size, h = this.col?.ray(x * q, y * q, z * q, dx, dy, dz, far * q); if (!h) return null;
    const o = (this.hit ||= {}); o.x = h.x / q; o.y = h.y / q; o.z = h.z / q; o.nx = h.nx; o.ny = h.ny; o.nz = h.nz; o.d = (h.d ?? Math.hypot(h.x / q - x, h.y / q - y, h.z / q - z) * q) / q; return o;
  }
  to(q, w, t = this.t) { if (w < 0.003) return; const p = this.p; for (const [k, v] of q.set) p[k] += (v - p[k]) * w; for (const [k, a, hz, o] of q.move) p[k] += a * wave(t * hz + o) * w; }
  spring(k, goal, stiff, soft, dt) { const v = k + "V"; this[v] += ((goal - this[k]) * stiff - this[v] * soft) * dt; return (this[k] += this[v] * dt); }

  // s: the body or a network copy of it. col: world collider. watch: yaw the head should favour.
  update(s, dt, col, watch = null) {
    dt = Math.min(dt, 0.05); this.t += dt; this.col = col;
    const z = this.size, { last, v, a, p, O, m } = this;
    let mode = MODES.has(s.mode) ? s.mode : "air";
    // Skimming over an edge is not a fall: keep running until the feet have really left.
    this.aloft = mode === "air" ? this.aloft + dt : 0;
    if (mode === "air" && this.aloft < 0.11 && (s.vy || 0) < 2 && (this.mode === "ground" || this.mode === "slide")) mode = this.mode;
    if (this.fresh || Math.hypot(last.x - s.x, last.y - s.y, last.z - s.z) > 4) { last.x = s.x; last.y = s.y; last.z = s.z; last.yaw = s.yaw; this.y = s.y; this.reset(); this.fresh = true; this.mode = ""; this.shift.x = this.shift.y = this.shift.z = 0; }
    const inv = dt > 0 ? 1 / dt : 0, k = damp(14, dt), vy0 = v.y, bx = v.x, by = v.y, bz = v.z, ka = damp(9, dt);
    v.x += ((s.x - last.x) * inv - v.x) * k; v.y += ((s.y - last.y) * inv - v.y) * k; v.z += ((s.z - last.z) * inv - v.z) * k;
    a.x += ((v.x - bx) * inv - a.x) * ka; a.y += ((v.y - by) * inv - a.y) * ka; a.z += ((v.z - bz) * inv - a.z) * ka;
    this.yawRate += (wrap(s.yaw - last.yaw) * inv - this.yawRate) * damp(9, dt);
    last.x = s.x; last.y = s.y; last.z = s.z; last.yaw = s.yaw;
    const grounded = mode === "ground" || mode === "slide", sin = (this.sin = Math.sin(s.yaw)), cos = (this.cos = Math.cos(s.yaw));
    // Glide over stair treads instead of popping up them. Landing stops the fall at once.
    if (grounded && this.mode !== "ground" && this.mode !== "slide") (v.y = 0), (a.y = 0), (this.y = s.y);
    this.y = grounded ? clamp(mix(this.y + v.y * dt, s.y, damp(20, dt)), s.y - 0.3, s.y + 0.3) : s.y;
    this.anchor(s, mode, dt);
    O.x = (s.x + this.shift.x) / z; O.y = (this.y + this.shift.y) / z; O.z = (s.z + this.shift.z) / z; O.yaw = s.yaw;
    // Pace is what an onlooker sees, in metres a second. Speeds along and across are the body's own.
    const pace = (this.pace = Math.hypot(v.x, v.z)); this.fwd = (v.x * sin + v.z * cos) / z; this.across = (v.x * cos - v.z * sin) / z; this.up = v.y / z;
    this.push = clamp(a.x * sin + a.z * cos, -60, 60); this.pull = clamp(a.x * cos - a.z * sin, -60, 60);
    if (mode !== this.mode) {
      const wasAir = this.mode === "air" || this.mode === "glide";
      // The controller keeps a roll's speed up for as long as it lasts. A copy from the network is judged by the same rule.
      const rolls = mode === "ground" && !s.carry && s.h > 1 && (s.roll === undefined ? -vy0 > ROLL.fall * 0.92 && Math.hypot(v.x, v.z) > ROLL.pace : s.roll > 0);
      if (wasAir && rolls) (this.roll = ROLL.time), (this.thud = 0); else if (wasAir && grounded) { const hard = -vy0; this.squashV -= clamp(hard * 0.24, 0.6, 3.6); if (hard > 11) this.thud = sat((hard - 9) / 12) * (who(this.kind).soft ? 0.7 : 1); }
      if (mode === "air" && v.y > 2) this.squashV += 1.6;
      if (mode === "zip") (this.swingV = clamp(this.fwd * 0.5, -3.4, 3.4)), (this.swing = 0);
    }
    this.spring("squash", 0, 210 / m.mass, 21 / m.mass, dt); this.squash = clamp(this.squash, -0.22, 0.08); this.thud *= Math.exp(-3.4 * dt);
    this.effort(s, mode, dt);
    // A roof overhead, in body units above the feet
    let roof = 9; if (col && mode !== "climb" && mode !== "swim") { const h = this.ray(O.x, O.y + 0.3, O.z, 0, 1, 0, 1.3); if (h) roof = 0.3 + h.d; }
    this.roofY = roof < this.roofY ? Math.max(roof, this.roofY - 7 * dt) : Math.min(roof, this.roofY + 3 * dt); if (roof < this.roofY - 0.25) this.roofY = roof + 0.25;
    this.duck = sat((1.42 - this.roofY) / 0.2);

    for (const q of KEYS) p[q] = POSE[q];
    p.hy += this.breath * 0.004; p.toe = m.toe ?? 0.05; p.ko = m.ko ?? 0.55; p.puff = this.breath * (0.012 + 0.03 * this.weary);
    const low = s.h < 1 ? 1 : 0;
    this.spring("low", low, 440, 42, dt); if (Math.abs(this.low - low) < 0.004 && Math.abs(this.lowV) < 0.1) (this.low = low), (this.lowV = 0);
    if (mode !== this.mode) this.entered = true;
    if (mode !== "ground") this.settle(0, dt);
    this[mode](s, dt, low, watch);
    this.entered = false;
    this.upper(s, mode, dt, watch);
    this.tumble(mode, dt);
    p.hy += this.squash; if (mode === "ground" && this.squash < -0.005) { const lo = Math.min(p.hy - this.squash, this.rest.sleep > 0.1 ? 0.08 : 0.21); if (p.hy < lo) p.hy = lo; }

    // Changing mode never snaps: carry over the difference, and how fast it was going, and let both settle without a kick.
    if (!this.fresh && mode !== this.mode) { for (const q of KEYS) (this.off[q] = this.pose[q] - p[q]), (this.offV[q] = clamp((this.pose[q] - this.prev[q]) * inv, -5, 5)); this.off.look = wrap(this.off.look); this.since = 0; this.fade = 1; this.settleRate = mode === "climb" || mode === "mantle" ? 28 : this.mode === "zip" ? 17 : 22; }
    if (this.fade > 0.002) { const w = this.settleRate, t = (this.since += dt), e = Math.exp(-w * t); this.fade = (1 + w * t) * e; for (const q of KEYS) p[q] += this.off[q] * this.fade + this.offV[q] * t * e; }
    for (const q of KEYS) (this.prev[q] = this.pose[q]), (this.pose[q] = p[q]);
    const fresh = this.fresh; this.mode = mode; this.fresh = false;
    this.fringe(s, dt, mode); this.rig.place(p, this.ears, this.tail, fresh ? 9 : dt * 16);
    const head = this.rig.head.y + (this.name === "Rabbit" ? 0.44 - 0.3 * sat(this.ears[0]) : this.name === "Frog" ? 0.18 : 0.24);
    this.top = head * z + this.shift.y;
    const hands = this.rig.bones; this.palm = (Math.min(hands[INDEX.handL].position.y, hands[INDEX.handR].position.y) + 0.08) * z + this.y + this.shift.y - s.y; // where something held overhead rests, metres above s.y
  }
  // Head over heels: the pose is a ball, and rabbit.js turns the whole of it about its middle by this.turn.
  tumble(mode, dt) {
    if (mode !== "ground") this.roll = 0; this.turn = 0; if (this.roll <= 0) return;
    this.roll = Math.max(0, this.roll - dt); const p = this.p, t = 1 - this.roll / ROLL.time, w = ease(sat(t / 0.2)) * ease(sat((1 - t) / 0.24)), r = sat((t - 0.05) / 0.83), to = (k, v) => (p[k] = mix(p[k], v, w));
    this.turn = TAU * mix(r, ease(r), 0.45); if (r >= 1) this.turn = 0;
    // Hands go down first, then the chin is in, the back is round and the knees are up
    const dive = 1 - ease(sat(t / 0.34));
    to("hx", 0); to("hy", 0.25); to("hz", -0.09); to("pitch", 0.62); to("tip", -0.42); to("bend", 0.62); to("nod", 0.62); to("look", 0); to("roll", 0); to("twist", 0); to("ear", 1.4); to("tail", -0.5); to("kx", 0.35); to("ko", 0.5); to("ex", 0.9); to("ey", -0.1); to("ea", 0); to("lid", 0.6);
    for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, [X, Y, Z, R] = LEG[i], [A, B, C, D, F] = HAND[i]; to(X, sg * 0.075); to(Y, 0.13); to(Z, 0.13); to(R, 0.5); to(A, sg * mix(0.12, 0.13, dive)); to(B, mix(0.2, 0.3, dive)); to(C, mix(0.24, 0.42, dive)); to(D, 0.6); to(F, 0.4 * dive); }
  }
  // The controller holds every climber, hanger and swimmer at the same height, whatever their size. Move the model so its own middle, hands or chin are there.
  anchor(s, mode, dt) {
    const d = 1 - this.size, q = this.shift, u = this.shiftV, w = mode === "climb" ? 26 : mode === "zip" ? 22 : 17; let x = 0, y = 0, z = 0;
    if (mode === "climb") (x = -s.nx * OFF * d), (y = HELD * d - s.ny * OFF * d), (z = -s.nz * OFF * d);
    else if (mode === "zip") y = ROPE * d; else if (mode === "swim") y = AFLOAT * d; else if (mode === "row") y = 0.24 * d;
    if (this.fresh) (q.x = x), (q.y = y), (q.z = z), (u.x = u.y = u.z = 0);
    else { const to = (k, goal) => { u[k] += ((goal - q[k]) * w * w - u[k] * 2 * w) * dt; q[k] += u[k] * dt; }; to("x", x); to("y", y); to("z", z); }
  }
  // Breath, tiredness and how long somebody has kept still. Sprinting costs no stamina, but it shows, on everybody alike: harder breathing after about six seconds, and after ten it takes a few more to recover.
  effort(s, mode, dt) {
    const v = this.pace, hard = mode === "ground" ? sat((v - 6.3) / 0.8) : mode === "climb" ? sat(Math.hypot(v, this.v.y) / 3) * 0.7 : 0;
    this.puffed = clamp(this.puffed + (hard > 0.1 ? hard * dt * 0.1 : -dt * 0.1), 0, 1.15);
    const st = s.stamina ?? 1, goal = Math.max(s.tired ? 1 : 0, sat((0.34 - st) / 0.3), sat((this.puffed - 0.48) * 2)); this.weary += (goal - this.weary) * damp(goal > this.weary ? 6 : 1.4, dt);
    const deep = Math.max(this.rest.sleep, 0), rate = mix(0.33 * (this.m.breath || 1), 1.45 / Math.sqrt(this.m.mass), this.weary) * (1 - deep * 0.45);
    this.clock = (this.clock + rate * dt) % 1; this.breath = wave(this.clock) * (1 + this.weary * 1.6 + deep * 0.9);
  }

  // ---- A foot or a hand that takes hold and lets go --------------------------------------------------------
  // hx hz: where it belongs. ax az: half of what it covers while planted. u: place in its cycle. Returns true while it is up.
  stride(l, u, duty, go, rate, hx, hz, ax, az, lift, dt, mate, trail = 0, rise = 0) {
    const O = this.O, tx = hx + (go ? ax : 0), tz = (l.tz = Math.min(hz + (go ? az : 0), go ? this.front(l) : 9));
    if (!l.on) { l.on = true; l.down = true; l.k = 1; const s = go ? clamp(1 - (2 * u) / duty, -1, 1) : 0; this.plant(l, hx + ax * s, hz + az * s); }
    if (l.down) {
      this.local(l.x, l.y, l.z); l.lx = this.L[0]; l.ly = this.L[1]; l.lz = this.L[2];
      const e = Math.hypot(l.lx - hx, l.lz - hz), share = (u - duty) / (1 - duty), far = go ? Math.hypot(ax, az) + 0.13 : 0.075;
      const more = this.rig.eased[l.n], step = (this.pace / this.size) * dt, short = go && !l.own ? (more > (this.pace > 5 * this.size ? -0.06 : 0.001) && this.rig.over[l.n] > 0.002) || more > 0 && this.rig.slack[l.n] < Math.min(more, step * 1.5) && (l.lx - hx) * ax + (l.lz - this.joint(l).z - 0.09 - step * Math.sign(az)) * az < 0 : this.rig.over[l.n] > 0.002; // no limb is dragged: it lets go just before it cannot reach
      if (go ? (u >= duty && share < 0.7) || e > far || short : (e > far || short) && mate.down) { l.down = false; l.k = 0; l.own = !go; l.u0 = go ? Math.min(u, duty) : 0; l.fx = l.lx; l.fy = l.ly; l.fz = l.lz; l.seen = -1; l.r0 = l.r; }
      else return false;
    }
    // Whoever let go early swings for longer, and lands when they would have anyway. Past the end of the cycle it has landed, or the gait has just slipped back a little.
    const gone = (u - l.u0 + 1) % 1, want = !go ? 1 : gone < 1 - l.u0 ? gone / (1 - l.u0) : l.k > 0.5 ? 1 : 0; l.k += clamp(want - l.k, go && !l.own ? 0 : dt * 4, dt * (go ? Math.max(11, rate * 1.6) : 5.5)); if (l.k > 0.999) l.k = 1;
    const k = l.k, e = ease(trail ? Math.pow(k, 1 + trail * 0.7) : k), look = Math.floor(k * 4);
    if (look !== l.seen) { l.seen = look; this.probe(l, tx, tz); if (l.k <= dt * 14) l.gr = l.rel; } l.gr += (l.rel - l.gr) * damp(26, dt);
    l.lx = mix(l.fx, tx, e); l.lz = mix(l.fz, tz, e) - (trail && k < 0.7 ? trail * 0.3 * Math.sin((k / 0.7) * Math.PI) : 0); l.ly = mix(l.fy, l.gr, ease(sat(k * 1.3))) + (lift * (0.55 + 0.45 * sat(rate)) + rise) * Math.sin(Math.pow(k, 0.85) * Math.PI);
    if (k === 1) { l.down = true; l.own = false; l.x = O.x + l.lx * this.cos + l.lz * this.sin; l.z = O.z - l.lx * this.sin + l.lz * this.cos; l.y = l.gy; l.ly = l.gy - O.y; if (go && this.t - (this.stept || 0) > 0.085 && (!l.hand || this.four < 0.5)) (this.steps++, (this.stept = this.t)); }
    return !l.down;
  }
  joint(l) { return l.hand ? this.rig.sh[l.i] : this.rig.hip[l.i]; }
  // The furthest ahead a limb can come down and really touch
  front(l) {
    if (this.fresh || this.fade > 0.1) return 9; const J = this.joint(l);
    const L = l.hand ? ARM + FORE + SLIP * this.p.ea : THIGH + SHIN, h = J.y - (l.gr || 0) - (l.hand ? 0.05 : 0.15); return J.z + Math.max(Math.sqrt(Math.max(0, L * L * 0.98 - h * h)), 0.06) + (l.hand ? PALM : 0.09);
  }
  probe(l, x, z) {
    const O = this.O, wx = O.x + x * this.cos + z * this.sin, wz = O.z - x * this.sin + z * this.cos, h = this.ray(wx, O.y + 0.42, wz, 0, -1, 0, 0.8);
    if (h && h.ny > 0.45) { l.gy = clamp(h.y, O.y - 0.34, O.y + 0.3); l.sl = Math.atan2(h.nx * this.sin + h.nz * this.cos, h.ny); } else (l.gy = O.y), (l.sl = 0); l.rel = l.gy - O.y;
  }
  // How high the ground is where the limb belongs, judged from where it stands
  below(l, home) { return (l.down ? l.gy - this.O.y : l.gr) + clamp(Math.tan(l.sl), -1, 1) * ((l.down ? l.lz : l.tz) - home); }
  plant(l, x, z) { this.probe(l, x, z); l.gr = l.rel; const O = this.O; l.x = O.x + x * this.cos + z * this.sin; l.z = O.z - x * this.sin + z * this.cos; l.y = l.gy; }
  release() { for (const l of this.limbs) l.on = false; }

  // ---- On the ground, on two legs, on four, or on the belly -------------------------------------------------
  ground(s, dt, low, watch) {
    // On tiptoe instead of on the belly, wherever there is room to stand
    const hush = s.sneak && s.h < 1 && this.pace < 3.6 && !s.locked && this.roofY > 1.3 && !(s.e > 3); this.sneak += ((hush ? 1 : 0) - this.sneak) * damp(9, dt); if (this.sneak < 0.004) this.sneak = 0;
    if (hush) { this.spring("low", 0, 440, 42, dt); this.low = Math.max(0, this.low); low = 0; }
    const { p, m, limbs, g, g2, g4 } = this, v = this.pace, still = v < 0.3, units = v / this.size;
    if (this.entered) this.release();
    const creep = m.creep || CREEP;
    // Down onto the hands at speed, and up again well below it, so that nobody dithers between the two.
    const tight = this.roofY < 1.12 && this.roofY > this.floor * 0.9 && v > 0.8;
    if (s.carry || s.e || s.reach || hush) this.want4 = 0; else if (v > m.from || tight) this.want4 = 1; else if (v < m.from * 0.72 || (v < 1 && !tight)) this.want4 = 0;
    this.four = this.want4 ? Math.min(1, this.four + dt * 4.6) : Math.max(0, this.four - dt * 4.2);
    const f = ease(this.four), lw = this.low, down = Math.max(f, lw), run = sat((v - 1.5) / 4), fast = sat((v - 5.6) / 2.6), move = sat(v / 0.8), up = 1 - down;
    pick(m.two, v, g2); if (f > 0) pick(m.four, v, g4);
    for (const q of FIELDS) { let n = f > 0 ? mix(g2[q], g4[q], f) : g2[q]; if (this.sneak && q[0] !== "f") n = mix(n, SNEAK[q], this.sneak); g[q] = lw > 0 ? mix(n, creep[q], lw) : n; }
    g.stride *= 1 + 0.5 * lw * sat((units - 2) / 3); const rate = units / g.stride, go = !still; this.phase = (this.phase + rate * dt) % 1; const ph = this.phase;
    // How low the roof makes us go. 1.2 is upright and 0.45 is flat on the floor.
    const C = Math.min(this.floor, Math.max(0.44, this.roofY - 0.03)), squeeze = sat((0.74 - C) / 0.26), belly = lw * squeeze;
    const bob = Math.cos((ph - g.hold / g.stride / 2) * TAU * 2), hop = 0.5 + 0.5 * Math.cos((ph - g.top) * TAU), fold = Math.cos((ph - g.gather) * TAU), sway = Math.cos((ph - g.hold / g.stride / 2) * TAU), lift = g.leap * hop * move * mix(1, sat((this.roofY - this.floor) / 0.2), lw);
    // Weight arrives late: speeding up tips you forward, stopping carries on through you.
    this.spring("lean", clamp(this.push * 0.011, -0.42, 0.3), 120 / m.mass, 15 / m.mass, dt); this.spring("tilt", clamp(-this.yawRate * v * 0.012 - this.pull * 0.001, -0.34, 0.34), 110 / m.mass, 15 / m.mass, dt);
    this.brace += (sat(-this.push / 34) * sat(v / 2.5) - this.brace) * damp(this.push < -8 ? 20 : 7, dt);
    // Upright
    p.hy = 0.47 + this.breath * 0.004 - 0.012 * move - 0.025 * run; p.pitch = 0.03 + clamp(v * 0.02, 0, 0.2) + this.lean; p.bend = 0.03 + run * 0.08; p.ear = 0.05 + run * 0.35 + fast * 0.35; p.nod = -p.pitch * 0.75;
    p.twist = Math.sin((ph - g.hold / g.stride / 2) * TAU) * mix(0.1, 0.2, run) * move * up;
    if (m.hop && f < 1) p.hy -= 0.04;
    if (this.sneak) { // shoulders round, chin out, a look to each side, and a small wobble while it keeps still
      const w = this.sneak * up, t = this.t; p.hy = mix(p.hy, 0.505 + this.breath * 0.003, w); p.hz = mix(p.hz, -0.06, w); p.pitch = mix(p.pitch, 0.26 + this.lean * 0.4, w); p.bend = mix(p.bend, 0.24, w); p.nod = mix(p.nod, -0.46, w); p.ear = mix(p.ear, 0.95, w); p.look += w * 0.32 * wave(t * 0.36) * (0.4 + 0.6 * move); p.kx = mix(p.kx, 0.2, w); if (still) p.roll += w * 0.02 * wave(t * 0.9);
    }
    // On all fours the back lies level, folds as the hind feet come through and opens as they push
    if (f > 0) {
      const arch = g.arch + g.flex * fold * move;
      p.hy = mix(p.hy, g.hy, f); p.hz = mix(p.hz, g.hz + this.brace * -0.04, f); p.pitch = mix(p.pitch, g.pitch + g.rock * Math.sin((ph - g.top) * TAU) * move + this.lean * 0.35, f);
      p.tip = f * (0.45 * g.pitch - arch * 0.9); p.bend = mix(p.bend, arch * 0.75, f); p.nod = mix(p.nod, 0.06 - g.pitch - arch * 0.75 - this.lean * 0.3, f); p.ear = mix(p.ear, 0.35 + fast * 0.7, f);
      p.ex = mix(p.ex, 0.28, f); p.ea = f; p.kx = mix(p.kx, 0.22, f);
    }
    if (lw > 0) {
      const flat = mix(1.2 + creep.pitch - CREEP.pitch, 1.46, squeeze), at = mix(0.245 + creep.hy - CREEP.hy, 0.15, squeeze), w = this.stoop = lw, arch = (creep.arch + creep.flex * fold * move) * (1 - squeeze);
      p.hy = mix(p.hy, at + Math.abs(this.slope) * 0.1 * squeeze + this.breath * 0.004, w); p.hz = mix(p.hz, mix(-0.12, -0.2, squeeze), w); p.pitch = mix(p.pitch, flat + (s.locked ? 0.06 : 0) + this.lean * 0.3, w); p.tip = mix(p.tip, 0.45 * flat * squeeze + 0.02 - arch * 0.9, w); p.bend = mix(p.bend, 0.1 + arch * 0.75, w); p.nod = mix(p.nod, 0.1 - flat - arch * 0.75, w); p.ear = mix(p.ear, 1.35, w);
      p.ex = mix(p.ex, mix(0.6, 1.6, squeeze), w); p.ea = Math.max(p.ea, w); p.kx = mix(p.kx, mix(0.6, 2, squeeze), w);
      p.twist += lw * move * Math.sin(ph * TAU) * mix(0.09, 0.2, squeeze); if (m.stalk) this.to(m.stalk, lw);
    }
    if (f > 0 && this.weary > 0.02) { const w = this.weary * f, b = this.breath; p.puff += b * 0.03 * w; p.nod += (0.1 + b * 0.05) * w; p.bend += b * 0.025 * w; p.ear += 0.25 * w; }
    p.hy += (lift - bob * g.bob) * move; p.hx = sway * g.sway * move; p.roll = this.tilt + (f + lw) * sway * g.sway * 1.6 * move;
    p.look += clamp(this.yawRate * 0.07, -0.5, 0.5) * move;
    p.hy -= this.brace * mix(0.07, 0.02, down); p.pitch -= this.brace * 0.16 * up;
    // Feet, and hands when they are down
    const sp = Math.max(0.05, units), dx = this.across / sp, dz = this.fwd / sp, q = go ? 1 : 0, reach = go ? sat(units / 0.9 + 0.25) : 0, hold = g.hold * reach, holdF = g.holdF * reach, brace = this.brace * 0.16, tz = p.hz + mix(0.09, mix(0.1, mix(0.15, -0.02, squeeze), lw), down);
    const hz = p.hz + 0.36 * Math.sin(p.pitch - this.slope) + mix(0.06, mix(0.02, 0.1, squeeze), lw); let yb = 0, yf = 0, nb = 0; // hz: where the hands belong
    for (let i = 0; i < 2; i++) {
      const l = limbs[i], sg = i ? -1 : 1, duty = clamp(hold / g.stride, 0.08, 0.72), u = (ph - (i ? g.f1 : g.f0) + 2) % 1, wide = mix(mix(0.082, 0.056, run), mix(0.088, mix(0.13, 0.2, squeeze), lw), down) * (still ? mix(1, m.wide, 0.4) : m.wide);
      const air = this.stride(l, u, duty, go, rate, sg * wide, tz + g.ahead * f + brace + (still ? sg * -0.022 * up : 0), (dx * hold) / 2, (dz * hold) / 2, g.lift, dt, limbs[1 - i], g.trail, lift * 0.75);
      // The heel comes up as the foot falls behind, which is also what lets the leg reach
      const back = p.hz + 0.07 - l.lz, fold = down ? sat((p.hy - 0.08) / 0.27) : 1, base = 0.62 * down * fold + 0.85 * this.sneak * up; p.kl = Math.max(p.kl, lw, (1 - fold) * down * 1.6 > 1 ? 1 : (1 - fold) * down * 1.6); const  r = air ? mix(l.r0 || 0, base * 0.6 - 0.12 * run * up, ease(l.k)) + Math.sin(l.k * Math.PI) * mix(0.35, 0.65 * fold, down) : base + clamp((back + p.hy - 0.47 + 0.05) * 3.2, -0.12 * run, 1.05);
      l.r = air ? r : mix(l.r, r, damp(24, dt)); const roll = l.r + l.sl * (air ? 0.4 : 1), t = roll + SOLE, len = FOOT * Math.sqrt(1 - p.toe * p.toe), [X, Y, Z, R] = LEG[i];
      p[X] = l.lx + sg * ((air ? Math.sin(l.k * Math.PI) * 0.07 * p.kl : 0) - p.toe * FOOT); p[Y] = l.ly + 0.03 + Math.sin(t) * len; p[Z] = l.lz - Math.cos(t) * len; p[R] = roll;
      const y = this.below(l, tz); yb += y / 2; nb = Math.min(nb, l.down ? l.gy - this.O.y : l.gr);
    }
    for (let i = 0; i < 2; i++) {
      const l = limbs[2 + i], sg = i ? -1 : 1, [X, Y, Z, R, F] = HAND[i];
      // Opposite arm swings with the leg while upright.
      const o = Math.sin((ph + i * 0.5 + 0.5 - g.hold / g.stride / 2 + 0.25) * TAU);
      p[X] = mix(p[X], sg * mix(0.17, 0.14, run), move); p[Y] = mix(p[Y], mix(0.58, 0.68 + o * 0.1, run), move); p[Z] = mix(p[Z], 0.04 + o * mix(0.1, 0.23, run), move) + this.brace * 0.12;
      if (this.brace > 0.02) (p[X] += sg * this.brace * 0.1), (p[Y] += this.brace * 0.1);
      if (this.sneak && up > 0.1 && !s.carry) { // paws up in front of the chest, dangling, and out to the side as the weight goes over
        const w = this.sneak * up, near = Math.sin((ph + i * 0.5) * TAU) * move; p[X] = mix(p[X], sg * (0.15 + 0.05 * near), w); p[Y] = mix(p[Y], 0.74 + 0.04 * near, w); p[Z] = mix(p[Z], 0.2 - 0.03 * near, w); p[R] = mix(p[R], 1.25, w); p[F] = mix(p[F], 0.7, w); p.ex = mix(p.ex, 1, w); p.ey = mix(p.ey, -0.35, w);
      }
      if (down > 0.35) {
        const duty = clamp(holdF / g.stride, 0.08, 0.72), u = (ph - (i ? g.f3 : g.f2) + 2) % 1, wide = mix(0.075, mix(0.1, 0.19, squeeze), lw) * m.wide, home = hz + brace * 0.7;
        const air = this.stride(l, u, duty, go, rate, sg * wide, home, (dx * holdF) / 2, (dz * holdF) / 2, g.liftF, dt, limbs[3 - i], 0, lift * 0.8), w = ease(sat((down - 0.35) / 0.5));
        const back = home - l.lz, r = air ? 0.35 + Math.sin(l.k * Math.PI) * 1.25 : clamp(0.12 + back * 2.6, 0, 1.15); l.r = mix(l.r, r, damp(30, dt)); const t = l.r + l.sl * 0.8;
        p[X] = mix(p[X], l.lx - sg * 0.1 * PALM, w); p[Y] = mix(p[Y], l.ly + 0.022 + Math.max(0, Math.sin(t)) * PALM, w); p[Z] = mix(p[Z], l.lz - Math.cos(t) * PALM, w); p[R] = t; p[F] = w;
        yf += this.below(l, home) / 2;
      } else l.on = false;
    }
    // Hips and shoulders follow the ground under their own feet.
    const kd = damp(14, dt), rise = down > 0.35 ? Math.atan2(yf - yb, Math.max(0.2, hz - tz)) : 0; this.slope += (clamp(rise, -0.7, 0.7) * down - this.slope) * kd; this.flat += (mix(nb * 0.8, yb, down) - this.flat) * kd;
    p.pitch -= this.slope; p.nod += this.slope * 0.75; p.hy += this.flat;
    // A hand on the ground that the arm cannot quite reach brings the chest down to it.
    const want = down > 0.9 ? Math.max(this.limbs[2].down ? this.rig.over[2] : 0, this.limbs[3].down ? this.rig.over[3] : 0) : 0; this.dip = clamp(this.dip + (want > 0 ? want * 22 : -this.dip * 1.5) * dt, 0, 0.12) * down; p.pitch += this.dip * 2.4 * (1 - lw * 0.5); p.nod -= this.dip * 2.2; p.hy -= this.dip * 0.4;
    if (this.col && down < 0.1 && !s.carry && !this.asleep) this.feel(s, dt); else for (const q of this.palms) q.w = 0;
    if (lw > 0) p.ko = Math.max(p.ko, 0.8 * lw);
    this.under(low);
    this.leisure(s, dt, low || hush, v);
    this.balance(s, dt, low, v);
    if (this.thud > 0.03) { // A hard landing goes right down onto the hands
      const w = ease(sat(this.thud * 1.3)) * up; p.hy = mix(p.hy, 0.27, w); p.hz -= 0.08 * w; p.pitch = mix(p.pitch, 0.86, w); p.nod -= 0.5 * w; for (let i = 0; i < 2; i++) { const [X, Y, Z, R, F] = HAND[i]; p[X] = mix(p[X], (i ? -1 : 1) * 0.15, w); p[Y] = mix(p[Y], i ? 0.05 : 0.28, w); p[Z] = mix(p[Z], 0.24, w); p[F] = mix(p[F], i ? 1 : 0, w); }
    }
    // Weight shifts and small glances so standing still is not frozen.
    if (move < 1 && !this.asleep) { const q = (1 - move) * (1 - this.rest.sleep), t = this.t; p.hx += Math.sin(t * 0.6) * 0.014 * q * up; p.look += Math.sin(t * 0.37) * Math.max(0, Math.sin(t * 0.23)) * 0.7 * q * (1 - lw * 0.6); if (m.sniff) p.nod += m.sniff * Math.sin(t * 38) * sat(Math.sin(t * 0.9) * 3 - 1) * q; }
    if (this.weary > 0.05) (p.ear += this.weary * 0.6), (p.nod += 0.12 * this.weary * up), (p.pitch += (0.1 + this.breath * 0.012) * this.weary * up);
  }
  // Stoop under anything lower than your head
  under(low) {
    const p = this.p, top = p.hy + 0.14 * Math.cos(p.pitch * 0.55 + p.tip) + 0.15 * Math.cos(p.pitch + p.bend * 0.5) + 0.21 * Math.cos(p.pitch + p.bend) + 0.2, C = Math.max(0.46, this.roofY - 0.04);
    if (top <= C || low) return; const w = sat((top - C) / Math.max(0.05, top - 0.5));
    p.hy = mix(p.hy, Math.min(p.hy, 0.24), w); p.hz = mix(p.hz, -0.16, w); const was = p.pitch; p.pitch = mix(p.pitch, 1.2, w); p.nod -= (p.pitch - was) * 0.95;
  }
  // Lean into a wall with both hands, or trail a palm along one beside you.
  feel(s, dt) {
    const { O, sin, cos, p } = this, f = this.ray(O.x, O.y + 0.78, O.z, sin, 0, cos, 0.62), front = !!f && Math.abs(f.ny) < 0.6;
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, t = this.palms[i], dx = front ? sin : sg * cos * 0.93 + sin * 0.36, dz = front ? cos : -sg * sin * 0.93 + cos * 0.36, ox = front ? O.x + cos * sg * 0.12 : O.x, oz = front ? O.z - sin * sg * 0.12 : O.z;
      const h = this.ray(ox, O.y + 0.82, oz, dx, 0, dz, front ? 0.62 : 0.56), good = h && Math.abs(h.ny) < 0.6;
      if (good) {
        // Hold the same point until the arm runs out, then reach for the next.
        if (t.w < 0.05 || Math.hypot(t.x - h.x, t.y - h.y, t.z - h.z) > 0.24) (t.gx = h.x + h.nx * 0.035), (t.gy = h.y + 0.03 * sg), (t.gz = h.z + h.nz * 0.035);
        const k = t.w < 0.05 ? 1 : damp(16, dt); t.x += (t.gx - t.x) * k; t.y += (t.gy - t.y) * k; t.z += (t.gz - t.z) * k;
      }
      t.w += ((good ? 1 : 0) - t.w) * damp(good ? 9 : 7, dt); if (t.w < 0.02) continue;
      const at = this.local(t.x, t.y, t.z), [X, Y, Z] = HAND[i], w = ease(sat(t.w)); p[X] = mix(p[X], at[0], w); p[Y] = mix(p[Y], at[1], w); p[Z] = mix(p[Z], at[2], w); p.ex = mix(p.ex, 0.6, w); p.ey = mix(p.ey, -0.9, w); p.ez = mix(p.ez, -0.5, w); if (!front) p.look += sg * 0.12 * w;
    }
  }
  // ---- Standing about: by the fire, saying hello, getting your breath, washing, sitting, sleeping ----------
  leisure(s, dt, low, v) {
    const { p, m, rest, t } = this, told = s.e || 0, busy = low || s.carry || s.reach || s.locked || told, calm = v < 0.15 && Math.abs(this.yawRate) < 0.4 && !busy;
    if (calm) this.still += dt; else { if (rest.sleep > 0.5 && !told) this.wake = 1; this.still = 0; }
    const n = this.still, doze = n > 40 && this.nap, turn = Math.floor(n / 9) % 3, now = n % 9; this.stirred = told === 5 ? 1 : this.stirred * Math.exp(-7 * dt); this.stir = this.stirred > 0.01 ? this.stir + dt : 0;
    const aim = (k, on, up = 4, dn = 5) => { rest[k] += ((on ? 1 : 0) - rest[k]) * damp(on ? up : dn, dt); if (!on && rest[k] < 0.003) rest[k] = 0; };
    aim("pant", !busy && this.weary > (rest.pant > 0.5 ? 0.3 : 0.55) && (v < 0.4 || (this.push < -6 && v < 5)), 9, 3); const spent = rest.pant > 0.2;
    aim("sleep", told === 4 || told === 5 || (doze && !told), told ? 3.2 : 1.5, 3.4); aim("bleary", told === 6, 2.6, 4);
    aim("sit", told === 1 || (!told && n > (this.seated ? 17.2 : 18.3) && !doze), told ? 7 : 2.4, 6); aim("stretch", (!spent && n > 9 && n < 20 && turn === 1 && now < 3.2) || this.wake > 0.35, 5, 5); aim("groom", !spent && ((n > 13.5 && n < 18.5) || (n > 26 && n < 38 && now > 2 && now < 7)), 4, 5);
    aim("fidget", !spent && n > this.when && n < this.when + 2.7, 4.5, 4);
    this.wake = Math.max(0, this.wake - dt * (v > 1 ? 2.4 : 0.9));
    this.settle(Math.max(rest.sleep, rest.sit, rest.bleary), dt);
    this.asleep = rest.sleep > 0.7 && told !== 5 && told !== 6 && !(!told && !doze);
    const e = (k) => ease(sat(rest[k]));
    this.to(m.pant, e("pant")); if (rest.pant > 0.01) (p.hy += this.breath * 0.007 * rest.pant), (p.bend += this.breath * 0.03 * rest.pant);
    this.to(m.sit, e("sit")); this.to(m.stretch, e("stretch") * (1 - sat(v / 2)) * (1 - e("sit"))); if (m.fidget) this.to(m.fidget, e("fidget")); this.wash(e("groom"), e("sit"));
    this.to(m.sleep, e("sleep"));
    if (rest.sleep > 0.01) { const w = e("sleep"), b = this.breath; p.puff += (0.045 + (told === 4 ? 0.06 : 0.03) * b) * w * Math.min(1.4, m.mass); p.hy += 0.006 * b * w; p.nod += (m.sleep === MOVES.Bear.sleep ? -0.05 : 0.02) * b * w; p.ear += 0.05 * b * w; p.h0y += 0.02 * b * w * (p.h0y > 0.2 ? 1 : 0); }
    if (this.stir > 0 && m.stir) { // Heaves its shoulders up, swings right over to one side, then half way back, and the head comes up to look
      const q = this.stir, W = this.stirred, w = ease(sat((q - 0.12) / 0.75)) * W, over = (ease(sat((q - 0.3) / 0.7)) - 0.55 * ease(sat((q - 1.45) / 0.7))) * W; this.to(m.stir, w);
      p.spin += over * 0.95; p.roll += over * 0.2; p.look += w * (0.55 * wave((q - 0.6) * 0.42)); p.nod += 0.05 * wave(q * 1.9) * w; p.ear += 0.4 * wave(q * 5.5) * sat(q * 4) * sat((2 - q) * 2) * W; p.lid = mix(p.lid, 0.45, w);
    } else if (this.stir > 0) { // Twitch, half roll over, and the head begins to lift
      const q = this.stir, W = this.stirred, tw = sat(q * 4) * sat((2.4 - q) * 2) * W, r = ease(sat((q - 0.45) / 0.8)) * (1 - 0.35 * ease(sat((q - 1.4) / 0.6))) * W, h = ease(sat((q - 1.2) / 0.8)) * W, back = p.pitch < 0 ? -1 : 1;
      p.nod += tw * 0.1 * wave(q * 7) - h * 0.45 * back; p.ear += tw * 0.45 * wave(q * 5.5); p.cock += tw * 0.08 * wave(q * 4); p.spin += r * 0.95; p.hx -= r * 0.08; p.hy += r * 0.05; p.look += r * 0.35; p.f0y += r * (0.12 + 0.1 * wave(q * 1.7)) * tw; p.f0x -= r * 0.12 * (back < 0 ? 1 : 0); p.f1x += r * 0.02; const rub = back < 0 ? r * tw : 0; p.h0x -= r * 0.12; p.h0y += r * 0.06 + rub * (0.2 + 0.05 * wave(q * 3)); p.h0z -= rub * 0.22; p.lid = mix(p.lid, 0.55, h); p.tail += tw * 0.2 * wave(q * 3);
    }
    this.to(m.bleary || BLEARY, e("bleary"));
    if (rest.bleary > 0.01) { const w = e("bleary"), b = (t * 0.55) % 1; p.lid = mix(p.lid, b < 0.16 ? 1 : 0.38 + 0.16 * wave(t * 0.21), w); p.look += w * (clamp(this.yawRate * 0.55, -0.95, 0.95) + 0.18 * wave(t * 0.17)); p.twist += w * clamp(this.yawRate * 0.12, -0.25, 0.25); p.nod += w * 0.06 * wave(t * 0.31); p.cock += w * 0.09 * wave(t * 0.23); p.hy += 0.006 * this.breath * w; }
    // Saying hello, and dancing
    this.fun += ((told === 2 || told === 3 ? 1 : 0) - this.fun) * damp(9, dt); if (told) this.way = told;
    if (this.fun > 0.01) {
      const q = this.fun, to = (k, v) => (p[k] = mix(p[k], v, q));
      if (this.way === 2) { to("h1x", -0.3 + Math.sin(t * 9) * 0.1); to("h1y", 1.12); to("h1z", 0.1); to("roll", 0.06); to("ear", -0.1); }
      else { const b = Math.sin(t * 7.5), c = Math.abs(Math.cos(t * 7.5)); to("hy", 0.43 + c * 0.045); to("hx", b * 0.06); to("twist", b * 0.35); to("roll", b * 0.1); to("h0x", 0.24); to("h1x", -0.24); to("h0y", 0.86 + b * 0.2); to("h1y", 0.86 - b * 0.2); to("h0z", 0.14); to("h1z", 0.14); to("f0y", 0.075 + Math.max(0, b) * 0.09); to("f1y", 0.075 + Math.max(0, -b) * 0.09); }
    }
  }

  // Toes over a drop: the arms go round, the body tips out and back, a foot comes up, and then it has its balance again.
  // Which way the drop lies is felt for with a few rays, now and then, and only by somebody who is standing still.
  balance(s, dt, low, v) {
    const { p, rest } = this, may = !low && !this.sneak && v < 0.5 && this.four < 0.1 && !s.carry && !s.e && !s.locked && !s.reach && rest.sit < 0.1 && rest.sleep < 0.1 && this.col;
    if (!may) this.edged = 0; else if ((this.edged -= dt) <= 0) {
      this.edged = 0.22; const { O, sin, cos } = this, far = 0.4 / this.size; let x = 0, z = 0, n = 0;
      for (let i = 0; i < 8; i++) { const a = i * 0.7854, dx = Math.sin(a), dz = Math.cos(a), wx = dx * cos + dz * sin, wz = dz * cos - dx * sin; if (this.ray(O.x + wx * far, O.y + 0.5, O.z + wz * far, 0, -1, 0, 0.5 + 1.7 / this.size) || this.ray(O.x, O.y + 0.5, O.z, wx, 0, wz, far)) continue; x += dx; z += dz; n++; }
      const l = Math.hypot(x, z); this.near = n > 1; if (n > 1) { if (l > 0.6) (this.ex = x / l), (this.ez = z / l); else (this.ex = 1), (this.ez = 0); } // a branch drops away on both sides: sway across it
    }
    const on = may && this.near; this.rim = on ? this.rim + dt : 0; const n = this.rim % 7.5, want = on && this.rim > 0.12 && n < 2.5 ? (this.rim < 7.5 ? 1 : 0.7) : 0;
    this.teeter += (want - this.teeter) * damp(want ? 9 : 3.2, dt); if (this.teeter < 0.01) return void (this.teeter = 0);
    const w = this.teeter, t = this.t, out = 0.16 + 0.2 * wave(t * 0.95), { ex, ez } = this;
    p.pitch += ez * out * w; p.nod -= ez * out * 0.7 * w; p.roll -= ex * out * w; p.hx += ex * out * 0.1 * w; p.hz += ez * out * 0.1 * w - ez * 0.05 * w; p.hy -= 0.03 * w; p.ear = mix(p.ear, -0.2, w); p.tail += 0.8 * w; p.wag += 0.7 * wave(t * 1.9) * w; p.ex = mix(p.ex, 0.6, w); p.ey = mix(p.ey, -0.6, w);
    for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, [X, Y, Z, , F] = HAND[i], a = t * 13 + (i ? 1.1 : 0), k = ease(sat(w)); p[X] = mix(p[X], sg * (0.33 + 0.05 * Math.cos(a)), k); p[Y] = mix(p[Y], 0.94 + 0.2 * Math.sin(a), k); p[Z] = mix(p[Z], 0.19 * Math.cos(a), k); p[F] *= 1 - k; }
    const f = ex > 0.2 ? 1 : 0, [X, Y, Z, R] = LEG[f], up = sat(Math.sin(t * 5.9)) * w; p[X] += (f ? -1 : 1) * 0.09 * up; p[Y] += 0.13 * up; p[Z] -= 0.1 * up; p[R] += 0.5 * up;
  }

  // Those who wash standing do it sitting too, once they have sat down: the arms and head do the same, as much lower as the hips are.
  wash(w, sit) {
    if (w < 0.003) return; const p = this.p, q = this.m.groom; if (this.seated || sit < 0.003) return this.to(q, w);
    const upper = (k) => k[0] === "h" && k.length === 3 || k === "nod" || k === "cock" || k === "look" || k === "lid" || k === "ear" || k === "ex" || k === "ey" || k === "ez", down = 0.47 - 0.17;
    for (const [k, v] of q.set) p[k] += (v - (k === "h0y" || k === "h1y" ? down * sit : 0) - p[k]) * w * (upper(k) ? 1 : 1 - sit);
    for (const [k, a, hz, o] of q.move) p[k] += a * wave(this.t * hz + o) * w * (upper(k) ? 1 : 1 - sit);
  }

  // Whoever sits or lies tilts with the ground under them, or a hillside would bury their head. rabbit.js turns the whole body by it.
  settle(k, dt) {
    const T = this.lie; if (k < 0.01 || !this.col) { T.x = T.z = T.y = 0; T.in = 0; return; }
    if ((T.in = (T.in || 0) - 1) < 0) { // now and then is enough: the ground does not move
      const { O, sin, cos } = this, at = (x, z) => { const h = this.ray(O.x + x * cos + z * sin, O.y + 0.7, O.z - x * sin + z * cos, 0, -1, 0, 1.4); return h ? h.y - O.y : 0; };
      T.in = 20; const f = at(0, 0.38), b = at(0, -0.38), l = at(0.3, 0), r = at(-0.3, 0); T.fx = clamp(Math.atan2(f - b, 0.76), -0.75, 0.75); T.fz = clamp(Math.atan2(l - r, 0.6), -0.75, 0.75); T.fy = clamp((f + b + l + r) / 4, -0.15, 0.2);
    }
    const w = ease(sat(k)), q = damp(12, dt); T.x += (-T.fx * w - T.x) * q; T.z += (T.fz * w - T.z) * q; T.y += (T.fy * w - T.y) * q;
  }

  // ---- In the air ------------------------------------------------------------------------------------------
  air(s, dt) {
    const p = this.p, up = sat(this.v.y / 6.5), down = sat(-this.v.y / 9), tuck = 1 - Math.max(up, down), flail = Math.sin(this.t * 9) * 0.03 * down, f = ease(this.four), lead = this.phase < 0.5 ? 0 : 1, frog = this.m.hop || 0;
    this.release(); this.low *= Math.exp(-9 * dt);
    // Stretched on the way up, tucked over the top, reaching for the ground on the way down
    p.hy = 0.49; p.pitch = 0.1 + up * 0.14 + tuck * 0.16 - down * 0.08; p.bend = 0.03 + tuck * 0.22; p.nod = -0.1 + down * 0.35 - tuck * 0.15; p.ear = mix(0.75, -0.5, down); p.roll = clamp(-this.yawRate * 0.05, -0.25, 0.25);
    for (let i = 0; i < 2; i++) {
      const [X, Y, Z, R] = LEG[i], [A, B, C] = HAND[i], front = i === lead, sg = i ? -1 : 1;
      p[X] = sg * 0.08; p[Y] = up * (front ? 0.16 : 0.09) + tuck * (front ? 0.3 : 0.24) + down * (front ? 0.1 : 0.13); p[Z] = up * (front ? 0.06 : -0.2) + tuck * (front ? 0.17 : 0.02) + down * (front ? 0.13 : -0.05); p[R] = up * (front ? 0.6 : 1.15) + tuck * (front ? 0.3 : 0.7) + down * 0.35;
      p[A] = sg * mix(0.25, 0.31, down); p[B] = mix(front ? 0.7 : 0.9, 0.96 + sg * flail, down) - tuck * 0.1; p[C] = mix(front ? -0.08 : 0.19, 0.05, down);
    }
    if (f > 0) {
      // A running leap keeps its length: hind legs trail, then the forepaws reach down for the landing.
      const climb = clamp(Math.atan2(this.v.y, Math.max(3, this.pace)), -0.8, 0.85), pitch = 1.34 - climb * 0.62, gather = tuck * 0.3, w = f, set = (k, v) => (p[k] = mix(p[k], v, w));
      set("hy", 0.44); set("hz", -0.17); set("pitch", pitch); set("tip", 0.45 * pitch - gather); set("bend", gather * 0.8); set("nod", 0.05 - pitch - gather * 0.8 + down * 0.12); set("ear", mix(0.9, 0.1, down)); set("ex", 0.3); set("ea", 1);
      for (let i = 0; i < 2; i++) {
        const [X, Y, Z, R] = LEG[i], [A, B, C, D, F] = HAND[i], sg = i ? -1 : 1, o = sg * 0.03;
        set(X, sg * (0.085 + frog * 0.05)); set(Y, up * (0.2 - frog * 0.05) + tuck * 0.24 + down * 0.16); set(Z, up * (-0.46 - frog * 0.08) + tuck * (-0.18 + o - frog * 0.2) + down * (0.02 + o)); set(R, up * 1.4 + tuck * 1.2 + down * 0.6);
        set(A, sg * 0.08); set(B, up * 0.34 + tuck * 0.3 + down * 0.13); set(C, up * (0.36 + o) + tuck * (0.36 - o) + down * (0.43 + o)); set(D, up * 1.6 + tuck * 1.3 + down * 0.5); set(F, 1);
      }
    }
    const own = f > 0.5 ? this.m.leap : this.m.jump, w = Math.abs(f - 0.5) * 2; if (own) for (let i = 0; i < 3; i++) if (own[i]) this.to(own[i], w * [up, tuck, down][i]);
    if (this.aloft > 0.7) this.four = Math.max(0, this.four - dt * 1.6);
  }

  // ---- On a wall -------------------------------------------------------------------------------------------
  climb(s, dt) {
    const { p, O, m } = this, z = this.size, uy = this.up, side = this.across, going = Math.hypot(this.v.y, this.pace), pace = Math.hypot(uy, side), go = pace > 0.35, leap = sat((going - 5) / 2), old = this.phase;
    if (this.entered) { this.release(); this.climbX = 0; this.climbY = 1; this.hung = 0; }
    this.four = 0; this.low = 0;
    if (go) { const k = damp(12, dt); this.climbX += (side / pace - this.climbX) * k; this.climbY += (uy / pace - this.climbY) * k; }
    const cx = this.climbX, cy = this.climbY, c = m.climb, quick = sat((pace - 2) / 2.4), stride = mix(c.stride + c.far * quick, 0.6, Math.abs(cx)), duty = c.far ? 0.6 - 0.08 * quick : 0.6, rate = pace / stride; this.phase = (old + rate * dt) % 1; const ph = this.phase;
    this.hung = go ? 0 : this.hung + dt;
    // Reach, then pull: the body gains on its holds in two surges a cycle, and sags between them.
    const surge = (c.heave ? Math.sin(ph * TAU + c.heave) * 0.07 : Math.sin(ph * TAU * 2) * 0.035) * sat(pace / 2), a = clamp(Math.asin(clamp(s.ny, -1, 1)), -0.9, 0.8), lean = a * 0.88, over = sat(-s.ny / 0.75), tired = Math.max(sat((0.3 - (s.stamina ?? 1)) / 0.25), s.tired ? 1 : 0), shake = tired * (0.6 + 0.4 * Math.sin(this.t * 2.3)), co = Math.cos(lean), si = Math.sin(lean);
    const about = (y, zz) => { const dy = y - HELD; this.ry = HELD + dy * co - zz * si; this.rz = dy * si + zz * co; }; // tip about the middle, to lie along the wall
    const sag = over * 0.02 + tired * 0.05 + (go ? 0 : 0.03 + this.breath * 0.004);
    about(0.49 + c.hips + surge - sag, 0.12 + c.hug - over * 0.02 - sag * 0.7); p.hy = this.ry; p.hz = this.rz; p.pitch = 0.26 + c.pitch + lean + sag * 0.8; p.bend = -0.02 - over * 0.12; p.nod = -0.55 - lean * 0.5 - over * 0.25 + tired * 0.3; p.look = clamp(side * 0.25, -0.6, 0.6); p.roll = clamp(side * 0.04, -0.15, 0.15) + Math.sin(ph * TAU) * 0.05 * c.roll * sat(pace); p.twist = Math.sin(ph * TAU) * 0.13 * c.roll * sat(pace); p.ear = 0.25 + tired * 0.8;
    if (shake) (p.hx += Math.sin(this.t * 47) * 0.006 * shake), (p.roll += Math.sin(this.t * 39 + 1) * 0.012 * shake);
    // Holding still: every so often a hand feels for the next hold, and the eyes go with it.
    const beat = Math.floor(this.hung / 2.6), hand = beat % 2, seek = !go && beat > 0 && this.hung % 2.6 < 1.3; if (seek) (p.look += (hand ? 0.45 : -0.45) * -1), (p.nod -= 0.18);
    // Nearly spent: a foot skids now and then and has to find its place again.
    if (tired > 0.3 && this.t - (this.slid || 0) > 1.1 / tired) { this.slid = this.t + Math.sin(this.t * 7) * 0.3; const l = this.limbs[this.t % 2 < 1 ? 0 : 1]; if (l.down) l.slip = 0.13; }
    for (let n = 0; n < 4; n++) {
      const l = this.limbs[n], i = l.i, h = l.hand, sg = i ? -1 : 1, u = (ph + (h ? i * c.hands : 0.5 - i * c.feet)) % 1, S = (stride * duty) / 2, loose = !h && over > 0.8;
      const kx = sg * (h ? c.arms : c.legs), ky = h ? 0.95 + c.reach - Math.abs(a) * 0.09 : 0.22 + c.tuck + Math.abs(a) * 0.16, wantX = kx + (go ? cx * S : 0) + (seek && h && hand === i ? sg * 0.05 : 0), wantY = ky + (go ? cy * S : 0) + (seek && h && hand === i ? 0.13 : 0);
      if (!l.on) { const f = go ? 1 - (2 * Math.min(u, duty)) / duty : 0; l.on = true; l.down = true; l.k = 1; l.slip = 0; this.hold(l, s, kx + cx * S * f, ky + cy * S * f, about); }
      if (!l.down) l.slip = 0; if (l.slip > 0) { const d = Math.min(l.slip, dt * 0.9); l.slip -= d; l.y -= d; if (l.slip <= 0) l.k = 1.01; }
      if (l.down) {
        this.local(l.x, l.y, l.z); l.lx = this.L[0]; l.ly = this.L[1]; l.lz = this.L[2]; about(ky, OFF); const e = Math.hypot(l.lx - kx, l.ly - this.ry), share = (u - duty) / (1 - duty);
        if ((go ? (u >= duty && share < 0.7) || e > S + 0.12 || this.rig.over[n] > 0.004 : e > 0.12 && this.limbs[n ^ 1].down) || (l.k > 1 && !(l.k = 1)) || (seek && h && hand === i && l.sought !== beat)) { l.down = false; l.k = 0; l.fx = l.lx; l.fy = l.ly; l.fz = l.lz; l.seen = -1; l.sought = beat; }
      }
      let lift = 0; if (!l.down) {
        const want = go && u >= duty ? (u - duty) / (1 - duty) : 1; l.k = Math.min(1, l.k + clamp(want - l.k, go ? dt : dt * 3, dt * (go ? 12 : 3.4))); const e = ease(l.k), first = l.seen < 0;
        // Look for the hold all the way there. Where the wall steps in or out, bend towards the new hold rather than jump to it, and near the end keep the one in hand.
        const { x, y, z } = l; let L = this.local(x, y, z); const X = L[0], Y = L[1], Z = L[2]; l.seen = 0; this.hold(l, s, wantX, wantY, about); L = this.local(l.x, l.y, l.z);
        if (!first && Math.hypot(X - L[0], Y - L[1], Z - L[2]) > 0.09) { if (l.k > 0.65) (l.x = x), (l.y = y), (l.z = z), (L = this.local(x, y, z)); else { const w = e / (1 - e); l.fx += (X - L[0]) * w; l.fy += (Y - L[1]) * w; l.fz += (Z - L[2]) * w; } }
        l.lx = mix(l.fx, L[0], e); l.ly = mix(l.fy, L[1], e); l.lz = mix(l.fz, L[2], e); lift = Math.sin(l.k * Math.PI) * 0.085;
        if (l.k > 0.999) { l.k = 1; l.down = true; if (go && h) this.steps++; }
      }
      const nz = -(s.nx * this.sin + s.nz * this.cos), out = 0.035 + lift;
      if (h) { const [X, Y, Z, R, F] = HAND[i]; p[X] = l.lx; p[Y] = l.ly - 0.05 + s.ny * out; p[Z] = l.lz - nz * out; p[R] = -1.4 + lift * 4; p[F] = 0.7; if (leap) (p[Y] = mix(p[Y], 1.22, leap)), (p[Z] = mix(p[Z], 0.33, leap)); }
      else { const [X, Y, Z, R] = LEG[i]; p[X] = l.lx; p[Y] = l.ly + s.ny * out - 0.03; p[Z] = l.lz - nz * (out + 0.075); p[R] = -0.95 - lean * 0.4 + lift * 5; if (leap) (p[Y] = mix(p[Y], 0.1, leap)), (p[Z] = mix(p[Z], 0.12, leap)), (p[R] = mix(p[R], 0.9, leap)); if (loose) { const w = sat((over - 0.8) * 5), k = this.spring("kick", clamp(-side * 0.12, -0.4, 0.4), 30, 2.2, dt / 2); p[X] = mix(p[X], sg * 0.08 + k, w); p[Y] = mix(p[Y], p.hy - 0.36, w); p[Z] = mix(p[Z], p.hz - 0.06 + sg * 0.04 * Math.sin(this.t * 2), w); p[R] = mix(p[R], 0.9, w); } }
    }
    p.hx += clamp((p.f0x + p.f1x) * 0.25, -0.06, 0.06); p.ex = c.elbow; p.ey = -0.7; p.ez = -0.5; p.kx = c.knee; p.kl = c.splay;
  }
  // The point on the wall for a hand or foot that belongs at x, y
  hold(l, s, x, y, about) {
    about(y, 0); const O = this.O, wx = O.x + x * this.cos + this.rz * this.sin, wz = O.z - x * this.sin + this.rz * this.cos, wy = O.y + this.ry, { nx, ny, nz } = s, h = this.ray(wx + nx * 0.2, wy + ny * 0.2, wz + nz * 0.2, -nx, -ny, -nz, 1.05), d = h ? 0 : 0.36;
    if (h) (l.x = h.x), (l.y = h.y), (l.z = h.z); else (l.x = wx - nx * d), (l.y = wy - ny * d), (l.z = wz - nz * d);
  }
  mantle(s, dt) {
    const p = this.p, m = s.mantle, z = this.size; this.reach = (this.entered ? 0 : this.reach) + dt; if (this.entered) this.release();
    const q = m ? m.t : sat(this.reach / 0.4), hump = Math.sin(q * Math.PI); let ly = mix(1.1, 0, q), lz = mix(0.5, 0, q); if (m) { const L = this.local(m.x1 / z, m.y1 / z, m.z1 / z); ly = L[1]; lz = L[2]; }
    p.hy = mix(0.45, 0.32, hump); p.pitch = mix(0.25, 0.85, hump); p.nod = -0.5; p.ear = 0.6; if (m?.vault) (p.roll = hump * 0.45), (p.hy = 0.52);
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i], h = sat(q * 2 - (i ? 0.25 : 0.75)); p[A] = sg * 0.15; p[B] = Math.min(1.24, ly + 0.04); p[C] = lz - 0.08; p[F] = 0.8; p[R] = 0.1;
      p[X] = sg * 0.1; p[Y] = mix(0.05, 0.3, Math.sin(h * Math.PI)) + (m?.vault ? 0.2 * hump : 0); p[Z] = mix(-0.08, 0.12, h); p[T] = 0.4 * (1 - h);
    }
  }
  slide() {
    const p = this.p, r = Math.sin(this.t * 31) * 0.006 * sat(this.pace / 6); this.release(); this.low = 1; this.four *= 0.9;
    p.hy = 0.16 + r; p.hz = -0.06; p.pitch = -0.62; p.bend = 0.3; p.nod = 0.4; p.ear = 0.9; p.roll = clamp(-this.yawRate * 0.07, -0.3, 0.3); p.twist = 0.15;
    // Steer with the outside foot and trail a hand on the inside
    const k = clamp(this.yawRate * 0.06, -0.14, 0.14); p.f0x = 0.09 + Math.max(0, -k); p.f0y = 0.08 + r; p.f0z = 0.32; p.f0r = -0.55; p.f1x = -0.07 - Math.max(0, k); p.f1y = 0.07 + r; p.f1z = 0.18; p.f1r = -0.1;
    p.h0x = 0.24; p.h0y = 0.055; p.h0z = -0.25; p.h0f = 0.8; p.h0r = 0.1; p.h1x = -0.27; p.h1y = 0.5 + Math.sin(this.t * 7) * 0.03; p.h1z = 0.02;
    if (this.m.skid) this.to(this.m.skid, sat((this.roofY - 0.85) / 0.25));
    if (this.roofY < 0.85) { const w = sat((0.85 - this.roofY) / 0.25); p.pitch = mix(p.pitch, -1.25, w); p.hy = mix(p.hy, 0.13, w); p.hz = mix(p.hz, 0.05, w); p.nod = mix(p.nod, 0.85, w); p.h1y = mix(p.h1y, 0.2, w); p.h1z = mix(p.h1z, -0.2, w); }
  }

  // ---- Hanging from ropes and ladders. The hands are the fixed point and the body swings from them. ----------
  zip(s, dt) {
    const { p, m } = this, vy = this.v.y, v3 = Math.hypot(this.pace, vy), old = this.phase; if (this.entered) this.steep = !!s.rope?.steep, this.release();
    this.four = 0; this.low = 0;
    if (s.rope) this.steep = !!s.rope.steep; else if (v3 > 0.4) this.steep = Math.abs(vy) > this.pace * 1.4;
    const H = m.hang, quick = sat(Math.max(v3 - 5.2, v3 / this.size - 5.4) / 2.5), units = Math.min(v3, 5.2) / this.size, haste = sat((units - 2.4) / 2.6) * 0.2, hold = (this.steep ? 0.62 : 0.6) - haste, stride = (this.steep ? 0.496 : 0.432) / hold; // in a hurry each hand is off the rope for longer, so that the arms are fewer and longer and not a blur
    this.phase = (this.phase + (units * (1 - quick) * dt) / stride) % 1; const ph = this.phase;
    if ((old < 0.5) !== (ph < 0.5) && v3 > 0.3) this.steps++;
    p.ex = 0.8; p.ey = 0.1; p.ez = -0.5;
    this.spring("swing", clamp(-this.push * 0.028, -0.75, 0.75) - this.fwd * 0.012, 13, 1.7, dt); this.spring("side", clamp(-this.pull * 0.02, -0.5, 0.5), 13, 1.8, dt); this.spring("kick", this.swing * 1.25 - this.swingV * 0.12, 60, 6, dt);
    if (this.steep) {
      const up = vy >= -0.2 ? 1 : -1, duty = hold, pull = Math.sin(ph * TAU * 2) * 0.03 * sat(units); p.hy = 0.575 + pull; p.hz = -0.16; p.pitch = 0.1; p.nod = up > 0 ? -0.35 : 0.1; p.ear = 0.3; p.roll = Math.sin(ph * TAU) * 0.05 * sat(units); p.kx = H.knee;
      const rung = s.rope?.fast ? 0.09 : 0.012;
      for (let i = 0; i < 2; i++) {
        const sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i], u = (ph + i * 0.5) % 1, w = u < duty ? 1 - u / duty : ease((u - duty) / (1 - duty)), lift = u < duty ? 0 : Math.sin(((u - duty) / (1 - duty)) * Math.PI), S = stride * duty, o = up > 0 ? w : 1 - w;
        const u2 = (ph + 0.5 + i * 0.5) % 1, w2 = u2 < duty ? 1 - u2 / duty : ease((u2 - duty) / (1 - duty)), l2 = u2 < duty ? 0 : Math.sin(((u2 - duty) / (1 - duty)) * Math.PI), o2 = up > 0 ? w2 : 1 - w2;
        p[A] = sg * (rung + lift * 0.06); p[B] = 0.72 + o * S; p[C] = 0.02 - lift * 0.05; p[F] = 0.5; p[R] = -1.2; p[X] = sg * (rung + 0.035 + l2 * 0.05); p[Y] = 0.165 + o2 * S * 0.7; p[Z] = -0.03 - l2 * 0.05; p[T] = 0.5;
      }
      return;
    }
    // Along a rope: hand over hand, legs swinging late and kicking for the next reach
    const Y0 = ROPE - 0.035, duty = hold, work = 1 - quick, S = stride * duty, a = this.swing * H.swing + Math.sin(ph * TAU * 2) * 0.07 * work * sat(units), b = this.side + Math.sin(ph * TAU) * 0.13 * H.sway * work * sat(units), hang = 0.645 + 0.035 * quick - 0.03 * Math.cos(ph * TAU * 2) * work * sat(units), rise = clamp(vy / Math.max(0.8, this.pace), -0.9, 0.9) * (this.pace > 0.5 ? 1 : 0), leg = this.kick;
    p.hy = Y0 - hang * Math.cos(a); p.hz = hang * Math.sin(a); p.hx = -hang * Math.sin(b) * 0.7; p.pitch = -a * 0.9 + 0.05; p.nod = a * 0.6 - 0.12; p.roll = b; p.twist = Math.sin(ph * TAU) * 0.3 * work * sat(units); p.ear = 0.5 + quick * 0.4; if (H.tuck) p.kx = H.knee;
    for (let i = 0; i < 2; i++) {
      const sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i], u = (ph + i * 0.5) % 1, w = u < duty ? 1 - u / duty : ease((u - duty) / (1 - duty)), hop = u < duty ? 0 : Math.sin(((u - duty) / (1 - duty)) * Math.PI) * 0.07 * work, along = mix((w - 0.5) * S * sat(units + 0.2), sg * 0.06, quick);
      p[A] = sg * 0.03; p[C] = along; p[B] = Y0 + along * rise - hop; p[F] = 0.6; p[R] = -1.35;
      const kick = Math.sin((ph + i * 0.5) * TAU) * 0.13 * H.kick * work * sat(units), c = leg * 1.2 + kick - 0.1; p[X] = sg * H.apart + p.hx - 0.06 * b; p[Y] = p.hy - 0.365 * (1 - H.tuck * 0.6) * Math.cos(c) + Math.abs(kick) * 0.25; p[Z] = p.hz + 0.37 * Math.sin(c) + H.tuck * 0.24; p[T] = 0.95;
    }
  }
  glide(s, dt) {
    const p = this.p, w = Math.sin(this.t * 3.1) * 0.03, sp = this.pace; this.release(); this.low = 0; this.four = Math.max(0, this.four - dt * 3);
    this.spring("swing", clamp(this.push * 0.012, -0.5, 0.5) + clamp(sp * 0.014, 0, 0.2), 16, 2.6, dt); this.spring("side", clamp(-this.yawRate * 0.16, -0.45, 0.45), 18, 3, dt); this.spring("kick", this.swing * 1.5, 40, 4, dt);
    const a = this.swing, Y0 = 1.2; p.hy = Y0 - 0.7 * Math.cos(a); p.hz = 0.04 - 0.7 * Math.sin(a) * 0.6; p.hx = -Math.sin(this.side) * 0.22; p.pitch = a; p.nod = -0.1 - a * 0.4; p.ear = 0.8; p.roll = this.side; p.ex = 0.8; p.ey = 0.1; p.ez = -0.5;
    for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, [A, B, C] = HAND[i], [X, Y, Z, T] = LEG[i]; p[A] = sg * 0.17; p[B] = Y0; p[C] = 0.05; p[X] = sg * 0.07 + p.hx * 1.5; p[Y] = p.hy - 0.35 + sg * w; p[Z] = p.hz - 0.13 - this.kick * 0.2 + sg * w * 2; p[T] = 0.95; }
  }
  row(s) {
    // Sitting on the thwart, leaning into each stroke. The oars are the same size for everybody.
    const p = this.p, z = this.size, a = s.stroke || 0, go = sat(this.pace / 2); this.release(); this.four = this.low = 0;
    if ((this.stroke > 3.14) !== (a > 3.14) && a > 3.14) this.steps++; this.stroke = a;
    // Where main.js puts the handles: 0.62 and a bit inboard of a pin at (0.92, 0.43, 0.3), turned by the stroke
    const { sweep, tilt, in: q } = oars(z, a, go), L = 0.62 + q, gx = 0.92 - L * Math.cos(tilt) * Math.cos(sweep), gy = (0.43 - L * Math.sin(tilt) - this.shift.y) / z, gz = (0.3 + L * Math.cos(tilt) * Math.sin(sweep)) / z - 0.06, short = Math.max(0, 1 - z);
    // Lean as far as the arms need, and small ones pull with the whole body.
    p.hy = 0.33 + short * 0.32; p.hz = -0.2 + short * 0.3; const far = (gz - 0.27 - p.hz) / 0.3, lean = clamp(far, -0.4, 0.8); p.hz += clamp((far - lean) * 0.3, 0, 0.6); p.pitch = Math.asin(lean); p.bend = 0.05; p.nod = -p.pitch * 0.75 - 0.08; p.ear = 0.35 + go * 0.2; p.ex = 0.8; p.ey = -0.5; p.ez = -0.5; p.kx = 0.3;
    for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i]; p[A] = (sg * gx) / z; p[B] = gy; p[C] = gz; p[F] = 0.6; p[R] = 0.2; p[X] = sg * 0.13; p[Y] = 0.075; p[Z] = 0.18 + short * 0.25; p[T] = -0.3; }
  }
  swim(s, dt) {
    this.stroke_(s, dt); if (!s.dive) return void (this.slant = 0);
    // Under water the whole body points the way it is going
    const p = this.p, go = sat(Math.hypot(this.pace, this.v.y) / 1.5), up = (this.slant = (this.slant || 0) + (clamp(Math.atan2(this.v.y, Math.max(this.pace, 0.4)), -0.95, 1.15) * go - (this.slant || 0)) * damp(6, dt)), a = up - (this.m.swim === "frog" ? 0.05 : 0.42) * go * sat(1 + up * 0.7), c = Math.cos(a), n = Math.sin(a), turn = (Y, Z) => { const y = p[Y] - p.hy, z = p[Z] - p.hz; p[Y] = p.hy + y * c + z * n; p[Z] = p.hz + z * c - y * n; };
    p.pitch -= a; p.nod += a * (a < 0 ? 0.1 : 0.4) + 0.12 * go; for (let i = 0; i < 2; i++) { const [, B, C, R] = HAND[i], [, Y, Z, T] = LEG[i]; turn(B, C); turn(Y, Z); p[R] -= a; p[T] -= a; }
  }
  stroke_(s, dt) {
    const p = this.p, sp = s.dive ? Math.hypot(this.pace, this.v.y) : this.pace, go = sat(sp / 1.5), frog = this.m.swim === "frog", ph = (this.phase = (this.phase + dt * (frog ? 0.62 + sp * 0.1 : (0.75 + sp * 0.3) / Math.sqrt(this.m.mass))) % 1), q = ph * TAU, deep = sat(-this.v.y); this.release(); this.four = this.low = 0;
    p.ear = 0.9; p.roll = clamp(-this.yawRate * 0.1, -0.35, 0.35); p.tail = 0.25 + go * 0.75;
    if (frog) {
      // Draw the legs up, kick, and glide on it
      const draw = ph < 0.36 ? ease(ph / 0.36) : ph < 0.52 ? 1 - ease((ph - 0.36) / 0.16) : 0, arm = ph < 0.4 ? ease(ph / 0.4) : 1 - ease((ph - 0.4) / 0.6);
      p.hy = mix(0.58, 0.77, go) + draw * 0.02; p.hz = mix(0, -0.16, go) - draw * 0.04; p.pitch = mix(0.35, 1.32, go); p.tip = p.pitch * 0.45 * go; p.nod = 0.08 - p.pitch; p.kx = 1.2; p.ex = 1; p.ey = -0.1; p.ez = -0.4;
      for (let i = 0; i < 2; i++) { const sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i]; p[X] = sg * (0.07 + draw * 0.17); p[Y] = mix(0.24 + draw * 0.12, 0.68 - draw * 0.07, go); p[Z] = mix(0.02, -0.56 + draw * 0.4, go); p[T] = 1.45 - draw * 0.9; p[A] = sg * (0.07 + Math.sin(arm * Math.PI) * 0.16 + arm * 0.05); p[B] = mix(0.8, 0.74, go); p[C] = mix(0.16, 0.44 - arm * 0.34, go); p[F] = 0.5; p[R] = 0.2; }
      return;
    }
    // Paddling: chin up, all four going, the shoulders rolling with it. Whoever hates water holds the chin higher and goes at it harder.
    const fuss = this.name === "Cat" ? 1 : 0;
    p.hy = mix(0.61, 0.735 - fuss * 0.02, go) + Math.sin(q * 2) * 0.012; p.hz = -0.12 * go; p.pitch = mix(0.25, 1.24 - fuss * 0.16, go); p.nod = mix(-0.2, -1.24 + fuss * 0.05, go); p.roll += Math.sin(q) * 0.09 * go; p.twist = Math.sin(q) * 0.12 * go; if (fuss) p.ear = 1.3;
    for (let i = 0; i < 2; i++) {
      const o = q + i * Math.PI, sg = i ? -1 : 1, [A, B, C, R, F] = HAND[i], [X, Y, Z, T] = LEG[i];
      p[A] = sg * (0.13 + Math.sin(o) * 0.03 + (1 - go) * 0.08); p[B] = mix(0.82, 0.78, go) + Math.sin(o) * 0.11 - deep * 0.05; p[C] = mix(0.16, 0.36, go) + Math.cos(o) * 0.14; p[F] = 0.5; p[R] = 0.5 - Math.sin(o) * 0.8;
      p[X] = sg * 0.085; p[Y] = mix(0.25, 0.5, go) + Math.sin(o + 2) * 0.08; p[Z] = mix(0, -0.36, go) + Math.cos(o + 2) * 0.1 * (0.5 + go * 0.5); p[T] = 0.9 + Math.sin(o + 2) * 0.3;
    }
  }

  // ---- Things done with the arms and head on top of anything else ---------------------------------------------
  upper(s, mode, dt, watch) {
    const p = this.p, free = mode !== "climb" && mode !== "mantle" && mode !== "zip";
    if (s.carry && free) { const bob = Math.sin(this.phase * TAU * 2) * 0.015; for (let i = 0; i < 2; i++) { const [A, B, C, R, F] = HAND[i]; p[A] = (i ? -1 : 1) * 0.17; p[B] = 1.11 + bob; p[C] = 0.06; p[F] = 0.4; p[R] = -1.4; } p.ear = 1.15; p.ex = 0.9; p.ey = -0.1; p.ez = -0.4; }
    // Tag: it rears up and the near arm stretches out towards whoever is close, as far as the arm goes.
    this.grasp += ((s.reach ? 1 : 0) - this.grasp) * damp(11, dt); if (s.reach) { const z = this.size, L = this.local(s.reach.x / z, s.reach.y / z, s.reach.z / z); this.gx = L[0]; this.gy = L[1]; this.gz = L[2]; }
    if (this.grasp > 0.02 && mode !== "climb" && mode !== "zip") { const i = this.gx > 0.05 ? 0 : 1, [A, B, C, , F] = HAND[i], w = ease(sat(this.grasp)), J = this.rig.sh[i], dx = this.gx - J.x, dy = this.gy - J.y, dz = this.gz - J.z, k = Math.min(1, ((ARM + FORE) * 0.96) / (Math.hypot(dx, dy, dz) || 1));
      p[A] = mix(p[A], J.x + dx * k, w); p[B] = mix(p[B], J.y + dy * k, w); p[C] = mix(p[C], J.z + dz * k, w); p[F] *= 1 - w; const tall = Math.max(0, p.pitch - 0.55) * w * sat((this.roofY - 0.85) / 0.3); p.pitch += 0.16 * w - tall; p.nod += tall * 0.9 - 0.12 * w; if (mode === "ground") p.hy += tall * 0.05; p.twist += (i ? 0.35 : -0.35) * w; }
    const near = watch === null || mode === "climb" || s.e > 3 ? 0 : wrap(watch - s.yaw); this.look += ((Math.abs(near) < 2 ? clamp(near, -0.9, 0.9) : 0) - this.look) * damp(6, dt); p.look += this.look * 0.75 * (1 - this.rest.sleep) * (1 - this.rest.groom * 0.8);
  }
  // Ears and tail swing late. Under a low roof the ears fold back instead of poking through it.
  fringe(s, dt, mode) {
    const p = this.p, E = this.ears, T = this.tail; p.ear = Math.max(p.ear, 1.45 * this.duck);
    const pull = clamp(p.ear - clamp(this.a.y, -40, 40) * 0.006, -0.9, 1.6);
    const h = this.rig.head.y, [stiff, soft] = this.m.ears || EARS, drop = this.m.flop && !this.fresh && dt > 0 ? clamp((h - (this.headY ?? h)) / dt, -3, 3) * this.m.flop : 0; this.headY = h; // the head going up leaves the ears behind
    for (let i = 0; i < 2; i++) { const o = i * 2, twitch = !this.asleep && Math.sin(this.t * 0.9 + i * 2) > 0.985 ? 0.25 : 0; E[o + 1] += ((pull + drop + twitch - E[o]) * stiff - E[o + 1] * soft) * dt; E[o] += E[o + 1] * dt; }
    const hips = p.pitch * 0.55 + p.tip, still = 1 - this.rest.sleep, going = sat(this.pace / 7), bob = this.m.bobtail, lift = (bob ? hips * 0.9 : 0) + 0.12 + going * 0.5 * still + clamp(-this.up * 0.05, -0.3, 0.6) + p.tail - this.weary * 0.15, sway = Math.sin(this.t * 1.7) * 0.16 * still + clamp(-this.yawRate * 0.08, -0.5, 0.5) + p.wag;
    if (this.fresh || T[1] === undefined) (T[1] = lift), (T[3] = sway);
    T[0] = lift * (bob ? 1 : 0.7) + Math.sin(this.t * 2.2) * 0.05 * still; T[2] = sway * 0.6; this.t1 = mix(this.t1 ?? lift, lift, damp(7, dt)); this.t3 = mix(this.t3 ?? sway, sway, damp(6, dt)); T[1] = this.t1 + Math.sin(this.t * 2.2 - 0.9) * 0.08 * still; T[3] = this.t3 * 1.35;
  }
}
