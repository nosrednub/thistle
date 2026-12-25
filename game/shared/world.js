// A name becomes a world: land, landmarks, forests, ropes, rising air and hiding places.
// Drawing, collision, sight and the referee all read this one description.
import { Collider } from "./collide.js";
import { makeLand, at, N, S, HALF, REGIONS } from "./land.js";
import { kitList, piece, each } from "./pieces.js";
import { leaning } from "./things.js";
import { furnish } from "./hideouts.js";
import { extras } from "./extras.js";
import { seat } from "./seat.js";
import { realmOf, anyRealm, PREFIX } from "./realm.js";
import { growSky } from "./sky.js";
import { growDeep } from "./deep.js";
import { stream, Noise, clamp, mix, smooth } from "./num.js";
export { stream, N, S, HALF, REGIONS };
export const VERSION = 6, LOW = 0.72, TALL = 1.25;
const { sin, cos, PI, hypot, floor } = Math, far = (a, b) => hypot(a.x - b.x, a.z - b.z);
const FIRST = ["Whisper", "Amber", "Thistle", "Hollow", "Moon", "Bramble", "Fern", "Ember", "Willow", "Silver", "Honey", "Raven", "Clover", "Mist", "Starling", "Juniper"], LAST = ["isle", "reach", "haven", "mere", "holm", "wold", "crest", "vale", "shore", "wick", "rock", "wind"];
export const newSeed = (rng = Math.random, kind = anyRealm(rng)) => { const p = (a) => a[floor(rng() * a.length)]; return `${PREFIX[kind]}${p(FIRST)}${p(LAST)} ${floor(rng() * 900) + 100}`; };
export const MOODS = [
  { name: "Golden evening", sun: [0.74, 0.36, 0.42], light: 0xffc68c, power: 5.8, sky: [0x4a7cb4, 0xf2cda4], fog: 0xd9bf9c, far: 0x9aa9b4, ground: 0x5a5138, fill: 0.95, gain: 2.05 },
  { name: "Bright morning", sun: [0.45, 0.62, -0.5], light: 0xffe4be, power: 5.0, sky: [0x4d6f90, 0xc4cdcc], fog: 0xbfc4bb, far: 0x8c9fab, ground: 0x565a3c, fill: 0.85, gain: 1.36 },
  { name: "Rosy dawn", sun: [-0.7, 0.32, 0.5], light: 0xffc2a6, power: 4.8, sky: [0x5b7ab4, 0xf0b8a2], fog: 0xd8b3a6, far: 0x9fa3b8, ground: 0x594b42, fill: 0.95, gain: 2.05 },
  { name: "Moonlit night", sun: [-0.4, 0.66, 0.5], light: 0xa9c9ff, power: 1.9, sky: [0x101d3a, 0x37587d], fog: 0x2d4560, far: 0x223850, ground: 0x1c2630, fill: 1.1, gain: 1.7, night: true },
  { name: "After the rain", sun: [0.5, 0.5, 0.65], light: 0xfff0d2, power: 4.0, sky: [0x5c7a8d, 0xc6d1ca], fog: 0xb9c4bd, far: 0x93a4a8, ground: 0x4c5238, fill: 1, gain: 1.6 },
];
// What stands where. Regions listed in "in"; r is the level ground it needs.
const WANTS = [
  { id: "village", kind: "village", in: ["vale"], r: 36, gap: 6 }, { id: "light", kind: "tower", v: 1, in: ["coast"], r: 7, high: 1, face: "in", label: "The Lighthouse" }, { id: "mill", kind: "tower", v: 2, in: ["vale", "heath", "birch"], r: 7, high: 1, face: "in", label: "The Old Mill" }, { id: "watch", kind: "tower", v: 0, in: ["mesa", "peaks"], r: 7, high: 1, label: "The Watchtower" },
  { id: "elder0", kind: "elder", isle: 0, in: [], r: 12, label: "The Island Elder" }, { id: "elder1", kind: "elder", in: ["deepwood"], r: 13, label: "Grandmother Oak" }, { id: "elder2", kind: "elder", in: ["blossom", "deepwood", "birch"], r: 13, label: "The Hollow Giant" },
  { id: "wreck", kind: "wreck", in: [], r: 9, shore: true, trail: false, label: "The Wreck" }, { id: "hamlet", kind: "hamlet", in: ["birch", "blossom"], r: 21, label: "The Hamlet" },
  ...[["peaks"], ["peaks"], ["mesa"], ["deepwood"], ["coast"], ["heath", "birch"], ["marsh", "glen"]].map((q, i) => ({ id: "cave" + i, kind: "cave", v: q[0] === "mesa" ? 1 : i % 2 ? 2 : 0, in: q, r: 13, steep: 0.25, label: ["Echo Cave", "The Deep Den", "Red Hollow", "Rootcellar Cave", "Smuggler's Cave", "The Quiet Rooms", "Glowwater Cave"][i] })),
  ...[["mesa"], ["mesa"], ["coast"], ["peaks"]].map((q, i) => ({ id: "arch" + i, kind: "arch", v: i < 2 ? 1 : 0, in: q, r: 11, trail: i % 2 === 0, label: ["Sunset Arch", "The Needle's Eye", "Gull Arch", "Giant's Doorway"][i] })),
  ...[["mesa"], ["mesa"], ["peaks"], ["marsh"], ["heath"]].map((q, i) => ({ id: "spire" + i, kind: "spires", v: i < 2 ? 1 : 0, in: q, r: 10, trail: false, label: ["The Fingers", "Red Chimneys", "The Sentinels", "Fen Stacks", "The Watchers"][i] })),
  { id: "ruin0", kind: "ruin", in: ["heath"], r: 13, label: "The Fallen Hall" }, { id: "ruin1", kind: "ruin", in: ["blossom", "marsh"], r: 13, label: "The Drowned Chapel" }, { id: "ruin2", kind: "ruin", in: ["peaks"], r: 13, label: "Hall of the Mountain" }, { id: "ruin3", kind: "ruin", isle: 2, in: [], r: 11, label: "The Lake Temple" },
  { id: "stone0", kind: "stones", in: ["heath"], r: 12, label: "The Ring of Nine" }, { id: "stone1", kind: "stones", isle: 3, in: [], r: 10, label: "The Lake Stones" }, { id: "stone2", kind: "stones", in: ["glen", "blossom"], r: 12, label: "The Listening Stones" },
  ...[["deepwood"], ["deepwood"], ["deepwood"], ["deepwood", "glen"], ["birch", "glen"], ["marsh"]].map((q, i) => ({ id: "tree" + i, kind: "treehouse", in: q, r: 6, gap: 10, trail: i % 3 === 0, label: "A treehouse" })),
  ...[["vale"], ["blossom"], ["glen"], ["birch"], ["heath"]].map((q, i) => ({ id: "bur" + i, kind: "burrow", in: q, r: 9, label: "A burrow" })),
  ...[["deepwood"], ["coast"], ["marsh"], ["peaks"], ["glen"]].map((q, i) => ({ id: "cot" + i, kind: "lodge", v: i, in: q, r: 8, label: ["The Woodcutter's", "The Fisher's Cottage", "The Fen Cottage", "The Mountain Lodge", "The Mushroom Picker's"][i] })), { id: "cot9", kind: "lodge", v: 2, isle: 1, in: [], r: 8, label: "The Hermit's Isle" },
  ...[["peaks"], ["mesa"], ["blossom"], ["coast"], ["deepwood"]].map((q, i) => ({ id: "camp" + i, kind: "camp", in: q, r: 7, label: "A camp" })),
  ...Array.from({ length: 11 }, (_, i) => ({ id: "pile" + i, kind: "pile", in: [], r: 6, loose: false, trail: false, gap: 6 })),
];
// Red rock belongs to the red country: the last few shapes of each kind are cut from it
const stone = (kind, v, grey, all) => (kind === "mesa" ? grey + (v % (all - grey)) : v % grey);
export const EACH = { cottage: 5, burrow: 2, cave: 3, boulder: 6, pile: 3, scar: 6, mushroom: 6, oak: 4, pine: 4, birch: 3, willow: 2, palm: 2, snag: 2, log: 3, pumpkin: 2, treehouse: 2, elder: 2, arch: 2, spires: 2, hay: 2 };
// trees per region: [kind, how often], and spacing in metres
export const FLORA = {
  deepwood: { gap: 6.2, fill: 0.86, mix: [["oak", 5], ["pine", 4], ["snag", 0.5], ["log", 0.35], ["bush", 3], ["boulder", 0.4]] }, birch: { gap: 6.8, fill: 0.66, mix: [["birch", 7], ["bush", 2], ["log", 0.25], ["boulder", 0.4]] },
  blossom: { gap: 8.6, fill: 0.55, mix: [["oak", 5], ["bush", 2.4], ["boulder", 0.4]] }, vale: { gap: 13, fill: 0.36, mix: [["oak", 3], ["bush", 3], ["hay", 0.5], ["boulder", 0.4]] }, heath: { gap: 12, fill: 0.36, mix: [["bush", 4], ["boulder", 2.4], ["snag", 0.8], ["pine", 0.8]] },
  marsh: { gap: 9, fill: 0.5, mix: [["willow", 5], ["snag", 1.4], ["bush", 1.6], ["log", 0.4]] }, glen: { gap: 8.2, fill: 0.62, mix: [["mushroom", 6], ["bush", 1.2], ["pine", 0.8], ["log", 0.25]] }, mesa: { gap: 13, fill: 0.32, mix: [["snag", 1], ["boulder", 3], ["bush", 1.6], ["palm", 1]] },
  coast: { gap: 12, fill: 0.36, mix: [["pine", 2], ["bush", 3], ["boulder", 1.6]] }, peaks: { gap: 9.5, fill: 0.42, mix: [["pine", 6], ["boulder", 3], ["snag", 0.4]] },
};
export const GRASS = { vale: 1, heath: 0.8, birch: 0.75, blossom: 0.85, deepwood: 0.42, coast: 0.85, marsh: 0.75, glen: 0.6, mesa: 0.18, peaks: 0.25 };

// crew: helpers that make the heavy parts elsewhere (see pieces.js). Whoever gives one must answer a promise with what it brings.
// seated: false leaves out the last look round, for a test that compares
export function* growWorld(seed, crew = null, seated = true) {
  seed = String(seed);
  const realm = realmOf(seed);
  if (realm === "sky") return yield* growSky(seed, crew);
  if (realm === "deep") return yield* growDeep(seed, crew);
  const r = stream(seed, "world"), land = yield* makeLand(seed, WANTS.map((q) => ({ ...q }))), { h, wet, path, biome, regions, lake } = land, n = new Noise(seed, "plants"), mood = MOODS[[0, 0, 0, 1, 1, 1, 2, 2, 4, 4, 3][r.int(11)]];
  // ---- One of each thing, then a few variations of the common ones
  const kit = {}, list = kitList(seed); for (const q of yield* each(crew, "kit", list.length, (i) => piece(seed, ...list[i]), 0.78, 0.92)) (kit[q.kind] ||= []).push(q);
  const col = new Collider(h, N, S), things = [], spots = [], lights = [], anchors = [], spins = [], places = [], items = [], ropes = [], height = (x, z) => col.height(x, z);
  const goods = stream(seed, "goods"), turn = (q, p) => { const c = cos(q.yaw), s = sin(q.yaw); return { x: q.x + (p.x * c + p.z * s) * q.s, y: q.y + p.y * q.s, z: q.z + (p.z * c - p.x * s) * q.s }; };
  const put = (kind, v, x, y, z, yaw = 0, s = 1, at = null) => {
    const list = kit[kind], k = list[((v % list.length) + list.length) % list.length], q = { k, x, y, z, yaw, s, at };
    things.push(q); if (k.shape) q.body = col.add(k.shape, x, y, z, yaw, s);
    for (const p of k.spots) spots.push({ ...turn(q, p), kind: p.kind, yaw: yaw + p.yaw, at: at?.label || null, owner: kind });
    for (const p of k.lights) lights.push({ ...turn(q, p), c: p.c, r: p.r * s });
    for (const p of k.anchor || []) anchors.push({ ...turn(q, p), q, kind });
    if (k.spin) spins.push({ mesh: k.spin.mesh, ...turn(q, k.spin), yaw });
    for (const p of k.doors || []) items.push({ id: items.length, kind: "door", ...turn(q, p), yaw, s: p.s || 1, open: goods.next() < 0.35 ? (goods.next() < 0.5 ? 1 : -1) : 0 });
    for (const p of k.climb || []) { const [a, b] = [p.a, p.b].map(([x, y, z]) => turn(q, { x, y, z })); ropes.push({ a: xyz(a), b: xyz(b), sag: 0, steep: true, fast: true, bare: true, face: [sin(yaw + p.face), cos(yaw + p.face)] }); }
    if (k.ladder) { const a = turn(q, { x: k.ladder.x, z: k.ladder.z, y: k.ladder.y1 }), y0 = height(a.x, a.z) + 0.3; ropes.push({ a: { x: a.x, y: y0, z: a.z }, b: a, sag: 0, steep: true }); }
    return q;
  };
  const drop = (kind, x, z, yaw, y = height(x, z)) => items.push({ id: items.length, kind, x, y, z, yaw });
  const litter = (q, d, m) => { for (let i = 0; i < m; i++) { const a = r.next() * 6.28, e = d * r.range(0.8, 1.15), x = q.x + cos(a) * e, z = q.z + sin(a) * e; if (!col.touches(x, height(x, z) + 0.75, z, 0.62)) drop(r.pick(["crate", "barrel", "basket"]), x, z, r.next() * 6); } };
  for (const q of land.sites) {
    const { x, y, z, yaw } = q; if (q.label && !q.label.startsWith("A ")) places.push({ name: q.label, x, y, z, kind: q.kind });
    if (q.kind === "village" || q.kind === "hamlet") {
      const big = q.kind === "village", count = big ? 7 : 4, R = big ? 21 : 12; if (big) q.label = land.regions[q.region].name.replace(/^The /, "") + " Village", places.push({ name: q.label, x, y, z, kind: "village" });
      for (let i = 0; i < count; i++) { const a = yaw + (i / count) * 2 * PI + r.range(-0.12, 0.12), d = R + r.range(-1.5, 3); put("cottage", i, x + sin(a) * d, height(x + sin(a) * d, z + cos(a) * d), z + cos(a) * d, a + PI + r.range(-0.35, 0.35), 1, q); }
      put(big ? "well" : "post", 0, x, y, z, 0, 1, q); if (big) { for (let i = 0; i < 3; i++) { const a = yaw + 0.5 + i * 2.1; put("stall", 0, x + sin(a) * 7.5, y, z + cos(a) * 7.5, a + PI, 1, q); } put("cart", 0, x + sin(yaw + 1.6) * 11, y, z + cos(yaw + 1.6) * 11, r.next() * 6, 1, q); }
      for (let i = 0; i < (big ? 6 : 2); i++) { const a = yaw + 0.45 + (i / (big ? 6 : 2)) * 2 * PI, d = R * 0.62; put("post", 0, x + sin(a) * d, height(x + sin(a) * d, z + cos(a) * d), z + cos(a) * d, r.next() * 6, 1, q); }
      for (let i = 0; i < (big ? 14 : 5); i++) { const a = r.next() * 6.28, d = R * r.range(1.42, 1.62), u = x + sin(a) * d, v = z + cos(a) * d; if (path[idx(u, v)] < 0.2) put("fence", 0, u, height(u, v), v, a, 1); }
      for (let i = 0; i < 3; i++) { const a = r.next() * 6.28, d = R * 1.35, u = x + sin(a) * d, v = z + cos(a) * d; if (!col.touches(u, height(u, v) + 1, v, 2)) put("hay", i, u, height(u, v), v, r.next() * 6, 1, q); }
      litter(q, R * 0.75, big ? 6 : 3);
    } else if (q.kind === "camp") { put("tent", 0, x, y, z, yaw, 1, q); put("tent", 0, x + sin(yaw + 2.2) * 5, height(x + sin(yaw + 2.2) * 5, z + cos(yaw + 2.2) * 5), z + cos(yaw + 2.2) * 5, yaw - 0.8, 1, q); litter(q, 5.6, 4); }
    else if (q.kind === "lodge") { put("cottage", q.v, x, y, z, yaw, 1, q); litter(q, 7.2, 2); }
    else { put(q.kind, q.kind === "pile" ? stone(land.regionAt?.(x, z).kind ?? regions[biome[idx(x, z)]].kind, r.int(9), 2, 3) : q.v ?? r.int(9), x, y, z, yaw, q.kind === "pile" ? r.range(0.85, 1.25) : q.kind === "elder" && q.isle != null ? 0.86 : 1, q); if (["tower", "ruin", "burrow", "wreck"].includes(q.kind)) litter(q, q.r * 0.95, 3); }
  }
  for (const b of land.bridges) put("bridge", 0, b.x, b.y + 0.55, b.z, b.yaw, 1);
  // Jetties with a boat alongside, on the lake, its isles and the sea shore
  const landing = (x0, z0, ux, uz, far_, y, deck = true) => {
    for (let d = 0, was = false; d < far_; d += 1) {
      const x = x0 + ux * d, z = z0 + uz * d, wetHere = height(x, z) < y - 0.2; if (!wetHere) { was = true; continue; } if (!was) continue; was = false;
      const at = (l, o) => ({ x: x + ux * l + uz * o, z: z + uz * l - ux * o }), l0 = deck ? 6.2 : 3.4, o = deck ? 2 : 0;
      if ([-2.2, 0, 2.2].some((l) => { const p = at(l0 + l, o); return height(p.x, p.z) > y - (deck ? 0.75 : 0.5) || col.touches(p.x, y + 0.5, p.z, 1); }) || [0, 3, 6, 8].some((l) => { const p = at(l, 0); return col.touches(p.x, y + 1.3, p.z, 0.8); }) || land.bridges.some((b) => far(b, { x, z }) < 26)) continue;
      const yaw = Math.atan2(ux, uz), p = at(l0, o); if (deck) put("jetty", 0, x, y, z, yaw, 1); items.push({ id: items.length, kind: "boat", x: p.x, y: y - 0.35, z: p.z, yaw: deck ? yaw : yaw + goods.range(-0.5, 0.5) }); return true;
    }
    return false;
  };
  for (let i = 0, n = 0, a0 = goods.next() * 6.28; i < 24 && n < 4; i++) { const a = a0 + (i % 4) * (PI / 2) + floor(i / 4) * 0.26, d = lake.r + 45; if (landing(lake.x + cos(a) * d, lake.z + sin(a) * d, -cos(a), -sin(a), 90, lake.y)) n++; }
  for (const q of land.isles) for (let i = 0, a0 = goods.next() * 6.28; i < 8; i++) { const a = a0 + i * 0.785; if (landing(q.x, q.z, cos(a), sin(a), 70, lake.y, false)) break; }
  for (let i = 0, n = 0, a0 = goods.next() * 6.28; i < 40 && n < 4; i++) { const a = a0 + (i % 4) * (PI / 2) + floor(i / 4) * 0.155; if (landing(cos(a) * 330, sin(a) * 330, cos(a), sin(a), 160, 0)) n++; }
  // Old boats pulled up on the grass
  for (let i = 0; i < 7; i++) { const a = r.next() * 6.28; for (let d = lake.r - 40; d < lake.r + 40; d += 1.5) { const x = lake.x + cos(a) * d, z = lake.z + sin(a) * d; if (height(x, z) > lake.y - 0.1) { const up = height(x, z) < lake.y + 1 && col.slope(x, z)[1] > 0.85, turned = r.next() * 6; if (up) put("boat", 0, x, height(x, z) + 0.05, z, turned, 1); break; } } }
  // Floating rocks, high over the water and the woods
  const updrafts = [], isleAt = [[lake.x + lake.r * 0.3, lake.z - lake.r * 0.35], ...regions.filter((q) => ["glen", "blossom", "heath"].includes(q.kind)).slice(0, 3).map((q) => [q.x + r.range(-30, 30), q.z + r.range(-30, 30)])];
  isleAt.forEach(([x, z], i) => { let top = 0; for (let a = 0; a < 8; a++) top = Math.max(top, height(x + cos(a) * 12, z + sin(a) * 12)); const y = top + r.range(36, 48); put("isle", 0, x, y, z, r.next() * 6, r.range(0.9, 1.25), { label: "a floating isle" }); places.push({ name: ["The Drifting Isle", "Cloudstep", "Highmoss", "The Lost Garden"][i], x, y, z, kind: "isle" }); for (const s of [0, PI]) { const u = x + cos(s + i) * 19, v = z + sin(s + i) * 19; updrafts.push({ x: u, z: v, y: Math.max(height(u, v), wet[idx(u, v)], 0), r: 3.6, h: y + 11 }); } });
  for (const q of land.sites) if (["watch", "cave0", "cave1", "arch0", "arch3", "spire0", "spire2", "light", "ruin2", "elder1"].includes(q.id)) { for (let t = 0; t < 12; t++) { const a = r.next() * 6.28, d = q.r + r.range(5, 14), x = q.x + cos(a) * d, z = q.z + sin(a) * d, y = height(x, z); if (y < 1 || col.touches(x, y + 1.4, z, 1.2)) continue; updrafts.push({ x, z, y, r: 3.4, h: y + r.range(38, 60) }); break; } }
  // ---- Ropes. Two ways, always. Masts carry them where nothing tall stands.
  const strung = [], clearRope = (a, b, sag) => { let p = null; for (let i = 0; i <= 24; i++) { const u = mix(0.05, 0.95, i / 24), q = ropeAt({ a, b, sag }, u); if (q.y - 2.1 < Math.max(height(q.x, q.z), wet[idx(q.x, q.z)] || 0) + 0.4) return false; if (p && !col.clear(p.x, p.y, p.z, q.x, q.y, q.z)) return false; if (p && !col.clear(p.x, p.y - 1.2, p.z, q.x, q.y - 1.2, q.z)) return false; p = q; } return true; };
  const mastNear = (x, z, face) => { for (let t = 0; t < 26; t++) { const u = x + r.range(-9, 9) * (t / 8), v = z + r.range(-9, 9) * (t / 8), y = height(u, v), [, ny] = col.slope(u, v); if (ny < 0.86 || y < Math.max(0, wet[idx(u, v)]) + 0.7 || col.touches(u, y + 1.6, v, 1.1)) continue; return { x: u, y: y + 2.6, z: v, mast: { x: u, y, z: v, yaw: face } }; } return null; };
  const tie = (a, b) => { const L = hypot(a.x - b.x, a.y - b.y, a.z - b.z), sag = clamp(L * 0.045, 0.6, 5); if (L < 20 || L > 170 || Math.abs(a.y - b.y) / Math.max(1, far(a, b)) > 0.85 || !clearRope(a, b, sag)) return false; for (const p of [a, b]) if (p.mast) { put("mast", 0, p.mast.x, p.mast.y, p.mast.z, p.mast.yaw, 1); p.mast = null; } ropes.push({ a: xyz(a), b: xyz(b), sag }); strung.push(a, b); return true; };
  const used = (p) => strung.some((q) => q === p);
  for (const a of anchors) for (const b of anchors.filter((b) => b.q !== a.q && far(a, b) < 125).sort((p, q) => far(a, p) - far(a, q)).slice(0, 4)) if (!used(a) && !used(b)) tie(a, b);
  for (const a of anchors) { if (used(a) || (a.kind === "elder" && r.next() < 0.5)) continue; for (let t = 0; t < 14; t++) { const g = r.next() * 6.28, d = r.range(35, 105), b = mastNear(a.x + cos(g) * d, a.z + sin(g) * d, g + PI / 2); if (b && tie(a, b)) break; } }
  for (let t = 0, made = 0; t < 160 && made < 10; t++) { const g = r.next() * 6.28, x = r.range(-400, 400), z = r.range(-400, 400), d = r.range(45, 130); if (height(x, z) < 12) continue; const a = mastNear(x, z, g), b = a && mastNear(x + cos(g) * d, z + sin(g) * d, g + PI); if (a && b && Math.abs(a.y - b.y) > 7 && tie(a, b)) made++; }
  yield 0.94;
  // ---- Cliffs. Steep ground breaks open into buttresses and ledges; low outcrops show through the hills
  const crags = stream(seed, "crags"), scars = [];
  for (let j = -44; j <= 44; j++) for (let i = -44; i <= 44; i++) {
    const x = (i + crags.range(-0.45, 0.45)) * 11, z = (j + crags.range(-0.45, 0.45)) * 11, roll = crags.next(), size = crags.next(), v = crags.int(12), y = height(x, z), k = idx(x, z); if (x * x + z * z > 490 * 490 || y < Math.max(0, wet[k]) + 1.5 || path[k] > 0.02) continue;
    const E = 5, gx = (height(x + E, z) - height(x - E, z)) / (2 * E), gz = (height(x, z + E) - height(x, z - E)) / (2 * E), fall = hypot(gx, gz), g = regions[biome[k]].kind, sheer = fall > 0.78 && fall < 2.6 && roll < (g === "peaks" ? 0.5 : 0.85), knoll = !sheer && fall > 0.3 && roll < (g === "marsh" || g === "glen" ? 0.02 : 0.06);
    if (!sheer && !knoll) continue; const s = sheer ? mix(0.95, 1.9, size) * (g === "peaks" ? 1.25 : 1) : mix(0.45, 0.85, size), R = 7 * s;
    if (land.sites.some((q) => far(q, { x, z }) < q.r + R + 3) || scars.some((q) => far(q, { x, z }) < (q.s + s) * (sheer ? 4.6 : 7))) continue;
    // Never across a trail or into water
    let bad = false; for (let a = 0; a < 8 && !bad; a++) { const u = x + sin(a * 0.785) * R, w = z + cos(a * 0.785) * R, q = idx(u, w); bad = path[q] > 0.05 || height(u, w) < Math.max(0, wet[q]) + 0.4; } if (bad) continue;
    const yaw = Math.atan2(-gx, -gz) + crags.range(-0.25, 0.25), list = kit.scar, k1 = list[stone(g, v, 4, 6)], q = { k: k1, x, y: y - (sheer ? 1.2 : 2.1) * s, z, yaw, s, g: biome[k], t: size, scar: true }; scars.push(q); q.body = col.add(k1.shape, q.x, q.y, q.z, yaw, s);
  }
  // ---- Forests, scrub and scattered stone
  const lines = ropes.filter((q) => !q.steep).map((q) => ({ q, dx: q.b.x - q.a.x, dz: q.b.z - q.a.z })), under = (x, z, y, k, s) => lines.some(({ q, dx, dz }) => { const u = clamp(((x - q.a.x) * dx + (z - q.a.z) * dz) / (dx * dx + dz * dz), 0, 1), p = ropeAt(q, u); return hypot(p.x - x, p.z - z) < k.shape.r * s * 0.85 + 0.5 && y + k.shape.hi[1] * s > p.y - 2.3; });
  const flora = scars.slice(), bushes = [], blocked = (x, z, m) => land.sites.some((q) => far(q, { x, z }) < q.r * (q.kind === "village" || q.kind === "hamlet" ? 1.0 : 0.85) + m);
  for (const g of regions) {
    const f = FLORA[g.kind], total = f.mix.reduce((a, q) => a + q[1], 0), m = Math.ceil(520 / f.gap), s = stream(seed, "flora", g.i);
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
      const x = (i + s.range(-0.45, 0.45)) * f.gap, z = (j + s.range(-0.45, 0.45)) * f.gap, roll = s.next(), pick = s.next() * total, size = s.next(), yaw = s.next() * 6.28;
      if (x * x + z * z > 500 * 500) continue; const k = idx(x, z); if (biome[k] !== g.i) continue;
      const y = height(x, z); if (y < Math.max(0, wet[k]) + 0.5 || path[k] > 0.12) continue;
      const clump = n.fbm(x / 46, z / 46, 3); if (roll > f.fill + clump * 1.1) continue;
      let kind = f.mix[0][0], c = pick; for (const [q, w] of f.mix) { if (c < w) { kind = q; break; } c -= w; }
      const [, ny] = col.slope(x, z); if (ny < (kind === "boulder" ? 0.5 : kind === "pine" ? 0.62 : 0.74) || (g.kind === "peaks" && y > 118 && kind !== "boulder")) continue;
      if (y < 4.2 && !["willow", "snag", "bush"].includes(kind)) { if (y > 3 || kind === "pine") continue; kind = "palm"; }
      const wide = kind === "mushroom" ? 5 : kind === "log" ? 5 : 2.4; if (blocked(x, z, wide)) continue;
      const grow = { oak: mix(0.8, 1.55, size * size), pine: mix(0.75, 1.5, size), birch: mix(0.8, 1.25, size), mushroom: mix(0.8, 1.3, size), boulder: mix(0.5, 2.6, size ** 3), bush: mix(0.8, 1.5, size), log: 1, hay: 1 }[kind] ?? mix(0.85, 1.25, size), v = s.int(9);
      if (kind !== "bush" && (wide === 5 ? col.touches(x, y + 3.4, z, 2.6) : col.touches(x, y + 1.9, z, 1.1))) continue;
      // Nothing tall grows into a rope
      if (kind !== "bush" && under(x, z, y, kit[kind][v % kit[kind].length], grow)) continue;
      const list = kit[kind], q = { k: list[kind === "boulder" ? stone(g.kind, v, 4, 6) : v % list.length], x, y: y - (kind === "boulder" ? 0.25 * grow : 0.05), z, yaw, s: grow, g: g.i, t: size };
      flora.push(q); if (kind === "bush") bushes.push({ x, y, z, r: grow * 1.15 }); else q.body = col.add(q.k.shape, q.x, q.y, q.z, yaw, grow);
      if (q.k.spots.length && (kind === "log" || kind === "hay" || s.next() < 0.22)) for (const p of q.k.spots) spots.push({ ...turn(q, p), kind: p.kind, yaw, at: null, owner: kind });
      else if (kind === "bush" && s.next() < 0.06) spots.push({ x, y, z, kind: "bush", yaw, at: null, owner: "bush" });
    }
  }
  // Goods stacked by doors and in corners, and ladders left leaning
  for (const q of things.slice()) {
    for (const p of q.k.stock || []) {
      if (goods.next() > 0.78) continue; const { x, z } = turn(q, { x: p.x + goods.range(-0.12, 0.12), z: p.z + goods.range(-0.1, 0.1), y: 0 }), h = col.ray(x, q.y + 1.7, z, 0, -1, 0, 3.2); if (!h || h.ny < 0.8 || col.touches(x, h.y + 0.64, z, 0.55)) continue;
      const kind = goods.pick(["crate", "crate", "barrel", "basket"]); drop(kind, x, z, q.yaw + goods.range(-0.3, 0.3), h.y);
      if (p.two && kind === "crate" && goods.next() < p.two + 0.2 && !col.touches(x, h.y + 1.7, z, 0.55)) drop(goods.pick(["crate", "basket"]), x, z, q.yaw + goods.range(-0.4, 0.4), h.y + 1.065);
    }
    if (q.k.lean && goods.next() < 0.6) for (const p of q.k.lean) { const { x, z } = turn(q, { ...p, y: 0 }), at = leaning(col, { x, y: height(x, z), z, yaw: q.yaw + p.yaw }); if (at) { items.push({ id: items.length, kind: "ladder", ...at }); break; } }
  }
  yield 0.97;
  // Feet and cartwheels have worn the grass from the middle of a village
  for (const q of land.sites) if (q.kind === "village" || q.kind === "hamlet") { const R = q.kind === "village" ? 13 : 7; for (let j = floor((q.z - R + HALF) / S); j <= (q.z + R + HALF) / S; j++) for (let i = floor((q.x - R + HALF) / S); i <= (q.x + R + HALF) / S; i++) { const d = hypot(i * S - HALF - q.x, j * S - HALF - q.z) + 5 * n.at(i / 2.3, j / 2.3); path[j * N + i] = Math.max(path[j * N + i], smooth(R, R * 0.45, d) * 0.92); } }
  // ---- Grass height in metres. Some of it is taller than a rabbit.
  const grass = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i * S - HALF, z = j * S - HALF, y = h[k]; if (y < Math.max(0, wet[k]) + 0.25 || y > 96) continue; const g = regions[biome[k]].kind, e = i && j && i < N - 1 && j < N - 1 ? Math.max(Math.abs(h[k + 1] - h[k - 1]), Math.abs(h[k + N] - h[k - N])) / 4 : 9; const thick = GRASS[g] + n.fbm(x / 24, z / 24, 2) * 0.6 - smooth(0.55, 0.95, e) - path[k] * 1.4 - (y < 3.4 && g !== "marsh" ? 1 : 0); if (thick <= 0.12) continue; const tall = smooth(0.16, 0.3, n.fbm(x / 38 + 70, z / 38, 2)) * (g === "marsh" ? 1.15 : g === "vale" || g === "heath" || g === "coast" ? 0.95 : 0.25); grass[k] = clamp(0.3 + thick * 0.28, 0.2, 0.6) + tall * 0.75; }
  for (const q of land.sites) if (q.kind !== "pile" && q.kind !== "arch" && q.kind !== "spires") { const R = q.r * (q.kind === "village" ? 0.75 : 0.8), a = floor((q.x - R + HALF) / S), b = floor((q.z - R + HALF) / S); for (let j = b; j <= b + (2 * R) / S; j++) for (let i = a; i <= a + (2 * R) / S; i++) if (i >= 0 && j >= 0 && i < N && j < N && hypot(i * S - HALF - q.x, j * S - HALF - q.z) < R) grass[j * N + i] *= q.kind === "village" || q.kind === "hamlet" ? 0.45 : ["cave", "burrow", "tower", "elder", "lodge", "ruin"].includes(q.kind) ? 0 : 0.5; }
  for (const q of things) if (["cottage", "tower", "cave", "burrow", "wreck", "elder", "tent", "stall", "ruin"].includes(q.k.kind)) { const R = q.k.shape.r * (q.s || 1), a = floor((q.x - R + HALF) / S), b = floor((q.z - R + HALF) / S); for (let j = b; j <= b + (2 * R) / S + 1; j++) for (let i = a; i <= a + (2 * R) / S + 1; i++) { const k = j * N + i; if (i >= 0 && j >= 0 && i < N && j < N && grass[k] > 0 && col.ray(i * S - HALF, h[k] + 0.3, j * S - HALF, 0, 1, 0, 9, false)) for (const o of [k, k - 1, k + 1, k - N, k + N]) grass[o] = 0; } } // Nothing grows indoors
  const rg = stream(seed, "reeds"); for (let t = 0, c = 0; t < 4000 && c < 26; t++) { const x = rg.range(-440, 440), z = rg.range(-440, 440); if (grass[idx(x, z)] > 1.05) (c++, spots.push({ x, y: height(x, z), z, kind: "tall grass", yaw: 0, at: null, owner: "grass" })); }

  const w = { seed, mood, land, h, wet, path, biome, regions, lake, grass, col, kit, things, flora, bushes, lights, ropes, updrafts, spins, places, items, height, limit: 506,
    water: (x, z) => level(wet, h, x, z), regionAt: (x, z) => regions[biome[idx(x, z)]], grassAt: (x, z) => at(grass, x, z) };
  // Every boat points at open water. One hemmed in by rocks is no use to anybody.
  const open = (q, yaw) => { const y = w.water(q.x, q.z), sx = sin(yaw), sz = cos(yaw); for (let d = -1.6; d < 22; d += 1.2) { const x = q.x + sx * d, z = q.z + sz * d; if (Math.abs(w.water(x, z) - y) > 0.2 || y - height(x, z) < 0.5 || col.touches(x, y + 0.4, z, 0.8)) return false; } return true; };
  for (const q of items) if (q.kind === "boat") { const turn = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8].find((k) => open(q, q.yaw + k * 0.3927)); if (turn == null) q.kind = null; else q.yaw += turn * 0.3927; }
  w.items = items.filter((q) => q.kind); w.items.forEach((q, i) => (q.id = i));
  // ---- Keep only hiding places a curled-up body truly fits in
  w.spots = spots.map((s) => settle(col, s)).filter((s) => s && s.y > w.water(s.x, s.z) - 0.2);
  w.spots.forEach((s, i) => { s.id = i; s.region = w.regionAt(s.x, s.z).name; });
  // Charms wait where it takes some doing to reach them
  const s = stream(seed, "charms"), odd = s.shuffle(w.spots.filter((q) => !["bush", "tall grass"].includes(q.owner)).slice()), charms = [];
  for (const q of odd) if (charms.length < 34 && charms.every((o) => far(o, q) > 34)) charms.push({ x: q.x, y: q.y + 0.55, z: q.z, kind: ["frost", "echo", "feather"][charms.length % 3] });
  w.charms = charms;
  // Everybody starts together, somewhere different on every island: a green, a camp, an old ruin
  const starts = stream(seed, "home").shuffle(land.sites.filter((q) => ["village", "hamlet", "camp", "stones", "ruin", "lodge", "burrow", "tower"].includes(q.kind) && q.isle == null && q.y > 3)), gather = (home) => {
    const out = []; for (let ring = home.kind === "village" || home.kind === "hamlet" ? 4 : home.r * 0.9; out.length < 8 && ring < 40; ring += 1.6) for (let i = 0; i < 12 && out.length < 8; i++) { const a = i * 0.5236 + ring, x = home.x + sin(a) * ring, z = home.z + cos(a) * ring, y = height(x, z); if (y < Math.max(0, wet[idx(x, z)]) + 0.5 || col.slope(x, z)[1] < 0.82 || col.touches(x, y + 0.75, z, 0.55) || !col.clear(x, y + 1, z, x, y + 9, z) || out.some((q) => far(q, { x, z }) < 1.6)) continue; out.push({ x, y: y + 0.05, z, yaw: a }); }
    return out;
  };
  for (const q of [...starts, ...land.sites]) { w.home = q; w.spawns = gather(q); if (w.spawns.length === 8) break; }
  extras(w, seed, put, gather);
  furnish(w, seed);
  if (seated) seat(w);
  yield 1;
  return w;
}
const xyz = ({ x, y, z }) => ({ x, y, z });
export const idx = (x, z) => clamp(floor((z + HALF) / S + 0.5), 0, N - 1) * N + clamp(floor((x + HALF) / S + 0.5), 0, N - 1);
// The surface of whatever water is here. The sea lies at zero all around.
function level(wet, h, x, z) { x = clamp((x + HALF) / S, 0, N - 1.001); z = clamp((z + HALF) / S, 0, N - 1.001); const i = floor(x), j = floor(z), k = j * N + i; let s = 0, m = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const v = wet[k + a + b * N]; if (v > 0.05) { const w = (1 - Math.abs(x - i - a)) * (1 - Math.abs(z - j - b)) + 1e-4; s += v * w; m += w; } } return m ? s / m : 0; }
export function ropeAt(q, u) { const { a, b, sag } = q; return { x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) - 4 * sag * u * (1 - u), z: mix(a.z, b.z, u) }; }
export function fitsLow(col, x, y, z) { return ![0.33, 0.39].some((c) => col.touches(x, y + c + 0.02, z, 0.29)); }
export function settle(col, s) {
  for (const [a, b] of [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.5, 0.4], [-0.5, -0.4], [0.5, -0.4], [-0.5, 0.4]]) for (const up of [0.7, 1.4]) { const x = s.x + a, z = s.z + b, g = col.ray(x, s.y + up, z, 0, -1, 0, up + 1.2); if (g && g.ny > 0.6 && fitsLow(col, x, g.y + 0.03, z)) return { ...s, x, y: g.y + 0.02, z }; }
  return null;
}
export function makeWorld(seed) { const g = growWorld(seed); let q; while (!(q = g.next()).done); return q.value; }

// Two browsers must grow exactly the same island. This is a short way to check that they did.
export function fingerprint(w) {
  let a = 2166136261; const add = (v) => (a = Math.imul(a ^ (Math.round(v * 20) | 0), 16777619) >>> 0);
  for (let i = 0; i < w.h.length; i += 41) add(w.h[i]);
  for (const list of [w.things, w.items, w.charms, w.spots, w.hearths]) for (const q of list) add(q.x), add(q.y), add(q.z);
  return a;
}
