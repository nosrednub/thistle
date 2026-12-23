import * as THREE from "three";
import { createBody, step, DT, TUNE } from "../shared/controller.js";
import { makeWorld, newSeed, VERSION } from "../shared/world.js";
import { Rabbit, coat } from "./rabbit.js";
import { Stage, propObject, glowMap } from "./view.js";
import { Input } from "./input.js";
import * as net from "./net.js";
import * as sound from "./sound.js";

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), damp = (r, dt) => 1 - Math.exp(-r * dt);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const stage = new Stage($("c")), input = new Input($("c"));
const params = new URLSearchParams(location.search);

let link = null, world = null, room = null, myId = null, locked = false, boltEnds = 0, menuOpen = false;
let body = createBody({ x: 0, y: 0, z: 0 }), prev = { x: 0, y: 0, z: 0, yaw: 0 }, acc = 0, now = 0, sendIn = 0, playT = 0;
let camYaw = 0, camPitch = 0.22, camDist = 4.3, pivot = new THREE.Vector3(), lastLook = 0, dip = 0, disguise = null, hintReady = 0, clockEnd = null, lastTick = 0;
let photoIn = 0, trip = new THREE.Vector3(), quiet = 0, rise = 0, blocked = false, mine = null, myProp = null, followed = null;
const others = new Map(), snaps = [], marks = [];
const me = () => room?.players.find((p) => p.id === myId);

// ---- World and players ---------------------------------------------------------------
function loadWorld(seed) {
  if (world?.seed === String(seed)) return;
  // The host has already grown this one for the referee. Nothing changes a world once it is made.
  const made = link?.room?.world;
  world = made?.seed === String(seed) ? made : makeWorld(seed);
  stage.load(world);
  photoIn = 2.5;
}
// ---- Worlds you have been to. Only the name is needed to grow one back; the picture is a
// postcard to remember it by. ------------------------------------------------------------
const KEEP = 24, WORLDS = `hs.worlds.${VERSION}`;
const visited = () => {
  try {
    return JSON.parse(localStorage[WORLDS] || "[]");
  } catch {
    return [];
  }
};
function remember(photo) {
  const old = visited(), was = old.find((q) => q.seed === world.seed), list = [{ seed: world.seed, theme: world.mood.name, land: world.land, photo: photo || was?.photo }, ...old.filter((q) => q !== was)].slice(0, KEEP);
  try {
    localStorage[WORLDS] = JSON.stringify(list);
  } catch {}
}
function showWorlds() {
  const box = $("worlds"), host = room?.host === myId && ["lobby", "results"].includes(room.phase);
  box.replaceChildren(...visited().map((q) => {
    const b = document.createElement("button"), i = document.createElement("img"), n = document.createElement("b"), s = document.createElement("span");
    i.src = q.photo || "data:,"; i.alt = "";
    n.textContent = q.seed; s.textContent = q.theme;
    b.append(i, n, s);
    b.disabled = !host || q.seed === world.seed;
    b.title = q.seed === world.seed ? "You are here" : `Go back to ${q.seed}`;
    b.onclick = () => (settings(q.seed), closeMenu());
    return b;
  }));
  $("worldbox").hidden = !box.children.length;
}
// Begin looking at something worth walking towards.
function facing(s) {
  const good = ["tower", "tree", "ruins", "owl", "grove", "house"], far = (q) => Math.abs(Math.hypot(q.x, q.z) - 19), to = world.sites.filter((q) => good.includes(q.kind)).sort((a, b) => far(a) - far(b))[0];
  return to ? { ...s, yaw: Math.atan2(to.x - s.x, to.z - s.z) } : s;
}
function spawnAt(s) {
  body = createBody(s);
  prev = { x: s.x, y: s.y, z: s.z, yaw: body.yaw };
  camYaw = s.yaw;
  camPitch = 0.3;
  blocked = false;
  pivot.set(s.x, s.y + 1.1, s.z);
}
function avatar(p) {
  let o = others.get(p.id);
  if (!o) {
    o = { rabbit: new Rabbit(p.color), prop: null, steps: 0, tag: label(p.name) };
    stage.scene.add(o.rabbit.root);
    o.rabbit.root.add(o.tag);
    others.set(p.id, o);
  }
  return o;
}
function drop(o) {
  o.rabbit.dispose();
  o.prop?.removeFromParent();
}
function label(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  (c.width = 256), (c.height = 56);
  g.font = "600 34px system-ui"; g.textAlign = "center"; g.lineWidth = 7; g.strokeStyle = "#10202499"; g.fillStyle = "#fff";
  g.strokeText(text, 128, 38); g.fillText(text, 128, 38);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  s.scale.set(1.3, 0.285, 1);
  s.position.y = 1.78;
  return s;
}
function setProp(holder, kind, at, yaw) {
  if (holder.kind !== kind) {
    holder.prop?.removeFromParent();
    holder.prop = kind ? propObject(kind) : null;
    holder.kind = kind;
    if (holder.prop) stage.scene.add(holder.prop);
  }
  if (holder.prop) (holder.prop.position.set(at.x, at.y, at.z), (holder.prop.rotation.y = yaw));
}
const self = { prop: null, kind: null };

const ringMap = (() => {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 128;
  g.strokeStyle = "#fff"; g.lineWidth = 9;
  g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
  return new THREE.CanvasTexture(c);
})();
function mark(at, color, time = 3.5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringMap, color, transparent: true, depthTest: false }));
  s.position.set(at.x, at.y + 0.8, at.z);
  stage.scene.add(s);
  marks.push({ s, t: 0, time });
}

// ---- Messages ------------------------------------------------------------------------
function onMessage(m) {
  if (!m) return;
  if (m.type === "full" || m.type === "stale") return leave(m.type === "full" ? "That room already has eight players." : "The host is running a different version. Both of you should reload.");
  if (m.type === "welcome") {
    myId = m.id;
    loadWorld(m.seed);
    spawnAt(facing(m.spawn));
  } else if (m.type === "world") {
    loadWorld(m.seed);
    snaps.length = 0;
    spawnAt(facing(world.spawns[me()?.color % 8 || 0]));
    toast(`${world.mood.name}. A new world to learn.`, 3.5);
  } else if (m.type === "room") {
    const was = me()?.role;
    room = m;
    clockEnd = m.left === null ? null : now + m.left;
    const p = me();
    if (p && !mine) stage.scene.add((mine = new Rabbit(p.color)).root);
    if (was === "hider" && p?.role === "seeker" && m.phase === "seek") toast("Found! Now you are seeking too.");
    for (const [id, o] of others) if (!m.players.some((q) => q.id === id)) (drop(o), others.delete(id));
    refresh();
  } else if (m.type === "start") {
    spawnAt(facing(m.spawns[myId]));
    snaps.length = 0;
    locked = false;
    disguise = null;
    boltEnds = 0;
    stage.world?.userData.motes.forEach((q) => (q.visible = true));
    closeMenu();
  } else if (m.type === "lock") {
    locked = true;
    boltEnds = 0;
    disguise = m.disguise;
    body.h = m.low ? 0.72 : body.h;
    if (body.mode !== "climb") body.mode = "ground";
    if (disguise) (stage.puff(m, 14, { color: 0xf4e3b0, up: 1.6, size: 0.4 }), sound.play("leaf"));
    body.x = prev.x = m.x; body.y = prev.y = m.y; body.z = prev.z = m.z;
    body.vx = body.vy = body.vz = 0;
  } else if (m.type === "unlock") {
    locked = false;
    disguise = null;
    if (m.bolt) (boltEnds = now + m.bolt), toast("Go! Find a better place!");
  } else if (m.type === "snap") {
    snaps.push(m);
    if (snaps.length > 40) snaps.shift();
    if (Math.abs(m.t - 0.12 - playT) > 0.5) playT = m.t - 0.12;
  } else if (m.type === "event") onEvent(m);
  else if (m.type === "results") {
    const caught = m.players.filter((p) => p.foundBy), safe = m.players.filter((p) => p.role === "hider");
    $("results").innerHTML = "";
    const h = document.createElement("h2");
    h.textContent = m.why;
    $("results").append(h);
    for (const p of [...safe, ...caught]) {
      const d = document.createElement("div");
      d.textContent = p.foundBy ? `${p.name}: found by ${p.foundBy} after ${p.lasted} s` : `${p.name}: never reached`;
      $("results").append(d);
    }
    $("results").hidden = false;
    toast(m.why);
    setTimeout(() => room?.phase === "results" && openMenu(), 2800);
  }
}
function onEvent(e) {
  const role = me()?.role;
  if (e.kind === "release") (toast(role === "seeker" ? "Follow your wisp. It warms as you get close." : "The seeker is coming. Stay still.", 3.5), sound.play("release"));
  else if (e.kind === "found") (toast(e.id === myId ? "You were found" : `${e.name} was found`), sound.play("found"), mark(e, "#ffd257"));
  else if (e.kind === "hint" || e.kind === "bolt") {
    sound.play(e.kind, e, 1, 70);
    mark(e, e.kind === "bolt" ? "#ff7a4d" : "#ffffff");
    if (e.from !== myId) toast(e.kind === "bolt" ? "Someone is making a run for it!" : "A whistle…", 1.6);
  } else if (e.kind === "miss") sound.play("miss", null);
  else if (e.kind === "mote") gotMote(e);
  else if (e.kind === "sense") {
    if (wisp.heat !== e.heat) (sound.play("sense"), toast(["Cold", "Warm", "Hot", "Very close"][e.heat] + (e.high === 1 ? ", above you" : e.high === -1 ? ", below you" : ""), 2));
    wisp.heat = e.heat;
    wisp.pulse = 1;
  }
}

// ---- Interface -----------------------------------------------------------------------
let toastOff = 0;
function toast(text, time = 2.6) {
  $("toast").textContent = text;
  $("toast").style.opacity = 1;
  toastOff = now + time;
}
function openMenu() {
  if (!link) return;
  menuOpen = true;
  input.active = false;
  input.down.clear();
  document.exitPointerLock?.();
  $("menu").hidden = false;
  refresh();
}
function closeMenu() {
  menuOpen = false;
  $("menu").hidden = true;
  $("results").hidden = true;
  input.active = !!link;
  if (link) (input.lock(), $("c").focus());
}
function refresh() {
  if (!room) return;
  const amHost = room.host === myId, idle = room.phase === "lobby" || room.phase === "results";
  $("hostbox").style.display = amHost && idle ? "grid" : "none";
  $("waiting").hidden = amHost || !idle;
  $("end").hidden = !amHost || idle;
  $("stay").checked = !!room.settings.stay;
  if (menuOpen) showWorlds();
  if (document.activeElement !== $("seed")) $("seed").value = room.settings.seed;
  $("hidet").value = room.settings.hide;
  $("seekt").value = room.settings.seek;
  $("invite").hidden = !link?.code;
  if (link?.code) ($("roomcode").textContent = link.code), ($("link").value = `${location.origin}${location.pathname}?room=${link.code}`);
  $("who").innerHTML = "";
  for (const p of room.players) {
    const d = document.createElement("div"), i = document.createElement("i"), role = { seeker: "seeking", hider: p.ready ? "hidden" : "hiding", found: "found", free: "" }[p.role];
    i.style.background = coat(p.color).scarf;
    d.append(i, `${p.name}${p.id === myId ? " (you)" : ""}${role ? ", " + role : ""}${p.score ? ` · ${p.score}` : ""}`);
    $("who").append(d);
  }
}
let hudKey = "";
function hud(dt) {
  const p = me();
  if (!p) return;
  const left = clockEnd === null ? null : Math.max(0, clockEnd - now), mmss = left === null ? "" : `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, "0")}`;
  const bolting = boltEnds > now;
  $("clock").firstChild.textContent = bolting ? Math.ceil(boltEnds - now) : room.phase === "lobby" ? room.settings.seed : mmss || "No limit";
  $("clock").lastChild.textContent = bolting ? "seconds to find a new place" : { lobby: room.host === myId ? world.mood.name : "Waiting for the host to start", hide: p.role === "seeker" ? "They are hiding" : p.ready ? "Hidden. Waiting for the others" : "Find a hiding place", seek: p.role === "seeker" ? `${room.players.filter((q) => q.role === "hider").length} still hidden` : "Stay hidden", results: "A new world is next" }[room.phase];
  if (left !== null && left < 5.05 && left > 0 && Math.ceil(left) !== lastTick && room.phase !== "results") (lastTick = Math.ceil(left)), sound.play("tick");
  const blind = p.role === "seeker" && room.phase === "hide";
  $("blind").hidden = !blind;
  if (blind) $("blind").children[1].textContent = Math.ceil(left ?? 0);
  $("stamina").style.opacity = body.stamina < 0.995 && !locked ? 1 : 0;
  $("stamina").firstChild.style.width = body.stamina * 100 + "%";
  $("stamina").className = "hud" + (body.tired ? " tired" : "");
  // Only what you can do this moment. Everything else is automatic.
  const keys = [], act = actionNow(p), pad = input.pad;
  if (act) keys.push([pad ? "X" : "E", act.say]);
  if (p.role === "hider" && room.phase === "seek" && locked && hintReady <= now) keys.push([pad ? "Y" : "Click", "Whistle to earn a dash"]);
  if (body.leaf && body.mode === "air") keys.push([pad ? "A" : "Space", "Hold to glide"]);
  if (body.mode === "climb" && !locked) keys.push([pad ? "A" : "Space", "Leap"]);
  const k = JSON.stringify(keys);
  if (k !== hudKey) (hudKey = k), ($("keys").innerHTML = keys.map(([a, b, off]) => `<span class="${off ? "off" : ""}"><kbd>${a}</kbd>${b}</span>`).join(""));
  if (toastOff && now > toastOff) ($("toast").style.opacity = 0), (toastOff = 0);
}

// ---- Frame ---------------------------------------------------------------------------
const lerpBody = (a, b, k) => ({ ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + wrap(b.yaw - a.yaw) * k });
function simulate(dt) {
  const p = me(), frozen = locked || menuOpen || (p?.role === "seeker" && room.phase === "hide");
  const s = Math.sin(camYaw), c = Math.cos(camYaw), f = frozen ? 0 : input.f, r = frozen ? 0 : input.r;
  acc = Math.min(acc + dt, 0.1);
  let jump = !frozen && input.hit("jump");
  const heard = [];
  while (acc >= DT) {
    acc -= DT;
    prev = { x: body.x, y: body.y, z: body.z, yaw: body.yaw };
    if (locked) continue;
    step(body, { x: s * f - c * r, z: c * f + s * r, f, r, jump: !frozen && input.is("jump"), jumpPressed: jump }, DT, world.env);
    heard.push(...body.events);
    jump = false;
  }
  // A press that lands between fixed steps must not be lost.
  if (jump) input.hits.add("jump");
  for (const e of new Set(heard)) {
    if (e === "slick") {
      if (now > (simulate.slick || 0)) (sound.play("slick"), toast("Too smooth to climb. Look for ivy, wood or rock.", 1.6), (simulate.slick = now + 6));
      continue;
    }
    if (e === "land") (dip = clamp(body.impact * 0.014, 0, 0.3)), sound.play("land", null, clamp(body.impact / 22, 0.1, 1)), stage.puff(body, Math.round(clamp(body.impact, 3, 16)), { size: 0.26 + body.impact * 0.012 });
    else sound.play(e);
    if (e === "leaf") toast("A glider leaf! Hold Space in the air.", 3);
    if (e === "splash") stage.puff({ ...body, y: world.waterY }, 22, { color: 0xd8f4ff, up: 3.4, out: 1.7, size: 0.2, fall: 1.1, fade: 0.8 });
    if (e === "bounce" || e === "jump" || e === "slide") stage.puff(body, e === "jump" ? 4 : 10, { size: 0.24 });
  }
  if (body.y < -12) spawnAt(world.spawns[0]);
}
// The one action button does whatever makes sense here.
function actionNow(p) {
  if (!room || !p) return null;
  const mineToStart = room.host === myId;
  if (room.phase === "lobby") return mineToStart ? { say: "Start a round", send: { type: "start" } } : null;
  if (room.phase === "results") return mineToStart ? { say: "Next world", send: { type: "start" } } : null;
  if (p.role !== "hider") return null;
  if (room.phase === "hide") return p.ready ? { say: "Move again", send: { type: "unready" } } : ["ground", "climb"].includes(body.mode) ? { say: "Hide here", send: { type: "ready" } } : null;
  return locked && p.bolts > 0 ? { say: `Dash to a new place (${p.bolts})`, send: { type: "bolt" } } : null;
}
function actions() {
  const p = me();
  if (input.hit("menu")) return menuOpen ? closeMenu() : openMenu();
  if (!p || menuOpen) return;
  if (input.hit("tune") && !link.code) ($("tune").hidden = !$("tune").hidden), document.exitPointerLock();
  const act = input.hit("act") && actionNow(p), whistle = input.hit("whistle");
  if (act) (pushState(), link.send(act.send));
  if (whistle && p.role === "hider" && room.phase === "seek" && locked && hintReady < now) (hintReady = now + 25), link.send({ type: "hint" });
}
// ---- The wisp: a small light that travels with you. For a seeker it warms near rabbits. --
const wisp = { heat: 0, pulse: 0, way: null, till: 0, at: new THREE.Vector3(), s: new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), c: new THREE.Color() };
stage.scene.add(wisp.s);
const HEAT = ["#6fb8ff", "#ffd36a", "#ff9440", "#ff4a52"].map((c) => new THREE.Color(c));
function flyWisp(dt, s) {
  const seeking = me()?.role === "seeker" && room.phase === "seek", a = now * 1.1, led = wisp.till > now;
  wisp.s.visible = seeking || !["hide", "seek"].includes(room.phase);
  const to = led ? new THREE.Vector3(s.x + wisp.way[0] * 1.9, s.y + 1.2 + wisp.way[1] * 1.5, s.z + wisp.way[2] * 1.9) : new THREE.Vector3(s.x + Math.cos(a) * 0.75, s.y + 1.35 + Math.sin(a * 1.7) * 0.18, s.z + Math.sin(a) * 0.75);
  if (wisp.at.distanceTo(to) > 6) wisp.at.copy(to);
  wisp.at.lerp(to, damp(led ? 7 : 3.5, dt));
  wisp.pulse *= Math.exp(-1.6 * dt);
  wisp.c.lerp(seeking ? HEAT[wisp.heat] : HEAT[1], damp(3, dt));
  wisp.s.position.copy(wisp.at);
  wisp.s.material.color.copy(wisp.c).multiplyScalar(1.6 + wisp.pulse * 2);
  wisp.s.scale.setScalar(0.24 + wisp.pulse * 0.3 + 0.03 * Math.sin(now * 7));
}
function gotMote(e) {
  const q = stage.world?.userData.motes[e.i], role = me()?.role;
  if (q) (stage.puff(q.position, 18, { color: 0xffdc7a, up: 1.8, out: 1.6, size: 0.2, fall: 0, life: 1, y: 0, fade: 0.9 }), (q.visible = false));
  sound.play("leaf");
  if (e.way) (wisp.way = e.way), (wisp.till = now + 5);
  toast(e.way ? "Your wisp points the way" : role === "hider" && room.phase === "hide" ? "A golden mote! One more dash." : `Golden motes: ${e.n} of ${e.of}`);
}
function pushState() {
  if (locked) return;
  const r3 = (v) => Math.round(v * 1000) / 1000, s = { mode: body.mode, h: body.h };
  for (const k of ["x", "y", "z", "yaw", "vx", "vy", "vz", "nx", "ny", "nz"]) s[k] = r3(body[k]);
  link.send({ type: "state", s });
}
function remotes(dt) {
  if (!snaps.length) return;
  const newest = snaps.at(-1).t;
  playT += dt + clamp(newest - 0.12 - playT, -0.1, 0.1) * dt * 2;
  playT = Math.min(playT, newest);
  let i = snaps.length - 1;
  while (i > 0 && snaps[i].t > playT) i--;
  const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)], k = b.t > a.t ? clamp((playT - a.t) / (b.t - a.t), 0, 1) : 1, mineIs = me()?.role;
  const shown = new Set();
  for (const q of b.p) {
    const info = room.players.find((p) => p.id === q.id);
    if (!info) continue;
    const o = avatar(info), from = a.p.find((p) => p.id === q.id) || q, s = lerpBody(from, q, k);
    shown.add(q.id);
    o.at = s;
    s.locked = q.l;
    o.rabbit.root.visible = !q.d;
    setProp(o, q.d, s, s.yaw);
    if (!q.d) o.rabbit.update(s, dt, world.col);
    // Never label a hider for the person looking for them.
    o.tag.visible = room.phase === "lobby" || room.phase === "results" || info.role === "seeker" || mineIs === "hider";
    if (o.rabbit.steps !== o.steps) (o.steps = o.rabbit.steps), s.h > 1 && sound.play("step", s, clamp(Math.hypot(q.vx || 0, q.vz || 0) / 8, 0.2, 1));
  }
  for (const [id, o] of others) if (!shown.has(id)) (o.rabbit.root.visible = false), setProp(o, null);
}
// A camera that keeps the rabbit in sight. In the open it slides along walls like any other.
// Where there is no room for it, it stays back at a comfortable distance and the renderer
// opens a window through whatever is in between (see CUT in view.js).
function camera(dt, view, look) {
  if (Math.abs(look[0]) + Math.abs(look[1]) > 0.0005) lastLook = now;
  camYaw = wrap(camYaw - look[0]);
  camPitch = clamp(camPitch + look[1], -0.75, 1.3);
  const speed = Math.hypot(body.vx, body.vz), idle = now - lastLook, climbing = body.mode === "climb" && !locked;
  // Leave the mouse alone for a moment and the camera settles in behind you.
  if (climbing && idle > 0.5) camYaw += wrap(body.yaw - camYaw) * damp(2.6, dt);
  else if (idle > 1.1 && speed > 2 && !locked && (input.f > 0.1 || Math.abs(input.r) > 0.5)) {
    const off = wrap(Math.atan2(body.vx, body.vz) - camYaw);
    if (Math.abs(off) < 2.3) camYaw += off * damp(1.15 * clamp((idle - 1.1) * 2, 0, 1), dt);
  }
  if (idle > 1.6 && speed > 2 && !locked) camPitch += ((climbing ? 0.12 : 0.27) - camPitch) * damp(0.7, dt);
  dip *= Math.exp(-9 * dt);
  const low = view.h < 1, tx = view.x, ty = view.y + (low ? 0.6 : 1.05) - dip * 0.5, tz = view.z;
  if (Math.hypot(pivot.x - tx, pivot.y - ty, pivot.z - tz) > 6) pivot.set(tx, ty, tz), trip.set(0, 0, 0), (camDist = 5);
  pivot.x += (tx - pivot.x) * damp(20, dt); pivot.z += (tz - pivot.z) * damp(20, dt); pivot.y += (ty - pivot.y) * damp(Math.abs(ty - pivot.y) > 1.2 ? 15 : 7.5, dt);
  // Look slightly ahead of where you are going.
  trip.lerp(new THREE.Vector3(locked ? 0 : body.vx * 0.07, 0, locked ? 0 : body.vz * 0.07), damp(2.5, dt));
  const eye = pivot.clone();
  if (world.col.clear(pivot.x, pivot.y, pivot.z, pivot.x + trip.x * 1.4, pivot.y, pivot.z + trip.z * 1.4)) eye.add(trip);
  const cp = Math.cos(camPitch), d = new THREE.Vector3(-Math.sin(camYaw) * cp, Math.sin(camPitch), -Math.cos(camYaw) * cp);
  const want = (locked ? 5.6 : low ? 4 : climbing ? 5.4 : 5) + clamp(speed - 5, 0, 8) * 0.13;
  const side = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw)), up = new THREE.Vector3().crossVectors(d, side);
  let free = want;
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const o = eye.clone().addScaledVector(side, a * 0.2).addScaledVector(up, b * 0.2);
    if ((a || b) && !world.col.clear(eye.x, eye.y, eye.z, o.x, o.y, o.z)) continue;
    const h = world.col.ray(o.x, o.y, o.z, d.x, d.y, d.z, want + 0.3);
    if (h) free = Math.min(free, Math.max(0.3, h.d - 0.3));
  }
  // Too cramped to pull in: hold back and cut away. A wide band between on and off, and a
  // short memory, keep it from flickering.
  if (free < 2.5) quiet = now + 0.45;
  blocked = free < 2.5 || (blocked && (free < 3.3 || now < quiet));
  const goal = blocked ? Math.min(want, low ? 3.6 : 4.4) : free;
  camDist += (goal - camDist) * damp(goal < camDist ? 14 : 3.2, dt);
  const at = stage.cam.position.copy(eye).addScaledVector(d, camDist);
  // Rise over any hill in the way, so the ground itself never hides the rabbit.
  let lift = 0;
  for (let k = 2; k <= 8; k++) {
    const u = k / 8, x = eye.x + (at.x - eye.x) * u, z = eye.z + (at.z - eye.z) * u;
    lift = Math.max(lift, (world.height(x, z) + 0.3 - (eye.y + (at.y - eye.y) * u)) / u);
  }
  rise += (lift - rise) * damp(lift > rise ? 12 : 3, dt);
  at.y = Math.max(at.y + rise, world.height(at.x, at.z) + 0.25);
  stage.cam.lookAt(eye);
  const fov = 58 + clamp(speed - 5.5, 0, 8) * 1.2;
  if (Math.abs(fov - stage.cam.fov) > 0.05) (stage.cam.fov += (fov - stage.cam.fov) * damp(3, dt)), stage.cam.updateProjectionMatrix();
}
// What a curious rabbit would look at: other rabbits first, then something golden.
function curious(s) {
  let best = 7, yaw = camYaw;
  const try_ = (q, k) => {
    const d = Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) * k, a = Math.atan2(q.x - s.x, q.z - s.z);
    if (d < best && d > 0.4 && Math.abs(wrap(a - s.yaw)) < 1.5) (best = d), (yaw = a);
  };
  for (const o of others.values()) if (o.at && o.rabbit.root.visible) try_(o.at, 0.6);
  for (const q of stage.world?.userData.motes || []) if (q.visible) try_(q.position, 1);
  return yaw;
}
let last = performance.now(), mySteps = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const real = (t - last) / 1000, dt = clamp(real, 0.0001, 0.1);
  last = t;
  now += Math.max(0, Math.min(real, 5));
  if (!world) return;
  const look = input.poll(dt);
  if (link && room && mine) {
    simulate(dt);
    actions();
    if ((sendIn -= dt) <= 0) (sendIn = 0.05), pushState();
    const s = lerpBody(prev, body, acc / DT);
    s.locked = locked;
    remotes(dt);
    camera(dt, s, look);
    flyWisp(dt, s);
    mine.root.visible = !disguise;
    setProp(self, disguise, s, s.yaw);
    mine.update(s, dt, world.col, locked ? null : curious(s));
    if (mine.steps !== mySteps) {
      mySteps = mine.steps;
      if (body.h > 1) sound.play("step", null, clamp(Math.hypot(body.vx, body.vz) / 10, 0.1, 0.8));
      if (body.mode === "ground") stage.puff(body, body.runT > 0.8 ? 3 : 1, { size: 0.16, out: 0.5, up: 0.4, fade: 0.25 });
    }
    // Pushing through a bush is loud, for you and for anyone listening.
    for (const [q, at] of [[body, null], ...[...others.values()].filter((o) => o.at && o.rabbit.root.visible).map((o) => [o.at, o.at])]) {
      const brisk = Math.hypot(q.vx || 0, q.vz || 0) > 1.5 && world.bushes.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < b.r + 0.1 && Math.abs(b.y - q.y) < 1.2);
      if (brisk && now > (q.rustle || self.rustle || 0)) (self.rustle = now + 0.28), sound.play("rustle", at), stage.puff(q, 3, { color: world.mood.leaf[0], up: 1.2, size: 0.12, y: 0.6, fade: 0.9 });
    }
    hud(dt);
    sound.ears(stage.cam);
    stage.draw(s, now, real, { blocked, bodies: [body, ...[...others.values()].filter((o) => o.at && o.rabbit.root.visible).map((o) => o.at)].slice(0, 4) });
    // Photograph the world the first time you are standing somewhere with a view.
    if (photoIn > 0 && !blocked && !menuOpen && (photoIn -= dt) <= 0) remember(stage.photo());
  } else {
    // Title screen: a slow orbit over the world
    const a = now * 0.045, x = Math.cos(a) * 23, z = Math.sin(a) * 23;
    wisp.s.visible = false;
    stage.cam.position.set(x, Math.max(world.height(x, z) + 5, world.spawns[0].y + 8), z);
    stage.cam.lookAt(0, world.spawns[0].y + 3, 0);
    stage.draw({ x: 0, y: world.spawns[0].y, z: 0 }, now, real);
  }
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i], k = (m.t += dt) / m.time, d = m.s.position.distanceTo(stage.cam.position);
    m.s.scale.setScalar(d * (0.05 + ((m.t * 1.2) % 1) * 0.09));
    m.s.material.opacity = (1 - k) * (1 - ((m.t * 1.2) % 1));
    if (k >= 1) (m.s.removeFromParent(), marks.splice(i, 1));
  }
}

// ---- Entering and leaving ------------------------------------------------------------
$("name").value = localStorage.rabbitName || "";
$("code").value = (params.get("room") || "").toUpperCase();
if ($("code").value) ($("join").className = "go"), ($("solo").className = "");
async function enter(kind) {
  const name = $("name").value.trim() || "Rabbit", buttons = [...$("title").querySelectorAll("button")];
  localStorage.rabbitName = $("name").value.trim();
  sound.wake();
  input.lock();
  $("error").textContent = kind === "solo" ? "" : "Connecting…";
  buttons.forEach((b) => (b.disabled = true));
  try {
    const opts = { seed: world.seed, world };
    if (kind === "solo") link = net.solo(name, opts, onMessage);
    else if (kind === "host") link = await net.host(name, opts, onMessage);
    else {
      if ($("code").value.trim().length !== 5) throw new Error("Room codes have five letters or numbers.");
      link = await net.join($("code").value.trim(), name, onMessage, () => leave("The host left, so the room closed."));
    }
    $("title").hidden = true;
    $("play").hidden = false;
    $("error").textContent = "";
    input.active = true;
    refresh();
    if (kind === "host") openMenu();
    else toast(`${world.mood.name}. Look around, then press E to play.`, 4), kind === "join" && toast("Explore while the host sets up.", 4);
  } catch (e) {
    document.exitPointerLock?.();
    $("error").textContent = e.message;
  }
  buttons.forEach((b) => (b.disabled = false));
}
function leave(why = "") {
  link?.close();
  link = room = myId = null;
  locked = menuOpen = false;
  disguise = null;
  for (const o of others.values()) drop(o);
  others.clear();
  snaps.length = 0;
  setProp(self, null);
  mine?.dispose();
  mine = null;
  input.active = false;
  document.exitPointerLock?.();
  $("menu").hidden = $("play").hidden = $("tune").hidden = true;
  $("title").hidden = false;
  $("error").textContent = why;
}
$("solo").onclick = () => enter("solo");
$("host").onclick = () => enter("host");
$("title").querySelector("form").onsubmit = (e) => (e.preventDefault(), enter("join"));
$("resume").onclick = closeMenu;
$("quit").onclick = () => leave();
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("link").value);
    $("copy").textContent = "Copied";
  } catch {
    $("link").select();
    $("copy").textContent = "Press Cmd or Ctrl+C";
  }
  setTimeout(() => ($("copy").textContent = "Copy link"), 1800);
};
const settings = (seed) => link.send({ type: "settings", seed: seed || $("seed").value.trim(), hide: +$("hidet").value, seek: +$("seekt").value, stay: $("stay").checked });
$("stay").onchange = $("seed").onchange = $("hidet").onchange = $("seekt").onchange = () => settings();
$("apply").onclick = () => (settings(newSeed()), closeMenu());
$("start").onclick = () => link.send({ type: "start" });
$("end").onclick = () => (link.send({ type: "stop" }), closeMenu());
$("sens").value = input.sens;
$("sens").oninput = () => (localStorage.sens = input.sens = +$("sens").value);
$("vol").value = localStorage.volume ?? 0.7;
$("vol").oninput = () => sound.volume(+$("vol").value);
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement && input.active && !menuOpen && $("tune").hidden) openMenu();
});
addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || !link || document.pointerLockElement) return;
  menuOpen ? closeMenu() : openMenu();
});
// Movement tuning, for practice only
$("tune").innerHTML = "<h2>Movement tuning</h2>" + Object.entries(TUNE).map(([k, v]) => `<label>${k}<input type="range" data-k="${k}" min="0" max="${v * 2.5}" step="${v / 50}" value="${v}"><output>${v}</output></label>`).join("");
$("tune").oninput = (e) => {
  TUNE[e.target.dataset.k] = +e.target.value;
  e.target.nextElementSibling.textContent = (+e.target.value).toFixed(2);
};

loadWorld(params.get("seed") || newSeed());
requestAnimationFrame(frame);
document.title = "Hide & Seekers";
window.game = { get mine() { return mine; }, get body() { return body; }, get world() { return world; }, get room() { return room; }, get link() { return link; }, get others() { return others; }, get snaps() { return snaps; }, get locked() { return locked; }, stage, look: (y, p) => ((camYaw = y), (camPitch = p), (lastLook = now)), warp: (s) => spawnAt(s), get cam() { return { camYaw, camDist, camPitch, blocked }; } };
