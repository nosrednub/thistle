// The referee. One copy runs per room (in the host's browser on GitHub Pages) and is the only
// thing that decides phases, timers, charms, who can be seen and who has been found.
// It has no network code: call join/leave/receive/tick and give it a send(id, message).
//
// Hide and Seek: hiders get time to travel, then settle. Where a hider is when the seekers
// set out becomes their den. Leaving it puts up birds the whole island can see, except once a
// round, when they may slip away unseen. Seekers have a wisp that warms and cools, and a
// search area: a circle on the land that closes in as time passes. Outlast the clock and you win.
// Tag: a smaller ring. "It" is told which way the nearest runner lies. Whoever is tagged turns to stone
// for a while, so that everybody can get away, and then does the chasing.
// Star hunt: twelve stars come down around a campfire. Alone it is a race against your best time.
// Sardines: one hides, everyone looks, and whoever finds them squeezes in too.
//
// The Three Ways Race: row, dive, run, ride the wind and glide home. See race.js and course.js.
// Honey Hush: creep past a sleeping bear and carry off its honey. See honey.js.
//
// Rounds follow on from each other wherever people happen to be. Nobody is moved unless they
// are far from the campfire everybody is meeting at.
import { makeWorld, newSeed, stream, fingerprint } from "./world.js";
import { starfield } from "./extras.js";
import { under, vacant } from "./hideouts.js";
import { who, height } from "./cast.js";
import * as hush from "./honey.js";
import * as race from "./race.js";
import { Brain, SKILLS, NAMES } from "./bots.js";
import { FRIENDS, HELP, friendsFor, thank, lead } from "./friends.js";
import { within, lodge, shelter, leaning, lying, doorway, at as beside, facing, grips, hung, wardrobe, within_ as shutIn, before, niche, DRAUGHT, HEAVE, rolled, span, handy, bumps } from "./things.js";

// Which rules this is. Islands have a VERSION of their own, so a change here never alters one.
export const RULES = 16, NEAR = 150, GONE = 60;
export const DEN = 12, SLIP = 60, FROST = 75, FIND_RANGE = 1.8, TAG_RANGE = 1.6, ARM_RANGE = 3.4;
// Tag: how long the tagged stand as stone, how long the first of them does, and how near the scent fades out
export const STONE = 15, LEAD = 10, CLOSE = 12;
export const HEAT = [420, 260, 160, 90, 45, 20]; // metres; closer than each is one step warmer
// Holding a wardrobe shut from inside: how long somebody has to pull, and how often it rattles
export const PULL = 3; const RATTLE = 0.75;
const SEARCH = 0.8, SENSE = 3, CHEST = 0.7, PRINTS = 80, SIGHT = 190;
// How much help seekers get: the first and last size of the search area in metres, how often it
// shrinks, and how long the wisp rests after being asked. Alone you always get plenty.
export const CLUES = { few: [330, 45, 40, 45], some: [190, 26, 30, 20], many: [120, 15, 25, 10] };
// Every game can be started alone: computer players make up the numbers. FILL is how many play in all when
// the host leaves it to the referee, first for somebody alone and then for a group.
export const MODES = { hide: 1, tag: 1, stars: 1, honey: 1, sardines: 1, race: 1 };
const FILL = { tag: [3, 2], sardines: [4, 3], race: [4, 4] };
export const DEFAULTS = { bots: 0, skill: "normal", mode: "hide", hide: 120, seek: 0, tag: 240, even: false, clues: "some" };
const STARS = 480, stand = (s) => ({ ...s, mode: "ground", h: 1.25 });
export const CHARMS = { frost: ["Frost", "Ember"], echo: ["Echo", "Owl"], feather: ["Feather", "Gust"] };
const { hypot, min, max, round, PI } = Math, far = (a, b) => hypot(a.x - b.x, a.y - b.y, a.z - b.z), flat = (a, b) => hypot(a.x - b.x, a.z - b.z), num = (v, lo, hi, d) => (Number.isFinite(v) ? min(hi, max(lo, v)) : d);
export { within, lodge };

export class Room {
  // grow(seed): a world, or a promise of one. daily: the same three critters for everyone.
  constructor(send, { seed = "Amber", world, grow = makeWorld, rng = Math.random, daily = false, before = null } = {}) {
    // Nobody writes to a computer player
    Object.assign(this, { send: (id, m) => this.players.get(id)?.bot || send(id, m), brains: new Map(), pals: new Map(), rng, daily, grow, players: new Map(), phase: "lobby", time: 0, ends: Infinity, round: 0, snap: 0, slow: 0, host: null, ring: null, meet: null, stars: null, honey: null, race: null, used: new Set() });
    this.before = before; // the room this one carries on from, if its host has left: { settings, players }
    this.settings = { ...DEFAULTS, ...before?.settings, seed: String(seed) };
    this.enter(world || makeWorld(this.settings.seed));
  }
  enter(world) { this.world = world; this.print = fingerprint(world); this.used.clear(); this.meet = world.hearths[0]; this.tidy(); }
  // The caves are smaller than an island, so their search areas are too.
  clue() { const c = CLUES[this.humans().length < 2 ? "many" : this.settings.clues] || CLUES.some; return this.world.deep ? [c[0] * 0.55, ...c.slice(1)] : c; }
  humans() { return [...this.players.values()].filter((p) => !p.bot); }
  // The campfire that is least far for everybody.
  gathering() { const all = this.humans(), far = (h) => all.reduce((t, p) => t + flat(p.s, h), 0); this.meet = all.length ? this.world.hearths.reduce((a, b) => (far(b) < far(a) ? b : a)) : this.world.hearths[0]; }
  // A free place by the fire
  beside(i) { const { spots } = this.meet, all = [...this.players.values()]; for (let k = 0; k < spots.length; k++) { const s = spots[(i + k) % spots.length]; if (all.every((p) => flat(p.s, s) > 0.8)) return s; } return spots[i % spots.length]; }
  place(p, at) { p.s = stand(at); p.moved = this.time; p.odd = null; if (!p.bot) this.send(p.id, { type: "place", ...at }); }
  tidy() {
    this.col = this.world.col.fork();
    this.items = this.world.items.map((q) => ({ ...q, by: null, moved: false }));
    for (const q of this.items) lodge(this.world, this.col, q);
    this.slats = this.items.filter((q) => q.kind === "slat"); this.rocks = this.items.filter((q) => q.kind === "roller");
    this.clean();
    for (const p of this.players.values()) (p.item = null), (p.tucked = false);
  }
  // Between rounds the island stays as people left it. Only tracks and charms are renewed.
  clean() { this.prints = []; this.due = []; this.taken = this.world.charms.map(() => 0); this.decoy = null; this.friends = []; }
  // Animals are told of as they are, and those on the move go out with every snapshot.
  zoo() { const r = (v) => round(v * 100) / 100; return { type: "friends", list: this.friends.map(({ id, kind, x, y, z, yaw, state }) => ({ id, kind, x: r(x), y: r(y), z: r(z), yaw: r(yaw), state })) }; }
  things() { return { type: "items", all: true, items: this.items.filter((q) => q.moved).map((q) => this.show(q)) }; }
  all(m, but) { for (const p of this.players.values()) if (!p.bot && !but?.(p)) this.send(p.id, m); }
  list(role) { return [...this.players.values()].filter((p) => p.role === role); }
  // While hiders travel, seekers are off learning the land and hear nothing of them.
  away(p) { return this.phase === "hide" && p.role === "seeker"; }
  // The wardrobe somebody is in, if they are, and who is holding its door from inside
  closet(p) { return p.item == null ? wardrobe(p.s, this.slats) : null; }
  holder(q) { for (const h of this.players.values()) if (h.tucked && h.item == null && shutIn(q, h.s)) return h; return null; }
  // Shut away: nothing of them can be seen or touched from outside
  shutAway(h, from) { const q = this.closet(h); return !!q && !q.open && !shutIn(q, from.s); }
  roster() {
    const left = Number.isFinite(this.ends) ? max(0, this.ends - this.time) : null;
    this.all({ type: "room", phase: this.phase, left, host: this.host, settings: this.settings, round: this.round, ring: this.ring, meet: this.meet.id, players: [...this.players.values()].map(({ id, name, color, look, kind, role, tucked, bot, npc, score, it, stars, lost }) => ({ id, name, color, look, kind, role, ready: this.phase === "hide" && tucked, bot, ...(npc ? { npc } : null), score, it: round(it || 0), stars: stars || 0, ...(lost ? { lost: true } : null) })) });
  }
  // Others are told a thing is gone, never who has it.
  show(q) { const { id, kind, x, y, z, yaw, open, tilt, t } = q, r = (v) => round(v * 100) / 100; return q.by == null ? { id, kind, x: r(x), y: r(y), z: r(z), yaw: r(yaw), ...(open == null ? null : { open }), ...(tilt == null ? null : { tilt: r(tilt) }), ...(t == null ? null : { t: round(t * 1000) / 1000 }) } : { id, kind, gone: true }; }
  loose(...list) { for (const q of list) q.moved = true; this.all({ type: "items", items: list.map((q) => this.show(q)) }, (p) => this.away(p)); }
  charms() { return this.taken.map((t) => (t > this.time ? 1 : 0)).join(""); }
  you(p) {
    if (p.bot) return;
    this.send(p.id, { type: "you", honey: !!p.honey, shy: !!p.shy, stone: max(0, p.stone - this.time), kind: p.item == null ? null : this.items[p.item].kind, tucked: p.tucked, statue: this.plinth(p)?.id ?? null, acorns: p.acorns, ask: max(0, (p.cool.ask || 0) - this.time), charms: p.charms, slips: p.slips, slip: max(0, p.slip - this.time), frost: max(0, p.frost - this.time), den: p.den && this.phase === "seek" && p.role === "hider" ? p.den : null, x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw });
  }
  fresh(kind = 0) { return { item: null, tucked: false, acorns: (!this.settings.even && who(kind).acorns) || 3, stars: 0, honey: false, shy: false, place: 0, leg: 0, home: 0, from: 0, prev: null, odd: null, joined: false, charms: { frost: 1, echo: 0, feather: 0 }, slips: 1, slip: 0, frost: 0, den: null, pull: null, wary: 0, pulse: 1, last: null, found: {}, cool: {}, hidden: 0, foundBy: null, it: 0, stone: 0, lunge: 0, rumour: null, moved: this.time }; }
  // was: who they were in the room before this one, and where they stand
  join(id, name, look = 0, kind = 0, was = null) {
    if (this.humans().length >= 8) return this.send(id, { type: "full" });
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) color++;
    if (!this.players.size) this.host = id;
    const s = this.beside(color), role = this.phase === "seek" ? "seeker" : this.phase === "hide" ? (this.squash ? "seeker" : "hider") : this.phase === "tag" ? "runner" : this.phase === "stars" ? "hunter" : this.phase === "honey" ? "sneak" : this.phase === "race" ? "racer" : "free";
    const old = was && this.before?.players.find((p) => p.id === was.id), stay = old && this.phase === "lobby" && was.seed === this.settings.seed && was.at;
    const at = this.phase === "tag" ? this.ringSpawns()[color % 8] : stay ? { x: num(stay.x, -600, 600, s.x), y: num(stay.y, -300, 600, s.y), z: num(stay.z, -600, 600, s.z), yaw: num(stay.yaw, -7, 7, 0) } : s; kind = num(kind | 0, 0, 20, 0);
    this.players.set(id, { id, name: String(name || "Wanderer").replace(/[^\p{L}\p{N} _.-]/gu, "").slice(0, 16) || "Wanderer", color, look: num(look | 0, 0, 20, 0), kind, score: old?.score || 0, n: 0, ...this.fresh(kind), role, s: stand(at) });
    const p = this.players.get(id);
    if (role === "seeker") p.charms = { frost: 0, echo: 0, feather: 0 };
    if (role === "racer") { race.line(this, p, color); return this.greet(p, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, way: true }); }
    this.greet(p, at, !!stay);
  }
  greet(p, at, back = false) {
    this.send(p.id, { type: "welcome", id: p.id, seed: this.phase === "load" ? this.coming : this.settings.seed, print: this.phase === "load" ? null : this.print, spawn: at, back });
    if (this.phase === "load") this.waiting.add(p.id);
    else { this.send(p.id, this.things()); this.send(p.id, { type: "charms", on: this.charms() }); this.send(p.id, this.zoo()); if (this.stars) this.send(p.id, this.sky()); if (this.honey) this.send(p.id, hush.show(this.honey)); if (this.race) this.send(p.id, race.show(this, p)); this.you(p); if (this.phase === "seek") this.spread(); }
    this.roster();
  }
  // A link that drops is usually back within seconds. Keep their place until it is clear it will not be.
  lose(id) { const p = this.players.get(id); if (!p) return; p.lost = this.time; if (this.phase === "load") this.ready(id); this.roster(); }
  back(id) { const p = this.players.get(id); if (!p) return false; p.lost = 0; p.moved = this.time; this.greet(p, { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw }, true); return true; }
  leave(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.letGo(p);
    this.players.delete(id);
    if (this.phase === "load") this.ready(id);
    else if (!this.humans().length) this.lobby();
    else if (this.phase === "hide" || this.phase === "seek") {
      if (!this.list("seeker").length) this.squash && this.list("hider").length > 1 ? this.finish("Everyone squeezed in") : this.finish("The seeker left");
      else if (!this.list("hider").length) this.finish(this.phase === "hide" ? "Everyone left" : "Every hider was found", "seekers");
    } else if (this.phase === "tag") { const left = [...this.players.values()]; if (left.length < 2) this.finish("Not enough players to go on"); else if (!this.list("it").length) this.become(left[0]); }
    else if (["stars", "honey"].includes(this.phase) && !this.humans().length) this.finish("Everyone left");
    this.roster();
  }

  // ---- Worlds --------------------------------------------------------------------------
  // A different world. Everybody grows their own copy; the game goes on once all have it.
  change(seed, then = null) {
    this.phase = "load"; this.ends = Infinity; this.ring = null; this.stars = null; this.honey = null; this.race = null; this.then = then;
    this.coming = String(seed).slice(0, 24);
    for (const p of [...this.players.values()]) p.bot ? this.players.delete(p.id) : (p.role = "free");
    this.waiting = new Set([...this.players.keys()]); this.late = this.time + 90; this.next = null;
    this.all({ type: "world", seed: this.coming });
    this.roster();
    const w = this.grow(this.coming), want = this.coming, take = (w) => { if (this.coming === want && this.phase === "load") (this.next = w), this.settle0(); };
    w?.then ? w.then(take) : take(w);
  }
  ready(id) { if (this.phase === "load") this.waiting.delete(id), this.settle0(); }
  settle0() {
    if (!this.next || (this.waiting.size && this.time < this.late)) return;
    this.settings.seed = this.coming; this.phase = "lobby"; this.enter(this.next); this.next = null;
    [...this.players.values()].forEach((p) => Object.assign(p, this.fresh(p.kind), { moved: this.time, s: stand(this.meet.spots[p.color % this.meet.spots.length]) }));
    const then = this.then; this.then = null;
    this.lobby(); then?.call(this);
  }
  // Another round from here, or, if the host asks for it, on an island nobody has seen.
  start(fresh = false) {
    if (fresh) (this.daily = false), this.change(newSeed(this.rng), this.begin); else this.begin();
  }
  begin() {
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    this.brains.clear(); if (!this.players.size) return;
    this.round++;
    this.clean(); this.gathering(); this.company();
    const all = [...this.players.values()];
    const { mode } = this.settings, tag = mode === "tag" && all.length > 1, stars = mode === "stars", honey = mode === "honey", racing = mode === "race", squash = (this.squash = mode === "sardines" && all.length > 2);
    if (tag || honey || racing) all.forEach((p) => { this.letGo(p); if (racing) (p.tucked = false), this.you(p); });
    this.ring = tag ? this.pitch() : null;
    this.stars = stars ? starfield(this.world, this.meet).map((q) => ({ ...q, by: null })) : null;
    this.honey = honey ? hush.lay(this) : null; if (honey && !this.honey) return void this.send(this.host, { type: "event", kind: "nolair" });
    this.race = racing ? race.lay(this) : null; if (racing && !this.race) { for (const p of all) if (p.npc) this.players.delete(p.id); return void this.send(this.host, { type: "event", kind: "nocourse" }); }
    // Only those who are far from the others are brought along. A daily search always sets out from home.
    const spawns = {}, ring = tag ? this.ringSpawns() : null, bring = (p) => (p.npc || this.daily ? true : tag ? flat(p.s, this.ring) > this.ring.r - 2 : all.length > 1 && flat(p.s, this.meet) > NEAR);
    if (!racing) all.forEach((p, i) => { if (!bring(p)) return; this.letGo(p); const at = this.daily ? this.world.spawns[i % this.world.spawns.length] : tag ? ring[i % ring.length] : this.beside(i); p.s = stand(at); p.moved = this.time; spawns[p.id] = at; });
    // Whoever has waited longest seeks next.
    const first = [...all].sort((a, b) => (a.sought || 0) - (b.sought || 0))[0];
    first.sought = this.round;
    all.forEach((p) => Object.assign(p, this.fresh(p.kind), { item: p.item, role: stars ? "hunter" : honey ? "sneak" : racing ? "racer" : p === first ? (tag ? "it" : squash ? "hider" : "seeker") : tag ? "runner" : squash ? "seeker" : "hider" }, p.s.mode === "climb" ? null : { s: { ...p.s, h: 1.25 } }));
    for (const p of this.list("seeker")) p.charms = { frost: 0, echo: 0, feather: 0 };
    this.phase = tag ? "tag" : stars ? "stars" : honey ? "honey" : racing ? "race" : "hide"; if (racing) all.forEach((p, i) => { race.line(this, p, i); spawns[p.id] = { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, way: true }; }); if (squash) first.slips = 0;
    this.began = this.time;
    this.ends = this.time + (tag ? this.settings.tag : stars ? STARS : honey ? hush.HONEY.time : racing ? race.RACE.count + race.RACE.time : this.settings.hide);
    if (honey) this.players.set("bear", { ...this.fresh(), n: 0, id: "bear", bot: true, name: "Old Bramble", color: 7, look: 0, kind: 3, role: "bear", score: 0, s: hush.bear(this.honey) });
    if (tag) first.stone = this.time + LEAD;
    else if (all.length === 1 && !stars && !honey && !racing) this.practice();
    if (squash && first.npc) this.stow(first);
    for (const p of all) if (p.npc) this.brains.set(p.id, new Brain(this, p, this.settings.skill)), p.role === "it" && (this.pals.get(p.id).sought = this.round);
    this.tape = { who: [...this.players.values()].map(({ id, name, color }) => ({ id, name, color })), f: [], ev: [], t0: this.time, every: max(1, ((tag ? this.settings.tag : stars || honey ? STARS : racing ? race.RACE.time : this.settings.hide + (this.settings.seek || 900)) / 400)) };
    this.all({ type: "start", mode: this.settings.mode, spawns });
    this.all(this.things()); if (stars) this.all(this.sky()); if (honey) this.all(hush.show(this.honey)); if (racing) this.all(race.show(this)), this.guides();
    this.all({ type: "charms", on: this.charms() });
    all.forEach((p) => this.you(p));
    this.roster();
  }
  // Something small sits where the short way of the race begins
  guides() { const g = this.race.guide; this.friends = g ? [{ id: 0, kind: "robin", x: g.x, y: g.y, z: g.z, yaw: 0, state: "sing", t: 0 }] : []; this.all(this.zoo()); }
  // Computer players, for games that need more people than there are
  company() {
    const { mode, bots } = this.settings, n = this.humans().length, fill = FILL[mode]; if (!fill) return;
    for (let i = 0, want = min(8 - n, max(bots, fill[n < 2 ? 0 : 1] - n)); i < want; i++) {
      const id = "npc" + i, used = new Set([...this.players.values()].map((p) => p.color)); let color = 7; while (used.has(color)) color--;
      const old = this.pals.get(id) || { name: NAMES[(this.round + i * 3) % NAMES.length], kind: Math.floor(this.rng() * 8), sought: 0 }; this.pals.set(id, old);
      this.players.set(id, { id, bot: true, npc: true, name: old.name, color, look: 0, kind: old.kind, score: 0, sought: old.sought, n: 0, ...this.fresh(old.kind), role: "free", s: stand(this.beside(i + n)) });
    }
  }
  // A computer player who is the sardine has already found somewhere, with a way in that anybody can take.
  stow(p) {
    const fit = this.world.spots.filter((s) => { const d = flat(s, this.meet); return s.statue == null && s.rock == null && !s.drowned && !/wardrobe|cupboard|lil/.test(s.owner) && d > 55 && d < 230; }), s = fit[Math.floor(this.rng() * fit.length)] || this.world.spots[0];
    p.tucked = true; p.s = { x: s.x, y: s.y, z: s.z, yaw: this.rng() * 6, mode: "ground", h: 0.72 }; this.pals.get(p.id).sought = this.round; this.ends = this.time + 5;
  }
  sky() { return { type: "stars", list: this.stars.map((q) => [q.x, q.y, q.z, q.by == null ? 0 : 1]) }; }
  // Whoever touches a star has it.
  hunt(p) {
    this.stars.forEach((q, i) => {
      if (q.by != null || Math.abs(q.x - p.s.x) > 2 || hypot(q.x - p.s.x, q.y - p.s.y - 0.75, q.z - p.s.z) > 1.7) return;
      q.by = p.id; p.stars++; p.score++;
      const left = this.stars.filter((s) => s.by == null).length; this.log("star", q);
      this.all({ type: "event", kind: "star", i, id: p.id, name: p.name, left });
      if (!left && this.phase === "stars") this.finish(this.humans().length > 1 ? this.most() : "Every star found");
    });
  }
  most() { const all = this.humans().sort((a, b) => b.stars - a.stars); return all[1] && all[0].stars === all[1].stars ? "A tie for the most stars" : `${all[0].name} found the most stars`; }
  // Alone: three critters, already hidden within a decent walk of where you are now.
  practice() {
    const r = this.daily ? stream(this.settings.seed, "daily") : stream(this.settings.seed, "practice", this.round, this.rng()), me = this.daily ? this.world.home : this.humans()[0].s, about = (used) => this.world.spots.filter((s) => { const d = flat(s, me); return d > 50 && d < 260 && !s.drowned && !(used && this.used.has(s.id)); }), fresh = about(!this.daily), spots = r.shuffle(fresh.length > 8 ? fresh : about(false));
    ["Clover", "Bramble", "Fern"].forEach((name, i) => {
      const s = spots.find((s) => !s.used && [...this.players.values()].every((p) => !p.bot || flat(p.s, s) > 70)) || spots[i], id = "bot" + i;
      if (!s) return;
      s.used = true; this.used.add(s.id);
      const rock = this.items[s.rock]; if (rock) (rock.t = 1), lodge(this.world, this.col, rock), this.loose(rock);
      this.players.set(id, { ...this.fresh(), n: 0, id, bot: true, name, color: 5 + i, look: 0, kind: 1 + ((i * 2 + this.round) % 7), role: "hider", tucked: true, statue: s.statue ?? null, score: 0, s: { x: s.x, y: s.y, z: s.z, yaw: s.statue == null ? r.next() * 6 : s.yaw, mode: "ground", h: s.statue == null ? 0.72 : 1.25 }, where: `${s.owner} in ${s.region}` });
    });
    for (const s of spots) delete s.used;
    this.ends = this.time + 3;
  }
  release() {
    this.phase = "seek";
    this.began = this.time;
    // Alone against the critters there is no hurry
    this.ends = this.settings.seek && this.humans().length > 1 ? this.time + this.settings.seek : Infinity;
    for (const h of this.list("hider")) (h.den = { x: h.s.x, y: h.s.y, z: h.s.z }), this.rumour(h, this.clue()[0]);
    // Seekers set out from wherever they are, and learn what has been moved meanwhile.
    for (const p of this.list("seeker")) this.send(p.id, this.things());
    this.all({ type: "charms", on: this.charms() });
    this.friends = friendsFor(this.world, this.daily ? 0 : this.round, this.meet); this.all(this.zoo());
    this.all({ type: "event", kind: "release" });
    for (const p of this.players.values()) this.you(p);
    this.spread();
    this.roster();
  }
  finish(why, side = null) {
    const took = this.phase === "hide" ? 0 : this.time - this.began, tag = this.phase === "tag";
    if (side === "hiders") for (const p of this.list("hider")) p.score += 3;
    const stars = this.phase === "stars", honey = this.phase === "honey", racing = this.phase === "race", squash = this.squash && !tag && !stars && !honey && !racing, run = this.race, of = run ? run.gates.length : 0, fire = this.meet.id; this.race = null; if (racing) (this.friends = []), this.all(this.zoo());
    this.phase = "results"; if (racing) race.tidy(this); this.gathering();
    this.ends = this.time + 90;
    this.all({ type: "results", why, side, took, tag, stars: stars ? this.stars.length : 0, honey: honey ? this.honey.total : 0, race: of, squash, fire, seed: this.settings.seed, daily: this.daily, players: [...this.players.values()].filter((p) => p.role !== "bear").map((p) => ({ id: p.id, name: p.name, color: p.color, role: p.role, foundBy: p.foundBy, lasted: round(p.hidden), near: p.near || 0, it: round(p.it || 0), stars: p.stars, place: p.place, leg: p.leg, home: round(p.home * 10) / 10, where: p.where || null, at: p.role === "hider" ? [round(p.s.x), round(p.s.z)] : null })) });
    // The replay goes out in pieces: one message may not be larger than about 16 KB.
    const { who, f, ev, every } = this.tape, size = 80, parts = max(1, Math.ceil(f.length / size));
    for (let i = 0; i < parts; i++) this.all({ type: "replay", part: i, of: parts, f: f.slice(i * size, (i + 1) * size), ...(i ? null : { who, ev, every }) });
    this.roster();
  }
  // Nothing is under way. Nobody is moved.
  lobby() {
    this.phase = "lobby"; this.ends = Infinity; this.ring = null; this.stars = null; this.honey = null; this.race = null; this.squash = false; race.tidy(this);
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id); else p.role = "free";
    this.clean(); this.gathering();
    this.all(this.things()); this.all(this.zoo());
    this.all({ type: "charms", on: this.charms() });
    for (const p of this.players.values()) this.you(p);
    this.roster();
  }

  // ---- Seeing --------------------------------------------------------------------------
  // Can this seeker know where that hider is? If not, the position is never sent.
  sees(seeker, h) {
    const a = seeker.s, b = h.s, d = far(a, b);
    if (this.shutAway(h, seeker) || this.veiled(h, seeker, 6)) return false;
    if (d < 2.6) return true;
    if (d > SIGHT) return false;
    // Low in the leaves or the long grass, you have to be nearly trodden on.
    if (b.h < 1 && h.item == null && d > 5 && this.leafy(b)) return false;
    const top = height(h.kind, b.h), wide = h.item == null ? [0] : [0, -0.6, 0.6], sx = (b.z - a.z) / d, sz = (a.x - b.x) / d;
    for (const up of [height(seeker.kind, a.h) * 0.84, 2.2]) for (const w of wide) for (const to of d > 70 ? [top * 0.56] : [0.25, top * 0.56, h.item == null ? top : 1.15])
      if (this.col.clear(a.x, a.y + up, a.z, b.x + sx * w, b.y + to, b.z + sz * w)) return true;
    return false;
  }
  leafy(s) { return (Math.abs(s.y - this.world.height(s.x, s.z)) < 0.4 && this.world.grassAt(s.x, s.z) > 0.75) || this.pads(s) || this.world.bushes.some((q) => Math.abs(q.x - s.x) < 2 && far(q, s) < q.r + 0.1); }

  // Under the lily pads, with only bubbles to show for it
  pads(s) { return this.world.lilies.some((q) => flat(q, s) < q.r && s.y < q.y - 1); }

  // ---- What players ask for --------------------------------------------------------------
  receive(id, m) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== "object") return;
    if (m.type === "ready") return this.ready(id);
    if (m.type === "state") return this.state(p, m.s);
    // Whatever somebody does, they do it from where they are at that moment.
    if (m.s) this.state(p, m.s);
    if (m.type === "look") return (p.look = num(m.look | 0, 0, 20, 0)), (p.kind = num(m.kind | 0, 0, 20, 0)), this.roster();
    const idle = this.phase === "lobby" || this.phase === "results";
    // From one campfire to another, between rounds only
    // Wedged somewhere with no way out: back to the nearest campfire, once a minute at most.
    if (m.type === "unstick" && this.phase === "race") { if ((p.cool.stuck || 0) > this.time || p.home || this.time < this.race.go) return; p.cool.stuck = this.time + race.RACE.back; return race.rescue(this, p); }
    if (m.type === "unstick" && this.phase !== "load" && !this.away(p)) {
      if ((p.cool.stuck || 0) > this.time) return void this.send(p.id, { type: "event", kind: "wait", left: Math.ceil(p.cool.stuck - this.time) });
      p.cool.stuck = this.time + 60; const h = [...this.world.hearths].sort((a, b) => far(a, p.s) - far(b, p.s))[0]; this.letGo(p); p.tucked = false; this.you(p); return this.place(p, h.spots.find((s) => this.humans().every((o) => o === p || flat(o.s, s) > 0.8)) || h.spots[0]);
    }
    if (m.type === "travel" && idle && Number.isInteger(m.to) && this.world.hearths[m.to]) { const h = this.world.hearths[m.to]; this.letGo(p); p.tucked = false; this.you(p); return this.place(p, h.spots.find((s) => this.humans().every((o) => o === p || flat(o.s, s) > 0.8)) || h.spots[0]); }
    if (id === this.host) {
      if (m.type === "start" && idle) return this.start(m.fresh === true);
      if (m.type === "stop" && this.phase !== "load") {
        // With no time limit, this is how a good hider wins: the others give up looking.
        const left = this.list("hider"); if (this.phase === "seek" && !this.settings.seek && !this.squash && this.humans().length > 1 && left.length) return this.finish(left.length > 1 ? `${left.length} hiders were never found` : `${left[0].name} was never found`, "hiders");
        return this.lobby();
      }
      if (m.type === "settings" && idle) {
        const s = this.settings;
        if (Object.hasOwn(MODES, m.mode)) s.mode = m.mode;
        s.hide = num(m.hide, 10, 600, s.hide); s.seek = m.seek === 0 ? 0 : num(m.seek, 60, 3600, s.seek); s.tag = num(m.tag, 60, 1800, s.tag);
        if (typeof m.even === "boolean") s.even = m.even; if (Number.isInteger(m.bots)) s.bots = num(m.bots, 0, 5, 0); if (Object.hasOwn(SKILLS, m.skill)) s.skill = m.skill;
        if (Object.hasOwn(CLUES, m.clues)) s.clues = m.clues;
        if (m.seed && String(m.seed).slice(0, 24) !== s.seed) return (this.daily = false), this.change(m.seed);
        return this.roster();
      }
    }
    if (m.type === "door" && p.role !== "found" && this.phase !== "load" && !this.away(p)) return this.swing(p, m.id, m.shut === true);
    if (m.type === "roll" && p.role !== "found" && this.phase !== "load" && !this.away(p)) return this.shove(p, m.id, m.dir);
    if (this.phase === "race") return void (m.type === "lift" ? this.lift(p) : m.type === "drop" && this.setDown(p));
    if (p.role === "found" || this.phase === "load" || ["tag", "stars", "honey"].includes(this.phase) || this.away(p)) return void (m.type === "lunge" && p.role === "it" && (p.lunge = this.time + 0.4));
    if (m.type === "lift") return this.lift(p);
    if (m.type === "drop") return this.setDown(p);
    if (m.type === "charm") return this.use(p, m.kind);
    if (m.type === "ask") return this.ask(p);
    if (m.type === "help") return this.help(p, m.id);
    if (p.role === "seeker") return;
    if (m.type === "stepin") return this.stepIn(p, m.id);
    if (m.type === "pose") return this.pose(p, m.id);
    if (m.type === "tuck" && !p.tucked) this.tuck(p, true);
    else if (m.type === "untuck" && p.tucked) this.tuck(p, false);
    else if (m.type === "throw") this.throw(p, +m.yaw, +m.pitch);
    else if (m.type === "slip") this.slipAway(p);
  }
  // A door swings away from you as you walk into it, and can be shut again behind you. Both are heard.
  swing(p, id, shut) {
    const q = this.items[id]; if (!Number.isInteger(id) || !hung(q?.kind) || !!q.open !== shut || !beside(q, p.s, q.kind === "slat" ? 2 : 3)) return;
    if (q.kind === "slat") return this.latch(p, q, shut);
    if (shut && [...this.players.values()].some((o) => { const f = facing(q, o.s); return Math.abs(f.off) < 0.42 && Math.abs(f.side) < 1 && Math.abs(f.up) < 1.5; })) return this.send(p.id, { type: "event", kind: "noroom", door: true });
    q.open = shut ? 0 : facing(q, p.s).off > 0 ? 1 : -1;
    lodge(this.world, this.col, q); this.loose(q);
    this.noise({ ...doorway(q), y: q.y + 1 }, "door", 42, p.id);
  }
  // A wardrobe opens at once, unless somebody inside is holding on. Then you have to keep pulling.
  latch(p, q, shut) {
    const h = this.holder(q), mine = shutIn(q, p.s);
    if (!shut && h && h !== p && !mine) { if (p.pull?.id !== q.id) (p.pull = { id: q.id, t: 0, next: 0 }), this.send(p.id, { type: "event", kind: "pulling", id: q.id, need: PULL }); return; }
    if (shut && this.jammed(q)) return this.send(p.id, { type: "event", kind: "noroom", door: true });
    this.door(q, !shut, p.id);
  }
  jammed(q) { return [...this.players.values()].some((o) => { const f = facing(q, o.s); return Math.abs(f.off) < 0.36 && Math.abs(f.side) < 0.7 && Math.abs(f.up) < 1.5; }); }
  door(q, open, by = null) { q.open = open ? -1 : 0; lodge(this.world, this.col, q); this.loose(q); this.noise({ ...doorway(q), y: q.y + 1 }, "door", 14, by); }
  // Both of them hear it rattle. Let go of the handle and it is pulled shut again.
  tug(dt) {
    for (const p of this.players.values()) if (p.pull) {
      const q = this.items[p.pull.id], f = facing(q, p.s), off = q.open || !this.holder(q);
      if (off || p.role === "found" || f.off < 0 || f.off > 1.9 || Math.abs(f.side) > 1.2 || Math.abs(f.up) > 1.3) { p.pull = null; this.send(p.id, { type: "event", kind: "pulling", id: null }); if (off && !q.open) this.door(q, true); continue; }
      if ((p.pull.t += dt) >= PULL) { p.pull = null; this.send(p.id, { type: "event", kind: "pulling", id: null }); this.log("near", p.s); this.door(q, true); continue; }
      if (p.pull.t >= p.pull.next) { p.pull.next += RATTLE; const c = doorway(q); this.all({ type: "event", kind: "rattle", id: q.id, x: c.x, y: q.y + 1, z: c.z }, (o) => this.away(o) || far(o.s, c) > 22); }
    }
  }
  // A page says it is leaning on a round stone, over and over while it does. Rolling one aside always
  // wins, so nobody can be shut in, or out, by somebody holding it.
  shove(p, id, dir) {
    const q = this.items[id]; if (!Number.isInteger(id) || q?.kind !== "roller" || ![1, 0, -1].includes(dir) || p.tucked || !handy(q, p.s) || (dir > 0 && q.push?.dir < 0 && q.push.by !== p.id)) return;
    if (!dir) return void (q.push?.by === p.id && (q.push.till = this.time)); // let go
    q.push = { dir, by: p.id, till: this.time + 0.35, told: q.push?.told ?? 0 };
  }
  roll(dt) {
    for (const q of this.rocks) if (q.push) {
      const { dir, till } = q.push, was = q.t, over = this.time > till; if (!over) q.t = max(0, min(1, q.t + (dir * HEAVE * dt) / span(q)));
      if (q.t !== was) Object.assign(q, rolled(q));
      if (dir > 0 && q.t !== was && ([...this.players.values()].some((o) => o.role !== "found" && bumps(q, o.s)) || this.items.some((o) => shelter(o.kind) && o.by == null && bumps(q, o, 0.42)))) (q.t = was), Object.assign(q, rolled(q));
      if (q.t !== was) lodge(this.world, this.col, q);
      if (over || (q.push.told -= dt) <= 0) (q.push.told = 0.1), this.loose(q); if (over) q.push = null;
    }
  }
  // Behind a hanging cloth, only somebody who gets down and looks can tell
  veiled(h, from, near) { if (h.s.h >= 1 || h.item != null) return false; const q = under(this.world, h.s); return !!q?.cloth && far(h.s, from.s) > 0.75 && !(from.s.h < 1 && far(h.s, from.s) < near); }
  // A cloth stirs whenever somebody goes in or comes out
  stir(p) { const q = p.s.mode === "climb" ? null : under(this.world, p.s), id = q && q.y + 0.6 > p.s.y ? q.id : null; if ((p.beneath ?? null) === id) return; const was = p.beneath; p.beneath = id; const c = this.world.covers[id ?? was]; if (c.cloth) this.all({ type: "event", kind: "stir", id: c.id, x: c.x, y: c.y, z: c.z }, (o) => o === p || this.away(o) || far(o.s, c) > 16); }
  fidget(p) { if (this.plinth(p)) return; // it blinks instead
    const q = this.closet(p); q && !q.open ? this.all({ type: "event", kind: "rattle", id: q.id, x: q.x, y: q.y + 1, z: q.z }, (o) => this.away(o) || far(o.s, q) > 22) : this.noise({ x: p.s.x, y: p.s.y, z: p.s.z }, "bush", 36, p.id); }
  // Step into a wardrobe and pull it shut, in one go
  stepIn(p, id) {
    const q = this.items[id]; if (!Number.isInteger(id) || q?.kind !== "slat" || p.tucked || p.item != null || p.s.mode !== "ground" || (before(p.s, [q], 2.1) !== q && !shutIn(q, p.s))) return;
    if (!shutIn(q, p.s) && !this.col.clear(p.s.x, p.s.y + 0.5, p.s.z, doorway(q).x + Math.sin(q.yaw) * 0.12, q.y + 0.6, doorway(q).z + Math.cos(q.yaw) * 0.12)) return;
    if (this.holder(q) && !this.squash) return this.cannot(p, "taken");
    p.s = { ...p.s, ...niche(q), vx: 0, vy: 0, vz: 0 }; p.moved = this.time; if (!q.open) this.door(q, true, p.id); this.tuck(p, true);
  }
  // Up on an empty plinth, and still as stone: one more animal in the garden
  pose(p, id) {
    const q = Number.isInteger(id) && this.world.statues[id]; if (!q || p.tucked || p.item != null || p.s.mode !== "ground" || vacant(this.world, p.s) !== q || !this.col.clear(p.s.x, p.s.y + CHEST, p.s.z, q.x, q.y + 0.6, q.z)) return;
    if ([...this.players.values()].some((o) => o !== p && this.plinth(o) === q)) return this.cannot(p, "stood");
    p.s = { ...p.s, x: q.x, y: q.y, z: q.z, yaw: q.yaw, vx: 0, vy: 0, vz: 0 }; p.moved = this.time; this.tuck(p, true); p.statue = id; p.s.h = 1.25; this.you(p);
  }
  // Which plinth somebody is being a statue on
  plinth(p) { return p.tucked && p.statue != null ? this.world.statues[p.statue] : null; }
  tuck(p, on) {
    p.statue = null;
    if (on && p.item != null && !shelter(this.items[p.item].kind)) return;
    p.tucked = on; p.since = this.time;
    if (p.s.mode !== "climb") p.s.h = on ? 0.72 : 1.25;
    // Take a breath and slip under
    if (on && p.s.mode === "swim") { const w = this.world.water(p.s.x, p.s.z), y = min(p.s.y, max(w - 1.25, this.world.height(p.s.x, p.s.z) + 0.05)); if (w - y < 1 || !this.world.lilies.some((q) => flat(q, p.s) < q.r)) return void ((p.tucked = false), this.you(p), this.cannot(p, "shallow")); p.s.y = y; p.cool.bubble = this.time + 4; }
    // The door of a wardrobe goes with you: shut once you are in, open as you step out.
    const q = p.s.mode === "climb" ? null : this.closet(p); if (q && !q.open === !on && !(on && this.jammed(q))) this.door(q, !on, p.id);
    this.you(p);
    if (this.phase === "hide") this.roster();
  }
  lift(p) {
    if (p.item != null || p.s.mode === "climb" || p.s.mode === "zip") return;
    const q = within(p.s, this.items, this.phase === "race" ? "boat" : null);
    if (!q || !this.near(p.s, q)) return this.cannot(p, "lift");
    p.tucked = false; q.by = p.id; p.item = q.id;
    if (q.kind === "boat") p.s = { ...p.s, x: q.x, z: q.z, yaw: q.yaw, y: q.y + 0.45, mode: "row", vx: 0, vy: 0, vz: 0 };
    // Whatever was stacked on it comes down too.
    for (const o of this.items) if (o !== q && o.by == null && shelter(o.kind) && flat(o, q) < 1 && o.y > q.y + 0.3 && o.y < q.y + 4) o.moved = true;
    lodge(this.world, this.col, q);
    this.loose(q); this.settle(); this.you(p);
  }
  // No reaching through walls: some part of it has to be in plain view.
  near(s, q) { return grips(q).some((g) => flat(g, s) < 2.6 && this.world.col.clear(s.x, s.y + CHEST, s.z, g.x, g.y + 0.6, g.z)); }
  cannot(p, of) { this.send(p.id, { type: "event", kind: "cannot", of }); }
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
  leaveIt(p, q, at) { Object.assign(q, at, { by: q.race && !race.rowing(this, p) ? "moor" : null }); p.item = null; p.tucked = false; lodge(this.world, this.col, q); this.loose(q); }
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
    if (this.phase !== "lobby" && this.phase !== "results") p.acorns--;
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
    if (this.phase !== "seek" || this.squash || p.role !== "hider" || p.slips < 1 || p.slip > this.time) return;
    p.slips--; p.slip = this.time + SLIP; p.den = null;
    this.rumour(p, this.clue()[0] * 1.3, true);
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
  spread() { const list = this.list("hider").filter((h) => h.rumour && !h.joined).map((h) => ({ id: h.id, x: round(h.rumour.x), z: round(h.rumour.z), r: round(h.rumour.r) + 1 })); this.all({ type: "rumours", list }); }

  // ---- Finding ---------------------------------------------------------------------------
  // Being there is enough. Somebody curled up has to be searched for, so a careless seeker can
  // still run right past.
  reach(p, dt) {
    for (const h of this.list("hider")) {
      const d = far(h.s, p.s); if (d < 4 && (this.shutAway(h, p) || this.veiled(h, p, 9))) { p.found[h.id] = 0; continue; }
      // Never through a wall, floor or tree: the seeker has to work out the way in.
      const near = d < FIND_RANGE && [0.35, CHEST].some((t) => this.col.clear(p.s.x, p.s.y + min(CHEST, height(p.kind, p.s.h) - 0.15), p.s.z, h.s.x, h.s.y + min(t, height(h.kind, h.s.h) - 0.12), h.s.z));
      p.found[h.id] = near ? (p.found[h.id] || 0) + dt : 0;
      if (near && p.found[h.id] >= (h.tucked ? SEARCH : 0.08)) { this.find(p, h); if (p.role !== "seeker") return; continue; }
      const c = (h.close ||= {});
      if (d < 3.6) c[p.id] = true; else if (c[p.id] && d > 9) (c[p.id] = false), (h.near = (h.near || 0) + 1), this.log("near", h.s);
    }
  }
  find(p, h) {
    if (this.squash) return this.squeeze(p, h);
    p.score += 2; h.foundBy = p.name;
    this.log("found", h.s);
    this.letGo(h);
    Object.assign(h, { tucked: false, role: h.bot ? "found" : "seeker", found: {}, pulse: SENSE, last: null, den: null, slip: 0, charms: { frost: 0, echo: 0, feather: 0 } });
    h.s.h = 1.25;
    this.all({ type: "event", kind: "found", id: h.id, by: p.id, name: h.name, x: h.s.x, y: h.s.y, z: h.s.z });
    this.you(h);
    if (!this.list("hider").length) { const most = [...this.players.values()].filter((q) => q.foundBy).length > 1 && this.humans().length > 1; if (most) h.score += 1; return this.finish(most ? `${h.name} was the last to be found` : "Every hider was found", "seekers"); }
    this.spread(); this.roster();
  }
  // Sardines: found them? Now you are hiding here too.
  squeeze(p, h) {
    const n = this.list("hider").length; p.place = n; p.foundBy = h.name; p.score += n === 1 ? 3 : 1; h.score++;
    Object.assign(p, { role: "hider", joined: true, hidden: this.time - this.began, found: {}, slips: 0, last: null, den: h.den && { ...h.den }, rumour: h.rumour && { ...h.rumour }, told: this.time, wary: this.time + 8, charms: { frost: 0, echo: 0, feather: 0 } });
    if (p.npc) (p.tucked = true), (p.s = { ...p.s, h: 0.72, vx: 0, vy: 0, vz: 0 });
    this.log("found", p.s);
    const left = this.list("seeker").length;
    this.all({ type: "event", kind: "squeezed", id: p.id, name: p.name, left });
    this.you(p);
    if (!left) return this.finish(`${p.name} was the last to squeeze in`);
    this.roster();
  }
  // Stay beside an animal for a moment and it is free. Walk off and you have to start again.
  help(p, id) {
    const f = this.friends.find((q) => q.id === id); if (this.phase !== "seek" || p.role !== "seeker" || !f || f.state !== "stuck") return; if (p.item != null || far(f, p.s) > HELP + 0.2) return void this.send(p.id, { type: "event", kind: "cannot" });
    p.helping = { id, t: 0 }; this.send(p.id, { type: "event", kind: "helping", id, need: FRIENDS[f.kind].need });
  }
  kind(dt) {
    for (const p of this.list("seeker")) if (p.helping) {
      const f = this.friends.find((q) => q.id === p.helping.id); if (!f || f.state !== "stuck" || far(f, p.s) > HELP + 0.6) { p.helping = null; this.send(p.id, { type: "event", kind: "helping", id: null }); continue; }
      if ((p.helping.t += dt) < FRIENDS[f.kind].need) continue;
      p.helping = null; const h = this.list("hider").filter((h) => !h.joined && h.frost <= this.time && h.slip <= this.time).sort((a, b) => flat(a.s, f) - flat(b.s, f))[0], from = { x: f.x, y: f.y, z: f.z };
      p.score += 1; thank(this.world, f, p.id, h?.s, this.rng); this.log("helped", from);
      this.all({ type: "event", kind: "helped", id: f.id, of: f.kind, by: p.id, name: p.name, from, x: f.x, y: f.y, z: f.z, none: !h }); this.roster();
    }
    const n = this.friends.length; this.friends = this.friends.filter((f) => f.state === "stuck" || !lead(this.world, f, this.players.get(f.by)?.s, dt)); if (n !== this.friends.length) this.all(this.zoo());
  }
  // Asked, the wisp leans one way for a moment. From outside the search area it points there. Inside,
  // it leans towards whoever is nearest, a little wide of the mark.
  ask(p) {
    if (this.phase !== "seek" || p.role !== "seeker" || (p.cool.ask || 0) > this.time) return;
    p.cool.ask = this.time + this.clue()[3];
    const out = this.list("hider").filter((h) => h.rumour && !h.joined).map((h) => [flat(h.rumour, p.s) - h.rumour.r, h.rumour]).sort((a, b) => a[0] - b[0])[0], felt = this.felt(p)[0], outside = out && out[0] > 0 && !(felt && felt[0] < out[0]);
    const to = outside ? { ...out[1], y: p.s.y } : felt?.[1]; let way = null;
    if (to) { const d = far(to, p.s) || 1, a = Math.atan2(to.x - p.s.x, to.z - p.s.z) + (outside || d < 4 ? 0 : (this.rng() - 0.5) * 0.8), up = (to.y - p.s.y) / d, l = Math.sqrt(max(0, 1 - up * up)); way = [Math.sin(a) * l, up, Math.cos(a) * l].map((v) => round(v * 100) / 100); }
    this.send(p.id, { type: "event", kind: "asked", way, inside: !outside }); this.you(p);
  }
  // Everybody a wisp can feel from here, and an echo that feels just like one of them
  felt(p) { const list = this.list("hider").filter((h) => h.frost <= this.time && h.slip <= this.time).map((h) => [far(h.s, p.s), h.s]); if (this.decoy?.till > this.time) list.push([far(this.decoy.s, p.s), this.decoy.s]); return list.sort((a, b) => a[0] - b[0]); }
  nearest(p) { return this.list("hider").map((h) => [far(h.s, p.s), h]).sort((a, b) => a[0] - b[0])[0]; }
  // The wisp says how warm, in broad steps, and whether the last step was up or down. Anything
  // finer leads a seeker straight there in two minutes. It never says where. A hider
  // under frost is not felt at all, and an echo feels exactly like one of them.
  sense(p) {
    const list = this.felt(p);
    if (!list.length) return (p.last = null), this.send(p.id, { type: "event", kind: "sense", heat: -1, trend: 0, high: 0 });
    const [d, s] = list[0], dy = s.y - p.s.y, heat = HEAT.filter((q) => d < q).length, trend = p.last == null ? 0 : Math.sign(heat - p.last);
    p.last = heat;
    this.send(p.id, { type: "event", kind: "sense", heat, trend, high: d < 45 ? (dy > 4 ? 1 : dy < -4 ? -1 : 0) : 0 });
  }

  // ---- Tag ---------------------------------------------------------------------------------
  // Around the campfire everyone is meeting at
  pitch() { const s = this.meet; return { x: round(s.x), z: round(s.z), r: 85, name: s.name }; }
  ringSpawns() {
    const w = this.world, out = [], c = this.ring;
    for (let d = 8; d < c.r - 5 && out.length < 8; d += 2.5) for (let i = 0; i < 16 && out.length < 8; i++) { const a = i * 2.4 + d, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = w.height(x, z); if (w.water(x, z) > y - 0.2 || w.col.slope(x, z)[1] < 0.8 || w.col.touches(x, y + 0.75, z, 0.55) || !w.col.clear(x, y + 1, z, x, y + 12, z) || out.some((q) => flat(q, { x, z }) < 5)) continue; out.push({ x, y: y + 0.05, z, yaw: Math.atan2(c.x - x, c.z - z) }); }
    while (out.length < 8) { const s = w.spawns[out.length % w.spawns.length]; if (!out.length) (c.x = round(w.home.x)), (c.z = round(w.home.z)); out.push(out[0] || s); }
    return out;
  }
  become(p, from = null) {
    if (from) (from.role = "runner"), (from.stone = 0), (from.score += 1);
    p.role = "it"; p.stone = this.time + STONE; p.lunge = 0;
    this.all({ type: "event", kind: "tagged", id: p.id, by: from?.id ?? null, name: p.name, stone: STONE, x: p.s.x, y: p.s.y, z: p.s.z });
    this.you(p); this.roster();
  }
  chase(p, dt) {
    if (p.stone > this.time) return;
    p.it += dt;
    const reach = p.lunge > this.time ? TAG_RANGE + 0.7 : TAG_RANGE;
    for (const h of this.list("runner")) if (far(h.s, p.s) < reach && this.col.clear(p.s.x, p.s.y + CHEST, p.s.z, h.s.x, h.s.y + min(CHEST, height(h.kind, h.s.h) - 0.12), h.s.z)) { this.log("tag", h.s); return this.become(h, p); }
  }

  // Which way the nearest runner lies, and roughly where. Close by it says no more, so somebody who has
  // crouched in the leaves or behind a wall still has to be looked for.
  scent(p) {
    const q = this.list("runner").map((h) => [far(h.s, p.s), h.s]).sort((a, b) => a[0] - b[0])[0]; if (!q) return null;
    const [d, s] = q, dy = s.y - p.s.y; return d < CLOSE ? { type: "scent", near: true } : { type: "scent", x: round(s.x / 4) * 4, z: round(s.z / 4) * 4, d: round(d), up: dy > 5 ? 1 : dy < -5 ? -1 : 0 };
  }

  // ---- Traces ------------------------------------------------------------------------------
  // What a moving hider leaves behind: prints in soft earth, and shaken bushes.
  trace(p) {
    const s = p.s, w = this.world, v = hypot(s.vx || 0, s.vz || 0);
    if (p.role === "seeker" || p.tucked) return;
    if (v > 2 && (p.cool.rustle || 0) < this.time) { const b = (!who(p.kind).quiet || this.settings.even || this.rng() < 0.012) && w.bushes.find((q) => Math.abs(q.x - s.x) < 3 && flat(q, s) < q.r + 0.1 && Math.abs(q.y - s.y) < 1.2); if (b) (p.cool.rustle = this.time + 1.4), this.noise(b, "bush", 32, p.id); }
    if (p.role !== "hider" || (who(p.kind).quiet && !this.settings.even) || s.mode !== "ground" || Math.abs(s.y - w.height(s.x, s.z)) > 0.3 || (p.step && far(p.step, s) < 0.95)) return;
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
    // The fast link may deliver out of order. Only ever go forwards.
    if (Number.isInteger(s.n)) { if (s.n <= p.n) return; p.n = s.n; }
    p.s.pk = !!s.pk && p.tucked; p.s.e = num(s.e | 0, 0, 3, 0);
    // Curled up means still. Under a box you can shuffle.
    if (p.tucked && p.item == null) return void (this.plinth(p) || (p.s.yaw = s.yaw));
    // Too far to have walked? Wait a second to see whether they really are there. Turning somebody
    // away for ever would leave them where nobody else sees them.
    const jump = (a, t) => far(s, a) > 3 + 38 * min(3, this.time - t);
    if (jump(p.s, p.moved)) { if (!p.odd || jump(p.odd.at, p.odd.t)) p.odd = { since: this.time }; p.odd.at = { x: s.x, y: s.y, z: s.z }; p.odd.t = this.time; if (this.time - p.odd.since < 1) return; }
    p.odd = null; p.moved = this.time;
    p.s = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, mode: String(s.mode).slice(0, 8), h: s.h < 1 ? 0.72 : 1.25, pk: p.s.pk, e: p.s.e, vx: +s.vx || 0, vy: +s.vy || 0, vz: +s.vz || 0, nx: +s.nx || 0, ny: +s.ny || 0, nz: +s.nz || 0 };
  }
  tick(dt) {
    this.time += dt;
    for (const p of [...this.players.values()]) if (p.lost && this.time - p.lost > GONE) this.leave(p.id);
    if (this.phase === "load") { if (this.time >= this.late) this.settle0(); return; }
    if (this.time >= this.ends) {
      if (this.phase === "hide") this.release();
      else if (this.phase === "seek") { const n = this.list("hider").length; this.finish(n > 1 ? `Time! ${n} hiders were never found` : `Time! ${this.list("hider")[0]?.name || "One hider"} was never found`, "hiders"); }
      else if (this.phase === "tag") { const best = [...this.players.values()].sort((a, b) => a.it - b.it)[0]; best.score += 3; this.finish(`${best.name} was "it" the least`, best.id); }
      else if (this.phase === "honey") this.finish(this.humans().length > 1 ? hush.most(this.humans()) : "Time! The bear is up for its breakfast");
      else if (this.phase === "race") this.finish(race.verdict(this));
      else if (this.phase === "stars") this.finish(this.humans().length > 1 ? this.most() : "Time! The stars have faded");
      else if (this.phase === "results") this.lobby();
    }
    // Everyone settled for a moment? Then there is no reason to wait.
    if (this.phase === "hide") { const h = this.list("hider"); if (h.length && !h[0].bot && h.every((p) => p.tucked && this.time - p.since > 4)) this.release(); }
    this.tug(dt); this.roll(dt);
    for (const [id, b] of this.brains) if (this.players.get(id) === b.p) b.tick(dt); else this.brains.delete(id);
    if (this.phase === "tag") for (const p of this.list("it")) this.chase(p, dt);
    if (this.phase === "stars") for (const p of this.humans()) if (this.phase === "stars") this.hunt(p);
    if (this.phase === "honey") hush.tick(this, dt);
    if (this.phase === "race") race.tick(this, dt);
    if (this.phase === "seek") {
      const [from, to, every] = this.clue(), total = this.humans().length < 2 ? 420 : this.settings.seek || 900, u = min(1, (this.time - this.began) / (total * 0.75));
      let news = false;
      for (const p of this.list("hider")) {
        if (!p.joined) p.hidden += dt; this.guard(p);
        // Critters cannot keep quite still when somebody is close
        if (p.bot && !p.joined && (p.cool.fidget || 0) < this.time && this.humans().some((o) => far(o.s, p.s) < 34)) (p.cool.fidget = this.time + 22 + this.rng() * 14), this.fidget(p);
        if (p.tucked && p.item == null && this.pads(p.s) && (p.kind !== 5 || this.settings.even) && (p.cool.bubble || 0) < this.time) (p.cool.bubble = this.time + 7), this.noise({ ...p.s, y: this.world.water(p.s.x, p.s.z) }, "bubbles", 16, p.id);
        if (this.time - p.told > every && p.slip <= this.time) { const r = from * (to / from) ** u; if (p.rumour.r > from || r < p.rumour.r * 0.97) this.rumour(p, r), (news = true); else p.told = this.time; }
      }
      if (news) this.spread(); this.kind(dt);
      for (const p of this.list("seeker")) {
        if (this.phase !== "seek") break;
        this.reach(p, dt);
        if (this.phase === "seek" && (p.pulse -= dt) <= 0) (p.pulse = SENSE), this.sense(p);
      }
    }
    if (!["tag", "stars", "honey", "race"].includes(this.phase)) for (const p of this.players.values()) if (!p.bot && !p.tucked && !this.away(p)) { this.stir(p); if (this.phase === "hide" || this.phase === "seek") this.gather(p); this.trace(p); }
    if (this.due.length) { for (const q of this.due.filter((q) => q.t <= this.time)) this.noise(q.at, "acorn", 55, null); this.due = this.due.filter((q) => q.t > this.time); }
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.25; this.tell();
      if (this.phase === "tag") for (const p of this.list("it")) { const q = !p.bot && p.stone <= this.time && this.scent(p); if (q) this.send(p.id, q); }
      if (["hide", "seek", "tag", "stars", "honey", "race"].includes(this.phase) && this.time - this.tape.t0 >= this.tape.f.length * this.tape.every)
        this.tape.f.push(this.tape.who.map(({ id }) => { const p = this.players.get(id); return p ? [round(p.s.x), round(p.s.z), p.role === "seeker" || p.role === "it" ? 1 : p.role === "found" ? 2 : 0] : 0; }));
    }
    this.snap -= dt;
    if (this.snap > 0) return;
    this.snap = max(0, this.snap + 0.05); // keep an even 20 a second
    const r2 = (v) => round(v * 1000) / 1000, moving = this.friends.filter((f) => f.state !== "stuck").map((f) => [f.id, r2(f.x), r2(f.y), r2(f.z), r2(f.yaw), f.state === "sing" ? 2 : f.waits ? 1 : 0]);
    for (const me of this.players.values()) {
      if (me.bot) continue;
      const seen = [];
      for (const p of this.players.values()) {
        if (p === me || p.role === "found") continue;
        if (this.phase === "hide" && me.role === "seeker" && p.role !== "seeker") continue; // hiders do see seekers coming
        if (this.phase === "seek" && p.role === "hider" && me.role === "seeker" && !this.sees(me, p)) continue;
        if (this.phase === "tag" && me.role === "it" && !this.sees(me, p)) continue;
        const kind = p.item == null ? undefined : this.items[p.item].kind, { x, y, z, yaw, mode, h, pk, e, vx = 0, vy = 0, vz = 0, nx = 0, ny = 0, nz = 0 } = p.s, q = { id: p.id, x: r2(x), y: r2(y), z: r2(z), yaw: r2(yaw), mode };
        // Leave out whatever is nothing: twenty of these a second go to everybody.
        for (const [k, v] of Object.entries({ d: p.tucked ? kind : 0, c: p.tucked ? 0 : p.honey ? "honey" : kind, l: p.tucked, st: (this.plinth(p)?.id ?? -1) + 1, sn: this.phase === "tag" && p.stone > this.time ? 1 : 0, pk, e, vx: r2(vx), vy: r2(vy), vz: r2(vz), nx: r2(nx), ny: r2(ny), nz: r2(nz) })) if (v) q[k] = v;
        if (h < 1) q.h = 0.72;
        seen.push(q);
      }
      this.send(me.id, { type: "snap", t: this.time, p: seen, ...(moving.length && !this.away(me) ? { b: moving } : null) });
    }
  }
}
