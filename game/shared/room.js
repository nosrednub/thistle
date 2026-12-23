// The referee. One copy runs per room (in the host's browser on GitHub Pages) and is the
// only thing that decides phases, timers, what is carried, lanterns, visibility and tags.
// It has no network code: call join/leave/receive/tick and give it a send(id, message).
import { makeWorld, newSeed, stream, lodge } from "./world.js";

export const TAG_RANGE = 1.75, KINDLE = 3, LAMP_RANGE = 1.8, LIFT_RANGE = 1.7;
const SEARCH = 0.8, PULSE = 4, CHEST = 0.7, SMOKE = 6, PRINTS = 45;
export const DEFAULTS = { hide: 30, seek: 240 };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// The thing you would pick up from here. The page uses the same rule to offer it.
export function within(s, items) {
  let best = LIFT_RANGE, it = null;
  for (const q of items) {
    if (q.by != null || q.gone || Math.abs(q.y - s.y) > 1.6) continue;
    const d = flat(q, s) - 0.35 * Math.max(0, ((q.x - s.x) * Math.sin(s.yaw) + (q.z - s.z) * Math.cos(s.yaw)) / (flat(q, s) || 1));
    if (d < best) (best = d), (it = q);
  }
  return it;
}

export class Room {
  // daily: the same three rabbits in the same places for everyone, every time.
  constructor(send, { seed = "Amber", world, rng = Math.random, daily = false } = {}) {
    this.send = send;
    this.rng = rng;
    this.daily = daily;
    this.players = new Map();
    this.settings = { ...DEFAULTS, seed: String(seed), stay: daily };
    this.enter(world || makeWorld(this.settings.seed));
    this.phase = "lobby";
    this.time = 0;
    this.ends = Infinity;
    this.round = 0;
    this.snap = this.slow = 0;
    this.host = null;
  }
  enter(world) {
    this.world = world;
    this.lamps = [];
    this.goal = 0;
    this.tidy();
  }
  // Everything loose goes back where the world put it.
  tidy() {
    this.col = this.world.col.fork();
    this.items = this.world.items.map((q) => ({ ...q, by: null, flat: false }));
    for (const q of this.items) lodge(this.col, q);
    this.prints = [];
    this.smokes = [];
    this.caps = this.world.puffcaps.map(() => 0);
    for (const p of this.players.values()) (p.item = null), (p.tucked = false);
    this.settle(true);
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
      type: "room", phase: this.phase, left, host: this.host, settings: this.settings, round: this.round, goal: this.goal, lamps: this.lamps.map((l) => [l.i, l.lit ? 1 : 0]),
      players: [...this.players.values()].map(({ id, name, color, look, role, tucked, bot, score }) => ({ id, name, color, look, role, ready: this.phase === "hide" && tucked, bot, score })),
    });
  }
  // Others are told a thing is gone, never who has it.
  show(q) {
    const { id, kind, x, y, z, yaw, flat } = q;
    return q.by == null ? { id, kind, x, y, z, yaw, flat } : { id, kind, gone: true };
  }
  loose(...list) {
    this.all({ type: "items", items: list.map((q) => this.show(q)) });
  }
  you(p) {
    if (!p.bot) this.send(p.id, { type: "you", kind: p.item == null ? null : this.items[p.item].kind, tucked: p.tucked, acorns: p.acorns, x: p.s.x, y: p.s.y, z: p.s.z });
  }
  join(id, name, look = 0) {
    if (this.players.size >= 8) return this.send(id, { type: "full" });
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    if (this.players.size === 0) this.host = id;
    const s = this.world.spawns[color % 8];
    this.players.set(id, {
      id, name: String(name || "Rabbit").replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16) || "Rabbit", color, look: Math.min(9, Math.max(0, look | 0)), score: 0,
      ...this.fresh(), role: this.phase === "seek" ? "seeker" : this.phase === "hide" ? "hider" : "free",
      s: { x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: "ground", h: 1.25 },
    });
    this.send(id, { type: "welcome", id, seed: this.settings.seed, spawn: s });
    this.send(id, { type: "items", all: true, items: this.items.map((q) => this.show(q)) });
    this.you(this.players.get(id));
    this.roster();
  }
  fresh() {
    return { item: null, tucked: false, acorns: this.world.twist === "Full pockets" ? 6 : 3, pulse: 1.5, found: {}, cool: {}, motes: new Set(), hidden: 0, kindle: 0, lit: 0, foundBy: null, moved: this.time };
  }
  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.letGo(p);
    this.players.delete(id);
    if (this.phase === "hide" || this.phase === "seek") {
      if (!this.list("seeker").length) this.finish("The seeker left");
      else if (!this.list("hider").length) this.finish(this.phase === "hide" ? "Everyone left" : "Every rabbit was found", "seekers");
    }
    this.roster();
  }
  // A different world. Everyone keeps their score and starts together in the middle of it.
  change(seed) {
    this.settings.seed = String(seed).slice(0, 24);
    this.enter(makeWorld(this.settings.seed));
    this.lobby();
    this.all({ type: "world", seed: this.settings.seed });
    for (const q of this.players.values()) (q.s = { ...q.s, ...this.world.spawns[q.color % 8] }), q.motes.clear();
    this.loose(...this.items);
  }
  // Every level is a new world, unless the host chose to stay or asked for this one.
  next() {
    if (this.settings.stay || !this.played) return;
    this.change(newSeed(this.rng));
  }
  start() {
    this.next();
    this.played = true;
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const humans = [...this.players.values()];
    this.round++;
    this.tidy();
    // Whoever has waited longest seeks next.
    const seeker = [...humans].sort((a, b) => (a.sought || 0) - (b.sought || 0))[0];
    seeker.sought = this.round;
    this.phase = "hide";
    this.ends = this.time + this.settings.hide;
    humans.forEach((p, i) => Object.assign(p, this.fresh(), { role: p === seeker ? "seeker" : "hider", s: { ...p.s, ...this.world.spawns[i % 8], mode: "ground", h: 1.25 } }));
    // Hiders win by lighting some of the lanterns, so there is always somewhere to be.
    const hiders = humans.length - 1;
    const all = this.world.lanterns.length;
    this.goal = hiders ? Math.min(6, 2 + hiders, all) : 0;
    this.lamps = hiders ? Array.from({ length: Math.min(all, this.goal + 2) }, (_, k) => ({ i: (k + this.round * 3) % all, lit: false })).map((l) => ({ ...this.world.lanterns[l.i], ...l })) : [];
    if (!hiders) this.practice();
    this.tape = { who: [...this.players.values()].map(({ id, name, color }) => ({ id, name, color })), f: [], ev: [], t0: this.time };
    this.all({ type: "start", spawns: Object.fromEntries(humans.map((p, i) => [p.id, this.world.spawns[i % 8]])) });
    this.loose(...this.items);
    humans.forEach((p) => this.you(p));
    this.roster();
  }
  // Alone: search for still rabbits, tucked into hiding places or under loose things.
  practice() {
    const r = this.daily ? stream(this.settings.seed, "daily") : stream(this.settings.seed, "practice", this.round, this.rng()), spots = this.world.spots.filter((s) => s.kind !== "water"), under = this.items.filter((q) => q.kind !== "bough" && flat(q, { x: 0, z: 0 }) > 9);
    ["Clover", "Bramble", "Fern"].forEach((name, i) => {
      const q = i && under.length && r.next() < 0.6 ? under.splice(r.int(under.length), 1)[0] : null, s = q || spots.splice(r.int(spots.length), 1)[0], id = "bot" + i;
      this.players.set(id, { ...this.fresh(), id, bot: true, name, color: 5 + i, look: 0, role: "hider", tucked: true, score: 0, s: { x: s.x, y: s.y, z: s.z, yaw: q ? q.yaw : r.next() * 6, mode: "ground", h: 0.72 } });
      if (q) (q.by = id), (this.players.get(id).item = q.id), lodge(this.col, q);
    });
    this.ends = this.time + 3;
  }
  release() {
    this.phase = "seek";
    this.began = this.time;
    this.ends = this.settings.seek ? this.time + this.settings.seek : Infinity;
    this.all({ type: "event", kind: "release" });
    this.roster();
  }
  finish(why, side = null) {
    const took = this.phase === "seek" ? this.time - this.began : 0;
    this.phase = "results";
    this.ends = this.time + 24;
    if (side === "hiders") for (const p of this.list("hider")) p.score += 3;
    this.all({ type: "results", why, side, took, seed: this.settings.seed, daily: this.daily, players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, role: p.role, foundBy: p.foundBy, lasted: Math.round(p.hidden), lit: p.lit, near: p.near || 0 })) });
    // The replay goes out in pieces: one message may not be larger than about 16 KB.
    const { who, f, ev } = this.tape, size = 90, of = Math.max(1, Math.ceil(f.length / size));
    for (let i = 0; i < of; i++) this.all({ type: "replay", part: i, of, f: f.slice(i * size, (i + 1) * size), ...(i ? null : { who, ev, lamps: this.lamps.map((l) => l.i) }) });
    this.roster();
  }
  lobby() {
    this.played = false;
    this.phase = "lobby";
    this.ends = Infinity;
    this.goal = 0;
    this.lamps = [];
    for (const p of [...this.players.values()]) {
      if (p.bot) this.players.delete(p.id);
      else p.role = "free";
    }
    this.tidy();
    this.loose(...this.items);
    for (const p of this.players.values()) this.you(p);
    this.roster();
  }

  // ---- Seeing --------------------------------------------------------------------------
  // Can this seeker know where that hider is? If not, the position is never sent.
  sees(seeker, h) {
    const a = seeker.s, b = h.s, d = far(a, b);
    if (d < 3) return true;
    if (this.world.twist === "Fog" && d > 20) return false;
    for (const q of this.smokes) {
      const u = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y) + (q.z - a.z) * (b.z - a.z)) / (d * d)));
      if (Math.hypot(a.x + (b.x - a.x) * u - q.x, a.y + (b.y - a.y) * u - q.y, a.z + (b.z - a.z) * u - q.z) < 2.2) return false;
    }
    if (h.tucked && h.item == null && b.h < 1 && d > 5 && this.leafy(b)) return false;
    // From the head and from a raised camera, to the feet, chest and ears. A box is wider than a rabbit.
    const wide = h.item == null ? [0] : [0, -0.6, 0.6], sx = (b.z - a.z) / d, sz = (a.x - b.x) / d;
    for (const up of [1.05, 2.2]) for (const w of wide) for (const to of [0.25, CHEST, h.item == null ? b.h : 1.15])
      if (this.col.clear(a.x, a.y + up, a.z, b.x + sx * w, b.y + to, b.z + sz * w)) return true;
    return false;
  }
  leafy(s) {
    return this.world.bushes.some((q) => far(q, s) < q.r) || this.items.some((q) => q.by == null && !q.flat && (q.kind === "leaves" || q.kind === "bough") && far(q, s) < 0.8);
  }

  // ---- What players ask for --------------------------------------------------------------
  receive(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== "object") return;
    if (m.type === "state") return this.state(p, m.s);
    if (m.type === "look") return (p.look = Math.min(9, Math.max(0, m.look | 0))), this.roster();
    const idle = this.phase === "lobby" || this.phase === "results";
    if (id === this.host) {
      if (m.type === "start" && idle) return this.start();
      if (m.type === "stop") return this.lobby();
      if (m.type === "settings" && idle) {
        const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
        this.settings.hide = num(m.hide, 10, 300, this.settings.hide);
        this.settings.seek = m.seek === 0 ? 0 : num(m.seek, 60, 3600, this.settings.seek);
        if (typeof m.stay === "boolean") this.settings.stay = m.stay;
        if (m.seed && String(m.seed).slice(0, 24) !== this.settings.seed) (this.daily = false), this.change(m.seed);
        return this.roster();
      }
    }
    if (p.role === "found" || (p.role === "seeker" && this.phase === "hide")) return;
    if (m.type === "lift") return this.lift(p);
    if (m.type === "drop") return this.setDown(p);
    if (p.role === "seeker") return;
    if (m.type === "tuck" && !p.tucked) this.tuck(p, true);
    else if (m.type === "untuck" && p.tucked) this.tuck(p, false);
    else if (m.type === "throw") this.throw(p, +m.yaw, +m.pitch);
  }
  tuck(p, on) {
    p.tucked = on;
    p.since = this.time;
    if (p.s.mode !== "climb") p.s.h = on ? 0.72 : 1.25;
    this.you(p);
    if (this.phase === "hide") this.roster();
  }
  lift(p) {
    if (p.item != null || p.s.mode === "climb" || p.s.mode === "zip") return;
    const q = within(p.s, this.items);
    if (!q || !this.world.col.clear(p.s.x, p.s.y + CHEST, p.s.z, q.x, q.y + 0.6, q.z)) return;
    if (p.tucked) p.tucked = false;
    q.by = p.id;
    q.flat = false;
    p.item = q.id;
    lodge(this.col, q);
    this.loose(q);
    this.settle();
    this.you(p);
  }
  // Somewhere just ahead, on top of whatever is there.
  clearing(p, q) {
    const s = p.s, solid = lodgeable(q);
    for (const [d, turn] of [[1, 0], [0.85, 0], [1.2, 0], [1, 0.6], [1, -0.6], [1, 1.3], [1, -1.3]]) {
      const x = s.x + Math.sin(s.yaw + turn) * d, z = s.z + Math.cos(s.yaw + turn) * d, roof = this.col.ray(s.x, s.y + 0.5, s.z, 0, 1, 0, 1.8), top = s.y + 0.5 + (roof ? roof.d - 0.05 : 1.8);
      const h = this.col.ray(x, top, z, 0, -1, 0, 7);
      if (!h || h.ny < 0.6 || this.world.water(x, z) > h.y + 0.1) continue;
      if (this.col.touches(x, h.y + 0.56, z, solid ? 0.4 : 0.25) || !this.col.clear(s.x, Math.min(top - 0.1, Math.max(s.y + CHEST, h.y + 0.6)), s.z, x, h.y + 0.6, z)) continue;
      if (solid && [...this.players.values()].some((o) => o !== p && flat(o.s, { x, z }) < 0.75 && Math.abs(o.s.y - h.y) < 1.2)) continue;
      return { x, y: h.y, z, yaw: s.yaw };
    }
    return null;
  }
  setDown(p) {
    if (p.item == null) return;
    const q = this.items[p.item], at = this.clearing(p, q);
    if (!at) return this.send(p.id, { type: "event", kind: "noroom" });
    this.leaveIt(p, q, at);
    this.you(p);
  }
  leaveIt(p, q, at) {
    Object.assign(q, at, { by: null });
    p.item = null;
    p.tucked = false;
    lodge(this.col, q);
    this.loose(q);
  }
  // Drop what you hold, wherever you are.
  letGo(p) {
    if (p.item == null) return;
    const q = this.items[p.item];
    this.leaveIt(p, q, this.clearing(p, q) || { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw });
    this.settle();
  }
  // Anything whose support has gone comes down.
  settle(quiet) {
    const moved = [];
    for (const q of this.items.filter((q) => q.by == null).sort((a, b) => a.y - b.y)) {
      this.col.unset(q.id);
      const h = this.col.ray(q.x, q.y + 0.3, q.z, 0, -1, 0, 40);
      if (h && q.y - h.y > 0.06) (q.y = h.y), moved.push(q);
      lodge(this.col, q);
    }
    if (moved.length && !quiet) this.loose(...moved);
  }
  // An acorn lands with a clack that sounds just like somebody moving over there.
  throw(p, yaw, pitch) {
    if (p.acorns < 1 || p.item != null || (p.cool.throw || 0) > this.time || !Number.isFinite(yaw + pitch)) return;
    p.cool.throw = this.time + 0.5;
    if (this.phase !== "lobby") p.acorns--;
    const up = Math.max(-0.6, Math.min(1.2, pitch)), v = 15, a = { x: p.s.x, y: p.s.y + p.s.h, z: p.s.z }, u = { x: Math.sin(yaw) * Math.cos(up) * v, y: Math.sin(up) * v, z: Math.cos(yaw) * Math.cos(up) * v }, from = { ...a };
    let t = 0;
    for (; t < 4; t += 0.05) {
      const l = Math.hypot(u.x, u.y, u.z), h = this.col.ray(a.x, a.y, a.z, u.x / l, u.y / l, u.z / l, l * 0.05);
      if (h) { Object.assign(a, { x: h.x + h.nx * 0.05, y: h.y + h.ny * 0.05, z: h.z + h.nz * 0.05 }); break; }
      a.x += u.x * 0.05; a.y += u.y * 0.05; a.z += u.z * 0.05;
      u.y -= 20 * 0.05;
    }
    for (const o of this.players.values()) if (!o.bot && (o.role !== "seeker" || this.sees(o, p))) this.send(o.id, { type: "event", kind: "throw", from, to: { ...a }, time: t });
    (this.due ||= []).push({ t: this.time + t, at: a, by: p.id });
    this.you(p);
  }
  noise(at, kind, reach, by) {
    for (const o of this.players.values()) if (!o.bot && o.id !== by && far(o.s, at) < reach) this.send(o.id, { type: "event", kind: "noise", of: kind, x: at.x, y: at.y, z: at.z });
  }

  // ---- Finding ---------------------------------------------------------------------------
  // Being there is enough. A rabbit in the open is caught on contact; one that is curled up
  // or under something has to be searched for, so a careless seeker can still run past.
  reach(p, dt) {
    for (const h of this.list("hider")) {
      const d = far(h.s, p.s);
      // Never through a wall, floor or tree: the seeker has to solve the route.
      const near = d < TAG_RANGE && [0.35, CHEST].some((t) => this.col.clear(p.s.x, p.s.y + Math.min(CHEST, p.s.h - 0.2), p.s.z, h.s.x, h.s.y + Math.min(t, h.s.h - 0.15), h.s.z));
      p.found[h.id] = near ? (p.found[h.id] || 0) + dt : 0;
      if (near && p.found[h.id] >= (h.tucked ? SEARCH : 0.08)) { this.tag(p, h); continue; }
      const c = (h.close ||= {});
      if (d < 3.2) c[p.id] = true;
      else if (c[p.id] && d > 7) (c[p.id] = false), (h.near = (h.near || 0) + 1), this.log("near", h.s);
    }
  }
  tag(p, h) {
    p.score += 2;
    h.foundBy = p.name;
    this.log("found", h.s);
    this.letGo(h);
    Object.assign(h, { tucked: false, role: h.bot ? "found" : "seeker", found: {}, pulse: PULSE });
    h.s.h = 1.25;
    this.all({ type: "event", kind: "found", id: h.id, by: p.id, name: h.name, x: h.s.x, y: h.s.y, z: h.s.z });
    this.you(h);
    if (!this.list("hider").length) this.finish("Every rabbit was found", "seekers");
    else this.roster();
  }
  nearest(p) {
    return this.list("hider").map((h) => [far(h.s, p.s), h]).sort((a, b) => a[0] - b[0])[0];
  }
  // The wisp warms as you get closer. It never says where, only how warm.
  sense(p) {
    const n = this.nearest(p);
    if (!n) return;
    const [d, h] = n, dy = h.s.y - p.s.y;
    this.send(p.id, { type: "event", kind: "sense", heat: d < 7 ? 3 : d < 15 ? 2 : d < 28 ? 1 : 0, high: d < 15 ? (dy > 2.5 ? 1 : dy < -2.5 ? -1 : 0) : 0 });
  }
  // Golden motes sit in out-of-the-way places. They give a hider another acorn, and turn a
  // seeker's wisp towards the nearest rabbit for a moment.
  gather(p) {
    this.world.motes.forEach((m, i) => {
      if (p.motes.has(i) || Math.hypot(m.x - p.s.x, m.y - p.s.y - 0.6, m.z - p.s.z) > 1.3) return;
      p.motes.add(i);
      const e = { type: "event", kind: "mote", i, n: p.motes.size, of: this.world.motes.length }, near = p.role === "seeker" && this.phase === "seek" && this.nearest(p);
      if (p.role === "hider") p.acorns = Math.min(9, p.acorns + 2);
      if (near) {
        const [d, h] = near, l = d || 1;
        e.way = [h.s.x - p.s.x, h.s.y - p.s.y, h.s.z - p.s.z].map((v) => Math.round((v / l) * 10) / 10);
      }
      this.send(p.id, e);
      this.you(p);
    });
  }
  // ---- Lanterns ----------------------------------------------------------------------------
  light(p, dt) {
    const l = !p.tucked && this.lamps.find((l) => !l.lit && far(l, p.s) < LAMP_RANGE);
    p.kindle = l ? p.kindle + dt : 0;
    if (p.kindle < KINDLE) return;
    p.kindle = 0;
    p.lit++;
    p.score++;
    l.lit = true;
    this.log("lit", l);
    const n = this.lamps.filter((q) => q.lit).length;
    this.all({ type: "event", kind: "lit", i: l.i, n, goal: this.goal, by: p.id, x: l.x, y: l.y, z: l.z });
    if (n >= this.goal) this.finish("The lanterns are lit", "hiders");
    else this.roster();
  }
  // ---- Traces ------------------------------------------------------------------------------
  // What a moving rabbit leaves behind: prints in soft earth, shaken bushes, scattered leaves.
  trace(p) {
    const s = p.s, w = this.world, v = Math.hypot(s.vx || 0, s.vz || 0), on = s.mode === "ground" && Math.abs(s.y - w.height(s.x, s.z)) < 0.3;
    if (v > 3) for (const q of this.items) if (q.kind === "leaves" && !q.flat && q.id !== p.item) {
      const inside = q.by != null && this.players.get(q.by), at = inside ? inside.s : q;
      if ((inside && !inside.tucked) || flat(at, s) > 0.95 || Math.abs(at.y - s.y) > 1) continue;
      if (inside) {
        this.leaveIt(inside, q, { x: inside.s.x, y: inside.s.y, z: inside.s.z });
        this.you(inside);
      }
      q.flat = true;
      this.loose(q);
      this.noise(q, "leaves", 26, p.id);
    }
    if (p.role === "seeker") return;
    if (v > 2 && (p.cool.rustle || 0) < this.time) {
      const b = w.bushes.find((q) => flat(q, s) < q.r + 0.1 && Math.abs(q.y - s.y) < 1.2);
      if (b) (p.cool.rustle = this.time + 1.4), this.noise(b, "bush", 26, p.id);
    }
    const c = w.puffcaps.findIndex((q, i) => this.caps[i] <= this.time && far(q, s) < 1);
    if (c >= 0) {
      const q = w.puffcaps[c];
      this.caps[c] = this.time + 25;
      this.smokes.push({ x: q.x, y: q.y + 1, z: q.z, ends: this.time + SMOKE });
      this.all({ type: "event", kind: "smoke", i: c, x: q.x, y: q.y, z: q.z, time: SMOKE });
    }
    if (p.role !== "hider" || !on || (p.step && far(p.step, s) < 0.9)) return;
    p.step = { x: s.x, y: s.y, z: s.z };
    if (w.trail(s.x, s.z) > 0.3 || w.water(s.x, s.z) > s.y - 1) this.prints.push({ at: [s.x, s.y, s.z, Math.atan2(s.vx || 0, s.vz || 0)].map((v) => Math.round(v * 100) / 100), t: this.time, to: new Set() });
  }
  tell() {
    this.prints = this.prints.filter((q) => this.time - q.t < PRINTS).slice(-400);
    for (const p of this.list("seeker")) {
      const near = this.prints.filter((q) => !q.to.has(p.id) && Math.hypot(q.at[0] - p.s.x, q.at[2] - p.s.z) < 14 && Math.abs(q.at[1] - p.s.y) < 6);
      if (!near.length || this.phase !== "seek") continue;
      near.forEach((q) => q.to.add(p.id));
      this.send(p.id, { type: "prints", p: near.map((q) => [...q.at, Math.round(this.time - q.t)]) });
    }
  }
  log(kind, at) {
    this.tape?.ev.push([Math.round(this.time - this.tape.t0), kind, Math.round(at.x * 5), Math.round(at.z * 5)]);
  }

  state(p, s) {
    if (!s || ![s.x, s.y, s.z, s.yaw].every(Number.isFinite)) return;
    if (p.role === "seeker" && this.phase === "hide") return;
    p.s.pk = !!s.pk && p.tucked;
    // Curled up means still. Under a box you can shuffle.
    if (p.tucked && p.item == null) return void (p.s.yaw = s.yaw);
    const dt = this.time - p.moved;
    if (far(s, p.s) > 3 + 36 * dt && this.phase !== "lobby") return;
    p.moved = this.time;
    p.s = {
      x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: String(s.mode).slice(0, 8), h: s.h < 1 ? 0.72 : 1.25, pk: p.s.pk,
      vx: +s.vx || 0, vy: +s.vy || 0, vz: +s.vz || 0, nx: +s.nx || 0, ny: +s.ny || 0, nz: +s.nz || 0,
    };
  }
  tick(dt) {
    this.time += dt;
    if (this.time >= this.ends) {
      if (this.phase === "hide") this.release();
      else if (this.phase === "seek") this.finish(this.goal ? "Time ran out before the lanterns were lit" : "Time ran out", this.goal ? "seekers" : null);
      else if (this.phase === "results") {
        const again = this.played;
        this.lobby();
        this.played = again;
        this.next();
      }
    }
    // Everyone settled for a moment? Then there is no reason to wait.
    if (this.phase === "hide") {
      const h = this.list("hider");
      if (h.length && !h[0].bot && h.every((p) => p.tucked && this.time - p.since > 1.5)) this.release();
    }
    if (this.phase === "seek") {
      for (const p of this.list("hider")) {
        p.hidden += dt;
        if (!p.bot) this.light(p, dt);
        if (this.phase !== "seek") break;
      }
      for (const p of this.list("seeker")) {
        if (this.phase !== "seek") break;
        this.reach(p, dt);
        if (this.phase === "seek" && (p.pulse -= dt) <= 0) (p.pulse = PULSE), this.sense(p);
      }
    }
    for (const p of this.players.values()) if (!p.bot && !p.tucked && !(p.role === "seeker" && this.phase === "hide")) this.gather(p), this.trace(p);
    if (this.due?.length) {
      for (const q of this.due.filter((q) => q.t <= this.time)) this.noise(q.at, "acorn", 40, null);
      this.due = this.due.filter((q) => q.t > this.time);
    }
    this.smokes = this.smokes.filter((q) => q.ends > this.time);
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.25;
      this.tell();
      // One frame a second for the replay.
      if ((this.phase === "hide" || this.phase === "seek") && this.time - this.tape.t0 >= this.tape.f.length)
        this.tape.f.push(this.tape.who.map(({ id }) => { const p = this.players.get(id); return p ? [Math.round(p.s.x * 5), Math.round(p.s.z * 5), p.role === "seeker" ? 1 : p.role === "found" ? 2 : 0] : 0; }));
    }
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
        const kind = p.item == null ? undefined : this.items[p.item].kind;
        seen.push({ id: p.id, d: p.tucked ? kind : undefined, c: p.tucked ? undefined : kind, l: p.tucked, ...p.s });
      }
      this.send(me.id, { type: "snap", t: this.time, p: seen });
    }
  }
}
const lodgeable = (q) => q.kind !== "leaves" && q.kind !== "bough";
