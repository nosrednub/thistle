import { sorry } from "./early.js"; // first: see there
import * as THREE from "three";
import { createBody, step, headroom, DT } from "../shared/controller.js";
import { Watch, outside } from "../shared/free.js";
import { growWorld, newSeed, fingerprint, VERSION } from "../shared/world.js";
import { realmOf } from "../shared/realm.js";
import { aged } from "./device.js";
import { gather } from "./crew.js";
import { tune, who, STATS } from "../shared/cast.js";
import { DEN, ARM_RANGE, CHARMS, MODES, CLUES, LEAD } from "../shared/room.js";
import { within, lodge, shelter, rungs, leaning, lifted, grips, pushing, shutting, hung, wardrobe as closet, before, doorway, facing as facingDoor, SWING, HEAVE, ROUND, rolled, span, heaving, handy, bumps, inHollow, beside } from "../shared/things.js";
import { beneath, vacant } from "../shared/hideouts.js";
import { peer, Cloths } from "./hideouts.js";
import { Chase } from "./chase.js";
import { Statues } from "./statues.js";
import { Dreams } from "./dreams.js";
import { Depths } from "./depths.js";
import { Rabbit, SPECIES, coat } from "./rabbit.js";
import { oars } from "./gait/move.js";
import { Stage, propObject, oar, CHARM } from "./view.js";
import { Input, step as walk, press } from "./input.js";
import { controls } from "./controls.js";
import { Chart, Replay, whole } from "./map.js";
import { first, forget, key, page } from "./explain.js";
import { Friends, FRIENDS } from "./friends.js";
import { HELP } from "../shared/friends.js";
import { Honey, pot } from "./honey.js";
import { Race, NTH } from "./race.js";
import { Lessons } from "./lessons.js";
import * as net from "./net.js";
import * as sound from "./sound.js";
import { newer, renew, restart, carried } from "./fresh.js";
import { HATS, hat, has, stats, earn, wear, become } from "./looks.js";

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), damp = (r, dt) => 1 - Math.exp(-r * dt), { hypot } = Math;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), el = (tag, more = {}, ...kids) => { const e = Object.assign(document.createElement(tag), more); e.append(...kids); return e; };
const stage = new Stage($("c")), input = new Input($("c")), params = new URLSearchParams(location.search); let carry_ = carried();
if (params.has("t")) { const q = new URLSearchParams(params); q.delete("t"); history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : "")); }
document.body.dataset.input = input.kind;
const depths = new Depths(stage.scene), honey = new Honey(stage.scene), race = new Race(stage.scene), friends = new Friends(stage.scene), cloths = new Cloths(stage.scene, propObject), statues = new Statues(stage.scene, propObject), dreams = new Dreams(stage.scene); let helping = null, guideId = null, pulling = null, aim = null, rolling = null, pushed = null, rollT = 0;

let link = null, world = null, room = null, myId = null, menuOpen = false, mapOpen = false, chart = null, lessons = null;
// What I am doing with my paws, and what the referee says I have.
let carry = null, tucked = false, free = false, low = false, stillT = 0, askT = 0, peek = 0, mineNow = { charms: {}, slips: 0, slip: 0, frost: 0, acorns: 0, den: null };
let col = null, items = new Map(), steps = [], flights = [], shakes = [], rumours = [], birds = [], pin = null, taken = "";
const locked = () => tucked && !carry, under = () => tucked && !!carry;
let body = createBody({ x: 0, y: 0, z: 0 }), prev = { x: 0, y: 0, z: 0, yaw: 0 }, acc = 0, now = 0, sendIn = 0, playT = 0;
let camYaw = 0, camPitch = 0.22, lastLook = 0, clockEnd = null, lastTick = 0;
const chase = new Chase(); let follow = localStorage["hs.follow"] || "soft", lively = localStorage["hs.lively"] === "1";
let photoIn = 0, blocked = false, mine = null, lungeT = 0, here = "", hereT = 0;
const others = new Map(), snaps = [], marks = [];
const me = () => room?.players.find((p) => p.id === myId), role = () => me()?.role, playing = () => ["hide", "seek", "tag", "stars", "honey", "race"].includes(room?.phase), idle = () => ["lobby", "results"].includes(room?.phase), people = () => room.players.filter((p) => !p.bot).length, crowd = () => room.players.filter((p) => !p.bot || p.npc).length, critters = () => room.players.some((p) => p.bot && !p.npc);
// The campfires found on this island, the stars in the sky, what I am doing for fun, and how rested I am.
let fires = new Set([0]), sky = [], emote = 0, emoteT = 0, warmT = 0, rested = 0, count = 0, home = null;

// ---- Growing worlds --------------------------------------------------------------------
// Built a slice at a time, so the page never freezes, and shared with the referee when hosting.
const grown = new Map(), breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
function grow(seed) {
  seed = String(seed);
  // Once drawn, an island has given up its shapes to the graphics card. To see it again, grow it again.
  if (grown.get(seed)?.w?.spent && world?.seed !== seed) grown.delete(seed);
  if (!grown.has(seed)) {
    const bar = (k) => { for (const id of ["loading", "soon"]) $(id).querySelector("i").style.width = k * 100 + "%"; }, halt = { now: false };
    const p = (async () => {
      const crew = gather(seed), g = growWorld(seed, crew); let t = performance.now(), k = 0, back;
      try { for (;;) {
        const q = g.next(back); back = undefined; if (q.done) return q.value;
        if (q.value?.then) { crew.tell = (f) => bar(k + (0.95 - k) * f * 0.6); back = await q.value; if (halt.now) throw new Error("halted"); t = performance.now(); } else bar((k = q.value));
        if (performance.now() - t > ($("loading").hidden ? 5 : 12)) await breathe(), (t = performance.now()); // less at a time while somebody is still playing, or looking at the menu
        if (halt.now) throw new Error("halted");
      } } catch (e) { if (grown.get(seed) === p) grown.delete(seed); throw e; } finally { crew?.end(); }
    })(); p.halt = halt; grown.set(seed, p); p.then((w) => (p.w = w), () => {});
    for (const k of grown.keys()) if (grown.size > 2 && k !== seed && k !== world?.seed) grown.delete(k);
  }
  return grown.get(seed);
}
// quiet: behind the menu, which stays open. A later call takes the place of an earlier one.
let loads = 0;
async function loadWorld(seed, again = false, quiet = false) {
  seed = String(seed); const turn = ++loads;
  if (world?.seed === seed && !again) return;
  $("loading").querySelector("h2").textContent = `${{ isle: "Growing", sky: "Raising", deep: "Carving out" }[realmOf(seed)]} ${seed}`;
  $("soon").querySelector("span").textContent = $("loading").querySelector("h2").textContent; $("soon").hidden = !quiet; if (!quiet) $("loading").hidden = false;
  await new Promise((r) => setTimeout(r, 30));
  const w = await grow(seed); if (turn !== loads) return;
  for (const q of items.values()) q.mesh.removeFromParent();
  items = new Map(); flights = []; shakes = []; rumours = []; birds = []; pin = null; taken = ""; fires = new Set([0]); night(); emote = 0;
  world = w; chart = null; title.at = null; for (const k of grown.keys()) if (k !== seed) grown.delete(k); // let the last island go
  stage.load(w); depths.clear(); cloths.clear(); statues.clear(); dreams.clear();
  chart = new Chart(w);
  layout([]);
  photoIn = 3; coming = null;
  $("loading").hidden = $("soon").hidden = true; requestAnimationFrame(() => $("c").classList.add("on"));
}
// ---- The island behind the menu --------------------------------------------------------
let coming = null, first_ = null;
function backdrop(seed) {
  if (world || coming) return; const b = (coming = { seed: String(seed) });
  b.ready = loadWorld(seed, false, true).catch((e) => { if (e.message === "halted") return; coming = null; sorry("The world would not grow", "Something went wrong while making it. Load the page again for another one."); throw e; });
}
// Somewhere else is wanted after all: stop, so that two islands never grow at once
function unwanted() { const b = coming; coming = null; $("soon").hidden = true; if (!b) return; loads++; const p = grown.get(b.seed); if (p && !p.w) (p.halt.now = true), grown.delete(b.seed); }
// Ask the room which island it is on, and grow that one while its guest is still typing a name
async function invited(code) {
  const mine = knocking; $("soon").hidden = false; $("soon").querySelector("span").textContent = "Looking for your friend's island"; $("soon").querySelector("i").style.width = "4%";
  const q = await net.check(code, 9000); if (mine !== knocking || link || world || coming) return;
  backdrop(q.ok && typeof q.seed === "string" && q.seed.length < 60 ? q.seed : first_());
}
// Whoever goes in needs an island under their feet
async function landed() { if (world) return; if (!coming) backdrop(first_()); $("loading").hidden = false; $("soon").hidden = true; await coming?.ready; if (!world) throw new Error("The island did not grow. Try again."); }
// ---- Loose things ------------------------------------------------------------------------
function layout(changed) { col = world.col.fork(); arrange(world.items); arrange(changed); }
function arrange(list) {
  for (const m of list) {
    let q = items.get(m.id);
    if (!q) items.set(m.id, (q = { id: m.id, mesh: propObject(world.kit[m.kind][0]), at: new THREE.Vector3(m.x || 0, m.y || 0, m.z || 0) })), stage.scene.add(q.mesh), (q.mesh.visible = false); // until drawItems puts it in its place
    const back = q.gone && !m.gone, was = q.open, t = q.t;
    Object.assign(q, { gone: false, by: null }, m);
    if (q.kind === "roller") (q.to = q.t), (q.t = t ?? q.t); // it rolls there, in rocks()
    if (back && q.kind !== "boat") q.at.set(q.x, q.y + (q.kind === "ladder" ? 0 : 0.7), q.z); // set down from about where it was held
    if (hung(q.kind) && was !== undefined && was !== q.open) sound.play(q.kind === "slat" ? (q.open ? "unlatch" : "latch") : q.open ? "creak" : "shut", { x: q.x, y: q.y + 1, z: q.z }, 1, q.kind === "slat" ? 14 : 42);
    // Somebody took the ladder away from under you.
    if (q.gone && body?.rope?.item === q.id) (body.rope = null), (body.mode = "air");
    lodge(world, col, q);
  }
  steps = [...items.values()].map(rungs).filter(Boolean);
}
// Lean on a round stone and it rolls under your hands at once. Everybody else's roll to wherever the
// referee says they are. rolling: one press sees it all the way across.
function rocks(dt, wx, wz, p) {
  const w = hypot(wx, wz), able = p && p.role !== "found" && room.phase !== "load" && !waitingFor(p) && !locked() && body.mode === "ground";
  if (rolling && (!able || w > 0.3 || !handy(rolling.q, body) || now > rolling.till)) rolling = null;
  const had = pushed, push = rolling || (able && w > 0.3 && heaving(body, wx / w, wz / w, items.values()));
  if (push && now > rollT) (rollT = now + 0.12), link.send({ type: "roll", id: push.q.id, dir: push.dir });
  pushed = push ? push.q : null; if (had && had !== pushed) link.send({ type: "roll", id: had.id, dir: 0 });
  for (const q of items.values()) if (q.kind === "roller") {
    const was = q.t, by = (HEAVE * dt) / span(q); let slip = 0;
    if (push?.q === q) { q.mine = now; q.t = clamp(q.t + push.dir * by, 0, 1); slip = (q.to - q.t) * span(q); if (Math.abs(slip) > 0.6) q.t += clamp(q.to - q.t, -by * 1.6, by * 1.6); } // somebody holds it from the other side
    else if (!(now - q.mine < 0.35) && q.t !== q.to) q.t += clamp(q.to - q.t, -by * (Math.abs(q.to - q.t) > 0.5 ? 3 : 1.35), by * (Math.abs(q.to - q.t) > 0.5 ? 3 : 1.35));
    if (q.t !== was) { const x = q.x, z = q.z; lodge(world, col, q); if (push?.q === q && push.dir > 0 && [...others.values()].some((o) => bumps(q, o.rabbit.root.position))) (q.t = was), lodge(world, col, q); else if ((q.heard || 0) < now && hypot(q.x - body.x, q.z - body.z) < 16) (q.heard = now + 0.34), sound.play("grind", q, 1, 16), hypot(q.x - body.x, q.z - body.z) < 9 && stage.puff({ x: (x + q.x) / 2, y: q.y, z: (z + q.z) / 2 }, 2, { size: 0.2 }); }
  }
  if (rolling && rolling.q.t === (rolling.dir > 0 ? 1 : 0)) { if (rolling.dir > 0 && mayHide(p) && inHollow(rolling.q, body)) low = true; rolling = null; }
}
// Behind a shut stone there is a way out that nobody has to be shown to.
const behind = () => [...items.values()].some((q) => q.kind === "roller" && Math.abs(q.x - body.x) < 6 && q.t > 0.2 && inHollow(q, body));
// A door opens at once for whoever walks into it. The referee hears of it and tells the rest.
let doorT = 0, doorWas = null;
function doors(wx, wz) {
  const w = hypot(wx, wz); if (w < 0.3 || tucked || !["ground", "air", "slide"].includes(body.mode)) return;
  const q = pushing(body, wx / w, wz / w, items.values()); if (!q || (q === doorWas && now < doorT)) return;
  doorWas = q; doorT = now + 0.9; act_({ type: "door", id: q.id });
  if (q.kind === "slat") return; // somebody may be holding it: wait and see
  if (!q.open) arrange([{ id: q.id, kind: "door", open: facingDoor(q, body).off > 0 ? 1 : -1 }]);
}
function drawItems(dt) {
  for (const q of items.values()) {
    q.mesh.visible = !q.gone && Math.abs(q.x - body.x) < 150 && Math.abs(q.z - body.z) < 150;
    if (!q.mesh.visible) continue;
    q.at.x = q.x; q.at.z = q.z; q.at.y = q.at.y > q.y ? Math.max(q.y, q.at.y - 7 * dt) : q.y;
    q.mesh.position.copy(q.at);
    if (hung(q.kind)) { if (q.rattle > now) q.sway += Math.sin(now * 46) * 0.012; q.sway = (q.sway ?? q.open) + (q.open - (q.sway ?? q.open)) * damp(7, dt); q.mesh.scale.setScalar(q.s || 1); q.mesh.rotation.y = q.yaw + q.sway * SWING; }
    else if (q.kind === "boat") { q.mesh.position.y += Math.sin(now * 1.1 + q.id) * 0.025; q.mesh.rotation.set(Math.sin(now * 0.9 + q.id) * 0.018, q.yaw, Math.sin(now * 1.3 + q.id * 2) * 0.03, "YXZ"); }
    else if (q.kind === "roller") { const R = ROUND * (q.s || 1), a = (-q.way * q.t * span(q)) / R, x = R * Math.sin(a); q.mesh.scale.setScalar(q.s || 1); q.mesh.position.set(q.x + Math.cos(q.yaw) * x, q.y + R * (1 - Math.cos(a)), q.z - Math.sin(q.yaw) * x); q.mesh.rotation.set(0, q.yaw, a, "YXZ"); }
    else q.mesh.rotation.set(q.tilt || 0, q.yaw, 0, "YXZ");
  }
}
// Held overhead, or worn. A worn box that moves lifts off its feet and gives itself away.
function hold(o, kind, s, worn, dt) {
  if (kind === "boat" || o.kind === "boat") return aboard(o, kind, s, dt);
  const go = worn && hypot(s.vx || 0, s.vz || 0) > 0.4;
  o.lift = (o.lift || 0) + ((!kind ? 0 : worn ? (go ? 0.13 : 0) : (o.rabbit || mine)?.palm || 1.27 * (o.size || 1)) - (o.lift || 0)) * damp(worn ? 16 : 11, dt);
  if (o.kind !== kind) { o.prop?.removeFromParent(); o.prop = kind === "honey" ? pot() : kind ? propObject(world.kit[kind][0]) : null; o.kind = kind; if (o.prop) stage.scene.add(o.prop); }
  if (!o.prop) return;
  if (kind === "ladder") return o.prop.position.set(s.x - Math.sin(s.yaw) * 2.1, s.y + o.lift, s.z - Math.cos(s.yaw) * 2.1), void o.prop.rotation.set(Math.PI / 2 - 0.05, s.yaw, 0, "YXZ");
  o.prop.position.set(s.x, s.y + o.lift, s.z); o.prop.rotation.set(s.pk ? -0.14 : 0, s.yaw, go ? Math.sin(now * 13) * 0.05 : 0);
}
// The boat you sit in, with two oars that follow the stroke.
let oarK = null;
function aboard(o, kind, s, dt) {
  if (o.kind !== kind) {
    o.prop?.removeFromParent(); o.prop = null; o.kind = kind; o.lift = 0;
    if (kind === "boat") { oarK ||= { mesh: oar() }; o.prop = new THREE.Group(); o.prop.add(propObject(world.kit.boat[0]), ...[1, -1].map((k) => { const m = propObject(oarK); m.userData.k = k; return m; })); stage.scene.add(o.prop); } else if (kind) return hold(o, kind, s, false, dt);
  }
  if (!o.prop) return;
  o.prop.position.set(s.x, s.y - 0.45, s.z); o.prop.rotation.set(Math.sin(now * 0.9) * 0.015, s.yaw, Math.sin(now * 1.3) * 0.02, "YXZ");
  const v = (s.vx || 0) * Math.sin(s.yaw) + (s.vz || 0) * Math.cos(s.yaw), a = (o.stroke = ((o.stroke || 0) + dt * clamp(v * 0.95, -3, 7)) % 6.283); s.stroke = a;
  for (const m of o.prop.children) if (m.userData.k) { const k = m.userData.k, go = clamp(Math.abs(v) / 2, 0, 1); const q = oars(o.size || 1, a, go); m.position.set(k * (0.92 - q.in * Math.cos(q.tilt) * Math.cos(q.sweep)), 0.88 - q.in * Math.sin(q.tilt), 0.3 + q.in * Math.cos(q.tilt) * Math.sin(q.sweep)); m.rotation.set(0, k * q.sweep, k * q.tilt, "YXZ"); m.scale.x = k; }
}
// ---- Islands you have been to. Only the name is needed to grow one back. ---------------------
const KEEP = 24, WORLDS = `hs.worlds.${VERSION}`;
const visited = () => { try { return JSON.parse(localStorage[WORLDS] || "[]"); } catch { return []; } };
function remember(photo) {
  const old = visited(), was = old.find((q) => q.seed === world.seed);
  keep([{ seed: world.seed, theme: world.mood.name, photo: photo || was?.photo, love: was?.love }, ...old.filter((q) => q !== was)]);
}
// The last two dozen, and every one you gave a heart. If the browser is full, older pictures go first.
function keep(list) {
  let n = 0; list = list.filter((q) => q.love || n++ < KEEP);
  for (let cut = list.length; cut >= 0; cut -= 6) try { localStorage[WORLDS] = JSON.stringify(list.map((q, i) => (i < cut ? q : { ...q, photo: undefined }))); return; } catch {}
}
const love = (seed) => keep(visited().map((q) => (q.seed === seed ? { ...q, love: !q.love } : q)));
// A link that takes a friend to this very island
const linkTo = (seed) => `${location.origin}${location.pathname}?seed=${encodeURIComponent(seed)}&v=${VERSION}`;
async function share(seed, b) {
  const url = linkTo(seed), say = b.textContent, done = (t) => { b.textContent = t; setTimeout(() => (b.textContent = say), 1800); };
  if (input.kind === "touch" && navigator.share) try { return void (await navigator.share({ title: "Thistle", text: `Come and explore ${seed}`, url })); } catch (e) { if (e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(url); done("Link copied"); } catch { prompt("Copy this link", url); }
}
// Begin by looking out over the lake and the mountains.
const facing = (s) => (s.way ? s : { ...s, yaw: Math.atan2(world.lake.x - s.x, world.lake.z - s.z) });
const watch = new Watch(); let freed = -99;
// Out of whatever they are stuck in, onto the nearest open ground
function setFree(at) { if (tucked) link.send({ type: "untuck" }), (tucked = false); low = false; spawnAt({ ...at, yaw: body.yaw }); freed = now; sound.play("land"); }
function spawnAt(s) {
  watch.reset();
  body = createBody(s); prev = { x: s.x, y: s.y, z: s.z, yaw: body.yaw };
  emote = 0; low = false; camYaw = s.yaw ?? camYaw; camPitch = 0.2; blocked = false; chase.reset(s); snaps.length = 0; stage.fresh = true;
}
// Making a character takes a tenth of a second here and half a second on an old tablet, most of it the first
// of its kind. So friends who arrive together appear one after another, and while somebody looks at the title
// with their hands still, the kinds are made ready one by one.
let madeAt = 0; const made = (rest) => { const t = performance.now() / 1000; if (t - madeAt < rest) return false; madeAt = Infinity; requestAnimationFrame(() => (madeAt = performance.now() / 1000)); return true; };
const kinds = SPECIES.map((_, i) => i); let touched = 0; for (const e of ["pointerdown", "pointermove", "keydown"]) addEventListener(e, () => (touched = performance.now()), { passive: true });
const rehearse = () => { if (kinds.length && !document.hidden && performance.now() - touched > 1200 && made(0.8)) new Rabbit(0, kinds.shift()).dispose(); };
function avatar(p) {
  let o = others.get(p.id);
  if (o && (o.rabbit.kind !== p.kind || o.rabbit.color !== p.color)) (o.rabbit.dispose(), others.delete(p.id), (o = null));
  if (!o) { if (!made(0.25)) return null; o = { rabbit: new Rabbit(p.color, p.kind), size: who(p.kind).size, steps: 0, tag: label(p.name) }; stage.scene.add(o.rabbit.root); o.rabbit.root.add(o.tag); others.set(p.id, o); }
  return o;
}
function dress() {
  const p = me() || { color: 0, kind: stats().kind, look: stats().hat };
  if (!mine || mine.kind !== p.kind || mine.color !== p.color) (mine?.dispose(), (mine = new Rabbit(p.color, p.kind)), stage.scene.add(mine.root));
  mine.wear(p.look, hat); self.size = who(p.kind).size;
}
const drop = (o) => (o.rabbit.dispose(), o.prop?.removeFromParent());
function label(text) {
  const c = el("canvas", { width: 256, height: 56 }), g = c.getContext("2d");
  g.font = "600 34px system-ui"; g.textAlign = "center"; g.lineWidth = 7; g.strokeStyle = "#10202499"; g.fillStyle = "#fff"; g.strokeText(text, 128, 38); g.fillText(text, 128, 38);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false })); s.scale.set(1.3, 0.285, 1); s.position.y = 1.78; return s;
}
const self = { prop: null, kind: null }, replay = new Replay($("replay"));
const round = (paint) => { const c = el("canvas", { width: 128, height: 128 }); paint(c.getContext("2d")); return new THREE.CanvasTexture(c); };
const ringMap = round((g) => { g.strokeStyle = "#fff"; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); }), glow = round((g) => { const f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, "#ffff"); f.addColorStop(0.07, "#fffc"); f.addColorStop(0.16, "#fff4"); f.addColorStop(0.42, "#fff1"); f.addColorStop(1, "#fff0"); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
function mark(at, color, time = 3.5) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringMap, color, transparent: true, depthTest: false, fog: false })); s.position.set(at.x, at.y + 0.8, at.z); stage.scene.add(s); marks.push({ s, t: 0, time }); }
// Soft standing light: the Tag ring, the edge of a den, and the beam over a map marker.
const wall = (color, h) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, h, 72, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 0.5 }, h: { value: h } }, vertexShader: "varying float y; void main() { y = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float y; uniform vec3 c; uniform float a, h; void main() { float k = clamp(1. - y / h, 0., 1.); gl_FragColor = vec4(c, a * k * k); }" })); m.visible = false; m.frustumCulled = false; stage.scene.add(m); return m; };
// A star that has come down: five points, turning, with a glow round it and light above
const starG = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.15 : 0.34; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.035); })(), starM = new THREE.MeshStandardMaterial({ color: "#ffdf8a", emissive: "#ffb52e", emissiveIntensity: 1.5, roughness: 0.4 });
function night(list = []) { for (const q of sky) (endFall(q), q.mesh.removeFromParent(), q.ray.material.dispose(), q.ray.geometry.dispose(), q.ray.removeFromParent()); sky = list.map(([x, y, z, got], i) => { const mesh = new THREE.Group(), g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color("#ffc65a").multiplyScalar(2.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.scale.setScalar(1.9); mesh.add(new THREE.Mesh(starG, starM), g); mesh.position.set(x, y, z); const ray = wall("#ffd27a", 46); ray.position.set(x, y, z); ray.scale.set(0.16, 1, 0.16); ray.material.uniforms.a.value = 0.42; ray.visible = mesh.visible = !got; stage.scene.add(mesh); return { x, y, z, got: !!got, mesh, ray, i }; }); }
// At the start of a Star Hunt they all come out together, high up in front of you, and then fall one after
// another to where they will be found, each with a tail of light. Below ground they drop from the roof.
let showers = false, watching = 0, skyYaw = 0, skyward = 0;
const tailM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
function shower() {
  // Towards the widest piece of open sky, without turning further than it takes
  let top = -1e9; for (let i = 0; i < 16 && !world.deep; i++) { const a = camYaw + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.3927; let v = -Math.abs(wrap(a - camYaw)) * 22; for (const e of [0.2, 0.36, 0.52]) for (const o of [-0.3, 0, 0.3]) v += Math.min(150, col.ray(body.x, body.y + 1.4, body.z, Math.sin(a + o) * Math.cos(e), Math.sin(e), Math.cos(a + o) * Math.cos(e), 150)?.d ?? 150) / 3; if (v > top) (top = v), (skyYaw = a); }
  const s = Math.sin(skyYaw), c = Math.cos(skyYaw);
  sky.forEach((q, i) => {
    const u = ((i * 5) % 12) / 11 - 0.5, up = world.deep ? col.ray(q.x, q.y + 0.6, q.z, 0, 1, 0, 60)?.d ?? 40 : 0, far = 105 + ((i * 7) % 5) * 9, side = u * 118, g = new THREE.BufferGeometry();
    const from = world.deep ? { x: q.x, y: q.y + up, z: q.z } : { x: body.x + s * far - c * side, y: body.y + 46 + ((i * 7) % 12) * 3.6, z: body.z + c * far + s * side };
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0, 2, 1.25, 0.42, 0, 0, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const tail = new THREE.Mesh(g, tailM); tail.frustumCulled = tail.visible = false; stage.scene.add(tail);
    q.ray.visible = false; q.fall = { from, tail, at: now + 1.9 + i * 0.5, T: world.deep ? 0.9 : 1.5 }; if (!world.deep) watching = Math.max(watching, now + 1.9 + i * 0.5 + 1);
  });
}
function endFall(q) { if (!q.fall) return; q.fall.tail.removeFromParent(); q.fall.tail.geometry.dispose(); q.fall = null; q.mesh.scale.setScalar(1); q.mesh.position.set(q.x, q.y, q.z); if (!q.got) (q.ray.visible = true), (q.lit = now); }
const FROM = new THREE.Vector3(), SIDE = new THREE.Vector3(), TOCAM = new THREE.Vector3();
function falling(q) {
  const { from, tail, at, T } = q.fall, t = (now - at) / T, k = clamp(t, 0, 1), e = k * k * (1.6 - 0.6 * k), p = q.mesh.position, big = () => Math.max(1, p.distanceTo(stage.cam.position) / 20); q.mesh.rotation.y = now * 2.4 + q.i;
  if (t >= 1) { const d = hypot(q.x - body.x, q.y - body.y, q.z - body.z); endFall(q); stage.puff(q, 16, { color: 0xffd77a, up: 2, out: 2, size: 0.2, fall: 0.3, life: 0.9, y: 0, fade: 0.9 }); return sound.play("twinkle", q, clamp(1 - d / 200, 0.15, 1), 220); }
  p.set(from.x + (q.x - from.x) * k, from.y + (q.y - from.y) * e, from.z + (q.z - from.z) * k); const twinkle = t < 0 ? clamp((now - at + 1.9 + q.i * 0.5) * 1.4 - q.i * 0.06, 0.001, 1) * (0.85 + 0.15 * Math.sin(now * 5 + q.i * 2)) : 1; q.mesh.scale.setScalar(big() * twinkle);
  tail.visible = t > 0.02; if (!tail.visible) return; const b = Math.max(0, k - 0.16), eb = b * b * (1.6 - 0.6 * b), w = big() * 0.3, a = tail.geometry.attributes.position;
  FROM.set(from.x + (q.x - from.x) * b, from.y + (q.y - from.y) * eb, from.z + (q.z - from.z) * b); SIDE.copy(p).sub(FROM).cross(TOCAM.copy(stage.cam.position).sub(p)).normalize().multiplyScalar(w);
  a.setXYZ(0, FROM.x, FROM.y, FROM.z); a.setXYZ(1, p.x + SIDE.x, p.y + SIDE.y, p.z + SIDE.z); a.setXYZ(2, p.x, p.y, p.z); a.setXYZ(3, p.x - SIDE.x, p.y - SIDE.y, p.z - SIDE.z); a.needsUpdate = true;
}
const fence = wall("#ffb84a", 34), denWall = wall("#7fe6d2", 5), beam = wall("#ff8a5c", 170), hunt = wall("#ff9a4d", 1);
// The edge of the search area: a ribbon of light that lies along the ground, wherever that is.
const EDGE = 220; { const g = new THREE.BufferGeometry(), i = []; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((EDGE + 1) * 6), 3)); g.setAttribute("up", new THREE.BufferAttribute(Float32Array.from({ length: (EDGE + 1) * 2 }, (_, k) => k % 2), 1)); for (let k = 0; k < EDGE; k++) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3); g.setIndex(i); hunt.geometry.dispose(); hunt.geometry = g; Object.assign(hunt.material, { vertexShader: "attribute float up; varying float y; varying float d; void main() { y = up; vec4 p = modelViewMatrix * vec4(position, 1.); d = -p.z; gl_Position = projectionMatrix * p; }", fragmentShader: "varying float y, d; uniform vec3 c; uniform float a; void main() { float k = 1. - y; gl_FragColor = vec4(c * 1.6, a * (k * k * k * .9 + k * .22) * smoothstep(1., 9., d)); }" }); }
function edge({ x, z, r }) { const p = hunt.geometry.attributes.position, tall = clamp(r * 0.12, 7, 14); for (let k = 0; k <= EDGE; k++) { const a = (k / EDGE) * Math.PI * 2, u = x + Math.sin(a) * r, v = z + Math.cos(a) * r, y = Math.max(world.height(u, v), world.water(u, v)); p.setXYZ(k * 2, u, y - 0.4, v); p.setXYZ(k * 2 + 1, u, y + tall, v); } p.needsUpdate = true; }

// ---- Messages ------------------------------------------------------------------------------
// While an island is growing, whatever else arrives waits its turn.
let busy = false, waiting = [];
let heir = null; // who is taking over from a host who left
async function onMessage(m) {
  if (!m || (busy && waiting.push(m))) return;
  if (m.type === "welcome" || m.type === "world") {
    busy = true;
    if (m.type === "welcome") myId = m.id; else closeMap();
    await loadWorld(m.seed);
    if (link || m.type === "welcome") handle(m);
    busy = false;
    const list = waiting; waiting = [];
    for (const q of list) onMessage(q);
  } else handle(m);
}
function handle(m) {
  if (m.type === "door") return doorState(m.up);
  if (m.type === "link") return void (m.up ? toast("Back with the others", 2.5) : toast("The connection dropped. Finding the way back…", 30));
  if (m.type === "heir") { $("menu").hidden = $("loading").hidden = true; clear(); heir = m; return void toast(m.me ? "The host has left. You are the host now…" : `The host has left. ${m.name} is taking over…`, 30); }
  if (m.type === "full") return leave("That room already has eight players.");
  if (m.type === "stale") return void mismatch();
  if (m.type === "outdated") return void outdated();
  if (m.type === "welcome") { if (heir) (toast(heir.me ? "You are the host now. Everybody keeps their place and points. The new room code is in the menu." : `${heir.name} is the host now. Everybody keeps their place and points.`, 7), (heir = null)); if (!m.back) spawnAt(facing(m.spawn)); reply = true; if (m.print && m.print !== (world.print ??= fingerprint(world))) toast("This browser grew the island a little differently from the host's. Try the same browser as your friend.", 9); }
  else if (m.type === "world") { remember(); spawnAt(facing(world.hearths[0].spots[(me()?.color || 0) % 8])); link?.send({ type: "ready" }); toast(`${world.mood.name} on ${world.seed}, ${world.land.lay.toLowerCase()}`, 4); }
  else if (m.type === "room") {
    const was = role(), old = room?.phase; room = m; clockEnd = m.left === null ? null : now + m.left;
    if (reply) (reply = false), link?.send({ type: "ready" });
    dress();
    if (was === "hider" && role() === "seeker" && m.phase === "seek") toast("Found! Now you are seeking too.");
    if (m.phase === "load") $("loading").hidden = false;
    else if (old === "load") $("loading").hidden = true;
    if (m.phase !== "seek") rumours = []; if (m.phase !== "stars") night(); if (m.phase !== "honey") honey.set(null); if (m.phase !== "race") race.set(null); if (m.phase !== "tag") scent = null;
    home = world.hearths[m.meet] || null;
    for (const [id, o] of others) if (!m.players.some((q) => q.id === id)) (drop(o), others.delete(id));
    refresh();
  } else if (m.type === "start") {
    if (m.spawns[myId]) spawnAt(facing(m.spawns[myId]));
    emote = 0; count = 0; stage.wipe(); replay.clear(); birds = []; rumours = []; wisp.heat = 0; wisp.led = 0; scent = null; itStone = now + LEAD; showers = m.mode === "stars"; closeMap(); closeMenu();
    const r = m.mode === "tag" ? null : role();
    setTimeout(() => { if (room.phase === "race") return; if (room.phase === "honey") toast(people() > 1 ? "Shh! An old bear is asleep beside its honey. Carry off more pots than anybody else." : "Shh! An old bear is asleep beside its honey. Tiptoe in and carry every pot out of the ring.", 6); else if (room.phase === "stars") toast(people() > 1 ? "Twelve stars are coming down. Find more than anybody else!" : "Twelve stars are coming down around this fire. How fast can you find them all?", 5); else if (room.settings.mode === "sardines" && room.phase === "hide" && crowd() > 2) toast(role() === "hider" ? "You are the sardine. Hide somewhere with room for everyone." : "Somebody is hiding. When you find them, squeeze in and hide there too.", 6); else if (room.phase === "tag") toast(role() === "it" ? `You are it! You are stone for ${LEAD} seconds while they get away. Then give chase.` : `Run, or hide! ${room.players.find((q) => q.role === "it")?.name} is stone for ${LEAD} seconds, and then comes after you.`, 5); else if (room.phase === "hide" && !lessons) toast(role() === "hider" ? "Go! Find somewhere nobody would think to look." : critters() ? "Three critters are hidden out there." : "They are off to hide. Get to know the land until time is up.", 5); }, 100);
  } else if (m.type === "place") (spawnAt(facing(m)), closeMap());
  else if (m.type === "stars") { night(m.list); if (showers) shower(); showers = false; }
  else if (m.type === "honey") { const mood = honey.set(m, world.height); if (mood === "stirring") sound.play("grunt", m, 1, 60), input.rumble(0.2, 0.3, 120); else if (mood === "looking") sound.play("yawn", m, 1, 60); }
  else if (m.type === "race") { race.set(m, now, world); if (m.go > 0.5) toast("Row, dive, run and fly to the campfire. Ready?", 2.6); }
  else if (m.type === "places") race.places = m.list;
  else if (m.type === "items") m.all ? layout(m.items) : arrange(m.items);
  else if (m.type === "charms") { [...m.on].forEach((c, i) => c !== taken[i] && stage.world.userData.charm(i, c === "0")); taken = m.on; }
  else if (m.type === "rumours") { if (role() === "seeker" && m.list.some((q) => { const o = rumours.find((r) => r.id === q.id); return !o || o.r !== q.r; }) && rumours.length) (shrank = now + 6), sound.play("page"); rumours = m.list; }
  else if (m.type === "scent") scent = { ...m, till: now + 1 };
  else if (m.type === "friends") { friends.set(m.list); if (!m.list.some((q) => q.id === guideId && q.state !== "stuck")) guideId = null; }
  else if (m.type === "prints") m.p.forEach((q) => stage.print(...q));
  else if (m.type === "replay") replay.add(m);
  else if (m.type === "you") {
    if (carry !== m.kind) sound.play(m.kind === "boat" || carry === "boat" ? "oar" : m.kind ? "lift" : "set");
    if (m.kind === "boat" && carry !== "boat") { Object.assign(body, { x: m.x, y: m.y, z: m.z, yaw: m.yaw ?? body.yaw, vx: 0, vy: 0, vz: 0, mode: "row", h: 1.25, rope: null, oar: 0, spin: 0, push: 0 }); prev = { x: body.x, y: body.y, z: body.z, yaw: body.yaw }; }
    else if (carry === "boat" && m.kind !== "boat" && body.mode === "row") hopOut();
    const news = m.tucked && !tucked; if (news) (free = false), sound.play("grab");
    (carry = m.kind), (tucked = m.tucked); mineNow = { ...m, slip: m.slip ? now + m.slip : 0, stone: m.stone ? now + m.stone : 0, frost: m.frost ? now + m.frost : 0, ask: m.ask ? now + m.ask : 0 };
    if (tucked && !carry && body.mode !== "climb") low = true;
    if (tucked) { if (body.mode !== "climb") (body.mode = "ground"), (body.h = m.statue == null ? 0.72 : 1.25); if (!carry) (body.vx = body.vy = body.vz = 0), Object.assign(body, { x: m.x, y: m.y, z: m.z }), Object.assign(prev, { x: m.x, y: m.y, z: m.z }); }
    if (news && shutIn()) (camYaw = shutIn().yaw), (camPitch = 0.06);
  } else if (m.type === "snap") { if (m.b) friends.moved(m.b); if (snaps.length && m.t <= snaps.at(-1).t) { if (snaps.at(-1).t - m.t < 2) return; snaps.length = 0; } m.p = m.p.map((q) => ({ h: 1.25, vx: 0, vy: 0, vz: 0, nx: 0, ny: 0, nz: 0, l: false, pk: false, e: 0, ...q })); snaps.push(m); if (snaps.length > 40) snaps.shift(); if (Math.abs(m.t - 0.12 - playT) > 0.5) playT = m.t - 0.12; }
  else if (m.type === "event") onEvent(m);
  else if (m.type === "results") { results(m); toast(m.why, 4); sound.play("found"); }
}
// Out over the side, towards wherever you are heading
function hopOut() { const w = hypot(input.f, input.r) > 0.3, s = Math.sin(camYaw), c = Math.cos(camYaw), a = w ? Math.atan2(s * input.f - c * input.r, c * input.f + s * input.r) : body.yaw; Object.assign(body, { mode: "air", y: body.y + 0.42, vx: Math.sin(a) * 6.4, vz: Math.cos(a) * 6.4, vy: 6.4, yaw: a, cut: false, release: 0.15, airT: 0 }); sound.play("jump"); }
let reply = false;
const WARM = ["Cold", "Cool", "Mild", "Warm", "Hot", "Very hot", "Burning"], HEAT = ["#6fb8ff", "#8fd0e8", "#d8e0a0", "#ffd36a", "#ff9e48", "#ff6a45", "#ff3b4e"];
function onEvent(e) {
  const r = role(), near = hypot(e.x - body.x, e.z - body.z) < 5;
  if (e.kind === "release") { outT = now; const solo = critters(); toast(r === "seeker" ? `${solo ? "They are hidden." : "Seek!"} Follow the arrow to the ring of orange light. ${solo ? "One of them is" : "They are"} somewhere inside it.` : `The seekers are coming. This is your den. Stay within ${DEN} metres of it.`, 5.5); sound.play("release"); if (r === "seeker") mineNow.slips = 0; }
  else if (e.kind === "star") { const q = sky[e.i]; if (q) { q.got = true; endFall(q); q.mesh.visible = q.ray.visible = false; stage.puff(q, 26, { color: 0xffd77a, up: 2.4, out: 2.2, size: 0.2, fall: 0.2, life: 1, y: 0, fade: 0.9 }); } if (e.id === myId) { count++; sound.play("star"); input.rumble(0.3, 0.7, 140); earned({ stars: 1 }); } else sound.play("star", q); if (e.left) toast(e.id === myId ? `A star! ${e.left} left` : `${e.name} found a star. ${e.left} left`, 1.8); }
  else if (e.kind === "squeezed") { sound.play("found"); toast(e.id === myId ? (e.left ? "Found them! Now squeeze in and stay hidden." : "Found them, last of all") : `${e.name} has gone quiet. ${e.left} still looking.`, 4); }
  else if (e.kind === "found") (input.rumble(0.7, 0.7, 260), toast(e.id === myId ? "You were found" : `${e.name} was found`), sound.play("found"), mark(e, "#ffd257", 6), e.by === myId && earned({ found: 1 }));
  else if (e.kind === "gotpot") (sound.play("lift"), input.rumble(0.1, 0.3, 90));
  else if (e.kind === "pot") { stage.puff(e, 18, { color: 0xffc04a, up: 2, out: 1.4, size: 0.16, life: 1, y: 0.9, fade: 0.9 }); sound.play("star", e.id === myId ? null : e); if (e.left) toast(e.id === myId ? `Got one! ${e.left} still to fetch` : `${e.name} got a pot. ${e.left} left`, 2.2); }
  else if (e.kind === "spotted") { sound.play("tagged", e.id === myId ? null : e); if (e.id === myId) input.rumble(0.7, 0.5, 200), toast("It saw you move! The bear gives you a sleepy wave.", 3); else toast(`${e.name} was spotted`, 2); }
  else if (e.kind === "gate") {
    if (e.id !== myId || !race.on) return; const q = race.on.gates[e.i]; race.pass(e.i, now); body.stamina = body.air = 1; body.tired = body.gasp = false; if (!race.next) return;
    sound.play("charm"); input.rumble(0.15, 0.4, 90); stage.puff({ x: q.x, y: q.k === "dive" ? q.y - 0.6 : body.y, z: q.z }, 14, { color: 0xffd77a, up: 1.8, out: 2, size: 0.16, life: 0.9, y: 0.6, fade: 0.9 });
  }
  else if (e.kind === "home") { const own = e.id === myId; if (own) (race.home = e.t), race.show(), input.rumble(0.6, 0.8, 260); sound.play(own ? "found" : "star"); if (own) stage.puff(body, 40, { color: 0xffd77a, up: 4, out: 3, size: 0.22, life: 1.4, y: 0.8, fade: 0.9 }); toast(own ? `Home! ${NTH(e.place)} in ${clockText(e.t)}` : `${e.name} is home, ${NTH(e.place)} in ${clockText(e.t)}`, own ? 5 : 3); }
  else if (e.kind === "lastcall") toast(`${e.name} is home. ${e.left} seconds left for everybody else.`, 4);
  else if (e.kind === "nocourse") toast("There is no lake to race on here. Choose an island in the menu, under Worlds.", 5);
  else if (e.kind === "nolair") toast("No bear sleeps near this campfire. Try from another one, or in a new world.", 4);
  else if (e.kind === "tagged") ([e.id, e.by].includes(myId) && input.rumble(0.9, 0.6, 220), (itStone = now + e.stone), (scent = null), toast(e.id === myId ? `Tagged! You are stone for ${e.stone} seconds. After that you are it.` : e.by === myId ? `Got ${e.name}! They are stone for ${e.stone} seconds. Now get away!` : `${e.name} is it, and stone for ${e.stone} seconds. Get away!`, 4), sound.play("tagged"), stage.puff(e, 16, { color: 0xffd68a, up: 2, size: 0.2, y: 0.8 }));
  else if (e.kind === "birds") { stage.flock(e); sound.play("birds", e, 1, 420); birds.push({ x: e.x, z: e.z, till: now + 25 }); if (r === "hider" && near) toast("You broke cover. The birds told everyone where.", 4); else (mark(e, "#ffffff", 9), toast("Birds! Somebody broke cover.", 3.5)); }
  else if (e.kind === "slip") (toast(`${e.name} has slipped away. Seekers have lost the trail.`, 4), sound.play("slip"));
  else if (e.kind === "settled") toast("This is your new den", 3);
  else if (e.kind === "charm") { const [a, b] = CHARMS[e.of]; toast(`${r === "seeker" ? b : a}! ${input.kind === "touch" ? "Tap it" : `Press ${input.names["c" + (1 + Object.keys(CHARMS).indexOf(e.of))]}`} to use it.`, 3.5); sound.play("charm"); stage.puff(body, 20, { color: CHARM[e.of], up: 1.8, out: 1.6, size: 0.2, fall: 0, life: 1, y: 0.6, fade: 0.9 }); earned({ charms: 1 }); }
  else if (e.kind === "helping") { const f = e.id != null && friends.all.get(e.id); if (!f) { if (helping) (low = helping.low), (helping = null), toast("You moved away too soon. Go back and stay beside it.", 2.5); return; } helping = { id: e.id, low, say: FRIENDS[f.kind].busy, at: now, need: e.need }; low = true; }
  else if (e.kind === "pulling") pulling = e.id == null ? null : { id: e.id, at: now, need: e.need };
  else if (e.kind === "rattle") { const q = items.get(e.id); if (q) q.rattle = now + 0.42; sound.play("rattle", e, 1, 20); if (locked() && q && closet(body, [q])) hint("Somebody is pulling at the door. You are holding it shut, but not for long.", null, 2.5); }
  else if (e.kind === "stir") { cloths.stir(e.id); sound.play("cloth", e, 1, 14); }
  else if (e.kind === "helped") helped(e, r);
  else if (e.kind === "used") used(e);
  else if (e.kind === "noise") { if (e.of === "bubbles") { stage.puff({ ...e, y: e.y }, 8, { color: 0xe4f6ff, up: 0.5, out: 0.5, size: 0.12, fall: 0, life: 0.9, y: 0.03, fade: 0.8 }); return sound.play("bubbles", e, 1, 26); } if (e.of === "door") return void (r === "seeker" && mark(e, "#fff3cf", 1.8)); sound.play(e.of === "acorn" ? "acorn" : "rustle", e, 1, 60); stage.puff(e, 7, { color: 0x7f9a4a, up: 1.8, size: 0.13, y: 0.5, fade: 0.9 }); shakes.push({ x: e.x, y: e.y, z: e.z, vx: 7, vz: 0, till: now + 0.9 }); if (r === "seeker") mark(e, "#fff3cf", 1.8); }
  else if (e.kind === "throw") { const q = new THREE.Mesh(acornG, acornM); stage.scene.add(q); flights.push({ q, from: e.from, to: e.to, T: Math.max(0.05, e.time), t: 0 }); sound.play("throw", e.from); }
  else if (e.kind === "cannot") (sound.play("no"), hint(e.of === "lift" ? "Something is in the way. Go round to a side you can see from." : e.of === "shallow" ? "Too shallow to duck under here. Try the deeper side of the lily pads." : e.of === "stood" ? "Somebody is already standing there. Try another plinth." : e.of === "taken" ? "Somebody is already hiding in there. Look for another place." : "That will not work here."));
  else if (e.kind === "asked") { if (!e.way) hint("Your wisp feels nothing. Somebody may be under frost, or slipping away."); else (wisp.way = e.way), (wisp.led = now + 5), sound.play("warmer", null, 3), hint(e.inside ? `Your wisp leans towards somebody${e.way[1] > 0.45 ? ", and up" : e.way[1] < -0.45 ? ", and down" : ""}. Follow it, then ask again.` : "Your wisp points to the search area. Get inside the ring, then ask again."); }
  else if (e.kind === "wait") hint(`You can go back to a campfire again in ${e.left} seconds.`);
  else if (e.kind === "noroom") (toast(e.door ? "Somebody is in the way" : "No room to put it down here", 1.6), sound.play("no"));
  else if (e.kind === "sense") {
    if (e.heat > wisp.heat && e.heat > 2) input.rumble(0, 0.12 * e.heat, 90); if (e.heat !== wisp.heat || (e.heat === -1) !== wisp.dim) { if (wisp.ever) sound.play(e.heat > wisp.heat ? "warmer" : "colder", null, Math.max(0, e.heat)); if (e.heat === -1) toast("Your wisp has gone dim. Somebody is under frost.", 3); }
    wisp.dim = e.heat === -1; wisp.heat = e.heat; wisp.trend = e.trend; wisp.high = e.high; wisp.pulse = 1; wisp.ever = true;
  }
}
// An animal is free. Whoever helped is told how to use it; a hider is told to look out.
function helped(e, r) {
  const mineIs = e.by === myId, name = { robin: "robin", jar: "fireflies", squirrel: "squirrel" }[e.of]; stage.puff(e.from, 22, { color: 0xffe39a, up: 1.6, out: 1.3, size: 0.12, life: 1.1, y: 0.3, fade: 0.9 }); sound.play("star", e.from, 1, 40);
  if (mineIs) { if (helping) low = helping.low; helping = null; input.rumble(0.2, 0.4, 160); if (e.none) return void toast(`The ${name} can feel nobody just now. Somebody may be under frost, or slipping away.`, 4.5); guideId = e.id; hint(e.of === "squirrel" ? `The squirrel dashed off and is chattering ${whereIs(e)}. Somebody is hiding near there.` : e.of === "jar" ? "The fireflies are drifting towards somebody. Watch which way they go before they fade." : "The robin is free. Follow it: it waits for you, and sings when it is near somebody.", null, 8); }
  else if (r === "hider") toast(`${e.name} helped ${e.of === "jar" ? "some fireflies" : `a ${name}`}. It may lead them your way.`, 4.5); else toast(`${e.name} helped ${e.of === "jar" ? "some fireflies" : `a ${name}`}`, 3);
}
function used(e) {
  sound.play(e.of === "feather" ? "slip" : "charm");
  if (e.seeker) {
    if (e.of === "frost") toast("Ember: the search area shrinks", 3);
    else if (e.of === "echo") (wisp.way = e.way), (wisp.led = now + 9), toast("Owl: your wisp points the way", 3);
    else { body.mode = "glide"; body.vy = 26; body.rope = null; body.sticky = true; tucked = low = false; toast(input.say("Gust! {drop} closes the leaf."), 3); stage.puff(body, 30, { color: 0xe6fbff, up: 6, out: 2, size: 0.4 }); }
  } else toast({ frost: "Frost: no wisp can feel you for a while", echo: "Echo: they will feel you somewhere far away", feather: "Feather: you can slip away once more" }[e.of], 3.5);
}
const acornG = new THREE.SphereGeometry(0.075, 8, 6).scale(1, 1.3, 1), acornM = new THREE.MeshStandardMaterial({ color: "#8a5a2c", roughness: 0.6 });
function earned(more) { const got = earn(more); if (got.length) setTimeout(() => toast(`New hat: ${got.join(", ")}. Find it in the menu.`, 4), 2600); }
// ---- After a round ---------------------------------------------------------------------------
const clockText = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function results(m) {
  const box = $("results"), line = (text, tag = "div") => box.append(el(tag, { textContent: text })), solo = m.players.some((q) => q.where), p = m.players.find((q) => q.id === myId);
  box.innerHTML = ""; line(m.why, "h3");
  if (m.race) return raceResults(m, line);
  if (m.stars || m.honey) return starResults(m, line);
  if (m.squash) { for (const q of [...m.players].sort((a, b) => a.place - b.place)) line(q.place ? `${q.name}: ${["", "first", "second", "third"][q.place] || q.place + "th"} to find them` : q.role === "hider" ? `${q.name}: hid for ${clockText(q.lasted)}` : `${q.name}: still looking`); earned({ rounds: 1 }); return; }
  const won = solo && !m.players.some((q) => q.role === "hider"); let daily = 0;
  if (won) line(`You found all three in ${clockText(m.took)}.`);
  if (m.tag) for (const q of [...m.players].sort((a, b) => a.it - b.it)) line(`${q.name}: it for ${q.it} s`);
  else for (const q of m.players) if (q.role === "hider" || q.foundBy) line(`${q.name}${q.where ? ` (${q.where})` : ""}: ${q.foundBy ? `found ${solo ? "" : `by ${q.foundBy} `}after ${clockText(q.lasted)}` : "never found"}${q.near ? `, ${q.near} near ${q.near > 1 ? "misses" : "miss"}` : ""}`);
  if (m.daily && won) {
    const key = `hs.daily.${m.seed}`, old = +localStorage[key] || 0, best = old ? Math.min(old, m.took) : m.took; daily = old ? 0 : 1; localStorage[key] = best;
    line(old && best === old ? `Your best today is ${clockText(old)}.` : old ? "That is your best today!" : "That is your time to beat. Everyone gets this island today.");
    const b = el("button", { textContent: "Copy your time to share" }); b.style.justifySelf = "start";
    b.onclick = async () => { const text = `Thistle, ${m.seed.slice(4)}: found all three in ${clockText(best)}. ${location.origin}${location.pathname}?daily`; try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = text; } }; box.append(b);
  }
  if (!solo) line("You are free to roam. Go and see where everyone hid. The next round starts around the campfire nearest to you all.");
  earned({ rounds: 1, won: m.side === "hiders" && p?.role === "hider" ? 1 : 0, daily });
}

// Every island has one course, always the same, so there is a time to beat.
function raceResults(m, line) {
  const all = [...m.players].sort((a, b) => (a.home || 1e9) - (b.home || 1e9) || b.leg - a.leg), own = all.find((q) => q.id === myId);
  all.forEach((q, i) => line(q.home ? `${NTH(i + 1)}: ${q.name}, ${clockText(q.home)}` : `${q.name}: still on the way, ${q.leg} of ${m.race} gates`));
  if (own?.home) { const key = `hs.race.${VERSION}.${m.seed}`, old = +localStorage[key] || 0; try { localStorage[key] = old ? Math.min(old, own.home) : own.home; } catch {} line(!old ? "That is your time to beat on this island." : own.home < old ? `Your best yet here! It was ${clockText(old)}.` : `Your best here is ${clockText(old)}.`); }
  earned({ rounds: 1, won: own?.home && all[0] === own && all.length > 1 ? 1 : 0 });
}
// Each campfire has its own twelve stars, always the same, so there is a time to beat.
function starResults(m, line) {
  const alone = m.players.length === 1, p = m.players.find((q) => q.id === myId), goal = m.stars || m.honey, all = p?.stars === goal, [one, many] = m.honey ? ["pot", "pots"] : ["star", "stars"];
  if (!alone) for (const q of [...m.players].sort((a, b) => b.stars - a.stars)) line(`${q.name}: ${q.stars} ${q.stars === 1 ? one : many}`);
  else if (!all) line(m.honey ? `You carried off ${p?.stars || 0} of ${goal} pots.` : `You found ${p?.stars || 0} of ${goal}.`);
  else { const key = `hs.${many === "stars" ? "stars2" : many}.${VERSION}.${m.seed}.${m.fire}`, old = +localStorage[key] || 0, best = old ? Math.min(old, m.took) : m.took; try { localStorage[key] = best; } catch {} line(`All ${goal} in ${clockText(m.took)}.`); line(!old ? "That is your time to beat at this fire." : m.took < old ? "Your best yet at this fire!" : `Your best here is ${clockText(old)}.`); }
  earned({ rounds: 1 });
}

// ---- Interface ---------------------------------------------------------------------------------
let toastOff = 0, tab = "game";
function toast(text, time = 2.6) { $("toast").textContent = text; $("toast").style.opacity = 1; toastOff = now + time; }
// Why nothing happened. The first press might be a slip of the finger; the second gets an answer.
const missed = {}; let hintOff = 0, shrank = 0;
function hint(text, at = null, time = 6) { $("hint").textContent = input.say(text); $("hint").hidden = false; hintOff = now + time; if (at) mark(at, "#ffd257", 5); }
function no(k, text, at) { const q = (missed[k] ||= { n: 0, t: -9 }); if (now - q.t > 5) q.n = 0; q.n++; q.t = now; if (q.n === 1) return sound.play("no", null, 0.5); sound.play("no"); hint(text, at); }
// "23 metres to your left"
function whereIs(q) { const x = q.x - body.x, z = q.z - body.z, s = Math.sin(camYaw), c = Math.cos(camYaw), f = x * s + z * c, side = z * s - x * c, d = Math.round(hypot(x, z)), up = q.y - body.y; return `${d < 2 ? "right beside you" : `${d} metres ${Math.abs(f) > Math.abs(side) ? (f > 0 ? "ahead" : "behind you") : side > 0 ? "to your right" : "to your left"}`}${up > 3 ? ", higher up" : up < -3 ? ", lower down" : ""}`; }
const closest = (list, far = 90) => { let best = far, it = null; for (const q of list) { const d = hypot(q.x - body.x, (q.y - body.y) * 1.5, q.z - body.z); if (d < best) (best = d), (it = q); } return it; };
// ---- Two pages of different ages ---------------------------------------------------------------
// As a guest: fetch the new page and come straight back to the door. If this one is the newest, the
// host's page is the old one, and is fetching it now, so knock again a few times.
let knocks = 0, knocking = 0, updating = false;
async function mismatch() {
  const code = link?.code || $("code").value; leave("Your two games are different versions. Getting the newest one…"); const mine = ++knocking, s = await newer(6000);
  if (mine !== knocking) return; if (s && renew(s, { do: "join", code }, { room: code })) return;
  if (knocks++ < 5) { $("error").textContent = "Your friend's game is an older version and is updating itself. Trying again in a moment…"; setTimeout(() => mine === knocking && !link && ($("code").value = code, enter("join", true)), 5000); }
  else (knocks = 0), ($("error").textContent = "Your friend's game is still an older version. Ask them to close the page and open it again, then press Join.");
}
// As the host: at once if nobody else is here yet, and otherwise when the host says so.
async function outdated() {
  if (updating) return; updating = true; const s = await newer(6000); updating = false; if (!s || !link?.code) return;
  if (people() < 2 && ["lobby", "results"].includes(room?.phase)) return void update(s);
  if ($("outdated").hidden) hint("A friend with a newer version of the game wants to join. When this round is over, open the menu and choose Update the game."); $("outdated").hidden = false;
}
async function update(s) {
  s ||= await newer(6000); if (!s || !link?.code) return void ($("outdated").hidden = true); const note = { do: "host", code: link.code, settings: room?.settings }, seed = world.seed; toast("Updating the game…", 20);
  // Everybody goes together. Otherwise one of those left would take over as host, with the old version.
  for (const p of link.room.humans()) if (p.id !== "host") link.room.send(p.id, { type: "stale" }); await new Promise((ok) => setTimeout(ok, 400)); link.close(); setTimeout(() => renew(s, note, { seed }) || leave("This page could not update itself. Close it and open it again."), 300);
}
$("update").onclick = () => update();
// On the front page an old page simply makes way for the new one, before anybody has started anything.
let looked = 0; async function freshen() { if (link || performance.now() - looked < 20000 && looked) return; looked = performance.now(); const s = await newer(); if (!s || link || $("host").disabled) return; const code = $("code").value.trim(); if ($("name").value.trim()) localStorage.rabbitName = $("name").value.trim(); renew(s, carry_, code ? { room: code } : {}); }
for (const t of ["visibilitychange", "pageshow"]) (t === "pageshow" ? window : document).addEventListener(t, () => !document.hidden && freshen()); freshen();
// ---- Full screen ----------------------------------------------------------------------------------
const page_ = document.documentElement, filled = () => !!(document.fullscreenElement || document.webkitFullscreenElement); let fullAt = -9999;
async function fullScreen() {
  fullAt = performance.now();
  try { if (filled()) return void (await (document.exitFullscreen || document.webkitExitFullscreen).call(document)); await (page_.requestFullscreen || page_.webkitRequestFullscreen).call(page_, { navigationUI: "hide" }); await navigator.keyboard?.lock?.(["Escape"]); } // so that Esc opens the menu and does not leave full screen
  catch { hint("This browser would not go full screen."); }
}
for (const t of ["fullscreenchange", "webkitfullscreenchange"]) document.addEventListener(t, () => { fullAt = performance.now(); document.body.dataset.filled = filled() ? "yes" : "no"; $("full").textContent = filled() ? "Leave full screen" : "Full screen"; if (input.active && !menuOpen && !mapOpen && !document.pointerLockElement) input.lock(); });
$("full").hidden = !(page_.requestFullscreen || page_.webkitRequestFullscreen); $("full").onclick = () => fullScreen(); input.onfull = fullScreen;
// ---- Is the door open? Whether friends can find this room, tried the way a friend would.
let checking = 0;
function doorState(up) { if (!link?.code) return; if (!up) say_("Lost touch with the introduction service. Trying again…", "wait"); else if (checking) checkRoom(); }
function say_(text, mood) { $("checked").textContent = text; $("checked").dataset.mood = mood; }
async function checkRoom() {
  const code = link?.code, mine = ++checking; if (!code) return; say_("Checking that friends can get in…", "wait"); $("recheck").disabled = true;
  const q = await net.check(code); if (mine !== checking || link?.code !== code) return; $("recheck").disabled = false;
  if (q.ok) say_(`Ready. A test visitor found this room and got in, in ${(q.ms / 1000).toFixed(1)} seconds.`, "good");
  else (say_(q.stage === "service" ? "This network cannot reach the introduction service, so friends cannot find you. Try another network or a phone hotspot." : q.stage === "room" ? "Friends cannot find this room yet. Trying again…" : "Friends can find this room, but this network blocks direct connections. Try another network or a phone hotspot.", "bad"), q.stage === "room" && (link.renew?.(), setTimeout(() => mine === checking && checkRoom(), 4000)));
}
function openMenu(to) { if (link && !world) return; for (const t of ["game", "you", "lands"]) $("menu").querySelector(`[data-tab="${t}"]`).hidden = !link; $("quit").hidden = !link; $("unstick").hidden = !link; $("resume").textContent = $("backtop").textContent = link ? "Back to the game" : "Back"; if (!link) ($("where").textContent = "Thistle"), (to = ["how", "set"].includes(to) ? to : "how"); closeMap(); menuOpen = true; input.active = false; input.down.clear(); document.exitPointerLock?.(); $("menu").hidden = false; show(to || tab); }
function closeMenu() { menuOpen = false; input.catching = null; $("menu").hidden = true; input.active = !!link; if (link && !mapOpen) (input.lock(), $("c").focus({ preventScroll: true })); }
function show(to) { tab = to; for (const b of $("menu").querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", b.dataset.tab === to); for (const s of $("menu").querySelectorAll("[data-page]")) s.hidden = s.dataset.page !== to; if (to === "how") drawControls(); refresh(); }
$("menu").querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
const pressed = (b, on) => (b.setAttribute("aria-pressed", !!on), b);
function wardrobe() {
  const s = stats();
  $("kinds").replaceChildren(...SPECIES.map((q, i) => { const b = pressed(el("button", { textContent: q.name }), s.kind === i); b.onclick = () => pick(i); return b; }));
  $("hats").replaceChildren(...HATS.map((h, i) => { const ok = has(i, s), b = pressed(el("button", { textContent: h.name, disabled: !ok }), s.hat === i); if (!ok) b.append(el("small", { textContent: `${h.how} (${s[h.of]} of ${h.need})` })); b.onclick = () => (wear(i), look()); return b; }));
  $("kind").textContent = SPECIES[s.kind].name;
  const c = who(s.kind); for (const id of ["knack", "knack2"]) $(id).replaceChildren(el("h3", { textContent: `${c.name}: ${c.knack.toLowerCase()}` }), el("p", { textContent: `${c.good}. ${c.weak}.` }), el("div", { className: "bars" }, ...STATS.flatMap((t, i) => [el("span", { textContent: t }), el("i", { style: `--n:${c.bars[i]}`, title: `${c.bars[i]} of 5` })])));
}
let shownFor = null;
const drawControls = (kind = shownFor || input.kind) => { controls($("controls"), kind, input, drawControls); $("walk2").hidden = kind !== "touch"; for (const b of $("devices").children) pressed(b, b.dataset.kind === kind); };
const look = () => (link ? link.send({ type: "look", look: stats().hat, kind: stats().kind }) : dress(), wardrobe());
const pick = (i) => (become((i + SPECIES.length) % SPECIES.length), look());
function worlds() {
  const can = idleHost();
  $("worldnote").textContent = can ? "Choose a kind of world to visit somewhere new, or go back to a place you have been. Hearts are kept for good." : "Only the host can change world, between rounds. You can still share the ones you like.";
  $("newrow").hidden = !can;
  $("worlds").replaceChildren(...visited().map((q) => { const b = el("button", { disabled: !can || q.seed === world?.seed, title: q.seed === world.seed ? "You are here" : `Go back to ${q.seed}` }, el("img", { src: q.photo || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", alt: "" }), el("b", { textContent: q.seed }), el("span", { textContent: q.seed === world.seed ? "You are here" : q.theme })); b.onclick = () => (settings(q.seed), closeMenu()); const h = pressed(el("button", { textContent: q.love ? "♥ Kept" : "♡ Keep" }), q.love), l = el("button", { textContent: "Share" }); h.onclick = () => (love(q.seed), worlds()); l.onclick = () => share(q.seed, l); return el("div", { className: "land" }, b, el("div", { className: "row" }, h, l)); }));
}
function refresh() {
  if (!room) return;
  const host = room.host === myId, idle = idleHost(), s = room.settings, humans = people();
  $("where").textContent = s.seed;
  $("hostbox").style.display = idle ? "grid" : "none"; $("waiting").hidden = idle; $("waiting").textContent = ["lobby", "results"].includes(room.phase) ? `The host starts the round. Explore while you wait. Everyone meets at ${home?.name || "the campfire"}.` : room.phase === "race" ? "Pass every gate in order, any way you like. If you are stuck or lost, the button below takes you back to your last gate." : room.phase === "honey" ? "Creep into the ring, take a pot of honey and carry it out. When the snoring stops, keep still or get out of sight. Whoever is seen moving puts the pot back." : room.phase === "stars" ? "Touch a star to take it. They are marked on your map, and each has a beam of light above it." : room.settings.mode === "sardines" && crowd() > 2 ? (role() === "hider" ? "Stay hidden while the others look for you." : "Find whoever is hiding, then hide there with them.") : room.phase === "load" ? "Growing the next island." : s.mode === "tag" ? "Tag is under way. Whoever is it chases, and whoever they touch turns to stone for fifteen seconds and then does the chasing. Runners may hide. Whoever was it for the least time wins." : role() === "hider" ? "You are hiding. Where you are when the seekers set out becomes your den. " + (room.settings.seek ? "Outlast the clock to win." : "There is no time limit: stay hidden until the others give up, and you win.") : `You are seeking, with ${room.players.filter((p) => p.role === "hider").length} still hidden. Follow your wisp, and search the orange circles on your map.`; $("end").hidden = !host || idle || room.phase === "load";
  for (const k in MODES) (pressed($("m" + k), s.mode === k), ($("m" + k).disabled = humans < MODES[k])); $("hidebox").hidden = !["hide", "sardines"].includes(s.mode); $("ttag").hidden = s.mode !== "tag"; $("botbox").hidden = !["tag", "sardines", "race"].includes(s.mode); $("skillword").textContent = s.mode === "race" ? "How fast they are" : "How good they are"; $("mrace").disabled = !!(world?.sky || world?.deep); $("mrace").lastChild.textContent = $("mrace").disabled ? "The race needs a big lake. Choose an island under Worlds to race." : RACEWORDS;
  $("start").textContent = s.mode === "race" ? "Start the race" : s.mode === "honey" ? "Find the sleeping bear" : s.mode === "stars" ? "Bring down the stars" : s.mode === "tag" ? "Start a game of Tag" : s.mode === "sardines" ? "Start a game of Sardines" : humans < 2 ? "Hide three critters near me" : room.phase === "results" ? "Another round from here" : "Start a round here";
  $("even").checked = !!s.even; $("hidet").value = s.hide; $("seekt").value = s.seek; $("tagt").value = s.tag; $("clues").value = s.clues; $("bots").value = s.bots; $("skill").value = s.skill; $("after").hidden = room.phase !== "results";
  $("invite").hidden = !link?.code; if (link?.code) ($("roomcode").textContent = link.code), ($("link").value = `${location.origin}${location.pathname}?room=${link.code}`);
  if (menuOpen && tab === "lands") worlds(); if (menuOpen && tab === "you") wardrobe();
  const word = { seeker: "seeking", hider: "hiding", found: "found", it: "it!", runner: "", free: "", hunter: "", racer: "", sneak: "", bear: "asleep" };
  $("who").replaceChildren(...room.players.filter((p) => p.role !== "bear").map((p) => { const i = el("i"), r = p.role === "hider" && p.ready ? "settled" : word[p.role]; i.style.background = coat(p.color).scarf; return el("div", {}, i, `${p.name}${p.id === myId ? " (you)" : ""}${p.lost ? ", reconnecting" : r ? ", " + r : ""}${["stars", "honey"].includes(room.phase) ? `, ${p.stars}` : p.score ? ` · ${p.score}` : ""}`); }));
}
const RACEWORDS = "Row, dive, run and glide to a campfire. Find your own short cuts. One to eight, with computer racers if you need them.";
const idleHost = () => room?.host === myId && idle();
// Three, two, one
let counted = 0;
function countIn() { if (!race.on || race.home) return void (counted = 0); const n = Math.ceil(race.goAt - now); if (n > 3 || n === counted) return; if (n > 0) (counted = n), toast(`${n}`, 1.2), sound.play("tick"); else if (counted > 0) (counted = -1), toast("Go!", 1.2), sound.play("release"); }
let hushT = 0, outT = 0, hudKey = "", charmKey = "";
function hud(dt) {
  const p = me(); if (!p) return;
  const left = clockEnd === null ? null : Math.max(0, clockEnd - now), hiding = room.players.filter((q) => q.role === "hider").length, seek = room.phase === "seek" && p.role === "seeker", names = input.names, sardine = room.settings.mode === "sardines" && crowd() > 2;
  $("clock").firstChild.textContent = room.phase === "lobby" ? room.settings.seed : room.phase === "results" ? "Round over" : room.phase === "race" && race.on ? (race.waiting(now) ? "Ready" : clockText(race.home || now - race.goAt)) : left === null ? (room.phase === "seek" ? clockText(now - outT) : "No limit") : ["stars", "honey"].includes(room.phase) && people() < 2 ? clockText((room.phase === "honey" ? 420 : 480) - left) : clockText(Math.ceil(left));
  $("clock").lastChild.textContent = lessons ? "Learning to play" : { load: "", lobby: room.host === myId ? "Explore, or start a round" : "Waiting for the host to start", stars: `${sky.filter((q) => !q.got).length} stars left`, race: race.on ? (race.home ? "Home. Watch the others come in" : `${crowd() > 1 && race.place(myId) ? `${NTH(race.place(myId))} of ${crowd()}, ` : ""}gate ${Math.min(race.leg + 1, race.on.gates.length)} of ${race.on.gates.length}`) : "", honey: honey.h ? `${p.stars || 0} yours, ${honey.h.left} by the bear` : "", hide: p.role === "seeker" ? (sardine ? "Wait while they hide" : "Scout the land while they hide") : p.ready ? "Settled in" : "Find somewhere to hide", seek: p.role === "seeker" ? (sardine ? `${hiding > 1 ? hiding + " are" : "One is"} hidden` : `${hiding} still hidden`) : mineNow.slip > now ? `Slipping away, ${Math.ceil(mineNow.slip - now)} s left` : mineNow.frost > now ? `Under frost, ${Math.ceil(mineNow.frost - now)} s left` : "Stay hidden", tag: stoned() ? "You are stone" : p.role === "it" ? "You are it" : "Stay out of reach", results: "Free to roam" }[room.phase];
  if (left !== null && left < 5.05 && left > 0 && Math.ceil(left) !== lastTick && room.phase !== "results") (lastTick = Math.ceil(left)), sound.play("tick");
  $("warm").hidden = !seek && !["honey", "tag", "race"].includes(room.phase); $("warm").children[0].style.display = $("warm").children[1].style.display = seek ? "" : "none";
  if (seek) { [...$("warm").firstChild.children].forEach((i, k) => (i.style.background = wisp.heat > k ? HEAT[Math.max(1, wisp.heat)] : "")); $("warm").children[1].textContent = !wisp.ever ? "" : wisp.dim ? "Your wisp feels nothing" : `${WARM[wisp.heat]}${wisp.trend > 0 ? ", warmer than before" : wisp.trend < 0 ? ", colder than before" : ""}${wisp.high > 0 ? ", above you" : wisp.high < 0 ? ", below you" : ""}`; }
  guide(seek, dt);
  if (hintOff && now > hintOff) ($("hint").hidden = true), (hintOff = 0);
  $("stamina").style.opacity = body.stamina < 0.995 && !tucked ? 1 : 0; $("stamina").firstChild.style.width = body.stamina * 100 + "%"; $("stamina").className = body.tired ? "tired" : "";
  if (body.air < 0.995 && !tucked) ($("stamina").style.opacity = 1), ($("stamina").firstChild.style.width = body.air * 100 + "%"), ($("stamina").className = body.air < 0.25 ? "tired" : "air");
  // Only what you can do this moment. Everything else is automatic.
  const keys = [], act = actionNow(p), use = useNow(p), hide = hideNow(p), m = body.mode;
  if (hide.say && !stoned() && !(m !== "swim" && ["seeker", "hunter", "racer"].includes(p.role) && !low && !tucked && playing())) keys.push(["hide", hide.say]);
  if (["zip", "climb", "glide"].includes(m) && !tucked) keys.push(["drop", m === "glide" ? "Close the leaf" : "Let go"]);
  if (act && (act.say !== hide.say || !keys.some(([k]) => k === "hide"))) keys.push(["act", act.say]);
  if (use && use.say !== act?.say) keys.push(["use", use.say]);
  if (p.role === "hider" && room.phase === "seek" && mineNow.slips > 0 && !(mineNow.slip > now)) keys.push(["slip", "Slip away"]);
  if (tucked) shutIn() || keys.push(["jump", "Hold to peek"]); else if (body.dive) keys.push(["jump", "Swim up"]); else if (m === "air" && !body.tired) keys.push(["jump", "Open the leaf"]); else if (m === "climb") keys.push(["jump", "Leap"]); else if (m === "zip") keys.push(["jump", "Jump off"]);
  if (room.phase === "results") keys.push(["menu", "See how it went"]);
  if (!lessons) keys.push(["map", idle() ? "Map and travel" : "Map"]);
  if (idleHost() || lessons) keys.push(["start", lessons ? "Skip this one" : room.phase === "results" ? "Another round" : "Start a round"]);
  // What you can do with a thing is written over the thing itself, and the rest along the bottom.
  const held = carry && carry !== "boat", over = held ? ["hide", "act", "use"] : act?.at ? [act.say === hide.say && keys.some(([k]) => k === "hide") ? "hide" : "act"] : [], on = keys.filter(([a]) => over.includes(a)), rest = keys.filter((q) => !on.includes(q));
  tagAt = !on.length || menuOpen || mapOpen ? null : held ? { x: body.x, y: body.y + (tucked ? 1.5 : 2.7), z: body.z, own: true } : act.at;
  $("busy").hidden = !helping && !pulling; if (pulling) ($("busy").firstChild.textContent = "It is being held shut. Keep pulling"), ($("busy").lastChild.firstChild.style.width = Math.min(1, (now - pulling.at) / pulling.need) * 100 + "%"); if (helping) ($("busy").firstChild.textContent = helping.say), ($("busy").lastChild.firstChild.style.width = Math.min(1, (now - helping.at) / helping.need) * 100 + "%");
  const k = JSON.stringify([keys, on.length, names, input.kind, input.pads]); if (k !== hudKey) (hudKey = k), prompts(rest, names), tags(on, names);
  const some = ["hide", "seek"].includes(room.phase) && !(p.role === "seeker" && room.phase === "hide"), ck = some ? JSON.stringify([mineNow.charms, p.role, names.c1]) : "";
  if (ck !== charmKey) { charmKey = ck; $("charms").replaceChildren(...(some ? Object.entries(CHARMS).filter(([c]) => mineNow.charms[c]).map(([c, names]) => { const d = el("div"); const n = "c" + (1 + Object.keys(CHARMS).indexOf(c)); input.button(d, n); d.innerHTML = `<kbd>${input.kind === "touch" ? "Tap" : input.names[n].replace("D-pad ", "")}</kbd><b>${names[p.role === "seeker" ? 1 : 0]} <em>${mineNow.charms[c] > 1 ? "×" + mineNow.charms[c] : ""}</em></b>`; d.firstChild.style.background = "#" + CHARM[c].toString(16).padStart(6, "0"); return d; }) : [])); }
  // Say where we are, when that changes
  let name = world.regionAt(body.x, body.z).name; for (const q of world.places) if (hypot(q.x - body.x, q.z - body.z) < 34 && Math.abs(q.y - body.y) < 40) name = q.name;
  if (name !== here && (hereT += dt) > 0.8) { here = name; hereT = 0; $("place").textContent = name; }
  // The first time something new shows up, say what it is. One at a time, and never over another message.
  if (now > hushT && !hintOff && !toastOff && !mapOpen && !menuOpen && room.phase !== "load") {
    const say = first({ touch: input.kind === "touch" && !lessons && (input.pads ? "pads" : "stick"), seeking: seek, hiding: p.role === "hider" && room.phase === "seek", area: rumours.length, warm: wisp.ever && wisp.heat > 0, den: mineNow.den, sky: !!world.sky && idle(), deep: !!world.deep && idle(), friend: !!friends.near(body, 36), birds: birds.length, shut: !!shutIn(), statue: !!posing(), garden: seek && world.statues.some((q) => q.kind != null && hypot(q.x - body.x, q.z - body.z) < 13 && Math.abs(q.y - body.y) < 4), rolls: !!world && firmly(p) && [...items.values()].some((q) => q.kind === "roller" && beside(q, body).gap < 2.2 && Math.abs(beside(q, body).up) < 1.5), tired: body.tired, strength: tucked ? 1 : body.stamina, race: room.phase === "race" && !race.waiting(now) && race.next?.k, guide: room.phase === "race" && race.on?.guide && hypot(race.on.guide.x - body.x, race.on.guide.z - body.z) < 40, hoop: room.phase === "race" && body.mode === "glide" && race.next?.k === "fire", tag: room.phase === "tag" && room.ring, it: p.role === "it" && !stoned(), runner: p.role === "runner", dream: mine?.asleep && playing(), swims: body.mode === "swim" && !body.dive && !tucked && seabed() > 2.5, dives: body.dive && body.air < 0.9 || body.dive && !!tune(p.kind, { even: room.settings.even }).gills, bubbles: (world.pockets || []).some((q) => !body.dive && body.mode === "swim" && hypot(q.x - body.x, q.z - body.z) < 60), airy: !!world.pocket?.(body.x, body.y, body.z) && !body.dive, charms: mineNow.charms });
    if (say) hint(say, null, 9), (hushT = now + 13);
  }
  if (toastOff && now > toastOff) ($("toast").style.opacity = 0), (toastOff = 0);
}
// The search area nearest to a seeker, and which way it lies.
function area() { let best = null, least = 1e9; for (const q of rumours) { const d = hypot(q.x - body.x, q.z - body.z), v = d - q.r; if (v < least) (least = v), (best = q); } return best && { ...best, away: Math.max(0, least) }; }
let near_ = null;
// Tag: where the nearest runner was a moment ago, as told to whoever is "it", and until when "it" is stone.
let scent = null, itStone = 0;
const stoned = () => room?.phase === "tag" && mineNow.stone > now;
function guide(seek) {
  const h = room.phase === "honey" && honey.h, label = $("area").lastChild; hunt.material.uniforms.c.value.set(h ? honey.tint() : "#ff9a4d");
  if (h) {
    const d = hypot(h.x - body.x, h.z - body.z), away = Math.max(0, d - h.r), noisy = honey.noise(me().kind, body, room.settings.even); near_ = { x: h.x, z: h.z, r: h.r, away: away || 0.01 * (h.mood !== "asleep") };
    $("area").hidden = false; $("area").firstChild.hidden = !away; $("area").firstChild.style.transform = `rotate(${-wrap(Math.atan2(h.x - body.x, h.z - body.z) - camYaw)}rad)`; label.textContent = input.say(honey.say({ carrying: mineNow.honey, shy: mineNow.shy, away: away > 3 ? d : 0, noisy })); return;
  }
  if (room.phase === "race") {
    const q = race.next; near_ = null; $("area").hidden = !q; if (!q) return; const { up } = race.on, to = q.k === "fire" && body.y < up.h - 9 && hypot(up.x - body.x, up.z - body.z) < up.r + 5 ? null : q; $("area").firstChild.hidden = !to || hypot(q.x - body.x, q.z - body.z) < 3;
    $("area").firstChild.style.transform = `rotate(${-wrap(Math.atan2(q.x - body.x, q.z - body.z) - camYaw)}rad)`; label.textContent = input.say(race.say(body, now)); return;
  }
  if (room.phase === "tag") {
    near_ = null; const it = role() === "it", other = room.players.find((q) => q.role === "it"), left = Math.ceil((it ? mineNow.stone : itStone) - now), q = it && left <= 0 && scent?.till > now ? scent : null, arrow = $("area").firstChild; $("area").hidden = false;
    arrow.hidden = !q || q.near; if (q && !q.near) arrow.style.transform = `rotate(${-wrap(Math.atan2(q.x - body.x, q.z - body.z) - camYaw)}rad)`;
    label.textContent = it ? (left > 0 ? `Stone for ${left} more seconds` : !q ? "Looking for the trail" : q.near ? "Very close now. Look around, under and behind things" : `Somebody ran this way, ${q.d} m${q.up > 0 ? ", higher up" : q.up < 0 ? ", lower down" : ""}`) : left > 0 ? `${other?.name || "The chaser"} is stone for ${left} more seconds. Get away!` : `${other?.name || "The chaser"} is after you. Keep moving, or hide out of sight`; return;
  }
  near_ = seek ? area() : null; $("area").hidden = !near_; if (!near_) return;
  const a = Math.atan2(near_.x - body.x, near_.z - body.z), inside = !near_.away; $("area").firstChild.hidden = inside; $("area").firstChild.style.transform = `rotate(${-wrap(a - camYaw)}rad)`;
  $("area").lastChild.textContent = `${inside ? (near_.r < 40 ? "Very close now. Look inside, under and on top of things" : "Inside the search area. Somebody is hiding in this ring") : `Search area ${Math.round(near_.away)} m away`}${shrank > now ? ". It just got smaller" : ""}`;
}
let tagAt = null, tagX = -99, tagY = -99; const TAG = new THREE.Vector3();
function tags(on, names) { for (const a of ["act", "hide", "use"]) { const e = $("g" + a), q = on.find(([k]) => k === a); e.hidden = !q; if (q) e.innerHTML = `${input.kind === "touch" ? "" : `<kbd>${names[a]}</kbd>`}${q[1]}`; } }
// Where a place in the world is on the page, or nothing if it is behind you
function onPage(at) { TAG.set(at.x, at.y, at.z).project(stage.cam); return TAG.z > 1 || Math.abs(TAG.x) > 1.15 || Math.abs(TAG.y) > 1.3 ? null : { x: (TAG.x * 0.5 + 0.5) * innerWidth, y: (0.5 - TAG.y * 0.5) * innerHeight }; }
function placeTags() {
  // Behind you, it is said over your own head instead, so nothing you can do is ever out of reach.
  const q = tagAt && (onPage(tagAt) || onPage({ x: body.x, y: body.y + 1.9, z: body.z })), e = $("tags"); e.style.visibility = q ? "visible" : "hidden"; if (!q) return;
  const w = e.offsetWidth / 2 + 10, h = e.offsetHeight, x = Math.round(clamp(q.x, w, innerWidth - w) - w + 10), y = Math.round(clamp(q.y - h, 70, innerHeight - h - 130));
  if (Math.abs(x - tagX) < 3 && Math.abs(y - tagY) < 3) return; tagX = x; tagY = y; e.style.transform = `translate(${x}px, ${y}px)`; // still enough to read and to touch
}
// Did a tap land on the thing, or near enough for a finger? Anywhere from its foot to its label counts.
function tappedOn(at) { const t = input.tapAt, a = at && onPage(at), b = at && onPage({ ...at, y: at.y - 1.3 }); if (!t || !a) return false; const c = b || a, ex = c.x - a.x, ey = c.y - a.y, u = clamp(((t.x - a.x) * ex + (t.y - a.y) * ey) / (ex * ex + ey * ey || 1), 0, 1); return hypot(t.x - a.x - ex * u, t.y - a.y - ey * u) < Math.max(56, hypot(ex, ey) * 0.6); }
// On glass the two that change are big round buttons; elsewhere they are a line of words.
function prompts(keys, names) {
  const glass = input.kind === "touch", find = (k) => keys.find(([a]) => a === k)?.[1] || "";
  for (const k of ["act", "use", "slip", "drop", "hide"]) { const b = $("t" + k), t = find(k); b.hidden = !t; b.textContent = t.replace(/ \((\d+)\)/, " $1"); }
  $("thide").textContent = { "Stand up": "Stand", "Climb on": "Climb", "Hide under it": "Hide under", "Duck under the lily pads": "Duck under" }[find("hide")] || find("hide");
  $("tjump").textContent = { "Hold to peek": "Peek", "Open the leaf": "Leaf" }[find("jump")] || find("jump") || "Jump"; $("tmenu").hidden = !find("menu"); $("tmenu").textContent = find("menu"); $("tstart").hidden = !find("start"); $("tstart").textContent = find("start");
  $("keys").innerHTML = glass ? "" : keys.map(([a, b]) => `<span><kbd>${names[a]}</kbd>${b}</span>`).join("");
}
// ---- Campfires: somewhere to meet, to rest, and to set out from ----------------------------------------
function hearths(dt) {
  const q = world.hearths.find((h) => hypot(h.x - body.x, h.z - body.z) < 9 && Math.abs(h.y - body.y) < 4), near = q && hypot(q.x - body.x, q.z - body.z) < 5;
  if (q && !fires.has(q.id)) { fires.add(q.id); sound.play("lit"); if (!playing()) toast(`You found the campfire at ${q.name}. Between rounds you can travel here from the map.`, 5); }
  warmT = near && !stoned() && hypot(body.vx, body.vz) < 0.6 ? warmT + dt : 0;
  if (near) body.stamina = Math.min(1, body.stamina + dt * 0.8);
  if (warmT > 2.5 && !watching) { if (rested < now + 60) toast("Warm and rested. For two minutes you tire half as fast.", 3.5), sound.play("lit"); rested = now + 120; }
  if (q && now > (hearths.t || 0)) { hearths.t = now + 0.14; stage.puff({ x: q.x + (Math.random() - 0.5) * 0.3, y: q.y, z: q.z + (Math.random() - 0.5) * 0.3 }, 1, { color: 0xffa044, up: 2.2, out: 0.25, size: 0.07, y: 0.9, life: 1.1, fall: -0.4, fade: 0.9 }); if (Math.random() < 0.025) sound.play("kindle", q, 1, 14); }
}
// ---- The map ----------------------------------------------------------------------------------------
let chartTo = null;
const zoom = { x: 0, z: 0, m: whole }, mini = $("mini").getContext("2d"), big = $("chart").getContext("2d"); let miniIn = 0;
function overlay(unit) {
  const who_ = []; for (const [id, o] of others) { const p = room.players.find((q) => q.id === id); if (o.at && o.shown && p && (p.role !== "hider" || role() === "hider")) who_.push({ x: o.at.x, z: o.at.z, color: coat(p.color).scarf, name: unit > 1.9 ? "" : p.name }); }
  who_.push({ x: body.x, z: body.z, yaw: body.yaw, color: coat(me()?.color || 0).scarf });
  const cross = mapOpen && input.kind === "pad";
  const spot = lessons?.target; birds = birds.filter((b) => b.till > now);
  const pals = role() === "seeker" && room.phase === "seek" ? [...friends.all.values()].filter((q) => (q.state === "stuck" ? hypot(q.x - body.x, q.z - body.z) < 60 : q.id === guideId)).map((q) => ({ x: q.x, z: q.z, free: q.state !== "stuck" })) : [];
  return { unit, cross, course: race.chart(), friends: room.phase === "race" && race.next && race.on.guide ? [{ ...race.on.guide, free: true, bird: true }] : pals, stars: sky.filter((q) => !q.got), fires: world.hearths.map((h) => ({ x: h.x, z: h.z, name: h.name, found: fires.has(h.id), meet: h === home && idle() && people() > 1 })), people: who_, pin: pin || (spot && { x: spot.x, z: spot.z }), birds, ring: room.phase === "tag" ? room.ring : room.phase === "honey" && honey.h ? { x: honey.h.x, z: honey.h.z, r: honey.h.r, lair: true } : null, den: mineNow.den, rumours: room.phase === "seek" ? rumours.filter((q) => role() === "seeker" || q.id === myId).map((q) => ({ ...q, text: role() === "seeker" ? "Somebody hides in here" : "They are looking here" })) : [] };
}
function drawMini(dt) { if ((miniIn -= dt) > 0 || !chart) return; miniIn = 0.08; chart.draw(mini, 356, 356, { x: body.x, z: body.z, m: 230 }, overlay(2)); }
let keyT = 0;
function drawMap() { const c = $("chart"), wide = innerWidth > innerHeight, px = Math.min(innerWidth - (wide ? 300 : 24), innerHeight - (wide ? 84 : 330)), r = Math.min(2, devicePixelRatio); if (c.width !== Math.round(px * r)) (c.width = c.height = Math.round(px * r)), (c.style.width = c.style.height = px + "px"); const o = overlay(r); chart.draw(big, c.width, c.height, zoom, { ...o, names: true }); const k = key(o, role() === "hider"); if (k !== keyT) $("key").innerHTML = keyT = k; }
function openMap() { mapOpen = true; input.down.clear(); document.exitPointerLock?.(); Object.assign(zoom, { x: 0, z: 0, m: world.deep ? 560 : whole }); $("bigmap").hidden = false; sound.play("page"); lessons?.note("map"); }
function closeMap() { if (!mapOpen) return; mapOpen = false; $("bigmap").hidden = true; if (link && !menuOpen) input.lock(); }
{ const c = $("chart"); let drag = null; const at = (e) => { const b = c.getBoundingClientRect(); return [((e.clientX - b.left) / b.width - 0.5) * zoom.m + zoom.x, ((e.clientY - b.top) / b.height - 0.5) * zoom.m + zoom.z]; };
  const hold_ = () => { const k = (whole - zoom.m) / 2 + 30; zoom.x = clamp(zoom.x, -k, k); zoom.z = clamp(zoom.z, -k, k); };
  c.onwheel = (e) => { e.preventDefault(); const [x, z] = at(e); zoom.m = clamp(zoom.m * Math.exp(e.deltaY * 0.0014), 140, whole); const [u, v] = at(e); zoom.x += x - u; zoom.z += z - v; hold_(); };
  const fingers = new Map(); let spread = 0;
  // Choose a place: a campfire to travel to, or anywhere else to mark
  const choose = (x, z) => {
    const near = world.hearths.map((h) => [hypot(h.x - x, h.z - z), h]).sort((a, b) => a[0] - b[0])[0], h = near[1];
    if (idle() && !lessons && near[0] < Math.max(9, zoom.m * 0.028)) { if (!fires.has(h.id) && h !== home) return toast("Find this campfire on foot first", 2.5), sound.play("no"); link.send({ type: "travel", to: h.id }); return void toast(`To the campfire at ${h.name}`, 3); }
    pin = pin && hypot(pin.x - x, pin.z - z) < zoom.m * 0.03 ? null : { x, z }; sound.play("tick");
  };
  chartTo = (dx, dz, dm, pick_) => { zoom.m = clamp(zoom.m * dm, 140, whole); zoom.x += dx * zoom.m; zoom.z += dz * zoom.m; hold_(); if (pick_) choose(zoom.x, zoom.z); };
  c.onpointerdown = (e) => { fingers.set(e.pointerId, e); spread = 0; drag = { x: e.clientX, y: e.clientY, ox: zoom.x, oz: zoom.z, far: 0 }; c.setPointerCapture(e.pointerId); };
  c.onpointercancel = (e) => { fingers.delete(e.pointerId); drag = null; };
  c.onpointermove = (e) => { if (!drag) return; fingers.set(e.pointerId, e); if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (spread) chartTo(0, 0, spread / d); spread = d; drag.far = 99; return; } const k = zoom.m / c.getBoundingClientRect().width, dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, hypot(dx, dy)); if (drag.far > 4) (zoom.x = drag.ox - dx * k), (zoom.z = drag.oz - dy * k), hold_(); };
  c.onpointerup = (e) => { fingers.delete(e.pointerId); if (drag && drag.far <= 6) choose(...at(e)); drag = null; };
  $("bigmap").onclick = (e) => e.target === $("bigmap") && closeMap(); }

// ---- Playing ---------------------------------------------------------------------------------------------
const lerpBody = (a, b, k) => ({ ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + wrap(b.yaw - a.yaw) * k });
function simulate(dt) {
  const p = me(), set = stoned(), frozen = menuOpen || mapOpen || set || room.phase === "load" || race.waiting(now), s = Math.sin(camYaw), c = Math.cos(camYaw), f = frozen ? 0 : input.f, r = frozen ? 0 : input.r;
  acc = Math.min(acc + dt, 0.1);
  // Stone neither climbs, hangs nor flies
  if (set) { input.hits.delete("jump"); input.hits.delete("drop"); low = false; if (["climb", "zip", "glide", "mantle"].includes(body.mode)) (body.mode = "air"), (body.rope = body.mantle = null), (body.ropeWait = 1); }
  if (aim && (f || r || !low || tucked || now > aim.till || hypot(aim.x - body.x, aim.z - body.z) < 0.14)) aim = null;
  // Curled up, any step gets you up again, once you have let go of the keys you arrived with.
  if (tucked && !carry) { if (!f && !r) free = true; else if (free) (link.send({ type: "untuck" }), (tucked = false), (free = false)); }
  // Down low: hidden while still, crawling while not. Anything but the ground ends it.
  if (low && (["climb", "swim", "zip", "row", "glide", "mantle"].includes(body.mode) || (body.mode === "air" && body.airT > 0.25))) low = false;
  stillT = low && !aim && !tucked && !carry && !f && !r && body.mode === "ground" && hypot(body.vx, body.vz) < 0.5 ? stillT + dt : 0;
  if (stillT > 0.18 && mayHide(p) && now > askT) (askT = now + 0.6), act_({ type: "tuck" });
  peek += ((tucked && !frozen && input.is("jump") ? 1 : 0) - peek) * damp(12, dt); if (peek < 0.01) peek = 0;
  let jump = !frozen && input.hit("jump") && !tucked, let_go = !frozen && input.hit("drop") && !tucked, dive = low && diveT === 1; const leapt = jump, dropped = let_go, from = body.mode; diveT = 0; if (jump) low = false;
  const tilt = 0.15 - camPitch, steer = Math.abs(tilt) < 0.14 ? 0 : clamp((tilt - Math.sign(tilt) * 0.14) * 1.7, -1, 1), rise = !body.dive || frozen ? 0 : clamp((input.is("jump") ? 1 : 0) - (input.is("hide") ? 1 : 0) + steer * Math.max(0, f), -1, 1);
  let plunge = !frozen && diveS; diveS = false;
  const it = p?.role === "it", T = tune(p?.kind ?? 0, { even: room.settings.even, carry: !!carry || mineNow.honey, under: under(), it, rested: rested > now }), still = peek > 0.3, heard = [];
  const env = { col, water: world.water, ropes: carry ? null : steps.length ? (steps.near = steps.filter((q) => Math.abs(q.a.x - body.x) < 8 && Math.abs(q.a.z - body.z) < 8)).length ? [...world.ropes, ...steps.near] : world.ropes : world.ropes, updrafts: race.on ? race.updrafts : world.updrafts, limit: world.limit, ring: room.phase === "tag" ? room.ring : null };
  if (!frozen) doors(s * f - c * r, c * f + s * r);
  rocks(dt, s * f - c * r, c * f + s * r, p);
  while (acc >= DT) {
    acc -= DT; prev = { x: body.x, y: body.y, z: body.z, yaw: body.yaw };
    if (locked()) continue;
    const to = aim && [aim.x - body.x, aim.z - body.z], far = to && hypot(...to) || 1; // crawling under something by itself
    step(body, { x: still ? 0 : to ? to[0] / far : s * f - c * r, z: still ? 0 : to ? to[1] / far : c * f + s * r, f: to ? 1 : f, r, crouch: under() || low, rise, divePressed: plunge, crouchPressed: dive, dropPressed: let_go, sprint: !frozen && input.is("drop"), jump: !frozen && !tucked && input.is("jump"), jumpPressed: jump }, DT, env, T);
    heard.push(...body.events); if (race.flown(prev, body, now)) sound.play("updraft"), input.rumble(0.2, 0.5, 140), stage.puff(body, 12, { color: 0xffe6a8, up: 0.5, out: 2.4, size: 0.18, life: 0.7, y: 0.7, fade: 0.9 }); jump = let_go = dive = plunge = false;
    const at = watch.tick(body, world, env, !frozen && (f || r || input.is("jump")), !tucked && !helping && carry !== "boat" && !behind(), T);
    if (at) { setFree(at); toast("You were stuck, so you were moved to open ground close by", 4); break; }
  }
  if (jump) input.hits.add("jump"); // a press that lands between fixed steps must not be lost
  if (let_go) input.hits.add("drop"); if (dive) diveT = 1; if (plunge) diveS = true;
  if (leapt && !jump) { if (from === "glide") no("jump", "The leaf is already open. {drop} closes it."); else if (from === "air" && body.tired) no("jump", "Too tired to open the leaf. Land and rest until the bar fills."); else if (from === "ground" && body.mode === "ground" && !headroom(col, body.x, body.y, body.z, body.frame)) no("jump", "No room to jump here. Crawl out first."); }
  if (dropped && !let_go && from === "ground" && !f && !r) no("drop", "There is nothing to let go of. {drop} lets go of ropes and walls and closes the leaf. Hold it while walking to run at once.");
  for (const e of new Set(heard)) {
    if (e === "gasp") toast("Out of breath! You float up for air", 3), sound.play("bubbles");
    else if (e === "dive" || e === "surface") sound.play("splash", null, 0.5);
    else if (e === "land") (body.impact > 13 && input.rumble(clamp(body.impact / 40, 0, 0.8), 0.2, 130), chase.dip = clamp(body.impact * 0.014, 0, 0.3)), sound.play("land", null, clamp(body.impact / 22, 0.1, 1)), stage.puff(body, Math.round(clamp(body.impact, 3, 16)), { size: 0.26 + body.impact * 0.012 });
    else if (e === "ashore") { if (carry === "boat" && now > ashoreT) (ashoreT = now + 0.6), act_({ type: "drop" }); }
    else if (e !== "slick") sound.play(e === "roll" ? "slide" : e === "zip" ? "grab" : e === "bump" ? "set" : e);
    if (e === "splash" || e === "dive" || e === "surface") stage.puff({ ...body, y: world.water(body.x, body.z, body.y) }, e === "splash" ? 22 : 9, { color: 0xd8f4ff, up: 3.4, out: 1.7, size: 0.2, fall: 1.1, fade: 0.8 });
    if (e === "bounce" || e === "jump" || e === "slide" || e === "roll") stage.puff(body, e === "jump" ? 4 : 10, { size: 0.24 });
  }
  if (body.y < -40) spawnAt({ yaw: body.yaw, ...(watch.trail.at(-1) || world.spawns[0]) }); // should never happen: back to the last firm ground
}
let ashoreT = 0, diveT = 0, diveS = false;
// Where to lie: as far along it as I already am
function lieUnder(q) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), u = clamp((body.x - q.x) * c - (body.z - q.z) * s, 0.5 - q.hx, q.hx - 0.5); return { x: q.x + c * u, z: q.z - s * u }; }
// The wardrobe I am shut in, if any
const shutIn = () => { const q = locked() && closet(body, items.values()); return q && !q.open ? q : null; };
const firmly = (p) => body.mode === "ground" && !waitingFor(p);
// The plinth I am being a statue on, if any
const posing = () => (locked() && mineNow.statue != null && world.statues[mineNow.statue]) || null;
const waitingFor = (p) => p.role === "seeker" && room.phase === "hide";
const mayHide = (p) => p && ["lobby", "results", "hide", "seek"].includes(room.phase) && !["seeker", "found", "hunter"].includes(p.role);
// Down low, and up again. Everybody can crouch. Those who may hide are hidden once they keep still.
// How much water there is to dive into here
const seabed = () => { const g = col.ray(body.x, body.y + 0.6, body.z, 0, -1, 0, 6); return g ? world.water(body.x, body.z, body.y) - g.y : 9; };
function hideNow(p) {
  const m = body.mode;
  if (tucked || (low && !carry)) return headroom(col, body.x, body.y, body.z, body.frame) || m === "climb" || carry ? { say: m === "climb" ? "Climb on" : carry ? "Come out" : shutIn() ? "Step out" : posing() ? "Step down" : room.phase === "honey" ? "Walk normally" : "Stand up", up: true } : { no: "The roof is too low to stand up here. Crawl out first.", say: "" };
  if (carry === "boat") return { no: "There is nowhere to hide in a boat. Step out first with {act}." };
  if (carry) return !shelter(carry) ? { no: `You cannot hide under a ${carry}. Put it down with {use} first.` } : !mayHide(p) ? { no: "Only hiders can hide under things. Put it down with {use}." } : m !== "ground" ? { no: "Stand on firm ground first." } : { say: "Hide under it", send: { type: "tuck" } };
  if (m === "swim") return mayHide(p) && world.lilies.some((q) => hypot(q.x - body.x, q.z - body.z) < q.r) && !body.dive && world.water(body.x, body.z, body.y) - world.height(body.x, body.z) > 1.1 ? { say: "Duck under the lily pads", send: { type: "tuck" } } : body.dive ? { say: "Swim down", sink: true } : seabed() > 1.7 ? { say: "Dive", sink: true } : { no: "It is too shallow to dive here." };
  if (m === "climb") return mayHide(p) ? { say: "Cling here", send: { type: "tuck" } } : { no: "You cannot crouch on a wall. {drop} lets go." };
  if (m !== "ground" && m !== "slide") return { no: m === "zip" ? "You cannot hide on a rope. {drop} lets go." : "Land first." };
  const plinth = m === "ground" && mayHide(p) && vacant(world, body); if (plinth) return { say: "Stand as a statue", send: { type: "pose", id: plinth.id } };
  return { say: room.phase === "honey" ? "Tiptoe" : !mayHide(p) ? "Crouch" : leafy() ? "Hide in here" : "Hide", low: true };
}
const putDown = () => ({ say: carry === "ladder" && leaning(world.col, body) ? "Lean it here" : "Set it down", send: { type: "drop" } }), OVER = { ladder: 0.5, boat: 1.1 };
// Whatever is within reach: something to pick up or put down, a door, a fire to sit by.
function actionNow(p) {
  if (p && room.phase === "race") { if (race.waiting(now) || low) return null; if (carry === "boat") return { say: "Step out", send: { type: "drop" } }; const q = body.mode === "ground" || body.mode === "swim" ? within(body, items.values(), "boat") : null; return q && { say: "Take the oars", send: { type: "lift" }, at: { x: q.x, y: q.y + OVER.boat, z: q.z } }; }
  if (!p || !["lobby", "results", "hide", "seek"].includes(room.phase) || p.role === "found" || waitingFor(p)) return null;
  const firm = body.mode === "ground", hide = hideNow(p);
  if (tucked) return hide.up ? { say: hide.say, up: true } : null;
  if (carry === "boat") return { say: "Step out", send: { type: "drop" } };
  if (helping) return null;
  const pal = !carry && firm && room.phase === "seek" && p.role === "seeker" && friends.near(body, HELP); if (pal) return { say: FRIENDS[pal.kind].say, send: { type: "help", id: pal.id }, at: { x: pal.x, y: pal.y + (pal.m?.tag ?? 0.8), z: pal.z } };
  if (carry) return hide.send ? { say: hide.say, send: hide.send } : firm ? putDown() : null; // under it if you may, or else down
  const box = firm && before(body, items.values()); if (box && !(box.open && !mayHide(p))) { const at = { ...doorway(box), y: box.y + 1.6 }; if (mayHide(p)) return { say: "Hide in the wardrobe", send: { type: "stepin", id: box.id }, at }; if (!pulling) return { say: "Open the wardrobe", send: { type: "door", id: box.id }, at }; }
  const rock = firm && !rolling && [...items.values()].find((q) => q.kind === "roller" && Math.abs(q.x - body.x) < 6 && (inHollow(q, body) || (q.t > 0.5 && beside(q, body).gap < 0.9 && Math.abs(beside(q, body).up) < 1.2))); if (rock && (rock.t > 0.5 || (inHollow(rock, body) && mayHide(p)))) return { say: rock.t > 0.5 ? "Roll the stone aside" : "Roll the stone across", roll: { q: rock, dir: rock.t > 0.5 ? -1 : 1 }, at: { x: rock.x, y: rock.y + 1.75, z: rock.z } };
  const plinth = firm && mayHide(p) && vacant(world, body); if (plinth) return { say: "Stand as a statue", send: { type: "pose", id: plinth.id }, at: { x: plinth.x, y: plinth.y + 1.1, z: plinth.z } };
  const over = firm && !low && beneath(world, body, 1.15); if (over && (mayHide(p) || (over.cloth && room.phase === "seek"))) return { say: mayHide(p) ? `Crawl under the ${over.say}` : `Look under the ${over.say}`, low: true, under: mayHide(p) && over, at: { x: over.x, y: over.y + over.top + 0.55, z: over.z } };
  const q = firm ? within(body, items.values()) : body.mode === "swim" ? within(body, items.values(), "boat") : null;
  if (q) return { say: q.kind === "boat" ? "Take the oars" : q.kind === "ladder" ? "Take the ladder" : `Pick up the ${q.kind}`, send: { type: "lift" }, at: { x: q.x, y: q.y + (OVER[q.kind] ?? 1.2), z: q.z } };
  const fire = firm && idle() && world.hearths.find((h) => hypot(h.x - body.x, h.z - body.z) < 5 && Math.abs(h.y - body.y) < 2); if (fire) return emote === 1 ? null : { say: "Sit by the fire", emote: 1, at: { x: fire.x, y: fire.y + 1.6, z: fire.z } };
  if (body.mode === "swim" && hide.send) return { say: hide.say, send: hide.send };
  const door = firm && shutting(body, items.values()); return door ? { say: door.kind === "slat" ? "Shut the wardrobe" : "Shut the door", send: { type: "door", id: door.id, shut: true }, at: { x: door.x, y: door.y + (door.kind === "slat" ? 1.6 : 1.9), z: door.z } } : null;
}
function whyAct(p) {
  if (tucked) return ["You are hiding. {hide} stands you up first."];
  if (waitingFor(p)) return ["Wait until the hiders have hidden. Then you can pick things up."];
  if (room.phase === "race") return ["Only boats can be used in a race, and none is within reach."];
  if (!["lobby", "results", "hide", "seek"].includes(room.phase)) return ["There is nothing to pick up in this game."];
  if (carry) return ["Stand on firm ground to put it down."];
  if (emote === 1) return ["You are already sitting. Walk to get up."];
  const swim = body.mode === "swim"; if (!swim && body.mode !== "ground") return ["You need your feet on the ground for that."];
  const q = closest([...items.values()].filter((q) => lifted(q.kind) && !q.gone && q.by == null && (!swim || q.kind === "boat"))); return q ? [`Nothing within reach. The nearest thing is a ${q.kind}, ${whereIs(q)}.`, q] : [swim ? "Nothing within reach. From the water you can climb into a boat." : "Nothing within reach. Look for crates, barrels, baskets, ladders, boats and open doors."];
}
function getUp() { if (tucked) act_({ type: "untuck" }); tucked = low = free = false; }
const leafy = () => (Math.abs(body.y - world.height(body.x, body.z)) < 0.4 && world.grassAt(body.x, body.z) > 0.75) || world.bushes.some((q) => Math.abs(q.x - body.x) < 2 && hypot(q.x - body.x, q.y - body.y, q.z - body.z) < q.r + 0.1);
// The other one lets go: of what you carry, of an acorn, or of caution.
function useNow(p) {
  if (!p) return null;
  if (room.phase === "tag") return p.role === "it" && !stoned() ? { say: "Lunge", send: { type: "lunge" }, lunge: true } : null;
  // Held up for a while? Then there is a way back, without the menu
  if (room.phase === "race") return race.next && !race.waiting(now) && now - race.gateT > 25 ? { say: "Back to the last gate", send: { type: "unstick" } } : null;
  if (idle() && !carry && !tucked && body.mode === "ground") return emote === 2 ? { say: "Dance", emote: 3 } : { say: "Wave", emote: 2 };
  if (!["lobby", "results", "hide", "seek"].includes(room.phase) || p.role === "found" || (p.role === "seeker" && room.phase === "hide") || under()) return null;
  if (carry === "boat") return null;
  if (carry) return body.mode === "ground" ? putDown() : null;
  if (p.role === "seeker") return room.phase === "seek" && !(mineNow.ask > now) ? { say: "Ask your wisp", send: { type: "ask" } } : null;
  return p.role === "hider" && mineNow.acorns > 0 ? { say: `Throw an acorn (${mineNow.acorns})`, send: { type: "throw", yaw: camYaw, pitch: 0.38 - camPitch } } : null;
}
function whyUse(p) {
  if (tucked && carry) return "Come out first with {hide}.";
  if (carry) return "Stand on firm ground to set it down.";
  if (waitingFor(p)) return "Wait until the hiders have hidden.";
  if (p.role === "seeker" && mineNow.ask > now) return `Your wisp needs a rest. Ask again in ${Math.ceil(mineNow.ask - now)} seconds.`;
  if (p.role === "hider" && !mineNow.acorns) return "You have no acorns left to throw this round.";
  if (room.phase === "tag") return "Only whoever is “it” can lunge.";
  return idle() ? "Stand on the ground to wave." : "There is nothing to throw in this game.";
}
const whySlip = (p) => (p.role !== "hider" ? "Slipping away is for hiders, once in a round." : room.phase !== "seek" ? "You can slip away once the seekers have set out. Until then, just walk." : mineNow.slip > now ? "You are already slipping away. Find a new den." : "You have used your chance to slip away. A Feather charm gives another.");
function actions() {
  const p = me();
  if (input.hit("menu")) return menuOpen ? closeMenu() : openMenu();
  if (!p || menuOpen) return;
  if (input.hit("map")) return mapOpen ? closeMap() : room.phase !== "load" && openMap();
  if (mapOpen) return input.hits.clear();
  if (input.hit("start")) { if (lessons) return lessons.skip(); if (idleHost()) return acting(), link.send({ type: "start" }); no("start", room.host !== myId ? "Only the host can start a round." : "A round is under way. You can end it from the menu, with {menu}."); }
  if (input.hit("slip")) { if (p.role === "hider" && room.phase === "seek" && mineNow.slips > 0 && !(mineNow.slip > now)) (tucked && !carry && link.send({ type: "untuck" }), (low = false), link.send({ type: "slip" }), toast("Slip away! Nobody can feel you for a minute. Find a new den.", 4.5), sound.play("slip")); else no("slip", whySlip(p)); }
  Object.keys(CHARMS).forEach((k, i) => { if (!input.hit("c" + (i + 1))) return; const name = CHARMS[k][p.role === "seeker" ? 1 : 0]; if (mineNow.charms[k] && room.phase === "seek") link.send({ type: "charm", kind: k }); else no("c" + i, mineNow.charms[k] ? `${name} works once the seekers have set out.` : ["hide", "seek"].includes(room.phase) ? `You have no ${name}. Charms glow in places that are hard to reach.` : `${name} is a charm for hide and seek. You find them during a round.`); });
  if (stoned()) { for (const k of ["hide", "act", "use", "tap"]) if (input.hits.delete(k)) hint(`You are stone for another ${Math.ceil(mineNow.stone - now)} seconds. Then you give chase.`, null, 2); return; }
  if (input.hit("hide")) { const h = hideNow(p); if (h.no) no("hide", h.no, h.at); else if (h.up) getUp(); else if (h.send) act_(h.send); else if (h.sink) diveS = !body.dive; else (low = true), (diveT = 1), (emote = 0), sound.play("crouch"); }
  const near = input.hit("tap") && actionNow(p), tap = near && tappedOn(near.at) && near, pressed_ = input.hit("act"), act = (pressed_ && actionNow(p)) || tap, used_ = input.hit("use"), use = used_ && useNow(p);
  if (pressed_ && !act) no("act", ...whyAct(p)); if (used_ && !use) no("use", whyUse(p));
  if (use?.lunge) { if (now < lungeT || body.mode === "climb" || body.mode === "zip") return; lungeT = now + 1.6; const a = camYaw; body.vx += Math.sin(a) * 6.5; body.vz += Math.cos(a) * 6.5; if (body.mode === "ground") body.vy = 2.5; body.yaw = a; sound.play("vault"); }
  if (act?.send?.shut) (doorWas = items.get(act.send.id)), (doorT = now + 1);
  for (const a of [act, use]) if (a?.up) getUp(); else if (a?.low) { low = true; emote = 0; sound.play("crouch"); if (a.under) aim = { ...lieUnder(a.under), till: now + 1.6 }; } else if (a?.roll) { if (a.roll.dir > 0 && bumps({ ...a.roll.q, ...rolled({ ...a.roll.q, t: 1 }) }, body)) hint("Step further in first, out of the way of the stone.", null, 2.5); else (rolling = { ...a.roll, till: now + 5 }), (low = false); } else if (a?.emote) (emote = a.emote), (emoteT = now + (emote === 2 ? 2.4 : 1e9)); else if (a) act_(a.send);
}
// ---- The wisp: a small light that travels with you. For a seeker it warms near hiders. ---------------------
const wisp = { heat: 0, trend: 0, pulse: 0, way: null, led: 0, at: new THREE.Vector3(), s: new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), c: new THREE.Color() };
stage.scene.add(wisp.s);
const TINTS = HEAT.map((c) => new THREE.Color(c)), GREY = new THREE.Color("#5a6a78");
function flyWisp(dt, s) {
  const seeking = role() === "seeker" && room.phase === "seek", a = now * (seeking ? 0.8 + Math.max(0, wisp.heat) * 0.35 : 1.1), led = wisp.led > now;
  wisp.s.visible = (seeking || (role() === "it" && !stoned()) || ["lobby", "results"].includes(room.phase)) && !tucked;
  const lead = near_ || (scent?.till > now && !scent.near ? { ...scent, away: 99 } : null), away = (seeking || scent) && !led && lead?.away > 6 ? hypot(lead.x - s.x, lead.z - s.z) : 0;
  const to = away ? new THREE.Vector3(s.x + ((lead.x - s.x) / away) * 2, s.y + 1.4 + Math.sin(a * 1.7) * 0.18, s.z + ((lead.z - s.z) / away) * 2) : led ? new THREE.Vector3(s.x + wisp.way[0] * 2.4, s.y + 1.2 + wisp.way[1] * 1.6, s.z + wisp.way[2] * 2.4) : new THREE.Vector3(s.x + Math.cos(a) * 0.8, s.y + 1.4 + Math.sin(a * 1.7) * 0.18, s.z + Math.sin(a) * 0.8);
  if (wisp.at.distanceTo(to) > 6) wisp.at.copy(to);
  wisp.at.lerp(to, damp(led ? 7 : 4.5, dt)); wisp.pulse *= Math.exp(-1.6 * dt);
  wisp.c.lerp(!seeking ? TINTS[3] : wisp.dim ? GREY : TINTS[Math.max(0, wisp.heat)], damp(3, dt));
  wisp.s.position.copy(wisp.at); wisp.s.material.color.copy(wisp.c).multiplyScalar(5 + wisp.pulse * 4); wisp.s.scale.setScalar(0.32 + (seeking ? Math.max(0, wisp.heat) * 0.03 : 0) + wisp.pulse * 0.3 + 0.03 * Math.sin(now * 7));
}
let sent = 0;
function mineState() { const r3 = (v) => Math.round(v * 1000) / 1000, s = { n: ++sent, mode: body.mode, h: body.h, pk: peek > 0.3, e: emote }; for (const k of ["x", "y", "z", "yaw", "vx", "vy", "vz", "nx", "ny", "nz"]) s[k] = r3(body[k]); return s; }
const pushState = () => link.send({ type: "state", s: mineState() });
// Say where I am along with what I do, so the two can never arrive in the wrong order.
const act_ = (m) => link.send({ ...m, s: mineState() }), acting = () => pushState();
// Who the outstretched arm of "it" is reaching for
function reaching(s, list) { let best = ARM_RANGE, to = null; for (const q of list) { const d = hypot(q.x - s.x, q.y - s.y, q.z - s.z); if (d < best) (best = d), (to = { x: q.x, y: q.y + 0.75, z: q.z }); } return to; }
function remotes(dt) {
  if (!snaps.length) return;
  const newest = snaps.at(-1).t; playT = Math.min(newest, playT + dt + clamp(newest - 0.12 - playT, -0.1, 0.1) * dt * 2);
  let i = snaps.length - 1; while (i > 0 && snaps[i].t > playT) i--;
  const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)], k = b.t > a.t ? clamp((playT - a.t) / (b.t - a.t), 0, 1) : 1, mineIs = role(), shown = new Set();
  for (const q of b.p) {
    const info = room.players.find((p) => p.id === q.id); if (!info) continue;
    const o = avatar(info); if (!o) continue; const s = lerpBody(a.p.find((p) => p.id === q.id) || q, q, k), v = hypot(q.vx || 0, q.vz || 0);
    shown.add(q.id); o.at = s; s.locked = q.l; s.gills = !!who(info.kind).gills && !room.settings.even; s.dive = s.mode === "swim" && world.water(s.x, s.z, s.y) - s.y > 1.3; s.stone = q.sn; s.sneak = room.phase === "honey" && info.role !== "bear"; s.carry = !!q.c && q.c !== "boat";
    if (info.role === "it" && !q.sn) s.reach = reaching(s, [body, ...b.p.filter((p) => p.id !== q.id)]);
    o.shown = (!q.d || v > 0.4) && !q.st; o.rabbit.root.visible = o.shown && stage.sees(s); o.rabbit.mesh.castShadow = hypot(s.x - body.x, s.z - body.z) < 60; // under a box you see nothing but the box, until it moves
    hold(o, q.d || q.c || null, s, !!q.d, dt); o.rabbit.wear(info.look, hat); o.rabbit.update(s, dt, col); o.tag.position.y = o.rabbit.top + 0.3;
    // Never label a hider for the person looking for them.
    o.tag.visible = !playing() || room.phase === "honey" || info.role === "seeker" || mineIs === "hider" || (room.phase === "tag" && mineIs !== "it");
    if (!!q.sn !== !!o.sn) (o.sn = q.sn), stage.puff(s, 18, { color: 0xb9b3a2, up: 1.5, out: 1.5, size: 0.26, y: 0.6 }), sound.play(q.sn ? "set" : "land", s);
    if (o.rabbit.steps !== o.steps) (o.steps = o.rabbit.steps), s.h > 1 && sound.play(s.mode === "zip" ? "rope" : s.mode === "row" ? "oar" : "step", s, clamp(v / 8, 0.2, 1));
  }
  for (const [id, o] of others) if (!shown.has(id)) (o.rabbit.root.visible = o.shown = false), (o.at = null), hold(o, null, { x: 0, y: 0, z: 0, yaw: 0 }, false, dt);
}
// A camera that keeps you in sight. In the open it slides along walls like any other. Where there is no
// room for it, it stays back and the renderer opens a window through what is between (see CUT in view.js).
let sea = null;
function camera(dt, view, look) {
  if (Math.abs(look[0]) + Math.abs(look[1]) > 0.0005) lastLook = now;
  camYaw = wrap(camYaw - look[0]); camPitch = clamp(camPitch + look[1], -0.75, 1.3);
  const shut = shutIn(); sea = null; if (shut) { [camYaw, camPitch] = peer(stage.cam, shut, view, camYaw, camPitch, dt); blocked = false; chase.close(1.2, stage.cam.fov); return; }
  if (peek > 0.02 && peeking(view)) return;
  // Watch the stars come down, unless you look elsewhere or set off, and then back to the land
  if (watching && (now > watching || lastLook === now || input.f || input.r)) watching = 0;
  skyward += ((watching ? 1 : 0) - skyward) * damp(1.6, dt); if (skyward < 0.002) skyward = 0;
  [camYaw, camPitch] = chase.step(dt, view, camYaw, camPitch, { body, col, world, look, tucked, size: who(me()?.kind ?? 0).size, low: view.h < 1 && !(mine?.move.sneak > 0.5), climbing: body.mode === "climb" && !tucked, f: input.f, r: input.r, follow, lively, sky: watching ? skyYaw : null });
  const cam = stage.cam, { at, eye } = chase; blocked = chase.blocked; sea = chase.sea;
  cam.position.set(at.x, at.y, at.z); cam.lookAt(eye.x, eye.y - chase.nod.at, eye.z); if (skyward) cam.rotateX(skyward * 0.62);
  if (Math.abs(chase.fov.at - cam.fov) > 0.02) (cam.fov = chase.fov.at), cam.updateProjectionMatrix();
}
// Two ears and an eye. Lean with A and D.
function peeking(view) {
  if (view.mode === "climb") return false;
  const x = view.x, z = view.z, roof = col.ray(x, view.y + 0.4, z, 0, 1, 0, 1), top = Math.min(under() ? 1.02 : 0.86, 0.4 + (roof ? roof.d - 0.12 : 1)), fx = Math.sin(camYaw), fz = Math.cos(camYaw), eye = new THREE.Vector3(x, view.y + top, z), h = col.ray(x, eye.y, z, fx, 0, fz, 0.6);
  eye.x += fx * (h ? h.d - 0.15 : 0.42) * peek; eye.z += fz * (h ? h.d - 0.15 : 0.42) * peek;
  const side = clamp(input.r, -1, 1) * 0.55; if (side && col.clear(eye.x, eye.y, eye.z, eye.x - fz * side * 1.3, eye.y, eye.z + fx * side * 1.3)) (eye.x -= fz * side), (eye.z += fx * side);
  const cam = stage.cam, k = Math.cos(camPitch); cam.position.lerp(eye, peek > 0.92 ? 1 : 0.35); cam.lookAt(cam.position.x + fx * k, cam.position.y - Math.sin(camPitch), cam.position.z + fz * k);
  if (Math.abs(cam.fov - 52) > 0.1) (cam.fov += (52 - cam.fov) * 0.2), cam.updateProjectionMatrix();
  blocked = false; chase.close(1.2, stage.cam.fov); return true;
}
// What you would turn your head towards: other people first, then something glowing.
function curious(s) {
  let best = 8, yaw = camYaw; const look = (q, k) => { const d = hypot(q.x - s.x, q.y - s.y, q.z - s.z) * k, a = Math.atan2(q.x - s.x, q.z - s.z); if (d < best && d > 0.4 && Math.abs(wrap(a - s.yaw)) < 1.5) (best = d), (yaw = a); };
  for (const o of others.values()) if (o.at && o.shown) look(o.at, 0.6);
  world.charms.forEach((q, i) => taken[i] !== "1" && Math.abs(q.x - s.x) < 8 && look(q, 1)); return yaw;
}
function fly(dt) { flights = flights.filter((f) => { f.t += dt; const k = Math.min(1, f.t / f.T), at = (a) => f.from[a] + (f.to[a] - f.from[a]) * k; f.q.position.set(at("x"), at("y") + 10 * f.t * Math.max(0, f.T - f.t), at("z")); f.q.rotation.x = f.t * 14; if (k < 1) return true; f.q.removeFromParent(); return false; }); }
function lights(dt, s) {
  hunt.visible = !!near_ && !mapOpen; if (near_) { const { x, z, r } = near_, d = Math.abs(hypot(s.x - x, s.z - z) - r); const key = `${x} ${z} ${r}`; if (key !== lights.key) (lights.key = key), edge(near_); hunt.material.uniforms.a.value = near_.away ? 0.95 : 0.35 + 0.4 * clamp(1 - d / 40, 0, 1); }
  const tag = room.phase === "tag" && room.ring; fence.visible = !!tag; if (tag) { fence.position.set(tag.x, world.height(tag.x, tag.z) - 6, tag.z); fence.scale.set(tag.r + 0.5, 1, tag.r + 0.5); fence.material.uniforms.a.value = 0.32 + 0.4 * clamp(1 - (tag.r - hypot(s.x - tag.x, s.z - tag.z)) / 14, 0, 1); }
  const den = mineNow.den, d = den ? hypot(den.x - s.x, den.y - s.y, den.z - s.z) : 0; denWall.visible = !!den && d > 6; if (den) { denWall.position.set(den.x, den.y - 1, den.z); denWall.scale.set(DEN, 1, DEN); denWall.material.uniforms.a.value = 0.8 * clamp((d - 6) / 5, 0, 1); if (d > DEN - 2.5 && now > (lights.said || 0)) (lights.said = now + 12), toast("Careful. Any further and the birds will give you away.", 2.5); }
  const to = lessons?.target || pin || (idle() && people() > 1 && home && hypot(home.x - s.x, home.z - s.z) > 25 ? home : null); beam.visible = !!to; if (to) { const r = hypot(to.x - s.x, to.z - s.z); beam.position.set(to.x, to.y ?? world.height(to.x, to.z), to.z); const w = clamp(r * 0.008, 0.25, 3); beam.scale.set(w, 1, w); beam.material.uniforms.a.value = clamp((r - 2) / 10, 0.1, 0.75); if (pin && !lessons && r < 5) pin = null; }
}
let last = performance.now(), mySteps = 0, beatN = 0; const beats = [];
// One bad moment must not stop the game. An error is written down and the next picture is tried as usual.
let bad = 0, sick = 0; const trouble = [];
function wrong(what) { const text = String(what?.stack || what).slice(0, 500), l = trouble.at(-1); if (l?.text === text) return void l.n++; trouble.push({ text, n: 1, t: Math.round(now), mode: body.mode, phase: room?.phase }); if (trouble.length > 12) trouble.shift(); console.error(what); try { localStorage["hs.trouble"] = JSON.stringify(trouble); } catch {} }
function frame(t) { requestAnimationFrame(frame); try { turn(t); bad = 0; } catch (e) { bad++; wrong(e); } }
// Once a second: has the graphics card gone and not come back, has a world stopped growing, or does every
// picture fail? Then load the page again and go on from the same place.
setInterval(() => {
  if (!link || document.hidden) return void (sick = 0); const why = stage.lost ? "the graphics card was lost" : bad > 40 ? "every picture failed" : busy ? "a world did not finish" : ""; sick = why ? sick + 1 : 0;
  if (sick < (busy ? 60 : stage.lost ? 10 : 2)) return; sick = -30; wrong("Started again: " + why); const code = link.code, seed = world?.seed ?? coming?.seed ?? first_(), spot = { x: body.x, y: body.y, z: body.z, yaw: body.yaw };
  const kind = !code ? "solo" : link.room ? "host" : "join"; if (!restart({ do: kind, code, spot, settings: room?.settings }, kind === "join" ? { room: code } : { seed })) leave("The game stopped and could not start again by itself. Close the page and open it again.");
}, 1000);
function turn(t) {
  const real = (t - last) / 1000, dt = clamp(real, 0.0001, 0.1); last = t; now += Math.max(0, Math.min(real, 5));
  if (!world || !stage.w || !chart) return;
  beats[beatN++ % 600] = real; const look = input.poll(dt, !link || menuOpen || mapOpen);
  if (mapOpen && input.stick) { const { lx, ly, ry } = input.stick; if (lx || ly || ry) chartTo(lx * dt * 0.6, ly * dt * 0.6, Math.exp(ry * dt * 1.4)); }
  if (link && room && mine && !busy) {
    if (menuOpen && tab === "game" && room.phase === "results") replay.draw(dt, chart, room.settings.mode === "tag");
    simulate(dt); actions(); hearths(dt);
    if (emote && (now > emoteT || tucked || body.mode !== "ground" || hypot(body.vx, body.vz) > 1)) emote = 0;
    for (const q of sky) if (q.fall) falling(q); else if (!q.got) (q.lit && (q.ray.material.uniforms.a.value = 0.42 * clamp((now - q.lit) / 1.5, 0, 1))), (q.mesh.rotation.y = now * 1.6 + q.i), (q.mesh.position.y = q.y + Math.sin(now * 2 + q.i) * 0.08);
    if (input.thumb && !menuOpen && !mapOpen) { $("stick").hidden = false; $("stick").style.transform = `translate(${input.thumb.x}px, ${input.thumb.y}px)`; $("stick").firstChild.style.transform = `translate(${input.thumb.dx}px, ${input.thumb.dy}px)`; } else $("stick").hidden = true;
    if (!link) return;
    if ((sendIn -= dt) <= 0) (sendIn = 0.05), pushState();
    const s = lerpBody(prev, body, acc / DT); s.locked = locked(); s.carry = (!!carry && carry !== "boat" && !tucked) || mineNow.honey; s.pk = peek > 0.3; s.e = emote; s.sneak = room.phase === "honey";
    remotes(dt); camera(dt, s, mapOpen || menuOpen ? [0, 0] : look); flyWisp(dt, s);
    const seen = [...others.values()].filter((o) => o.at && o.shown), out = peek > 0.25; s.vx = body.vx; s.vz = body.vz;
    s.stone = stoned(); if (!!s.stone !== !!self.stone) (self.stone = s.stone), stage.puff(s, 18, { color: 0xb9b3a2, up: 1.5, out: 1.5, size: 0.26, y: 0.6 }), sound.play(s.stone ? "set" : "release");
    if (role() === "it" && !s.stone) s.reach = reaching(s, seen.map((o) => o.at));
    hold(self, mineNow.honey ? "honey" : carry, s, tucked, dt); honey.tick(dt, sound.play); race.tick(dt, now, body, (...a) => stage.puff(...a)); countIn(); if (self.prop) self.prop.visible = !out;
    mine.root.visible = !out && !shutIn() && !posing() && (!under() || hypot(body.vx, body.vz) > 0.4); mine.nap = true; mine.update(s, dt, col, tucked ? null : curious(s));
    drawItems(dt); statues.tick(world, body, [...(posing() ? [[myId, me().kind, posing()]] : []), ...[...others].filter(([, o]) => o.at?.st).map(([id, o]) => [id, o.rabbit.kind, world.statues[o.at.st - 1]])].filter(([id]) => !(out && id === myId)), now, dt); dreams.tick(dt, [[myId, me().kind, s, mine], ...[...others].filter(([, o]) => o.at && o.shown).map(([id, o]) => [id, o.rabbit.kind, o.at, o.rabbit])].filter(([,, , r]) => r.asleep && r.root.visible).map(([id, kind, q, r]) => [id, kind, q.x, q.y + r.top, q.z])); cloths.tick(world, body, dt, peek > 0.3 ? camYaw : null, () => sound.play("cloth", null, 1)); fly(dt); lights(dt, s);
    if (mine.steps !== mySteps) {
      mySteps = mine.steps; if (body.h > 1) sound.play(body.mode === "zip" ? "rope" : body.mode === "row" ? "oar" : "step", null, clamp(hypot(body.vx, body.vz) / 10, 0.1, 0.8));
      if (body.mode === "ground") { stage.puff(body, body.runT > 0.8 ? 3 : 1, { size: 0.16, out: 0.5, up: 0.4, fade: 0.25 }); if (!tucked && role() !== "seeker" && Math.abs(body.y - world.height(body.x, body.z)) < 0.3 && (body.y < 3 || body.y > (world.sky ? 134 : 104))) stage.print(body.x, body.y, body.z, Math.atan2(body.vx, body.vz)); }
    }
    // Pushing through a bush is loud, for you and for anyone listening.
    for (const [q, at] of [[body, null], ...seen.map((o) => [o.at, o.at])]) if (hypot(q.vx || 0, q.vz || 0) > 1.5 && now > (self.rustle || 0) && world.bushes.some((b) => Math.abs(b.x - q.x) < 2 && hypot(b.x - q.x, b.z - q.z) < b.r + 0.1 && Math.abs(b.y - q.y) < 1.2)) (self.rustle = now + 0.28), sound.play("rustle", at), stage.puff(q, 3, { color: 0x7f9a4a, up: 1.2, size: 0.12, y: 0.6, fade: 0.9 });
    hud(dt); placeTags(); drawMini(dt); if (mapOpen) drawMap(); lessons?.tick(dt); sound.ears(stage.cam); voices();
    friends.tick(dt, stage.cam.position, (n, at, far) => sound.play(n, at, 1, far), (...a) => stage.puff(...a));
    depths.tick(dt, world, s, stage.cam.position, sea != null, [...(body.dive && !tune(me().kind, { even: room.settings.even }).gills ? [s] : []), ...seen.map((o) => o.at).filter((q) => q.dive && !q.gills)].map((q) => ({ x: q.x, y: q.y, z: q.z, yaw: q.yaw, top: world.water(q.x, q.z, q.y) })), (...a) => stage.puff(...a));
    stage.draw(s, now, real, { top: sea, blocked, bodies: [body, ...(shakes = shakes.filter((q) => q.till > now)), ...seen.map((o) => o.at)].slice(0, 4) });
    if (photoIn > 0 && stage.drew && !blocked && !menuOpen && !mapOpen && (photoIn -= dt) <= 0) remember(stage.photo());
  } else if (!link) title(dt, real);
  else stage.draw({ x: body.x, y: body.y, z: body.z, h: 1.25 }, now, real);
  for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i], k = (m.t += dt) / m.time, d = m.s.position.distanceTo(stage.cam.position); m.s.scale.setScalar(d * (0.05 + ((m.t * 1.2) % 1) * 0.09)); m.s.material.opacity = (1 - k) * (1 - ((m.t * 1.2) % 1)); if (k >= 1) (m.s.removeFromParent(), marks.splice(i, 1)); }
}
let voiceT = 0;
function voices() { if (now < voiceT) return; voiceT = now + 0.4; let wet = 0; for (let i = 0; i < 8; i++) for (const r of [6, 18]) { const x = body.x + Math.cos(i * 0.785) * r, z = body.z + Math.sin(i * 0.785) * r; if (world.water(x, z) > world.height(x, z)) wet += r === 6 ? 0.1 : 0.05; } sound.ambience(now, { high: body.y, wet: clamp(wet, 0, 1), speed: hypot(body.vx, body.vy, body.vz), night: !!world.mood.night, bare: body.y > 105 || world.regionAt(body.x, body.z).kind === "mesa", at: body }); }
// Title screen: your character on the green, and the island behind.
function title(dt, real) {
  if (!mine) dress();
  const s = title.at?.w === world ? title.at : (title.at = stand()), a = s.yaw + Math.sin(now * 0.09) * 0.12, wide = innerWidth > 760;
  mine.root.visible = true; mine.nap = false; mine.update({ ...s, mode: "ground", h: 1.25, vx: 0, vy: 0, vz: 0, yaw: s.yaw + 0.45 }, dt, world.col, s.yaw + Math.sin(now * 0.4) * 0.3);
  const c = stage.cam, x = s.x + Math.sin(a) * 4.1, z = s.z + Math.cos(a) * 4.1; c.position.set(x, Math.max(world.height(x, z) + 0.5, s.y + 1.35), z); if (c.fov !== 50) (c.fov = 50), c.updateProjectionMatrix();
  const k = wide ? 0.14 : 0; c.lookAt(s.x - Math.cos(a) * k, s.y + 1.15, s.z + Math.sin(a) * k); wisp.s.visible = hunt.visible = fence.visible = denWall.visible = beam.visible = false;
  stage.draw(s, now, real); rehearse();
}
// Somewhere open with a long view of the mountains behind.
function stand() {
  const best_ = world.vista || world.view; if (best_) return { ...best_, w: world };
  let best = null, top = -1e9; const peak = world.regions.find((q) => q.kind === "peaks");
  for (const h of [world.home, ...world.land.sites.filter((q) => q.y > 4)]) for (let i = 0; i < 10; i++) {
    const a = i * 0.628, x = h.x + Math.sin(a) * (h.r * 0.5 + 10), z = h.z + Math.cos(a) * (h.r * 0.5 + 10), y = world.height(x, z), yaw = Math.atan2(x - peak.x, z - peak.z), far = hypot(x - peak.x, z - peak.z);
    if (y < 3 || y > 70 || world.water(x, z) > y || world.col.slope(x, z)[1] < 0.95 || world.col.touches(x, y + 1, z, 0.9) || far < 180 || far > 560) continue;
    const cx = x + Math.sin(yaw) * 4.1, cz = z + Math.cos(yaw) * 4.1, cy = y + 1.35; let v = -Math.abs(far - 330) * 0.02 - world.grassAt(x, z) * 4; if (world.col.touches(cx, cy, cz, 0.6) || world.height(cx, cz) > y + 0.7 || world.bushes.some((q) => hypot(q.x - (x + cx) / 2, q.z - (z + cz) / 2) < q.r + 3)) continue;
    for (const [e, up] of [[0, 0.12], [0.18, 0.1], [-0.18, 0.1], [0.36, 0.08], [-0.36, 0.08], [0, 0.03]]) { const r = world.col.ray(cx, cy, cz, -Math.sin(yaw + e), up, -Math.cos(yaw + e), 200); v += r ? r.d / 60 : 4; }
    if (v > top) (top = v), (best = { x, y, z, yaw, w: world });
  }
  return best || { ...world.spawns[0], w: world };
}

// ---- Entering and leaving --------------------------------------------------------------------------------------
$("name").value = localStorage.rabbitName || ""; $("code").value = (params.get("room") || "").toUpperCase();
if ($("code").value) ($("join").className = "go"), ($("host").className = "");
const today = () => `Day ${new Date().toISOString().slice(0, 10)}`;
async function enter(kind, retry = false) {
  if (!retry) knocks = 0; knocking++;
  const back = carry_; carry_ = null; const name = $("name").value.trim() || "Wanderer", buttons = [...$("title").querySelectorAll("button")]; localStorage.rabbitName = $("name").value.trim();
  sound.wake(); input.lock(); $("error").textContent = kind === "host" || kind === "join" ? "Connecting…" : ""; buttons.forEach((b) => (b.disabled = true));
  try {
    // Two people can only meet if both have the same version, so look before opening a door or knocking on one
    if (kind === "host" || kind === "join") { const s = await newer(), code = $("code").value.trim(); if (s && renew(s, { do: kind, code: kind === "join" ? code : null }, kind === "join" ? { room: code } : { seed: world?.seed ?? coming?.seed ?? first_() })) return; }
    if (kind === "daily" || kind === "learn") { const to = kind === "daily" ? today() : "Thistle"; if (coming && coming.seed !== to) unwanted(); await loadWorld(to); } else if (kind === "join") { if (coming && $("code").value.trim().toUpperCase() !== (params.get("room") || "").toUpperCase()) unwanted(); } else await landed();
    const opts = { seed: world?.seed, world, grow, look: stats().hat, kind: stats().kind, daily: kind === "daily", ...(kind === "host" && back?.code && { code: back.code, again: true, before: back.settings ? { settings: back.settings, players: [] } : null }), now: () => ({ seed: world.seed, world, at: { x: body.x, y: body.y, z: body.z, yaw: body.yaw } }) };
    if (kind === "join") { const code = $("code").value.trim(); if (code.length !== 5) throw new Error("Room codes have five letters or numbers."); link = await net.join(code, name, opts, onMessage, () => leave("You lost the connection to the room. If your friends are still playing, join again with the code."), (t) => ($("error").textContent = t)); }
    else link = kind === "host" ? await net.host(name, opts, onMessage) : net.solo(name, opts, onMessage);
    $("title").hidden = true; $("play").hidden = false; $("error").textContent = ""; input.active = true; if (kind !== "join") remember(); refresh();
    awake(true);
    if (kind === "host") (openMenu("game"), setTimeout(checkRoom, 500));
    else if (kind === "daily") link.send({ type: "start" });
    else if (kind === "learn") lessons = new Lessons({ body: () => body, world: () => world, tucked: () => tucked, room: () => room, look: () => camYaw, send: (m) => link.send(m), toast, say: (t) => input.say(t), chime: () => sound.play("charm"), hats: () => earned({ rounds: 1 }), done: () => { lessons = null; $("lesson").hidden = true; } });
    else toast(kind === "join" ? "Explore while the host sets up" : `${world.mood.name} on ${world.seed}, ${world.land.lay.toLowerCase()}. Go anywhere. ${input.kind === "touch" ? "Start" : input.names.start} hides three critters to find, and the menu has more games${input.kind === "touch" ? ". Tap Menu at the top to open it" : ""}.`, 6);
  } catch (e) { document.exitPointerLock?.(); $("loading").hidden = true; $("error").textContent = e.message; if (!world && !coming) backdrop(first_()); }
  buttons.forEach((b) => (b.disabled = false));
}
// Keep a phone or tablet from going to sleep in the middle of a round.
let lock_ = null; async function awake(on) { try { if (!on) return void (lock_?.release(), (lock_ = null)); lock_ = await navigator.wakeLock?.request("screen"); } catch {} }
document.addEventListener("visibilitychange", () => !document.hidden && link && awake(true));
function leave(why = "") {
  low = false; checking++; near_ = null; $("hint").hidden = true; awake(false);
  link?.close(); link = myId = null; clear(); rested = 0;
  input.active = false; document.exitPointerLock?.(); $("menu").hidden = $("play").hidden = $("lesson").hidden = $("loading").hidden = true; $("title").hidden = false; $("error").textContent = why; wardrobe(); if (!world && !coming) backdrop(first_());
}
// Forget the round and everybody in it
function clear() {
  closeMap(); room = lessons = null; menuOpen = tucked = busy = false; waiting = []; carry = null; peek = 0; rumours = []; birds = []; pin = null; night(); honey.set(null); race.set(null); emote = 0; home = null; mineNow = { charms: {}, slips: 0, slip: 0, frost: 0, acorns: 0, den: null };
  if (world) layout([]); friends.clear(); helping = pulling = rolling = pushed = null; statues.clear(); dreams.clear(); replay.clear(); for (const o of others.values()) drop(o); others.clear(); snaps.length = 0; self.prop?.removeFromParent(); Object.assign(self, { prop: null, kind: null }); mine?.dispose(); mine = null;
  for (let i = 0; i < (world?.charms.length || 0); i++) stage.world.userData.charm(i, true); taken = "";
}
for (const k of ["host", "solo", "learn", "daily"]) $(k).onclick = () => enter(k);
$("title").querySelector("form").onsubmit = (e) => (e.preventDefault(), enter("join"));
$("prev").onclick = () => pick(stats().kind - 1); $("next").onclick = () => pick(stats().kind + 1);
// How evenly the last ten seconds or so were drawn, in milliseconds between pictures
function beat() { const l = beats.filter(Boolean).sort((a, b) => a - b), q = (k) => Math.round((l[Math.floor((l.length - 1) * k)] || 0) * 1e4) / 10; return { half: q(0.5), most: q(0.95), worst: q(1), late: l.filter((v) => v > 1.5 * q(0.5) / 1000).length, of: l.length }; }
// What went wrong, if anything did, to paste into a message. No names, and nothing is sent by itself.
$("report").onclick = async () => {
  let old = "[]"; try { old = localStorage["hs.trouble"] || "[]"; } catch {}
  const text = JSON.stringify({ trouble: JSON.parse(old), now: { minutes: +(now / 60).toFixed(1), seed: world?.seed, phase: room?.phase, mode: body.mode, busy, tucked, low, carry, lost: !!stage.lost, level: stage.level, scale: +stage.scale.toFixed(2), size: [innerWidth, innerHeight, devicePixelRatio], beat: beat(), camera: [follow, lively], input: input.kind, held: [...input.down], thumb: !!input.thumb }, browser: navigator.userAgent }, null, 1);
  try { await navigator.clipboard.writeText(text); $("report").textContent = "Copied. Paste it into a message"; } catch { $("report").textContent = "This browser would not copy it"; }
};
$("resume").onclick = $("backtop").onclick = closeMenu; $("menu").onclick = (e) => { if (e.target === $("menu")) closeMenu(); }; // must not answer false, which would undo every tick in the menu
 $("quit").onclick = () => leave(); $("unstick").onclick = () => {
  closeMenu(); if (room.phase === "race") return void link.send({ type: "unstick" }); const again = now - freed < 60, at = !again && outside(world, { col, water: world.water, ropes: world.ropes, updrafts: world.updrafts, limit: world.limit, ring: room.phase === "tag" ? room.ring : null }, body, watch.trail);
  if (at) return setFree(at), void toast("You are on open ground close by. Still stuck? Press it again to go to a campfire.", 6);
  link.send({ type: "unstick" });
};
$("copy").onclick = async () => { try { await navigator.clipboard.writeText($("link").value); $("copy").textContent = "Copied"; } catch { $("link").select(); $("copy").textContent = "Press Cmd or Ctrl+C"; } setTimeout(() => ($("copy").textContent = "Copy link"), 1800); };
const settings = (seed, mode) => link.send({ type: "settings", seed, mode, hide: +$("hidet").value, seek: +$("seekt").value, tag: +$("tagt").value, clues: $("clues").value, bots: +$("bots").value, skill: $("skill").value, even: $("even").checked });
$("even").onchange = $("hidet").onchange = $("seekt").onchange = $("tagt").onchange = $("clues").onchange = $("bots").onchange = $("skill").onchange = () => settings();
for (const k in MODES) $("m" + k).onclick = () => settings(undefined, k);
$("seed").onchange = () => { const v = $("seed").value.trim(); if (v) (($("seed").value = ""), settings(v), closeMenu()); };
for (const k of ["isle", "sky", "deep", "any"]) $("g" + k).onclick = () => (settings(newSeed(Math.random, k === "any" ? undefined : k)), closeMenu());
$("start").onclick = () => (closeMenu(), acting(), link.send({ type: "start" })); $("fresh").onclick = () => (closeMenu(), link.send({ type: "start", fresh: true })); $("shareit").onclick = () => share(world.seed, $("shareit")); $("end").onclick = () => (link.send({ type: "stop" }), closeMenu());
$("signs").innerHTML = page(); $("again").onclick = () => { forget(); $("again").textContent = "They will show again as you play"; };
$("sens").value = input.sens; $("sens").oninput = () => (localStorage.sens = input.sens = +$("sens").value);
$("vol").value = localStorage.volume ?? 0.7; $("vol").oninput = () => sound.volume(+$("vol").value);
$("quality").value = localStorage["hs.quality"] ?? "auto"; $("quality").onchange = () => { localStorage["hs.quality"] = $("quality").value; stage.quality($("quality").value); };
// The graphics card can be taken away, most often on a tablet that went to sleep. Draw everything again.
stage.onrestored = async () => { if (!world) return; busy = true; const { seed } = world, on = [...items.values()].map(({ mesh, at, ...q }) => q); grown.delete(seed); await loadWorld(seed, true); if (on.length) layout(on); [...taken].forEach((c, i) => stage.world.userData.charm(i, c === "0")); busy = false; const list = waiting; waiting = []; for (const m of list) onMessage(m); };
// ---- Gamepads and fingers ----------------------------------------------------------------------------------------
const layer = () => (mapOpen ? $("bigmap") : menuOpen ? $("menu") : $("title").hidden ? null : $("title"));
input.onkind = (kind) => { hudKey = charmKey = ""; if (kind !== "keys") document.exitPointerLock?.(); lessons?.words(); if (menuOpen && tab === "how") drawControls(); $("rumblebox").hidden = kind !== "pad"; if (kind !== "touch") input.lift(); };
input.onpad = (on) => { toast(on ? "Controller connected" : "Controller disconnected", 2.5); if (!on && link && !menuOpen && playing()) openMenu(); $("padnote").textContent = on ? "Controller connected" : ""; };
input.onnav = (dx, dy) => { const l = layer(); if (l && l !== $("bigmap")) walk(l, dx, dy); };
input.onbutton = (i) => {
  const l = layer(); sound.wake(); if (!l) return;
  if (l === $("bigmap")) return void (i === 0 ? chartTo(0, 0, 1, true) : [1, 8].includes(i) ? closeMap() : i === 9 && openMenu());
  if (i === 0) return press(l);
  if (l !== $("menu")) return;
  if (i === 1 || i === 9) return closeMenu();
  if (i === 4 || i === 5) { const all = [...$("menu").querySelectorAll("[data-tab]")], k = all.findIndex((b) => b.dataset.tab === tab), b = all[(k + (i === 5 ? 1 : all.length - 1)) % all.length]; show(b.dataset.tab); b.focus(); }
};
for (const [id, k] of [["tjump", "jump"], ["tact", "act"], ["tuse", "use"], ["tslip", "slip"], ["tdrop", "drop"], ["thide", "hide"], ["tstart", "start"], ["mini", "map"], ["tmenu", "menu"], ["topmenu", "menu"], ["gact", "act"], ["ghide", "hide"], ["guse", "use"]]) input.button($(id), k);
for (const t of ["pointerdown", "keydown"]) addEventListener(t, () => sound.wake(), { passive: true });
input.arrows($("pad")); const walking = () => { document.body.dataset.walk = input.pads ? "pads" : "stick"; for (const id of ["walk", "walk2"]) $(id).querySelector("select").value = input.pads ? "pads" : "stick"; hudKey = ""; }; walking();
for (const id of ["walk", "walk2"]) $(id).querySelector("select").onchange = (e) => { input.pads = e.target.value === "pads"; localStorage["hs.pads"] = e.target.value; input.lift(); walking(); if (menuOpen && tab === "how") drawControls(); };
// Trying a key on the controls page shows what it is for
input.ontry = (k) => { if (!menuOpen || tab !== "how" || input.catching) return; const row = $("controls").querySelector(`[data-k="${["up", "down", "left", "right"].includes(k) ? "move" : k}"]`); if (!row) return; for (const e of $("controls").querySelectorAll(".tried")) e.classList.remove("tried"); for (const e of $("controls").querySelectorAll(`[data-a~="${k}"]`)) e.classList.add("tried"); row.classList.add("tried"); row.scrollIntoView({ block: "nearest" }); sound.play("tick"); };
input.onkeys = () => { hudKey = charmKey = ""; lessons?.words(); };
$("tocontrols").onclick = () => openMenu("how"); $("recheck").onclick = checkRoom;
$("closemap").onclick = closeMap; $("mapmenu").onclick = () => { closeMap(); openMenu(); }; $("devices").querySelectorAll("button").forEach((b) => (b.onclick = () => ((shownFor = b.dataset.kind), drawControls())));
$("follow").value = follow; $("follow").onchange = () => (localStorage["hs.follow"] = follow = $("follow").value);
$("lively").checked = lively; $("lively").onchange = () => { lively = $("lively").checked; localStorage["hs.lively"] = lively ? "1" : "0"; };
$("rumble").checked = input.shake; $("rumble").onchange = () => { input.shake = $("rumble").checked; localStorage["hs.rumble"] = input.shake ? "1" : "0"; input.rumble(0.6); };
// Escape lets go of the mouse without telling the page, so a mouse let go of while the page is in
// front means Escape. If the page is not in front, or the browser took the mouse back by itself just
// after giving it, that is no reason to stop the game: a click takes hold again.
let heldAt = 0; document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement) return void (heldAt = performance.now()); if (!input.active || menuOpen || mapOpen || input.kind !== "keys" || performance.now() - fullAt < 900) return; const had = performance.now() - heldAt; setTimeout(() => { if (!input.active || menuOpen || mapOpen || document.pointerLockElement) return; if (document.hasFocus() && !document.hidden && had > 400) openMenu(); else hint("Click to look around with the mouse again."); }, 120); });
addEventListener("keydown", (e) => { if (e.code !== "Escape") return; if (!link) return void (menuOpen && closeMenu()); mapOpen ? closeMap() : menuOpen ? closeMenu() : openMenu(); });
if (params.has("daily")) ($("daily").className = "go"), ($("host").className = "");
wardrobe();
// The menu is there at once, and an island grows behind it. A link can name one, but only for the first
// visit: refresh, and a new one grows. Whoever was sent a room code gets the island their friend is on.
{
  const named = params.has("daily") ? today() : params.get("seed")?.slice(0, 24), code = (params.get("room") || "").toUpperCase(), fresh_ = () => newSeed(Math.random, !visited().length || aged(navigator.userAgent) ? "isle" : undefined);
  first_ = () => named || fresh_(); $("title").hidden = false; $("loading").hidden = true;
  if (params.has("seed")) $("title").querySelector(".sub").textContent = params.has("v") && +params.get("v") !== VERSION ? "This link is from an older version of the game, so the island has changed since." : `Somebody wants to show you ${named}. Go and get lost in it.`;
  if (params.has("seed") || params.has("daily")) history.replaceState(null, "", location.pathname + (params.has("room") ? `?room=${params.get("room")}` : ""));
  if (carry_?.do === "join" && carry_.code) ($("code").value = carry_.code), enter("join");
  else if (["host", "solo"].includes(carry_?.do)) { const { do: kind, spot } = carry_; backdrop(first_()); enter(kind).then(() => { if (!spot || !link) return; if (kind === "solo") spawnAt(spot); toast(kind === "solo" ? "The game had stopped, so it started again by itself where you were." : "The game had stopped, so it started again by itself, with the same room code.", 5); }); }
  else if (code.length === 5 && !named) invited(code); else backdrop(first_());
}
requestAnimationFrame(frame);
window.game = { get mine() { return mine; }, get honey() { return honey; }, get race() { return race; }, get body() { return body; }, get world() { return world; }, get room() { return room; }, get link() { return link; }, get others() { return others; }, get snaps() { return snaps; }, get now() { return mineNow; }, get tucked() { return tucked; }, get carry() { return carry; }, get items() { return items; }, get friends() { return friends; }, get helping() { return helping; }, get col() { return col; }, get lessons() { return lessons; }, get rumours() { return rumours; }, get wisp() { return wisp; }, get busy() { return busy; }, get sky() { return sky; }, get fires() { return fires; }, get low() { return low; }, get area() { return near_; }, get emote() { return emote; }, get home() { return home; }, input, stage, look: (y, p) => ((camYaw = y), (camPitch = p), (lastLook = now)), warp: (s) => spawnAt(s), get cam() { return { camYaw, camDist: chase.dist.at, camPitch, blocked }; } };
