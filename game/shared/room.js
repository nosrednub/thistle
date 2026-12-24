// The referee. One copy runs per room (in the host's browser on GitHub Pages) and is the only
// thing that decides phases, timers, charms, who can be seen and who has been found.
// It has no network code: call join/leave/receive/tick and give it a send(id, message).
//
// Hide and Seek: hiders get time to travel, then settle. Where a hider is when the seekers
// set out becomes their den. Leaving it puts up birds the whole island can see, except once a
// round, when they may slip away unseen. Seekers have a wisp that warms and cools, and a
// rumour: a circle on the map that closes in as time passes. Outlast the clock and you win.
// Tag: a smaller ring, everyone in plain sight, get rid of "it".
import { makeWorld, newSeed, stream } from "./world.js";
import { within, lodge, shelter, leaning, lying, doorway, at as beside, facing, grips, DRAUGHT } from "./things.js";

export const DEN = 12, SLIP = 60, FROST = 75, FIND_RANGE = 1.8, TAG_RANGE = 1.6, ARM_RANGE = 3.4;
export const HEAT = [420, 260, 160, 90, 45, 20]; // metres; closer than each is one step warmer
const SEARCH = 0.8, SENSE = 3, CHEST = 0.7, PRINTS = 80, SIGHT = 190, RUMOUR = 40;
export const DEFAULTS = { mode: "hide", hide: 120, seek: 600, tag: 240 };
export const CHARMS = { frost: ["Frost", "Ember"], echo: ["Echo", "Owl"], feather: ["Feather", "Gust"] };
const { hypot, min, max, round, PI } = Math, far = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z), flat = (a, b) => hypot(a.x - b.x, a.z - b.z), num = (v, lo, hi, d) => (Number.isFinite(v) ? min(hi, max(lo, v)) : d);
export { within, lodge };

export class Room {
  // grow(seed): a world, or a promise of one. daily: the same three critters for everyone.
  constructor(send, { seed = "Amber", world, grow = makeWorld, rng = Math.random, daily = false } = {}) {
    Object.assign(this, { send, rng, daily, grow, players: new Map(), phase: "lobby", time: 0, ends: Infinity, round: 0, snap: 0, slow: 0, host: null, played: false, ring: null });
    this.settings = { ...DEFAULTS, seed: String(seed), stay: daily };
    this.enter(world || makeWorld(this.settings.seed));
  }
  enter(world) { this.world = world; this.tidy(); }
  tidy() {
    this.col = this.world.col.fork();
    this.items = this.world.items.map((q) => ({ ...q, by: null, moved: false }));
    for (const q of this.items) lodge(this.world, this.col, q);
    this.prints = []; this.due = []; this.taken = this.world.charms.map(() => 0); this.decoy = null;
    for (const p of this.players.values()) (p.item = null), (p.tucked = false);
  }
  all(m, but) { for (const p of this.players.values()) if (!p.bot && !but?.(p)) this.send(p.id, m); }
  list(role) { return [...this.players.values()].filter((p) => p.role === role); }
  // While hiders travel, seekers are off learning the land and hear nothing of them.
  away(p) { return this.phase === "hide" && p.role === "seeker"; }
  roster() {
    const left = Number.isFinite(this.ends) ? max(0, this.ends - this.time) : null;
    this.all({ type: "room", phase: this.phase, left, host: this.host, settings: this.settings, round: this.round, ring: this.ring, players: [...this.players.values()].map(({ id, name, color, look, kind, role, tucked, bot, score, it }) => ({ id, name, color, look, kind, role, ready: this.phase === "hide" && tucked, bot, score, it: round(it || 0) })) });
  }
  // Others are told a thing is gone, never who has it.
  show(q) { const { id, kind, x, y, z, yaw, open, tilt } = q, r = (v) => round(v * 100) / 100; return q.by == null ? { id, kind, x: r(x), y: r(y), z: r(z), yaw: r(yaw), ...(open == null ? null : { open }), ...(tilt == null ? null : { tilt: r(tilt) }) } : { id, kind, gone: true }; }
  loose(...list) { for (const q of list) q.moved = true; this.all({ type: "items", items: list.map((q) => this.show(q)) }, (p) => this.away(p)); }
  charms() { return this.taken.map((t) => (t > this.time ? 1 : 0)).join(""); }
  you(p) {
    if (p.bot) return;
    this.send(p.id, { type: "you", kind: p.item == null ? null : this.items[p.item].kind, tucked: p.tucked, acorns: p.acorns, charms: p.charms, slips: p.slips, slip: max(0, p.slip - this.time), frost: max(0, p.frost - this.time), den: p.den && this.phase === "seek" && p.role === "hider" ? p.den : null, x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw });
  }
  fresh() { return { item: null, tucked: false, acorns: 3, charms: { frost: 1, echo: 0, feather: 0 }, slips: 1, slip: 0, frost: 0, den: null, wary: 0, pulse: 1, last: null, found: {}, cool: {}, hidden: 0, foundBy: null, it: 0, held: 0, safe: 0, rumour: null, moved: this.time }; }
  join(id, name, look = 0, kind = 0) {
    if (this.players.size >= 8) return this.send(id, { type: "full" });
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    if (!this.players.size) this.host = id;
    const s = this.world.spawns[color % this.world.spawns.length], role = this.phase === "seek" ? "seeker" : this.phase === "hide" ? "hider" : this.phase === "tag" ? "runner" : "free";
    const at = this.phase === "tag" ? this.ringSpawns()[color % 8] : s;
    this.players.set(id, { id, name: String(name || "Wanderer").replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16) || "Wanderer", color, look: num(look | 0, 0, 20, 0), kind: num(kind | 0, 0, 20, 0), score: 0, ...this.fresh(), role, s: { ...at, mode: "ground", h: 1.25 } });
    const p = this.players.get(id);
    if (role === "seeker") p.charms = { frost: 0, echo: 0, feather: 0 };
    this.send(id, { type: "welcome", id, seed: this.phase === "load" ? this.coming : this.settings.seed, spawn: at });
    if (this.phase === "load") this.waiting.add(id);
    else { this.send(id, { type: "items", all: true, items: this.items.filter((q) => q.moved).map((q) => this.show(q)) }); this.send(id, { type: "charms", on: this.charms() }); this.you(p); }
    this.roster();
  }
  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.letGo(p);
    this.players.delete(id);
    if (this.phase === "load") this.ready(id);
    else if (this.phase === "hide" || this.phase === "seek") {
      if (!this.list("seeker").length) this.finish("The seeker left");
      else if (!this.list("hider").length) this.finish(this.phase === "hide" ? "Everyone left" : "Every hider was found", "seekers");
    } else if (this.phase === "tag") { const left = [...this.players.values()]; if (left.length < 2) this.finish("Not enough players to go on"); else if (!this.list("it").length) this.become(left[0]); }
    this.roster();
  }

  // ---- Worlds --------------------------------------------------------------------------
  // A different world. Everybody grows their own copy; the game goes on once all have it.
  change(seed, then = null) {
    this.phase = "load"; this.ends = Infinity; this.ring = null; this.then = then;
    this.coming = String(seed).slice(0, 24);
    for (const p of [...this.players.values()]) p.bot ? this.players.delete(p.id) : (p.role = "free");
    this.waiting = new Set([...this.players.keys()]); this.late = this.time + 40; this.next = null;
    this.all({ type: "world", seed: this.coming });
    this.roster();
    const w = this.grow(this.coming), want = this.coming, take = (w) => { if (this.coming === want && this.phase === "load") (this.next = w), this.settle0(); };
    w?.then ? w.then(take) : take(w);
  }
  ready(id) { if (this.phase === "load") this.waiting.delete(id), this.settle0(); }
  settle0() {
    if (!this.next || (this.waiting.size && this.time < this.late)) return;
    this.settings.seed = this.coming; this.phase = "lobby"; this.enter(this.next); this.next = null;
    [...this.players.values()].forEach((p) => Object.assign(p, this.fresh(), { s: { ...this.world.spawns[p.color % this.world.spawns.length], mode: "ground", h: 1.25 } }));
    const then = this.then; this.then = null;
    if (then) then.call(this); else this.lobby(true);
  }
  // Every round is somewhere new, unless the host chose to stay or asked for this one.
  start() {
    if (this.settings.mode === "tag" && this.players.size < 2) return this.send(this.host, { type: "event", kind: "alone" });
    if (this.played && !this.settings.stay) this.change(newSeed(this.rng), this.begin); else this.begin();
  }
  begin() {
    this.played = true;
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const all = [...this.players.values()];
    if (!all.length) return;
    this.round++;
    this.tidy();
    const tag = this.settings.mode === "tag" && all.length > 1;
    this.ring = tag ? this.pitch() : null;
    const spots = tag ? this.ringSpawns() : this.world.spawns;
    // Whoever has waited longest seeks next.
    const first = [...all].sort((a, b) => (a.sought || 0) - (b.sought || 0))[0];
    first.sought = this.round;
    all.forEach((p, i) => Object.assign(p, this.fresh(), { role: p === first ? (tag ? "it" : "seeker") : tag ? "runner" : "hider", s: { ...spots[i % spots.length], mode: "ground", h: 1.25 } }));
    for (const p of this.list("seeker")) p.charms = { frost: 0, echo: 0, feather: 0 };
    this.phase = tag ? "tag" : "hide";
    this.began = this.time;
    this.ends = this.time + (tag ? this.settings.tag : this.settings.hide);
    if (tag) first.held = this.time + 5;
    else if (all.length === 1) this.practice();
    this.tape = { who: [...this.players.values()].map(({ id, name, color }) => ({ id, name, color })), f: [], ev: [], t0: this.time, every: max(1, ((tag ? this.settings.tag : this.settings.hide + (this.settings.seek || 900)) / 400)) };
    this.all({ type: "start", mode: this.settings.mode, spawns: Object.fromEntries(all.map((p, i) => [p.id, spots[i % spots.length]])) });
    this.all({ type: "items", all: true, items: [] });
    this.all({ type: "charms", on: this.charms() });
    all.forEach((p) => this.you(p));
    this.roster();
  }
  // Alone: three critters, already hidden somewhere within a decent walk.
  practice() {
    const r = this.daily ? stream(this.settings.seed, "daily") : stream(this.settings.seed, "practice", this.round, this.rng()), spots = r.shuffle(this.world.spots.filter((s) => { const d = flat(s, this.world.home); return d > 50 && d < 260; }).slice());
    ["Clover", "Bramble", "Fern"].forEach((name, i) => {
      const s = spots.find((s) => !s.used && [...this.players.values()].every((p) => !p.bot || flat(p.s, s) > 70)) || spots[i], id = "bot" + i;
      if (!s) return;
      s.used = true;
      this.players.set(id, { ...this.fresh(), id, bot: true, name, color: 5 + i, look: 0, kind: 1 + ((i * 2 + this.round) % 7), role: "hider", tucked: true, score: 0, s: { x: s.x, y: s.y, z: s.z, yaw: r.next() * 6, mode: "ground", h: 0.72 }, where: `${s.owner} in ${s.region}` });
    });
    for (const s of spots) delete s.used;
    this.ends = this.time + 3;
  }
  release() {
    this.phase = "seek";
    this.began = this.time;
    this.ends = this.settings.seek ? this.time + this.settings.seek : Infinity;
    for (const h of this.list("hider")) (h.den = { x: h.s.x, y: h.s.y, z: h.s.z }), this.rumour(h, 330);
    // Seekers come back from their walk and set out together.
    this.list("seeker").forEach((p, i) => { p.s = { ...this.world.spawns[i % this.world.spawns.length], mode: "ground", h: 1.25 }; p.moved = this.time; if (!p.bot) this.send(p.id, { type: "place", ...this.world.spawns[i % this.world.spawns.length] }), this.send(p.id, { type: "items", all: true, items: this.items.filter((q) => q.moved).map((q) => this.show(q)) }); });
    this.all({ type: "charms", on: this.charms() });
    this.all({ type: "event", kind: "release" });
    for (const p of this.players.values()) this.you(p);
    this.spread();
    this.roster();
  }
  finish(why, side = null) {
    const took = this.phase === "hide" ? 0 : this.time - this.began, tag = this.phase === "tag";
    if (side === "hiders") for (const p of this.list("hider")) p.score += 3;
    this.phase = "results";
    this.ends = this.time + 90;
    this.all({ type: "results", why, side, took, tag, seed: this.settings.seed, daily: this.daily, players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, role: p.role, foundBy: p.foundBy, lasted: round(p.hidden), near: p.near || 0, it: round(p.it || 0), where: p.where || null, at: p.role === "hider" ? [round(p.s.x), round(p.s.z)] : null })) });
    // The replay goes out in pieces: one message may not be larger than about 16 KB.
    const { who, f, ev, every } = this.tape, size = 80, of = max(1, Math.ceil(f.length / size));
    for (let i = 0; i < of; i++) this.all({ type: "replay", part: i, of, f: f.slice(i * size, (i + 1) * size), ...(i ? null : { who, ev, every }) });
    this.roster();
  }
  lobby(fresh = false) {
    if (fresh) this.played = false;
    this.phase = "lobby"; this.ends = Infinity; this.ring = null;
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id); else p.role = "free";
    this.tidy();
    this.all({ type: "items", all: true, items: [] });
    this.all({ type: "charms", on: this.charms() });
    for (const p of this.players.values()) this.you(p);
    this.roster();
  }

  // ---- Seeing --------------------------------------------------------------------------
  // Can this seeker know where that hider is? If not, the position is never sent.
  sees(seeker, h) {
    const a = seeker.s, b = h.s, d = far(a, b);
    if (d < 2.6) return true;
    if (d > SIGHT) return false;
    // Low in the leaves or the long grass, you have to be nearly trodden on.
    if (b.h < 1 && h.item == null && d > 5 && this.leafy(b)) return false;
    const wide = h.item == null ? [0] : [0, -0.6, 0.6], sx = (b.z - a.z) / d, sz = (a.x - b.x) / d;
    for (const up of [1.05, 2.2]) for (const w of wide) for (const to of d > 70 ? [CHEST] : [0.25, CHEST, h.item == null ? b.h : 1.15])
      if (this.col.clear(a.x, a.y + up, a.z, b.x + sx * w, b.y + to, b.z + sz * w)) return true;
    return false;
  }
  leafy(s) { return (s.y - this.world.height(s.x, s.z) < 0.4 && this.world.grassAt(s.x, s.z) > 0.75) || this.world.bushes.some((q) => Math.abs(q.x - s.x) < 2 && far(q, s) < q.r + 0.1); }

  // ---- What players ask for --------------------------------------------------------------
  receive(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== "object") return;
    if (m.type === "ready") return this.ready(id);
    if (m.type === "state") return this.state(p, m.s);
    if (m.type === "look") return (p.look = num(m.look | 0, 0, 20, 0)), (p.kind = num(m.kind | 0, 0, 20, 0)), this.roster();
    const idle = this.phase === "lobby" || this.phase === "results";
    if (id === this.host) {
      if (m.type === "start" && idle) return this.start();
      if (m.type === "stop" && this.phase !== "load") return this.lobby();
      if (m.type === "settings" && idle) {
        const s = this.settings;
        if (m.mode === "hide" || m.mode === "tag") s.mode = m.mode;
        s.hide = num(m.hide, 10, 600, s.hide); s.seek = m.seek === 0 ? 0 : num(m.seek, 60, 3600, s.seek); s.tag = num(m.tag, 60, 1800, s.tag);
        if (typeof m.stay === "boolean") s.stay = m.stay;
        if (m.seed && String(m.seed).slice(0, 24) !== s.seed) return (this.daily = false), this.change(m.seed);
        return this.roster();
      }
    }
    if (m.type === "door" && p.role !== "found" && this.phase !== "load" && !this.away(p)) return this.swing(p, m.id, m.shut === true);
    if (p.role === "found" || this.phase === "load" || this.phase === "tag" || this.away(p)) return void (m.type === "lunge" && p.role === "it" && (p.lunge = this.time + 0.4));
    if (m.type === "lift") return this.lift(p);
    if (m.type === "drop") return this.setDown(p);
    if (m.type === "charm") return this.use(p, m.kind);
    if (p.role === "seeker") return;
    if (m.type === "tuck" && !p.tucked) this.tuck(p, true);
    else if (m.type === "untuck" && p.tucked) this.tuck(p, false);
    else if (m.type === "throw") this.throw(p, +m.yaw, +m.pitch);
    else if (m.type === "slip") this.slipAway(p);
  }
  // A door swings away from you as you walk into it, and can be shut again behind you. Both are heard.
  swing(p, id, shut) {
    const q = this.items[id]; if (!Number.isInteger(id) || q?.kind !== "door" || !!q.open !== shut || !beside(q, p.s, 3)) return;
    if (shut && [...this.players.values()].some((o) => { const f = facing(q, o.s); return Math.abs(f.off) < 0.42 && Math.abs(f.side) < 1 && Math.abs(f.up) < 1.5; })) return this.send(p.id, { type: "event", kind: "noroom", door: true });
    q.open = shut ? 0 : facing(q, p.s).off > 0 ? 1 : -1;
    lodge(this.world, this.col, q); this.loose(q);
    this.noise({ ...doorway(q), y: q.y + 1 }, "door", 42, p.id);
  }
  tuck(p, on) {
    if (on && p.item != null && !shelter(this.items[p.item].kind)) return;
    p.tucked = on; p.since = this.time;
    if (p.s.mode !== "climb") p.s.h = on ? 0.72 : 1.25;
    this.you(p);
    if (this.phase === "hide") this.roster();
  }
  lift(p) {
    if (p.item != null || p.s.mode === "climb" || p.s.mode === "zip") return;
    const q = within(p.s, this.items);
    if (!q || !this.near(p.s, q)) return;
    p.tucked = false; q.by = p.id; p.item = q.id;
    if (q.kind === "boat") p.s = { ...p.s, x: q.x, z: q.z, yaw: q.yaw, y: q.y + 0.45, mode: "row", vx: 0, vy: 0, vz: 0 };
    // Whatever was stacked on it comes down too.
    for (const o of this.items) if (o !== q && o.by == null && shelter(o.kind) && flat(o, q) < 1 && o.y > q.y + 0.3 && o.y < q.y + 4) o.moved = true;
    lodge(this.world, this.col, q);
    this.loose(q); this.settle(); this.you(p);
  }
  // No reaching through walls: some part of it has to be in plain view.
  near(s, q) { return grips(q).some((g) => flat(g, s) < 2.6 && this.world.col.clear(s.x, s.y + CHEST, s.z, g.x, g.y + 0.6, g.z)); }
  // Somewhere just ahead, on top of whatever is there.
  clearing(p) {
    const s = p.s;
    for (const [d, turn] of [[1, 0], [0.85, 0], [1.2, 0], [1, 0.6], [1, -0.6], [1, 1.3], [1, -1.3]]) {
      const x = s.x + Math.sin(s.yaw + turn) * d, z = s.z + Math.cos(s.yaw + turn) * d, roof = this.col.ray(s.x, s.y + 0.5, s.z, 0, 1, 0, 1.8), top = s.y + 0.5 + (roof ? roof.d - 0.05 : 1.8), h = this.col.ray(x, top, z, 0, -1, 0, 7);
      if (!h || h.ny < 0.6 || this.world.water(x, z) > h.y + 0.1) continue;
      if (this.col.touches(x, h.y + 0.56, z, 0.4) || !this.col.clear(s.x, min(top - 0.1, max(s.y + CHEST, h.y + 0.6)), s.z, x, h.y + 0.6, z)) continue;
      if ([...this.players.values()].some((o) => o !== p && flat(o.s, { x, z }) < 0.75 && Math.abs(o.s.y - h.y) < 1.2)) continue;
      return { x, y: h.y, z, yaw: s.yaw };
    }
    return null;
  }
  setDown(p) {
    if (p.item == null) return;
    const at = this.rest(p);
    if (!at) return this.send(p.id, { type: "event", kind: "noroom" });
    this.leaveIt(p, this.items[p.item], at); this.you(p);
  }
  // Where what you hold would go: a boat stays afloat, a ladder leans on the wall ahead.
  rest(p) {
    const { kind } = this.items[p.item], s = p.s;
    if (kind === "boat") return { x: s.x, y: this.world.water(s.x, s.z) - DRAUGHT, z: s.z, yaw: s.yaw };
    const up = kind === "ladder" && leaning(this.world.col, s); if (up) return up;
    const at = this.clearing(p); return at && kind === "ladder" ? lying(this.world.col, at) : at;
  }
  leaveIt(p, q, at) { Object.assign(q, at, { by: null }); p.item = null; p.tucked = false; lodge(this.world, this.col, q); this.loose(q); }
  letGo(p) { if (p.item == null) return; this.leaveIt(p, this.items[p.item], this.rest(p) || { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, ...(this.items[p.item].kind === "ladder" ? { tilt: PI / 2 } : null) }); this.settle(); }
  // Anything whose support has gone comes down.
  settle() {
    const moved = [];
    for (const q of this.items.filter((q) => q.by == null && q.moved && shelter(q.kind)).sort((a, b) => a.y - b.y)) {
      this.col.unset(q.id);
      const h = this.col.ray(q.x, q.y + 0.3, q.z, 0, -1, 0, 40);
      if (h && q.y - h.y > 0.06) (q.y = h.y), moved.push(q);
      lodge(this.world, this.col, q);
    }
    if (moved.length) this.loose(...moved);
  }
  // An acorn lands with a clack that sounds just like somebody moving over there.
  throw(p, yaw, pitch) {
    if (p.acorns < 1 || p.item != null || (p.cool.throw || 0) > this.time || !Number.isFinite(yaw + pitch)) return;
    p.cool.throw = this.time + 0.5;
    if (this.phase !== "lobby") p.acorns--;
    const up = max(-0.6, min(1.2, pitch)), v = 19, a = { x: p.s.x, y: p.s.y + p.s.h, z: p.s.z }, u = { x: Math.sin(yaw) * Math.cos(up) * v, y: Math.sin(up) * v, z: Math.cos(yaw) * Math.cos(up) * v }, from = { ...a };
    let t = 0;
    for (; t < 5; t += 0.05) {
      const l = hypot(u.x, u.y, u.z), h = this.col.ray(a.x, a.y, a.z, u.x / l, u.y / l, u.z / l, l * 0.05);
      if (h) { Object.assign(a, { x: h.x + h.nx * 0.05, y: h.y + h.ny * 0.05, z: h.z + h.nz * 0.05 }); break; }
      a.x += u.x * 0.05; a.y += u.y * 0.05; a.z += u.z * 0.05; u.y -= 20 * 0.05;
    }
    for (const o of this.players.values()) if (!o.bot && !this.away(o) && (o.role !== "seeker" || this.sees(o, p))) this.send(o.id, { type: "event", kind: "throw", from, to: { ...a }, time: t });
    this.due.push({ t: this.time + t, at: a });
    this.you(p);
  }
  noise(at, kind, reach, by) { for (const o of this.players.values()) if (!o.bot && o.id !== by && !this.away(o) && far(o.s, at) < reach) this.send(o.id, { type: "event", kind: "noise", of: kind, x: at.x, y: at.y, z: at.z }); }

  // ---- Charms: hiders fool the wisp, seekers sharpen it -----------------------------------
  gather(p) {
    this.world.charms.forEach((c, i) => {
      if (this.taken[i] > this.time || Math.abs(c.x - p.s.x) > 2 || hypot(c.x - p.s.x, c.y - p.s.y - 0.6, c.z - p.s.z) > 1.5 || p.charms[c.kind] >= 3) return;
      this.taken[i] = this.time + 120;
      p.charms[c.kind]++;
      this.send(p.id, { type: "event", kind: "charm", i, of: c.kind });
      this.all({ type: "charms", on: this.charms() }, (o) => this.away(o));
      this.you(p);
    });
  }
  use(p, kind) {
    if (this.phase !== "seek" || !(p.charms[kind] > 0) || (p.cool.charm || 0) > this.time) return;
    const seeker = p.role === "seeker", near = seeker && this.nearest(p), tell = (e) => this.send(p.id, { type: "event", kind: "used", of: kind, seeker, ...e });
    if (seeker && kind !== "feather" && !near) return;
    p.cool.charm = this.time + 0.6;
    p.charms[kind]--;
    if (seeker) {
      // Ember closes the rumour in; the owl looks towards the nearest; a gust throws you skyward.
      if (kind === "frost") { const h = near[1]; this.rumour(h, max(28, (h.rumour?.r || 200) * 0.55)); this.spread(); tell(); }
      else if (kind === "echo") { const [d, h] = near; tell({ way: [h.s.x - p.s.x, h.s.y - p.s.y, h.s.z - p.s.z].map((v) => round((v / (d || 1)) * 20) / 20) }); }
      else tell();
    } else {
      if (kind === "frost") p.frost = max(this.time, p.frost) + FROST;
      else if (kind === "echo") { const r = stream(this.settings.seed, "echo", this.time), far_ = this.world.spots.filter((s) => { const d = flat(s, p.s); return d > 110 && d < 300; }), s = far_.length ? far_[r.int(far_.length)] : p.s; this.decoy = { s: { x: s.x, y: s.y, z: s.z }, till: this.time + FROST }; tell({ at: [round(s.x), round(s.z)] }); this.you(p); return; }
      else p.slips++;
      tell();
    }
    this.you(p);
  }
  // Once a round a hider may break cover unseen.
  slipAway(p) {
    if (this.phase !== "seek" || p.role !== "hider" || p.slips < 1 || p.slip > this.time) return;
    p.slips--; p.slip = this.time + SLIP; p.den = null;
    this.rumour(p, 330, true);
    this.spread();
    this.all({ type: "event", kind: "slip", name: p.name }, (o) => o.id === p.id);
    this.you(p);
  }
  guard(p) {
    if (p.bot) return;
    if (!p.den) { if (p.slip <= this.time) (p.den = { x: p.s.x, y: p.s.y, z: p.s.z }), this.you(p), this.send(p.id, { type: "event", kind: "settled" }); return; }
    if (far(p.den, p.s) <= DEN || this.time < p.wary) return;
    // Broke cover: up go the birds, and the rumour knows roughly where.
    p.den = { x: p.s.x, y: p.s.y, z: p.s.z }; p.wary = this.time + 4;
    this.rumour(p, 60, true);
    this.log("birds", p.s);
    this.all({ type: "event", kind: "birds", x: p.s.x, y: p.s.y, z: p.s.z, mine: null });
    this.spread(); this.you(p);
  }
  // A circle that certainly holds the hider. Each new one lies inside the last, so watching
  // several of them gives nothing extra away.
  rumour(h, r, loose = false) {
    const old = loose ? null : h.rumour;
    if (old && r > old.r) r = old.r;
    let c = { x: h.s.x, z: h.s.z };
    for (let t = 0; t < 60; t++) { const a = this.rng() * 2 * PI, d = Math.sqrt(this.rng()) * r * 0.9, q = { x: h.s.x + Math.cos(a) * d, z: h.s.z + Math.sin(a) * d }; if (!old || flat(q, old) <= old.r - r + 0.01) { c = q; break; } if (t === 59) { const l = flat(h.s, old) || 1, k = min(1, max(0, old.r - r) / l); c = { x: old.x + (h.s.x - old.x) * k, z: old.z + (h.s.z - old.z) * k }; } }
    h.rumour = { x: c.x, z: c.z, r }; h.told = this.time;
  }
  spread() { const list = this.list("hider").filter((h) => h.rumour).map((h) => ({ id: h.id, x: round(h.rumour.x), z: round(h.rumour.z), r: round(h.rumour.r) + 1 })); this.all({ type: "rumours", list }); }

  // ---- Finding ---------------------------------------------------------------------------
  // Being there is enough. Somebody curled up has to be searched for, so a careless seeker can
  // still run right past.
  reach(p, dt) {
    for (const h of this.list("hider")) {
      const d = far(h.s, p.s);
      // Never through a wall, floor or tree: the seeker has to work out the way in.
      const near = d < FIND_RANGE && [0.35, CHEST].some((t) => this.col.clear(p.s.x, p.s.y + min(CHEST, p.s.h - 0.2), p.s.z, h.s.x, h.s.y + min(t, h.s.h - 0.15), h.s.z));
      p.found[h.id] = near ? (p.found[h.id] || 0) + dt : 0;
      if (near && p.found[h.id] >= (h.tucked ? SEARCH : 0.08)) { this.find(p, h); continue; }
      const c = (h.close ||= {});
      if (d < 3.6) c[p.id] = true; else if (c[p.id] && d > 9) (c[p.id] = false), (h.near = (h.near || 0) + 1), this.log("near", h.s);
    }
  }
  find(p, h) {
    p.score += 2; h.foundBy = p.name;
    this.log("found", h.s);
    this.letGo(h);
    Object.assign(h, { tucked: false, role: h.bot ? "found" : "seeker", found: {}, pulse: SENSE, last: null, den: null, slip: 0, charms: { frost: 0, echo: 0, feather: 0 } });
    h.s.h = 1.25;
    this.all({ type: "event", kind: "found", id: h.id, by: p.id, name: h.name, x: h.s.x, y: h.s.y, z: h.s.z });
    this.you(h);
    if (!this.list("hider").length) return this.finish("Every hider was found", "seekers");
    this.spread(); this.roster();
  }
  nearest(p) { return this.list("hider").map((h) => [far(h.s, p.s), h]).sort((a, b) => a[0] - b[0])[0]; }
  // The wisp says how warm, in broad steps, and whether the last step was up or down. Anything
  // finer leads a seeker straight there in two minutes. It never says where. A hider
  // under frost is not felt at all, and an echo feels exactly like one of them.
  sense(p) {
    const list = this.list("hider").filter((h) => h.frost <= this.time && h.slip <= this.time).map((h) => [far(h.s, p.s), h.s]);
    if (this.decoy?.till > this.time) list.push([far(this.decoy.s, p.s), this.decoy.s]);
    list.sort((a, b) => a[0] - b[0]);
    if (!list.length) return (p.last = null), this.send(p.id, { type: "event", kind: "sense", heat: -1, trend: 0, high: 0 });
    const [d, s] = list[0], dy = s.y - p.s.y, heat = HEAT.filter((q) => d < q).length, trend = p.last == null ? 0 : Math.sign(heat - p.last);
    p.last = heat;
    this.send(p.id, { type: "event", kind: "sense", heat, trend, high: d < 45 ? (dy > 4 ? 1 : dy < -4 ? -1 : 0) : 0 });
  }

  // ---- Tag ---------------------------------------------------------------------------------
  pitch() {
    const good = this.world.land.sites.filter((s) => ["village", "hamlet", "ruin", "pile", "arch", "camp", "stones"].includes(s.kind) && hypot(s.x, s.z) < 420 && s.y > 3), s = good.length ? good[Math.floor(this.rng() * good.length)] : this.world.home;
    return { x: round(s.x), z: round(s.z), r: 60, name: s.label || null };
  }
  ringSpawns() {
    const w = this.world, out = [], c = this.ring;
    for (let d = 8; d < c.r - 5 && out.length < 8; d += 2.5) for (let i = 0; i < 16 && out.length < 8; i++) { const a = i * 2.4 + d, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = w.height(x, z); if (w.water(x, z) > y - 0.2 || w.col.slope(x, z)[1] < 0.8 || w.col.touches(x, y + 0.75, z, 0.55) || !w.col.clear(x, y + 1, z, x, y + 12, z) || out.some((q) => flat(q, { x, z }) < 5)) continue; out.push({ x, y: y + 0.05, z, yaw: Math.atan2(c.x - x, c.z - z) }); }
    while (out.length < 8) { const s = w.spawns[out.length % w.spawns.length]; if (!out.length) (c.x = round(w.home.x)), (c.z = round(w.home.z)); out.push(out[0] || s); }
    return out;
  }
  become(p, from = null) {
    if (from) (from.role = "runner"), (from.safe = this.time + 3), (from.score += 1);
    p.role = "it"; p.held = this.time + 1.4; p.lunge = 0;
    this.all({ type: "event", kind: "tagged", id: p.id, by: from?.id ?? null, name: p.name, x: p.s.x, y: p.s.y, z: p.s.z });
    this.roster();
  }
  chase(p, dt) {
    p.it += dt;
    if (p.held > this.time) return;
    const reach = p.lunge > this.time ? TAG_RANGE + 0.7 : TAG_RANGE;
    for (const h of this.list("runner")) if (h.safe <= this.time && far(h.s, p.s) < reach && this.col.clear(p.s.x, p.s.y + CHEST, p.s.z, h.s.x, h.s.y + min(CHEST, h.s.h - 0.15), h.s.z)) { this.log("tag", h.s); return this.become(h, p); }
  }

  // ---- Traces ------------------------------------------------------------------------------
  // What a moving hider leaves behind: prints in soft earth, and shaken bushes.
  trace(p) {
    const s = p.s, w = this.world, v = hypot(s.vx || 0, s.vz || 0);
    if (p.role === "seeker" || p.tucked) return;
    if (v > 2 && (p.cool.rustle || 0) < this.time) { const b = w.bushes.find((q) => Math.abs(q.x - s.x) < 3 && flat(q, s) < q.r + 0.1 && Math.abs(q.y - s.y) < 1.2); if (b) (p.cool.rustle = this.time + 1.4), this.noise(b, "bush", 32, p.id); }
    if (p.role !== "hider" || s.mode !== "ground" || Math.abs(s.y - w.height(s.x, s.z)) > 0.3 || (p.step && far(p.step, s) < 0.95)) return;
    p.step = { x: s.x, y: s.y, z: s.z };
    if (this.soft(s.x, s.z, s.y)) this.prints.push({ at: [s.x, s.y, s.z, Math.atan2(s.vx || 0, s.vz || 0)].map((v) => round(v * 100) / 100), t: this.time, to: new Set() });
  }
  soft(x, z, y) { const w = this.world; return y < 3 || y > 104 || w.path[(round((z + 512) / 2)) * 513 + round((x + 512) / 2)] > 0.35; }
  tell() {
    this.prints = this.prints.filter((q) => this.time - q.t < PRINTS).slice(-500);
    if (this.phase !== "seek") return;
    for (const p of this.list("seeker")) {
      const near = this.prints.filter((q) => !q.to.has(p.id) && hypot(q.at[0] - p.s.x, q.at[2] - p.s.z) < 22 && Math.abs(q.at[1] - p.s.y) < 8);
      if (!near.length) continue;
      near.forEach((q) => q.to.add(p.id));
      this.send(p.id, { type: "prints", p: near.map((q) => [...q.at, round(this.time - q.t)]) });
    }
  }
  log(kind, at) { this.tape?.ev.push([round((this.time - this.tape.t0) / this.tape.every), kind, round(at.x), round(at.z)]); }

  state(p, s) {
    if (!s || ![s.x, s.y, s.z, s.yaw].every(Number.isFinite) || this.phase === "load") return;
    p.s.pk = !!s.pk && p.tucked;
    // Curled up means still. Under a box you can shuffle.
    if (p.tucked && p.item == null) return void (p.s.yaw = s.yaw);
    if (far(s, p.s) > 3 + 38 * min(3, this.time - p.moved) && this.phase !== "lobby") return;
    p.moved = this.time;
    p.s = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: String(s.mode).slice(0, 8), h: s.h < 1 ? 0.72 : 1.25, pk: p.s.pk, vx: +s.vx || 0, vy: +s.vy || 0, vz: +s.vz || 0, nx: +s.nx || 0, ny: +s.ny || 0, nz: +s.nz || 0 };
  }
  tick(dt) {
    this.time += dt;
    if (this.phase === "load") { if (this.time >= this.late) this.settle0(); return; }
    if (this.time >= this.ends) {
      if (this.phase === "hide") this.release();
      else if (this.phase === "seek") { const n = this.list("hider").length; this.finish(n > 1 ? `Time! ${n} hiders were never found` : `Time! ${this.list("hider")[0]?.name || "One hider"} was never found`, "hiders"); }
      else if (this.phase === "tag") { const best = [...this.players.values()].sort((a, b) => a.it - b.it)[0]; best.score += 3; this.finish(`${best.name} was "it" the least`, best.id); }
      else if (this.phase === "results") { this.lobby(); this.played = true; }
    }
    // Everyone settled for a moment? Then there is no reason to wait.
    if (this.phase === "hide") { const h = this.list("hider"); if (h.length && !h[0].bot && h.every((p) => p.tucked && this.time - p.since > 2.5)) this.release(); }
    if (this.phase === "tag") for (const p of this.list("it")) this.chase(p, dt);
    if (this.phase === "seek") {
      const total = this.settings.seek || 900, u = min(1, (this.time - this.began) / (total * 0.85));
      let news = false;
      for (const p of this.list("hider")) {
        p.hidden += dt; this.guard(p);
        if (this.time - p.told > RUMOUR && p.slip <= this.time) { const r = 330 * (45 / 330) ** u; if (p.rumour.r > 330 || r < p.rumour.r * 0.97) this.rumour(p, r), (news = true); else p.told = this.time; }
      }
      if (news) this.spread();
      for (const p of this.list("seeker")) {
        if (this.phase !== "seek") break;
        this.reach(p, dt);
        if (this.phase === "seek" && (p.pulse -= dt) <= 0) (p.pulse = SENSE), this.sense(p);
      }
    }
    if (this.phase !== "tag") for (const p of this.players.values()) if (!p.bot && !p.tucked && !this.away(p)) { if (this.phase === "hide" || this.phase === "seek") this.gather(p); this.trace(p); }
    if (this.due.length) { for (const q of this.due.filter((q) => q.t <= this.time)) this.noise(q.at, "acorn", 55, null); this.due = this.due.filter((q) => q.t > this.time); }
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.25; this.tell();
      if (["hide", "seek", "tag"].includes(this.phase) && this.time - this.tape.t0 >= this.tape.f.length * this.tape.every)
        this.tape.f.push(this.tape.who.map(({ id }) => { const p = this.players.get(id); return p ? [round(p.s.x), round(p.s.z), p.role === "seeker" || p.role === "it" ? 1 : p.role === "found" ? 2 : 0] : 0; }));
    }
    this.snap -= dt;
    if (this.snap > 0) return;
    this.snap = max(0, this.snap + 0.05); // keep an even 20 a second
    const r2 = (v) => round(v * 1000) / 1000;
    for (const me of this.players.values()) {
      if (me.bot) continue;
      const seen = [];
      for (const p of this.players.values()) {
        if (p === me || p.role === "found") continue;
        if (this.phase === "hide" && (p.role === "seeker" || me.role === "seeker")) continue;
        if (this.phase === "seek" && p.role === "hider" && me.role === "seeker" && !this.sees(me, p)) continue;
        const kind = p.item == null ? undefined : this.items[p.item].kind, { x, y, z, yaw, mode, h, pk, vx = 0, vy = 0, vz = 0, nx = 0, ny = 0, nz = 0 } = p.s;
        seen.push({ id: p.id, d: p.tucked ? kind : undefined, c: p.tucked ? undefined : kind, l: p.tucked, x: r2(x), y: r2(y), z: r2(z), yaw: r2(yaw), mode, h, pk, vx: r2(vx), vy: r2(vy), vz: r2(vz), nx: r2(nx), ny: r2(ny), nz: r2(nz) });
      }
      this.send(me.id, { type: "snap", t: this.time, p: seen });
    }
  }
}
