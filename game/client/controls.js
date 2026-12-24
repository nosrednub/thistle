// A picture of the controls for whatever is in your hands. One drawing each for a keyboard and
// mouse, a gamepad and a touch screen, with the names your own gamepad has on its buttons.
import { NAMES } from "./input.js";
const WHAT = [
  ["move", "Move", "Walk into a wall to climb it, a rope to take hold, water to swim"],
  ["look", "Look around", "Leave it alone and the view settles behind you"],
  ["jump", "Jump", "Hold in the air to glide. Hold while hidden to peek"],
  ["act", "Hide, pick up, sit", "Whatever makes sense where you are"],
  ["use", "Throw, set down, wave", "An acorn to mislead, or a lunge in Tag"],
  ["slip", "Slip away", "Leave your hiding place unseen, once a round"],
  ["c1", "Charms", "Frost, Echo and Feather"],
  ["map", "Map", "Travel between campfires, set a marker"],
  ["menu", "Menu", "Games, characters, worlds"],
  ["start", "Start the next round", "When you are the host"],
];
const cap = (x, y, w, t, on = "", h = 34) => `<g class="cap ${on}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7"/><text x="${x + w / 2}" y="${y + h / 2 + 5}">${t}</text></g>`;
const dot = (x, y, r, t, on = "on") => `<g class="cap ${on}"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 5}">${t}</text></g>`;
function keyboard() {
  const rows = [["1", "2", "3", "4", "5", "6"], ["Tab", "Q", "W", "E", "R", "T"], ["", "A", "S", "D", "F", "G"], ["", "Z", "X", "C", "V", "B", "N", "M"]], live = new Set(["1", "2", "3", "Q", "W", "E", "A", "S", "D", "F", "M", "Tab"]); let s = "";
  rows.forEach((r, j) => r.forEach((k, i) => { if (!k) return; const x = 24 + i * 42 + (j > 0 ? [0, 0, 8, 18][j] : 24), w = 38; s += cap(x, 20 + j * 40, w, k, live.has(k) ? "on" : ""); }));
  s += cap(130, 180, 190, "Space", "on") + cap(344, 100, 62, "Enter", "on");
  return s + `<g class="cap"><rect x="450" y="40" width="96" height="160" rx="46"/><path d="M498 40v64M450 104h96" class="line"/></g><path d="M452 100a46 46 0 0 1 44-58v58z" class="lit"/><text x="498" y="226" class="note">Click, and move to look</text>`;
}
function gamepad(n) {
  const short = (t) => ({ Cross: "✕", Square: "□", Triangle: "△" }[t] || t), ps = n.jump === "Cross", nin = n.jump === "B", face = ps ? ["△", "○"] : nin ? ["X", "A"] : ["Y", "B"], left = ps ? [220, 158] : [150, 96], pad = ps ? [150, 96] : [220, 158];
  return `<path class="body" d="M150 44C190 34 250 40 285 40s95-6 135 4c44 12 74 96 78 146 2 30-34 40-58 14-16-18-28-34-52-36H182c-24 2-36 18-52 36-24 26-60 16-58-14 4-50 34-134 78-146z"/>
  ${cap(112, 8, 74, n.slip, "on", 26)}${cap(384, 8, 74, n.use, "on", 26)}${dot(left[0], left[1], 24, "Move")}${dot(350, 158, 24, "Look")}
  <g class="cap on"><path d="M${pad[0] - 9} ${pad[1] - 27}h18v18h18v18h-18v18h-18v-18h-18v-18h18z"/></g>
  ${dot(420, 126, 15, short(n.jump))}${dot(390, 96, 15, short(n.act))}${dot(420, 66, 15, face[0])}${dot(450, 96, 15, face[1])}
  ${cap(222, 66, 48, { Minus: "−", Create: "Create" }[n.map] || n.map, "on", 22)}${cap(302, 66, 52, { Plus: "+", Options: "Options" }[n.menu] || n.menu, "on", 22)}`;
}
const glass = () => `<rect class="body" x="60" y="14" width="450" height="216" rx="20"/><circle class="ringed" cx="146" cy="162" r="42"/>${dot(156, 152, 20, "")}<text x="146" y="106" class="note">Move</text><path class="line" d="M262 92c30-22 60-22 88 0" marker-end="url(#a)" marker-start="url(#a)"/><text x="306" y="66" class="note">Drag to look</text>${dot(462, 176, 32, "Jump")}${dot(390, 196, 24, "Hide")}${dot(400, 134, 22, "Use")}${cap(440, 26, 56, "Map", "on", 26)}${cap(376, 26, 56, "Menu", "on", 26)}<defs><marker id="a" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0l8 4-8 4z" fill="#f2bd57"/></marker></defs>`;
export function controls(box, kind, brand) {
  const n = NAMES[kind === "pad" ? brand : kind], art = kind === "keys" ? keyboard() : kind === "pad" ? gamepad(n) : glass(), charm = { keys: "1 2 3", touch: "Tap one" }[kind] || "D-pad";
  box.innerHTML = `<svg viewBox="0 0 570 244" role="img" aria-label="Drawing of the controls">${art}</svg><dl>${WHAT.map(([k, a, b]) => { const t = k === "c1" ? charm : { move: { pad: "Left stick", touch: "Left thumb" }[kind] || n.move, look: { pad: "Right stick", touch: "Drag right side" }[kind] || "Mouse" }[k] || n[k]; return `<dt><kbd>${t[0].toUpperCase() + t.slice(1)}</kbd></dt><dd><b>${a}.</b> ${b}.</dd>`; }).join("")}</dl>`;
}
