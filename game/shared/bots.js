// Computer players for Tag and Sardines. The referee gives each one a brain, which moves a real body
// through the same movement code as everybody else: they run, vault, climb what is in their way, fall and
// glide. They are told no more than a person in their place would be, until their patience runs out.
import { createBody, step, fits, DT } from "./controller.js";
import { tune } from "./cast.js";
import { outside } from "./free.js";
import { pushing } from "./things.js";
import { whoosh } from "./race.js";
const { sin, cos, atan2, hypot, abs, max, min, PI } = Math, flat = (a, b) => hypot(a.x - b.x, a.z - b.z), far = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z), wrap = (a) => atan2(sin(a), cos(a));
// Easy, normal, tricky. pace: of the usual speed. race: the same in a race, where they never lose their way. spy: seconds between looks at the trail. give: seconds of
// looking about close by before they simply know. alarm: how near a chaser may come. hides: how often a runner
// goes to ground. lunge: how often a chaser throws itself forward. hunt: when a seeker comes upon the sardine.
export const SKILLS = {
  easy: { race: 0.52, pace: 0.74, spy: 3, give: 14, alarm: 12, hides: 0.15, lunge: 0, hunt: [240, 420] },
  normal: { race: 0.7, pace: 0.89, spy: 1.5, give: 8, alarm: 19, hides: 0.4, lunge: 0.45, hunt: [130, 260] },
  tricky: { race: 0.92, pace: 1, spy: 0.6, give: 4, alarm: 26, hides: 0.55, lunge: 1, hunt: [70, 140] },
};
export const NAMES = ["Pip", "Hazel", "Moss", "Wren", "Juniper", "Sorrel", "Tansy", "Bracken"];
const TURNS = [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5, 2.2, -2.2, 3.1];

export class Brain {
  constructor(room, p, skill = "normal") { Object.assign(this, { room, p, k: SKILLS[skill] || SKILLS.normal, acc: 0, t: 0, trail: [] }); const row = p.s.mode === "row"; this.put(p.s); if (row) (this.body.mode = "row"), this.write(); }
  put(at) { this.body = createBody({ x: at.x, y: at.y, z: at.z, yaw: at.yaw || 0 }); this.goal = null; this.stuck = 0; this.markT = 0; this.mark = this.anchor = null; this.head = this.body.yaw; this.headT = 0; this.detour = 0; this.write(); }
  rnd(a, b) { return a + (b - a) * this.room.rng(); }
  // ---- Getting about --------------------------------------------------------------------------
  env() { const w = this.room.world; return { col: this.room.col, water: w.water, ropes: null, updrafts: w.updrafts, limit: w.limit, ring: this.room.phase === "tag" ? this.room.ring : null }; }
  // The best way to head for somewhere: straight, or round whatever is in between.
  steer(to) {
    const { body: s } = this, { col, world: w } = this.room, base = atan2(to.x - s.x, to.z - s.z) + (this.t < this.detour ? this.bend : 0), reach = min(2.6, max(0.8, flat(to, s))); let best = base, least = 1e9;
    for (const a of TURNS) {
      const yaw = base + a, dx = sin(yaw), dz = cos(yaw), h = col.ray(s.x, s.y + 0.6, s.z, dx, 0, dz, reach); let v = abs(a) + abs(wrap(yaw - this.head)) * 0.18;
      if (h && h.ny < 0.6) v += (reach - h.d + 0.6) * 1.1;
      const x = s.x + dx * 2.2, z = s.z + dz * 2.2, g = col.ray(x, s.y + 2, z, 0, -1, 0, 30); if (!g) v += 6; else { const drop = s.y - g.y; if (drop > 3) v += min(3, drop * 0.25); if (w.water(x, z, g.y) - g.y > 1) v += 1.1; }
      if (v < least) (least = v), (best = yaw);
    }
    return best;
  }
  drive(dt, { sprint = false, low = false } = {}) {
    const { body: s, room } = this, to = this.goal, there = !to || flat(to, s) < (to.near ?? 0.5), T = this.T, env = this.env(); let jump = false;
    if (!there && this.t > this.headT) (this.headT = this.t + 0.12), (this.head = this.steer(to));
    if (there) (this.stuck = 0), (this.mark = this.anchor = null);
    else if (this.t > this.markT) {
      // No nearer to anywhere than a moment ago: try a hop, then another way, then ask to be put on open ground
      if (this.mark && far(this.mark, s) < 1.1) { this.stuck++; jump = true; this.bend = (this.room.rng() < 0.5 ? -1 : 1) * this.rnd(0.8, 2.4); this.detour = this.t + this.rnd(0.8, 2); if (this.stuck > 5) { const at = this.p.role === "racer" ? this.onward() : !this.watched(s) && outside(room.world, env, s, this.trail); if (at) return this.put(at); this.stuck = 3; } } else { this.stuck = 0; if (s.mode === "ground") this.trail = [...this.trail.slice(-9), { x: s.x, y: s.y, z: s.z }]; }
      this.mark = { x: s.x, y: s.y, z: s.z }; this.markT = this.t + 1.4;
    }
    // Hopping at a bank they cannot get up moves them, but takes them nowhere
    if (!there && (!this.anchor || far(this.anchor, s) > 3.5)) this.anchor = { x: s.x, y: s.y, z: s.z, t: this.t };
    else if (!there && this.t - this.anchor.t > 10) { this.anchor = null; const at = this.p.role === "racer" ? this.onward() : !this.watched(s) && outside(room.world, env, s, this.trail); if (at) return this.put(at); this.bend = (this.room.rng() < 0.5 ? -1 : 1) * this.rnd(1.2, 2.6); this.detour = this.t + this.rnd(2.5, 5); }
    let wx = there ? 0 : sin(this.head), wz = there ? 0 : cos(this.head), let_go = false;
    if (s.mode === "climb") { const l = hypot(s.nx, s.nz) || 1; wx = -s.nx / l; wz = -s.nz / l; if (s.stamina < 0.12 || there) let_go = true; }
    // The leaf, for a long way down
    if (s.mode === "air" && s.vy < -9 && !s.tired && !room.col.ray(s.x, s.y, s.z, 0, -1, 0, 5)) jump = true;
    // After somebody under water, for as long as the breath lasts
    const sunk = s.mode === "swim" && to?.y != null && flat(to, s) < 14 && s.y - to.y > 0.7; let plunge = sunk && !s.dive && s.air > 0.7; const rise = !s.dive ? 0 : sunk || (to?.y != null && flat(to, s) < 14 && to.y < s.y + 0.7) ? max(-1, min(1, (to.y - s.y) * 1.5)) : 1;
    if (!there && s.mode === "ground") { const q = pushing(s, wx, wz, room.items); if (q?.kind === "door" && !q.open) room.swing(this.p, q.id, false); }
    this.acc = min(this.acc + dt, 0.2);
    while (this.acc >= DT) { this.acc -= DT; step(s, { x: wx, z: wz, f: there ? 0 : 1, r: 0, crouch: low, crouchPressed: false, dropPressed: let_go, sprint, jump: jump || s.mode === "glide", jumpPressed: jump, rise, divePressed: plunge }, DT, env, T); jump = let_go = plunge = false; }
    if (s.y < -40) this.put(room.beside(0)); else this.write();
  }
  write() { const s = this.body, p = this.p; p.moved = this.room.time; p.s = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: s.mode, h: s.h < 1 ? 0.72 : 1.25, pk: false, e: 0, vx: s.vx, vy: s.vy, vz: s.vz, nx: s.nx, ny: s.ny, nz: s.nz }; }
  // Is a person looking at this place, or could they?
  watched(q) { return this.room.humans().some((o) => far(o.s, q) < 9 || (far(o.s, q) < 90 && this.room.world.col.clear(o.s.x, o.s.y + 1, o.s.z, q.x, q.y + 0.8, q.z))); }
  dry(x, z) { const w = this.room.world, y = w.height(x, z); return y > -20 && w.water(x, z) < y + 0.3 && w.col.slope(x, z)[1] > 0.7 ? { x, y, z } : null; }

  tick(dt) {
    this.t += dt; const { room, p } = this; if (p.tucked) return; if (this.arc) return this.bound(dt);
    if (this.was !== p.role) (this.was = p.role), (this.goal = this.plan = null), (this.T = tune(p.kind, { even: room.settings.even, it: p.role === "it" })), (this.fast = p.role === "racer" ? this.k.race : this.k.pace), (this.T.run *= this.fast), (this.T.sprint *= this.fast);
    if (room.phase === "tag") return p.role === "it" ? this.chase(dt) : this.flee(dt);
    if (room.phase === "seek" && p.role === "seeker") return this.seek(dt);
    if (p.role === "racer") return room.race && !p.home ? this.race(dt) : this.idling(dt);
    this.idling(dt);
  }
  // Waiting for somebody to hide, or for the next round
  idling(dt) {
    const { room } = this; if (this.body.mode === "row") return;
    if (!this.goal && this.t > (this.idle || 0)) { this.idle = this.t + this.rnd(4, 11); const a = this.rnd(0, 6.3), d = this.rnd(3, 11), m = room.meet; this.goal = this.dry(m.x + sin(a) * d, m.z + cos(a) * d); this.till = this.t + 6; }
    if (this.goal && (flat(this.goal, this.body) < 0.6 || this.t > this.till)) this.goal = null;
    this.drive(dt);
  }
  // ---- Tag --------------------------------------------------------------------------------------
  chase(dt) {
    const { room, p, k, body: s } = this; if (p.stone > room.time) { this.goal = null; this.hunch = 0; return this.drive(dt); }
    const list = room.list("runner").sort((a, b) => far(a.s, s) - far(b.s, s)), seen = list.find((h) => far(h.s, s) < 45 && room.sees(p, h));
    if (seen) { this.hunch = 0; const d = far(seen.s, s), lead = min(0.5, d / 14); this.goal = { x: seen.s.x + (seen.s.vx || 0) * lead, z: seen.s.z + (seen.s.vz || 0) * lead, y: seen.s.y, near: 0.2 }; if (d < 3.6 && this.t > (this.lunged || 0) && s.mode === "ground") { this.lunged = this.t + 1.8; if (room.rng() < k.lunge) { const a = atan2(seen.s.x - s.x, seen.s.z - s.z); s.vx += sin(a) * 6.5; s.vz += cos(a) * 6.5; s.vy = 2.5; s.mode = "air"; s.yaw = a; p.lunge = room.time + 0.4; } } }
    else if (this.t > (this.spyT || 0) && list.length) {
      // The trail is as rough for them as it is for you. Where it goes cold they poke about.
      this.spyT = this.t + k.spy; const q = room.scent(p);
      if (!q.near) (this.hunch = 0), (this.goal = { x: q.x, z: q.z, near: 3 });
      else {
        this.hunch ||= this.t; const h = list[0].s, cave = room.world.pocket?.(h.x, h.y + 0.3, h.z), T = this.t - this.hunch;
        // Nobody is safe in a cave for ever: up it comes in the pool, as anybody would who swam in, so being seen does not matter
        if (cave && T > k.give + 7) { this.hunch = this.t; this.put({ ...cave.pool, yaw: cave.yaw + PI }); this.goal = { x: h.x, z: h.z, near: 0.2 }; }
        else if (T > k.give) this.goal = { x: h.x, z: h.z, y: h.y, near: 0.3 }; else if (!this.goal || flat(this.goal, s) < 1.6 || this.t > (this.till || 0)) { const near = [...room.world.bushes, ...room.world.spots].filter((b) => flat(b, s) < 11 && flat(b, s) > 2 && abs(b.y - s.y) < 4), b = near.length ? near[Math.floor(room.rng() * near.length)] : { x: s.x + this.rnd(-8, 8), z: s.z + this.rnd(-8, 8) }; this.goal = { x: b.x, z: b.z, near: 1 }; this.till = this.t + 4; } }
    }
    this.drive(dt, { sprint: true });
  }
  flee(dt) {
    const { room, p, k, body: s } = this, it = room.list("it")[0], ring = room.ring; if (!it) return this.drive(dt);
    const d = far(it.s, s), awake = it.stone <= room.time, tucked = this.plan === "hide" && this.goal && flat(this.goal, s) < 1; let sprint = true, low = false;
    if ((awake || it.stone - room.time < 4) && d < (tucked ? 4.5 : k.alarm)) {
      this.plan = "run";
      if (this.t > (this.thinkT || 0)) {
        this.thinkT = this.t + 0.4; let best = null, top = -1e9;
        for (let i = 0; i < 12; i++) { const a = i * 0.5236 + this.rnd(-0.2, 0.2), x = s.x + sin(a) * 9, z = s.z + cos(a) * 9, out = hypot(x - ring.x, z - ring.z) - (ring.r - 3); if (out > 0) continue; const h = room.col.ray(s.x, s.y + 0.7, s.z, sin(a), 0, cos(a), 5), v = hypot(x - it.s.x, z - it.s.z) - max(0, out + 12) * 0.35 - (h ? 5 - h.d : 0) * 1.1 - (this.dry(x, z) ? 0 : 6) + cos(a - this.head) * 1.6; if (v > top) (top = v), (best = { x, z, near: 1 }); }
        this.goal = best || { x: ring.x, z: ring.z, near: 3 };
      }
    } else {
      if (this.plan === "run" || !this.goal || (this.plan === "stroll" && flat(this.goal, s) < 1.5) || this.t > (this.till || 0)) {
        const inside = (q) => hypot(q.x - ring.x, q.z - ring.z) < ring.r - 6, w = room.world; this.plan = room.rng() < k.hides ? "hide" : "stroll"; this.till = this.t + this.rnd(9, 24); this.goal = null;
        if (this.plan === "hide") { const near = [...w.bushes, ...w.spots.filter((q) => q.statue == null && q.rock == null)].filter((q) => inside(q) && flat(q, s) < 45 && flat(q, it.s) > 16 && abs(q.y - w.height(q.x, q.z)) < 1.5), q = near[Math.floor(room.rng() * near.length)]; if (q) this.goal = { x: q.x, z: q.z, near: 0.6 }; this.till += 18; }
        for (let i = 0; i < 12 && !this.goal; i++) { this.plan = "stroll"; const a = this.rnd(0, 6.3), r = this.rnd(10, 30), q = this.dry(s.x + sin(a) * r, s.z + cos(a) * r); if (q && inside(q) && flat(q, it.s) > min(20, d)) this.goal = q; }
      }
      low = tucked; sprint = it.stone > room.time && d < 30;
    }
    this.drive(dt, { sprint, low });
  }
  // ---- The race -----------------------------------------------------------------------------------
  // The same gates in the same order as everybody else, by the plain way round. Each has good and bad days.
  race(dt) {
    const { room, p, body: s } = this, c = room.race, g = c.gates[p.leg], T = this.T; if (!g) return;
    if (this.run !== c.go) { this.run = c.go; this.way = this.foot = 0; this.leg = -1; this.up = false; Object.assign(s, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, mode: "row", oar: 0, spin: 0 }); this.wide = this.rnd(-1.2, 1.2); this.wait = this.rnd(0.1, 1.4) / this.k.race; for (const k of ["row", "swim", "glideSpeed"]) T[k] *= k === "glideSpeed" ? Math.sqrt(this.k.race) : this.k.race; }
    if (this.leg !== p.leg) (this.leg = p.leg), (this.legT = this.t), (s.stamina = s.air = 1), (s.tired = false);
    if (room.time < c.go + this.wait) return this.write();
    // Hopelessly held up: back to the last gate, like anybody else
    if (this.t - this.legT > 50) { this.legT = this.t; room.letGo(p); const q = c.gates[p.leg - 1] || c.start[0]; if (g.k !== "row") { this.put({ x: q.x, y: Math.max(room.world.height(q.x, q.z) + 0.1, room.world.water(q.x, q.z) - 0.8), z: q.z }); this.up = false; this.foot = this.nearest(c.land, q); } }
    const go = (to, more = {}) => { const a = atan2(to.x - s.x, to.z - s.z); this.push(dt, { x: sin(a), z: cos(a), f: 1, sprint: true, ...more }); };
    if (s.mode === "row") {
      if (g.k !== "row") { const a = s.yaw; room.setDown(p); Object.assign(s, { mode: "air", y: s.y + 0.4, vx: sin(a) * 6, vz: cos(a) * 6, vy: 6 }); return this.write(); }
      // Up against something: back off, and come round it
      if (this.t > (this.rowT || 0)) { this.rowT = this.t + 1.5; if (this.rowAt && flat(this.rowAt, s) < 1.2) (this.astern = this.t + 1.6), (this.wide = this.rnd(-3, 3)); this.rowAt = { x: s.x, z: s.z }; }
      if (this.t < (this.astern || 0)) { const a = s.yaw + PI + this.wide * 0.15; return this.push(dt, { x: sin(a), z: cos(a), f: 1 }); }
      while (this.way < c.row.length - 1 && flat(c.row[this.way], s) < 7) this.way++;
      const q = c.row[this.way], near = flat(q, g) < flat(s, g) || this.way < c.row.length - 1 ? q : g, a = atan2(near.x - s.x, near.z - s.z), off = flat(near, s) > 12 ? this.wide : 0;
      return go({ x: near.x + cos(a) * off, z: near.z - sin(a) * off });
    }
    if (g.k === "row") return go(g);
    if (g.k === "dive") { const d = flat(g, s), dy = g.y - 0.6 - s.y; return go(g, { plunge: s.mode === "swim" && !s.dive && d < 16, rise: s.dive ? max(-1, min(1, dy * 1.5)) : 0 }); }
    if (g.k === "shore") return go(g, { rise: 1, jump: s.mode === "swim" && this.t - this.legT > 12 && this.t % 1.5 < dt });
    const { up } = c, there = flat(up, s);
    if (g.k === "land" || g.k === "wind") {
      const q = c.land; while (this.foot < q.length - 1 && (flat(q[this.foot], s) < 2.2 || flat(q[this.foot + 1], s) < 2.2)) this.foot++;
      // Put aside by a tree or a wall: pick the path up where it is nearest
      if (this.t > (this.lookT || 0)) { this.lookT = this.t + 3; const k = this.nearest(q, s); if (abs(k - this.foot) > 8) this.foot = min(k + 2, q.length - 1); }
      const last = this.foot === q.length - 1; this.goal = last ? { ...g, near: 0.5 } : { ...q[min(q.length - 1, this.foot + 1)], near: 0.4 }; return this.drive(dt, { sprint: !last });
    }
    // Up on the wind, and then home. Whoever comes down too soon walks the rest.
    if (s.mode === "ground" && there < 14 && !this.up) { if (there > 1.6) { this.goal = { ...up, near: 0.4 }; return this.drive(dt); } return this.push(dt, { jump: true, press: true }); }
    if (!this.up && s.mode !== "ground" && there < up.r + 2) { if (s.y > up.h - 6) (this.up = true), (this.hoop = 0); const a = atan2(up.x - s.x, up.z - s.z), k = min(0.6, there * 0.3); return this.push(dt, { x: sin(a) * k, z: cos(a) * k, jump: true, drop: s.mode === "climb" }); }
    if (s.mode === "climb" && s.y > g.y + 6) return this.push(dt, { drop: true });
    if (s.mode === "glide" || s.mode === "air") {
      this.up = true; const hoop = c.rings.slice(this.hoop || 0).find((q) => (g.x - q.x) * (q.x - s.x) + (g.z - q.z) * (q.z - s.z) > 0), to = hoop || g; if (hoop && hypot(hoop.x - s.x, hoop.y - s.y, hoop.z - s.z) < hoop.r + 1) (this.hoop = c.rings.indexOf(hoop) + 1), room.rng() < this.k.race && whoosh(s);
      const d = flat(g, s); if (d < 5 && s.y > g.y + 3) return this.push(dt, { drop: s.mode === "glide" && s.y < g.y + 14, jump: s.vy < -9, press: s.vy < -14 && s.y > g.y + 6 }); // over the fire: shut the leaf
      return go(to, { jump: true, press: s.mode === "air" && s.vy < -2 });
    }
    this.goal = { x: g.x, z: g.z, near: 0.5 }; this.drive(dt, { sprint: true });
  }
  // Truly stuck on foot: the last place on the path they are known to have reached, then the next one
  onward() { const { race } = this.room, on = race && ["land", "wind"].includes(race.gates[this.p.leg]?.k), q = on ? race.land[this.foot] : null; return q && { x: q.x, y: q.y + 0.05, z: q.z, yaw: this.head }; }
  nearest(list, s) { let k = 0; list.forEach((q, i) => { if (flat(q, s) < flat(list[k], s)) k = i; }); return k; }
  // Straight on, with no thought for what is in the way
  push(dt, { x = 0, z = 0, f = 0, sprint = false, jump = false, press = false, drop = false, rise = 0, plunge = false }) {
    const s = this.body, env = this.env(); this.acc = min(this.acc + dt, 0.2);
    while (this.acc >= DT) { this.acc -= DT; step(s, { x, z, f, r: 0, sprint, crouch: false, crouchPressed: false, dropPressed: drop, jump: jump || press, jumpPressed: press, rise, divePressed: plunge }, DT, env, this.T); press = drop = plunge = false; }
    if (s.y < -40) this.put(this.room.beside(0)); else this.write();
  }
  // ---- Sardines ------------------------------------------------------------------------------------
  // From one likely place to the next, and in the end to the right one.
  seek(dt) {
    const { room, p, k, body: s } = this, h = room.list("hider").find((q) => !q.joined) || room.list("hider")[0]; if (!h) return this.drive(dt);
    this.due ??= room.time + this.rnd(...k.hunt);
    if (room.time > this.due) {
      this.late ||= room.time; this.goal = { x: h.s.x, z: h.s.z, near: 0.3 };
      const over = room.time - this.late, d = far(h.s, s);
      if (d > 1.2 && d < 26 && over > 34) { this.late = room.time; this.arc = { a: { ...s }, b: { ...h.s }, t: 0, T: 0.5 + d / 16 }; return; }
      if (d > 1.2 && over > (this.hops ? 14 : d > 60 ? 6 : 22)) { if (this.hop(h.s, this.hops ? 0 : 1)) (this.late = room.time), (this.hops = (this.hops || 0) + 1); }
    } else if (!this.goal || flat(this.goal, s) < 1.4 || this.t > this.till) {
      if (this.goal && !this.look) this.look = this.t + this.rnd(1, 2.6); // have a good look round first
      if (this.look && this.t < this.look) { this.goal = { x: s.x, z: s.z }; this.till = 0; return this.drive(dt, { low: true }); }
      this.look = 0; const c = h.rumour || room.meet, near = room.world.spots.filter((q) => flat(q, c) < (c.r || 90) && flat(q, s) > 8 && flat(q, s) < 80), q = near[Math.floor(room.rng() * near.length)] || c; this.goal = { x: q.x, z: q.z, near: 1.2 }; this.till = this.t + 22;
    }
    this.drive(dt, { sprint: true });
  }
  // Found, but out of reach, and somebody is watching: one great leap
  bound(dt) {
    const { a, b, T } = this.arc, k = min(1, (this.arc.t += dt) / T), s = this.body; s.mode = k < 1 ? "air" : "ground"; s.x = a.x + (b.x - a.x) * k; s.z = a.z + (b.z - a.z) * k; s.y = a.y + (b.y - a.y) * k + sin(k * PI) * (1.2 + T); s.vy = k < 0.5 ? 4 : -4; s.vx = (b.x - a.x) / T; s.vz = (b.z - a.z) / T; s.yaw = atan2(b.x - a.x, b.z - a.z);
    this.write(); if (k === 1) (this.arc = null), this.put({ ...b, yaw: s.yaw });
  }
  // Some places cannot be walked to by following your nose. When nobody is looking they turn up closer by, and at last right there.
  hop(to, gap) {
    const { room } = this, w = room.world; if (this.watched(this.body)) return false;
    if (gap) for (let i = 0; i < 40; i++) { const a = this.rnd(0, 6.3), d = this.rnd(5, 14), x = to.x + sin(a) * d, z = to.z + cos(a) * d, g = room.col.ray(x, to.y + 3, z, 0, -1, 0, 8); if (!g || g.back || g.ny < 0.8 || w.water(x, z, g.y) > g.y + 0.3 || !fits(room.col, x, g.y + 0.04, z, 1.25) || this.watched({ x, y: g.y, z })) continue; this.put({ x, y: g.y + 0.04, z, yaw: a + PI }); return true; }
    this.put({ ...to, yaw: this.body.yaw }); return true;
  }
}
