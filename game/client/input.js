// Keyboard and mouse, gamepad, or fingers: all reduced to one shape for the controller.
// kind is whichever was used last, and everything on screen speaks its language.
// Every action, and what does it to begin with. Any of them can be changed on the controls page.
export const ACTIONS = ["up", "down", "left", "right", "jump", "drop", "hide", "act", "use", "slip", "c1", "c2", "c3", "map", "start", "menu", "full"];
export const KEYS = { up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], jump: ["Space"], drop: ["ShiftLeft", "ShiftRight"], hide: ["KeyC"], act: ["KeyE"], use: ["Mouse0", "KeyR"], slip: ["KeyQ"], map: ["KeyM", "Tab"], start: ["Enter"], c1: ["Digit1"], c2: ["Digit2"], c3: ["Digit3"], full: ["KeyF"] };
export const PAD = { jump: [0], hide: [1], act: [2], use: [7, 3], slip: [4], drop: [6, 5, 10], map: [8], menu: [9], start: [12], c1: [13], c2: [14], c3: [15] };
const WORDS = { Space: "Space", Enter: "Enter", Tab: "Tab", ShiftLeft: "Shift", ShiftRight: "Shift", Backspace: "Backspace", CapsLock: "Caps Lock", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Mouse0: "Click", Mouse1: "Middle click", Mouse2: "Right click", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\", Backquote: "`" };
export const keyName = (code) => WORDS[code] || code.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ");
const DPAD = ["D-pad up", "D-pad down", "D-pad left", "D-pad right"];
export const BUTTONS = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "Left stick press", "Right stick press", ...DPAD],
  playstation: ["Cross", "Circle", "Square", "Triangle", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3", ...DPAD],
  nintendo: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "Minus", "Plus", "Left stick press", "Right stick press", ...DPAD],
};
const GLASS = { move: "the arrows", look: "a drag anywhere else", jump: "Jump", drop: "Let go", hide: "Hide", act: "the button that appears", use: "the button that appears", slip: "Slip away", map: "the small map", menu: "Menu, by the small map", start: "Start", c1: "Frost", c2: "Echo", c3: "Feather", full: "Full screen, in the menu" };
// Keys somebody chose before there was a full screen key: F was the spare one for using things, and is
// taken from there. If they had made it the only key for something, it stays theirs.
export const merge = (had, base) => { const b = Object.fromEntries(Object.entries(base).map(([a, v]) => [a, Array.isArray(had[a]) ? [...had[a]] : [...v]])); if (base.full && !had.full) for (const a in b) if (a !== "full" && b[a].includes("KeyF")) b[a].length > 1 ? (b[a] = b[a].filter((c) => c !== "KeyF")) : (b.full = []); return b; };
const read = (k, base) => { try { return merge(JSON.parse(localStorage[k] || "{}"), base); } catch { return { ...base }; } };

export const brand = (id = "") => (/xbox|045e|xinput/i.test(id) ? "xbox" : /054c|sony|playstation|dualsense|dualshock|wireless controller/i.test(id) ? "playstation" : /057e|nintendo|joy-?con|pro controller/i.test(id) ? "nintendo" : "xbox");
// Which axes are the sticks? Browsers agree on the layout only for controllers they know. For the
// rest, the sticks are the first four axes that rest near the middle: triggers rest at one end.
export function sticks(p, rest) {
  if (p.mapping === "standard") return [0, 1, 2, 3];
  const mid = [...p.axes.keys()].filter((i) => Math.abs(rest[i] ?? 0) < 0.35); return mid.length >= 4 ? mid.slice(0, 4) : [0, 1, 2, 3];
}

export class Input {
  constructor(canvas) {
    this.pressed = new Map(); this.down = new Set(); this.hits = new Set(); this.padDown = new Set(); this.rest = {};
    this.mx = this.my = 0; this.thumb = null;
    this.sens = +(localStorage.sens || 1); this.shake = localStorage["hs.rumble"] !== "0";
    this.kind = matchMedia("(pointer: coarse)").matches ? "touch" : "keys"; this.brand = "xbox";
    this.canvas = canvas; this.active = false; this.repeat = 0; this.catching = null; this.pads = localStorage["hs.pads"] === "pads";
    this.onkind = this.onpad = this.onnav = this.onbutton = this.onkeys = this.ontry = this.onfull = null; this.load();
    addEventListener("keydown", (e) => {
      if (this.catching?.kind === "keys") { e.preventDefault(); e.stopImmediatePropagation(); return this.caught(e.code === "Escape" ? null : e.code); }
      const k = this.keys[e.code];
      if (!["Meta", "Control", "Alt", "Shift"].includes(e.key) || k) this.use("keys");
      if (e.target.closest?.("input,select") || e.metaKey || e.ctrlKey) return;
      // Browsers only allow this from the key press itself, so it cannot wait for the next picture
      if (k === "full") { e.preventDefault(); if (!e.repeat) this.onfull?.(); if (!this.active && !e.repeat) this.ontry?.(k); return; }
      if (!this.active) return void (k && !e.repeat && this.ontry?.(k));
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) this.hits.add(k);
      this.down.add(k);
    }, true);
    addEventListener("keyup", (e) => this.down.delete(this.keys[e.code]));
    addEventListener("blur", () => this.down.clear());
    canvas.addEventListener("mousedown", (e) => {
      if (!this.active || this.kind === "touch") return;
      this.use("keys");
      const k = this.keys["Mouse" + e.button];
      if (document.pointerLockElement === canvas) return k && (this.hits.add(k), this.down.add(k));
      this.lock(); this.drag = true;
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    // While waiting for a new key, a mouse button will do as well
    addEventListener("mousedown", (e) => { if (this.catching?.kind !== "keys") return; e.preventDefault(); e.stopImmediatePropagation(); const eat = (v) => (v.preventDefault(), v.stopImmediatePropagation()); addEventListener("click", eat, true); addEventListener("mouseup", () => setTimeout(() => removeEventListener("click", eat, true), 0), { once: true }); this.caught(e.button || e.target.closest?.(".wait") ? "Mouse" + e.button : null); }, true);
    addEventListener("mouseup", (e) => { this.drag = false; this.down.delete(this.keys["Mouse" + e.button]); });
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
  // ---- Which key does what
  load() { this.binds = { keys: read("hs.keys", KEYS), pad: read("hs.pad", PAD) }; this.turn(); }
  turn() { this.keys = {}; this.pad = {}; for (const [a, l] of Object.entries(this.binds.keys)) for (const c of l) this.keys[c] = a; for (const [a, l] of Object.entries(this.binds.pad)) for (const c of l) this.pad[c] = a; this.down.clear(); this.hits.clear(); }
  // Wait for the next key or button and give it to this action. Whatever used it before takes the old one, so nothing is left without a key.
  catch(kind, action, done) { this.catching = { kind, action, done }; }
  caught(code) {
    const { kind, action, done } = this.catching; this.catching = null;
    if (code != null) {
      const b = this.binds[kind], was = b[action] || [], other = Object.keys(b).find((a) => a !== action && b[a].includes(code)); let swapped = null;
      if (other) { b[other] = b[other].filter((c) => c !== code); if (!b[other].length) (b[other] = was.slice(0, 1)), (swapped = other); }
      b[action] = [code]; localStorage[kind === "keys" ? "hs.keys" : "hs.pad"] = JSON.stringify(b); this.turn(); this.onkeys?.(); return done?.(swapped);
    }
    done?.(null);
  }
  reset(kind) { delete localStorage[kind === "keys" ? "hs.keys" : "hs.pad"]; this.load(); this.onkeys?.(); }
  namesFor(kind = this.kind, brand = this.brand) {
    if (kind === "touch") return { ...GLASS, move: this.pads ? GLASS.move : "your left thumb, anywhere on the left" };
    const out = kind === "pad" ? { move: "the left stick", look: "the right stick" } : { look: "the mouse", menu: "Esc" }, b = this.binds[kind];
    for (const a of ACTIONS) if (b[a]?.length) out[a] = kind === "pad" ? BUTTONS[brand][b[a][0]] || `Button ${b[a][0]}` : keyName(b[a][0]);
    if (kind === "keys") out.move = [out.up, out.left, out.down, out.right].join(" "); return out;
  }
  get names() { return this.namesFor(); }
  // "Press {jump}" in the words of whatever is being used
  say(text) { return text.replace(/\{(\w+)\}/g, (all, k) => this.names[k] || all); }
  lock() { if (this.kind !== "keys") return; try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
  rumble(strong = 0.5, weak = strong, duration = 120) { if (this.kind !== "pad" || !this.shake) return; try { this.gamepad()?.vibrationActuator?.playEffect("dual-rumble", { duration, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch {} }
  gamepad() { const all = [...(navigator.getGamepads?.() || [])].filter((g) => g?.connected && g.axes.length >= 2 && g.buttons.length >= 8); return all.find((g) => g.index === this.last) || all.find((g) => g.mapping === "standard") || all[0]; }
  // Left side of the glass: a stick wherever the thumb lands. Right side: drag to look.
  fingers() {
    const c = this.canvas, held = new Map(), REACH = 58;
    c.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" || !this.active) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch {} 
      // A tablet does not always say when a finger has gone. The first finger down means there were no others,
      // and a new thumb on the left always takes over, or a lost one would hold the stick for ever.
      if (e.isPrimary) held.clear(); const left = !this.pads && e.clientX < innerWidth * 0.42; if (left) for (const [i, h] of held) if (h.left) held.delete(i);
      held.set(e.pointerId, { left, x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }); if (left) this.thumb = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; });
    c.addEventListener("pointermove", (e) => {
      const h = held.get(e.pointerId); if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y;
      if (h.left) { const l = Math.hypot(dx, dy); h.far = Math.max(h.far, l); if (l > REACH) (h.x = e.clientX - (dx / l) * REACH), (h.y = e.clientY - (dy / l) * REACH); this.thumb = { x: h.x, y: h.y, dx: e.clientX - h.x, dy: e.clientY - h.y }; }
      else { h.far += Math.hypot(dx, dy); this.mx += dx * 0.0056 * this.sens; this.my += dy * 0.0046 * this.sens; h.x = e.clientX; h.y = e.clientY; }
    });
    // A quick tap on the world does whatever is within reach
    const up = (e) => { const h = held.get(e.pointerId); if (h?.left) this.thumb = null; if (h && e.type === "pointerup" && h.far < 9 && performance.now() - h.t < 260) (this.hits.add("tap"), (this.tapAt = { x: e.clientX, y: e.clientY })); held.delete(e.pointerId); };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); this.lift = () => (held.clear(), (this.thumb = null), this.cross?.());
    // No fingers on the glass at all: let go of everything, whatever was or was not reported
    let n = 0; addEventListener("pointerdown", () => n++, true);
    for (const t of ["touchend", "touchcancel"]) addEventListener(t, (e) => { if (e.touches.length) return; const was = n; setTimeout(() => { if (n !== was) return; this.lift(); for (const [b, k] of this.pressed) this.down.delete(k), b.classList.remove("on"); this.pressed.clear(); }, 250); }, { capture: true, passive: true });
  }
  // Arrows to walk with, as in Minecraft. A thumb can slide from one to the next without lifting,
  // and the corners go both ways at once. The middle does nothing, so a thumb can rest there.
  arrows(box) {
    let id = null, on = []; const cells = [...box.children], set = (l) => { for (const k of on) if (!l.includes(k)) this.down.delete(k); for (const k of l) this.down.add(k); on = l; for (const c of cells) c.classList.toggle("on", (c.dataset.go || "").split(" ").every((k) => l.includes(k)) && !!c.dataset.go); box.classList.toggle("going", l.includes("up")); };
    const at = (e) => { const b = box.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 3 - 1.5, y = ((e.clientY - b.top) / b.height) * 3 - 1.5; return Math.max(Math.abs(x), Math.abs(y)) < 0.5 ? null : [y < -0.5 ? "up" : y > 0.5 ? "down" : null, x < -0.5 ? "left" : x > 0.5 ? "right" : null].filter(Boolean); };
    box.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!this.active || id !== null) return; id = e.pointerId; try { box.setPointerCapture(id); } catch {} set(at(e) || []); });
    box.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; const l = at(e); if (l) set(l); });
    const end = (e) => { if (e && e.pointerId !== id) return; id = null; set([]); }; for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) box.addEventListener(t, end); this.cross = () => end();
    box.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  // A button on the glass that works like a key
  button(e, k) {
    const off = () => (this.pressed.delete(e), this.down.delete(k), e.classList.remove("on"));
    e.addEventListener("pointerdown", (v) => { v.preventDefault(); v.stopPropagation(); if (!this.active) return; try { e.setPointerCapture(v.pointerId); } catch {} this.hits.add(k); this.down.add(k); this.pressed.set(e, k); e.classList.add("on"); });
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
      if (this.catching?.kind === "pad") { if (fresh.length) this.caught(fresh[0]); fresh.length = 0; }
      if (menus) {
        for (const i of fresh) if (this.pad[i]) this.ontry?.(this.pad[i]);
        this.stick = { lx, ly, rx, ry };
        const h = this.padDown, dx = (h.has(15) || lx > 0.6 ? 1 : 0) - (h.has(14) || lx < -0.6 ? 1 : 0), dy = (h.has(13) || ly > 0.6 ? 1 : 0) - (h.has(12) || ly < -0.6 ? 1 : 0);
        if (!dx && !dy) this.repeat = 0; else { if (!this.repeat || (this.repeat -= dt) <= 0) { this.repeat = this.repeat ? 0.13 : 0.4; this.onnav?.(dx, dx ? 0 : dy); } }
        for (const i of fresh) this.onbutton?.(i);
      } else if (this.active) {
        x = lx; y = -ly;
        this.mx += rx * Math.abs(rx) * 3.6 * dt * this.sens; this.my += ry * Math.abs(ry) * 2.4 * dt * this.sens;
        for (const i of fresh) if (this.pad[i]) this.hits.add(this.pad[i]);
      }
    } else this.padDown.clear();
    this.menus = menus;
    if (this.thumb && !menus) { const l = Math.hypot(this.thumb.dx, this.thumb.dy) / 58, k = l < 0.14 ? 0 : 1 / 58; x += this.thumb.dx * k; y -= this.thumb.dy * k; if (l > 0.82) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; } }
    const d = (k) => this.down.has(k);
    x += (d("right") ? 1 : 0) - (d("left") ? 1 : 0); y += (d("up") ? 1 : 0) - (d("down") ? 1 : 0);
    const l = Math.max(1, Math.hypot(x, y)); this.r = x / l; this.f = y / l;
    // A finger is reported in small jerks, less often than some screens are drawn. Spread each one over a few pictures.
    const k = this.kind === "touch" ? 1 - Math.exp(-38 * dt) : 1, look = [this.mx * k, this.my * k]; this.mx -= look[0]; this.my -= look[1]; if (Math.abs(this.mx) + Math.abs(this.my) < 1e-4) this.mx = this.my = 0;
    return look;
  }
  is(k) { return this.down.has(k) || (!this.menus && [...this.padDown].some((i) => this.pad[i] === k)); }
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
