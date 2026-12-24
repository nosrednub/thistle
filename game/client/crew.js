// Helpers for growing a world. The page grows it as before, and asks them for the heavy parts.
// Anything a helper does not bring is made by the page, so a browser that blocks workers only waits longer.
import { Shape } from "../shared/collide.js";
import { touch } from "./device.js";

const QUIET = 20000; // a helper that says nothing for this long once the page is waiting is given up
export function gather(seed, open = () => new Worker(new URL("./helper.js", import.meta.url), { type: "module" }), of = Math.max(2, Math.min(touch() ? 2 : 4, (navigator.hardwareConcurrency || 4) - 1))) {
  const parts = {}, hands = [], part = (name) => (parts[name] ||= { list: [], done: 0, waiting: null }), left = () => hands.filter((q) => !q.gone).length;
  const check = () => { for (const p of Object.values(parts)) if (p.waiting && p.from.every((q) => q.gone || q.said.has(p.name))) p.waiting(p.list), (p.waiting = null); };
  const lose = (q) => { if (q.gone) return; q.gone = true; q.w?.terminate(); check(); };
  const crew = {
    tell: null, // hears how much of a part has come, 0 to 1
    all(name, n) { const p = part(name); return new Promise((r) => { Object.assign(p, { name, from: hands, waiting: (list) => { delete parts[name]; list.length = n; r(list); } }); for (const q of hands) hush(q); check(); p.n = n; }); },
    end() { for (const q of hands) clearTimeout(q.t), (q.gone = true), q.w?.terminate(); },
  };
  const hush = (q) => { clearTimeout(q.t); q.t = setTimeout(() => lose(q), QUIET); };
  try {
    for (let me = 0; me < of; me++) {
      const q = { w: open(), said: new Set() }; hands.push(q);
      q.w.onmessage = ({ data }) => {
        const [name, i, piece] = data; if (q.gone) return; if (q.t) hush(q);
        if (data.length === 1) { q.said.add(name); return check(); }
        if (piece?.shape) Object.setPrototypeOf(piece.shape, Shape.prototype);
        const p = part(name); p.list[i] = piece; p.done++; if (p.waiting) crew.tell?.(p.done / p.n);
      };
      q.w.onerror = q.w.onmessageerror = () => lose(q);
      q.w.postMessage({ seed, me, of });
    }
  } catch { crew.end(); return null; }
  return left() ? crew : null;
}
