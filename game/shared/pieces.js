// The heavy parts of a world that do not depend on each other: one of each thing, the rock under each
// sky island, the cubes of a cave. A page can have them made by helpers while it goes on drawing
// (client/crew.js). Without helpers they are made here and now, and the world is the same either way.
import { MAKE, make } from "./kinds.js";
import { MORE, VARIETY, makeMore } from "./skykit.js";
import { OWN } from "./deepkinds.js";
import { EACH } from "./world.js";
import { Shape } from "./collide.js";
import { stream } from "./num.js";
import { realmOf } from "./realm.js";

// Which things a world has one or more of, as [kind, which one]
export const NOT_SKY = ["isle", "bridge", "wreck", "palm", "jetty"], skyKinds = () => [...Object.keys(MAKE).filter((k) => !NOT_SKY.includes(k)), ...Object.keys(MORE)];
const many = (kinds, count) => kinds.flatMap((k) => Array.from({ length: count(k) || EACH[k] || (k === "tower" ? 3 : 1) }, (_, v) => [k, v]));
// Caves make things when they are first asked for. These are the ones nearly every cave asks for.
const CAVE = { hearth: 1, elder: 1, cottage: 3, well: 1, lamp: 3, mite: 3, boulder: 4, caps: 2, crystals: 8, vine: 3, fern: 2, birch: 3, oak: 3, mushroom: 6, cartbox: 2, burrow: 1, treehouse: 1, scar: 4, pine: 3, wreck: 1 };
export const kitList = (seed) => ({ isle: () => many(Object.keys(MAKE), () => 0), sky: () => many(skyKinds(), (k) => VARIETY[k]), deep: () => many(Object.keys(CAVE).filter((k) => OWN[k] || MAKE[k]), (k) => CAVE[k]) })[realmOf(seed)]();
export function piece(seed, kind, v) {
  const realm = realmOf(seed), q = realm === "sky" && MORE[kind] ? makeMore(kind, seed, v) : realm === "deep" && OWN[kind] ? { kind, v, ...OWN[kind](stream(seed, kind, v), v) } : make(kind, seed, v), { bounce } = q; q.id = kind + v; delete q.bounce;
  if (!q.soft) { const y = q.mesh.pos; q.shape = new Shape(y, q.mesh.idx, bounce ? (i, ny) => bounce(y[i * 3 + 1], ny, y[i * 3], y[i * 3 + 2]) : null); }
  return q;
}
// How long each takes, very roughly, so that helpers can share them out evenly
const HEAVY = { cave: 12, pile: 8, ruin: 8, elder: 6, scar: 5, isle: 4, cottage: 3, tower: 3, spires: 3, stones: 3, arch: 2, oak: 2, treehouse: 2, wreck: 2, boulder: 2, burrow: 1.5, boat: 1.5, bridge: 1.5, whale: 9, geode: 6, nook: 2, roots: 2 };
export const share = (list, of, cost = ([k]) => HEAVY[k] || 0.4) => { const load = Array(of).fill(0), who = Array(list.length); for (const i of list.map((q, i) => i).sort((a, b) => cost(list[b]) - cost(list[a]) || a - b)) { const w = load.indexOf(Math.min(...load)); who[i] = w; load[w] += cost(list[i]); } return who; };

// n pieces from run(i), in order. With a crew this asks for a promise of them, and makes whatever did not come.
// from, to: how far along the world is, for the bar.
export function* each(crew, name, n, run, from = 0, to = 0) {
  if (crew?.helper) return yield { name, n, run };
  const got = crew ? yield crew.all(name, n) : null, list = [];
  for (let i = 0; i < n; i++) { if (got && got[i] !== undefined) { list.push(got[i]); got[i] = null; continue; } list.push(run(i)); yield from + (to - from) * ((i + 1) / n); }
  return list;
}
