// One helper: a worker that makes its share of the heavy parts of a world (see crew.js).
import { growWorld } from "../shared/world.js";
import { kitList, piece, share } from "../shared/pieces.js";
import { realmOf } from "../shared/realm.js";

const buffers = (q, to = new Set()) => { if (ArrayBuffer.isView(q)) to.add(q.buffer); else if (q && typeof q === "object") for (const v of Object.values(q)) buffers(v, to); return to; };
const send = (name, i, run) => { let q; try { q = run(i); postMessage([name, i, q], [...buffers(q)]); } catch { postMessage([name, i]); } }; // the page makes whatever failed
globalThis.onmessage = ({ data: { seed, me, of } }) => {
  // The rock depends on the plan of the world, so each helper draws the same plan first
  if (realmOf(seed) !== "isle") for (const q of growWorld(seed, { helper: true })) if (q?.run) { for (let i = me; i < q.n; i += of) send(q.name, i, q.run); postMessage([q.name]); break; }
  const list = kitList(seed), who = share(list, of); list.forEach((q, i) => who[i] === me && send("kit", i, () => piece(seed, ...q))); postMessage(["kit"]);
};
