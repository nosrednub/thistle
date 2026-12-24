// Worlds grown with helpers must be the very same worlds, whatever the helpers bring or fail to bring.
import test from "node:test";
import assert from "node:assert/strict";
import { growWorld, fingerprint } from "../shared/world.js";
import { kitList, piece, share } from "../shared/pieces.js";
import { Shape } from "../shared/collide.js";
import { gather } from "../client/crew.js";

// The real helper, in this process: what it posts is copied the way a browser copies it.
async function helper() {
  const got = { onmessage: null, posted: [] }, had = globalThis.onmessage; globalThis.postMessage = (m, t) => globalThis.out(m, t);
  await import("../client/helper.js"); const run = globalThis.onmessage; globalThis.onmessage = had; got.run = run; return got;
}
const { run } = await helper();
const worker = (lose = () => false) => { const w = { terminate() {}, postMessage: (data) => setTimeout(() => { globalThis.out = (m, t = []) => { if (!lose(m)) { const c = structuredClone(m, { transfer: t }); // handed over, as in a browser: an array used twice would be lost
    queueMicrotask(() => w.onmessage({ data: c })); } }; run({ data }); }) }; return w; };
async function grow(seed, crew) { const g = growWorld(seed, crew); let back; for (;;) { const q = g.next(back); back = undefined; if (q.done) return crew?.end(), q.value; if (q.value?.then) back = await q.value; } }
const plain = async () => fingerprint(await grow("Amber", null));
const sums = (w) => Object.values(w.kit).flat().map((q) => [q.id, q.mesh.pos.length, q.mesh.pos.reduce((a, v) => a + v, 0), q.shape instanceof Shape]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

for (const seed of ["Amber", "Sky Amber", "Deep Amber"]) test(`${seed} grown with helpers is the same world`, async () => {
  const a = await grow(seed, null), crew = gather(seed, () => worker(), 3), b = await grow(seed, crew);
  assert.equal(fingerprint(b), fingerprint(a)); assert.deepEqual(sums(b), sums(a)); assert.deepEqual(b.spots, a.spots);
});
test("a helper that breaks is done without", async () => {
  const crew = gather("Amber", () => { const w = { terminate() {}, postMessage: () => setTimeout(() => w.onerror(new Error("no"))) }; return w; }, 2);
  assert.equal(fingerprint(await grow("Amber", crew)), await plain());
  assert.equal(gather("Amber", () => { throw new Error("blocked"); }, 2), null);
});
test("pieces that did not come are made here", async () => {
  const crew = gather("Amber", () => worker(([, i]) => i % 5 === 0), 2); assert.equal(fingerprint(await grow("Amber", crew)), await plain());
});
test("every piece can be sent, and helpers share the work evenly", () => {
  for (const seed of ["Amber", "Sky Amber", "Deep Amber"]) {
    const list = kitList(seed), who = share(list, 3), counts = [0, 1, 2].map((k) => who.filter((v) => v === k).length); assert.ok(Math.min(...counts) > 0);
    for (const [kind, v] of list) assert.doesNotThrow(() => structuredClone(piece(seed, kind, v)), `${kind} ${v} holds something that cannot be sent to the page: helpers would make it for nothing`);
  }
});
