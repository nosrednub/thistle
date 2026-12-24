// Keyboard and mouse, gamepad, or fingers: all reduced to one shape for the controller.
// kind is whichever was used last, and everything on screen speaks its language.
const KEYS = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", Space: "jump", KeyE: "act", KeyF: "use", KeyQ: "slip", KeyM: "map", Tab: "map", Enter: "start", Digit1: "c1", Digit2: "c2", Digit3: "c3" };
const PAD = { 0: "jump", 1: "use", 2: "act", 3: "use", 4: "slip", 7: "use", 8: "map", 9: "menu", 12: "start", 13: "c1", 14: "c2", 15: "c3" };
export const NAMES = {
  keys: { move: "W A S D", look: "the mouse", jump: "Space", act: "E", use: "Click", slip: "Q", map: "M", menu: "Esc", start: "Enter", c1: "1", c2: "2", c3: "3" },
  xbox: { move: "the left stick", look: "the right stick", jump: "A", act: "X", use: "RT", slip: "LB", map: "View", menu: "Menu", start: "D-pad up", c1: "D-pad down", c2: "D-pad left", c3: "D-pad right" },
  playstation: { move: "the left stick", look: "the right stick", jump: "Cross", act: "Square", use: "R2", slip: "L1", map: "Create", menu: "Options", start: "D-pad up", c1: "D-pad down", c2: "D-pad left", c3: "D-pad right" },
  nintendo: { move: "the left stick", look: "the right stick", jump: "B", act: "Y", use: "ZR", slip: "L", map: "Minus", menu: "Plus", start: "D-pad up", c1: "D-pad down", c2: "D-pad left", c3: "D-pad right" },
  touch: { move: "your left thumb", look: "a drag on the right", jump: "Jump", act: "Hide", use: "Use", slip: "Slip away", map: "the map", menu: "Menu", start: "Start", c1: "Frost", c2: "Echo", c3: "Feather" },
};
export const brand = (id = "") => (/xbox|045e|xinput/i.test(id) ? "xbox" : /054c|sony|playstation|dualsense|dualshock|wireless controller/i.test(id) ? "playstation" : /057e|nintendo|joy-?con|pro controller/i.test(id) ? "nintendo" : "xbox");
// Which axes are the sticks? Browsers agree on the layout only for controllers they know. For the
// rest, the sticks are the first four axes that rest near the middle: triggers rest at one end.
export function sticks(p, rest) {
  if (p.mapping === "standard") return [0, 1, 2, 3];
  const mid = [...p.axes.keys()].filter((i) => Math.abs(rest[i] ?? 0) < 0.35); return mid.length >= 4 ? mid.slice(0, 4) : [0, 1, 2, 3];
}

export class Input {
  constructor(canvas) {
    this.down = new Set(); this.hits = new Set(); this.padDown = new Set(); this.rest = {};
    this.mx = this.my = 0; this.thumb = null;
    this.sens = +(localStorage.sens || 1); this.shake = localStorage["hs.rumble"] !== "0";
    this.kind = matchMedia("(pointer: coarse)").matches ? "touch" : "keys"; this.brand = "xbox";
    this.canvas = canvas; this.active = false; this.repeat = 0;
    this.onkind = this.onpad = this.onnav = this.onbutton = null;
    addEventListener("keydown", (e) => {
      if (!["Meta", "Control", "Alt", "Shift"].includes(e.key)) this.use("keys");
      if (!this.active || e.target.closest?.("input,select") || e.metaKey || e.ctrlKey) return;
      const k = KEYS[e.code]; if (!k) return;
      e.preventDefault();
      if (!e.repeat) this.hits.add(k);
      this.down.add(k);
    });
    addEventListener("keyup", (e) => this.down.delete(KEYS[e.code]));
    addEventListener("blur", () => this.down.clear());
    canvas.addEventListener("mousedown", (e) => {
      if (!this.active || this.kind === "touch") return;
      this.use("keys");
      if (document.pointerLockElement === canvas) return e.button === 0 && this.hits.add("use");
      this.lock(); this.drag = true;
    });
    addEventListener("mouseup", () => (this.drag = false));
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== canvas && !this.drag) return;
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; // browsers occasionally report one huge jump
      this.mx += e.movementX * 0.0023 * this.sens; this.my += e.movementY * 0.0023 * this.sens;
    });
    addEventListener("gamepadconnected", (e) => { this.rest[e.gamepad.index] = [...e.gamepad.axes]; this.brand = brand(e.gamepad.id); this.use("pad"); this.onpad?.(true, e.gamepad.id); });
    addEventListener("gamepaddisconnected", (e) => { delete this.rest[e.gamepad.index]; this.padDown.clear(); if (this.kind === "pad") this.use(matchMedia("(pointer: coarse)").matches ? "touch" : "keys"); this.onpad?.(false, e.gamepad.id); });
    addEventListener("pointerdown", (e) => e.pointerType === "touch" && this.use("touch"), true);
    this.fingers();
  }
  use(kind) { if (kind === this.kind) return; this.kind = kind; document.body.dataset.input = kind; this.onkind?.(kind); }
  get names() { return NAMES[this.kind === "pad" ? this.brand : this.kind]; }
  // "Press {jump}" in the words of whatever is being used
  say(text) { return text.replace(/\{(\w+)\}/g, (all, k) => this.names[k] || all); }
  lock() { if (this.kind !== "keys") return; try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
  rumble(strong = 0.5, weak = strong, duration = 120) { if (this.kind !== "pad" || !this.shake) return; try { this.gamepad()?.vibrationActuator?.playEffect("dual-rumble", { duration, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch {} }
  gamepad() { const all = [...(navigator.getGamepads?.() || [])].filter((g) => g?.connected && g.axes.length >= 2 && g.buttons.length >= 8); return all.find((g) => g.index === this.last) || all.find((g) => g.mapping === "standard") || all[0]; }
  // Left side of the glass: a stick wherever the thumb lands. Right side: drag to look.
  fingers() {
    const c = this.canvas, held = new Map(), REACH = 58;
    c.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" || !this.active) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch {} const left = e.clientX < innerWidth * 0.42 && ![...held.values()].some((h) => h.left); held.set(e.pointerId, { left, x: e.clientX, y: e.clientY }); if (left) this.thumb = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; });
    c.addEventListener("pointermove", (e) => {
      const h = held.get(e.pointerId); if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y;
      if (h.left) { const l = Math.hypot(dx, dy); if (l > REACH) (h.x = e.clientX - (dx / l) * REACH), (h.y = e.clientY - (dy / l) * REACH); this.thumb = { x: h.x, y: h.y, dx: e.clientX - h.x, dy: e.clientY - h.y }; }
      else { this.mx += dx * 0.0056 * this.sens; this.my += dy * 0.0046 * this.sens; h.x = e.clientX; h.y = e.clientY; }
    });
    const up = (e) => { if (held.get(e.pointerId)?.left) this.thumb = null; held.delete(e.pointerId); };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); this.lift = () => (held.clear(), (this.thumb = null));
  }
  // A button on the glass that works like a key
  button(e, k) {
    const off = () => (this.down.delete(k), e.classList.remove("on"));
    e.addEventListener("pointerdown", (v) => { v.preventDefault(); v.stopPropagation(); if (!this.active) return; try { e.setPointerCapture(v.pointerId); } catch {} this.hits.add(k); this.down.add(k); e.classList.add("on"); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(t, off);
    e.addEventListener("contextmenu", (v) => v.preventDefault());
  }
  // Once per rendered frame. menus: the gamepad moves around the page instead of the island.
  poll(dt, menus = false) {
    let x = 0, y = 0; const p = this.gamepad(); this.stick = null;
    if (p && document.hasFocus()) {
      const dz = (a = 0, b = 0) => { const l = Math.hypot(a, b), k = l < 0.16 ? 0 : (Math.min(1, l) - 0.16) / 0.84 / l; return [a * k, b * k]; };
      const s = sticks(p, this.rest[p.index] || []), [lx, ly] = dz(p.axes[s[0]], p.axes[s[1]]), [rx, ry] = dz(p.axes[s[2]], p.axes[s[3]]), fresh = [];
      for (let i = 0; i < Math.min(17, p.buttons.length); i++) { const on = p.buttons[i].pressed || p.buttons[i].value > 0.5; if (on && !this.padDown.has(i)) (this.padDown.add(i), fresh.push(i)); else if (!on) this.padDown.delete(i); }
      if (lx || ly || rx || ry || fresh.length) { this.last = p.index; this.brand = brand(p.id); this.use("pad"); }
      if (menus) {
        this.stick = { lx, ly, rx, ry };
        const h = this.padDown, dx = (h.has(15) || lx > 0.6 ? 1 : 0) - (h.has(14) || lx < -0.6 ? 1 : 0), dy = (h.has(13) || ly > 0.6 ? 1 : 0) - (h.has(12) || ly < -0.6 ? 1 : 0);
        if (!dx && !dy) this.repeat = 0; else { if (!this.repeat || (this.repeat -= dt) <= 0) { this.repeat = this.repeat ? 0.13 : 0.4; this.onnav?.(dx, dx ? 0 : dy); } }
        for (const i of fresh) this.onbutton?.(i);
      } else if (this.active) {
        x = lx; y = -ly;
        this.mx += rx * Math.abs(rx) * 3.6 * dt * this.sens; this.my += ry * Math.abs(ry) * 2.4 * dt * this.sens;
        for (const i of fresh) if (PAD[i]) this.hits.add(PAD[i]);
      }
    } else this.padDown.clear();
    this.menus = menus;
    if (this.thumb && !menus) { const l = Math.hypot(this.thumb.dx, this.thumb.dy) / 58, k = l < 0.14 ? 0 : 1 / 58; x += this.thumb.dx * k; y -= this.thumb.dy * k; if (l > 0.82) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; } }
    const d = (k) => this.down.has(k);
    x += (d("right") ? 1 : 0) - (d("left") ? 1 : 0); y += (d("up") ? 1 : 0) - (d("down") ? 1 : 0);
    const l = Math.max(1, Math.hypot(x, y)); this.r = x / l; this.f = y / l;
    const look = [this.mx, this.my]; this.mx = this.my = 0;
    return look;
  }
  is(k) { return this.down.has(k) || (!this.menus && [...this.padDown].some((i) => PAD[i] === k)); }
  // True once per press
  hit(k) { return this.hits.delete(k); }
}

// ---- Getting around the menus without a mouse -------------------------------------------------
const reachable = (root) => [...root.querySelectorAll("button,input,select")].filter((e) => !e.disabled && e.offsetParent !== null && !e.readOnly);
export function step(root, dx, dy) {
  const list = reachable(root), now = document.activeElement; if (!list.length) return;
  if (!list.includes(now)) return (list.find((e) => e.classList.contains("go")) || list[0]).focus();
  if (dx && now.tagName === "SELECT") { const i = Math.min(now.options.length - 1, Math.max(0, now.selectedIndex + dx)); if (i !== now.selectedIndex) (now.selectedIndex = i), now.dispatchEvent(new Event("change", { bubbles: true })); return; }
  if (dx && now.type === "range") { dx > 0 ? now.stepUp() : now.stepDown(); now.dispatchEvent(new Event("input", { bubbles: true })); return; }
  const a = now.getBoundingClientRect(), ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2; let best = null, least = 1e9;
  for (const e of list) {
    if (e === now) continue; const b = e.getBoundingClientRect(), x = (b.left + b.right) / 2 - ax, y = (b.top + b.bottom) / 2 - ay, along = dx ? x * dx : y * dy;
    // Sideways distance counts for nothing where the two overlap
    const off = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), gap = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
    if (along < 4 || gap < -8) continue; const v = Math.max(0, gap) + off * 2.4 + Math.abs(dx ? y : x) * 0.08; if (v < least) (least = v), (best = e);
  }
  if (best) best.focus(), best.scrollIntoView({ block: "nearest" });
}
export function press(root) { const e = document.activeElement; if (!root.contains(e)) return step(root, 0, 1); if (e.tagName === "SELECT") { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event("change", { bubbles: true })); } else e.click(); }
