// The referee. One copy runs per room (in the host's browser on GitHub Pages) and is the
// only thing that decides phases, timers, readiness, visibility and tags. It has no
// network code: call join/leave/receive/tick and give it a send(id, message) function.
import { makeWorld, newSeed, stream, DISGUISES } from "./world.js";

export const TAG_RANGE = 1.75;
const SEARCH = 0.8, BOLT_TIME = 7, RECHARGE = 45, PULSE = 4, CHEST = 0.7;
export const DEFAULTS = { hide: 45, seek: 240 };

export class Room {
  constructor(send, { seed = "Amber", world, rng = Math.random } = {}) {
    this.send = send;
    this.rng = rng;
    this.players = new Map();
    this.settings = { ...DEFAULTS, seed: String(seed), stay: false };
    this.world = world || makeWorld(this.settings.seed);
    this.phase = "lobby";
    this.time = 0;
    this.ends = Infinity;
    this.round = 0;
    this.snap = 0;
    this.host = null;
  }
  all(m) {
    for (const p of this.players.values()) if (!p.bot) this.send(p.id, m);
  }
  list(role) {
    return [...this.players.values()].filter((p) => p.role === role);
  }
  roster() {
    const left = Number.isFinite(this.ends) ? Math.max(0, this.ends - this.time) : null;
    this.all({
      type: "room", phase: this.phase, left, host: this.host, settings: this.settings, round: this.round,
      players: [...this.players.values()].map(({ id, name, color, role, ready, bot, score, bolts }) => ({ id, name, color, role, ready, bot, score, bolts })),
    });
  }
  join(id, name) {
    if (this.players.size >= 8) return this.send(id, { type: "full" });
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    if (this.players.size === 0) this.host = id;
    const s = this.world.spawns[color % 8];
    this.players.set(id, {
      id, name: String(name || "Rabbit").replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16) || "Rabbit", color, score: 0, ready: false, bolts: 0, bolt: 0, charge: 0, pulse: PULSE, found: {}, cool: {}, motes: new Set(),
      role: this.phase === "seek" ? "seeker" : this.phase === "hide" ? "hider" : "free",
      s: { x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: "ground", h: 1.25 }, locked: false, disguise: null, moved: this.time,
    });
    this.send(id, { type: "welcome", id, seed: this.settings.seed, spawn: s });
    this.roster();
  }
  leave(id) {
    if (!this.players.delete(id)) return;
    if (this.phase === "hide" || this.phase === "seek") {
      if (!this.list("seeker").length) this.finish("The seeker left");
      else this.check();
    }
    this.roster();
  }
  // A different world. Everyone keeps their score and starts together in the middle of it.
  change(seed) {
    this.settings.seed = String(seed).slice(0, 24);
    this.world = makeWorld(this.settings.seed);
    this.lobby();
    this.all({ type: "world", seed: this.settings.seed });
    for (const q of this.players.values()) (q.s = { ...q.s, ...this.world.spawns[q.color % 8] }), q.motes.clear();
  }
  // Every level is a new world, unless the host chose to stay or asked for this one.
  next() {
    if (this.settings.stay || !this.played) return;
    this.change(newSeed(this.rng));
  }
  start() {
    this.next();
    this.played = true;
    const humans = [...this.players.values()].filter((p) => !p.bot);
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    this.round++;
    // Whoever has waited longest seeks next.
    const seeker = [...humans].sort((a, b) => (a.sought || 0) - (b.sought || 0))[0];
    seeker.sought = this.round;
    this.phase = "hide";
    this.ends = this.time + this.settings.hide;
    humans.forEach((p, i) => {
      const s = this.world.spawns[i % 8];
      Object.assign(p, { role: p === seeker ? "seeker" : "hider", ready: false, locked: false, disguise: null, bolts: 1, bolt: 0, charge: 0, pulse: 1.5, found: {}, motes: new Set(), cool: {}, hidden: 0, foundBy: null, moved: this.time, s: { ...p.s, ...s, mode: "ground", h: 1.25 } });
    });
    if (humans.length === 1) {
      // Alone: search for still rabbits tucked into this seed's own hiding places.
      const r = stream(this.settings.seed, "practice", this.round, this.rng()), spots = this.world.spots.filter((s) => s.kind !== "water");
      ["Clover", "Bramble", "Fern"].forEach((name, i) => {
        const s = spots.splice(r.int(spots.length), 1)[0];
        this.players.set("bot" + i, { id: "bot" + i, bot: true, name, color: 5 + i, role: "hider", ready: true, locked: true, motes: new Set(), bolts: 0, bolt: 0, cool: {}, score: 0, disguise: s.low || s.kind === "bush" ? null : r.pick([null, "pot", "barrel"]), s: { x: s.x, y: s.y, z: s.z, yaw: r.next() * 6, mode: "ground", h: 0.72 } });
      });
      this.ends = this.time + 3;
    }
    this.all({ type: "start", spawns: Object.fromEntries(humans.map((p, i) => [p.id, this.world.spawns[i % 8]])) });
    this.roster();
  }
  release() {
    this.phase = "seek";
    this.ends = this.settings.seek ? this.time + this.settings.seek : Infinity;
    for (const p of this.list("hider")) {
      if (p.locked) continue;
      p.ready = true;
      if (p.s.mode !== "climb") p.s.h = 0.72;
      p.disguise = p.s.mode === "climb" || this.covered(p.s) ? null : DISGUISES[Math.floor(this.rng() * DISGUISES.length)];
      this.lock(p);
    }
    this.all({ type: "event", kind: "release" });
    this.roster();
  }
  finish(why) {
    this.phase = "results";
    this.ends = this.time + 14;
    for (const p of this.list("hider")) p.score += 3;
    this.all({ type: "results", why, players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, foundBy: p.foundBy, lasted: Math.round(p.hidden || 0), x: p.s.x, y: p.s.y, z: p.s.z })) });
    this.roster();
  }
  lobby() {
    this.played = false;
    this.phase = "lobby";
    this.ends = Infinity;
    for (const p of [...this.players.values()]) {
      if (p.bot) this.players.delete(p.id);
      else Object.assign(p, { role: "free", locked: false, disguise: null, ready: false });
    }
    this.all({ type: "unlock" });
    this.roster();
  }
  check() {
    if (this.phase === "hide") {
      const h = this.list("hider");
      if (h.length && h.every((p) => p.ready)) this.release();
      else if (!h.length) this.finish("Everyone left");
    } else if (this.phase === "seek" && !this.list("hider").length) this.finish("Every rabbit was found");
  }
  // Can this seeker know where that hider is? If not, the position is never sent.
  sees(seeker, h) {
    const a = seeker.s, b = h.s, d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (d < 3) return true;
    if (h.locked && !h.disguise && b.h < 1 && d > 5 && this.world.bushes.some((q) => Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z) < q.r)) return false;
    // From the head and from a raised camera, to the feet, chest and ears.
    for (const up of [1.05, 2.2]) for (const to of [0.25, CHEST, b.h])
      if (this.world.col.clear(a.x, a.y + up, a.z, b.x, b.y + to, b.z)) return true;
    return false;
  }
  receive(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== "object") return;
    if (m.type === "state") return this.state(p, m.s);
    if (m.type === "start" && id === this.host && (this.phase === "lobby" || this.phase === "results")) return this.start();
    if (m.type === "stop" && id === this.host) return this.lobby();
    if (m.type === "settings" && id === this.host && (this.phase === "lobby" || this.phase === "results")) {
      const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
      this.settings.hide = num(m.hide, 10, 300, this.settings.hide);
      this.settings.seek = m.seek === 0 ? 0 : num(m.seek, 60, 3600, this.settings.seek);
      if (typeof m.stay === "boolean") this.settings.stay = m.stay;
      if (m.seed && String(m.seed).slice(0, 24) !== this.settings.seed) this.change(m.seed);
      return this.roster();
    }
    const cool = (k, s) => {
      if ((p.cool[k] || 0) > this.time) return false;
      p.cool[k] = this.time + s;
      return true;
    };
    if (p.role === "hider") {
      if (m.type === "ready" && !p.locked) {
        p.ready = p.locked = true;
        p.bolt = 0;
        // Tucked under or inside something, you curl up. Out in the open, you become part of it.
        const grip = p.s.mode === "climb", cover = grip || this.covered(p.s);
        p.disguise = DISGUISES.includes(m.disguise) ? m.disguise : cover ? null : DISGUISES[Math.floor(this.rng() * DISGUISES.length)];
        if (!grip) p.s.h = 0.72;
        this.lock(p);
        this.roster();
        this.check();
      } else if (m.type === "unready" && this.phase === "hide" && p.locked) {
        p.ready = p.locked = false;
        p.disguise = null;
        this.send(id, { type: "unlock" });
        this.roster();
      } else if (m.type === "bolt" && this.phase === "seek" && p.locked && p.bolts > 0) {
        p.bolts--;
        p.locked = false;
        p.disguise = null;
        p.bolt = this.time + BOLT_TIME;
        this.send(id, { type: "unlock", bolt: BOLT_TIME });
        this.ping("bolt", p.s, id);
        this.roster();
      } else if (m.type === "hint" && this.phase === "seek" && cool("hint", 25)) {
        // Telling the truth is a risk, so it pays for an escape.
        p.bolts = Math.min(3, p.bolts + 1);
        this.ping("hint", p.s, id);
        this.roster();
      }
    }
  }
  lock(p) {
    p.locked = true;
    this.send(p.id, { type: "lock", x: p.s.x, y: p.s.y, z: p.s.z, low: p.s.h < 1, disguise: p.disguise });
  }
  covered(s) {
    return this.world.bushes.some((q) => Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) < q.r) || !!this.world.col.ray(s.x, s.y + 0.5, s.z, 0, 1, 0, 2.4);
  }
  // Being there is enough. A rabbit in the open is caught on contact; one that is curled up
  // or disguised has to be searched for, so a careless seeker can still run straight past.
  reach(p, dt) {
    for (const h of this.list("hider")) {
      const d = Math.hypot(h.s.x - p.s.x, h.s.y - p.s.y, h.s.z - p.s.z), hidden = h.locked && (h.disguise || h.s.h < 1);
      // Never through a wall, floor or tree: the seeker has to solve the route.
      const near = d < TAG_RANGE && [0.35, CHEST].some((t) => this.world.col.clear(p.s.x, p.s.y + Math.min(CHEST, p.s.h - 0.2), p.s.z, h.s.x, h.s.y + Math.min(t, h.s.h - 0.15), h.s.z));
      p.found[h.id] = near ? (p.found[h.id] || 0) + dt : 0;
      if (near && p.found[h.id] >= (hidden ? SEARCH : 0.08)) this.tag(p, h);
    }
  }
  tag(p, h) {
    p.score += 2;
    h.foundBy = p.name;
    h.locked = false;
    h.disguise = null;
    h.role = h.bot ? "found" : "seeker";
    h.found = {};
    h.pulse = PULSE;
    this.all({ type: "event", kind: "found", id: h.id, by: p.id, name: h.name, x: h.s.x, y: h.s.y, z: h.s.z });
    if (!h.bot) this.send(h.id, { type: "unlock" });
    this.roster();
    this.check();
  }
  nearest(p) {
    const d = (h) => Math.hypot(h.s.x - p.s.x, h.s.y - p.s.y, h.s.z - p.s.z);
    return this.list("hider").map((h) => [d(h), h]).sort((a, b) => a[0] - b[0])[0];
  }
  // The wisp warms as you get closer. It never says where, only how warm.
  sense(p) {
    const n = this.nearest(p);
    if (!n) return;
    const [d, h] = n, dy = h.s.y - p.s.y;
    this.send(p.id, { type: "event", kind: "sense", heat: d < 7 ? 3 : d < 15 ? 2 : d < 28 ? 1 : 0, high: d < 15 ? (dy > 2.5 ? 1 : dy < -2.5 ? -1 : 0) : 0 });
  }
  // Golden motes sit in out-of-the-way places. They buy a hider another dash, and turn a
  // seeker's wisp towards the nearest rabbit for a moment.
  gather(p) {
    this.world.motes.forEach((m, i) => {
      if (p.motes.has(i) || Math.hypot(m.x - p.s.x, m.y - p.s.y - 0.6, m.z - p.s.z) > 1.3) return;
      p.motes.add(i);
      const e = { type: "event", kind: "mote", i, n: p.motes.size, of: this.world.motes.length };
      if (p.role === "hider") p.bolts = Math.min(3, p.bolts + 1);
      const near = p.role === "seeker" && this.phase === "seek" && this.nearest(p);
      if (near) {
        const [d, h] = near, l = d || 1;
        e.way = [h.s.x - p.s.x, h.s.y - p.s.y, h.s.z - p.s.z].map((v) => Math.round((v / l) * 10) / 10);
      }
      this.send(p.id, e);
      this.roster();
    });
  }
  ping(kind, at, from) {
    this.all({ type: "event", kind, from, x: at.x, y: at.y, z: at.z });
  }
  state(p, s) {
    if (!s || ![s.x, s.y, s.z, s.yaw].every(Number.isFinite) || p.locked) return;
    if (p.role === "seeker" && this.phase === "hide") return;
    const dt = this.time - p.moved, d = Math.hypot(s.x - p.s.x, s.y - p.s.y, s.z - p.s.z);
    if (d > 3 + 36 * dt && this.phase !== "lobby") return;
    p.moved = this.time;
    p.s = {
      x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: String(s.mode).slice(0, 8), h: s.h < 1 ? 0.72 : 1.25,
      vx: +s.vx || 0, vy: +s.vy || 0, vz: +s.vz || 0, nx: +s.nx || 0, ny: +s.ny || 0, nz: +s.nz || 0,
    };
  }
  tick(dt) {
    this.time += dt;
    if (this.time >= this.ends) {
      if (this.phase === "hide") this.release();
      else if (this.phase === "seek") this.finish("Time ran out");
      else if (this.phase === "results") {
        const again = this.played;
        this.lobby();
        this.played = again;
        this.next();
      }
    }
    if (this.phase === "seek")
      for (const p of this.list("hider")) {
        p.hidden = (p.hidden || 0) + dt;
        if (p.bolt && this.time > p.bolt) {
          p.bolt = 0;
          const grip = p.s.mode === "climb";
          p.disguise = grip || this.covered(p.s) ? null : DISGUISES[Math.floor(this.rng() * DISGUISES.length)];
          if (!grip) p.s.h = 0.72;
          this.lock(p);
        }
        if (p.locked && !p.bot && p.bolts < 2 && (p.charge += dt) > RECHARGE) (p.charge = 0), p.bolts++, this.roster();
      }
    if (this.phase === "seek") for (const p of this.list("seeker")) {
      this.reach(p, dt);
      if (this.phase !== "seek") break;
      if ((p.pulse -= dt) <= 0) (p.pulse = PULSE), this.sense(p);
    }
    for (const p of this.players.values()) if (!p.bot && !p.locked) this.gather(p);
    this.snap -= dt;
    if (this.snap > 0) return;
    this.snap = Math.max(0, this.snap + 0.05); // keep an even 20 a second
    for (const me of this.players.values()) {
      if (me.bot) continue;
      const seen = [];
      for (const p of this.players.values()) {
        if (p === me || p.role === "found") continue;
        const guarded = p.role === "hider" && me.role === "seeker";
        if (guarded && (this.phase === "hide" || (this.phase === "seek" && !this.sees(me, p)))) continue;
        seen.push({ id: p.id, d: p.disguise, l: p.locked, ...p.s });
      }
      this.send(me.id, { type: "snap", t: this.time, p: seen });
    }
  }
}
