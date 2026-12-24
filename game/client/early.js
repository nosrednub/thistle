// Comes before everything else. A browser that keeps nothing (private windows, blocked storage) must still
// play: then what the game would remember is kept until the page closes.
try { localStorage["hs.test"] = "1"; delete localStorage["hs.test"]; } catch {
  const kept = {}; try { Object.assign(kept, localStorage); } catch {}
  Object.defineProperty(window, "localStorage", { value: new Proxy(kept, { set: (o, k, v) => ((o[k] = String(v)), true) }), configurable: true });
}
// A page that cannot start says so
export function sorry(head, why) { const l = document.getElementById("loading"); l.hidden = false; l.querySelector("h2").textContent = head; const p = document.createElement("p"); p.textContent = why; p.style.maxWidth = "42ch"; l.lastElementChild.replaceWith(p); }
