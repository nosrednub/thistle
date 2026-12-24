// The controls for whatever is in your hands: a drawing, what each thing does and when, and a way
// to change it. Everything here is read from the keys actually in use, so it can never be out of date.
import { KEYS, PAD, BUTTONS, keyName } from "./input.js";
const WHAT = [
  ["move", "Move", "Keep going and you run. Walk into a wall to climb it, or into a rope to take hold"],
  ["look", "Look around", "Leave it alone and the view settles behind you"],
  ["jump", "Jump, and open the leaf", "Press again in the air to glide. While hiding, hold it to peek out"],
  ["drop", "Let go", "Closes the leaf, and lets go of ropes and walls. On the ground, hold it to run at once"],
  ["hide", "Crouch and hide", "Keep still to hide, or walk to crawl. Press again to stand"],
  ["act", "Pick up, hide under it, sit, shut", "Walk up to a crate, barrel, basket, ladder, boat, open door or campfire, and it says what you can do. With a box in your paws, it hides you under it"],
  ["use", "Set down, throw, ask the wisp, wave", "Sets down what you carry. A hider throws an acorn, a seeker asks the wisp for help. Anyone can wave between rounds. In Tag, a lunge"],
  ["slip", "Slip away", "For hiders, once a round, after the seekers have set out"],
  ["c1", "Frost or Ember", "Charms work during the search, once you have found one"],
  ["c2", "Echo or Owl", "Another charm"],
  ["c3", "Feather or Gust", "Another charm"],
  ["map", "Map", "Set a marker, and travel between campfires"],
  ["start", "Start the next round", "When you are the host, between rounds"],
  ["menu", "Menu", "Games, characters, worlds and settings"],
  ["full", "Full screen", "Fills the whole screen with the game. Again to go back"],
];
const cap = (x, y, w, t, a = "", h = 34) => `<g class="cap ${a ? "on" : ""}" data-a="${a}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/><text x="${x + w / 2}" y="${y + h / 2 + 5}">${t.replace("<", "&lt;")}</text></g>`;
const dot = (x, y, r, t, a = "-") => `<g class="cap ${a ? "on" : ""}" data-a="${a}"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 5}">${t}</text></g>`;
function keyboard(k) {
  const rows = [["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"], ["Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT"], ["CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG"], ["ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM"]]; let s = "";
  rows.forEach((r, j) => { let x = [62, 8, 8, 8][j]; r.forEach((c, i) => { const w = i || !j ? 38 : [0, 50, 60, 76][j]; s += cap(x, 20 + j * 40, w, c === "CapsLock" ? "Caps" : keyName(c), k[c] || ""); x += w + 4; }); });
  const left = k.Mouse0, right = k.Mouse2;
  s += cap(140, 180, 190, "Space", k.Space || "") + cap(350, 100, 62, "Enter", k.Enter || "");
  return s + `<g class="cap"><rect x="450" y="40" width="96" height="160" rx="46"/><path d="M498 40v64M450 104h96" class="line"/></g><g class="cap ${left ? "on" : ""}" data-a="${left || ""}"><path d="M452 100a46 46 0 0 1 44-58v58z"/></g><g class="cap ${right ? "on" : ""}" data-a="${right || ""}"><path d="M544 100a46 46 0 0 0-44-58v58z"/></g><text x="498" y="226" class="note">Move to look</text>`;
}
function gamepad(brand, k) {
  const n = BUTTONS[brand], short = (t) => ({ Cross: "✕", Square: "□", Triangle: "△", Circle: "○", Minus: "−", Plus: "+" }[t] || t), ps = brand === "playstation", left = ps ? [220, 158] : [150, 96], pad = ps ? [150, 96] : [220, 158], b = (i) => k[i] || "";
  return `<path class="body" d="M150 44C190 34 250 40 285 40s95-6 135 4c44 12 74 96 78 146 2 30-34 40-58 14-16-18-28-34-52-36H182c-24 2-36 18-52 36-24 26-60 16-58-14 4-50 34-134 78-146z"/>
  ${cap(66, 8, 56, n[6], b(6), 26)}${cap(128, 8, 56, n[4], b(4), 26)}${cap(386, 8, 56, n[5], b(5), 26)}${cap(448, 8, 56, n[7], b(7), 26)}${dot(left[0], left[1], 24, "Move", "move up down left right " + b(10))}${dot(350, 158, 24, "Look", "look " + b(11))}
  <g class="cap on" data-a="${[12, 13, 14, 15].map(b).join(" ")}"><path d="M${pad[0] - 9} ${pad[1] - 27}h18v18h18v18h-18v18h-18v-18h-18v-18h18z"/></g>
  ${dot(420, 126, 15, short(n[0]), b(0))}${dot(390, 96, 15, short(n[2]), b(2))}${dot(420, 66, 15, short(n[3]), b(3))}${dot(450, 96, 15, short(n[1]), b(1))}
  ${cap(222, 66, 50, short(n[8]), b(8), 22)}${cap(300, 66, 56, short(n[9]), b(9), 22)}`;
}
const glass = (pads) => `<rect class="body" x="60" y="14" width="450" height="216" rx="20"/>${pads ? [["▲", 1, 0, "up"], ["◀", 0, 1, "left"], ["▶", 2, 1, "right"], ["▼", 1, 2, "down"]].map(([t, x, y, a]) => cap(80 + x * 38, 108 + y * 38, 34, t, a)).join("") : `<circle class="ringed" cx="146" cy="162" r="42"/>${dot(156, 152, 20, "", "move")}<text x="146" y="106" class="note">Touch anywhere here to move</text>`}${dot(390, 196, 24, "Hide", "hide")}<path class="line" d="M262 92c30-22 60-22 88 0" marker-end="url(#a)" marker-start="url(#a)"/><text x="306" y="66" class="note">Drag to look</text>${dot(462, 176, 32, "Jump", "jump")}${dot(400, 134, 24, "Do it", "act use")}${cap(388, 30, 52, "Menu", "menu", 28)}${dot(476, 50, 26, "Map", "map")}<defs><marker id="a" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0l8 4-8 4z" fill="#f2bd57"/></marker></defs>`;

export function controls(box, kind, input, again) {
  const n = input.namesFor(kind), art = kind === "keys" ? keyboard(input.keys) : kind === "pad" ? gamepad(input.brand, input.pad) : glass(input.pads), glassy = kind === "touch", binds = input.binds[kind] || {};
  const say = (a) => [...new Set((binds[a] || []).map((c) => (kind === "pad" ? BUTTONS[input.brand][c] || `Button ${c}` : keyName(c))))].join(" or ") || "Not set", big = (t) => t[0].toUpperCase() + t.slice(1);
  const key = (a, t = say(a)) => (glassy || a === "menu" || (kind === "pad" && a === "move") || a === "look" ? `<kbd>${big(t)}</kbd>` : `<button class="key" data-bind="${a}" aria-label="Change the key for ${a}, now ${t}">${big(t)}</button>`);
  const words = { move: (a) => (kind === "keys" ? ["up", "left", "down", "right"].map((k) => key(k, keyName(binds[k][0]))).join("") : key(a, n.move.replace(/^(the|your) /, ""))), look: () => key("look", kind === "keys" ? "Mouse" : n.look.replace(/^(the|a) /, "")), menu: () => key("menu", n.menu) };
  box.innerHTML = `<svg viewBox="0 0 570 244" role="img" aria-label="Drawing of the controls">${art}</svg><p id="trynote">${glassy ? "Buttons appear when there is something to do. Walk up to a barrel or a boat and tap it, or tap its label. Tap the small map to open it, and Menu beside it for the menu." : "Press anything to see what it does. Choose a key below to change it."}</p><dl>${WHAT.filter(([k]) => k !== "full" || kind !== "pad").map(([k, a, b]) => `<dt data-k="${k}">${words[k]?.(k) || key(k, glassy ? n[k] : say(k))}</dt><dd><b>${a}.</b> ${b}.</dd>`).join("")}</dl>${glassy ? "" : '<button id="defaults" style="justify-self:start">Put every key back as it was</button>'}`;
  for (const b of box.querySelectorAll("[data-bind]")) b.onclick = () => {
    b.classList.add("wait"); b.textContent = kind === "pad" ? "Press a button" : "Press a key"; b.blur();
    // The press that chose this button must not be the answer to it
    setTimeout(() => input.catch(kind, b.dataset.bind, (swapped) => { again(kind); const t = box.querySelector("#trynote"), name = (a) => WHAT.find(([k]) => k === a)?.[1] || a; if (swapped) t.textContent = `Swapped. ${name(swapped)} is now ${say(swapped) && input.namesFor(kind)[swapped]}.`; box.querySelector(`[data-bind="${b.dataset.bind}"]`)?.focus(); }), 60);
  };
  const d = box.querySelector("#defaults"); if (d) d.onclick = () => (input.reset(kind), again(kind));
}
export { KEYS, PAD };
